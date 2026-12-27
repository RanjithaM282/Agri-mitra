import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Sprout,
  Plus,
  Search,
  CalendarDays,
  ChevronRight,
  ChevronDown,
  CheckCircle2,
  Circle,
  Clock3,
  ClipboardCheck,
  Camera,
  Trash2,
  X,
  Leaf,
  AlertCircle,
  RefreshCw,
  Eye,
  History,
} from 'lucide-react';

import api from '../../services/api';
import Loading from '../../components/Loading';

const STAGES = [
  { name: 'Seeded', title: 'Land preparation & sowing', description: 'Record when the field is prepared and seeds are planted.', icon: '🌱' },
  { name: 'Germination', title: 'Germination & seedlings', description: 'Check whether seedlings have emerged and record their condition.', icon: '🌿' },
  { name: 'Vegetative', title: 'Vegetative growth', description: 'Record plant growth, leaf condition and field observations.', icon: '🍃' },
  { name: 'Flowering', title: 'Flowering', description: 'Record flowering progress and any observations.', icon: '🌼' },
  { name: 'Fruiting', title: 'Fruit, pod or grain development', description: 'Record crop development where this stage applies.', icon: '🌾' },
  { name: 'Maturity', title: 'Maturity & harvest preparation', description: 'Record signs of maturity and prepare for harvesting.', icon: '🌻' },
  { name: 'Harvested', title: 'Harvest', description: 'Record that harvest occurred and connect harvest details to the harvest workflow.', icon: '🧺' },
];

const EMPTY_CYCLE = {
  crop_name: '',
  variety: '',
  planting_date: '',
  expected_harvest_date: '',
  status: 'planned',
  notes: '',
};

const EMPTY_OBSERVATION = {
  recorded_on: new Date().toISOString().slice(0, 10),
  growth_stage: 'Germination',
  emergence: 'not_checked',
  condition: 'not_checked',
  soil_notes: '',
  notes: '',
};

function normaliseDate(value) {
  if (!value) return '';
  return String(value).slice(0, 10);
}

function formatDate(value) {
  const date = normaliseDate(value);
  if (!date) return 'Not recorded';

  const parsed = new Date(`${date}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;

  return parsed.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getStageIndex(stage) {
  const index = STAGES.findIndex(
    (item) => item.name.toLowerCase() === String(stage || '').toLowerCase()
  );
  return index < 0 ? 0 : index;
}

function getStatusLabel(status) {
  const labels = {
    planned: 'Planned',
    growing: 'Growing',
    completed: 'Completed',
    active: 'In progress',
    recorded: 'Observation recorded',
  };

  return labels[String(status || '').toLowerCase()] || status || 'Unknown';
}

function getObservationStage(record) {
  return record.growth_stage || record.stage || '';
}

function getRecordCycleId(record) {
  return String(record.crop_cycle_id ?? record.cycle_id ?? '');
}

function getRecordDate(record) {
  return record.recorded_on || record.observed_at || record.created_at || '';
}

function getErrorMessage(error, fallback) {
  return (
    error?.response?.data?.message ||
    error?.response?.data?.error ||
    error?.message ||
    fallback
  );
}

export default function CropProgress() {
  const [farms, setFarms] = useState([]);
  const [farmId, setFarmId] = useState('');
  const [cycles, setCycles] = useState([]);
  const [records, setRecords] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [savingCycle, setSavingCycle] = useState(false);
  const [savingObservation, setSavingObservation] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  const [cycleForm, setCycleForm] = useState(EMPTY_CYCLE);
  const [observationForm, setObservationForm] = useState(EMPTY_OBSERVATION);

  const [showCycleForm, setShowCycleForm] = useState(false);
  const [selectedCycleId, setSelectedCycleId] = useState('');
  const [selectedStage, setSelectedStage] = useState('Seeded');
  const [showObservationForm, setShowObservationForm] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [stageFilter, setStageFilter] = useState('all');

  const [pageError, setPageError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [observationError, setObservationError] = useState('');
  const [cycleError, setCycleError] = useState('');

  const refreshAll = useCallback(async (selectedFarmId = farmId) => {
    if (!selectedFarmId) {
      setCycles([]);
      setRecords([]);
      return;
    }

    const [cycleResponse, progressResponse] = await Promise.all([
      api.get('/crops/cycles', {
        params: { farm_id: selectedFarmId },
      }),
      api.get('/progress', {
        params: { farm_id: selectedFarmId },
      }),
    ]);

    setCycles(Array.isArray(cycleResponse.data) ? cycleResponse.data : []);
    setRecords(Array.isArray(progressResponse.data) ? progressResponse.data : []);
  }, [farmId]);

  const loadFarms = useCallback(async () => {
    try {
      setLoading(true);
      setPageError('');

      const response = await api.get('/farms');
      const list = Array.isArray(response.data) ? response.data : [];

      setFarms(list);

      if (list.length > 0) {
        setFarmId((current) => {
          const stillExists = list.some(
            (farm) => String(farm.id) === String(current)
          );
          return stillExists ? current : String(list[0].id);
        });
      } else {
        setFarmId('');
        setCycles([]);
        setRecords([]);
      }
    } catch (error) {
      setPageError(getErrorMessage(error, 'Could not load your farms.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFarms();
  }, [loadFarms]);

  useEffect(() => {
    if (!farmId) return undefined;

    let ignore = false;

    async function loadFarmData() {
      try {
        setRefreshing(true);
        setPageError('');

        const [cycleResponse, progressResponse] = await Promise.all([
          api.get('/crops/cycles', {
            params: { farm_id: farmId },
          }),
          api.get('/progress', {
            params: { farm_id: farmId },
          }),
        ]);

        if (ignore) return;

        setCycles(Array.isArray(cycleResponse.data) ? cycleResponse.data : []);
        setRecords(Array.isArray(progressResponse.data) ? progressResponse.data : []);
      } catch (error) {
        if (!ignore) {
          setPageError(
            getErrorMessage(error, 'Could not load crop-monitoring records.')
          );
        }
      } finally {
        if (!ignore) setRefreshing(false);
      }
    }

    loadFarmData();

    return () => {
      ignore = true;
    };
  }, [farmId]);

  const selectedFarm = useMemo(
    () => farms.find((farm) => String(farm.id) === String(farmId)),
    [farms, farmId]
  );

  const recordsByCycle = useMemo(() => {
    const grouped = {};

    records.forEach((record) => {
      const id = getRecordCycleId(record);
      if (!id) return;

      if (!grouped[id]) grouped[id] = [];
      grouped[id].push(record);
    });

    Object.values(grouped).forEach((items) => {
      items.sort((a, b) => {
        return new Date(getRecordDate(b) || 0) - new Date(getRecordDate(a) || 0);
      });
    });

    return grouped;
  }, [records]);

  const filteredCycles = useMemo(() => {
    const query = search.trim().toLowerCase();

    return cycles.filter((cycle) => {
      const matchesSearch =
        !query ||
        String(cycle.crop_name || '').toLowerCase().includes(query) ||
        String(cycle.variety || '').toLowerCase().includes(query);

      const matchesStatus =
        statusFilter === 'all' ||
        String(cycle.status || '').toLowerCase() === statusFilter;

      const cycleRecords = recordsByCycle[String(cycle.id)] || [];
      const latestStage = cycleRecords[0]
        ? getObservationStage(cycleRecords[0])
        : '';

      const matchesStage =
        stageFilter === 'all' ||
        String(latestStage).toLowerCase() === stageFilter.toLowerCase();

      return matchesSearch && matchesStatus && matchesStage;
    });
  }, [cycles, recordsByCycle, search, statusFilter, stageFilter]);

  const summary = useMemo(() => {
    const growing = cycles.filter(
      (cycle) => String(cycle.status).toLowerCase() === 'growing'
    ).length;

    const planned = cycles.filter(
      (cycle) => String(cycle.status).toLowerCase() === 'planned'
    ).length;

    const completed = cycles.filter(
      (cycle) => String(cycle.status).toLowerCase() === 'completed'
    ).length;

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const upcomingHarvest = cycles.filter((cycle) => {
      if (!cycle.expected_harvest_date) return false;
      if (String(cycle.status).toLowerCase() === 'completed') return false;

      const harvestDate = new Date(`${normaliseDate(cycle.expected_harvest_date)}T00:00:00`);
      if (Number.isNaN(harvestDate.getTime())) return false;

      const days = Math.ceil((harvestDate - today) / 86400000);
      return days >= 0 && days <= 14;
    }).length;

    const observedCycles = new Set(records.map(getRecordCycleId));

    return {
      total: cycles.length,
      growing,
      planned,
      completed,
      upcomingHarvest,
      needsObservation: cycles.filter(
        (cycle) => !observedCycles.has(String(cycle.id)) &&
          String(cycle.status).toLowerCase() !== 'completed'
      ).length,
    };
  }, [cycles, records]);

  const selectedCycle = useMemo(
    () => cycles.find((cycle) => String(cycle.id) === String(selectedCycleId)),
    [cycles, selectedCycleId]
  );

  const selectedRecords = useMemo(
    () => recordsByCycle[String(selectedCycleId)] || [],
    [recordsByCycle, selectedCycleId]
  );

  const recordedStages = useMemo(() => {
    const result = new Set();

    selectedRecords.forEach((record) => {
      const stage = getObservationStage(record);
      if (stage) result.add(stage.toLowerCase());
    });

    return result;
  }, [selectedRecords]);

  const latestStage = selectedRecords[0]
    ? getObservationStage(selectedRecords[0])
    : 'Seeded';

  const latestStageIndex = getStageIndex(latestStage);

  const selectedStageRecords = selectedRecords.filter(
    (record) =>
      String(getObservationStage(record)).toLowerCase() ===
      selectedStage.toLowerCase()
  );

  const recordedStageCount = STAGES.filter((stage) =>
    recordedStages.has(stage.name.toLowerCase())
  ).length;

  const journeyProgress = Math.round(
    (recordedStageCount / STAGES.length) * 100
  );

  async function handleRefresh() {
    try {
      setRefreshing(true);
      setPageError('');
      await refreshAll();
    } catch (error) {
      setPageError(getErrorMessage(error, 'Could not refresh crop records.'));
    } finally {
      setRefreshing(false);
    }
  }

  async function addCycle(event) {
    event.preventDefault();
    setCycleError('');
    setSuccessMessage('');

    if (!farmId) {
      setCycleError('Please select a farm first.');
      return;
    }

    if (!cycleForm.crop_name.trim()) {
      setCycleError('Enter the crop name.');
      return;
    }

    if (
      cycleForm.planting_date &&
      cycleForm.expected_harvest_date &&
      cycleForm.expected_harvest_date < cycleForm.planting_date
    ) {
      setCycleError('Expected harvest date cannot be before the planting date.');
      return;
    }

    try {
      setSavingCycle(true);

      const response = await api.post('/crops/cycles', {
        farm_id: Number(farmId),
        ...cycleForm,
        crop_name: cycleForm.crop_name.trim(),
        variety: cycleForm.variety.trim(),
        notes: cycleForm.notes.trim(),
      });

      await refreshAll(farmId);

      const createdId = response?.data?.id;

      setCycleForm(EMPTY_CYCLE);
      setShowCycleForm(false);
      setSuccessMessage('Crop cycle saved successfully.');

      if (createdId) setSelectedCycleId(String(createdId));
    } catch (error) {
      setCycleError(
        getErrorMessage(error, 'Could not save the crop cycle. Please try again.')
      );
    } finally {
      setSavingCycle(false);
    }
  }

  function openJourney(cycle) {
    setSelectedCycleId(String(cycle.id));

    const cycleRecords = recordsByCycle[String(cycle.id)] || [];
    const mostRecentStage = cycleRecords[0]
      ? getObservationStage(cycleRecords[0])
      : 'Seeded';

    setSelectedStage(mostRecentStage || 'Seeded');
    setObservationForm({
      ...EMPTY_OBSERVATION,
      growth_stage: mostRecentStage || 'Seeded',
    });

    setShowObservationForm(false);
    setObservationError('');
  }

  function openObservation(stageName) {
    setSelectedStage(stageName);
    setObservationForm({
      ...EMPTY_OBSERVATION,
      recorded_on: new Date().toISOString().slice(0, 10),
      growth_stage: stageName,
    });
    setObservationError('');
    setShowObservationForm(true);
  }

  async function saveObservation(event) {
    event.preventDefault();
    setObservationError('');
    setSuccessMessage('');

    if (!selectedCycle || !farmId) {
      setObservationError('Select a crop cycle first.');
      return;
    }

    if (!observationForm.recorded_on) {
      setObservationError('Select the observation date.');
      return;
    }

    if (observationForm.recorded_on < normaliseDate(selectedCycle.planting_date)) {
      setObservationError('Observation date cannot be before the planting date.');
      return;
    }

    const observationNotes = [
      observationForm.emergence !== 'not_checked'
        ? `Seedling emergence: ${observationForm.emergence}.`
        : '',
      observationForm.condition !== 'not_checked'
        ? `Observed plant condition: ${observationForm.condition}.`
        : '',
      observationForm.soil_notes.trim()
        ? `Soil notes: ${observationForm.soil_notes.trim()}`
        : '',
      observationForm.notes.trim(),
    ].filter(Boolean).join('\n');

    if (!observationNotes.trim()) {
      setObservationError('Record at least one observation before saving.');
      return;
    }

    try {
      setSavingObservation(true);

      // The existing /progress endpoint is used here.
      // The observation fields are combined into notes so they remain
      // compatible with the API shape shown in the original component.
      await api.post('/progress', {
        farm_id: Number(farmId),
        crop_cycle_id: Number(selectedCycle.id),
        recorded_on: observationForm.recorded_on,
        growth_stage: observationForm.growth_stage,
        health_score: null,
        notes: observationNotes,
      });

      await refreshAll(farmId);

      setSuccessMessage('Field observation saved successfully.');
      setShowObservationForm(false);
      setObservationForm({
        ...EMPTY_OBSERVATION,
        growth_stage: selectedStage,
      });
    } catch (error) {
      setObservationError(
        getErrorMessage(error, 'Could not save the observation. Please try again.')
      );
    } finally {
      setSavingObservation(false);
    }
  }

  async function removeCycle(cycle) {
    const confirmed = window.confirm(
      `Delete the crop cycle "${cycle.crop_name}"? This may also affect its related records.`
    );

    if (!confirmed) return;

    try {
      setDeletingId(String(cycle.id));
      setPageError('');
      setSuccessMessage('');

      await api.delete(`/crops/cycles/${cycle.id}`);

      if (String(selectedCycleId) === String(cycle.id)) {
        setSelectedCycleId('');
        setShowObservationForm(false);
      }

      await refreshAll(farmId);
      setSuccessMessage('Crop cycle deleted.');
    } catch (error) {
      setPageError(
        getErrorMessage(error, 'Could not delete this crop cycle.')
      );
    } finally {
      setDeletingId('');
    }
  }

  async function removeObservation(record) {
    const confirmed = window.confirm(
      'Delete this observation? This action cannot be undone.'
    );

    if (!confirmed) return;

    try {
      setPageError('');
      await api.delete(`/progress/${record.id}`);
      await refreshAll(farmId);
      setSuccessMessage('Observation deleted.');
    } catch (error) {
      setPageError(
        getErrorMessage(error, 'Could not delete this observation.')
      );
    }
  }

  if (loading) {
    return <Loading label="Loading crop monitor" />;
  }

  return (
    <div className="rec-page theme-crop-monitor crop-monitor-page">
      <section className="crop-monitor-hero">
        <div className="crop-monitor-hero-content">
          <span className="section-kicker">AGRI MITRA · CROP JOURNEY</span>
          <h1>Every stage of growth, in one place.</h1>
          <p>
            Follow your crops from sowing to harvest, record field observations,
            and see what has been recorded along the way.
          </p>

          <div className="crop-monitor-hero-actions">
            <button
              type="button"
              className="button button-primary"
              onClick={() => {
                setCycleError('');
                setShowCycleForm(true);
              }}
            >
              <Plus size={17} /> Add crop cycle
            </button>

            <button
              type="button"
              className="crop-monitor-refresh"
              onClick={handleRefresh}
              disabled={refreshing}
            >
              <RefreshCw size={16} className={refreshing ? 'crop-spin' : ''} />
              {refreshing ? 'Refreshing…' : 'Refresh data'}
            </button>
          </div>
        </div>

        <div className="crop-monitor-hero-art" aria-hidden="true">
          <Sprout size={100} strokeWidth={1.15} />
          <span className="crop-hero-orbit crop-hero-orbit-one" />
          <span className="crop-hero-orbit crop-hero-orbit-two" />
        </div>
      </section>

      {pageError && (
        <div className="crop-alert crop-alert-error" role="alert">
          <AlertCircle size={18} />
          <span>{pageError}</span>
          <button type="button" onClick={() => setPageError('')} aria-label="Dismiss error">
            <X size={16} />
          </button>
        </div>
      )}

      {successMessage && (
        <div className="crop-alert crop-alert-success" role="status">
          <CheckCircle2 size={18} />
          <span>{successMessage}</span>
          <button type="button" onClick={() => setSuccessMessage('')} aria-label="Dismiss message">
            <X size={16} />
          </button>
        </div>
      )}

      {farms.length === 0 ? (
        <section className="surface-card crop-empty-farms">
          <div className="crop-empty-icon"><Sprout size={32} /></div>
          <h2>No farm added yet</h2>
          <p>Add a farm in My Farms before starting a crop journey.</p>
        </section>
      ) : (
        <>
          <section className="crop-monitor-toolbar">
            <div className="crop-farm-picker">
              <span className="crop-toolbar-label">Monitoring farm</span>
              <label className="crop-select-wrap">
                <Leaf size={17} />
                <select
                  value={farmId}
                  onChange={(event) => {
                    setFarmId(event.target.value);
                    setSelectedCycleId('');
                    setShowObservationForm(false);
                  }}
                  aria-label="Select farm"
                >
                  {farms.map((farm) => (
                    <option key={farm.id} value={String(farm.id)}>
                      {farm.name || farm.farm_name || `Farm ${farm.id}`}
                    </option>
                  ))}
                </select>
                <ChevronDown size={16} />
              </label>
            </div>

            <div className="crop-selected-farm-info">
              <Sprout size={17} />
              <span>
                {selectedFarm?.location ||
                  selectedFarm?.district ||
                  'Your selected farm'}
              </span>
            </div>
          </section>

          <section className="crop-summary-grid">
            <SummaryCard
              icon={<Sprout size={20} />}
              label="Total crop cycles"
              value={summary.total}
              detail="All cycles for this farm"
              tone="green"
            />
            <SummaryCard
              icon={<Leaf size={20} />}
              label="Currently growing"
              value={summary.growing}
              detail="Marked as growing"
              tone="lime"
            />
            <SummaryCard
              icon={<ClipboardCheck size={20} />}
              label="Need observations"
              value={summary.needsObservation}
              detail="No progress record yet"
              tone="amber"
            />
            <SummaryCard
              icon={<CalendarDays size={20} />}
              label="Harvest approaching"
              value={summary.upcomingHarvest}
              detail="Expected within 14 days"
              tone="blue"
            />
          </section>

          {showCycleForm && (
            <section className="surface-card crop-cycle-form-card" id="add-crop-cycle">
              <div className="crop-section-heading">
                <div>
                  <span className="section-kicker">START A JOURNEY</span>
                  <h2>Add a crop cycle</h2>
                  <p>Enter the details of a crop planted on this farm.</p>
                </div>
                <button
                  type="button"
                  className="crop-icon-button"
                  onClick={() => setShowCycleForm(false)}
                  aria-label="Close crop form"
                >
                  <X size={18} />
                </button>
              </div>

              {cycleError && (
                <div className="crop-inline-error" role="alert">{cycleError}</div>
              )}

              <form onSubmit={addCycle}>
                <div className="crop-form-grid">
                  <label className="crop-form-field">
                    <span>Crop name *</span>
                    <input
                      value={cycleForm.crop_name}
                      onChange={(e) => setCycleForm({ ...cycleForm, crop_name: e.target.value })}
                      placeholder="e.g. Ragi"
                      required
                    />
                  </label>

                  <label className="crop-form-field">
                    <span>Variety</span>
                    <input
                      value={cycleForm.variety}
                      onChange={(e) => setCycleForm({ ...cycleForm, variety: e.target.value })}
                      placeholder="e.g. Local variety"
                    />
                  </label>

                  <label className="crop-form-field">
                    <span>Planting date</span>
                    <input
                      type="date"
                      value={cycleForm.planting_date}
                      onChange={(e) => setCycleForm({ ...cycleForm, planting_date: e.target.value })}
                    />
                  </label>

                  <label className="crop-form-field">
                    <span>Expected harvest date</span>
                    <input
                      type="date"
                      min={cycleForm.planting_date || undefined}
                      value={cycleForm.expected_harvest_date}
                      onChange={(e) => setCycleForm({ ...cycleForm, expected_harvest_date: e.target.value })}
                    />
                  </label>

                  <label className="crop-form-field">
                    <span>Cycle status</span>
                    <select
                      value={cycleForm.status}
                      onChange={(e) => setCycleForm({ ...cycleForm, status: e.target.value })}
                    >
                      <option value="planned">Planned</option>
                      <option value="growing">Growing</option>
                      <option value="completed">Completed</option>
                    </select>
                  </label>

                  <label className="crop-form-field crop-form-field-wide">
                    <span>Notes (optional)</span>
                    <textarea
                      rows={3}
                      value={cycleForm.notes}
                      onChange={(e) => setCycleForm({ ...cycleForm, notes: e.target.value })}
                      placeholder="Field preparation details or other notes"
                    />
                  </label>
                </div>

                <div className="crop-form-actions">
                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => setShowCycleForm(false)}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="button button-primary"
                    disabled={savingCycle}
                  >
                    <Plus size={16} />
                    {savingCycle ? 'Saving…' : 'Create crop cycle'}
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="crop-cycles-section">
            <div className="crop-section-heading crop-list-heading">
              <div>
                <span className="section-kicker">YOUR FIELD</span>
                <h2>My crops</h2>
                <p>Select a crop to view its journey and observations.</p>
              </div>

              <div className="crop-filters">
                <label className="crop-search">
                  <Search size={17} />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search crops"
                    aria-label="Search crops"
                  />
                </label>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filter by crop status"
                >
                  <option value="all">All statuses</option>
                  <option value="planned">Planned</option>
                  <option value="growing">Growing</option>
                  <option value="completed">Completed</option>
                </select>

                <select
                  value={stageFilter}
                  onChange={(e) => setStageFilter(e.target.value)}
                  aria-label="Filter by observed growth stage"
                >
                  <option value="all">All observed stages</option>
                  {STAGES.map((stage) => (
                    <option key={stage.name} value={stage.name}>{stage.title}</option>
                  ))}
                </select>
              </div>
            </div>

            {refreshing && (
              <div className="crop-loading-inline">
                <RefreshCw size={15} className="crop-spin" />
                Updating farm records…
              </div>
            )}

            {cycles.length === 0 ? (
              <div className="surface-card crop-empty-state">
                <div className="crop-empty-icon"><Sprout size={34} /></div>
                <h3>Your crop journey starts here</h3>
                <p>Add your first crop cycle to track its growth, observations and milestones.</p>
                <button
                  type="button"
                  className="button button-primary"
                  onClick={() => setShowCycleForm(true)}
                >
                  <Plus size={16} /> Add your first crop
                </button>
              </div>
            ) : filteredCycles.length === 0 ? (
              <div className="surface-card crop-empty-state">
                <Search size={30} />
                <h3>No matching crops</h3>
                <p>Try changing the search term or filters.</p>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('all');
                    setStageFilter('all');
                  }}
                >
                  Clear filters
                </button>
              </div>
            ) : (
              <div className="crop-cards-grid">
                {filteredCycles.map((cycle) => (
                  <CropCard
                    key={cycle.id}
                    cycle={cycle}
                    records={recordsByCycle[String(cycle.id)] || []}
                    isSelected={String(selectedCycleId) === String(cycle.id)}
                    onOpen={() => openJourney(cycle)}
                    onDelete={() => removeCycle(cycle)}
                    deleting={deletingId === String(cycle.id)}
                  />
                ))}
              </div>
            )}
          </section>

          {selectedCycle && (
            <section className="crop-journey-section" id="crop-journey">
              <div className="crop-journey-header">
                <div>
                  <span className="section-kicker">CROP JOURNEY</span>
                  <h2>{selectedCycle.crop_name}</h2>
                  <p>
                    {selectedCycle.variety ? `${selectedCycle.variety} · ` : ''}
                    {selectedFarm?.name || selectedFarm?.farm_name || 'Selected farm'}
                  </p>
                </div>

                <button
                  type="button"
                  className="crop-icon-button"
                  onClick={() => {
                    setSelectedCycleId('');
                    setShowObservationForm(false);
                  }}
                  aria-label="Close crop journey"
                >
                  <X size={19} />
                </button>
              </div>

              <div className="crop-journey-meta">
                <MetaItem icon={<CalendarDays size={17} />} label="Planted" value={formatDate(selectedCycle.planting_date)} />
                <MetaItem icon={<Clock3 size={17} />} label="Expected harvest" value={formatDate(selectedCycle.expected_harvest_date)} />
                <MetaItem icon={<Sprout size={17} />} label="Cycle status" value={getStatusLabel(selectedCycle.status)} />
              </div>

              <div className="crop-journey-progress">
                <div className="crop-journey-progress-heading">
                  <div>
                    <strong>Growth-stage observations</strong>
                    <p>Stages with at least one saved observation.</p>
                  </div>
                  <strong>{recordedStageCount} / {STAGES.length}</strong>
                </div>
                <div className="crop-progress-track">
                  <div style={{ width: `${journeyProgress}%` }} />
                </div>
                <span className="crop-progress-footnote">
                  {journeyProgress}% of stages have observations recorded. This is not a crop-health score or proof that the stages are biologically complete.
                </span>
              </div>

              <div className="crop-journey-columns">
                <div className="surface-card crop-timeline-card">
                  <div className="crop-subsection-heading">
                    <div>
                      <h3>Growth timeline</h3>
                      <p>Open a stage to record what you observe.</p>
                    </div>
                  </div>

                  <div className="crop-timeline">
                    {STAGES.map((stage, index) => {
                      const hasRecord = recordedStages.has(stage.name.toLowerCase());
                      const isActive = selectedStage === stage.name;
                      const isPast = index < latestStageIndex;

                      return (
                        <div
                          key={stage.name}
                          className={[
                            'crop-timeline-item',
                            hasRecord ? 'is-recorded' : '',
                            isActive ? 'is-active' : '',
                            isPast && !hasRecord ? 'is-earlier' : '',
                          ].filter(Boolean).join(' ')}
                        >
                          <div className="crop-timeline-marker">
                            {hasRecord ? (
                              <CheckCircle2 size={21} />
                            ) : (
                              <Circle size={21} />
                            )}
                          </div>

                          <button
                            type="button"
                            className="crop-timeline-stage"
                            onClick={() => {
                              setSelectedStage(stage.name);
                              setObservationForm({
                                ...EMPTY_OBSERVATION,
                                growth_stage: stage.name,
                              });
                              setShowObservationForm(false);
                              setObservationError('');
                            }}
                          >
                            <div className="crop-timeline-stage-top">
                              <span className="crop-stage-emoji" aria-hidden="true">{stage.icon}</span>
                              <span className="crop-stage-title">{stage.title}</span>
                              <ChevronRight size={16} />
                            </div>
                            <p>{stage.description}</p>
                            <span className={`crop-stage-status ${hasRecord ? 'recorded' : 'upcoming'}`}>
                              {hasRecord ? 'Observation recorded' : 'Awaiting observation'}
                            </span>
                          </button>

                          <button
                            type="button"
                            className="crop-timeline-add"
                            onClick={() => openObservation(stage.name)}
                          >
                            {hasRecord ? 'Add update' : 'Record'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="crop-journey-side">
                  {showObservationForm ? (
                    <div className="surface-card crop-observation-form-card">
                      <div className="crop-subsection-heading">
                        <div>
                          <span className="section-kicker">FIELD DIARY</span>
                          <h3>Record observation</h3>
                          <p>{STAGES.find((stage) => stage.name === selectedStage)?.title}</p>
                        </div>
                        <button
                          type="button"
                          className="crop-icon-button"
                          onClick={() => setShowObservationForm(false)}
                          aria-label="Close observation form"
                        >
                          <X size={17} />
                        </button>
                      </div>

                      {observationError && (
                        <div className="crop-inline-error" role="alert">{observationError}</div>
                      )}

                      <form onSubmit={saveObservation}>
                        <label className="crop-form-field">
                          <span>Observation date *</span>
                          <input
                            type="date"
                            value={observationForm.recorded_on}
                            min={normaliseDate(selectedCycle.planting_date) || undefined}
                            onChange={(e) => setObservationForm({
                              ...observationForm,
                              recorded_on: e.target.value,
                            })}
                            required
                          />
                        </label>

                        <label className="crop-form-field">
                          <span>Growth stage *</span>
                          <select
                            value={observationForm.growth_stage}
                            onChange={(e) => {
                              setSelectedStage(e.target.value);
                              setObservationForm({
                                ...observationForm,
                                growth_stage: e.target.value,
                              });
                            }}
                          >
                            {STAGES.map((stage) => (
                              <option key={stage.name} value={stage.name}>
                                {stage.title}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="crop-form-field">
                          <span>Seedling emergence</span>
                          <select
                            value={observationForm.emergence}
                            onChange={(e) => setObservationForm({
                              ...observationForm,
                              emergence: e.target.value,
                            })}
                          >
                            <option value="not_checked">Not checked</option>
                            <option value="yes">Most seedlings have emerged</option>
                            <option value="partial">Some seedlings have emerged</option>
                            <option value="no">No seedlings observed yet</option>
                          </select>
                        </label>

                        <label className="crop-form-field">
                          <span>Observed plant condition</span>
                          <select
                            value={observationForm.condition}
                            onChange={(e) => setObservationForm({
                              ...observationForm,
                              condition: e.target.value,
                            })}
                          >
                            <option value="not_checked">Not checked</option>
                            <option value="healthy">Looks healthy</option>
                            <option value="yellowing">Yellowing observed</option>
                            <option value="wilting">Wilting or drying observed</option>
                            <option value="pest_damage">Possible pest damage</option>
                            <option value="other">Other / unsure</option>
                          </select>
                        </label>

                        <label className="crop-form-field">
                          <span>Soil or moisture notes</span>
                          <textarea
                            rows={2}
                            value={observationForm.soil_notes}
                            onChange={(e) => setObservationForm({
                              ...observationForm,
                              soil_notes: e.target.value,
                            })}
                            placeholder="Describe the observed soil condition"
                          />
                        </label>

                        <label className="crop-form-field">
                          <span>Field notes *</span>
                          <textarea
                            rows={4}
                            value={observationForm.notes}
                            onChange={(e) => setObservationForm({
                              ...observationForm,
                              notes: e.target.value,
                            })}
                            placeholder="What did you observe in the field?"
                          />
                        </label>

                        <div className="crop-photo-notice">
                          <Camera size={18} />
                          <span>
                            Photo upload requires a backend upload endpoint. This form does not claim to save a photo.
                          </span>
                        </div>

                        <button
                          type="submit"
                          className="button button-primary crop-full-button"
                          disabled={savingObservation}
                        >
                          <ClipboardCheck size={17} />
                          {savingObservation ? 'Saving observation…' : 'Save observation'}
                        </button>
                      </form>
                    </div>
                  ) : (
                    <div className="surface-card crop-history-card">
                      <div className="crop-subsection-heading">
                        <div>
                          <span className="section-kicker">FIELD DIARY</span>
                          <h3>Observation history</h3>
                          <p>Saved notes for this crop cycle.</p>
                        </div>
                        <History size={20} />
                      </div>

                      {selectedRecords.length === 0 ? (
                        <div className="crop-history-empty">
                          <ClipboardCheck size={27} />
                          <strong>No observations yet</strong>
                          <p>Choose a growth stage and record the first field observation.</p>
                          <button
                            type="button"
                            className="button button-primary"
                            onClick={() => openObservation(selectedStage)}
                          >
                            <Plus size={15} /> Record first observation
                          </button>
                        </div>
                      ) : (
                        <div className="crop-history-list">
                          {selectedRecords.map((record) => (
                            <article className="crop-history-entry" key={record.id}>
                              <div className="crop-history-entry-icon">
                                <ClipboardCheck size={17} />
                              </div>
                              <div className="crop-history-entry-content">
                                <div className="crop-history-entry-top">
                                  <strong>
                                    {STAGES.find((stage) =>
                                      stage.name.toLowerCase() ===
                                      String(getObservationStage(record)).toLowerCase()
                                    )?.title || getObservationStage(record) || 'Field observation'}
                                  </strong>
                                  <time>{formatDate(getRecordDate(record))}</time>
                                </div>
                                <p>{record.notes || 'No notes supplied.'}</p>
                                {record.health_score != null && (
                                  <span className="crop-history-meta">
                                    Previously saved score: {record.health_score}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  className="crop-history-delete"
                                  onClick={() => removeObservation(record)}
                                >
                                  <Trash2 size={13} /> Delete observation
                                </button>
                              </div>
                            </article>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  <div className="crop-info-note">
                    <AlertCircle size={17} />
                    <p>
                      <strong>Remember:</strong> an observation means the farmer recorded information about a stage. It does not automatically prove that the stage is complete. Formal checkpoint completion, checklist persistence, photos and task integration require backend support.
                    </p>
                  </div>
                </div>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

function SummaryCard({ icon, label, value, detail, tone }) {
  return (
    <article className={`crop-summary-card tone-${tone}`}>
      <div className="crop-summary-top">
        <span className="crop-summary-icon">{icon}</span>
        <span className="crop-summary-detail">{detail}</span>
      </div>
      <strong className="crop-summary-value">{value}</strong>
      <span className="crop-summary-label">{label}</span>
    </article>
  );
}

function MetaItem({ icon, label, value }) {
  return (
    <div className="crop-meta-item">
      <span className="crop-meta-icon">{icon}</span>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
    </div>
  );
}

function CropCard({ cycle, records, isSelected, onOpen, onDelete, deleting }) {
  const stageRecords = new Set(
    records.map((record) => String(getObservationStage(record)).toLowerCase())
  );

  const progress = Math.round((stageRecords.size / STAGES.length) * 100);
  const mostRecent = records[0];
  const latestStage = mostRecent ? getObservationStage(mostRecent) : '';

  const status = String(cycle.status || 'planned').toLowerCase();
  const statusClass = ['planned', 'growing', 'completed'].includes(status)
    ? status
    : 'planned';

  return (
    <article className={`crop-cycle-card ${isSelected ? 'is-selected' : ''}`}>
      <div className="crop-cycle-card-top">
        <div className="crop-cycle-symbol">
          <Sprout size={25} />
        </div>
        <span className={`crop-status-pill ${statusClass}`}>
          {getStatusLabel(cycle.status)}
        </span>
      </div>

      <div className="crop-cycle-title-area">
        <h3>{cycle.crop_name}</h3>
        <p>{cycle.variety || 'Variety not specified'}</p>
      </div>

      <div className="crop-cycle-dates">
        <div>
          <span>Planted</span>
          <strong>{formatDate(cycle.planting_date)}</strong>
        </div>
        <div>
          <span>Expected harvest</span>
          <strong>{formatDate(cycle.expected_harvest_date)}</strong>
        </div>
      </div>

      <div className="crop-card-progress">
        <div className="crop-card-progress-top">
          <span>Stages with observations</span>
          <strong>{stageRecords.size}/{STAGES.length}</strong>
        </div>
        <div className="crop-progress-track">
          <div style={{ width: `${progress}%` }} />
        </div>
      </div>

      <div className="crop-card-latest">
        <span className="crop-card-latest-icon">
          {mostRecent ? <CheckCircle2 size={16} /> : <Clock3 size={16} />}
        </span>
        <div>
          <span>{mostRecent ? 'Latest recorded stage' : 'Journey not started'}</span>
          <strong>
            {latestStage
              ? STAGES.find((stage) => stage.name.toLowerCase() === latestStage.toLowerCase())?.title || latestStage
              : 'No observation recorded'}
          </strong>
          {mostRecent && (
            <small>{formatDate(getRecordDate(mostRecent))}</small>
          )}
        </div>
      </div>

      <div className="crop-cycle-card-actions">
        <button type="button" className="button button-primary" onClick={onOpen}>
          <Eye size={16} /> View crop journey <ChevronRight size={15} />
        </button>
        <button
          type="button"
          className="crop-icon-button crop-delete-button"
          onClick={onDelete}
          disabled={deleting}
          aria-label={`Delete ${cycle.crop_name} crop cycle`}
          title="Delete crop cycle"
        >
          {deleting ? <RefreshCw size={16} className="crop-spin" /> : <Trash2 size={16} />}
        </button>
      </div>
    </article>
  );
}