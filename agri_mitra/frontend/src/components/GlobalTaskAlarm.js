import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Bell, Check, Volume2, X } from 'lucide-react';
import api from '../services/api';
import { useFarm } from '../context/FarmContext';
import { notificationSound } from '../utils/notificationAudio';
import {
  getLocalDateString,
  isTaskDueNow,
  parseDueHourMinute,
} from '../utils/timeUtils';

export default function GlobalTaskAlarm() {
  const { activeFarm } = useFarm();
  const [activeAlarmTask, setActiveAlarmTask] = useState(null);
  const alertedTasksRef = useRef(new Set());

  // Load alerted task IDs for today from localStorage to persist across navigation
  useEffect(() => {
    try {
      const todayStr = getLocalDateString(new Date());
      const saved = localStorage.getItem(`agri_alerted_${todayStr}`);
      if (saved) {
        const arr = JSON.parse(saved);
        if (Array.isArray(arr)) {
          arr.forEach((k) => alertedTasksRef.current.add(k));
        }
      }
    } catch {}
  }, []);

  const saveAlertedTask = (key) => {
    alertedTasksRef.current.add(key);
    try {
      const todayStr = getLocalDateString(new Date());
      const arr = Array.from(alertedTasksRef.current);
      localStorage.setItem(`agri_alerted_${todayStr}`, JSON.stringify(arr));
    } catch {}
  };

  const checkForDueTasks = useCallback(async () => {
    if (!activeFarm?.id) return;
    try {
      const todayStr = getLocalDateString(new Date());
      const res = await api.get('/calendar', {
        params: {
          farm_id: activeFarm.id,
          status: 'pending',
          start_date: todayStr,
          end_date: todayStr,
        },
      });

      const tasks = res.data?.activities || [];
      const now = new Date();

      for (const task of tasks) {
        if (!task || task.status === 'completed') continue;

        if (isTaskDueNow(task, now)) {
          const parsed = parseDueHourMinute(task.due_time);
          const timeKey = parsed ? `${parsed.hour}:${parsed.minute}` : 'due';
          const alarmKey = `${task.id}-${todayStr}-${timeKey}`;

          if (!alertedTasksRef.current.has(alarmKey)) {
            saveAlertedTask(alarmKey);
            // Ring the loud lengthy continuous agricultural alarm!
            notificationSound.playAlarm(true);
            setActiveAlarmTask(task);
            break; // Show one active modal at a time
          }
        }
      }
    } catch {
      // Backend offline or network fluctuation
    }
  }, [activeFarm?.id]);

  useEffect(() => {
    // Check immediately on mount and farm switch
    checkForDueTasks();

    // Check every 10 seconds for exact-minute precision
    const interval = setInterval(checkForDueTasks, 10000);
    return () => clearInterval(interval);
  }, [checkForDueTasks]);

  const handleDismiss = () => {
    notificationSound.stopAlarm();
    setActiveAlarmTask(null);
  };

  const handleComplete = async () => {
    if (!activeAlarmTask) return;
    try {
      await api.post(`/calendar/${activeAlarmTask.id}/toggle`);
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('agri:taskUpdated', { detail: { taskId: activeAlarmTask.id } }));
      }
    } catch {}
    notificationSound.stopAlarm();
    setActiveAlarmTask(null);
  };

  if (!activeAlarmTask) return null;

  return (
    <div
      className="agri-alarm-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        backgroundColor: 'rgba(5, 20, 10, 0.75)',
        backdropFilter: 'blur(5px)',
        display: 'grid',
        placeItems: 'center',
        padding: '16px',
        animation: 'fadeIn 0.2s ease-out',
      }}
    >
      <div
        className="agri-alarm-card"
        style={{
          width: '100%',
          maxWidth: '460px',
          backgroundColor: '#ffffff',
          borderRadius: '20px',
          boxShadow: '0 25px 60px rgba(0, 0, 0, 0.4), 0 0 0 3px #ef4444',
          overflow: 'hidden',
          animation: 'scaleUp 0.25s cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        {/* Header */}
        <div
          style={{
            background: 'linear-gradient(135deg, #991b1b 0%, #b91c1c 50%, #dc2626 100%)',
            color: '#ffffff',
            padding: '18px 22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '50%',
                background: 'rgba(255, 255, 255, 0.2)',
                display: 'grid',
                placeItems: 'center',
                boxShadow: '0 0 15px rgba(255, 255, 255, 0.5)',
              }}
            >
              <Bell size={24} color="#ffffff" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: '#ffffff', letterSpacing: '-0.01em' }}>
                Farm Task Alarm Ringing!
              </h3>
              <span style={{ fontSize: '12.5px', color: '#fecaca', fontWeight: 600 }}>
                Scheduled for {activeAlarmTask.due_time} today
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Close"
            style={{
              background: 'rgba(255, 255, 255, 0.15)',
              border: 'none',
              borderRadius: '50%',
              width: '32px',
              height: '32px',
              display: 'grid',
              placeItems: 'center',
              color: '#ffffff',
              cursor: 'pointer',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div style={{ padding: '24px 22px', textAlign: 'center' }}>
          {/* Animated sound indicator */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 14px',
              background: '#fef2f2',
              color: '#dc2626',
              borderRadius: '20px',
              fontSize: '12px',
              fontWeight: 800,
              marginBottom: '16px',
              border: '1px solid #fecaca',
            }}
          >
            <Volume2 size={15} />
            <span>Loud Alarm Ringing</span>
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#dc2626', display: 'inline-block' }} />
          </div>

          <h4
            style={{
              margin: '0 0 8px',
              fontSize: '20px',
              fontWeight: 850,
              color: '#0f172a',
              lineHeight: 1.25,
            }}
          >
            {activeAlarmTask.title}
          </h4>

          <div
            style={{
              color: '#64748b',
              fontSize: '13px',
              fontWeight: 600,
              marginBottom: '14px',
            }}
          >
            📍 {activeAlarmTask.plot_field || 'Main Field'} · Assigned to {activeAlarmTask.assignee_name || 'Farmer'}
          </div>

          {activeAlarmTask.description && (
            <div
              style={{
                background: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '12px 14px',
                fontSize: '13px',
                color: '#334155',
                marginBottom: '20px',
                textAlign: 'left',
                lineHeight: 1.45,
              }}
            >
              {activeAlarmTask.description}
            </div>
          )}

          {/* Action Buttons */}
          <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
            <button
              type="button"
              onClick={handleDismiss}
              style={{
                flex: 1,
                padding: '12px 18px',
                borderRadius: '12px',
                border: '1.5px solid #cbd5e1',
                background: '#f1f5f9',
                color: '#334155',
                fontSize: '14px',
                fontWeight: 750,
                cursor: 'pointer',
                transition: 'background 0.15s',
              }}
            >
              Dismiss Alarm
            </button>

            <button
              type="button"
              onClick={handleComplete}
              style={{
                flex: 1.2,
                padding: '12px 18px',
                borderRadius: '12px',
                border: 'none',
                background: 'linear-gradient(135deg, #166534 0%, #15803d 100%)',
                color: '#ffffff',
                fontSize: '14px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                boxShadow: '0 4px 14px rgba(21, 128, 61, 0.35)',
              }}
            >
              <Check size={17} strokeWidth={3} />
              <span>Mark Complete</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
