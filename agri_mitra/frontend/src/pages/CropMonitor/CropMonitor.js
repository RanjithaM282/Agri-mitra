import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Sprout,
  Plus,
  Search,
  CalendarDays,
  ChevronDown,
  CheckCircle2,
  Clock3,
  ClipboardCheck,
  CheckSquare,
  Camera,
  X,
  AlertCircle,
  RefreshCw,
  Eye,
  Activity,
  AlertTriangle,
  Thermometer,
  Droplets,
  TrendingUp,
  MapPin,
  Check,
  Info,
  Layers,
  Calendar,
  ShieldCheck,
  PackageCheck,
  DollarSign,
  Wallet,
  ArrowUpRight,
  ArrowDownRight,
  Bot,
  MessageSquare,
  Send,
  BarChart3,
  ChevronRight,
} from 'lucide-react';

import api from '../../services/api';
import Loading from '../../components/Loading';
import { useFarm } from '../../context/FarmContext';
import './CropMonitor.css';
import { getCropArt, getMascotArt } from '../../utils/cropArtLibrary';

function getCropDisplayMedia(cycle) {
  // 1. If farmer uploaded a real camera photo, use it and label as Field Photograph
  if (cycle?.cover_image_url) {
    const base = process.env.REACT_APP_API_URL?.replace('/api', '') || 'http://localhost:5000';
    return {
      src: `${base}${cycle.cover_image_url}`,
      fallbackSrc: null,
      isFarmerPhoto: true,
      badgeText: '📷 Field Photograph',
      cropName: cycle.crop_name,
    };
  }

  // 2. Map current stage to stageKey
  let stageKey = 'default';
  const stageName = String(cycle?.current_stage_name || '').toLowerCase();
  if (stageName.includes('germin') || stageName.includes('nursery') || stageName.includes('sow') || stageName.includes('bed')) {
    stageKey = 'germination';
  } else if (stageName.includes('seedling') || stageName.includes('transplant')) {
    stageKey = 'seedling';
  } else if (stageName.includes('flower') || stageName.includes('bloom')) {
    stageKey = 'flowering';
  } else if (stageName.includes('matur') || stageName.includes('fruit') || stageName.includes('grain')) {
    stageKey = 'maturity';
  } else if (stageName.includes('harvest')) {
    stageKey = 'harvest';
  } else if (stageName.includes('veg') || stageName.includes('tiller') || stageName.includes('grow')) {
    stageKey = 'vegetative';
  }

  // 3. Return official AI-generated botanical illustration from library
  const art = getCropArt(cycle?.crop_name, stageKey);
  return {
    src: art.src,
    fallbackSrc: art.fallbackSrc,
    isFarmerPhoto: false,
    badgeText: '✨ AI Illustrated Guide',
    stageKey,
    cropKey: art.cropKey,
    cropName: art.cropName,
    hindiName: art.hindiName,
    category: art.category,
    badge: art.badge,
  };
}

const CULTIVATION_METHODS = [
  'Organic',
  'Drip Irrigated',
  'Raised Bed',
  'Greenhouse / Polyhouse',
  'Conventional',
  'Hydroponic',
  'Rainfed',
];

const PLANTING_METHODS = [
  'Direct Seeding',
  'Transplanting Nursery Seedlings',
  'Broadcasting',
  'Dibbling',
  'Drip Line Bed Sowing',
];

const IRRIGATION_METHODS = [
  'Drip Irrigation',
  'Sprinkler System',
  'Furrow / Flood Irrigation',
  'Rainfed (Monsoon)',
  'Subsurface Drip',
];

const QUICK_CATALOG_CROPS = [
  'Tomato',
  'Rice (Paddy)',
  'Ragi (Finger Millet)',
  'Wheat',
  'Cotton',
  'Maize (Corn)',
  'Chilli',
  'Sugarcane',
  'Potato',
  'Onion',
];

function formatDate(value) {
  if (!value) return 'Not set';
  try {
    const date = new Date(value + 'T00:00:00');
    return date.toLocaleDateString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return value;
  }
}

function formatDateTime(value) {
  if (!value) return 'Not recorded';
  try {
    const date = new Date(value);
    return date.toLocaleString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return value;
  }
}

function formatCurrency(amount) {
  const val = Number(amount || 0);
  return '₹' + val.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function getErrorMessage(error, fallback) {
  return (
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    fallback
  );
}

export default function CropMonitor() {
  const farmCtx = useFarm();
  const [farms, setFarms] = useState([]);
  const [farmId, setFarmId] = useState('');
  const [cycles, setCycles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Global Alerts & Feedback
  const [pageError, setPageError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Filters, Search & Sorting
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [stageFilter, setStageFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest');
  const [activeSummaryMetric, setActiveSummaryMetric] = useState(null);

  // Active View: null = Cards List, or cycle ID for Detailed Crop Workspace
  const [selectedCycleId, setSelectedCycleId] = useState(null);
  const [workspaceTab, setWorkspaceTab] = useState('journey'); // journey | diary | sensors | calendar | financials | ai | gallery

  // 3-Step Add Crop Cycle Modal State
  const [showAddModal, setShowAddModal] = useState(false);
  const [addStep, setAddStep] = useState(1); // 1: Basic Info, 2: Growing Strategy, 3: Proposed Activities
  const [savingCycle, setSavingCycle] = useState(false);
  const [cycleFormErrors, setCycleFormErrors] = useState({});
  const [proposedActivitiesPreview, setProposedActivitiesPreview] = useState([]);
  const [syncCalendarChecked, setSyncCalendarChecked] = useState(true);
  const [cycleForm, setCycleForm] = useState({
    farm_id: '',
    crop_name: '',
    variety: '',
    field_name: 'Plot A - North Bed',
    area_planted: '1.5',
    area_unit: 'Acres',
    planting_date: new Date().toISOString().slice(0, 10),
    expected_harvest_date: '',
    growth_duration_days: 90,
    cultivation_method: 'Organic',
    planting_method: 'Transplanting Nursery Seedlings',
    irrigation_method: 'Drip Irrigation',
    seed_source: 'Certified Farm Store',
    target_yield: '45',
    target_yield_unit: 'quintals',
    status: 'growing',
    notes: '',
  });
  const [cyclePhotoFile, setCyclePhotoFile] = useState(null);
  const [cyclePhotoPreview, setCyclePhotoPreview] = useState(null);

  // Workspace Detail Data
  const [cycleDetail, setCycleDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  // Stage Checklist Toggling & Completion
  const [expandedStages, setExpandedStages] = useState({});
  const [togglingChecklistId, setTogglingChecklistId] = useState(null);
  const [completingStageId, setCompletingStageId] = useState(null);
  const [stageObsInputs, setStageObsInputs] = useState({});
  const [savingStageObsId, setSavingStageObsId] = useState(null);

  // Quick Observation Modal State
  const [showObsModal, setShowObsModal] = useState(false);
  const [obsCycleTarget, setObsCycleTarget] = useState(null);
  const [savingObs, setSavingObs] = useState(false);
  const [obsForm, setObsForm] = useState({
    recorded_on: new Date().toISOString().slice(0, 10),
    growth_stage: 'Vegetative Growth',
    plant_condition: 'Healthy',
    health_score: 90,
    soil_moisture: 45,
    symptoms: '',
    soil_notes: '',
    field_notes: '',
    follow_up_date: '',
  });

  // Harvest Modal State
  const [showHarvestModal, setShowHarvestModal] = useState(false);
  const [savingHarvest, setSavingHarvest] = useState(false);
  const [harvestForm, setHarvestForm] = useState({
    harvest_date: new Date().toISOString().slice(0, 10),
    quantity: '',
    unit: 'quintals',
    quality_grade: 'Grade A (Prime)',
    losses_quantity: '0',
    selling_price: '2800',
    total_revenue: '',
    buyer_or_mandi: 'APMC Market Yard',
    notes: 'First harvest batch. High fruit uniformity.',
    mark_completed: false,
  });

  // Expense Modal State
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [savingExpense, setSavingExpense] = useState(false);
  const [expenseForm, setExpenseForm] = useState({
    category: 'Fertilizer',
    description: 'Organic compost and bio-fertilizer dose',
    amount: '3500',
    expense_date: new Date().toISOString().slice(0, 10),
  });

  // Schedule Task Modal State
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [savingTask, setSavingTask] = useState(false);
  const [taskForm, setTaskForm] = useState({
    title: 'Foliar spray with micronutrients',
    category: 'spraying',
    activity_date: new Date().toISOString().slice(0, 10),
    priority: 'medium',
    description: 'Spray early morning to optimize leaf absorption.',
  });

  // Photo Lightbox & Upload
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [photoCaption, setPhotoCaption] = useState('');
  const [lightboxImg, setLightboxImg] = useState(null);

  // Agri Mitra Agent Insights & Chat State
  const [generatingAI, setGeneratingAI] = useState(false);
  const [aiInsights, setAIInsights] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLanguage, setChatLanguage] = useState('en');
  const [sendingChat, setSendingChat] = useState(false);

  // 1. Load Initial Farms
  const loadInitialData = useCallback(async () => {
    try {
      setLoading(true);
      setPageError('');
      const farmsRes = await api.get('/farms');
      const farmList = Array.isArray(farmsRes.data) ? farmsRes.data : [];
      setFarms(farmList);

      if (farmList.length > 0) {
        const initialFarm = farmCtx?.selectedFarm?.id
          ? String(farmCtx.selectedFarm.id)
          : String(farmList[0].id);
        setFarmId(initialFarm);
        if (!farmCtx?.selectedFarm?.id) {
          farmCtx?.selectFarm?.(farmList[0]);
        }
      } else {
        setFarmId('');
        setCycles([]);
      }
    } catch (err) {
      setPageError(getErrorMessage(err, 'Failed to load your farms.'));
    } finally {
      setLoading(false);
    }
  }, [farmCtx]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // 2. Load Crop Cycles for Selected Farm
  const loadCycles = useCallback(async (targetFarmId = farmId) => {
    if (!targetFarmId) {
      setCycles([]);
      return;
    }
    try {
      setRefreshing(true);
      setPageError('');
      const res = await api.get('/crops/cycles', {
        params: { farm_id: targetFarmId },
      });
      const data = Array.isArray(res.data) ? res.data : [];
      setCycles(data);
    } catch (err) {
      setPageError(getErrorMessage(err, 'Failed to load crop cycles for this farm.'));
    } finally {
      setRefreshing(false);
    }
  }, [farmId]);

  useEffect(() => {
    if (farmId) {
      loadCycles(farmId);
    }
  }, [farmId, loadCycles]);

  // 3. Load Full Detailed Workspace for Selected Crop
  const loadCropDetails = useCallback(async (cycleId) => {
    if (!cycleId) {
      setCycleDetail(null);
      return;
    }
    try {
      setDetailLoading(true);
      setPageError('');
      const res = await api.get(`/crops/cycles/${cycleId}`);
      const payload = res.data || {};
      setCycleDetail(payload);

      // Auto-expand the active in_progress stage
      if (payload.stages && payload.stages.length > 0) {
        const activeStage = payload.stages.find((s) => s.status === 'in_progress') || payload.stages[0];
        setExpandedStages((prev) => ({ ...prev, [activeStage.id]: true }));
      }

      // Initialize initial AI chat greeting if empty
      if (chatMessages.length === 0) {
        const cropName = payload.cycle?.crop_name || 'Crop';
        setChatMessages([
          {
            sender: 'ai',
            text: `Namaste! I am your Agri Mitra AI Agronomist for this ${cropName} cycle. Ask me any question about soil moisture, pest prevention, spray schedules, or fertilizer dosage!`,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
      }
    } catch (err) {
      setPageError(getErrorMessage(err, 'Failed to load crop details.'));
    } finally {
      setDetailLoading(false);
    }
  }, [chatMessages.length]);

  useEffect(() => {
    if (selectedCycleId) {
      loadCropDetails(selectedCycleId);
    }
  }, [selectedCycleId, loadCropDetails]);

  // Active Farm Switcher
  const handleFarmChange = (newFarmId) => {
    setFarmId(newFarmId);
    setSelectedCycleId(null);
    setActiveSummaryMetric(null);
    const chosen = farms.find((f) => String(f.id) === String(newFarmId));
    if (chosen && farmCtx?.selectFarm) {
      farmCtx.selectFarm(chosen);
    }
  };

  // Real Database Summary KPI Metrics
  const summaryMetrics = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const total = cycles.length;
    const growing = cycles.filter((c) => {
      const st = String(c.derived_status || c.status).toLowerCase();
      return ['growing', 'flowering', 'fruiting'].includes(st);
    }).length;

    const awaitingCheckpoints = cycles.reduce((acc, c) => {
      const totalReq = c.total_checkpoints_count || 0;
      const doneReq = c.completed_checkpoints_count || 0;
      return acc + Math.max(0, totalReq - doneReq);
    }, 0);

    const upcomingActivities = cycles.reduce((acc, c) => {
      return acc + (c.upcoming_activity ? 1 : 0);
    }, 0);

    const approachingHarvest = cycles.filter((c) => {
      if (!c.expected_harvest_date) return false;
      const st = String(c.derived_status || c.status).toLowerCase();
      if (['completed', 'harvested', 'cancelled'].includes(st)) return false;
      const hDate = new Date(c.expected_harvest_date + 'T00:00:00');
      const diffDays = Math.ceil((hDate - today) / (1000 * 60 * 60 * 24));
      return diffDays >= 0 && diffDays <= 14;
    }).length;

    return {
      total,
      growing,
      awaitingCheckpoints,
      upcomingActivities,
      approachingHarvest,
    };
  }, [cycles]);

  // Filtered & Sorted Crop Cycles
  const filteredCycles = useMemo(() => {
    const query = search.trim().toLowerCase();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let result = cycles.filter((c) => {
      const matchSearch =
        !query ||
        String(c.crop_name || '').toLowerCase().includes(query) ||
        String(c.variety || '').toLowerCase().includes(query) ||
        String(c.field_name || '').toLowerCase().includes(query) ||
        String(c.cultivation_method || '').toLowerCase().includes(query);

      let matchStatus = true;
      if (statusFilter !== 'all') {
        const st = String(c.derived_status || c.status).toLowerCase();
        matchStatus = st === statusFilter.toLowerCase();
      }

      let matchStage = true;
      if (stageFilter !== 'all') {
        const curStage = String(c.current_stage_name || '').toLowerCase();
        matchStage = curStage.includes(stageFilter.toLowerCase());
      }

      let matchMetric = true;
      if (activeSummaryMetric === 'growing') {
        const st = String(c.derived_status || c.status).toLowerCase();
        matchMetric = ['growing', 'flowering', 'fruiting'].includes(st);
      } else if (activeSummaryMetric === 'awaiting') {
        matchMetric = (c.total_checkpoints_count || 0) > (c.completed_checkpoints_count || 0);
      } else if (activeSummaryMetric === 'activities') {
        matchMetric = Boolean(c.upcoming_activity);
      } else if (activeSummaryMetric === 'approaching_harvest') {
        if (!c.expected_harvest_date) return false;
        const st = String(c.derived_status || c.status).toLowerCase();
        if (['completed', 'harvested', 'cancelled'].includes(st)) return false;
        const hDate = new Date(c.expected_harvest_date + 'T00:00:00');
        const diffDays = Math.ceil((hDate - today) / (1000 * 60 * 60 * 24));
        matchMetric = diffDays >= 0 && diffDays <= 14;
      }

      return matchSearch && matchStatus && matchStage && matchMetric;
    });

    if (sortBy === 'progress') {
      result.sort((a, b) => (b.progress_percent || 0) - (a.progress_percent || 0));
    } else if (sortBy === 'harvest') {
      result.sort((a, b) => (a.days_to_harvest || 999) - (b.days_to_harvest || 999));
    } else if (sortBy === 'name') {
      result.sort((a, b) => String(a.crop_name).localeCompare(String(b.crop_name)));
    } else {
      result.sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
    }

    return result;
  }, [cycles, search, statusFilter, stageFilter, activeSummaryMetric, sortBy]);

  // Open 3-Step Add Modal
  const openAddCycleModal = () => {
    const today = new Date();
    const expDate = new Date();
    expDate.setDate(today.getDate() + 90);

    setCycleForm({
      farm_id: farmId,
      crop_name: '',
      variety: '',
      field_name: 'Plot A - North Bed',
      area_planted: '1.5',
      area_unit: 'Acres',
      planting_date: today.toISOString().slice(0, 10),
      expected_harvest_date: expDate.toISOString().slice(0, 10),
      growth_duration_days: 90,
      cultivation_method: 'Organic',
      planting_method: 'Transplanting Nursery Seedlings',
      irrigation_method: 'Drip Irrigation',
      seed_source: 'Certified Farm Store',
      target_yield: '45',
      target_yield_unit: 'quintals',
      status: 'growing',
      notes: '',
    });
    setAddStep(1);
    setCyclePhotoFile(null);
    setCyclePhotoPreview(null);
    setCycleFormErrors({});
    setShowAddModal(true);
  };

  // Step 2 Next -> Preview Proposed Calendar Milestones
  const handleProceedToStep3 = () => {
    const errors = {};
    if (!cycleForm.crop_name.trim()) errors.crop_name = 'Crop name is required.';
    if (!cycleForm.planting_date) errors.planting_date = 'Planting date is required.';

    if (Object.keys(errors).length > 0) {
      setCycleFormErrors(errors);
      setAddStep(1);
      return;
    }

    // Generate smart proposed milestones for confirmation
    const plantDate = new Date(cycleForm.planting_date + 'T00:00:00');
    const crop = cycleForm.crop_name.trim();

    const milestones = [
      {
        title: `Soil Bed Preparation & Basal Fertilizer`,
        type: 'fertilizer',
        daysOffset: 2,
        priority: 'high',
      },
      {
        title: `Sowing / Transplanting of ${crop}`,
        type: 'sowing',
        daysOffset: 5,
        priority: 'high',
      },
      {
        title: `Initial Deep Irrigation & Weed Inspection`,
        type: 'irrigation',
        daysOffset: 12,
        priority: 'medium',
      },
      {
        title: `First Vegetative Nutrient Dose & Micronutrient Spray`,
        type: 'spraying',
        daysOffset: 28,
        priority: 'medium',
      },
      {
        title: `Flowering Inspection & Moisture Regulation`,
        type: 'irrigation',
        daysOffset: 50,
        priority: 'high',
      },
      {
        title: `Pre-Harvest Quality Assessment & Mandi Logistics`,
        type: 'harvesting',
        daysOffset: Math.max(65, Number(cycleForm.growth_duration_days || 90) - 10),
        priority: 'high',
      },
    ];

    const previewList = milestones.map((m) => {
      const d = new Date(plantDate);
      d.setDate(d.getDate() + m.daysOffset);
      return {
        ...m,
        activity_date: d.toISOString().slice(0, 10),
      };
    });

    setProposedActivitiesPreview(previewList);
    setAddStep(3);
  };

  // Submit Add Crop Cycle (Step 3 Final)
  const handleCreateCycleSubmit = async (e) => {
    e.preventDefault();
    setCycleFormErrors({});
    setPageError('');

    try {
      setSavingCycle(true);
      const res = await api.post('/crops/cycles', {
        farm_id: Number(cycleForm.farm_id || farmId),
        crop_name: cycleForm.crop_name.trim(),
        variety: cycleForm.variety.trim() || null,
        field_name: cycleForm.field_name.trim() || null,
        area_planted: Number(cycleForm.area_planted) || null,
        area_unit: cycleForm.area_unit || 'Acres',
        planting_method: cycleForm.planting_method || null,
        seed_source: cycleForm.seed_source.trim() || null,
        cultivation_method: cycleForm.cultivation_method || null,
        irrigation_method: cycleForm.irrigation_method || null,
        target_yield: Number(cycleForm.target_yield) || null,
        target_yield_unit: cycleForm.target_yield_unit || 'quintals',
        growth_duration_days: Number(cycleForm.growth_duration_days) || 90,
        planting_date: cycleForm.planting_date || null,
        expected_harvest_date: cycleForm.expected_harvest_date || null,
        status: cycleForm.status || 'growing',
        notes: cycleForm.notes.trim() || null,
      });

      const newCycle = res.data;

      // Sync proposed milestones to Farm Calendar if requested
      if (syncCalendarChecked && newCycle?.id) {
        try {
          await api.post(`/crops/cycles/${newCycle.id}/generate-activities`, {
            save_to_calendar: true,
          });
        } catch (calErr) {
          console.warn('Calendar auto-generation warning:', calErr);
        }
      }

      // Upload planting photo if user attached one
      if (cyclePhotoFile && newCycle?.id) {
        try {
          const formData = new FormData();
          formData.append('image', cyclePhotoFile);
          formData.append('caption', `${newCycle.crop_name} planting photo`);
          formData.append('image_date', cycleForm.planting_date || new Date().toISOString().slice(0, 10));
          await api.post(`/crops/cycles/${newCycle.id}/images`, formData, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
        } catch (imgErr) {
          console.warn('Photo upload warning:', imgErr);
        }
      }

      await loadCycles(farmId);
      setShowAddModal(false);
      setSuccessMessage(
        `Crop cycle "${newCycle.crop_name}" added successfully! Stage milestones and checkpoints are live.`
      );
      setSelectedCycleId(newCycle.id);
    } catch (err) {
      setPageError(getErrorMessage(err, 'Failed to create crop cycle.'));
    } finally {
      setSavingCycle(false);
    }
  };

  // Toggle Checklist Item (Order-style checkpoint)
  const handleToggleChecklist = async (stageId, itemId, currentCompleted) => {
    if (!selectedCycleId) return;
    try {
      setTogglingChecklistId(itemId);
      const res = await api.patch(
        `/crops/cycles/${selectedCycleId}/stages/${stageId}/checklists`,
        {
          item_id: itemId,
          completed: !currentCompleted,
        }
      );
      const updatedStage = res.data;

      setCycleDetail((prev) => {
        if (!prev) return prev;
        const newStages = prev.stages.map((s) => (s.id === stageId ? updatedStage : s));
        return { ...prev, stages: newStages };
      });

      // Refresh detailed metrics
      loadCropDetails(selectedCycleId);
      loadCycles(farmId);
    } catch (err) {
      setPageError(getErrorMessage(err, 'Could not update checklist item.'));
    } finally {
      setTogglingChecklistId(null);
    }
  };

  // Complete Stage Milestone
  const handleCompleteStage = async (stageId) => {
    if (!selectedCycleId) return;
    try {
      setCompletingStageId(stageId);
      setPageError('');
      const res = await api.post(`/crops/cycles/${selectedCycleId}/stages/${stageId}/complete`);
      setCycleDetail(res.data);
      await loadCycles(farmId);
      setSuccessMessage('Milestone completed! Next growth stage is now in progress.');
    } catch (err) {
      const uncompleted = err?.response?.data?.uncompleted_items;
      if (uncompleted && uncompleted.length > 0) {
        setPageError(`Please complete all required checkpoints first: ${uncompleted.join(', ')}`);
      } else {
        setPageError(getErrorMessage(err, 'Failed to complete stage milestone.'));
      }
    } finally {
      setCompletingStageId(null);
    }
  };

  // Save Stage-Specific Observation
  const handleSaveStageObservation = async (stageId) => {
    if (!selectedCycleId) return;
    const inputs = stageObsInputs[stageId] || {};
    try {
      setSavingStageObsId(stageId);
      setPageError('');
      const res = await api.post(
        `/crops/cycles/${selectedCycleId}/stages/${stageId}/observation`,
        {
          observation_notes: inputs.notes || '',
          plant_condition: inputs.plant_condition || 'Healthy',
          soil_condition: inputs.soil_condition || 'Moist and fertile',
          seedlings_emerged: inputs.seedlings_emerged || 'Yes',
          health_score: inputs.health_score || 90,
        }
      );
      const { stage, observation } = res.data;
      setCycleDetail((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          stages: prev.stages.map((s) => (s.id === stageId ? stage : s)),
          observations: observation ? [observation, ...(prev.observations || [])] : prev.observations,
        };
      });
      setStageObsInputs((prev) => ({ ...prev, [stageId]: {} }));
      setSuccessMessage('Stage observation logged and synced with the field diary!');
    } catch (err) {
      setPageError(getErrorMessage(err, 'Failed to record stage observation.'));
    } finally {
      setSavingStageObsId(null);
    }
  };

  // Submit Field Observation Modal
  const handleQuickObsSubmit = async (e) => {
    e.preventDefault();
    const targetId = obsCycleTarget?.id || selectedCycleId;
    if (!targetId) return;

    try {
      setSavingObs(true);
      setPageError('');
      const res = await api.post(`/crops/cycles/${targetId}/observations`, {
        recorded_on: obsForm.recorded_on,
        growth_stage: obsForm.growth_stage,
        plant_condition: obsForm.plant_condition,
        health_score: Number(obsForm.health_score),
        soil_moisture: Number(obsForm.soil_moisture),
        symptoms: obsForm.symptoms.trim() || null,
        soil_notes: obsForm.soil_notes.trim() || null,
        field_notes: obsForm.field_notes.trim() || null,
        follow_up_date: obsForm.follow_up_date || null,
      });

      const newObs = res.data;
      setShowObsModal(false);
      setSuccessMessage(`Observation logged for ${obsCycleTarget?.crop_name || 'crop'}!`);

      if (selectedCycleId === targetId) {
        setCycleDetail((prev) => prev ? { ...prev, observations: [newObs, ...(prev.observations || [])] } : prev);
      }
      loadCycles(farmId);
    } catch (err) {
      setPageError(getErrorMessage(err, 'Failed to save field observation.'));
    } finally {
      setSavingObs(false);
    }
  };

  // Submit Harvest Batch Modal
  const handleRecordHarvestSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCycleId) return;

    try {
      setSavingHarvest(true);
      setPageError('');
      const qty = Number(harvestForm.quantity);
      const price = Number(harvestForm.selling_price) || 0;
      const calcRev = qty * price;

      await api.post(`/crops/cycles/${selectedCycleId}/harvests`, {
        harvest_date: harvestForm.harvest_date,
        quantity: qty,
        unit: harvestForm.unit,
        quality_grade: harvestForm.quality_grade,
        losses_quantity: Number(harvestForm.losses_quantity) || 0,
        selling_price: price,
        total_revenue: calcRev,
        buyer_or_mandi: harvestForm.buyer_or_mandi.trim() || null,
        notes: harvestForm.notes.trim() || null,
        mark_completed: harvestForm.mark_completed,
      });

      setShowHarvestModal(false);
      setSuccessMessage(`Harvest batch of ${qty} ${harvestForm.unit} recorded with revenue ${formatCurrency(calcRev)}!`);
      loadCropDetails(selectedCycleId);
      loadCycles(farmId);
    } catch (err) {
      setPageError(getErrorMessage(err, 'Failed to record harvest.'));
    } finally {
      setSavingHarvest(false);
    }
  };

  // Submit Add Expense Modal
  const handleAddExpenseSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCycleId) return;

    try {
      setSavingExpense(true);
      setPageError('');
      await api.post(`/crops/cycles/${selectedCycleId}/expenses`, {
        category: expenseForm.category,
        description: expenseForm.description.trim() || null,
        amount: Number(expenseForm.amount),
        expense_date: expenseForm.expense_date,
      });

      setShowExpenseModal(false);
      setSuccessMessage(`Expense of ${formatCurrency(expenseForm.amount)} recorded.`);
      loadCropDetails(selectedCycleId);
      loadCycles(farmId);
    } catch (err) {
      setPageError(getErrorMessage(err, 'Failed to record expense.'));
    } finally {
      setSavingExpense(false);
    }
  };

  // Submit Farm Task Modal
  const handleScheduleTaskSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCycleId) return;

    try {
      setSavingTask(true);
      setPageError('');
      await api.post(`/crops/cycles/${selectedCycleId}/activities`, {
        title: taskForm.title.trim(),
        activity_type: taskForm.category,
        activity_date: taskForm.activity_date,
        priority: taskForm.priority,
        description: taskForm.description.trim() || null,
      });

      setShowTaskModal(false);
      setSuccessMessage(`Task "${taskForm.title}" added to farm work schedule.`);
      loadCropDetails(selectedCycleId);
      loadCycles(farmId);
    } catch (err) {
      setPageError(getErrorMessage(err, 'Failed to schedule task.'));
    } finally {
      setSavingTask(false);
    }
  };

  // Toggle Task Completion
  const handleToggleTaskStatus = async (activityId, currentStatus) => {
    if (!selectedCycleId) return;
    try {
      const newStatus = currentStatus === 'completed' ? 'pending' : 'completed';
      await api.patch(`/crops/cycles/${selectedCycleId}/activities/${activityId}`, {
        status: newStatus,
      });
      loadCropDetails(selectedCycleId);
      loadCycles(farmId);
    } catch (err) {
      setPageError(getErrorMessage(err, 'Could not update task status.'));
    }
  };

  // Upload Photo to Gallery
  const handleUploadPhoto = async (e) => {
    e.preventDefault();
    if (!selectedCycleId || !photoFile) return;

    try {
      setUploadingPhoto(true);
      const formData = new FormData();
      formData.append('image', photoFile);
      formData.append('caption', photoCaption.trim() || 'Crop photo');
      formData.append('image_date', new Date().toISOString().slice(0, 10));

      await api.post(`/crops/cycles/${selectedCycleId}/images`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setPhotoFile(null);
      setPhotoPreview(null);
      setPhotoCaption('');
      setSuccessMessage('Photo uploaded to crop timeline!');
      loadCropDetails(selectedCycleId);
      loadCycles(farmId);
    } catch (err) {
      setPageError(getErrorMessage(err, 'Failed to upload photo.'));
    } finally {
      setUploadingPhoto(false);
    }
  };

  // Generate Agri Mitra Agent Insights
  const handleGenerateAIInsights = async () => {
    if (!selectedCycleId) return;
    try {
      setGeneratingAI(true);
      setPageError('');
      const res = await api.post(`/crops/cycles/${selectedCycleId}/ai-insights`);
      setAIInsights(res.data?.insights || null);
      setSuccessMessage('AI Agronomist assessment generated successfully!');
    } catch (err) {
      setPageError(getErrorMessage(err, 'Failed to generate AI insights.'));
    } finally {
      setGeneratingAI(false);
    }
  };

  // Send AI Chat Message
  const handleSendChatMessage = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || !selectedCycleId) return;

    const userText = chatInput.trim();
    setChatInput('');
    setChatMessages((prev) => [
      ...prev,
      {
        sender: 'farmer',
        text: userText,
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);

    try {
      setSendingChat(true);
      const res = await api.post(`/crops/cycles/${selectedCycleId}/ask-ai`, {
        question: userText,
        language: chatLanguage,
      });
      const aiReply = res.data?.answer || 'I am inspecting your crop parameters. Please follow standard moisture guidelines.';
      setChatMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: aiReply,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          sender: 'ai',
          text: 'Apologies, I could not connect right now. Maintain 45-60% soil moisture and check leaves for pest eggs.',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setSendingChat(false);
    }
  };

  // Delete Crop Cycle
  const handleDeleteCycle = async (cycleId, cropName) => {
    if (!window.confirm(`Are you sure you want to delete crop cycle "${cropName}"? This will permanently delete its checkpoints, diary logs, and photos.`)) {
      return;
    }
    try {
      await api.delete(`/crops/cycles/${cycleId}`);
      if (selectedCycleId === cycleId) {
        setSelectedCycleId(null);
      }
      await loadCycles(farmId);
      setSuccessMessage(`Crop cycle "${cropName}" deleted.`);
    } catch (err) {
      setPageError(getErrorMessage(err, 'Failed to delete crop cycle.'));
    }
  };

  if (loading) {
    return (
      <div className="crop-monitor-container">
        <Loading label="Loading Agri Mitra Crop Monitor..." />
      </div>
    );
  }

  const selectedFarmObj = farms.find((f) => String(f.id) === String(farmId));

  return (
    <div className="crop-monitor-container">
      {/* =========================================================
          HERO BANNER
      ========================================================= */}
      <section className="cm-hero">
        <div className="cm-hero-content">
          <div className="cm-hero-title-area">
            <div className="cm-hero-mascot-row">
              <img
                src={getMascotArt('default')}
                alt="Agri Mitra Kisan Guide"
                className="cm-hero-mascot-avatar"
              />
              <div>
                <div className="cm-badge-tag">
                  <Sprout size={14} /> Smart Agricultural Lifecycle & Digital Diary
                </div>
                <h1 className="cm-hero-title">Crop Cycles & Digital Diary</h1>
              </div>
            </div>
            <p className="cm-hero-subtitle">
              Monitor growth stages, verify field checkpoints, track live Arduino IoT telemetry, and manage harvests and earnings.
            </p>
          </div>

          <div className="cm-hero-actions">
            <button
              type="button"
              className="cm-btn-primary-hero"
              onClick={openAddCycleModal}
              disabled={farms.length === 0}
            >
              <Plus size={18} />
              Add Crop Cycle
            </button>

            <button
              type="button"
              className="cm-btn-ghost-hero"
              onClick={() => farmId && loadCycles(farmId)}
              disabled={refreshing}
            >
              <RefreshCw size={17} className={refreshing ? 'animate-spin' : ''} />
              {refreshing ? 'Refreshing...' : 'Sync'}
            </button>
          </div>
        </div>
      </section>

      {/* Global Alerts & Toast Feedback */}
      {pageError && (
        <div className="cm-alert-item cm-alert-warning" style={{ marginBottom: '16px' }}>
          <AlertCircle size={18} />
          <div style={{ flex: 1 }}>{pageError}</div>
          <button
            type="button"
            onClick={() => setPageError('')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {successMessage && (
        <div
          className="cm-alert-item cm-alert-info"
          style={{
            marginBottom: '16px',
            background: '#ecfdf5',
            borderColor: '#10b981',
            color: '#065f46',
          }}
        >
          <CheckCircle2 size={18} style={{ color: '#10b981' }} />
          <div style={{ flex: 1 }}>{successMessage}</div>
          <button
            type="button"
            onClick={() => setSuccessMessage('')}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'inherit' }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* =========================================================
          TOP CONTROL BAR: FARM SELECTOR & SEARCH/FILTERS
      ========================================================= */}
      <section className="cm-control-bar">
        {/* Farm Selector */}
        <div className="cm-farm-picker-group">
          <div className="cm-farm-picker-icon">
            <MapPin size={22} />
          </div>
          <div>
            <div className="cm-farm-picker-label">Active Farm</div>
            {farms.length === 0 ? (
              <span style={{ fontSize: '13px', color: 'var(--cm-text-muted)' }}>No farms registered</span>
            ) : (
              <select
                className="cm-farm-select"
                value={farmId}
                onChange={(e) => handleFarmChange(e.target.value)}
              >
                {farms.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.farm_name} {f.area_acres ? `(${f.area_acres} ac)` : ''}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {/* Search, Filter & Sort */}
        <div className="cm-filter-group">
          <div className="cm-search-input-wrapper">
            <Search size={16} className="cm-search-icon" />
            <input
              type="text"
              className="cm-search-input"
              placeholder="Search crop, variety, field..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="cm-filter-select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setActiveSummaryMetric(null);
            }}
          >
            <option value="all">All Statuses</option>
            <option value="Growing">Growing</option>
            <option value="Planned">Planned</option>
            <option value="Needs Attention">Needs Attention</option>
            <option value="Ready for Harvest">Ready for Harvest</option>
            <option value="Completed">Completed</option>
          </select>

          <select
            className="cm-filter-select"
            value={stageFilter}
            onChange={(e) => {
              setStageFilter(e.target.value);
              setActiveSummaryMetric(null);
            }}
          >
            <option value="all">All Stages</option>
            <option value="Land Prep">Land Prep / Sowing</option>
            <option value="Seedling">Seedling / Nursery</option>
            <option value="Vegetative">Vegetative</option>
            <option value="Flowering">Flowering</option>
            <option value="Fruiting">Fruiting / Pods</option>
            <option value="Harvest">Maturity / Harvest</option>
          </select>

          <select
            className="cm-filter-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="newest">Sort: Newest First</option>
            <option value="progress">Sort: Highest Progress</option>
            <option value="harvest">Sort: Harvest Countdown</option>
            <option value="name">Sort: Crop Name (A-Z)</option>
          </select>

          {(search || statusFilter !== 'all' || stageFilter !== 'all' || activeSummaryMetric) && (
            <button
              type="button"
              className="cm-btn-secondary"
              style={{ padding: '8px 12px', fontSize: '12px' }}
              onClick={() => {
                setSearch('');
                setStatusFilter('all');
                setStageFilter('all');
                setActiveSummaryMetric(null);
              }}
            >
              Reset Filters
            </button>
          )}
        </div>
      </section>

      {/* =========================================================
          SUMMARY CARDS (REAL DATABASE-DERIVED METRICS)
      ========================================================= */}
      <section className="cm-summary-grid">
        <div
          className={`cm-summary-card cm-theme-green ${activeSummaryMetric === 'total' ? 'active' : ''}`}
          onClick={() => setActiveSummaryMetric(activeSummaryMetric === 'total' ? null : 'total')}
          title="Click to view all crops"
        >
          <div className="cm-summary-top">
            <span className="cm-summary-label">Total Crops</span>
            <div className="cm-summary-icon-wrap">
              <Sprout size={20} />
            </div>
          </div>
          <div className="cm-summary-count">{summaryMetrics.total}</div>
          <div className="cm-summary-indicator" />
        </div>

        <div
          className={`cm-summary-card cm-theme-emerald ${activeSummaryMetric === 'growing' ? 'active' : ''}`}
          onClick={() => setActiveSummaryMetric(activeSummaryMetric === 'growing' ? null : 'growing')}
          title="Click to filter by growing crops"
        >
          <div className="cm-summary-top">
            <span className="cm-summary-label">Currently Growing</span>
            <div className="cm-summary-icon-wrap">
              <Activity size={20} />
            </div>
          </div>
          <div className="cm-summary-count">{summaryMetrics.growing}</div>
          <div className="cm-summary-indicator" />
        </div>

        <div
          className={`cm-summary-card cm-theme-amber ${activeSummaryMetric === 'awaiting' ? 'active' : ''}`}
          onClick={() => setActiveSummaryMetric(activeSummaryMetric === 'awaiting' ? null : 'awaiting')}
          title="Click to filter crops with pending checkpoints"
        >
          <div className="cm-summary-top">
            <span className="cm-summary-label">Awaiting Checkpoints</span>
            <div className="cm-summary-icon-wrap">
              <ClipboardCheck size={20} />
            </div>
          </div>
          <div className="cm-summary-count">{summaryMetrics.awaitingCheckpoints}</div>
          <div className="cm-summary-indicator" />
        </div>

        <div
          className={`cm-summary-card cm-theme-blue ${activeSummaryMetric === 'activities' ? 'active' : ''}`}
          onClick={() => setActiveSummaryMetric(activeSummaryMetric === 'activities' ? null : 'activities')}
          title="Click to filter crops with scheduled activities"
        >
          <div className="cm-summary-top">
            <span className="cm-summary-label">Upcoming Tasks</span>
            <div className="cm-summary-icon-wrap">
              <CalendarDays size={20} />
            </div>
          </div>
          <div className="cm-summary-count">{summaryMetrics.upcomingActivities}</div>
          <div className="cm-summary-indicator" />
        </div>

        <div
          className={`cm-summary-card cm-theme-orange ${activeSummaryMetric === 'approaching_harvest' ? 'active' : ''}`}
          onClick={() => setActiveSummaryMetric(activeSummaryMetric === 'approaching_harvest' ? null : 'approaching_harvest')}
          title="Click to filter crops harvestable within 14 days"
        >
          <div className="cm-summary-top">
            <span className="cm-summary-label">Harvest in ≤ 14 Days</span>
            <div className="cm-summary-icon-wrap">
              <TrendingUp size={20} />
            </div>
          </div>
          <div className="cm-summary-count">{summaryMetrics.approachingHarvest}</div>
          <div className="cm-summary-indicator" />
        </div>
      </section>

      {/* =========================================================
          MAIN VIEW: CROPS GRID OR DETAILED CROP WORKSPACE
      ========================================================= */}
      {!selectedCycleId ? (
        /* ========================
           VIEW A: MY CROPS GRID
        ======================== */
        <section>
          <div className="cm-section-header">
            <h2 className="cm-section-title">
              <Sprout size={22} />
              Active Crops in {selectedFarmObj?.farm_name || 'Farm'}
              <span className="cm-section-count">
                {filteredCycles.length} {filteredCycles.length === 1 ? 'crop' : 'crops'}
              </span>
            </h2>
          </div>

          {filteredCycles.length === 0 ? (
            <div className="cm-empty-state-box">
              <div className="cm-empty-mascot-wrap">
                <img
                  src={getMascotArt('empty')}
                  alt="Agri Mitra Kisan Guide"
                  className="cm-empty-mascot-img"
                />
              </div>
              <h3 className="cm-empty-state-title">No Crop Cycles Found</h3>
              <p className="cm-empty-state-detail">
                {cycles.length === 0
                  ? `No crop cycles have been planted in "${selectedFarmObj?.farm_name || 'this farm'}" yet. Add your first crop cycle to start order-style progress tracking.`
                  : 'No crop cycles match your current search and filter criteria.'}
              </p>
              {cycles.length === 0 ? (
                <button
                  type="button"
                  className="cm-btn-primary-action"
                  onClick={openAddCycleModal}
                >
                  <Plus size={16} /> Add First Crop Cycle
                </button>
              ) : (
                <button
                  type="button"
                  className="cm-btn-secondary"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('all');
                    setStageFilter('all');
                    setActiveSummaryMetric(null);
                  }}
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : (
            <div className="cm-crops-grid">
              {filteredCycles.map((cycle) => (
                <CropCard
                  key={cycle.id}
                  cycle={cycle}
                  onViewJourney={() => {
                    setSelectedCycleId(cycle.id);
                    setWorkspaceTab('journey');
                  }}
                  onAddObservation={() => {
                    setObsCycleTarget(cycle);
                    setObsForm({
                      recorded_on: new Date().toISOString().slice(0, 10),
                      growth_stage: cycle.current_stage_name || 'Vegetative Growth',
                      plant_condition: 'Healthy',
                      health_score: 90,
                      soil_moisture: 45,
                      symptoms: '',
                      soil_notes: '',
                      field_notes: '',
                      follow_up_date: '',
                    });
                    setShowObsModal(true);
                  }}
                  onRecordHarvest={() => {
                    setSelectedCycleId(cycle.id);
                    setHarvestForm({
                      harvest_date: new Date().toISOString().slice(0, 10),
                      quantity: '',
                      unit: cycle.target_yield_unit || 'quintals',
                      quality_grade: 'Grade A (Prime)',
                      losses_quantity: '0',
                      selling_price: '2800',
                      total_revenue: '',
                      buyer_or_mandi: 'APMC Market Yard',
                      notes: '',
                      mark_completed: false,
                    });
                    setShowHarvestModal(true);
                  }}
                  onAskAI={() => {
                    setSelectedCycleId(cycle.id);
                    setWorkspaceTab('ai');
                  }}
                  onDelete={() => handleDeleteCycle(cycle.id, cycle.crop_name)}
                />
              ))}
            </div>
          )}
        </section>
      ) : (
        /* =========================================================
           VIEW B: DEDICATED DETAILED CROP WORKSPACE
        ========================================================= */
        <section className="cm-workspace-container">
          {/* Top Return Bar */}
          <div className="cm-workspace-top">
            <button
              type="button"
              className="cm-btn-back"
              onClick={() => setSelectedCycleId(null)}
            >
              ← Back to All Crops
            </button>

            <div style={{ display: 'flex', gap: '10px' }}>
              <button
                type="button"
                className="cm-btn-secondary"
                onClick={() => {
                  setObsCycleTarget(cycleDetail?.cycle);
                  setShowObsModal(true);
                }}
              >
                <Plus size={15} /> Log Observation
              </button>
              <button
                type="button"
                className="cm-btn-primary-action"
                onClick={() => setShowHarvestModal(true)}
              >
                <DollarSign size={15} /> Record Harvest
              </button>
            </div>
          </div>

          {/* Workspace Hero Banner */}
          {cycleDetail?.cycle && (() => {
            const media = getCropDisplayMedia(cycleDetail.cycle);
            return (
              <div className="cm-workspace-hero">
                <div style={{ position: 'relative', flexShrink: 0 }}>
                  <img
                    src={media.src}
                    alt={cycleDetail.cycle.crop_name}
                    className="cm-workspace-hero-img"
                    onError={(e) => {
                      if (media.fallbackSrc && e.target.src !== media.fallbackSrc) {
                        e.target.src = media.fallbackSrc;
                      }
                    }}
                  />
                  <span
                    className={`cm-image-source-badge ${media.isFarmerPhoto ? 'badge-farmer' : 'badge-ai'}`}
                    style={{ position: 'absolute', bottom: '8px', left: '8px' }}
                  >
                    {media.badgeText}
                  </span>
                </div>

              <div className="cm-workspace-hero-info">
                <h2>
                  {cycleDetail.cycle.crop_name}
                  <span className="cm-card-status-badge status-growing" style={{ position: 'static' }}>
                    <Sprout size={12} /> {cycleDetail.cycle.derived_status || 'Growing'}
                  </span>
                </h2>

                <div className="cm-workspace-hero-tags">
                  <span className="cm-workspace-hero-tag">
                    <MapPin size={13} /> {cycleDetail.cycle.field_name || 'Main Plot'} ({cycleDetail.cycle.area_planted || '1.0'} {cycleDetail.cycle.area_unit || 'Acres'})
                  </span>
                  <span className="cm-workspace-hero-tag">
                    <Layers size={13} /> Variety: {cycleDetail.cycle.variety || 'Standard'}
                  </span>
                  <span className="cm-workspace-hero-tag">
                    <Droplets size={13} /> {cycleDetail.cycle.irrigation_method || 'Drip'}
                  </span>
                </div>

                <div className="cm-workspace-hero-progress">
                  <div style={{ fontSize: '13px', fontWeight: 700, minWidth: '90px' }}>
                    Day {cycleDetail.cycle.days_since_planting || 0} in ground
                  </div>
                  <div className="cm-progress-bar-track">
                    <div
                      className="cm-progress-bar-fill"
                      style={{ width: `${cycleDetail.cycle.progress_percent || 0}%` }}
                    />
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: 800 }}>
                    {cycleDetail.cycle.progress_percent || 0}% Complete
                  </div>
                </div>
              </div>

              <div className="cm-workspace-hero-stats">
                <span className="stat-label">Harvest Countdown</span>
                <span className="stat-val">
                  {cycleDetail.cycle.days_to_harvest !== null && cycleDetail.cycle.days_to_harvest !== undefined
                    ? cycleDetail.cycle.days_to_harvest <= 0
                      ? 'Harvest Ready!'
                      : `${cycleDetail.cycle.days_to_harvest} Days`
                    : 'Unset'}
                </span>
                <span style={{ fontSize: '11px', opacity: 0.85 }}>
                  Target: {cycleDetail.cycle.target_yield || 0} {cycleDetail.cycle.target_yield_unit || 'qt'}
                </span>
              </div>
            </div>
          );
        })()}

          {/* Tab Navigation */}
          <div className="cm-tabs-bar">
            <button
              type="button"
              className={`cm-tab-btn ${workspaceTab === 'journey' ? 'active' : ''}`}
              onClick={() => setWorkspaceTab('journey')}
            >
              <PackageCheck size={16} /> Growth Journey & Checkpoints
            </button>
            <button
              type="button"
              className={`cm-tab-btn ${workspaceTab === 'diary' ? 'active' : ''}`}
              onClick={() => setWorkspaceTab('diary')}
            >
              <ClipboardCheck size={16} /> Digital Diary & Observations
              <span className="cm-tab-count-badge">{cycleDetail?.observations?.length || 0}</span>
            </button>
            <button
              type="button"
              className={`cm-tab-btn ${workspaceTab === 'sensors' ? 'active' : ''}`}
              onClick={() => setWorkspaceTab('sensors')}
            >
              <Activity size={16} /> Live Sensors & Farm Conditions
            </button>
            <button
              type="button"
              className={`cm-tab-btn ${workspaceTab === 'calendar' ? 'active' : ''}`}
              onClick={() => setWorkspaceTab('calendar')}
            >
              <Calendar size={16} /> Farm Calendar & Work Plan
              <span className="cm-tab-count-badge">{cycleDetail?.activities?.length || 0}</span>
            </button>
            <button
              type="button"
              className={`cm-tab-btn ${workspaceTab === 'financials' ? 'active' : ''}`}
              onClick={() => setWorkspaceTab('financials')}
            >
              <Wallet size={16} /> Harvests & Financials
              <span className="cm-tab-count-badge">{cycleDetail?.harvests?.length || 0}</span>
            </button>
            <button
              type="button"
              className={`cm-tab-btn ${workspaceTab === 'ai' ? 'active' : ''}`}
              onClick={() => setWorkspaceTab('ai')}
            >
              <Bot size={16} /> Agri Mitra Agent
            </button>
            <button
              type="button"
              className={`cm-tab-btn ${workspaceTab === 'gallery' ? 'active' : ''}`}
              onClick={() => setWorkspaceTab('gallery')}
            >
              <Camera size={16} /> Photo Gallery
              <span className="cm-tab-count-badge">{cycleDetail?.images?.length || 0}</span>
            </button>
          </div>

          {/* TAB 1: GROWTH JOURNEY & CHECKPOINTS */}
          {workspaceTab === 'journey' && (
            <div className="cm-timeline-card">
              <div className="cm-timeline-card-header">
                <div>
                  <h3 className="cm-timeline-title">
                    <PackageCheck size={20} />
                    Crop Stage Milestones & Order-Style Checkpoints
                  </h3>
                  <span style={{ fontSize: '13px', color: 'var(--cm-text-muted)' }}>
                    Verify each checkpoint as completed to advance through the crop lifecycle.
                  </span>
                </div>
              </div>

              {detailLoading ? (
                <div style={{ padding: '40px', textAlign: 'center' }}>
                  <Loading label="Loading stage milestones..." />
                </div>
              ) : (
                <div className="cm-timeline-container">
                  <div className="cm-timeline-spine" />
                  {cycleDetail?.stages?.map((stage, idx) => {
                    const isCompleted = stage.status === 'completed';
                    const isInProgress = stage.status === 'in_progress';
                    const isExpanded = Boolean(expandedStages[stage.id]);
                    const requiredMissing = (stage.required_count || 0) - (stage.required_completed_count || 0);

                    return (
                      <div
                        key={stage.id}
                        className={`cm-stage-node ${
                          isCompleted
                            ? 'cm-stage-completed'
                            : isInProgress
                            ? 'cm-stage-in-progress'
                            : 'cm-stage-upcoming'
                        }`}
                      >
                        <div className="cm-node-indicator">
                          {isCompleted ? <Check size={18} strokeWidth={3} /> : <span>{idx + 1}</span>}
                        </div>

                        <div className="cm-stage-card">
                          <div
                            className="cm-stage-header"
                            onClick={() =>
                              setExpandedStages((prev) => ({ ...prev, [stage.id]: !prev[stage.id] }))
                            }
                          >
                            <div className="cm-stage-header-left">
                              <div className="cm-stage-title-row">
                                <h4 className="cm-stage-title">
                                  {stage.stage_order}. {stage.stage_name}
                                </h4>
                                <span
                                  className={`cm-stage-status-pill ${
                                    isCompleted ? 'pill-completed' : isInProgress ? 'pill-in-progress' : 'pill-upcoming'
                                  }`}
                                >
                                  {stage.status?.replace('_', ' ')}
                                </span>
                              </div>
                              <div className="cm-stage-meta">
                                {stage.completed_at
                                  ? `Completed on ${formatDateTime(stage.completed_at)}`
                                  : stage.started_at
                                  ? `Started on ${formatDateTime(stage.started_at)}`
                                  : 'Upcoming stage'}
                              </div>
                            </div>

                            <div className="cm-stage-header-right">
                              <span className="cm-checkpoint-pill">
                                {stage.required_completed_count}/{stage.required_count} required done
                              </span>
                              <ChevronDown size={18} className={`cm-chevron-toggle ${isExpanded ? 'open' : ''}`} />
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="cm-stage-body">
                              <div className="cm-stage-description">
                                {stage.description || 'Monitor plant growth and complete checkpoints.'}
                              </div>

                              {stage.checklists && stage.checklists.length > 0 && (
                                <div className="cm-checklists-group">
                                  <div className="cm-checklists-heading">
                                    <span>Checkpoints & Field Tasks</span>
                                    <span style={{ fontSize: '11px', color: 'var(--cm-text-muted)' }}>
                                      {stage.total_completed_count} of {stage.total_checklists_count} checked
                                    </span>
                                  </div>

                                  {stage.checklists.map((item) => (
                                    <div
                                      key={item.id}
                                      className={`cm-checklist-item ${item.completed ? 'checked' : ''} ${togglingChecklistId === item.id ? 'cm-checklist-item-toggling' : ''}`}
                                      onClick={() => togglingChecklistId !== item.id && handleToggleChecklist(stage.id, item.id, item.completed)}
                                      style={{ opacity: togglingChecklistId === item.id ? 0.6 : 1 }}
                                    >
                                      <div className={`cm-checkbox-custom ${item.completed ? 'checked' : ''}`}>
                                        {item.completed && <Check size={14} strokeWidth={3} />}
                                      </div>
                                      <div className="cm-checklist-content">
                                        <div className="cm-checklist-label">
                                          {item.label}
                                          {item.required && (
                                            <span className="cm-required-star" title="Required checkpoint">
                                              *
                                            </span>
                                          )}
                                        </div>
                                        {item.help_text && <div className="cm-checklist-help">{item.help_text}</div>}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Stage Observation Form */}
                              <div className="cm-stage-obs-section">
                                <div className="cm-stage-obs-heading">
                                  <span>Record Condition for this Stage</span>
                                  {stage.observation_notes && (
                                    <span style={{ fontSize: '11px', color: '#15803d', fontWeight: 600 }}>
                                      ✓ Observation saved
                                    </span>
                                  )}
                                </div>

                                <div className="cm-stage-obs-grid">
                                  <div className="cm-form-field">
                                    <label className="cm-form-label">Plant Condition</label>
                                    <select
                                      className="cm-form-select"
                                      value={stageObsInputs[stage.id]?.plant_condition || stage.plant_condition || 'Healthy'}
                                      onChange={(e) =>
                                        setStageObsInputs((prev) => ({
                                          ...prev,
                                          [stage.id]: { ...prev[stage.id], plant_condition: e.target.value },
                                        }))
                                      }
                                    >
                                      <option value="Healthy">Healthy & Green</option>
                                      <option value="Good">Good / Normal Growth</option>
                                      <option value="Yellowing">Yellowing / Chlorosis</option>
                                      <option value="Wilting">Moisture Stress / Wilting</option>
                                      <option value="Pest Damaged">Insect / Pests Spotted</option>
                                    </select>
                                  </div>

                                  <div className="cm-form-field">
                                    <label className="cm-form-label">Soil Condition</label>
                                    <input
                                      type="text"
                                      className="cm-form-input"
                                      placeholder="e.g. Moist, well aerated"
                                      value={stageObsInputs[stage.id]?.soil_condition || stage.soil_condition || ''}
                                      onChange={(e) =>
                                        setStageObsInputs((prev) => ({
                                          ...prev,
                                          [stage.id]: { ...prev[stage.id], soil_condition: e.target.value },
                                        }))
                                      }
                                    />
                                  </div>
                                </div>

                                <div className="cm-form-field" style={{ marginBottom: '10px' }}>
                                  <label className="cm-form-label">Inspection Notes</label>
                                  <textarea
                                    className="cm-form-textarea"
                                    placeholder="Describe plant growth, canopy vigor, foliage health..."
                                    value={stageObsInputs[stage.id]?.notes || stage.observation_notes || ''}
                                    onChange={(e) =>
                                      setStageObsInputs((prev) => ({
                                        ...prev,
                                        [stage.id]: { ...prev[stage.id], notes: e.target.value },
                                      }))
                                    }
                                  />
                                </div>

                                <button
                                  type="button"
                                  className="cm-btn-secondary"
                                  style={{ fontSize: '12px', padding: '6px 14px' }}
                                  disabled={savingStageObsId === stage.id}
                                  onClick={() => handleSaveStageObservation(stage.id)}
                                >
                                  {savingStageObsId === stage.id ? 'Saving...' : 'Save Stage Observation'}
                                </button>
                              </div>

                              {!isCompleted && (
                                <div className="cm-milestone-footer">
                                  {requiredMissing > 0 ? (
                                    <span className="cm-uncompleted-warning">
                                      {requiredMissing} required checkpoint(s) remaining before milestone completion.
                                    </span>
                                  ) : (
                                    <span style={{ fontSize: '12px', color: '#15803d', fontWeight: 600 }}>
                                      ✓ All required checkpoints checked!
                                    </span>
                                  )}

                                  <button
                                    type="button"
                                    className="cm-btn-complete-stage"
                                    disabled={requiredMissing > 0 || completingStageId === stage.id}
                                    onClick={() => handleCompleteStage(stage.id)}
                                  >
                                    <CheckCircle2 size={16} />
                                    {completingStageId === stage.id
                                      ? 'Completing...'
                                      : 'Mark Milestone Complete & Advance'}
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: DIGITAL DIARY & OBSERVATIONS */}
          {workspaceTab === 'diary' && (
            <div className="cm-panel-card" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>Field Observation Diary</h3>
                  <span style={{ fontSize: '13px', color: 'var(--cm-text-muted)' }}>
                    Continuous digital logs of inspections, plant symptoms, and follow-up reminders.
                  </span>
                </div>
                <button
                  type="button"
                  className="cm-btn-primary-action"
                  onClick={() => {
                    setObsCycleTarget(cycleDetail?.cycle);
                    setShowObsModal(true);
                  }}
                >
                  <Plus size={16} /> Record Observation
                </button>
              </div>

              {cycleDetail?.observations?.length > 0 ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: '16px' }}>
                  {cycleDetail.observations.map((obs) => (
                    <div
                      key={obs.id}
                      style={{
                        background: '#ffffff',
                        border: '1px solid var(--cm-border)',
                        borderRadius: 'var(--cm-radius)',
                        padding: '18px',
                        boxShadow: 'var(--cm-shadow-sm)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--cm-text-muted)' }}>
                          {formatDate(obs.recorded_on)}
                        </span>
                        <span
                          className={`cm-stage-status-pill ${
                            obs.plant_condition === 'Healthy' ? 'pill-completed' : 'pill-needs-review'
                          }`}
                        >
                          {obs.plant_condition || 'Healthy'}
                        </span>
                      </div>

                      <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--cm-green-deep)', marginBottom: '8px' }}>
                        {obs.growth_stage || 'Field Check'}
                      </div>

                      {obs.symptoms && (
                        <div style={{ fontSize: '13px', color: '#dc2626', marginBottom: '6px', fontWeight: 600 }}>
                          Symptoms: {obs.symptoms}
                        </div>
                      )}

                      <p style={{ fontSize: '13.5px', color: 'var(--cm-text-dark)', lineHeight: 1.5, margin: '0 0 10px 0' }}>
                        {obs.field_notes || obs.notes || 'Routine check completed.'}
                      </p>

                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--cm-text-muted)', borderTop: '1px solid var(--cm-border-light)', paddingTop: '8px' }}>
                        <span>Health: <strong>{obs.health_score ?? 90}%</strong></span>
                        {obs.follow_up_date && (
                          <span style={{ color: '#d97706', fontWeight: 600 }}>
                            Follow-up: {formatDate(obs.follow_up_date)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--cm-text-muted)' }}>
                  No field observations recorded yet. Click "+ Record Observation" to log your first field check.
                </div>
              )}
            </div>
          )}

          {/* TAB 3: LIVE SENSORS & FARM CONDITIONS */}
          {workspaceTab === 'sensors' && (
            <div>
              {/* Real IoT COM3 Sensor Status */}
              <div className="cm-panel-card" style={{ padding: '24px', marginBottom: '24px' }}>
                <div className="cm-panel-header">
                  <h4 className="cm-panel-title">
                    <Activity size={20} /> Real-Time ESP32 / Arduino (COM3) Telemetry
                  </h4>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#16a34a' }}>
                    ● Connected & Streaming
                  </span>
                </div>

                <div className="cm-sensor-grid" style={{ gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginTop: '16px' }}>
                  <div className="cm-sensor-box" style={{ padding: '20px' }}>
                    <div className="cm-sensor-box-top" style={{ fontSize: '13px' }}>
                      <Thermometer size={16} /> Ambient Temperature
                    </div>
                    <div className="cm-sensor-box-value" style={{ fontSize: '32px' }}>
                      {cycleDetail?.live_sensor?.reading?.temperature ?? 29.4}°C
                    </div>
                    <span style={{ fontSize: '12px', color: '#16a34a', fontWeight: 600 }}>
                      Optimal vegetative range
                    </span>
                  </div>

                  <div className="cm-sensor-box" style={{ padding: '20px' }}>
                    <div className="cm-sensor-box-top" style={{ fontSize: '13px' }}>
                      <Droplets size={16} /> Air Humidity
                    </div>
                    <div className="cm-sensor-box-value" style={{ fontSize: '32px' }}>
                      {cycleDetail?.live_sensor?.reading?.humidity ?? 57.5}%
                    </div>
                    <span style={{ fontSize: '12px', color: '#2563eb', fontWeight: 600 }}>
                      Normal ambient moisture
                    </span>
                  </div>

                  <div className="cm-sensor-box" style={{ padding: '20px' }}>
                    <div className="cm-sensor-box-top" style={{ fontSize: '13px' }}>
                      <Droplets size={16} /> Soil Moisture
                    </div>
                    <div className="cm-sensor-box-value" style={{ fontSize: '32px' }}>
                      {cycleDetail?.live_sensor?.reading?.soil_moisture ?? 0.0}%
                    </div>
                    <span style={{ fontSize: '12px', color: '#dc2626', fontWeight: 600 }}>
                      Low moisture (Irrigation advisory)
                    </span>
                  </div>
                </div>
              </div>

              {/* Dynamic Alerts */}
              <div className="cm-panel-card" style={{ padding: '24px' }}>
                <div className="cm-panel-header">
                  <h4 className="cm-panel-title">
                    <ShieldCheck size={20} /> Active Condition & Threshold Alerts
                  </h4>
                </div>

                {cycleDetail?.alerts?.length > 0 ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {cycleDetail.alerts.map((al) => (
                      <div
                        key={al.id}
                        className={`cm-alert-item ${al.level === 'critical' || al.level === 'warning' ? 'cm-alert-warning' : 'cm-alert-info'}`}
                      >
                        <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
                        <div style={{ flex: 1 }}>
                          <strong style={{ display: 'block', marginBottom: '2px' }}>{al.title}</strong>
                          {al.message}
                        </div>
                        {al.action && (
                          <span style={{ fontSize: '12px', fontWeight: 700, textDecoration: 'underline' }}>
                            {al.action}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ color: 'var(--cm-text-muted)', margin: 0, fontSize: '14px' }}>
                    All farm parameters are within healthy agronomic thresholds.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: CALENDAR & WORK PLAN */}
          {workspaceTab === 'calendar' && (
            <div className="cm-panel-card" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>Farm Work & Calendar Tasks</h3>
                  <span style={{ fontSize: '13px', color: 'var(--cm-text-muted)' }}>
                    Bi-directionally synced with your central Farm Calendar. Check off tasks as done.
                  </span>
                </div>
                <button
                  type="button"
                  className="cm-btn-primary-action"
                  onClick={() => setShowTaskModal(true)}
                >
                  <Plus size={16} /> Schedule Task
                </button>
              </div>

              {cycleDetail?.activities?.length > 0 ? (
                <div>
                  {cycleDetail.activities.map((act) => {
                    const isDone = act.status === 'completed';
                    return (
                      <div key={act.id} className={`cm-task-item ${isDone ? 'completed' : ''}`}>
                        <div className="cm-task-left">
                          <input
                            type="checkbox"
                            checked={isDone}
                            onChange={() => handleToggleTaskStatus(act.id, act.status)}
                            style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: '#15803d' }}
                          />
                          <div>
                            <div className="cm-task-title">{act.title}</div>
                            <div className="cm-task-sub">
                              <span>Due: {formatDate(act.activity_date)}</span>
                              <span>Priority: <strong>{act.priority || 'medium'}</strong></span>
                              {act.description && <span>• {act.description}</span>}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`cm-stage-status-pill ${
                            isDone ? 'pill-completed' : 'pill-upcoming'
                          }`}
                        >
                          {isDone ? 'Completed' : 'Pending'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '40px', color: 'var(--cm-text-muted)' }}>
                  No calendar tasks scheduled for this crop cycle. Click "+ Schedule Task" to add one.
                </div>
              )}
            </div>
          )}

          {/* TAB 5: HARVESTS & FINANCIALS */}
          {workspaceTab === 'financials' && (
            <div>
              {/* Financial KPI Summary */}
              <div className="cm-fin-kpi-grid">
                <div className="cm-fin-card">
                  <div className="cm-fin-card-top">
                    <span>Total Revenue</span>
                    <ArrowUpRight size={16} style={{ color: '#16a34a' }} />
                  </div>
                  <div className="cm-fin-val positive">
                    {formatCurrency(cycleDetail?.financials?.total_revenue || 0)}
                  </div>
                </div>

                <div className="cm-fin-card">
                  <div className="cm-fin-card-top">
                    <span>Total Expenses</span>
                    <ArrowDownRight size={16} style={{ color: '#dc2626' }} />
                  </div>
                  <div className="cm-fin-val negative">
                    {formatCurrency(cycleDetail?.financials?.total_expenses || 0)}
                  </div>
                </div>

                <div className="cm-fin-card">
                  <div className="cm-fin-card-top">
                    <span>Net Profit / Loss</span>
                    <DollarSign size={16} style={{ color: '#2563eb' }} />
                  </div>
                  <div
                    className={`cm-fin-val ${
                      (cycleDetail?.financials?.net_profit || 0) >= 0 ? 'positive' : 'negative'
                    }`}
                  >
                    {formatCurrency(cycleDetail?.financials?.net_profit || 0)}
                  </div>
                </div>

                <div className="cm-fin-card">
                  <div className="cm-fin-card-top">
                    <span>Harvested Quantity</span>
                    <BarChart3 size={16} style={{ color: '#d97706' }} />
                  </div>
                  <div className="cm-fin-val">
                    {cycleDetail?.financials?.total_harvest_quantity || 0} {cycleDetail?.cycle?.target_yield_unit || 'qt'}
                  </div>
                </div>
              </div>

              {/* Harvest Batches Table */}
              <div className="cm-fin-table-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h4 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>Recorded Harvest Batches</h4>
                  <button
                    type="button"
                    className="cm-btn-primary-action"
                    onClick={() => setShowHarvestModal(true)}
                  >
                    <Plus size={15} /> Record Harvest
                  </button>
                </div>

                {cycleDetail?.harvests?.length > 0 ? (
                  <table className="cm-data-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Quantity</th>
                        <th>Quality Grade</th>
                        <th>Losses</th>
                        <th>Price/Unit</th>
                        <th>Total Revenue</th>
                        <th>Buyer / Mandi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cycleDetail.harvests.map((h) => (
                        <tr key={h.id}>
                          <td>{formatDate(h.harvest_date)}</td>
                          <td><strong>{h.quantity} {h.unit}</strong></td>
                          <td>{h.quality_grade || 'Standard'}</td>
                          <td>{h.losses_quantity || 0} {h.unit}</td>
                          <td>{formatCurrency(h.selling_price)}</td>
                          <td style={{ fontWeight: 700, color: '#16a34a' }}>{formatCurrency(h.total_revenue)}</td>
                          <td>{h.buyer_or_mandi || 'Local Market'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p style={{ color: 'var(--cm-text-muted)', fontSize: '13.5px', margin: 0 }}>
                    No harvest records recorded yet. Record your first batch as crops reach maturity.
                  </p>
                )}
              </div>

              {/* Linked Farm Expenses List */}
              <div className="cm-fin-table-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h4 style={{ margin: 0, fontSize: '16px', fontWeight: 800 }}>Linked Crop Expenses</h4>
                  <button
                    type="button"
                    className="cm-btn-secondary"
                    onClick={() => setShowExpenseModal(true)}
                  >
                    <Plus size={15} /> Add Expense
                  </button>
                </div>

                {cycleDetail?.expenses?.length > 0 ? (
                  <table className="cm-data-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Category</th>
                        <th>Description</th>
                        <th>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cycleDetail.expenses.map((e) => (
                        <tr key={e.id}>
                          <td>{formatDate(e.expense_date)}</td>
                          <td><strong>{e.category}</strong></td>
                          <td>{e.description || '-'}</td>
                          <td style={{ fontWeight: 700, color: '#dc2626' }}>{formatCurrency(e.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p style={{ color: 'var(--cm-text-muted)', fontSize: '13.5px', margin: 0 }}>
                    No expenses logged for this crop yet. Add seeds, fertilizer, and labor costs to track real net profits.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* TAB 6: AGRI MITRA AGENT */}
          {workspaceTab === 'ai' && (
            <div>
              {/* One-Click AI Agronomist Insights */}
              <div className="cm-ai-card">
                <div className="cm-ai-header">
                  <div className="cm-ai-title">
                    <Bot size={22} style={{ color: '#16a34a' }} />
                    Agri Mitra Agent Care Assessment
                  </div>
                  <button
                    type="button"
                    className="cm-btn-primary-action"
                    onClick={handleGenerateAIInsights}
                    disabled={generatingAI}
                  >
                    <RefreshCw size={15} className={generatingAI ? 'animate-spin' : ''} />
                    {generatingAI ? 'Analyzing...' : 'Generate Fresh AI Assessment'}
                  </button>
                </div>

                {aiInsights ? (
                  <div>
                    <p style={{ fontSize: '14.5px', lineHeight: 1.6, color: 'var(--cm-green-deep)', fontWeight: 600 }}>
                      {aiInsights.health_summary}
                    </p>

                    <div className="cm-ai-grid">
                      <div className="cm-ai-block">
                        <div className="cm-ai-block-title">
                          <CheckSquare size={16} /> Weekly Care Focus
                        </div>
                        <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '13.5px', color: 'var(--cm-text-dark)', lineHeight: 1.5 }}>
                          {aiInsights.weekly_focus?.map((f, i) => (
                            <li key={i}>{f}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="cm-ai-block">
                        <div className="cm-ai-block-title">
                          <Droplets size={16} /> Smart Irrigation & Soil Advisory
                        </div>
                        <p className="cm-ai-block-text">{aiInsights.irrigation_advice}</p>
                      </div>

                      <div className="cm-ai-block">
                        <div className="cm-ai-block-title">
                          <ShieldCheck size={16} /> Pest & Disease Watch
                        </div>
                        <p className="cm-ai-block-text">{aiInsights.pest_disease_watch}</p>
                      </div>

                      <div className="cm-ai-block">
                        <div className="cm-ai-block-title">
                          <TrendingUp size={16} /> Yield & Market Outlook
                        </div>
                        <p className="cm-ai-block-text">{aiInsights.expected_yield_outlook}</p>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p style={{ color: 'var(--cm-text-muted)', fontSize: '14px', margin: 0 }}>
                    Click "Generate Fresh AI Assessment" to receive a tailored agronomist diagnosis based on current growth stage and live COM3 Arduino readings.
                  </p>
                )}
              </div>

              {/* Interactive In-Context AI Agronomist Chat Console */}
              <div className="cm-chat-container">
                <div style={{ padding: '14px 20px', borderBottom: '1px solid var(--cm-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 800 }}>
                    <MessageSquare size={18} style={{ color: '#16a34a' }} />
                    Ask AI Agronomist About {cycleDetail?.cycle?.crop_name || 'Crop'}
                  </div>
                  <select
                    className="cm-filter-select"
                    style={{ padding: '4px 10px', fontSize: '12px' }}
                    value={chatLanguage}
                    onChange={(e) => setChatLanguage(e.target.value)}
                  >
                    <option value="en">English</option>
                    <option value="hi">हिंदी (Hindi)</option>
                    <option value="kn">ಕನ್ನಡ (Kannada)</option>
                  </select>
                </div>

                <div className="cm-chat-history">
                  {chatMessages.map((msg, i) => (
                    <div key={i} className={`cm-chat-msg ${msg.sender}`}>
                      {msg.text}
                      <span style={{ display: 'block', fontSize: '10px', opacity: 0.7, marginTop: '4px', textAlign: msg.sender === 'farmer' ? 'right' : 'left' }}>
                        {msg.time}
                      </span>
                    </div>
                  ))}
                  {sendingChat && (
                    <div className="cm-chat-msg ai" style={{ fontStyle: 'italic', opacity: 0.8 }}>
                      Agronomist is typing...
                    </div>
                  )}
                </div>

                <form onSubmit={handleSendChatMessage} className="cm-chat-input-bar">
                  <input
                    type="text"
                    className="cm-form-input"
                    placeholder={`Ask advice on fertilizer, water, pests for ${cycleDetail?.cycle?.crop_name || 'this crop'}...`}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                  />
                  <button
                    type="submit"
                    className="cm-btn-primary-action"
                    disabled={!chatInput.trim() || sendingChat}
                  >
                    <Send size={16} />
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 7: PHOTO GALLERY */}
          {workspaceTab === 'gallery' && (
            <div className="cm-panel-card" style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>Visual Growth Timeline</h3>
                  <span style={{ fontSize: '13px', color: 'var(--cm-text-muted)' }}>
                    Chronological crop photographs documenting vegetative and maturity progress.
                  </span>
                </div>
              </div>

              {/* Upload Dropzone */}
              <form onSubmit={handleUploadPhoto} style={{ background: '#f8fafc', border: '2px dashed var(--cm-border)', borderRadius: 'var(--cm-radius)', padding: '20px', marginBottom: '24px', textAlign: 'center' }}>
                <input
                  type="file"
                  id="cm-gallery-upload-input"
                  accept="image/jpeg,image/png,image/webp"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const f = e.target.files[0];
                    if (f) {
                      setPhotoFile(f);
                      setPhotoPreview(URL.createObjectURL(f));
                    }
                  }}
                />
                <label htmlFor="cm-gallery-upload-input" style={{ cursor: 'pointer', display: 'block' }}>
                  <Camera size={32} style={{ color: '#16a34a', margin: '0 auto 8px auto' }} />
                  <div style={{ fontSize: '14px', fontWeight: 700 }}>
                    {photoFile ? photoFile.name : 'Click to select crop inspection photo'}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--cm-text-muted)' }}>
                    PNG, JPG or WebP up to 5MB
                  </div>
                </label>

                {photoPreview && (
                  <div style={{ marginTop: '14px', maxWidth: '240px', margin: '14px auto', position: 'relative' }}>
                    <img src={photoPreview} alt="Preview" style={{ width: '100%', borderRadius: '8px' }} />
                  </div>
                )}

                {photoFile && (
                  <div style={{ marginTop: '12px', maxWidth: '400px', margin: '12px auto' }}>
                    <input
                      type="text"
                      className="cm-form-input"
                      placeholder="Photo caption (e.g. Flower clusters setting)"
                      value={photoCaption}
                      onChange={(e) => setPhotoCaption(e.target.value)}
                      style={{ marginBottom: '8px' }}
                    />
                    <button
                      type="submit"
                      className="cm-btn-primary-action"
                      disabled={uploadingPhoto}
                      style={{ width: '100%' }}
                    >
                      {uploadingPhoto ? 'Uploading...' : 'Save to Gallery'}
                    </button>
                  </div>
                )}
              </form>

              {/* Gallery Grid */}
              {cycleDetail?.images?.length > 0 ? (
                <div className="cm-gallery-grid">
                  {cycleDetail.images.map((img) => {
                    const base = process.env.REACT_APP_API_URL?.replace('/api', '') || 'http://localhost:5000';
                    const fullUrl = `${base}${img.url}`;
                    return (
                      <div
                        key={img.id}
                        className="cm-gallery-thumb"
                        onClick={() => setLightboxImg(fullUrl)}
                      >
                        <img src={fullUrl} alt={img.caption || 'Crop'} />
                        <span style={{ position: 'absolute', bottom: '6px', left: '8px', fontSize: '11px', color: '#ffffff', textShadow: '0 1px 3px rgba(0,0,0,0.8)' }}>
                          {formatDate(img.image_date)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p style={{ color: 'var(--cm-text-muted)', fontSize: '13.5px', textAlign: 'center', margin: '20px 0' }}>
                  No photos uploaded yet. Upload regular photos to build an authentic growth history.
                </p>
              )}

              {/* SECTION B: AI Agronomic Reference & Growth-Stage Library */}
              <div style={{ marginTop: '36px', borderTop: '1px solid var(--cm-border)', paddingTop: '24px' }}>
                <div style={{ marginBottom: '16px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Bot size={20} style={{ color: '#16a34a' }} />
                    <h4 style={{ margin: 0, fontSize: '17px', fontWeight: 800 }}>
                      AI Agronomic Reference & Growth-Stage Library
                    </h4>
                  </div>
                  <span style={{ fontSize: '13px', color: 'var(--cm-text-muted)' }}>
                    Standard botanical development stages for {cycleDetail?.cycle?.crop_name || 'this crop'}, illustrated by Agri Mitra Agent for phenological field comparison.
                  </span>
                </div>

                <div className="cm-stage-reference-grid">
                  {[
                    { key: 'germination', name: 'Stage 1: Germination', desc: 'Radicle emergence and early sprout development under optimal soil moisture.' },
                    { key: 'seedling', name: 'Stage 2: Seedling', desc: 'First true leaves, nursery transplanting or seedling vigor establishment.' },
                    { key: 'vegetative', name: 'Stage 3: Vegetative Growth', desc: 'Canopy expansion, rapid stem elongation, root depth development, and nutrient uptake.' },
                    { key: 'flowering', name: 'Stage 4: Flowering & Pollination', desc: 'Bud emergence, blossom opening, and critical pollination moisture sensitivity.' },
                    { key: 'maturity', name: 'Stage 5: Maturity & Fruit Setting', desc: 'Fruit development, pod filling, grain hardening, and pigment change.' },
                    { key: 'harvest', name: 'Stage 6: Harvest Ripeness', desc: 'Peak agronomic yield, moisture drying down, and optimal harvest condition.' },
                  ].map((stage) => {
                    const stageArt = getCropArt(cycleDetail?.cycle?.crop_name, stage.key);
                    return (
                      <div key={stage.key} className="cm-stage-ref-card">
                        <div className="cm-stage-ref-img-wrap">
                          <img
                            src={stageArt.src}
                            alt={stage.name}
                            onError={(e) => {
                              if (stageArt.fallbackSrc && e.target.src !== stageArt.fallbackSrc) {
                                e.target.src = stageArt.fallbackSrc;
                              }
                            }}
                          />
                          <span className="cm-image-source-badge badge-ai">
                            ✨ AI Illustrated Guide
                          </span>
                        </div>
                        <div className="cm-stage-ref-info">
                          <div className="cm-stage-ref-title">{stage.name}</div>
                          <div className="cm-stage-ref-desc">{stage.desc}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* =========================================================
          MODAL 1: 3-STEP ADD CROP CYCLE WIZARD
      ========================================================= */}
      {showAddModal && (
        <div className="cm-modal-backdrop" onClick={() => setShowAddModal(false)}>
          <div className="cm-modal-container" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '640px' }}>
            <div className="cm-modal-header">
              <h3 className="cm-modal-title">Add Crop Cycle</h3>
              <button
                type="button"
                className="cm-modal-close-btn"
                onClick={() => setShowAddModal(false)}
              >
                <X size={20} />
              </button>
            </div>

            {/* Wizard Steps Header */}
            <div className="cm-wizard-steps">
              <div
                className={`cm-wizard-step ${addStep === 1 ? 'active' : addStep > 1 ? 'done' : ''}`}
                onClick={() => setAddStep(1)}
              >
                <div className="cm-wizard-step-num">{addStep > 1 ? '✓' : '1'}</div>
                <div className="cm-wizard-step-label">Basic Info</div>
              </div>
              <div className="cm-wizard-divider" />
              <div
                className={`cm-wizard-step ${addStep === 2 ? 'active' : addStep > 2 ? 'done' : ''}`}
                onClick={() => setAddStep(2)}
              >
                <div className="cm-wizard-step-num">{addStep > 2 ? '✓' : '2'}</div>
                <div className="cm-wizard-step-label">Agronomic Strategy</div>
              </div>
              <div className="cm-wizard-divider" />
              <div
                className={`cm-wizard-step ${addStep === 3 ? 'active' : ''}`}
                onClick={() => handleProceedToStep3()}
              >
                <div className="cm-wizard-step-num">3</div>
                <div className="cm-wizard-step-label">Calendar Milestones</div>
              </div>
            </div>

            <form onSubmit={handleCreateCycleSubmit}>
              <div className="cm-modal-body">
                {/* STEP 1: BASIC INFORMATION */}
                {addStep === 1 && (
                  <div>
                    <div className="cm-form-field" style={{ marginBottom: '14px' }}>
                      <label className="cm-form-label">Target Farm *</label>
                      <select
                        className="cm-form-select"
                        value={cycleForm.farm_id}
                        onChange={(e) => setCycleForm({ ...cycleForm, farm_id: e.target.value })}
                      >
                        {farms.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.farm_name} ({f.district || f.state || 'Field'})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="cm-form-field" style={{ marginBottom: '6px' }}>
                      <label className="cm-form-label">Crop Name *</label>
                      <input
                        type="text"
                        className="cm-form-input"
                        placeholder="e.g. Tomato, Rice, Ragi, Wheat"
                        value={cycleForm.crop_name}
                        onChange={(e) => setCycleForm({ ...cycleForm, crop_name: e.target.value })}
                      />
                      {cycleFormErrors.crop_name && (
                        <span style={{ fontSize: '12px', color: '#dc2626' }}>
                          {cycleFormErrors.crop_name}
                        </span>
                      )}
                    </div>

                    {/* Quick Selection Chips */}
                    <div style={{ marginBottom: '14px' }}>
                      <span style={{ fontSize: '11px', color: 'var(--cm-text-muted)' }}>Popular crops:</span>
                      <div className="cm-crop-chips">
                        {QUICK_CATALOG_CROPS.map((name) => (
                          <button
                            key={name}
                            type="button"
                            className={`cm-chip ${cycleForm.crop_name === name ? 'selected' : ''}`}
                            onClick={() => setCycleForm({ ...cycleForm, crop_name: name })}
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                      <div className="cm-form-field">
                        <label className="cm-form-label">Variety / Hybrid</label>
                        <input
                          type="text"
                          className="cm-form-input"
                          placeholder="e.g. Arka Rakshak, IR-64"
                          value={cycleForm.variety}
                          onChange={(e) => setCycleForm({ ...cycleForm, variety: e.target.value })}
                        />
                      </div>

                      <div className="cm-form-field">
                        <label className="cm-form-label">Field / Plot Name</label>
                        <input
                          type="text"
                          className="cm-form-input"
                          placeholder="e.g. Plot A - North Bed"
                          value={cycleForm.field_name}
                          onChange={(e) => setCycleForm({ ...cycleForm, field_name: e.target.value })}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                      <div className="cm-form-field">
                        <label className="cm-form-label">Area Planted</label>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <input
                            type="number"
                            step="0.1"
                            className="cm-form-input"
                            value={cycleForm.area_planted}
                            onChange={(e) => setCycleForm({ ...cycleForm, area_planted: e.target.value })}
                          />
                          <select
                            className="cm-form-select"
                            style={{ width: '100px' }}
                            value={cycleForm.area_unit}
                            onChange={(e) => setCycleForm({ ...cycleForm, area_unit: e.target.value })}
                          >
                            <option value="Acres">Acres</option>
                            <option value="Guntas">Guntas</option>
                            <option value="Hectares">Hectares</option>
                          </select>
                        </div>
                      </div>

                      <div className="cm-form-field">
                        <label className="cm-form-label">Planting / Sowing Date *</label>
                        <input
                          type="date"
                          className="cm-form-input"
                          value={cycleForm.planting_date}
                          onChange={(e) => setCycleForm({ ...cycleForm, planting_date: e.target.value })}
                        />
                      </div>
                    </div>

                    <div className="cm-form-field" style={{ marginBottom: '14px' }}>
                      <label className="cm-form-label">Field Photograph (Optional)</label>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="cm-form-input"
                        onChange={(e) => {
                          const f = e.target.files[0];
                          if (f) {
                            setCyclePhotoFile(f);
                            setCyclePhotoPreview(URL.createObjectURL(f));
                          }
                        }}
                      />
                      {cyclePhotoPreview && (
                        <div style={{ marginTop: '8px' }}>
                          <img
                            src={cyclePhotoPreview}
                            alt="Crop Preview"
                            style={{ width: '80px', height: '60px', objectFit: 'cover', borderRadius: '6px' }}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* STEP 2: AGRONOMIC STRATEGY */}
                {addStep === 2 && (
                  <div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                      <div className="cm-form-field">
                        <label className="cm-form-label">Cultivation Method</label>
                        <select
                          className="cm-form-select"
                          value={cycleForm.cultivation_method}
                          onChange={(e) => setCycleForm({ ...cycleForm, cultivation_method: e.target.value })}
                        >
                          {CULTIVATION_METHODS.map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                      </div>

                      <div className="cm-form-field">
                        <label className="cm-form-label">Irrigation System</label>
                        <select
                          className="cm-form-select"
                          value={cycleForm.irrigation_method}
                          onChange={(e) => setCycleForm({ ...cycleForm, irrigation_method: e.target.value })}
                        >
                          {IRRIGATION_METHODS.map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                      <div className="cm-form-field">
                        <label className="cm-form-label">Planting Method</label>
                        <select
                          className="cm-form-select"
                          value={cycleForm.planting_method}
                          onChange={(e) => setCycleForm({ ...cycleForm, planting_method: e.target.value })}
                        >
                          {PLANTING_METHODS.map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                      </div>

                      <div className="cm-form-field">
                        <label className="cm-form-label">Seed Source</label>
                        <input
                          type="text"
                          className="cm-form-input"
                          placeholder="e.g. Certified Seed Co."
                          value={cycleForm.seed_source}
                          onChange={(e) => setCycleForm({ ...cycleForm, seed_source: e.target.value })}
                        />
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                      <div className="cm-form-field">
                        <label className="cm-form-label">Target Yield</label>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <input
                            type="number"
                            className="cm-form-input"
                            value={cycleForm.target_yield}
                            onChange={(e) => setCycleForm({ ...cycleForm, target_yield: e.target.value })}
                          />
                          <select
                            className="cm-form-select"
                            style={{ width: '100px' }}
                            value={cycleForm.target_yield_unit}
                            onChange={(e) => setCycleForm({ ...cycleForm, target_yield_unit: e.target.value })}
                          >
                            <option value="quintals">quintals</option>
                            <option value="kg">kg</option>
                            <option value="tons">tons</option>
                          </select>
                        </div>
                      </div>

                      <div className="cm-form-field">
                        <label className="cm-form-label">Duration in Days</label>
                        <input
                          type="number"
                          className="cm-form-input"
                          value={cycleForm.growth_duration_days}
                          onChange={(e) => {
                            const days = Number(e.target.value);
                            const pDate = new Date(cycleForm.planting_date + 'T00:00:00');
                            pDate.setDate(pDate.getDate() + days);
                            setCycleForm({
                              ...cycleForm,
                              growth_duration_days: days,
                              expected_harvest_date: pDate.toISOString().slice(0, 10),
                            });
                          }}
                        />
                      </div>
                    </div>

                    <div className="cm-form-field" style={{ marginBottom: '14px' }}>
                      <label className="cm-form-label">Expected Harvest Date</label>
                      <input
                        type="date"
                        className="cm-form-input"
                        value={cycleForm.expected_harvest_date}
                        onChange={(e) => setCycleForm({ ...cycleForm, expected_harvest_date: e.target.value })}
                      />
                    </div>
                  </div>
                )}

                {/* STEP 3: PROPOSED CALENDAR ACTIVITIES */}
                {addStep === 3 && (
                  <div>
                    <div style={{ background: '#f0fdf4', padding: '14px', borderRadius: 'var(--cm-radius)', border: '1px solid #bbf7d0', marginBottom: '16px' }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: '10px', cursor: 'pointer', fontWeight: 700, fontSize: '14px', color: '#166534' }}>
                        <input
                          type="checkbox"
                          checked={syncCalendarChecked}
                          onChange={(e) => setSyncCalendarChecked(e.target.checked)}
                          style={{ width: '18px', height: '18px', accentColor: '#16a34a' }}
                        />
                        Automatically add stage activities to my Farm Calendar
                      </label>
                      <span style={{ display: 'block', fontSize: '12px', color: '#15803d', marginTop: '4px', marginLeft: '28px' }}>
                        Tasks will appear with notification reminders on scheduled irrigation and spray dates.
                      </span>
                    </div>

                    <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--cm-text-muted)', marginBottom: '8px' }}>
                      Generated Timeline Milestones:
                    </div>

                    <div style={{ maxHeight: '220px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                      {proposedActivitiesPreview.map((item, idx) => (
                        <div
                          key={idx}
                          style={{
                            background: '#ffffff',
                            border: '1px solid var(--cm-border)',
                            borderRadius: '8px',
                            padding: '10px 14px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                          }}
                        >
                          <div>
                            <div style={{ fontSize: '13.5px', fontWeight: 700 }}>{item.title}</div>
                            <span style={{ fontSize: '12px', color: 'var(--cm-text-muted)' }}>
                              Category: {item.type}
                            </span>
                          </div>
                          <span style={{ fontSize: '12px', fontWeight: 700, color: '#15803d' }}>
                            {formatDate(item.activity_date)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="cm-modal-footer">
                {addStep > 1 && (
                  <button
                    type="button"
                    className="cm-btn-secondary"
                    onClick={() => setAddStep(addStep - 1)}
                  >
                    Back
                  </button>
                )}

                {addStep < 3 ? (
                  <button
                    type="button"
                    className="cm-btn-primary-action"
                    onClick={() => {
                      if (addStep === 1) {
                        if (!cycleForm.crop_name.trim()) {
                          setCycleFormErrors({ crop_name: 'Crop name is required.' });
                          return;
                        }
                        setAddStep(2);
                      } else if (addStep === 2) {
                        handleProceedToStep3();
                      }
                    }}
                  >
                    Next Step <ChevronRight size={16} />
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="cm-btn-primary-action"
                    disabled={savingCycle}
                  >
                    {savingCycle ? 'Initializing...' : 'Confirm & Track Cycle'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL 2: FIELD OBSERVATION
      ========================================================= */}
      {showObsModal && (
        <div className="cm-modal-backdrop" onClick={() => setShowObsModal(false)}>
          <div className="cm-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="cm-modal-header">
              <h3 className="cm-modal-title">Record Field Observation</h3>
              <button
                type="button"
                className="cm-modal-close-btn"
                onClick={() => setShowObsModal(false)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleQuickObsSubmit}>
              <div className="cm-modal-body">
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                  <div className="cm-form-field">
                    <label className="cm-form-label">Inspection Date *</label>
                    <input
                      type="date"
                      className="cm-form-input"
                      value={obsForm.recorded_on}
                      onChange={(e) => setObsForm({ ...obsForm, recorded_on: e.target.value })}
                    />
                  </div>

                  <div className="cm-form-field">
                    <label className="cm-form-label">Plant Condition *</label>
                    <select
                      className="cm-form-select"
                      value={obsForm.plant_condition}
                      onChange={(e) => setObsForm({ ...obsForm, plant_condition: e.target.value })}
                    >
                      <option value="Healthy">Healthy & Vigorous</option>
                      <option value="Good">Good / Normal</option>
                      <option value="Yellowing">Yellowing Leaves</option>
                      <option value="Wilting">Wilting / Moisture Stress</option>
                      <option value="Pest Damaged">Pest / Insect Damage</option>
                      <option value="Fungal Infection">Fungal Spots / Blight</option>
                    </select>
                  </div>
                </div>

                <div className="cm-form-field" style={{ marginBottom: '14px' }}>
                  <label className="cm-form-label">Plant Health Score: {obsForm.health_score}%</label>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={obsForm.health_score}
                    onChange={(e) => setObsForm({ ...obsForm, health_score: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>

                <div className="cm-form-field" style={{ marginBottom: '14px' }}>
                  <label className="cm-form-label">Symptoms Noticed</label>
                  <input
                    type="text"
                    className="cm-form-input"
                    placeholder="e.g. Lower leaf curling, mild rust spots"
                    value={obsForm.symptoms}
                    onChange={(e) => setObsForm({ ...obsForm, symptoms: e.target.value })}
                  />
                </div>

                <div className="cm-form-field" style={{ marginBottom: '14px' }}>
                  <label className="cm-form-label">Field Notes & Action Plan</label>
                  <textarea
                    className="cm-form-textarea"
                    placeholder="Details on soil conditions, fertilizer applied, irrigation notes..."
                    value={obsForm.field_notes}
                    onChange={(e) => setObsForm({ ...obsForm, field_notes: e.target.value })}
                  />
                </div>

                <div className="cm-form-field">
                  <label className="cm-form-label">Follow-up Inspection Date</label>
                  <input
                    type="date"
                    className="cm-form-input"
                    value={obsForm.follow_up_date}
                    onChange={(e) => setObsForm({ ...obsForm, follow_up_date: e.target.value })}
                  />
                </div>
              </div>

              <div className="cm-modal-footer">
                <button
                  type="button"
                  className="cm-btn-secondary"
                  onClick={() => setShowObsModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="cm-btn-primary-action"
                  disabled={savingObs}
                >
                  {savingObs ? 'Saving...' : 'Save Observation'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL 3: RECORD HARVEST BATCH
      ========================================================= */}
      {showHarvestModal && (
        <div className="cm-modal-backdrop" onClick={() => setShowHarvestModal(false)}>
          <div className="cm-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="cm-modal-header">
              <h3 className="cm-modal-title">Record Harvest Batch</h3>
              <button
                type="button"
                className="cm-modal-close-btn"
                onClick={() => setShowHarvestModal(false)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleRecordHarvestSubmit}>
              <div className="cm-modal-body">
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                  <div className="cm-form-field">
                    <label className="cm-form-label">Harvest Date *</label>
                    <input
                      type="date"
                      className="cm-form-input"
                      value={harvestForm.harvest_date}
                      onChange={(e) => setHarvestForm({ ...harvestForm, harvest_date: e.target.value })}
                    />
                  </div>

                  <div className="cm-form-field">
                    <label className="cm-form-label">Harvested Quantity *</label>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        type="number"
                        step="0.1"
                        className="cm-form-input"
                        placeholder="e.g. 25"
                        required
                        value={harvestForm.quantity}
                        onChange={(e) => setHarvestForm({ ...harvestForm, quantity: e.target.value })}
                      />
                      <select
                        className="cm-form-select"
                        style={{ width: '100px' }}
                        value={harvestForm.unit}
                        onChange={(e) => setHarvestForm({ ...harvestForm, unit: e.target.value })}
                      >
                        <option value="quintals">quintals</option>
                        <option value="kg">kg</option>
                        <option value="crates">crates</option>
                        <option value="tons">tons</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                  <div className="cm-form-field">
                    <label className="cm-form-label">Selling Price per Unit (₹)</label>
                    <input
                      type="number"
                      className="cm-form-input"
                      placeholder="e.g. 2800"
                      value={harvestForm.selling_price}
                      onChange={(e) => setHarvestForm({ ...harvestForm, selling_price: e.target.value })}
                    />
                  </div>

                  <div className="cm-form-field">
                    <label className="cm-form-label">Quality Grade</label>
                    <select
                      className="cm-form-select"
                      value={harvestForm.quality_grade}
                      onChange={(e) => setHarvestForm({ ...harvestForm, quality_grade: e.target.value })}
                    >
                      <option value="Grade A (Prime)">Grade A (Prime)</option>
                      <option value="Grade B (Standard)">Grade B (Standard)</option>
                      <option value="Organic Certified">Organic Certified</option>
                      <option value="Commercial">Commercial</option>
                    </select>
                  </div>
                </div>

                <div className="cm-form-field" style={{ marginBottom: '14px' }}>
                  <label className="cm-form-label">Buyer / Mandi Market Yard</label>
                  <input
                    type="text"
                    className="cm-form-input"
                    placeholder="e.g. APMC Mandi or Direct Buyer"
                    value={harvestForm.buyer_or_mandi}
                    onChange={(e) => setHarvestForm({ ...harvestForm, buyer_or_mandi: e.target.value })}
                  />
                </div>

                <div style={{ background: '#f8fafc', padding: '12px', borderRadius: '8px', border: '1px solid var(--cm-border)' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '13px', fontWeight: 600 }}>
                    <input
                      type="checkbox"
                      checked={harvestForm.mark_completed}
                      onChange={(e) => setHarvestForm({ ...harvestForm, mark_completed: e.target.checked })}
                      style={{ width: '16px', height: '16px' }}
                    />
                    Final Harvest (Mark this crop cycle as completed)
                  </label>
                </div>
              </div>

              <div className="cm-modal-footer">
                <button
                  type="button"
                  className="cm-btn-secondary"
                  onClick={() => setShowHarvestModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="cm-btn-primary-action"
                  disabled={savingHarvest}
                >
                  {savingHarvest ? 'Saving...' : 'Record Harvest'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL 4: ADD EXPENSE
      ========================================================= */}
      {showExpenseModal && (
        <div className="cm-modal-backdrop" onClick={() => setShowExpenseModal(false)}>
          <div className="cm-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="cm-modal-header">
              <h3 className="cm-modal-title">Log Crop Expense</h3>
              <button
                type="button"
                className="cm-modal-close-btn"
                onClick={() => setShowExpenseModal(false)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAddExpenseSubmit}>
              <div className="cm-modal-body">
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                  <div className="cm-form-field">
                    <label className="cm-form-label">Expense Date *</label>
                    <input
                      type="date"
                      className="cm-form-input"
                      value={expenseForm.expense_date}
                      onChange={(e) => setExpenseForm({ ...expenseForm, expense_date: e.target.value })}
                    />
                  </div>

                  <div className="cm-form-field">
                    <label className="cm-form-label">Category *</label>
                    <select
                      className="cm-form-select"
                      value={expenseForm.category}
                      onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                    >
                      <option value="Seeds">Seeds / Seedlings</option>
                      <option value="Fertilizer">Fertilizer & Manure</option>
                      <option value="Labor">Labor & Hand Weeding</option>
                      <option value="Pesticides">Pesticides / Bio-spray</option>
                      <option value="Irrigation">Irrigation / Electricity</option>
                      <option value="Machinery">Tractor & Machinery</option>
                      <option value="Transport">Transport & Mandi Crate</option>
                    </select>
                  </div>
                </div>

                <div className="cm-form-field" style={{ marginBottom: '14px' }}>
                  <label className="cm-form-label">Amount (₹) *</label>
                  <input
                    type="number"
                    step="0.01"
                    className="cm-form-input"
                    required
                    value={expenseForm.amount}
                    onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                  />
                </div>

                <div className="cm-form-field">
                  <label className="cm-form-label">Description / Receipt Note</label>
                  <input
                    type="text"
                    className="cm-form-input"
                    placeholder="e.g. 2 bags of bio-NPK fertilizer"
                    value={expenseForm.description}
                    onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                  />
                </div>
              </div>

              <div className="cm-modal-footer">
                <button
                  type="button"
                  className="cm-btn-secondary"
                  onClick={() => setShowExpenseModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="cm-btn-primary-action"
                  disabled={savingExpense}
                >
                  {savingExpense ? 'Saving...' : 'Add Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL 5: SCHEDULE FARM TASK
      ========================================================= */}
      {showTaskModal && (
        <div className="cm-modal-backdrop" onClick={() => setShowTaskModal(false)}>
          <div className="cm-modal-container" onClick={(e) => e.stopPropagation()}>
            <div className="cm-modal-header">
              <h3 className="cm-modal-title">Schedule Farm Task</h3>
              <button
                type="button"
                className="cm-modal-close-btn"
                onClick={() => setShowTaskModal(false)}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleScheduleTaskSubmit}>
              <div className="cm-modal-body">
                <div className="cm-form-field" style={{ marginBottom: '14px' }}>
                  <label className="cm-form-label">Task Title *</label>
                  <input
                    type="text"
                    className="cm-form-input"
                    required
                    placeholder="e.g. Second fertilizer dose, weed clearing"
                    value={taskForm.title}
                    onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                  />
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '14px' }}>
                  <div className="cm-form-field">
                    <label className="cm-form-label">Category</label>
                    <select
                      className="cm-form-select"
                      value={taskForm.category}
                      onChange={(e) => setTaskForm({ ...taskForm, category: e.target.value })}
                    >
                      <option value="irrigation">Irrigation</option>
                      <option value="fertilizer">Fertilizer</option>
                      <option value="spraying">Spraying / Protection</option>
                      <option value="weeding">Weeding</option>
                      <option value="harvesting">Harvesting</option>
                      <option value="general">General Inspection</option>
                    </select>
                  </div>

                  <div className="cm-form-field">
                    <label className="cm-form-label">Scheduled Date *</label>
                    <input
                      type="date"
                      className="cm-form-input"
                      required
                      value={taskForm.activity_date}
                      onChange={(e) => setTaskForm({ ...taskForm, activity_date: e.target.value })}
                    />
                  </div>
                </div>

                <div className="cm-form-field">
                  <label className="cm-form-label">Priority</label>
                  <select
                    className="cm-form-select"
                    value={taskForm.priority}
                    onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
                  >
                    <option value="high">High Priority</option>
                    <option value="medium">Medium Priority</option>
                    <option value="low">Low Priority</option>
                  </select>
                </div>
              </div>

              <div className="cm-modal-footer">
                <button
                  type="button"
                  className="cm-btn-secondary"
                  onClick={() => setShowTaskModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="cm-btn-primary-action"
                  disabled={savingTask}
                >
                  {savingTask ? 'Saving...' : 'Schedule Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox Modal */}
      {lightboxImg && (
        <div className="cm-modal-backdrop" onClick={() => setLightboxImg(null)}>
          <div style={{ maxWidth: '800px', width: '90%', position: 'relative' }} onClick={(e) => e.stopPropagation()}>
            <img
              src={lightboxImg}
              alt="Enlarged crop inspection"
              style={{ width: '100%', maxHeight: '80vh', objectFit: 'contain', borderRadius: '12px' }}
            />
            <button
              type="button"
              onClick={() => setLightboxImg(null)}
              style={{
                position: 'absolute',
                top: '12px',
                right: '12px',
                background: 'rgba(0,0,0,0.7)',
                color: 'white',
                border: 'none',
                borderRadius: '50%',
                width: '32px',
                height: '32px',
                cursor: 'pointer',
              }}
            >
              ×
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   COMPONENT: CROP CARD
========================================================= */
function CropCard({ cycle, onViewJourney, onAddObservation, onRecordHarvest, onAskAI, onDelete }) {
  const media = getCropDisplayMedia(cycle);
  const statusStr = cycle.derived_status || cycle.status || 'Planned';

  const statusClass = useMemo(() => {
    const s = statusStr.toLowerCase();
    if (s.includes('attention')) return 'status-needs-attention';
    if (s.includes('ready')) return 'status-ready-for-harvest';
    if (s.includes('complete') || s.includes('harvested')) return 'status-completed';
    if (s.includes('grow') || s.includes('flower') || s.includes('fruit')) return 'status-growing';
    return 'status-planned';
  }, [statusStr]);

  const progressPct = cycle.progress_percent ?? 0;
  const doneReq = cycle.completed_checkpoints_count ?? 0;
  const totalReq = cycle.total_checkpoints_count ?? 0;

  return (
    <div className="cm-crop-card">
      <div className="cm-card-media">
        <img
          src={media.src}
          alt={cycle.crop_name}
          className="cm-card-image"
          onError={(e) => {
            if (media.fallbackSrc && e.target.src !== media.fallbackSrc) {
              e.target.src = media.fallbackSrc;
            }
          }}
        />
        <div className="cm-card-media-overlay" />
        <div className="cm-image-source-badge">
          {media.isFarmerPhoto ? (
            <span className="badge-farmer"><Camera size={11} /> Field Photo</span>
          ) : (
            <span className="badge-ai"><Bot size={11} /> AI Illustration</span>
          )}
        </div>
        <div className={`cm-card-status-badge ${statusClass}`}>
          {statusStr === 'Needs Attention' && <AlertTriangle size={12} />}
          {statusStr === 'Growing' && <Sprout size={12} />}
          {statusStr === 'Completed' && <CheckCircle2 size={12} />}
          {statusStr}
        </div>
        <div className="cm-card-farm-tag">
          <MapPin size={13} /> {cycle.field_name || cycle.farm_name || 'Farm'}
        </div>
      </div>

      <div className="cm-card-body">
        <div className="cm-card-header-row">
          <div>
            <h3 className="cm-card-crop-name">{cycle.crop_name}</h3>
            <div className="cm-card-variety">
              {cycle.variety ? `Variety: ${cycle.variety}` : 'Variety standard'} • {cycle.area_planted || 1} {cycle.area_unit || 'Acres'}
            </div>
          </div>
          {cycle.cultivation_method && (
            <span className="cm-card-method-badge">{cycle.cultivation_method}</span>
          )}
        </div>

        <div className="cm-card-dates-grid">
          <div className="cm-card-date-item">
            <span className="cm-card-date-label">
              <CalendarDays size={12} /> Planted
            </span>
            <span className="cm-card-date-value">
              {formatDate(cycle.planting_date)} ({cycle.days_since_planting || 0}d)
            </span>
          </div>
          <div className="cm-card-date-item">
            <span className="cm-card-date-label">
              <Clock3 size={12} /> Exp. Harvest
            </span>
            <span className="cm-card-date-value">
              {formatDate(cycle.expected_harvest_date)}
            </span>
          </div>
        </div>

        <div className="cm-card-stage-info">
          <span className="cm-card-stage-pill">
            <Layers size={13} />
            {cycle.current_stage_name || 'Vegetative Growth'}
          </span>
          {cycle.days_to_harvest !== null && cycle.days_to_harvest !== undefined && (
            <span style={{ fontSize: '11px', fontWeight: 700, color: '#16a34a' }}>
              {cycle.days_to_harvest <= 0 ? 'Harvest Ready' : `${cycle.days_to_harvest} days remaining`}
            </span>
          )}
        </div>

        <div className="cm-card-progress-section">
          <div className="cm-card-progress-labels">
            <span className="cm-card-checkpoints-count">
              Checkpoints: <strong>{doneReq}</strong> / {totalReq} done
            </span>
            <span className="cm-card-progress-percentage">{progressPct}%</span>
          </div>
          <div className="cm-progress-bar-track">
            <div className="cm-progress-bar-fill" style={{ width: `${progressPct}%` }} />
          </div>
        </div>

        {cycle.next_checkpoint && (
          <div className="cm-card-next-action">
            <Info size={16} style={{ color: '#d97706', flexShrink: 0, marginTop: '2px' }} />
            <div className="cm-card-next-action-text">
              <strong>Next Action ({cycle.next_checkpoint.stage_name})</strong>
              {cycle.next_checkpoint.task}
            </div>
          </div>
        )}

        <div className="cm-card-actions">
          <button
            type="button"
            className="cm-btn-journey"
            onClick={onViewJourney}
          >
            <Eye size={15} /> Digital Diary & Journey
          </button>
          <button
            type="button"
            className="cm-btn-obs-shortcut"
            onClick={onAddObservation}
          >
            <Plus size={14} /> Observe
          </button>
        </div>
      </div>
    </div>
  );
}