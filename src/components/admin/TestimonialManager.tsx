import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Check,
  X,
  Trash2,
  Star,
  Edit2,
  Upload,
  Sparkles,
  AlertTriangle,
  Search,
  RotateCcw,
  CheckSquare,
} from 'lucide-react';
import { testimonialsAPI, uploadAPI, Testimonial } from '../../api/services';
import { usePortfolio } from '../../context/PortfolioContext';
import { useSound } from '../../context/SoundContext';
import toast from 'react-hot-toast';

interface TestimonialManagerProps {
  onChanged?: () => void;
}

const TestimonialManager: React.FC<TestimonialManagerProps> = ({ onChanged }) => {
  const [allTestimonials, setAllTestimonials] = useState<Testimonial[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'pending' | 'rejected'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<Testimonial | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const { refetch: refetchPublic } = usePortfolio();
  const { playClick, playHover, playSuccess } = useSound();

  const [formData, setFormData] = useState<Partial<Testimonial>>({
    name: '',
    role: '',
    company: '',
    avatar: '',
    rating: 5,
    text: '',
    project_name: '',
    status: 'approved',
    is_featured: true,
  });

  const fetchAll = async () => {
    try {
      setFetchError(null);
      const res = await testimonialsAPI.getAll();
      setAllTestimonials(res.testimonials || []);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch testimonials.';
      setFetchError(msg);
      console.error('Failed to fetch testimonials for admin:', err);
    }
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const handleOpenCreate = () => {
    playClick();
    setEditingItem(null);
    setFormData({
      name: '',
      role: '',
      company: '',
      avatar: '',
      rating: 5,
      text: '',
      project_name: '',
      status: 'approved',
      is_featured: true,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: Testimonial) => {
    playClick();
    setEditingItem(item);
    setFormData({
      name: item.name,
      role: item.role,
      company: item.company,
      avatar: item.avatar || '',
      rating: item.rating || 5,
      text: item.text,
      project_name: item.project_name || '',
      status: item.status,
      is_featured: Boolean(item.is_featured),
    });
    setIsModalOpen(true);
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setIsUploadingAvatar(true);
      const res = await uploadAPI.uploadFile(file);
      setFormData((prev) => ({ ...prev, avatar: res.url }));
      toast.success('Client photo uploaded!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to upload avatar.');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleUpdateStatus = async (id: number, status: 'pending' | 'approved' | 'rejected') => {
    playClick();
    try {
      await testimonialsAPI.updateStatus(id, status);
      toast.success(`Review marked ${status}!`);
      fetchAll();
      refetchPublic();
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleToggleFeatured = async (item: Testimonial) => {
    playClick();
    try {
      await testimonialsAPI.update(item.id, { is_featured: !item.is_featured });
      toast.success(item.is_featured ? 'Removed from featured reviews.' : 'Marked as featured review!');
      fetchAll();
      refetchPublic();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update featured status.');
    }
  };

  const handleDelete = async (id: number, name: string) => {
    playClick();
    if (!window.confirm(`Delete review from "${name}"?`)) return;

    try {
      await testimonialsAPI.delete(id);
      setSelectedIds((prev) => prev.filter((tid) => tid !== id));
      toast.success('Testimonial deleted.');
      fetchAll();
      refetchPublic();
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete testimonial.');
    }
  };

  const handleBulkStatus = async (status: 'approved' | 'rejected') => {
    if (!selectedIds.length) return;
    try {
      playClick();
      await testimonialsAPI.bulkUpdateStatus(selectedIds, status);
      setSelectedIds([]);
      toast.success(`Updated selected reviews to ${status}.`);
      fetchAll();
      refetchPublic();
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bulk update failed.');
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected review(s)?`)) return;
    try {
      playClick();
      await testimonialsAPI.bulkDelete(selectedIds);
      setSelectedIds([]);
      toast.success('Selected reviews deleted.');
      fetchAll();
      refetchPublic();
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bulk delete failed.');
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name?.trim() || !formData.text?.trim()) {
      toast.error('Name and testimonial text are required.');
      return;
    }

    try {
      setIsSaving(true);
      const payload: Partial<Testimonial> = {
        ...formData,
        name: formData.name.trim(),
        role: formData.role?.trim() || 'Client',
        company: formData.company?.trim() || '',
        avatar: formData.avatar?.trim() || undefined,
        text: formData.text.trim(),
        project_name: formData.project_name?.trim() || undefined,
      };
      if (editingItem) {
        await testimonialsAPI.update(editingItem.id, payload);
        toast.success('Testimonial updated!');
      } else {
        await testimonialsAPI.create(payload);
        toast.success('Testimonial added successfully!');
      }
      playSuccess();
      setIsModalOpen(false);
      fetchAll();
      refetchPublic();
      onChanged?.();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save testimonial.');
    } finally {
      setIsSaving(false);
    }
  };

  const filtered = allTestimonials.filter((t) => {
    const matchStatus = statusFilter === 'all' || t.status === statusFilter;
    const q = searchQuery.toLowerCase();
    const matchSearch =
      !q ||
      t.name.toLowerCase().includes(q) ||
      t.company.toLowerCase().includes(q) ||
      t.text.toLowerCase().includes(q) ||
      (t.project_name || '').toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">Client Reviews & Testimonials</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Moderate incoming visitor submissions and manage verified client endorsements.
          </p>
        </div>

        <button
          onClick={handleOpenCreate}
          onMouseEnter={playHover}
          className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-sm shadow-md shadow-blue-500/20 transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add Testimonial</span>
        </button>
      </div>

      {fetchError && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{fetchError}</span>
        </div>
      )}

      {/* Search, Filter Tabs & Bulk Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search reviewer, company, project..."
            className="w-full pl-10 pr-4 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {(['all', 'approved', 'pending', 'rejected'] as const).map((st) => (
            <button
              key={st}
              onClick={() => {
                playClick();
                setStatusFilter(st);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-all ${
                statusFilter === st
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'
              }`}
            >
              {st} ({allTestimonials.filter((t) => st === 'all' || t.status === st).length})
            </button>
          ))}
          {selectedIds.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => handleBulkStatus('approved')}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                Approve ({selectedIds.length})
              </button>
              <button
                type="button"
                onClick={() => handleBulkStatus('rejected')}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
              >
                Reject ({selectedIds.length})
              </button>
              <button
                type="button"
                onClick={handleBulkDelete}
                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold"
              >
                Delete ({selectedIds.length})
              </button>
            </>
          )}
        </div>
      </div>

      {/* Reviews Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filtered.map((item) => {
          const isSelected = selectedIds.includes(item.id);
          return (
          <div
            key={item.id}
            className={`p-6 rounded-2xl bg-white dark:bg-gray-900 border transition-all flex flex-col justify-between space-y-4 ${
              isSelected
                ? 'border-blue-500 ring-2 ring-blue-500/20 shadow-md'
                : 'border-gray-200 dark:border-gray-800 shadow-sm hover:shadow-lg'
            }`}
          >
            <div className="space-y-3">
              {/* Header: Avatar, Info, Status Badge */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center space-x-3">
                  <button
                    type="button"
                    aria-label={`Select review by ${item.name}`}
                    onClick={() => toggleSelect(item.id)}
                    className={`p-1 rounded-md border transition-colors ${
                      isSelected
                        ? 'bg-blue-600 border-blue-600 text-white'
                        : 'border-gray-300 dark:border-gray-700 text-transparent hover:border-blue-400'
                    }`}
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                  </button>
                  {item.avatar ? (
                    <img
                      src={item.avatar}
                      alt={item.name}
                      className="w-11 h-11 rounded-full object-cover border border-blue-500/30"
                    />
                  ) : (
                    <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-bold flex items-center justify-center text-sm shrink-0">
                      {item.name.charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div>
                    <h3 className="font-bold text-sm text-gray-900 dark:text-white">{item.name}</h3>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {item.role} {item.company ? `at ${item.company}` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleToggleFeatured(item)}
                    title={item.is_featured ? 'Unfeature review' : 'Feature review'}
                    className={`p-1.5 rounded-lg border text-xs transition-colors ${
                      item.is_featured
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-500'
                        : 'border-gray-200 dark:border-gray-700 text-gray-400 hover:text-amber-500'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                  </button>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      item.status === 'approved'
                        ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30'
                        : item.status === 'pending'
                        ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 border border-amber-500/30 animate-pulse'
                        : 'bg-red-100 dark:bg-red-950/60 text-red-600 dark:text-red-400 border border-red-500/30'
                    }`}
                  >
                    {item.status.toUpperCase()}
                  </span>
                </div>
              </div>

              {/* Stars */}
              <div className="flex text-amber-400 text-xs">
                {Array.from({ length: item.rating || 5 }).map((_, i) => (
                  <Star key={i} className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                ))}
              </div>

              {/* Review text */}
              <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed italic">
                "{item.text}"
              </p>

              {item.project_name && (
                <div className="text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                  Project: {item.project_name}
                </div>
              )}
            </div>

            {/* Moderation Actions */}
            <div className="pt-3 border-t border-gray-100 dark:border-gray-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                {item.status !== 'approved' && (
                  <button
                    onClick={() => handleUpdateStatus(item.id, 'approved')}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-sm transition-all"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Approve</span>
                  </button>
                )}
                {item.status !== 'rejected' && (
                  <button
                    onClick={() => handleUpdateStatus(item.id, 'rejected')}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-sm transition-all"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Reject</span>
                  </button>
                )}
                {item.status !== 'pending' && (
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(item.id, 'pending')}
                    title="Move back to pending queue"
                    className="p-1.5 rounded-lg text-gray-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Edit testimonial"
                  onClick={() => handleOpenEdit(item)}
                  className="p-1.5 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors"
                  title="Edit Testimonial"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Delete testimonial"
                  onClick={() => handleDelete(item.id, item.name)}
                  className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                  title="Delete Testimonial"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
          );
        })}
        {filtered.length === 0 && (
          <div className="col-span-full py-12 text-center rounded-2xl bg-white dark:bg-gray-900 border border-dashed border-gray-200 dark:border-gray-800 text-sm text-gray-400">
            No reviews match the selected filter.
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
                  {editingItem ? 'Edit Testimonial' : 'Add Verified Testimonial'}
                </h3>
                <button type="button" onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Client Name *
                  </label>
                  <input aria-label="Client Name"
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. David Harrison"
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Role / Position
                    </label>
                    <input aria-label="Role / Position"
                      type="text"
                      value={formData.role}
                      onChange={(e) => setFormData({ ...formData, role: e.target.value })}
                      placeholder="e.g. CTO, Product Manager"
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Company Name
                    </label>
                    <input aria-label="Company Name"
                      type="text"
                      value={formData.company}
                      onChange={(e) => setFormData({ ...formData, company: e.target.value })}
                      placeholder="e.g. Apex HealthTech Labs"
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Client Review Text *
                  </label>
                  <textarea aria-label="Client Review Text"
                    rows={3}
                    required
                    value={formData.text}
                    onChange={(e) => setFormData({ ...formData, text: e.target.value })}
                    placeholder="Describe collaboration and praise..."
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Project Reference
                    </label>
                    <input aria-label="Project Reference"
                      type="text"
                      value={formData.project_name}
                      onChange={(e) => setFormData({ ...formData, project_name: e.target.value })}
                      placeholder="e.g. GreenGuardian AI"
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Rating (Stars)
                    </label>
                    <select aria-label="Rating (Stars)"
                      value={formData.rating}
                      onChange={(e) => setFormData({ ...formData, rating: Number(e.target.value) })}
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    >
                      <option value={5}>5 Stars (★★★★★)</option>
                      <option value={4}>4 Stars (★★★★☆)</option>
                      <option value={3}>3 Stars (★★★☆☆)</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                    Avatar Image URL / Upload
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      aria-label="Avatar Image URL"
                      type="text"
                      value={formData.avatar || ''}
                      onChange={(e) => setFormData({ ...formData, avatar: e.target.value })}
                      placeholder="https://..."
                      className="flex-1 px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    />
                    <label className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 border border-gray-200 dark:border-gray-700 text-xs font-semibold cursor-pointer text-gray-700 dark:text-gray-200 shrink-0">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{isUploadingAvatar ? 'Uploading...' : 'Upload'}</span>
                      <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 items-center">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1">
                      Moderation Status
                    </label>
                    <select
                      aria-label="Moderation Status"
                      value={formData.status || 'approved'}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value as Testimonial['status'] })}
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    >
                      <option value="approved">Approved</option>
                      <option value="pending">Pending</option>
                      <option value="rejected">Rejected</option>
                    </select>
                  </div>

                  <label className="flex items-center gap-2.5 pt-5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(formData.is_featured)}
                      onChange={(e) => setFormData({ ...formData, is_featured: e.target.checked })}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                      Featured on portfolio
                    </span>
                  </label>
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
                    disabled={isSaving || isUploadingAvatar}
                    className="px-5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl shadow-md"
                  >
                    {isSaving ? 'Saving...' : editingItem ? 'Update Testimonial' : 'Save Testimonial'}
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

export default TestimonialManager;
