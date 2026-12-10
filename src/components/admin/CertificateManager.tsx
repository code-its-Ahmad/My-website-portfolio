import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Edit2,
  Trash2,
  Award,
  ExternalLink,
  X,
  ShieldCheck,
  Upload,
  Search,
  Copy,
  ArrowUp,
  ArrowDown,
  CheckSquare,
} from 'lucide-react';
import { certificatesAPI, uploadAPI, Certificate } from '../../api/services';
import { usePortfolio } from '../../context/PortfolioContext';
import { useSound } from '../../context/SoundContext';
import toast from 'react-hot-toast';

const CERT_COLOR_OPTIONS = [
  { label: 'Blue -> Purple', color: 'from-blue-400 to-purple-600', darkColor: 'from-blue-500 to-purple-700' },
  { label: 'Cyan -> Teal', color: 'from-cyan-400 to-teal-600', darkColor: 'from-cyan-500 to-teal-700' },
  { label: 'Emerald -> Green', color: 'from-emerald-400 to-green-600', darkColor: 'from-emerald-500 to-green-700' },
  { label: 'Amber -> Orange', color: 'from-amber-400 to-orange-600', darkColor: 'from-amber-500 to-orange-700' },
  { label: 'Rose -> Pink', color: 'from-rose-400 to-pink-600', darkColor: 'from-rose-500 to-pink-700' },
];

const CertificateManager: React.FC = () => {
  const { certificates, refetch } = usePortfolio();
  const { playClick, playHover, playSuccess } = useSound();
  const [searchQuery, setSearchQuery] = useState('');
  const [issuerFilter, setIssuerFilter] = useState('All');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCert, setEditingCert] = useState<Certificate | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const [formData, setFormData] = useState<Partial<Certificate>>({
    title: '',
    issuer: '',
    year: String(new Date().getFullYear()),
    description: '',
    credential_url: '',
    credential_id: '',
    image: '',
    color: 'from-blue-400 to-purple-600',
    dark_color: 'from-blue-500 to-purple-700',
    order_index: 0,
  });

  const handleOpenCreate = () => {
    playClick();
    setEditingCert(null);
    setFormData({
      title: '',
      issuer: '',
      year: String(new Date().getFullYear()),
      description: '',
      credential_url: '',
      credential_id: '',
      image: '',
      color: 'from-blue-400 to-purple-600',
      dark_color: 'from-blue-500 to-purple-700',
      order_index: certificates.length + 1,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (cert: Certificate) => {
    playClick();
    setEditingCert(cert);
    setFormData({ ...cert });
    setIsModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setIsUploading(true);
      const res = await uploadAPI.uploadFile(file);
      setFormData((prev) => ({ ...prev, image: res.url }));
      toast.success('Certificate badge image uploaded!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title || !formData.issuer || !formData.year) {
      toast.error('Title, issuer, and year are required.');
      return;
    }

    try {
      setIsSaving(true);
      if (editingCert) {
        await certificatesAPI.update(editingCert.id, formData);
        toast.success('Certificate updated successfully!');
      } else {
        await certificatesAPI.create(formData);
        toast.success('Certificate added successfully!');
      }
      playSuccess();
      setIsModalOpen(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save certificate.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: number, title: string) => {
    playClick();
    if (!window.confirm(`Delete certificate "${title}"?`)) return;

    try {
      await certificatesAPI.delete(id);
      setSelectedIds((prev) => prev.filter((cid) => cid !== id));
      toast.success('Certificate deleted.');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete certificate.');
    }
  };

  const handleDuplicate = async (cert: Certificate) => {
    playClick();
    try {
      const { id: _id, ...rest } = cert;
      await certificatesAPI.create({
        ...rest,
        title: `${cert.title} (Copy)`,
        order_index: certificates.length + 1,
      });
      toast.success('Certificate duplicated.');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to duplicate certificate.');
    }
  };

  const handleMove = async (globalIndex: number, direction: -1 | 1) => {
    const ordered = [...certificates];
    const targetIdx = globalIndex + direction;
    if (targetIdx < 0 || targetIdx >= ordered.length) return;
    playClick();
    const [moved] = ordered.splice(globalIndex, 1);
    ordered.splice(targetIdx, 0, moved);
    try {
      await certificatesAPI.reorder(ordered.map((c) => c.id));
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reorder certificates.');
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected certificate(s)?`)) return;
    try {
      playClick();
      await certificatesAPI.bulkDelete(selectedIds);
      setSelectedIds([]);
      toast.success('Selected certificates deleted.');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete selected certificates.');
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const issuers = ['All', ...Array.from(new Set(certificates.map((c) => c.issuer).filter(Boolean)))];
  const filteredCertificates = certificates.filter((c) => {
    const matchIssuer = issuerFilter === 'All' || c.issuer === issuerFilter;
    const q = searchQuery.toLowerCase();
    const matchSearch =
      !q ||
      c.title.toLowerCase().includes(q) ||
      c.issuer.toLowerCase().includes(q) ||
      (c.credential_id || '').toLowerCase().includes(q);
    return matchIssuer && matchSearch;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">Certificates & Verified Credentials</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Manage verified industry certifications, badge images, verification URLs, and order.
          </p>
        </div>

        <button
          aria-label="Add new certificate"
          onClick={handleOpenCreate}
          onMouseEnter={playHover}
          className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-sm shadow-md shadow-blue-500/20 transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Certificate</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search certificates, issuer, or ID..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by issuer"
            value={issuerFilter}
            onChange={(e) => setIssuerFilter(e.target.value)}
            className="px-3 py-2 text-xs font-semibold rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200"
          >
            {issuers.map((iss) => (
              <option key={iss} value={iss}>
                {iss === 'All' ? 'All Issuers' : iss}
              </option>
            ))}
          </select>
          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={handleBulkDelete}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete ({selectedIds.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Certificates Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredCertificates.map((cert) => {
          const globalIndex = certificates.findIndex((c) => c.id === cert.id);
          const isSelected = selectedIds.includes(cert.id);
          return (
          <div
            key={cert.id}
            className={`p-6 rounded-2xl bg-white dark:bg-gray-900 border transition-all flex flex-col justify-between space-y-4 ${
              isSelected
                ? 'border-blue-500 ring-2 ring-blue-500/20 shadow-md'
                : 'border-gray-200 dark:border-gray-800 shadow-sm hover:shadow-xl'
            }`}
          >
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    aria-label={`Select ${cert.title}`}
                    onClick={() => toggleSelect(cert.id)}
                    className={`p-1 rounded-md border transition-colors ${
                      isSelected
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'border-gray-300 dark:border-gray-700 text-transparent hover:border-blue-400'
                    }`}
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                  </button>
                  {cert.image ? (
                    <img
                      src={cert.image}
                      alt={cert.title}
                      className="w-12 h-12 rounded-2xl object-cover border border-gray-200 dark:border-gray-700 shadow-sm"
                    />
                  ) : (
                    <div className={`w-12 h-12 rounded-2xl bg-gradient-to-tr ${cert.color || 'from-amber-400 to-orange-500'} text-white flex items-center justify-center shadow-md`}>
                      <Award className="w-6 h-6" />
                    </div>
                  )}
                </div>

                <div className="flex items-center space-x-0.5">
                  <button
                    type="button"
                    disabled={globalIndex <= 0}
                    onClick={() => handleMove(globalIndex, -1)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-30"
                    title="Move earlier"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={globalIndex === -1 || globalIndex >= certificates.length - 1}
                    onClick={() => handleMove(globalIndex, 1)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-30"
                    title="Move later"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicate(cert)}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-500"
                    title="Duplicate certificate"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    aria-label="Edit certificate"
                    onClick={() => handleOpenEdit(cert)}
                    className="p-1.5 rounded-xl text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    aria-label="Delete certificate"
                    onClick={() => handleDelete(cert.id, cert.title)}
                    className="p-1.5 rounded-xl text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div>
                <h3 className="font-bold text-base text-gray-900 dark:text-white line-clamp-1">{cert.title}</h3>
                <div className="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400 mt-1">
                  <span className="font-semibold text-blue-600 dark:text-blue-400">{cert.issuer}</span>
                  <span>{cert.year}</span>
                </div>
              </div>

              <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed line-clamp-2">
                {cert.description}
              </p>

              {cert.credential_id && (
                <div className="text-[11px] font-mono text-gray-400 bg-gray-50 dark:bg-gray-800/80 p-2 rounded-lg truncate">
                  ID: {cert.credential_id}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between text-xs">
              {cert.credential_url ? (
                <a
                  href={cert.credential_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1 font-semibold"
                >
                  <span>Verify Credential</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              ) : (
                <span className="text-gray-400">Verified Certificate</span>
              )}
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
            </div>
          </div>
          );
        })}
        {filteredCertificates.length === 0 && (
          <div className="col-span-full py-12 text-center rounded-2xl bg-white dark:bg-gray-900 border border-dashed border-gray-200 dark:border-gray-800 text-sm text-gray-400">
            No certificates match your current filter. Click &quot;Add Certificate&quot; to create one.
          </div>
        )}
      </div>

      {/* Modal */}
      <AnimatePresence>
        {isModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              className="fixed inset-0 bg-black/60 backdrop-blur-md"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsModalOpen(false)}
            />

            <motion.div
              className="relative w-full max-w-lg bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-800 p-6 z-10 space-y-5"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
            >
              <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-800 pb-3">
                <h3 className="font-bold text-base text-gray-900 dark:text-white">
                  {editingCert ? 'Edit Certificate' : 'Add New Certificate'}
                </h3>
                <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Certificate Title *
                  </label>
                  <input aria-label="Certificate Title"
                    type="text"
                    required
                    value={formData.title}
                    onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                    placeholder="e.g. Full Stack Web Development Professional"
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Issuer / Organization *
                    </label>
                    <input aria-label="Issuer / Organization"
                      type="text"
                      required
                      value={formData.issuer}
                      onChange={(e) => setFormData({ ...formData, issuer: e.target.value })}
                      placeholder="e.g. Meta (Coursera), Google"
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Year Earned *
                    </label>
                    <input aria-label="Year Earned"
                      type="text"
                      required
                      value={formData.year}
                      onChange={(e) => setFormData({ ...formData, year: e.target.value })}
                      placeholder="e.g. 2024"
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Credential ID
                  </label>
                  <input aria-label="Credential ID"
                    type="text"
                    value={formData.credential_id}
                    onChange={(e) => setFormData({ ...formData, credential_id: e.target.value })}
                    placeholder="e.g. META-FS-849201"
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Verification URL
                  </label>
                  <input aria-label="Verification URL"
                    type="text"
                    value={formData.credential_url}
                    onChange={(e) => setFormData({ ...formData, credential_url: e.target.value })}
                    placeholder="https://coursera.org/verify/..."
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Badge / Certificate Image URL or Upload
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      aria-label="Certificate Image URL"
                      type="text"
                      value={formData.image || ''}
                      onChange={(e) => setFormData({ ...formData, image: e.target.value })}
                      placeholder="https://... (optional)"
                      className="flex-1 px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    />
                    <label className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 text-xs font-semibold cursor-pointer text-gray-700 dark:text-gray-200 shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{isUploading ? 'Uploading...' : 'Upload'}</span>
                      <input type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Accent Theme
                    </label>
                    <select
                      aria-label="Accent Theme"
                      value={formData.color || CERT_COLOR_OPTIONS[0].color}
                      onChange={(e) => {
                        const chosen = CERT_COLOR_OPTIONS.find((opt) => opt.color === e.target.value);
                        setFormData({
                          ...formData,
                          color: chosen?.color || e.target.value,
                          dark_color: chosen?.darkColor || e.target.value,
                        });
                      }}
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    >
                      {CERT_COLOR_OPTIONS.map((opt) => (
                        <option key={opt.color} value={opt.color}>
                          {opt.label}
                        </option>
                      ))}
                      {!CERT_COLOR_OPTIONS.some((opt) => opt.color === formData.color) && formData.color && (
                        <option value={formData.color}>{formData.color}</option>
                      )}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Display Order
                    </label>
                    <input
                      aria-label="Display Order"
                      type="number"
                      value={formData.order_index ?? 0}
                      onChange={(e) => setFormData({ ...formData, order_index: Number(e.target.value) })}
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Description
                  </label>
                  <textarea aria-label="Description"
                    rows={2}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Key concepts covered..."
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                  />
                </div>

                <div className="flex justify-end gap-3 pt-3 border-t border-gray-100 dark:border-gray-800">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-100 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving || isUploading}
                    className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl shadow-md"
                  >
                    {isSaving ? 'Saving...' : editingCert ? 'Update Certificate' : 'Save Certificate'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default CertificateManager;
