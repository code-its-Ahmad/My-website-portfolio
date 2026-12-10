import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Eye,
  Heart,
  ExternalLink,
  Github,
  Image as ImageIcon,
  Check,
  X,
  Upload,
  Sparkles,
  Copy,
  ArrowUp,
  ArrowDown,
  CheckSquare,
  RotateCcw,
} from 'lucide-react';
import { projectsAPI, uploadAPI, Project } from '../../api/services';
import { usePortfolio } from '../../context/PortfolioContext';
import { useSound } from '../../context/SoundContext';
import toast from 'react-hot-toast';

const ProjectManager: React.FC = () => {
  const { projects, refetch } = usePortfolio();
  const { playClick, playHover, playSuccess } = useSound();
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [featuredFilter, setFeaturedFilter] = useState<'all' | 'featured' | 'standard'>('all');
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingGallery, setIsUploadingGallery] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Form State
  const [formData, setFormData] = useState<Partial<Project>>({
    title: '',
    category: 'Full Stack Web',
    short_description: '',
    full_description: '',
    image: '',
    gallery_images: [],
    technologies: [],
    challenges: '',
    solutions: '',
    outcomes: '',
    live_url: '',
    github_url: '',
    featured: true,
    order_index: 0,
  });

  const [techInput, setTechInput] = useState('');
  const [galleryUrlInput, setGalleryUrlInput] = useState('');

  const baseCategories = ['Full Stack Web', 'Mobile & Web', 'AI/ML & Web', 'AI & Mobile', 'AI/ML', 'Mobile', 'Cloud & DevOps'];
  const dynamicProjectCategories = Array.from(
    new Set([
      ...baseCategories,
      ...projects.map((p) => p.category).filter(Boolean),
      ...(formData.category ? [formData.category] : []),
    ])
  );
  const categories = ['All', ...dynamicProjectCategories];

  const handleOpenCreate = () => {
    playClick();
    setEditingProject(null);
    setFormData({
      title: '',
      category: 'Full Stack Web',
      short_description: '',
      full_description: '',
      image: '',
      gallery_images: [],
      technologies: [],
      challenges: '',
      solutions: '',
      outcomes: '',
      live_url: '',
      github_url: '',
      featured: true,
      order_index: projects.length + 1,
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (project: Project) => {
    playClick();
    setEditingProject(project);
    setFormData({ ...project });
    setIsModalOpen(true);
  };

  const handleDuplicate = async (project: Project) => {
    playClick();
    try {
      const { id: _id, created_at: _c, views: _v, likes: _l, ...rest } = project;
      await projectsAPI.create({
        ...rest,
        title: `${project.title} (Copy)`,
        featured: false,
        order_index: projects.length + 1,
      });
      toast.success(`Duplicated "${project.title}".`);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to duplicate project.');
    }
  };

  const handleResetMetrics = async (project: Project) => {
    if (!window.confirm(`Reset views and likes counters to 0 for "${project.title}"?`)) return;
    try {
      playClick();
      await projectsAPI.update(project.id, { views: 0, likes: 0 });
      toast.success('Engagement counters reset to 0.');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reset metrics.');
    }
  };

  const handleMove = async (globalIndex: number, direction: -1 | 1) => {
    const ordered = [...projects];
    const targetIdx = globalIndex + direction;
    if (targetIdx < 0 || targetIdx >= ordered.length) return;
    playClick();
    const [moved] = ordered.splice(globalIndex, 1);
    ordered.splice(targetIdx, 0, moved);
    try {
      await projectsAPI.reorder(ordered.map((p) => p.id));
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to reorder projects.');
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedIds.length) return;
    if (!window.confirm(`Delete ${selectedIds.length} selected project(s)?`)) return;
    try {
      playClick();
      await projectsAPI.bulkDelete(selectedIds);
      setSelectedIds([]);
      toast.success('Selected projects deleted.');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to bulk delete projects.');
    }
  };

  const handleBulkFeatured = async (featured: boolean) => {
    if (!selectedIds.length) return;
    try {
      playClick();
      await projectsAPI.bulkUpdateFeatured(selectedIds, featured);
      setSelectedIds([]);
      toast.success(featured ? 'Marked selected projects as featured.' : 'Unfeatured selected projects.');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Bulk update failed.');
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsUploading(true);
      const res = await uploadAPI.uploadFile(file);
      setFormData((prev) => ({ ...prev, image: res.url }));
      toast.success('Cover image uploaded successfully!');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to upload image.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    try {
      setIsUploadingGallery(true);
      const uploadedUrls: string[] = [];
      for (const file of Array.from(files)) {
        const res = await uploadAPI.uploadFile(file);
        uploadedUrls.push(res.url);
      }
      setFormData((prev) => ({
        ...prev,
        gallery_images: [...(prev.gallery_images || []), ...uploadedUrls],
      }));
      toast.success(`Added ${uploadedUrls.length} gallery image${uploadedUrls.length > 1 ? 's' : ''}!`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to upload gallery images.');
    } finally {
      setIsUploadingGallery(false);
    }
  };

  const handleAddGalleryUrl = () => {
    const url = galleryUrlInput.trim();
    if (!url) return;
    setFormData((prev) => ({
      ...prev,
      gallery_images: prev.gallery_images?.includes(url) ? prev.gallery_images : [...(prev.gallery_images || []), url],
    }));
    setGalleryUrlInput('');
  };

  const handleRemoveGalleryImage = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      gallery_images: (prev.gallery_images || []).filter((_, i) => i !== index),
    }));
  };

  const handleToggleFeatured = async (project: Project) => {
    playClick();
    try {
      await projectsAPI.update(project.id, { featured: !project.featured });
      toast.success(project.featured ? 'Removed from featured projects.' : 'Project marked as featured!');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update featured status.');
    }
  };

  const handleAddTech = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && techInput.trim()) {
      e.preventDefault();
      if (!formData.technologies?.includes(techInput.trim())) {
        setFormData((prev) => ({
          ...prev,
          technologies: [...(prev.technologies || []), techInput.trim()],
        }));
      }
      setTechInput('');
    }
  };

  const handleRemoveTech = (tech: string) => {
    setFormData((prev) => ({
      ...prev,
      technologies: prev.technologies?.filter((t) => t !== tech) || [],
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.title || !formData.category || !formData.short_description) {
      toast.error('Please fill in all required fields.');
      return;
    }

    const payload = {
      ...formData,
      full_description: formData.full_description || formData.short_description,
    };

    try {
      setIsSaving(true);
      if (editingProject) {
        await projectsAPI.update(editingProject.id, payload);
        toast.success('Project updated successfully!');
      } else {
        await projectsAPI.create(payload);
        toast.success('Project created successfully!');
      }
      playSuccess();
      setIsModalOpen(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save project.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: number, title: string) => {
    playClick();
    if (!window.confirm(`Are you sure you want to delete "${title}"?`)) return;

    try {
      await projectsAPI.delete(id);
      setSelectedIds((prev) => prev.filter((pid) => pid !== id));
      toast.success('Project deleted.');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete project.');
    }
  };

  const filteredProjects = projects.filter((p) => {
    const matchesCategory = categoryFilter === 'All' || p.category === categoryFilter;
    const matchesFeatured =
      featuredFilter === 'all' || (featuredFilter === 'featured' ? p.featured : !p.featured);
    const matchesSearch =
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.short_description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.technologies.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesFeatured && matchesSearch;
  });

  return (
    <div className="space-y-6">
      {/* Header Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">Projects Management</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Create, edit, duplicate, reorder, and bulk-manage all projects in Supabase.
          </p>
        </div>

        <button
          aria-label="Add new project"
          onClick={handleOpenCreate}
          onMouseEnter={playHover}
          className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-sm shadow-md shadow-blue-500/20 transition-all self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Add New Project</span>
        </button>
      </div>

      {/* Search, Featured & Category Filter Bar */}
      <div className="space-y-3 p-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm">
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
          <div className="relative flex-1 md:max-w-sm">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects or technologies..."
              className="w-full pl-10 pr-4 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 text-gray-900 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {(['all', 'featured', 'standard'] as const).map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setFeaturedFilter(tier)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                  featuredFilter === tier
                    ? 'bg-indigo-600 text-white'
                    : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'
                }`}
              >
                {tier}
              </button>
            ))}

            {selectedIds.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => handleBulkFeatured(true)}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold"
                >
                  Feature ({selectedIds.length})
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

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => {
                playClick();
                setCategoryFilter(cat);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                categoryFilter === cat
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Projects Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredProjects.map((project) => {
          const globalIndex = projects.findIndex((p) => p.id === project.id);
          const isSelected = selectedIds.includes(project.id);
          return (
          <div
            key={project.id}
            className={`flex flex-col justify-between rounded-2xl bg-white dark:bg-gray-900 border overflow-hidden shadow-sm hover:shadow-xl transition-all ${
              isSelected
                ? 'border-blue-500 ring-2 ring-blue-500/20'
                : 'border-gray-200 dark:border-gray-800'
            }`}
          >
            {/* Card Header & Image */}
            <div>
              <div className="relative h-44 w-full bg-gradient-to-br from-slate-800 via-slate-900 to-indigo-950 overflow-hidden group">
                {project.image ? (
                  <img
                    src={project.image}
                    alt={project.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-gray-400 text-xs gap-1">
                    <ImageIcon className="w-8 h-8 opacity-50" />
                    <span>No cover image</span>
                  </div>
                )}
                <div className="absolute top-3 left-3 flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={`Select ${project.title}`}
                    onClick={() => toggleSelect(project.id)}
                    className={`p-1 rounded-md border backdrop-blur-md transition-colors ${
                      isSelected
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-black/50 border-white/30 text-transparent hover:border-white'
                    }`}
                  >
                    <CheckSquare className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-black/60 backdrop-blur-md text-white">
                    {project.category}
                  </span>
                  {project.featured && (
                    <span className="px-2 py-1 rounded-full text-[10px] font-bold bg-amber-500 text-white flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> Featured
                    </span>
                  )}
                </div>
              </div>

              {/* Card Body */}
              <div className="p-5 space-y-3">
                <h3 className="font-bold text-base text-gray-900 dark:text-white line-clamp-1">
                  {project.title}
                </h3>
                <p className="text-xs text-gray-600 dark:text-gray-400 line-clamp-2 leading-relaxed">
                  {project.short_description}
                </p>

                {/* Tech Chips */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {project.technologies?.slice(0, 4).map((tech) => (
                    <span
                      key={tech}
                      className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-900/50"
                    >
                      {tech}
                    </span>
                  ))}
                  {project.technologies?.length > 4 && (
                    <span className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-gray-100 dark:bg-gray-800 text-gray-500">
                      +{project.technologies.length - 4}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Card Footer Actions */}
            <div className="p-3.5 bg-gray-50 dark:bg-gray-800/40 border-t border-gray-100 dark:border-gray-800/80 flex items-center justify-between gap-2">
              <div className="flex items-center space-x-2.5 text-xs text-gray-500">
                <span className="flex items-center gap-1" title="Views">
                  <Eye className="w-3.5 h-3.5" /> {project.views || 0}
                </span>
                <span className="flex items-center gap-1 text-pink-500" title="Likes">
                  <Heart className="w-3.5 h-3.5 fill-pink-500" /> {project.likes || 0}
                </span>
                <button
                  type="button"
                  onClick={() => handleResetMetrics(project)}
                  title="Reset views and likes to 0"
                  className="p-1 rounded text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>

              <div className="flex items-center space-x-0.5">
                <button
                  type="button"
                  disabled={globalIndex <= 0}
                  onClick={() => handleMove(globalIndex, -1)}
                  title="Move up"
                  className="p-1 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-30"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={globalIndex === -1 || globalIndex >= projects.length - 1}
                  onClick={() => handleMove(globalIndex, 1)}
                  title="Move down"
                  className="p-1 rounded-lg text-gray-400 hover:text-gray-700 dark:hover:text-gray-200 disabled:opacity-30"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  aria-label="Toggle featured project"
                  onClick={() => handleToggleFeatured(project)}
                  title={project.featured ? 'Remove featured flag' : 'Mark as featured'}
                  className={`p-1.5 rounded-lg transition-colors ${
                    project.featured
                      ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                      : 'text-gray-400 hover:text-amber-500 hover:bg-amber-50 dark:hover:bg-amber-950/30'
                  }`}
                >
                  <Sparkles className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Duplicate project"
                  onClick={() => handleDuplicate(project)}
                  title="Duplicate Project"
                  className="p-1.5 rounded-lg text-gray-500 hover:text-indigo-500 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
                <button
                  aria-label="Edit project"
                  onClick={() => handleOpenEdit(project)}
                  className="p-1.5 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors"
                  title="Edit Project"
                >
                  <Edit2 className="w-4 h-4" />
                </button>
                <button
                  aria-label="Delete project"
                  onClick={() => handleDelete(project.id, project.title)}
                  className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors"
                  title="Delete Project"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
          );
        })}
        {filteredProjects.length === 0 && (
          <div className="col-span-full py-12 text-center rounded-2xl bg-white dark:bg-gray-900 border border-dashed border-gray-200 dark:border-gray-800 text-sm text-gray-400">
            No projects match your current filters. Click "Add New Project" to publish one.
          </div>
        )}
      </div>

      {/* Create / Edit Project Modal */}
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
              className="relative w-full max-w-3xl bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-800 overflow-hidden z-10 max-h-[90vh] flex flex-col"
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
            >
              {/* Modal Header */}
              <div className="p-6 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
                <h3 className="font-bold text-lg text-gray-900 dark:text-white">
                  {editingProject ? 'Edit Project' : 'Create New Project'}
                </h3>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 rounded-xl text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Form */}
              <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                      Project Title *
                    </label>
                    <input aria-label="Project Title"
                      type="text"
                      required
                      value={formData.title}
                      onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                      placeholder="e.g. GreenGuardian AI"
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                      Category *
                    </label>
                    <input
                      aria-label="Category"
                      type="text"
                      list="project-category-suggestions"
                      required
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                      placeholder="Select or type custom..."
                      className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                    />
                    <datalist id="project-category-suggestions">
                      {dynamicProjectCategories.map((cat) => (
                        <option key={cat} value={cat} />
                      ))}
                    </datalist>
                  </div>
                </div>

                {/* Short Description */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                    Short Description (Summary) *
                  </label>
                  <textarea aria-label="Short Description (Summary)"
                    rows={2}
                    required
                    value={formData.short_description}
                    onChange={(e) => setFormData({ ...formData, short_description: e.target.value })}
                    placeholder="Brief 1-2 sentence overview of the project..."
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Full Case Study Description */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                    Full Case Study Description
                  </label>
                  <textarea aria-label="Full Case Study Description"
                    rows={4}
                    value={formData.full_description}
                    onChange={(e) => setFormData({ ...formData, full_description: e.target.value })}
                    placeholder="Comprehensive explanation of architecture, technical specifications, and system design..."
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Cover Image & Upload */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                    Cover Image URL / Upload
                  </label>
                  <div className="flex items-center gap-3">
                    <input aria-label="Cover Image URL / Upload"
                      type="text"
                      value={formData.image}
                      onChange={(e) => setFormData({ ...formData, image: e.target.value })}
                      placeholder="/assets/project1.png or https://..."
                      className="flex-1 px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    />
                    <label className="flex items-center gap-2 px-4 py-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl text-xs font-semibold cursor-pointer border border-gray-200 dark:border-gray-700">
                      <Upload className="w-4 h-4" />
                      <span>{isUploading ? 'Uploading...' : 'Upload'}</span>
                      <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
                    </label>
                  </div>
                </div>

                {/* Gallery Images */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                    Gallery Screenshots ({formData.gallery_images?.length || 0})
                  </label>
                  <div className="flex items-center gap-2 mb-2">
                    <input
                      aria-label="Gallery Image URL"
                      type="text"
                      value={galleryUrlInput}
                      onChange={(e) => setGalleryUrlInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddGalleryUrl();
                        }
                      }}
                      placeholder="Add screenshot URL and press Add..."
                      className="flex-1 px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={handleAddGalleryUrl}
                      className="px-3 py-2 bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-800 dark:text-white rounded-xl text-xs font-semibold"
                    >
                      Add
                    </button>
                    <label className="flex items-center gap-1.5 px-3 py-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-xl text-xs font-semibold cursor-pointer border border-gray-200 dark:border-gray-700">
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>{isUploadingGallery ? 'Uploading...' : 'Upload'}</span>
                      <input type="file" accept="image/*" multiple onChange={handleGalleryUpload} className="hidden" />
                    </label>
                  </div>
                  {formData.gallery_images && formData.gallery_images.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {formData.gallery_images.map((url, idx) => (
                        <div key={`${url}-${idx}`} className="relative group w-20 h-14 rounded-lg overflow-hidden border border-gray-200 dark:border-gray-700 bg-gray-100 dark:bg-gray-800">
                          <img src={url} alt={`Gallery ${idx + 1}`} className="w-full h-full object-cover" />
                          <button
                            type="button"
                            aria-label={`Remove gallery image ${idx + 1}`}
                            onClick={() => handleRemoveGalleryImage(idx)}
                            className="absolute top-0.5 right-0.5 p-0.5 rounded-full bg-black/70 text-white hover:bg-red-600"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Tech Stack Tags */}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                    Tech Stack (Type and press Enter)
                  </label>
                  <div className="flex flex-wrap gap-2 p-2 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 min-h-[44px]">
                    {formData.technologies?.map((tech) => (
                      <span
                        key={tech}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20"
                      >
                        {tech}
                        <button type="button" onClick={() => handleRemoveTech(tech)}>
                          <X className="w-3 h-3 hover:text-red-500" />
                        </button>
                      </span>
                    ))}
                    <input
                      type="text"
                      value={techInput}
                      onChange={(e) => setTechInput(e.target.value)}
                      onKeyDown={handleAddTech}
                      placeholder="Add tech (e.g. Next.js)..."
                      className="flex-1 min-w-[120px] bg-transparent text-xs text-gray-900 dark:text-white focus:outline-none p-1"
                    />
                  </div>
                </div>

                {/* Case Study Details: Challenges, Solutions, Outcomes */}
                <div className="space-y-4 pt-2 border-t border-gray-100 dark:border-gray-800">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-gray-400">
                    Case Study Highlights
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                        Challenges Faced
                      </label>
                      <textarea aria-label="Challenges Faced"
                        rows={2}
                        value={formData.challenges}
                        onChange={(e) => setFormData({ ...formData, challenges: e.target.value })}
                        placeholder="Technical hurdles..."
                        className="w-full p-2 text-xs rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                        Solutions Built
                      </label>
                      <textarea aria-label="Solutions Built"
                        rows={2}
                        value={formData.solutions}
                        onChange={(e) => setFormData({ ...formData, solutions: e.target.value })}
                        placeholder="Engineering approach..."
                        className="w-full p-2 text-xs rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-600 dark:text-gray-400 mb-1">
                        Measurable Outcomes
                      </label>
                      <textarea aria-label="Measurable Outcomes"
                        rows={2}
                        value={formData.outcomes}
                        onChange={(e) => setFormData({ ...formData, outcomes: e.target.value })}
                        placeholder="Metrics & results..."
                        className="w-full p-2 text-xs rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>

                {/* Live URL & GitHub URL */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                      Live Demo URL
                    </label>
                    <input aria-label="Live Demo URL"
                      type="text"
                      value={formData.live_url}
                      onChange={(e) => setFormData({ ...formData, live_url: e.target.value })}
                      placeholder="https://..."
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 dark:text-gray-300 mb-1.5">
                      GitHub Repository URL
                    </label>
                    <input aria-label="GitHub Repository URL"
                      type="text"
                      value={formData.github_url}
                      onChange={(e) => setFormData({ ...formData, github_url: e.target.value })}
                      placeholder="https://github.com/..."
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Featured Checkbox & Order Index */}
                <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-gray-800">
                  <label className="flex items-center space-x-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(formData.featured)}
                      onChange={(e) => setFormData({ ...formData, featured: e.target.checked })}
                      className="w-4 h-4 text-blue-600 rounded"
                    />
                    <span className="text-sm font-semibold text-gray-900 dark:text-white">
                      Featured on Homepage Hero & Top Showcase
                    </span>
                  </label>

                  <div className="flex items-center space-x-2">
                    <span className="text-xs text-gray-500">Order:</span>
                    <input
                      type="number"
                      value={formData.order_index}
                      onChange={(e) => setFormData({ ...formData, order_index: Number(e.target.value) })}
                      className="w-16 px-2 py-1 text-xs rounded-lg bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-center"
                    />
                  </div>
                </div>

                {/* Actions */}
                <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-800">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2 text-sm font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving || isUploading || isUploadingGallery}
                    className="px-6 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl shadow-md shadow-blue-500/20"
                  >
                    {isSaving ? 'Saving...' : editingProject ? 'Update Project' : 'Create Project'}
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

export default ProjectManager;
