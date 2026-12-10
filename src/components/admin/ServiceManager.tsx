import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { motion, AnimatePresence, Reorder } from 'framer-motion';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Code,
  Brain,
  Smartphone,
  Database,
  Globe,
  Zap,
  X,
  Check,
  GripVertical,
  ArrowUpDown,
  Lock,
  Cpu,
  TrendingUp,
  Layers,
  Tag,
  Power,
  TicketPercent,
  Calculator,
  Package,
  Save,
  Copy,
} from 'lucide-react';
import {
  servicesAPI,
  siteSettingsAPI,
  promoCodesAPI,
  Service,
  ServicePackageOption,
  ServiceAddon,
  EstimatorConfig,
  PromoCode,
} from '../../api/services';
import { usePortfolio } from '../../context/PortfolioContext';
import { useSound } from '../../context/SoundContext';
import toast from 'react-hot-toast';

const ICON_MAP: Record<string, React.ReactNode> = {
  Code: <Code className="w-5 h-5" />,
  Brain: <Brain className="w-5 h-5" />,
  Smartphone: <Smartphone className="w-5 h-5" />,
  Database: <Database className="w-5 h-5" />,
  Globe: <Globe className="w-5 h-5" />,
  Zap: <Zap className="w-5 h-5" />,
  Lock: <Lock className="w-5 h-5" />,
  Cpu: <Cpu className="w-5 h-5" />,
  TrendingUp: <TrendingUp className="w-5 h-5" />,
  Layers: <Layers className="w-5 h-5" />,
};

const ICON_OPTIONS = Object.keys(ICON_MAP);
const CATEGORY_SUGGESTIONS = ['web', 'ai', 'mobile', 'cloud', 'design', 'api'];

const EMPTY_ESTIMATOR: EstimatorConfig = {
  enabled: true,
  currency: 'USD',
  base_projects: [],
  features: [],
  urgency_multipliers: [],
  client_tiers: [],
};

const ServiceManager: React.FC = () => {
  const { services, siteSettings, refetch } = usePortfolio();
  const { playClick, playHover, playSuccess } = useSound();

  const [activeTab, setActiveTab] = useState<'catalog' | 'estimator' | 'promos'>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [sortBy, setSortBy] = useState<'order' | 'title' | 'price'>('order');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [isDeleting, setIsDeleting] = useState<number | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [isReorderMode, setIsReorderMode] = useState(false);
  const [orderedServices, setOrderedServices] = useState<Service[]>([]);

  // Service Form State
  const [formData, setFormData] = useState<Partial<Service>>({
    title: '',
    icon: 'Code',
    description: '',
    features: [],
    starting_price: '',
    timeline_estimate: '',
    category: 'web',
    badge: '',
    packages: [],
    addons: [],
    is_active: true,
    order_index: 0,
  });
  const [featureInput, setFeatureInput] = useState('');
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});

  // Estimator Config State (stored in site_settings)
  const [estimator, setEstimator] = useState<EstimatorConfig>(EMPTY_ESTIMATOR);
  const [isSavingEstimator, setIsSavingEstimator] = useState(false);

  // Promo Codes State (promo_codes table)
  const [promos, setPromos] = useState<PromoCode[]>([]);
  const [isLoadingPromos, setIsLoadingPromos] = useState(false);
  const [newPromo, setNewPromo] = useState({
    code: '',
    discount_percent: 15,
    description: '',
    max_uses: '',
    expires_at: '',
  });
  const [isSavingPromo, setIsSavingPromo] = useState(false);

  useEffect(() => {
    if (siteSettings?.estimator_config) {
      setEstimator({ ...EMPTY_ESTIMATOR, ...siteSettings.estimator_config });
    }
  }, [siteSettings]);

  const loadPromos = useCallback(async () => {
    try {
      setIsLoadingPromos(true);
      const list = await promoCodesAPI.list();
      setPromos(list);
    } catch (err) {
      console.error('Failed to load promo codes:', err);
    } finally {
      setIsLoadingPromos(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === 'promos') {
      void loadPromos();
    }
  }, [activeTab, loadPromos]);

  const dynamicCategories = useMemo(
    () => [
      'All',
      ...Array.from(
        new Set([...CATEGORY_SUGGESTIONS, ...services.map((s) => s.category || 'web')]),
      ),
    ],
    [services],
  );

  const filteredServices = useMemo(() => {
    let result = [...services];

    if (categoryFilter !== 'All') {
      result = result.filter((s) => (s.category || 'web') === categoryFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.description.toLowerCase().includes(q) ||
          s.features?.some((f) => f.toLowerCase().includes(q)),
      );
    }

    result.sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'price') {
        const pa = parseFloat((a.starting_price || '0').replace(/[^0-9.]/g, '')) || 0;
        const pb = parseFloat((b.starting_price || '0').replace(/[^0-9.]/g, '')) || 0;
        return pb - pa;
      }
      return (a.order_index || 0) - (b.order_index || 0);
    });

    return result;
  }, [services, categoryFilter, searchQuery, sortBy]);

  const stats = useMemo(
    () => ({
      total: services.length,
      active: services.filter((s) => s.is_active !== false).length,
      features: services.reduce((sum, s) => sum + (s.features?.length || 0), 0),
    }),
    [services],
  );

  const validateForm = (): boolean => {
    const errors: Record<string, string> = {};
    if (!formData.title?.trim()) errors.title = 'Title is required';
    if (!formData.description?.trim()) errors.description = 'Description is required';
    else if (formData.description.trim().length < 20)
      errors.description = 'Description must be at least 20 characters';
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleOpenCreate = () => {
    playClick();
    setEditingService(null);
    setFormData({
      title: '',
      icon: 'Code',
      description: '',
      features: [],
      starting_price: '',
      timeline_estimate: '',
      category: 'web',
      badge: '',
      packages: [],
      addons: [],
      is_active: true,
      order_index: services.length + 1,
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  const handleOpenEdit = (service: Service) => {
    playClick();
    setEditingService(service);
    setFormData({
      title: service.title,
      icon: service.icon || 'Code',
      description: service.description,
      features: [...(service.features || [])],
      starting_price: service.starting_price || '',
      timeline_estimate: service.timeline_estimate || '',
      category: service.category || 'web',
      badge: service.badge || '',
      packages: JSON.parse(JSON.stringify(service.packages || [])) as ServicePackageOption[],
      addons: JSON.parse(JSON.stringify(service.addons || [])) as ServiceAddon[],
      is_active: service.is_active !== false,
      order_index: service.order_index || 0,
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  const handleToggleActive = async (service: Service) => {
    playClick();
    try {
      const nextActive = service.is_active === false;
      await servicesAPI.update(service.id, { is_active: nextActive });
      toast.success(nextActive ? `"${service.title}" published.` : `"${service.title}" hidden from public site.`);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to toggle visibility.');
    }
  };

  const handleAddFeature = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && featureInput.trim()) {
      e.preventDefault();
      const val = featureInput.trim();
      if (!formData.features?.includes(val)) {
        setFormData((prev) => ({
          ...prev,
          features: [...(prev.features || []), val],
        }));
      }
      setFeatureInput('');
    }
  };

  const handleRemoveFeature = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      features: prev.features?.filter((_, i) => i !== index) || [],
    }));
  };

  const addPackageTier = () => {
    const next: ServicePackageOption = {
      name: '',
      price: 999,
      delivery: '2 weeks',
      description: '',
      features: [],
    };
    setFormData((prev) => ({ ...prev, packages: [...(prev.packages || []), next] }));
  };

  const updatePackageTier = (idx: number, patch: Partial<ServicePackageOption>) => {
    setFormData((prev) => ({
      ...prev,
      packages: (prev.packages || []).map((pkg, i) => (i === idx ? { ...pkg, ...patch } : pkg)),
    }));
  };

  const removePackageTier = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      packages: (prev.packages || []).filter((_, i) => i !== idx),
    }));
  };

  const addAddonItem = () => {
    const next: ServiceAddon = {
      id: `addon-${Date.now()}`,
      name: '',
      price: 299,
      timelineImpact: '+2 days',
    };
    setFormData((prev) => ({ ...prev, addons: [...(prev.addons || []), next] }));
  };

  const updateAddonItem = (idx: number, patch: Partial<ServiceAddon>) => {
    setFormData((prev) => ({
      ...prev,
      addons: (prev.addons || []).map((a, i) => (i === idx ? { ...a, ...patch } : a)),
    }));
  };

  const removeAddonItem = (idx: number) => {
    setFormData((prev) => ({
      ...prev,
      addons: (prev.addons || []).filter((_, i) => i !== idx),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateForm()) return;

    const cleanPayload: Partial<Service> = {
      title: formData.title?.trim() || '',
      icon: formData.icon || 'Code',
      description: formData.description?.trim() || '',
      features: (formData.features || []).filter(Boolean),
      starting_price: formData.starting_price?.trim() || undefined,
      timeline_estimate: formData.timeline_estimate?.trim() || undefined,
      category: formData.category?.trim() || 'web',
      badge: formData.badge?.trim() || null,
      packages: (formData.packages || []).filter((p) => p.name.trim()),
      addons: (formData.addons || []).filter((a) => a.name.trim()),
      is_active: formData.is_active !== false,
      order_index: Number(formData.order_index || 0),
    };

    try {
      setIsSaving(true);
      if (editingService) {
        await servicesAPI.update(editingService.id, cleanPayload);
        toast.success(`"${cleanPayload.title}" updated successfully!`);
      } else {
        await servicesAPI.create(cleanPayload);
        toast.success(`"${cleanPayload.title}" created successfully!`);
      }
      playSuccess();
      setIsModalOpen(false);
      refetch();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to save service.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: number, title: string) => {
    playClick();
    if (!window.confirm(`Delete "${title}"? This action cannot be undone.`)) return;

    setIsDeleting(id);
    try {
      await servicesAPI.delete(id);
      toast.success(`"${title}" deleted.`);
      setSelectedIds((prev) => {
        const n = new Set(prev);
        n.delete(id);
        return n;
      });
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete service.');
    } finally {
      setIsDeleting(null);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    if (!window.confirm(`Delete ${selectedIds.size} selected service(s)?`)) return;

    try {
      await servicesAPI.bulkDelete(Array.from(selectedIds));
      toast.success(`${selectedIds.size} service(s) deleted.`);
      setSelectedIds(new Set());
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Some deletions failed.');
    }
  };

  const handleDuplicate = async (service: Service) => {
    playClick();
    try {
      await servicesAPI.create({
        title: `${service.title} (Copy)`,
        icon: service.icon,
        description: service.description,
        features: [...(service.features || [])],
        starting_price: service.starting_price,
        timeline_estimate: service.timeline_estimate,
        category: service.category || 'web',
        badge: service.badge || null,
        packages: service.packages || [],
        addons: service.addons || [],
        is_active: false,
        order_index: services.length + 1,
      });
      toast.success(`"${service.title}" duplicated as hidden draft!`);
      playSuccess();
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to duplicate service.');
    }
  };

  const handleSaveOrder = async () => {
    try {
      setIsSaving(true);
      await servicesAPI.reorder(orderedServices.map((s) => s.id));
      toast.success('Display order updated!');
      setIsReorderMode(false);
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save order.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveEstimator = async () => {
    try {
      playClick();
      setIsSavingEstimator(true);
      await siteSettingsAPI.upsert({ estimator_config: estimator });
      playSuccess();
      toast.success('Scope Estimator configuration saved to Supabase!');
      refetch();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save estimator config.');
    } finally {
      setIsSavingEstimator(false);
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPromo.code.trim()) {
      toast.error('Promo code is required.');
      return;
    }
    try {
      playClick();
      setIsSavingPromo(true);
      await promoCodesAPI.create({
        code: newPromo.code.trim().toUpperCase(),
        discount_percent: Number(newPromo.discount_percent),
        description: newPromo.description.trim(),
        max_uses: newPromo.max_uses ? Number(newPromo.max_uses) : null,
        expires_at: newPromo.expires_at ? new Date(newPromo.expires_at).toISOString() : null,
        is_active: true,
      });
      playSuccess();
      toast.success(`Promo code ${newPromo.code.trim().toUpperCase()} created!`);
      setNewPromo({ code: '', discount_percent: 15, description: '', max_uses: '', expires_at: '' });
      void loadPromos();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create promo code.');
    } finally {
      setIsSavingPromo(false);
    }
  };

  const togglePromoActive = async (promo: PromoCode) => {
    try {
      await promoCodesAPI.update(promo.id, { is_active: !promo.is_active });
      toast.success(promo.is_active ? 'Promo deactivated.' : 'Promo activated!');
      void loadPromos();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to update promo code.');
    }
  };

  const deletePromo = async (id: number, code: string) => {
    if (!window.confirm(`Delete promo code "${code}"?`)) return;
    try {
      await promoCodesAPI.delete(id);
      toast.success('Promo code removed.');
      void loadPromos();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete promo code.');
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Sub-Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-gray-900 dark:text-white">Services, Packages & Pricing</h2>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            Manage service cards, multi-tier packages, add-ons, interactive scope estimator pricing, and promo codes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'catalog', label: 'Services Catalog', icon: Package },
            { id: 'estimator', label: 'Scope Estimator', icon: Calculator },
            { id: 'promos', label: 'Promo Codes', icon: TicketPercent },
          ].map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  playClick();
                  setActiveTab(tab.id as typeof activeTab);
                }}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                  activeTab === tab.id
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20'
                    : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-800 hover:bg-gray-100 dark:hover:bg-gray-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: SERVICES CATALOG */}
      {activeTab === 'catalog' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="grid grid-cols-3 gap-3 flex-1">
              {[
                { label: 'Total Services', value: stats.total, color: 'text-blue-600 dark:text-blue-400' },
                { label: 'Published Live', value: stats.active, color: 'text-emerald-600 dark:text-emerald-400' },
                { label: 'Deliverables', value: stats.features, color: 'text-purple-600 dark:text-purple-400' },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="p-3 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 text-center"
                >
                  <div className={`text-lg font-extrabold ${stat.color}`}>{stat.value}</div>
                  <div className="text-[10px] font-bold text-gray-400 uppercase">{stat.label}</div>
                </div>
              ))}
            </div>

            <div className="flex items-center gap-2 self-start sm:self-center">
              {isReorderMode ? (
                <>
                  <button
                    onClick={() => {
                      setIsReorderMode(false);
                      playClick();
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-600 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 rounded-xl"
                  >
                    <X className="w-3.5 h-3.5" /> Cancel
                  </button>
                  <button
                    onClick={handleSaveOrder}
                    disabled={isSaving}
                    className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl shadow-md"
                  >
                    <Check className="w-3.5 h-3.5" /> Save Order
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => {
                      setIsReorderMode(true);
                      setOrderedServices([...services]);
                      playClick();
                    }}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-gray-600 dark:text-gray-400 bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl hover:bg-gray-100 dark:hover:bg-gray-800"
                  >
                    <ArrowUpDown className="w-3.5 h-3.5" /> Reorder
                  </button>
                  <button
                    aria-label="Add new service"
                    onClick={handleOpenCreate}
                    onMouseEnter={playHover}
                    className="flex items-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-sm shadow-md shadow-blue-500/20"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Service</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Search, Category Filter & Bulk Delete */}
          <div className="space-y-3 p-4 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm">
            <div className="flex flex-col md:flex-row items-center justify-between gap-3">
              <div className="relative w-full md:w-80">
                <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search services, deliverables..."
                  className="w-full pl-10 pr-4 py-2 text-sm bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-gray-900 dark:text-white"
                />
              </div>
              <div className="flex items-center gap-2 w-full md:w-auto">
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as typeof sortBy);
                    playClick();
                  }}
                  className="px-3 py-2 text-xs font-semibold bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 rounded-xl border border-gray-200 dark:border-gray-700"
                >
                  <option value="order">Sort: Display Order</option>
                  <option value="title">Sort: Title A-Z</option>
                  <option value="price">Sort: Price High-Low</option>
                </select>
                {selectedIds.size > 0 && (
                  <button
                    onClick={handleBulkDelete}
                    className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete ({selectedIds.size})
                  </button>
                )}
              </div>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
              {dynamicCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold uppercase tracking-wide whitespace-nowrap ${
                    categoryFilter === cat
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {isReorderMode ? (
            <div className="space-y-2">
              <p className="text-xs text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                <GripVertical className="w-3.5 h-3.5" />
                Drag services to reorder display priority on the public site.
              </p>
              <Reorder.Group axis="y" values={orderedServices} onReorder={setOrderedServices} className="space-y-2">
                {orderedServices.map((service, idx) => (
                  <Reorder.Item key={service.id} value={service} className="list-none">
                    <div className="flex items-center gap-3 p-3 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm cursor-grab active:cursor-grabbing">
                      <GripVertical className="w-4 h-4 text-gray-400" />
                      <span className="w-6 h-6 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center text-xs font-bold">
                        {idx + 1}
                      </span>
                      <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-blue-500 to-indigo-600 text-white flex items-center justify-center shrink-0">
                        {ICON_MAP[service.icon] || <Code className="w-4 h-4" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-sm text-gray-900 dark:text-white truncate">{service.title}</div>
                        <div className="text-[10px] text-gray-400">{service.starting_price || 'Custom Quote'}</div>
                      </div>
                    </div>
                  </Reorder.Item>
                ))}
              </Reorder.Group>
            </div>
          ) : filteredServices.length === 0 ? (
            <div className="text-center py-16 rounded-2xl bg-white dark:bg-gray-900 border border-dashed border-gray-200 dark:border-gray-800">
              <Code className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto mb-3" />
              <p className="text-sm font-semibold text-gray-500 dark:text-gray-400">
                {searchQuery ? 'No services match your search.' : 'No services published yet. Click "Add Service" to create one.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredServices.map((service, index) => {
                const isSelected = selectedIds.has(service.id);
                const isPreviewing = previewId === service.id;
                const isActive = service.is_active !== false;
                return (
                  <motion.div
                    key={service.id}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`relative p-5 rounded-2xl bg-white dark:bg-gray-900 border shadow-sm hover:shadow-xl transition-all flex flex-col justify-between space-y-4 ${
                      isSelected
                        ? 'border-blue-500 ring-2 ring-blue-500/20'
                        : !isActive
                          ? 'border-gray-200 dark:border-gray-800 opacity-75'
                          : 'border-gray-200 dark:border-gray-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => toggleSelect(service.id)}
                          aria-label={`Select ${service.title}`}
                          className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition-all ${
                            isSelected ? 'bg-blue-500 border-blue-500' : 'border-gray-300 dark:border-gray-600 hover:border-blue-400'
                          }`}
                        >
                          {isSelected && <Check className="w-3 h-3 text-white" />}
                        </button>
                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300">
                          {service.category || 'web'}
                        </span>
                        {service.badge && (
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400">
                            {service.badge}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(service)}
                        title={isActive ? 'Published on site (click to hide)' : 'Hidden draft (click to publish)'}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          isActive
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-gray-200 dark:bg-gray-800 text-gray-500'
                        }`}
                      >
                        <Power className="w-3 h-3" />
                        {isActive ? 'Live' : 'Hidden'}
                      </button>
                    </div>

                    <div className="space-y-3">
                      <div className="flex items-start gap-3">
                        <div className="w-11 h-11 rounded-xl bg-gradient-to-tr from-blue-500 to-indigo-600 text-white flex items-center justify-center shadow-md shrink-0">
                          {ICON_MAP[service.icon] || <Code className="w-5 h-5" />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="font-bold text-sm text-gray-900 dark:text-white line-clamp-1">{service.title}</h3>
                          <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-0.5 line-clamp-2 leading-relaxed">
                            {service.description}
                          </p>
                        </div>
                      </div>

                      {service.features && service.features.length > 0 && (
                        <div className={`space-y-1 pt-2 border-t border-gray-100 dark:border-gray-800 ${isPreviewing ? '' : 'max-h-24 overflow-hidden'}`}>
                          {service.features.map((feat, i) => (
                            <div key={i} className="flex items-start gap-1.5 text-[11px] text-gray-600 dark:text-gray-300">
                              <Check className="w-3 h-3 text-emerald-500 shrink-0 mt-0.5" />
                              <span className="line-clamp-1">{feat}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {service.features && service.features.length > 3 && (
                        <button
                          onClick={() => setPreviewId(isPreviewing ? null : service.id)}
                          className="text-[10px] font-semibold text-blue-500 hover:text-blue-600"
                        >
                          {isPreviewing ? 'Show less' : `Show all ${service.features.length} features`}
                        </button>
                      )}

                      <div className="flex items-center gap-2 text-[10px] text-gray-500 dark:text-gray-400">
                        <span>{service.packages?.length || 0} tier(s)</span>
                        <span>·</span>
                        <span>{service.addons?.length || 0} add-on(s)</span>
                        <span>·</span>
                        <span>Order #{service.order_index || index + 1}</span>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-gray-100 dark:border-gray-800 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-extrabold text-blue-600 dark:text-blue-400">
                          {service.starting_price || 'Custom Quote'}
                        </span>
                        <span className="text-gray-400 font-medium text-[11px]">
                          {service.timeline_estimate || 'Flexible timeline'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between pt-1">
                        <button
                          onClick={() => handleDuplicate(service)}
                          className="flex items-center gap-1 text-[10px] font-semibold text-gray-400 hover:text-blue-500"
                        >
                          <Copy className="w-3 h-3" /> Duplicate
                        </button>
                        <div className="flex items-center gap-1">
                          <button
                            aria-label="Edit service"
                            onClick={() => handleOpenEdit(service)}
                            className="p-1.5 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            aria-label="Delete service"
                            onClick={() => handleDelete(service.id, service.title)}
                            disabled={isDeleting === service.id}
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SCOPE ESTIMATOR CONFIGURATION */}
      {activeTab === 'estimator' && (
        <div className="p-6 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-100 dark:border-gray-800 pb-4">
            <div>
              <h3 className="font-bold text-base text-gray-900 dark:text-white">Interactive Project Scope Estimator</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                Configure base project types, add-on features, urgency multipliers, and client tier discounts stored in Supabase `site_settings`.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={estimator.enabled}
                  onChange={(e) => setEstimator({ ...estimator, enabled: e.target.checked })}
                  className="rounded text-blue-600"
                />
                <span>Estimator Enabled</span>
              </label>
              <button
                type="button"
                disabled={isSavingEstimator}
                onClick={handleSaveEstimator}
                className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{isSavingEstimator ? 'Saving...' : 'Save Estimator Config'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Base Project Types */}
            <div className="space-y-3 p-4 rounded-xl bg-gray-50 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-800">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-gray-300">
                  Base Project Categories
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    setEstimator({
                      ...estimator,
                      base_projects: [
                        ...estimator.base_projects,
                        { id: `proj-${Date.now()}`, label: '', basePrice: 1000, baseWeeks: 3 },
                      ],
                    })
                  }
                  className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
              {estimator.base_projects.map((bp, idx) => (
                <div key={bp.id} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={bp.label}
                    onChange={(e) =>
                      setEstimator({
                        ...estimator,
                        base_projects: estimator.base_projects.map((item, i) =>
                          i === idx ? { ...item, label: e.target.value } : item,
                        ),
                      })
                    }
                    placeholder="Label"
                    className="col-span-6 px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
                  />
                  <input
                    type="number"
                    value={bp.basePrice}
                    onChange={(e) =>
                      setEstimator({
                        ...estimator,
                        base_projects: estimator.base_projects.map((item, i) =>
                          i === idx ? { ...item, basePrice: Number(e.target.value) } : item,
                        ),
                      })
                    }
                    placeholder="Price $"
                    className="col-span-3 px-2 py-1.5 text-xs rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
                  />
                  <input
                    type="number"
                    value={bp.baseWeeks}
                    onChange={(e) =>
                      setEstimator({
                        ...estimator,
                        base_projects: estimator.base_projects.map((item, i) =>
                          i === idx ? { ...item, baseWeeks: Number(e.target.value) } : item,
                        ),
                      })
                    }
                    placeholder="Wks"
                    className="col-span-2 px-2 py-1.5 text-xs rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setEstimator({
                        ...estimator,
                        base_projects: estimator.base_projects.filter((_, i) => i !== idx),
                      })
                    }
                    className="col-span-1 text-red-500 flex justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Estimator Modules / Features */}
            <div className="space-y-3 p-4 rounded-xl bg-gray-50 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-800">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-gray-300">
                  Selectable Feature Modules
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    setEstimator({
                      ...estimator,
                      features: [
                        ...estimator.features,
                        { id: `feat-${Date.now()}`, label: '', price: 350, days: 3 },
                      ],
                    })
                  }
                  className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
              {estimator.features.map((feat, idx) => (
                <div key={feat.id} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={feat.label}
                    onChange={(e) =>
                      setEstimator({
                        ...estimator,
                        features: estimator.features.map((item, i) =>
                          i === idx ? { ...item, label: e.target.value } : item,
                        ),
                      })
                    }
                    placeholder="Module name"
                    className="col-span-6 px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
                  />
                  <input
                    type="number"
                    value={feat.price}
                    onChange={(e) =>
                      setEstimator({
                        ...estimator,
                        features: estimator.features.map((item, i) =>
                          i === idx ? { ...item, price: Number(e.target.value) } : item,
                        ),
                      })
                    }
                    placeholder="Price $"
                    className="col-span-3 px-2 py-1.5 text-xs rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
                  />
                  <input
                    type="number"
                    value={feat.days}
                    onChange={(e) =>
                      setEstimator({
                        ...estimator,
                        features: estimator.features.map((item, i) =>
                          i === idx ? { ...item, days: Number(e.target.value) } : item,
                        ),
                      })
                    }
                    placeholder="Days"
                    className="col-span-2 px-2 py-1.5 text-xs rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setEstimator({
                        ...estimator,
                        features: estimator.features.filter((_, i) => i !== idx),
                      })
                    }
                    className="col-span-1 text-red-500 flex justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Urgency Multipliers */}
            <div className="space-y-3 p-4 rounded-xl bg-gray-50 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-800">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-gray-300">
                  Urgency Tiers
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    setEstimator({
                      ...estimator,
                      urgency_multipliers: [
                        ...estimator.urgency_multipliers,
                        { id: `urg-${Date.now()}`, label: 'Standard Pace', multiplier: 1.0, badge: '' },
                      ],
                    })
                  }
                  className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
              {estimator.urgency_multipliers.map((u, idx) => (
                <div key={u.id} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={u.label}
                    onChange={(e) =>
                      setEstimator({
                        ...estimator,
                        urgency_multipliers: estimator.urgency_multipliers.map((item, i) =>
                          i === idx ? { ...item, label: e.target.value } : item,
                        ),
                      })
                    }
                    placeholder="Tier label"
                    className="col-span-5 px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
                  />
                  <input
                    type="number"
                    step="0.05"
                    value={u.multiplier}
                    onChange={(e) =>
                      setEstimator({
                        ...estimator,
                        urgency_multipliers: estimator.urgency_multipliers.map((item, i) =>
                          i === idx ? { ...item, multiplier: Number(e.target.value) } : item,
                        ),
                      })
                    }
                    placeholder="Mult"
                    className="col-span-3 px-2 py-1.5 text-xs rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
                  />
                  <input
                    type="text"
                    value={u.badge || ''}
                    onChange={(e) =>
                      setEstimator({
                        ...estimator,
                        urgency_multipliers: estimator.urgency_multipliers.map((item, i) =>
                          i === idx ? { ...item, badge: e.target.value } : item,
                        ),
                      })
                    }
                    placeholder="Badge"
                    className="col-span-3 px-2 py-1.5 text-xs rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setEstimator({
                        ...estimator,
                        urgency_multipliers: estimator.urgency_multipliers.filter((_, i) => i !== idx),
                      })
                    }
                    className="col-span-1 text-red-500 flex justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Client Tiers */}
            <div className="space-y-3 p-4 rounded-xl bg-gray-50 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-800">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-xs uppercase tracking-wider text-gray-700 dark:text-gray-300">
                  Client Segments / Discounts
                </h4>
                <button
                  type="button"
                  onClick={() =>
                    setEstimator({
                      ...estimator,
                      client_tiers: [
                        ...estimator.client_tiers,
                        { id: `tier-${Date.now()}`, label: '', discountPercent: 0 },
                      ],
                    })
                  }
                  className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
              {estimator.client_tiers.map((tier, idx) => (
                <div key={tier.id} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    value={tier.label}
                    onChange={(e) =>
                      setEstimator({
                        ...estimator,
                        client_tiers: estimator.client_tiers.map((item, i) =>
                          i === idx ? { ...item, label: e.target.value } : item,
                        ),
                      })
                    }
                    placeholder="Segment label"
                    className="col-span-7 px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
                  />
                  <input
                    type="number"
                    value={tier.discountPercent}
                    onChange={(e) =>
                      setEstimator({
                        ...estimator,
                        client_tiers: estimator.client_tiers.map((item, i) =>
                          i === idx ? { ...item, discountPercent: Number(e.target.value) } : item,
                        ),
                      })
                    }
                    placeholder="% adj"
                    className="col-span-4 px-2 py-1.5 text-xs rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setEstimator({
                        ...estimator,
                        client_tiers: estimator.client_tiers.filter((_, i) => i !== idx),
                      })
                    }
                    className="col-span-1 text-red-500 flex justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PROMO CODES */}
      {activeTab === 'promos' && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreatePromo}
            className="p-6 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 shadow-sm space-y-4"
          >
            <h3 className="font-bold text-base text-gray-900 dark:text-white flex items-center gap-2">
              <TicketPercent className="w-4 h-4 text-blue-500" />
              <span>Create Server-Validated Promo Code</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <input
                type="text"
                required
                value={newPromo.code}
                onChange={(e) => setNewPromo({ ...newPromo, code: e.target.value.toUpperCase() })}
                placeholder="CODE (e.g. LAUNCH20)"
                className="px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 uppercase font-mono"
              />
              <input
                type="number"
                required
                min={1}
                max={90}
                value={newPromo.discount_percent}
                onChange={(e) => setNewPromo({ ...newPromo, discount_percent: Number(e.target.value) })}
                placeholder="Discount %"
                className="px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
              <input
                type="text"
                value={newPromo.description}
                onChange={(e) => setNewPromo({ ...newPromo, description: e.target.value })}
                placeholder="Description"
                className="px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
              <input
                type="number"
                min={1}
                value={newPromo.max_uses}
                onChange={(e) => setNewPromo({ ...newPromo, max_uses: e.target.value })}
                placeholder="Max uses (blank = ∞)"
                className="px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
              />
              <button
                type="submit"
                disabled={isSavingPromo}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold disabled:opacity-60"
              >
                {isSavingPromo ? 'Saving...' : 'Create Promo'}
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {isLoadingPromos ? (
              <div className="col-span-full py-10 text-center text-sm text-gray-400">Loading promo codes...</div>
            ) : promos.length === 0 ? (
              <div className="col-span-full py-12 text-center rounded-2xl bg-white dark:bg-gray-900 border border-dashed border-gray-200 dark:border-gray-800 text-sm text-gray-400">
                No promo codes created yet. Clients validating promo codes in booking checkout query Postgres directly.
              </div>
            ) : (
              promos.map((promo) => (
                <div
                  key={promo.id}
                  className="p-5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-base font-extrabold text-blue-600 dark:text-blue-400">
                      {promo.code}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                      {promo.discount_percent}% OFF
                    </span>
                  </div>
                  {promo.description && (
                    <p className="text-xs text-gray-500 dark:text-gray-400">{promo.description}</p>
                  )}
                  <div className="text-[11px] text-gray-400 flex items-center justify-between pt-2 border-t border-gray-100 dark:border-gray-800">
                    <span>
                      Used: {promo.current_uses} / {promo.max_uses ?? '∞'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => togglePromoActive(promo)}
                        className={`px-2 py-0.5 rounded-md font-semibold ${
                          promo.is_active
                            ? 'bg-emerald-500/10 text-emerald-600'
                            : 'bg-gray-200 dark:bg-gray-800 text-gray-500'
                        }`}
                      >
                        {promo.is_active ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePromo(promo.id, promo.code)}
                        className="text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 p-1 rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* CREATE / EDIT SERVICE MODAL */}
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
              className="relative w-full max-w-2xl bg-white dark:bg-gray-900 rounded-3xl shadow-2xl border border-gray-200 dark:border-gray-800 z-10 max-h-[90vh] flex flex-col"
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
            >
              <div className="p-5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between shrink-0">
                <div>
                  <h3 className="font-bold text-base text-gray-900 dark:text-white">
                    {editingService ? 'Edit Service & Pricing Tiers' : 'Create New Service'}
                  </h3>
                  <p className="text-[11px] text-gray-500 mt-0.5">
                    Configure card copy, deliverables, selectable package tiers, and add-ons.
                  </p>
                </div>
                <button
                  onClick={() => setIsModalOpen(false)}
                  className="p-2 rounded-xl text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5 custom-scrollbar">
                {/* Icon Selector + Published Switch */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5">
                      Service Icon
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {ICON_OPTIONS.map((iconName) => (
                        <button
                          key={iconName}
                          type="button"
                          onClick={() => {
                            setFormData({ ...formData, icon: iconName });
                            playClick();
                          }}
                          className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all ${
                            formData.icon === iconName
                              ? 'bg-blue-500 text-white shadow-md scale-105'
                              : 'bg-gray-100 dark:bg-gray-800 text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-700'
                          }`}
                        >
                          {ICON_MAP[iconName]}
                        </button>
                      ))}
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-gray-700 dark:text-gray-300 cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={formData.is_active !== false}
                      onChange={(e) => setFormData({ ...formData, is_active: e.target.checked })}
                      className="rounded text-blue-600"
                    />
                    <span>Active / Published on Public Site</span>
                  </label>
                </div>

                {/* Title, Category, Badge */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                      Service Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.title}
                      onChange={(e) => {
                        setFormData({ ...formData, title: e.target.value });
                        setFormErrors((p) => ({ ...p, title: '' }));
                      }}
                      placeholder="e.g. Full Stack Web Development"
                      className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                    />
                    {formErrors.title && <p className="text-[10px] text-red-500 mt-1">{formErrors.title}</p>}
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                      Category
                    </label>
                    <input
                      type="text"
                      list="service-cat-options"
                      value={formData.category || 'web'}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                      className="w-full px-3 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                    />
                    <datalist id="service-cat-options">
                      {CATEGORY_SUGGESTIONS.map((c) => (
                        <option key={c} value={c} />
                      ))}
                    </datalist>
                  </div>
                </div>

                {/* Badge, Price, Timeline, Order */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                      Badge Pill
                    </label>
                    <input
                      type="text"
                      value={formData.badge || ''}
                      onChange={(e) => setFormData({ ...formData, badge: e.target.value })}
                      placeholder="Most Popular"
                      className="w-full px-3 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                      <Tag className="w-3 h-3 inline mr-1" />Starting Price
                    </label>
                    <input
                      type="text"
                      value={formData.starting_price || ''}
                      onChange={(e) => setFormData({ ...formData, starting_price: e.target.value })}
                      placeholder="$999"
                      className="w-full px-3 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                      Timeline
                    </label>
                    <input
                      type="text"
                      value={formData.timeline_estimate || ''}
                      onChange={(e) => setFormData({ ...formData, timeline_estimate: e.target.value })}
                      placeholder="2-4 weeks"
                      className="w-full px-3 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                      Order #
                    </label>
                    <input
                      type="number"
                      value={formData.order_index ?? 0}
                      onChange={(e) => setFormData({ ...formData, order_index: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                    />
                  </div>
                </div>

                {/* Description */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1">
                    Description *
                  </label>
                  <textarea
                    rows={3}
                    required
                    value={formData.description}
                    onChange={(e) => {
                      setFormData({ ...formData, description: e.target.value });
                      setFormErrors((p) => ({ ...p, description: '' }));
                    }}
                    placeholder="Detailed explanation of scope and engineering approach..."
                    className="w-full px-3.5 py-2 text-sm rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 resize-none"
                  />
                  {formErrors.description && <p className="text-[10px] text-red-500 mt-1">{formErrors.description}</p>}
                </div>

                {/* Deliverables */}
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-500 mb-1.5">
                    Included Features / Deliverables
                  </label>
                  <div className="space-y-1.5">
                    {formData.features?.map((feat, idx) => (
                      <div key={idx} className="flex items-center justify-between p-2 rounded-lg bg-gray-50 dark:bg-gray-800 text-xs">
                        <span className="truncate">{feat}</span>
                        <button type="button" onClick={() => handleRemoveFeature(idx)} className="text-red-500 p-0.5">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={featureInput}
                        onChange={(e) => setFeatureInput(e.target.value)}
                        onKeyDown={handleAddFeature}
                        placeholder="Type deliverable and press Enter..."
                        className="flex-1 px-3 py-2 text-xs rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                      />
                      {featureInput.trim() && (
                        <button
                          type="button"
                          onClick={() => {
                            const val = featureInput.trim();
                            if (val && !formData.features?.includes(val)) {
                              setFormData((p) => ({ ...p, features: [...(p.features || []), val] }));
                            }
                            setFeatureInput('');
                          }}
                          className="p-2 rounded-lg bg-blue-600 text-white"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Package Tiers Builder */}
                <div className="space-y-2 p-3.5 rounded-xl bg-gray-50 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-800">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      Pricing Package Tiers ({formData.packages?.length || 0})
                    </span>
                    <button
                      type="button"
                      onClick={addPackageTier}
                      className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Tier
                    </button>
                  </div>
                  {formData.packages?.map((pkg, idx) => (
                    <div key={idx} className="p-3 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 space-y-2">
                      <div className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          value={pkg.name}
                          onChange={(e) => updatePackageTier(idx, { name: e.target.value })}
                          placeholder="Tier name (e.g. MVP)"
                          className="col-span-5 px-2.5 py-1.5 text-xs rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                        />
                        <input
                          type="number"
                          value={pkg.price}
                          onChange={(e) => updatePackageTier(idx, { price: Number(e.target.value) })}
                          placeholder="Price $"
                          className="col-span-3 px-2 py-1.5 text-xs rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                        />
                        <input
                          type="text"
                          value={pkg.delivery}
                          onChange={(e) => updatePackageTier(idx, { delivery: e.target.value })}
                          placeholder="2 weeks"
                          className="col-span-3 px-2 py-1.5 text-xs rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                        />
                        <button type="button" onClick={() => removePackageTier(idx)} className="col-span-1 text-red-500 flex justify-center">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={pkg.description}
                        onChange={(e) => updatePackageTier(idx, { description: e.target.value })}
                        placeholder="Short tier summary"
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                      />
                      <input
                        type="text"
                        value={pkg.features.join(', ')}
                        onChange={(e) =>
                          updatePackageTier(idx, {
                            features: e.target.value.split(',').map((s) => s.trim()).filter(Boolean),
                          })
                        }
                        placeholder="Comma-separated features for this tier"
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700"
                      />
                    </div>
                  ))}
                </div>

                {/* Add-ons Builder */}
                <div className="space-y-2 p-3.5 rounded-xl bg-gray-50 dark:bg-gray-800/40 border border-gray-200 dark:border-gray-800">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                      Optional Add-ons ({formData.addons?.length || 0})
                    </span>
                    <button
                      type="button"
                      onClick={addAddonItem}
                      className="text-xs font-semibold text-blue-600 hover:underline flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Add-on
                    </button>
                  </div>
                  {formData.addons?.map((addon, idx) => (
                    <div key={addon.id || idx} className="grid grid-cols-12 gap-2 items-center">
                      <input
                        type="text"
                        value={addon.name}
                        onChange={(e) => updateAddonItem(idx, { name: e.target.value })}
                        placeholder="Add-on name"
                        className="col-span-5 px-2.5 py-1.5 text-xs rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
                      />
                      <input
                        type="number"
                        value={addon.price}
                        onChange={(e) => updateAddonItem(idx, { price: Number(e.target.value) })}
                        placeholder="Price $"
                        className="col-span-3 px-2 py-1.5 text-xs rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
                      />
                      <input
                        type="text"
                        value={addon.timelineImpact}
                        onChange={(e) => updateAddonItem(idx, { timelineImpact: e.target.value })}
                        placeholder="+2 days"
                        className="col-span-3 px-2 py-1.5 text-xs rounded-lg bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700"
                      />
                      <button type="button" onClick={() => removeAddonItem(idx)} className="col-span-1 text-red-500 flex justify-center">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Submit Buttons */}
                <div className="flex justify-end gap-3 pt-4 border-t border-gray-100 dark:border-gray-800">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    className="px-4 py-2.5 text-xs font-semibold text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 rounded-xl"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-6 py-2.5 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-xl shadow-md"
                  >
                    {isSaving ? 'Saving...' : editingService ? 'Update Service' : 'Create Service'}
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

export default ServiceManager;
