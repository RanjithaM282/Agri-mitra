/**
 * Agri Mitra Time & Alarm Utilities
 * Provides resilient parsing, formatting, and date comparison for task alarms.
 */

/**
 * Returns today's date string in LOCAL timezone (YYYY-MM-DD).
 * Never shifts back a day due to UTC conversion.
 */
export function getLocalDateString(d = new Date()) {
  const dateObj = d instanceof Date ? d : new Date(d);
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Robust parser for due_time strings.
 * Handles:
 *  - 12h: "08:00 AM", "8:30 PM", "8:30pm", "8.30am", "8.30 PM", "8 AM", "8 PM", "12:00 AM", "12:30 PM"
 *  - 24h: "14:30", "08:30", "00:15", "23:45", "14.30"
 * Returns: { hour: 0-23, minute: 0-59 } or null
 */
export function parseDueHourMinute(timeStr) {
  if (!timeStr) return null;
  const raw = String(timeStr).trim();
  if (!raw) return null;

  const upper = raw.toUpperCase();
  const hasPM = /\bPM\b|P\.M\.|PM/.test(upper);
  const hasAM = /\bAM\b|A\.M\.|AM/.test(upper);

  const match = upper.match(/(\d{1,2})(?:[:.](\d{1,2}))?(?:\s*(AM|PM|A\.M\.|P\.M\.))?/i);
  if (!match) return null;

  let hour = parseInt(match[1], 10);
  let minute = match[2] ? parseInt(match[2], 10) : 0;
  const period = match[3] ? match[3].replace(/\./g, '').toUpperCase() : (hasPM ? 'PM' : (hasAM ? 'AM' : null));

  if (Number.isNaN(hour) || Number.isNaN(minute)) return null;
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;

  if (period === 'PM') {
    if (hour < 12) hour += 12;
  } else if (period === 'AM') {
    if (hour === 12) hour = 0;
  }

  return { hour, minute };
}

/**
 * Formats a 24h hour and minute into clean standard "hh:mm A" (e.g. "08:30 PM").
 */
export function formatDueTime(hour, minute) {
  const h = Number(hour) || 0;
  const m = Number(minute) || 0;
  const period = h >= 12 ? 'PM' : 'AM';
  const displayHour = h % 12 === 0 ? 12 : h % 12;
  return `${String(displayHour).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

/**
 * Converts a time string to 24h "HH:MM" for HTML <input type="time">.
 */
export function to24HourTime(timeStr) {
  const parsed = parseDueHourMinute(timeStr);
  if (!parsed) return '08:00';
  return `${String(parsed.hour).padStart(2, '0')}:${String(parsed.minute).padStart(2, '0')}`;
}

/**
 * Checks whether a task's alarm is due to ring now.
 * Criteria:
 *   1. Task is active (status !== 'completed')
 *   2. Task date matches today in local timezone
 *   3. Current time is at or within windowMinutes (default 15 mins) after due_time
 */
export function isTaskDueNow(task, now = new Date(), windowMinutes = 15) {
  if (!task || task.status === 'completed') return false;

  const rawDate = task.activity_date || task.due_date;
  if (!rawDate) return false;
  const taskDate = String(rawDate).split('T')[0];
  const todayStr = getLocalDateString(now);
  if (taskDate !== todayStr) return false;

  const parsed = parseDueHourMinute(task.due_time);
  if (!parsed) return false;

  const taskTime = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    parsed.hour,
    parsed.minute,
    0
  );

  const diffMinutes = (now.getTime() - taskTime.getTime()) / 60000;

  // Due if within [-0.25 (15 sec early buffer), windowMinutes]
  return diffMinutes >= -0.25 && diffMinutes <= windowMinutes;
}
