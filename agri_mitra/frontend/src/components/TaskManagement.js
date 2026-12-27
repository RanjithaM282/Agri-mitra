import React from 'react';
import { CheckCircle2, Clock, AlertCircle, Plus, Calendar } from 'lucide-react';

export default function TaskManagement({ tasks = null }) {
  if (!tasks || tasks.length === 0) {
    return (
      <div className="task-management task-empty">
        <Calendar size={32} />
        <p>No activities scheduled</p>
        <span className="empty-hint">Activities will appear once you create a crop cycle</span>
      </div>
    );
  }

  const completedCount = tasks.filter(t => t.status === 'completed').length;
  const pendingCount = tasks.filter(t => t.status !== 'completed').length;

  const getStatusIcon = (status) => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 size={16} className="status-icon completed" />;
      case 'in_progress':
        return <Clock size={16} className="status-icon progress" />;
      case 'pending':
        return <AlertCircle size={16} className="status-icon waiting" />;
      default:
        return <Clock size={16} className="status-icon" />;
    }
  };

  const getStatusLabel = (status) => {
    switch (status) {
      case 'completed':
        return 'Complete';
      case 'in_progress':
        return 'Progress';
      case 'pending':
        return 'Waiting';
      default:
        return status;
    }
  };

  return (
    <div className="task-management">
      <div className="task-header">
        <div className="task-counts">
          <div className="task-count completed">
            <span className="count-number">{completedCount}</span>
            <span className="count-label">Completed</span>
          </div>
          <div className="task-count pending">
            <span className="count-number">{pendingCount}</span>
            <span className="count-label">Pending</span>
          </div>
        </div>
        <button className="add-task-btn" onClick={() => window.location.href = '/calendar'}>
          <Plus size={16} />
          Add Activity
        </button>
      </div>

      <div className="task-list">
        {tasks.map(task => (
          <TaskCard
            key={task.id}
            task={task}
            icon={getStatusIcon(task.status)}
            label={getStatusLabel(task.status)}
          />
        ))}
      </div>
    </div>
  );
}

function TaskCard({ task, icon, label }) {
  return (
    <div className={`task-card ${task.status}`}>
      <div className="task-card-content">
        <div className="task-status">
          {icon}
          <span className="task-status-label">{label}</span>
        </div>
        <h4 className="task-title">{task.activity_type || task.title}</h4>
        <span className="task-date">{task.date || task.activity_date || task.scheduled_date}</span>
      </div>
    </div>
  );
}
