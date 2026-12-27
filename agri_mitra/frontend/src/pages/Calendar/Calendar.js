import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Bug,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Droplets,
  Edit3,
  Filter,
  FlaskConical,
  MoreVertical,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Sprout,
  Trash2,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import api from '../../services/api';
import { useFarm } from '../../context/FarmContext';
import { notificationSound } from '../../utils/notificationAudio';
import {
  formatDueTime,
  getLocalDateString,
  parseDueHourMinute,
  to24HourTime,
} from '../../utils/timeUtils';
import PageHero from '../../components/PageHero';
import farmerMascot from '../../assets/farmer_mascot.jpg';
import './Calendar.css';

// Predefined categories matching agricultural tasks
const CATEGORIES = [
  { id: 'irrigation', label: 'Drip & Irrigation', icon: Droplets, colorClass: 'cat-irrigation' },
  { id: 'fertilizer', label: 'NPK & Fertilization', icon: FlaskConical, colorClass: 'cat-fertilizer' },
  { id: 'harvesting', label: 'Harvest & Picking', icon: Sprout, colorClass: 'cat-harvesting' },
  { id: 'pest_control', label: 'Pest Control & Spraying', icon: Bug, colorClass: 'cat-pest_control' },
  { id: 'weeding', label: 'Weeding & Aeration', icon: Wrench, colorClass: 'cat-weeding' },
  { id: 'soil_testing', label: 'Soil Testing & Sampling', icon: FlaskConical, colorClass: 'cat-soil_testing' },
  { id: 'general', label: 'General Farm Task', icon: CalendarDays, colorClass: 'cat-general' },
];

function getCategoryInfo(type = '') {
  const norm = String(type).toLowerCase();
  for (const c of CATEGORIES) {
    if (norm.includes(c.id) || (c.id === 'weeding' && norm.includes('aeration'))) {
      return c;
    }
  }
  return CATEGORIES[CATEGORIES.length - 1]; // general
}

function getAvatarClass(initials = '') {
  const first = initials[0]?.toUpperCase() || 'A';
  if (['M', 'K', 'A', 'B'].includes(first)) return 'avatar-blue';
  if (['J', 'D', 'C', 'E'].includes(first)) return 'avatar-amber';
  if (['S', 'R', 'P', 'T'].includes(first)) return 'avatar-salmon';
  return 'avatar-green';
}

export default function Calendar() {
  const { activeFarm } = useFarm();

  // Tasks & Server state
  const [activities, setActivities] = useState([]);
  const [summary, setSummary] = useState({
    total: 0,
    today: 0,
    upcoming: 0,
    overdue: 0,
    completed: 0,
    team: [],
    next_up: [],
  });
  const [loading, setLoading] = useState(true);

  // Alarm Test State
  const [alarmTesting, setAlarmTesting] = useState(false);

  // Filters & Search
  const [activeFilter, setActiveFilter] = useState('all'); // 'all' | 'today' | 'upcoming' | 'overdue' | 'completed'
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState('operations'); // 'operations' | 'month' | 'agenda'

  // Mini Calendar Navigation Date State
  const [calMonth, setCalMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState(() => getLocalDateString());

  // Action Menu dropdown state
  const [menuOpenTaskId, setMenuOpenTaskId] = useState(null);

  // Modals state
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [editingTask, setEditingTask] = useState(null);
  const [showAiModal, setShowAiModal] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPlan, setAiPlan] = useState(null);
  const [showCropScheduleModal, setShowCropScheduleModal] = useState(false);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [suggestedSchedule, setSuggestedSchedule] = useState(null);
  const [scheduleCrop, setScheduleCrop] = useState('Tomato');
  const [showNotifModal, setShowNotifModal] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [showSoundModal, setShowSoundModal] = useState(false);
  const [soundEnabled, setSoundEnabledState] = useState(notificationSound.soundEnabled);
  const [soundVolume, setSoundVolumeState] = useState(notificationSound.volume);

  // Task Form State
  const [taskForm, setTaskForm] = useState({
    title: '',
    activity_type: 'irrigation',
    activity_date: getLocalDateString(),
    due_time: '08:00 AM',
    plot_field: 'Zone 1 · Main Field',
    assignee_name: 'M. Kumar',
    assignee_initials: 'MK',
    priority: 'medium',
    status: 'scheduled',
    estimated_cost: '',
    description: '',
    notes: '',
  });

  // ─────────────────────────────────────────────────────────────────
  // 1. Fetch Calendar Tasks & Summary from Backend
  // ─────────────────────────────────────────────────────────────────
  const fetchActivities = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (activeFarm?.id) {
        params.farm_id = activeFarm.id;
      }
      if (activeFilter !== 'all') {
        params.status = activeFilter;
      }
      if (categoryFilter !== 'all') {
        params.category = categoryFilter;
      }
      if (searchQuery.trim()) {
        params.search = searchQuery.trim();
      }

      const res = await api.get('/calendar', { params });
      setActivities(res.data.activities || []);
      if (res.data.summary) {
        setSummary(res.data.summary);
      }
    } catch {
      setActivities([]);
    } finally {
      setLoading(false);
    }
  }, [activeFarm?.id, activeFilter, categoryFilter, searchQuery]);

  useEffect(() => {
    fetchActivities();
  }, [fetchActivities]);

  // ─────────────────────────────────────────────────────────────────
  // 2. Fetch In-App Notifications for Bell Indicator
  // ─────────────────────────────────────────────────────────────────
  const checkDueReminders = useCallback(async () => {
    if (!activeFarm?.id) return;
    try {
      const res = await api.get('/calendar/notifications', {
        params: { farm_id: activeFarm.id },
      });
      const due = res.data.due_reminders || [];
      const notifs = res.data.notifications || [];
      setNotifications([...due, ...notifs]);
    } catch {
      // offline
    }
  }, [activeFarm?.id]);

  useEffect(() => {
    checkDueReminders();
    const interval = setInterval(checkDueReminders, 60000);
    return () => clearInterval(interval);
  }, [checkDueReminders]);

  // ─────────────────────────────────────────────────────────────────
  // 2B. Exact-Minute Scheduled Task Alarm Checker
  // Rings loud and lengthy alarm exactly when task due_time matches local time
  // ─────────────────────────────────────────────────────────────────
  // 2B. Global Task Alarm Sync
  // When a task is marked complete from the global alarm popup, refresh tasks immediately
  // ─────────────────────────────────────────────────────────────────
  useEffect(() => {
    const handleTaskUpdated = () => {
      fetchActivities();
    };
    window.addEventListener('agri:taskUpdated', handleTaskUpdated);
    return () => window.removeEventListener('agri:taskUpdated', handleTaskUpdated);
  }, [fetchActivities]);

  // ─────────────────────────────────────────────────────────────────
  // 3. Task CRUD Handlers
  // ─────────────────────────────────────────────────────────────────
  const handleSaveTask = async (e) => {
    e.preventDefault();
    if (!taskForm.title.trim()) return;

    try {
      const payload = {
        ...taskForm,
        farm_id: activeFarm?.id,
      };

      if (editingTask?.id) {
        await api.put(`/calendar/${editingTask.id}`, payload);
      } else {
        await api.post('/calendar', payload);
      }

      setShowTaskModal(false);
      setEditingTask(null);
      fetchActivities();
    } catch (err) {
      alert(err.response?.data?.error || 'Failed to save task.');
    }
  };

  const handleToggleTask = async (taskId) => {
    try {
      // Optimistic update
      setActivities((prev) =>
        prev.map((a) =>
          a.id === taskId
            ? { ...a, status: a.status === 'completed' ? 'scheduled' : 'completed' }
            : a
        )
      );
      await api.post(`/calendar/${taskId}/toggle`);
      fetchActivities();
    } catch {
      fetchActivities();
    }
  };

  const handleDeleteTask = async (taskId) => {
    if (!window.confirm('Are you sure you want to delete this scheduled task?')) return;
    try {
      await api.delete(`/calendar/${taskId}`);
      fetchActivities();
    } catch (err) {
      alert('Failed to delete task.');
    }
  };

  const handleSnoozeTask = async (taskId, minutes = 10) => {
    try {
      await api.post(`/calendar/${taskId}/snooze`, { minutes });
      setMenuOpenTaskId(null);
      alert(`Reminder snoozed for ${minutes} minutes.`);
      fetchActivities();
    } catch {
      alert('Failed to snooze reminder.');
    }
  };

  const openNewTaskModal = (prefillDate = null) => {
    setEditingTask(null);
    setTaskForm({
      title: '',
      activity_type: 'irrigation',
      activity_date: prefillDate || selectedDate || getLocalDateString(),
      due_time: '08:00 AM',
      plot_field: 'Zone 1 · Main Field',
      assignee_name: 'M. Kumar',
      assignee_initials: 'MK',
      priority: 'medium',
      status: 'scheduled',
      estimated_cost: '',
      description: '',
      notes: '',
    });
    setShowTaskModal(true);
  };

  const openEditTaskModal = (task) => {
    setEditingTask(task);
    setTaskForm({
      title: task.title || '',
      activity_type: task.activity_type || task.category || 'general',
      activity_date: task.activity_date || task.due_date || getLocalDateString(),
      due_time: task.due_time || '08:00 AM',
      plot_field: task.plot_field || 'Zone 1 · Main Field',
      assignee_name: task.assignee_name || 'M. Kumar',
      assignee_initials: task.assignee_initials || 'MK',
      priority: task.priority || 'medium',
      status: task.status || 'scheduled',
      estimated_cost: task.estimated_cost || '',
      description: task.description || '',
      notes: task.notes || '',
    });
    setShowTaskModal(true);
  };

  // ─────────────────────────────────────────────────────────────────
  // 4. Agri Mitra Agent "Plan My Week"
  // ─────────────────────────────────────────────────────────────────
  const handleGenerateAiPlan = async () => {
    setAiLoading(true);
    setShowAiModal(true);
    try {
      const res = await api.post('/calendar/ai-plan-week', {
        farm_id: activeFarm?.id,
      });
      setAiPlan(res.data?.plan || null);
    } catch {
      alert('Agri Mitra Agent plan generation failed. Using agronomic recommendations.');
    } finally {
      setAiLoading(false);
    }
  };

  const handleApproveBatchTasks = async (tasksToSchedule) => {
    try {
      await api.post('/calendar/batch-add', {
        farm_id: activeFarm?.id,
        tasks: tasksToSchedule,
      });
      setShowAiModal(false);
      setShowCropScheduleModal(false);
      alert('Tasks successfully approved and scheduled to your calendar!');
      fetchActivities();
    } catch {
      alert('Failed to schedule batch tasks.');
    }
  };

  // ─────────────────────────────────────────────────────────────────
  // 5. Crop Schedule Generation
  // ─────────────────────────────────────────────────────────────────
  const handleGenerateCropSchedule = async () => {
    setScheduleLoading(true);
    try {
      const res = await api.post('/calendar/generate-crop-schedule', {
        farm_id: activeFarm?.id,
        crop_name: scheduleCrop,
        planting_date: selectedDate,
      });
      setSuggestedSchedule(res.data);
    } catch {
      alert('Failed to generate crop schedule.');
    } finally {
      setScheduleLoading(false);
    }
  };

  // ─────────────────────────────────────────────────────────────────
  // 6. Mini Calendar Computation
  // ─────────────────────────────────────────────────────────────────
  const calendarDays = useMemo(() => {
    const year = calMonth.getFullYear();
    const month = calMonth.getMonth();

    const firstDayIndex = new Date(year, month, 1).getDay(); // 0 is Sun
    // Adjust to Monday start: Mo=0, Tu=1, ..., Su=6
    const adjustedStart = (firstDayIndex + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < adjustedStart; i++) {
      cells.push({ empty: true });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const hasTask = activities.some((a) => (a.activity_date || a.due_date) === dateStr);
      cells.push({
        dayNumber: d,
        dateString: dateStr,
        hasTask,
      });
    }
    return cells;
  }, [calMonth, activities]);

  const monthYearTitle = useMemo(() => {
    return calMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  }, [calMonth]);

  const prevMonth = () => {
    setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1));
  };

  const nextMonth = () => {
    setCalMonth(new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1));
  };

  return (
    <div className="farm-calendar-container">
      {/* 1. Page Hero Banner */}
      <PageHero
        kicker="Farm Agenda & Priority Operations"
        title={`Farming Calendar · ${activeFarm?.farm_name || 'My Farm'}`}
        subtitle="Daily field activities, automated irrigation and fertilization milestones, and AI-grounded weekly scheduling."
        icon={CalendarDays}
        backgroundImage="https://images.unsplash.com/photo-1592982537447-7440770cbfc9?w=1400&auto=format&fit=crop"
        gradient="linear-gradient(135deg, rgba(7, 51, 30, 0.94) 0%, rgba(19, 78, 44, 0.88) 100%)"
        badges={[
          { label: `${summary.today} Due Today`, bg: 'rgba(34, 197, 94, 0.25)', color: '#86efac', icon: Clock },
          { label: `${summary.overdue} Overdue`, bg: summary.overdue > 0 ? 'rgba(239, 68, 68, 0.25)' : 'rgba(255, 255, 255, 0.12)', color: summary.overdue > 0 ? '#fca5a5' : '#ffffff', icon: AlertTriangle },
        ]}
      />

      {/* ─────────────────────────────────────────────────────────────
          2. SUB-HEADER BAR (Operations Filter & Quick Actions)
          ───────────────────────────────────────────────────────────── */}
      <div className="cal-top-bar">
        <div className="cal-top-left">
          <div className="cal-brand-title">
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 850, color: '#092d19' }}>Operations</h2>
            <span className="cal-brand-divider">|</span>
            <span className="cal-brand-subtitle">Field Schedule</span>
          </div>

          {/* Quick Filter Pills */}
          <div className="cal-filter-pills-row">
            <button
              type="button"
              className={`cal-pill-btn ${activeFilter === 'all' ? 'active' : ''}`}
              onClick={() => setActiveFilter('all')}
            >
              All Tasks
            </button>
            <button
              type="button"
              className={`cal-pill-btn ${activeFilter === 'today' ? 'active' : ''}`}
              onClick={() => setActiveFilter('today')}
            >
              Today
            </button>
            <button
              type="button"
              className={`cal-pill-btn ${activeFilter === 'overdue' ? 'active' : ''}`}
              onClick={() => setActiveFilter('overdue')}
            >
              Overdue ({summary.overdue})
            </button>
            <button
              type="button"
              className={`cal-pill-btn ${activeFilter === 'completed' ? 'active' : ''}`}
              onClick={() => setActiveFilter('completed')}
            >
              Done ({summary.completed})
            </button>
            <button
              type="button"
              className="cal-pill-btn cal-icon-pill-btn"
              title="Filter by category"
              onClick={() => {
                const nextCat = categoryFilter === 'all' ? 'irrigation' : categoryFilter === 'irrigation' ? 'fertilizer' : 'all';
                setCategoryFilter(nextCat);
              }}
            >
              <Filter size={14} />
            </button>
          </div>
        </div>

        <div className="cal-top-right">
          {/* AI Plan My Week Trigger */}
          <button
            type="button"
            className="btn-ai-plan-trigger"
            onClick={handleGenerateAiPlan}
          >
            <Sparkles size={15} />
            <span>AI Plan My Week</span>
          </button>

          {/* Crop Schedule Generator Trigger */}
          <button
            type="button"
            className="btn-crop-schedule-trigger"
            onClick={() => {
              setShowCropScheduleModal(true);
              handleGenerateCropSchedule();
            }}
          >
            <Sprout size={15} />
            <span>Crop Lifecycle Plan</span>
          </button>

          {/* New Task Main Button */}
          <button
            type="button"
            className="btn-new-task-main"
            onClick={() => openNewTaskModal()}
          >
            <Plus size={16} />
            <span>New Task</span>
          </button>

          {/* Quick Test Long Alarm Button */}
          <button
            type="button"
            className="cal-header-icon-btn"
            title={alarmTesting ? 'Stop Alarm Ringing ⏹️' : 'Test Long Farm Alarm 🚨'}
            style={alarmTesting ? { background: '#fef2f2', borderColor: '#ef4444', color: '#dc2626' } : {}}
            onClick={() => {
              if (notificationSound.isAlarmPlaying()) {
                notificationSound.stopAlarm();
                setAlarmTesting(false);
              } else {
                notificationSound.playAlarm(true);
                setAlarmTesting(true);
              }
            }}
          >
            <Bell size={17} color={alarmTesting ? '#dc2626' : 'currentColor'} />
            {alarmTesting && <span className="cal-notif-dot" style={{ background: '#dc2626' }} />}
          </button>

          {/* Sound / Tune Settings */}
          <button
            type="button"
            className="cal-header-icon-btn"
            title="Notification Sound Settings"
            onClick={() => setShowSoundModal(true)}
          >
            {soundEnabled ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>

          {/* In-App Reminders & Notifications */}
          <button
            type="button"
            className="cal-header-icon-btn"
            title="Due Reminders & Notifications"
            onClick={() => setShowNotifModal(true)}
          >
            <Bell size={17} />
            {notifications.length > 0 && <span className="cal-notif-dot" />}
          </button>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          2. MAIN DUAL-COLUMN GRID LAYOUT
          Left: Tasks Operations Panel (62%)
          Right: Mini Calendar & Widgets (38%)
          ───────────────────────────────────────────────────────────── */}
      <div className="cal-main-layout">
        {/* ── LEFT: TASKS OPERATIONS PANEL ── */}
        <div className="cal-tasks-container">
          {/* Search & View Switcher */}
          <div className="cal-search-input-wrap">
            <Search size={16} color="#94a3b8" />
            <input
              type="text"
              placeholder="Search farm operations, plot zones, or workers..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {loading && <RefreshCw size={14} className="spin-icon" color="#15803d" />}
          </div>

          <div className="cal-view-tabs-bar">
            <span style={{ fontSize: '13px', fontWeight: 700, color: '#475569' }}>
              {activities.length} tasks {activeFilter !== 'all' ? `(${activeFilter})` : 'scheduled'}
            </span>

            <div className="cal-view-modes">
              <button
                type="button"
                className={`cal-view-mode-btn ${viewMode === 'operations' ? 'active' : ''}`}
                onClick={() => setViewMode('operations')}
              >
                Operations List
              </button>
              <button
                type="button"
                className={`cal-view-mode-btn ${viewMode === 'month' ? 'active' : ''}`}
                onClick={() => setViewMode('month')}
              >
                Month Grid
              </button>
              <button
                type="button"
                className={`cal-view-mode-btn ${viewMode === 'agenda' ? 'active' : ''}`}
                onClick={() => setViewMode('agenda')}
              >
                Agenda
              </button>
            </div>
          </div>

          {/* ── VIEW 1: OPERATIONS CARDS LIST (Matching Reference Mockup) ── */}
          {viewMode === 'operations' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {activities.length === 0 ? (
                <div
                  style={{
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '16px',
                    padding: '40px 20px',
                    textAlign: 'center',
                  }}
                >
                  <img
                    src={farmerMascot}
                    alt="Farmer Mascot"
                    style={{ width: '70px', height: '70px', borderRadius: '18px', marginBottom: '12px' }}
                  />
                  <h3 style={{ margin: '0 0 6px', color: '#0f3621' }}>No tasks found</h3>
                  <p style={{ margin: '0 0 16px', fontSize: '13px', color: '#64748b' }}>
                    {activeFilter !== 'all'
                      ? `No ${activeFilter} tasks scheduled. Switch filters or schedule a new farm task.`
                      : 'Your farm schedule is clear. Add an activity or use AI Plan My Week!'}
                  </p>
                  <button
                    type="button"
                    className="btn-new-task-main"
                    onClick={() => openNewTaskModal()}
                  >
                    <Plus size={15} /> Add Farm Task
                  </button>
                </div>
              ) : (
                activities.map((task) => {
                  const cat = getCategoryInfo(task.activity_type || task.category);
                  const CatIcon = cat.icon;
                  const isDone = task.status === 'completed';
                  const dateStr = task.activity_date || task.due_date;
                  const todayStr = new Date().toISOString().split('T')[0];
                  const isOverdue = !isDone && dateStr < todayStr;
                  const formattedDate = dateStr
                    ? new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
                    : 'Apr 10';

                  const avatarClass = getAvatarClass(task.assignee_initials || 'MK');

                  return (
                    <div
                      key={task.id}
                      className={`cal-task-card ${cat.colorClass} ${isDone ? 'is-done' : ''}`}
                    >
                      {/* Left Side: Checkbox + Icon + Details */}
                      <div className="task-card-left">
                        <button
                          type="button"
                          className={`task-checkbox-btn ${isDone ? 'checked' : ''}`}
                          onClick={() => handleToggleTask(task.id)}
                          title={isDone ? 'Mark as incomplete' : 'Mark as done'}
                        >
                          {isDone && <Check size={13} strokeWidth={3} />}
                        </button>

                        <div className="task-cat-icon-badge">
                          <CatIcon size={18} />
                        </div>

                        <div className="task-details-col">
                          <span className="task-main-title">{task.title}</span>
                          <span className="task-sub-location">
                            {task.plot_field || 'Zone 1 · Main Field'}
                            {task.crop_name ? ` · ${task.crop_name}` : ''}
                          </span>
                        </div>
                      </div>

                      {/* Right Side: Assignee + Date + Status + Menu */}
                      <div className="task-card-right">
                        <div
                          className={`task-assignee-avatar ${avatarClass}`}
                          title={`Assigned to: ${task.assignee_name || 'Farmer'}`}
                        >
                          {task.assignee_initials || 'MK'}
                        </div>

                        <div className={`task-date-pill ${isOverdue ? 'overdue' : ''}`}>
                          {formattedDate}
                        </div>

                        <div
                          className={`task-status-badge ${
                            isDone
                              ? 'status-done'
                              : isOverdue
                              ? 'status-overdue'
                              : task.status === 'in_progress'
                              ? 'status-in_progress'
                              : 'status-scheduled'
                          }`}
                        >
                          {isDone
                            ? 'Done'
                            : isOverdue
                            ? 'Overdue'
                            : task.status === 'in_progress'
                            ? 'In Progress'
                            : 'Scheduled'}
                        </div>

                        <div style={{ position: 'relative' }}>
                          <button
                            type="button"
                            className="task-more-menu-btn"
                            onClick={() =>
                              setMenuOpenTaskId(menuOpenTaskId === task.id ? null : task.id)
                            }
                            aria-label="More task options"
                          >
                            <MoreVertical size={16} />
                          </button>

                          {menuOpenTaskId === task.id && (
                            <div
                              style={{
                                position: 'absolute',
                                right: 0,
                                top: '100%',
                                background: '#ffffff',
                                border: '1px solid #e2e8f0',
                                borderRadius: '10px',
                                boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
                                zIndex: 50,
                                minWidth: '150px',
                                padding: '4px',
                              }}
                            >
                              <button
                                type="button"
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '8px',
                                  width: '100%',
                                  padding: '8px 12px',
                                  border: 'none',
                                  background: 'transparent',
                                  fontSize: '12.5px',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                  borderRadius: '6px',
                                }}
                                onClick={() => {
                                  setMenuOpenTaskId(null);
                                  openEditTaskModal(task);
                                }}
                              >
                                <Edit3 size={14} color="#0284c7" />
                                <span>Edit Task</span>
                              </button>

                              <button
                                type="button"
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '8px',
                                  width: '100%',
                                  padding: '8px 12px',
                                  border: 'none',
                                  background: 'transparent',
                                  fontSize: '12.5px',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                  borderRadius: '6px',
                                }}
                                onClick={() => handleSnoozeTask(task.id, 10)}
                              >
                                <Clock size={14} color="#f59e0b" />
                                <span>Snooze 10m</span>
                              </button>

                              <button
                                type="button"
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '8px',
                                  width: '100%',
                                  padding: '8px 12px',
                                  border: 'none',
                                  background: 'transparent',
                                  fontSize: '12.5px',
                                  color: '#dc2626',
                                  cursor: 'pointer',
                                  textAlign: 'left',
                                  borderRadius: '6px',
                                }}
                                onClick={() => {
                                  setMenuOpenTaskId(null);
                                  handleDeleteTask(task.id);
                                }}
                              >
                                <Trash2 size={14} />
                                <span>Delete</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* ── VIEW 2: MONTH VIEW GRID ── */}
          {viewMode === 'month' && (
            <div className="month-view-calendar">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <strong style={{ fontSize: '16px', color: '#0f3621' }}>{monthYearTitle}</strong>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button type="button" className="mini-cal-nav-btn" onClick={prevMonth}>
                    <ChevronLeft size={16} />
                  </button>
                  <button type="button" className="mini-cal-nav-btn" onClick={nextMonth}>
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>

              <div className="month-view-grid">
                {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => (
                  <div key={day} style={{ textAlign: 'center', fontSize: '11px', fontWeight: 800, color: '#64748b' }}>
                    {day}
                  </div>
                ))}

                {calendarDays.map((cell, idx) => {
                  if (cell.empty) {
                    return <div key={`empty-${idx}`} style={{ minHeight: '80px', background: 'transparent' }} />;
                  }

                  const cellTasks = activities.filter(
                    (a) => (a.activity_date || a.due_date) === cell.dateString
                  );
                  const isToday = cell.dateString === new Date().toISOString().split('T')[0];

                  return (
                    <div
                      key={cell.dateString}
                      className={`month-view-cell ${isToday ? 'is-today' : ''}`}
                      onClick={() => {
                        setSelectedDate(cell.dateString);
                        openNewTaskModal(cell.dateString);
                      }}
                    >
                      <span className="month-view-cell-num">{cell.dayNumber}</span>
                      {cellTasks.slice(0, 2).map((t) => (
                        <div
                          key={t.id}
                          className="month-cell-task-chip"
                          style={{
                            background: t.status === 'completed' ? '#dcfce7' : '#e0f2fe',
                            color: t.status === 'completed' ? '#15803d' : '#0369a1',
                          }}
                        >
                          {t.title}
                        </div>
                      ))}
                      {cellTasks.length > 2 && (
                        <span style={{ fontSize: '9.5px', color: '#64748b', fontWeight: 700 }}>
                          +{cellTasks.length - 2} more
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ── VIEW 3: AGENDA TIMELINE VIEW ── */}
          {viewMode === 'agenda' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {activities.map((task) => (
                <div
                  key={task.id}
                  style={{
                    background: '#ffffff',
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '14px 18px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                    <div
                      style={{
                        minWidth: '70px',
                        textAlign: 'center',
                        background: '#f8fafc',
                        padding: '6px',
                        borderRadius: '8px',
                        border: '1px solid #f1f5f9',
                      }}
                    >
                      <strong style={{ fontSize: '13px', display: 'block', color: '#0f3621' }}>
                        {new Date(task.activity_date || task.due_date).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                        })}
                      </strong>
                      <span style={{ fontSize: '10px', color: '#64748b' }}>{task.due_time}</span>
                    </div>

                    <div>
                      <strong style={{ fontSize: '14px', color: '#1e293b' }}>{task.title}</strong>
                      <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                        {task.plot_field} · Assignee: {task.assignee_name || 'Farmer'}
                      </div>
                      {task.description && (
                        <p style={{ margin: '4px 0 0', fontSize: '12px', color: '#475569' }}>
                          {task.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    className={`cal-pill-btn ${task.status === 'completed' ? 'active' : ''}`}
                    onClick={() => handleToggleTask(task.id)}
                  >
                    {task.status === 'completed' ? 'Done' : 'Mark Done'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── RIGHT PANEL: WIDGETS (Matching Reference Mockup) ── */}
        <div className="cal-right-panel">
          {/* 1. Mini Interactive Calendar Widget */}
          <div className="cal-widget-card">
            <div className="mini-cal-header">
              <span className="mini-cal-title">{monthYearTitle}</span>
              <div className="mini-cal-nav">
                <button type="button" className="mini-cal-nav-btn" onClick={prevMonth}>
                  <ChevronLeft size={15} />
                </button>
                <button type="button" className="mini-cal-nav-btn" onClick={nextMonth}>
                  <ChevronRight size={15} />
                </button>
              </div>
            </div>

            <div className="mini-cal-weekdays">
              <span>Mo</span>
              <span>Tu</span>
              <span>We</span>
              <span>Th</span>
              <span>Fr</span>
              <span>Sa</span>
              <span>Su</span>
            </div>

            <div className="mini-cal-grid">
              {calendarDays.map((cell, idx) => {
                if (cell.empty) {
                  return <div key={`mini-empty-${idx}`} className="mini-cal-day empty" />;
                }
                const isSelected = cell.dateString === selectedDate;
                return (
                  <div
                    key={`mini-${cell.dateString}`}
                    className={`mini-cal-day ${isSelected ? 'selected' : ''} ${
                      cell.hasTask ? 'has-task' : ''
                    }`}
                    onClick={() => {
                      setSelectedDate(cell.dateString);
                    }}
                  >
                    <span>{cell.dayNumber}</span>
                  </div>
                );
              })}
            </div>

            <div className="mini-cal-legend">
              <span className="mini-cal-legend-dot" />
              <span>Tasks scheduled</span>
            </div>
          </div>

          {/* 2. Today Summary Mini Card */}
          <div className="cal-widget-card today-summary-card">
            <span className="today-summary-title">
              Today — {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
            </span>
            <div className="today-summary-row">
              <div className="today-stat-box">
                <span className="today-stat-num">{summary.today}</span>
                <span className="today-stat-label">Tasks</span>
              </div>
              <div className="today-stat-box">
                <span className="today-stat-num active-num">{summary.total - summary.completed}</span>
                <span className="today-stat-label">Active</span>
              </div>
              <div className="today-stat-box">
                <span className="today-stat-num overdue-num">{summary.overdue}</span>
                <span className="today-stat-label">Overdue</span>
              </div>
            </div>
          </div>

          {/* 3. Team Widget Mini Card */}
          <div className="cal-widget-card">
            <div className="team-widget-header">
              <Sprout size={16} color="#15803d" />
              <span>Team & Assignees</span>
            </div>
            <div className="team-list">
              {(summary.team && summary.team.length > 0
                ? summary.team
                : [
                    { name: 'M. Kumar', initials: 'MK', tasks: 2 },
                    { name: 'J. Davis', initials: 'JD', tasks: 2 },
                    { name: 'S. Rao', initials: 'SR', tasks: 1 },
                  ]
              ).map((member) => (
                <div
                  key={member.name}
                  className="team-member-row"
                  onClick={() => setSearchQuery(member.name)}
                >
                  <div className="team-member-left">
                    <div className={`task-assignee-avatar ${getAvatarClass(member.initials)}`}>
                      {member.initials}
                    </div>
                    <strong>{member.name}</strong>
                  </div>
                  <span className="team-tasks-count-pill">{member.tasks} tasks</span>
                </div>
              ))}
            </div>
          </div>

          {/* 4. Next Up Mini Card */}
          <div className="cal-widget-card">
            <div className="next-up-header">Next Up</div>
            <div className="next-up-list">
              {(summary.next_up && summary.next_up.length > 0
                ? summary.next_up
                : [
                    { title: 'Soil Sample Collection', date: 'Apr 14', zone: 'Zone 2' },
                    { title: 'Fungicide Application', date: 'Apr 15', zone: 'Zone 3' },
                    { title: 'Drone Inspection', date: 'Apr 16', zone: 'All zones' },
                  ]
              ).map((item, idx) => (
                <div key={idx} className="next-up-item">
                  <span className="next-up-dot" />
                  <div className="next-up-info">
                    <span className="next-up-title">{item.title}</span>
                    <span className="next-up-sub">
                      {item.activity_date
                        ? new Date(item.activity_date).toLocaleDateString('en-US', {
                            month: 'short',
                            day: 'numeric',
                          })
                        : item.date}{' '}
                      · {item.plot_field || item.zone}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ─────────────────────────────────────────────────────────────
          MODAL 1: ADD / EDIT FARM TASK
          ───────────────────────────────────────────────────────────── */}
      {showTaskModal && (
        <div className="cal-modal-backdrop" onClick={() => setShowTaskModal(false)}>
          <div className="cal-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="cal-modal-header">
              <h2>{editingTask ? 'Edit Farm Task' : 'Schedule New Farm Task'}</h2>
              <button
                type="button"
                className="cal-modal-close-btn"
                onClick={() => setShowTaskModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveTask}>
              <div className="cal-modal-body">
                <div className="cal-form-group">
                  <label>Task Title *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Drip Irrigation — Zone 3"
                    value={taskForm.title}
                    onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                  />
                </div>

                <div className="cal-form-row">
                  <div className="cal-form-group">
                    <label>Category</label>
                    <select
                      value={taskForm.activity_type}
                      onChange={(e) =>
                        setTaskForm({ ...taskForm, activity_type: e.target.value })
                      }
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="cal-form-group">
                    <label>Plot / Zone</label>
                    <input
                      type="text"
                      placeholder="e.g. Zone 3 · West Block"
                      value={taskForm.plot_field}
                      onChange={(e) => setTaskForm({ ...taskForm, plot_field: e.target.value })}
                    />
                  </div>
                </div>

                <div className="cal-form-row">
                  <div className="cal-form-group">
                    <label>Due Date *</label>
                    <input
                      type="date"
                      required
                      value={taskForm.activity_date}
                      onChange={(e) =>
                        setTaskForm({ ...taskForm, activity_date: e.target.value })
                      }
                    />
                  </div>

                  <div className="cal-form-group">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <label style={{ margin: 0, fontWeight: 700 }}>Due Time & Alarm</label>
                      <span
                        style={{
                          fontSize: '11px',
                          fontWeight: 800,
                          color: '#15803d',
                          background: '#dcfce7',
                          padding: '2px 8px',
                          borderRadius: '12px',
                          border: '1px solid #bbf7d0',
                        }}
                      >
                        🔔 {taskForm.due_time || '08:00 AM'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <input
                        type="time"
                        value={to24HourTime(taskForm.due_time)}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (val) {
                            const [h, m] = val.split(':');
                            setTaskForm({ ...taskForm, due_time: formatDueTime(h, m) });
                          }
                        }}
                        style={{
                          flex: 1,
                          padding: '8px 10px',
                          borderRadius: '10px',
                          border: '1px solid #cbd5e1',
                          fontWeight: 700,
                          fontSize: '13px',
                        }}
                      />

                      <div
                        style={{
                          display: 'inline-flex',
                          borderRadius: '10px',
                          overflow: 'hidden',
                          border: '1.5px solid #cbd5e1',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            const parsed = parseDueHourMinute(taskForm.due_time) || { hour: 8, minute: 0 };
                            const newHour = parsed.hour >= 12 ? parsed.hour - 12 : parsed.hour;
                            setTaskForm({ ...taskForm, due_time: formatDueTime(newHour, parsed.minute) });
                          }}
                          style={{
                            padding: '8px 11px',
                            border: 'none',
                            background:
                              !taskForm.due_time?.toUpperCase().includes('PM') &&
                              (parseDueHourMinute(taskForm.due_time)?.hour < 12)
                                ? '#15803d'
                                : '#f1f5f9',
                            color:
                              !taskForm.due_time?.toUpperCase().includes('PM') &&
                              (parseDueHourMinute(taskForm.due_time)?.hour < 12)
                                ? '#ffffff'
                                : '#475569',
                            fontWeight: 800,
                            cursor: 'pointer',
                            fontSize: '12px',
                          }}
                        >
                          AM
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const parsed = parseDueHourMinute(taskForm.due_time) || { hour: 8, minute: 0 };
                            const newHour = parsed.hour < 12 ? parsed.hour + 12 : parsed.hour;
                            setTaskForm({ ...taskForm, due_time: formatDueTime(newHour, parsed.minute) });
                          }}
                          style={{
                            padding: '8px 11px',
                            border: 'none',
                            background:
                              taskForm.due_time?.toUpperCase().includes('PM') ||
                              (parseDueHourMinute(taskForm.due_time)?.hour >= 12)
                                ? '#15803d'
                                : '#f1f5f9',
                            color:
                              taskForm.due_time?.toUpperCase().includes('PM') ||
                              (parseDueHourMinute(taskForm.due_time)?.hour >= 12)
                                ? '#ffffff'
                                : '#475569',
                            fontWeight: 800,
                            cursor: 'pointer',
                            fontSize: '12px',
                          }}
                        >
                          PM
                        </button>
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '6px' }}>
                      {[
                        '06:00 AM',
                        '08:00 AM',
                        '12:00 PM',
                        '03:30 PM',
                        '06:00 PM',
                        '08:00 PM',
                      ].map((presetTime) => (
                        <button
                          key={presetTime}
                          type="button"
                          onClick={() => setTaskForm({ ...taskForm, due_time: presetTime })}
                          style={{
                            padding: '3px 7px',
                            borderRadius: '10px',
                            fontSize: '10.5px',
                            fontWeight: taskForm.due_time === presetTime ? 800 : 600,
                            background: taskForm.due_time === presetTime ? '#dcfce7' : '#f8fafc',
                            color: taskForm.due_time === presetTime ? '#15803d' : '#64748b',
                            border: taskForm.due_time === presetTime ? '1px solid #86efac' : '1px solid #e2e8f0',
                            cursor: 'pointer',
                          }}
                        >
                          {presetTime}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="cal-form-row">
                  <div className="cal-form-group">
                    <label>Assignee Name</label>
                    <input
                      type="text"
                      placeholder="e.g. M. Kumar"
                      value={taskForm.assignee_name}
                      onChange={(e) => {
                        const name = e.target.value;
                        const parts = name.split(' ');
                        const inits = parts.length >= 2 ? `${parts[0][0]}${parts[1][0]}` : name.slice(0, 2);
                        setTaskForm({
                          ...taskForm,
                          assignee_name: name,
                          assignee_initials: inits.toUpperCase(),
                        });
                      }}
                    />
                  </div>

                  <div className="cal-form-group">
                    <label>Priority</label>
                    <select
                      value={taskForm.priority}
                      onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
                    >
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </select>
                  </div>
                </div>

                <div className="cal-form-group">
                  <label>Estimated Expense (₹)</label>
                  <input
                    type="number"
                    placeholder="e.g. 500"
                    value={taskForm.estimated_cost}
                    onChange={(e) =>
                      setTaskForm({ ...taskForm, estimated_cost: e.target.value })
                    }
                  />
                </div>

                <div className="cal-form-group">
                  <label>Description & Notes</label>
                  <textarea
                    rows={3}
                    placeholder="Operational guidance or equipment checklist..."
                    value={taskForm.description}
                    onChange={(e) =>
                      setTaskForm({ ...taskForm, description: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="cal-modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowTaskModal(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn-primary">
                  {editingTask ? 'Save Changes' : 'Schedule Task'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 2: AGRI MITRA AGENT "PLAN MY WEEK"
          ───────────────────────────────────────────────────────────── */}
      {showAiModal && (
        <div className="cal-modal-backdrop" onClick={() => setShowAiModal(false)}>
          <div className="cal-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="cal-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sparkles size={20} color="#10b981" />
                <h2>Agri Mitra Agent — Weekly Farm Plan</h2>
              </div>
              <button
                type="button"
                className="cal-modal-close-btn"
                onClick={() => setShowAiModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="cal-modal-body">
              {aiLoading ? (
                <div style={{ textAlign: 'center', padding: '40px 20px' }}>
                  <RefreshCw size={32} className="spin-icon" color="#10b981" style={{ margin: '0 auto 12px' }} />
                  <h3 style={{ margin: '0 0 6px', color: '#0f3621' }}>Analyzing Farm Context with Agri Mitra Agent...</h3>
                  <p style={{ fontSize: '13px', color: '#64748b' }}>
                    Evaluating active crops, weather forecasts, and soil moisture telemetry
                  </p>
                </div>
              ) : (
                <>
                  <div className="ai-mascot-row">
                    <img src={farmerMascot} alt="AI Farmer" className="ai-mascot-img" />
                    <div>
                      <strong style={{ fontSize: '13.5px', color: '#065f46', display: 'block', marginBottom: '2px' }}>
                        Weekly Agronomic Recommendation
                      </strong>
                      <p className="ai-plan-summary-text">
                        {aiPlan?.weekly_summary ||
                          'Conditions this week are excellent for scheduled root fertigation and preventative pest inspections.'}
                      </p>
                    </div>
                  </div>

                  {aiPlan?.weather_advisory && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        background: '#fef3c7',
                        border: '1px solid #fde68a',
                        padding: '10px 14px',
                        borderRadius: '10px',
                        fontSize: '12.5px',
                        color: '#92400e',
                      }}
                    >
                      <AlertTriangle size={16} />
                      <span>{aiPlan.weather_advisory}</span>
                    </div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 800, color: '#334155' }}>
                      Proposed Weekly Tasks ({aiPlan?.recommended_tasks?.length || 0}):
                    </span>
                    {(aiPlan?.recommended_tasks || []).map((t, idx) => (
                      <div key={idx} className="ai-task-suggestion-card">
                        <div className="ai-task-suggestion-header">
                          <strong style={{ fontSize: '13.5px', color: '#0f172a' }}>{t.title}</strong>
                          <span className="task-date-pill">{t.activity_date}</span>
                        </div>
                        <span style={{ fontSize: '12px', color: '#475569' }}>
                          {t.plot_field} · {t.due_time}
                        </span>
                        {t.explanation && <p className="ai-task-explanation">"{t.explanation}"</p>}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            <div className="cal-modal-footer">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowAiModal(false)}
              >
                Close
              </button>
              {aiPlan?.recommended_tasks && aiPlan.recommended_tasks.length > 0 && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => handleApproveBatchTasks(aiPlan.recommended_tasks)}
                >
                  Approve & Schedule All ({aiPlan.recommended_tasks.length})
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 3: CROP LIFECYCLE SCHEDULE GENERATOR
          ───────────────────────────────────────────────────────────── */}
      {showCropScheduleModal && (
        <div className="cal-modal-backdrop" onClick={() => setShowCropScheduleModal(false)}>
          <div className="cal-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="cal-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Sprout size={20} color="#15803d" />
                <h2>Generate Crop Lifecycle Schedule</h2>
              </div>
              <button
                type="button"
                className="cal-modal-close-btn"
                onClick={() => setShowCropScheduleModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="cal-modal-body">
              <div className="cal-form-row">
                <div className="cal-form-group">
                  <label>Select Crop</label>
                  <select
                    value={scheduleCrop}
                    onChange={(e) => {
                      setScheduleCrop(e.target.value);
                    }}
                  >
                    <option value="Tomato">Tomato (110 days)</option>
                    <option value="Wheat">Wheat (130 days)</option>
                    <option value="Maize">Maize (100 days)</option>
                  </select>
                </div>

                <div className="cal-form-group">
                  <label>Planting / Sowing Date</label>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                  />
                </div>
              </div>

              <button
                type="button"
                className="btn-primary"
                style={{ width: '100%', marginTop: '4px' }}
                onClick={handleGenerateCropSchedule}
                disabled={scheduleLoading}
              >
                {scheduleLoading ? 'Computing Agronomic Schedule...' : 'Regenerate Milestones'}
              </button>

              <div style={{ marginTop: '12px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <span style={{ fontSize: '13px', fontWeight: 800, color: '#334155' }}>
                  Lifecycle Milestones ({suggestedSchedule?.suggested_tasks?.length || 0}):
                </span>
                {(suggestedSchedule?.suggested_tasks || []).map((m, idx) => (
                  <div key={idx} className="ai-task-suggestion-card">
                    <div className="ai-task-suggestion-header">
                      <strong style={{ fontSize: '13px' }}>{m.title}</strong>
                      <span className="task-date-pill">{m.activity_date}</span>
                    </div>
                    <span style={{ fontSize: '12px', color: '#64748b' }}>{m.description}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="cal-modal-footer">
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowCropScheduleModal(false)}
              >
                Cancel
              </button>
              {suggestedSchedule?.suggested_tasks && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => handleApproveBatchTasks(suggestedSchedule.suggested_tasks)}
                >
                  Add All to Calendar
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 4: IN-APP REMINDERS & NOTIFICATIONS DRAWER
          ───────────────────────────────────────────────────────────── */}
      {showNotifModal && (
        <div className="cal-modal-backdrop" onClick={() => setShowNotifModal(false)}>
          <div className="cal-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="cal-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Bell size={20} color="#15803d" />
                <h2>Farm Reminders & Notifications</h2>
              </div>
              <button
                type="button"
                className="cal-modal-close-btn"
                onClick={() => setShowNotifModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="cal-modal-body">
              {notifications.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '30px 20px', color: '#64748b' }}>
                  <Check size={32} color="#10b981" style={{ margin: '0 auto 8px' }} />
                  <p>No pending reminders or unread notifications.</p>
                </div>
              ) : (
                notifications.map((item, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      padding: '12px 14px',
                    }}
                  >
                    <div>
                      <strong style={{ fontSize: '13px', color: '#0f172a' }}>{item.title}</strong>
                      <span style={{ fontSize: '11.5px', color: '#64748b', display: 'block' }}>
                        {item.plot_field || item.message || 'Scheduled farm reminder'}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="cal-pill-btn"
                        style={{ fontSize: '11px', padding: '4px 8px' }}
                        onClick={() => handleSnoozeTask(item.id, 10)}
                      >
                        Snooze 10m
                      </button>
                      <button
                        type="button"
                        className="cal-pill-btn active"
                        style={{ fontSize: '11px', padding: '4px 8px' }}
                        onClick={() => {
                          handleToggleTask(item.id);
                          setShowNotifModal(false);
                        }}
                      >
                        Done
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="cal-modal-footer">
              <button
                type="button"
                className="btn-primary"
                onClick={() => setShowNotifModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
          MODAL 5: NOTIFICATION SOUND & TUNE SETTINGS
          ───────────────────────────────────────────────────────────── */}
      {showSoundModal && (
        <div className="cal-modal-backdrop" onClick={() => setShowSoundModal(false)}>
          <div className="cal-modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="cal-modal-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Volume2 size={20} color="#15803d" />
                <h2>Notification Sound Settings</h2>
              </div>
              <button
                type="button"
                className="cal-modal-close-btn"
                onClick={() => setShowSoundModal(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="cal-modal-body">
              <p style={{ fontSize: '13px', color: '#475569', margin: '0 0 16px' }}>
                Agri Mitra uses an in-browser melodic farm chime to alert you when agricultural
                tasks and irrigation checks become due.
              </p>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '12px 16px',
                  background: '#f8fafc',
                  borderRadius: '12px',
                  border: '1px solid #e2e8f0',
                }}
              >
                <div>
                  <strong style={{ fontSize: '13.5px' }}>Enable Notification Sound</strong>
                  <span style={{ fontSize: '11.5px', color: '#64748b', display: 'block' }}>
                    Play chime when task reminder is due
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={soundEnabled}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setSoundEnabledState(checked);
                    notificationSound.setSoundEnabled(checked);
                  }}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
              </div>

              <div className="cal-form-group" style={{ marginTop: '12px' }}>
                <label>Chime Volume: {Math.round(soundVolume * 100)}%</label>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={soundVolume}
                  onChange={(e) => {
                    const val = parseFloat(e.target.value);
                    setSoundVolumeState(val);
                    notificationSound.setVolume(val);
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '12px' }}>
                <button
                  type="button"
                  className="btn-crop-schedule-trigger"
                  style={{ padding: '10px' }}
                  onClick={() => notificationSound.playChime('default')}
                >
                  <Volume2 size={16} />
                  <span>Test Chime 🔔</span>
                </button>
                <button
                  type="button"
                  className="btn-crop-schedule-trigger"
                  style={{
                    padding: '10px',
                    borderColor: alarmTesting ? '#dc2626' : '#ef4444',
                    background: alarmTesting ? '#fef2f2' : 'transparent',
                    color: alarmTesting ? '#991b1b' : '#b91c1c',
                    fontWeight: 800,
                  }}
                  onClick={() => {
                    if (notificationSound.isAlarmPlaying()) {
                      notificationSound.stopAlarm();
                      setAlarmTesting(false);
                    } else {
                      notificationSound.playAlarm(true);
                      setAlarmTesting(true);
                    }
                  }}
                >
                  <Bell size={16} />
                  <span>{alarmTesting ? 'Stop Alarm ⏹️' : 'Test Long Alarm 🚨'}</span>
                </button>
              </div>
            </div>

            <div className="cal-modal-footer">
              <button
                type="button"
                className="btn-primary"
                onClick={() => {
                  notificationSound.stopAlarm();
                  setAlarmTesting(false);
                  setShowSoundModal(false);
                }}
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
