/**
 * Agri Mitra Notification Sound Synthesizer
 * Uses Web Audio API to create gentle chimes and a loud, lengthy, multi-cycle agricultural task alarm.
 */

class NotificationAudioPlayer {
  constructor() {
    this.audioCtx = null;
    this.soundEnabled = true;
    this.volume = 0.85;
    this.isAlarmActive = false;
    this.alarmInterval = null;
    this.alarmSafetyTimeout = null;
    this.currentAlarmNodes = [];

    // Load persisted preferences
    try {
      const savedMute = localStorage.getItem('agri_sound_enabled');
      if (savedMute !== null) {
        this.soundEnabled = savedMute === 'true';
      }
      const savedVol = localStorage.getItem('agri_sound_volume');
      if (savedVol !== null) {
        this.volume = parseFloat(savedVol);
      }
    } catch {
      // localStorage unavailable
    }
  }

  getAudioContext() {
    if (!this.audioCtx) {
      const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
      if (AudioCtxClass) {
        this.audioCtx = new AudioCtxClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  unlock() {
    try {
      const ctx = this.getAudioContext();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
    } catch {}
  }

  setSoundEnabled(enabled) {
    this.soundEnabled = Boolean(enabled);
    try {
      localStorage.setItem('agri_sound_enabled', String(this.soundEnabled));
    } catch {}
    if (!this.soundEnabled) {
      this.stopAlarm();
    }
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, parseFloat(vol)));
    try {
      localStorage.setItem('agri_sound_volume', String(this.volume));
    } catch {}
  }

  playChime(type = 'default') {
    if (!this.soundEnabled || this.volume <= 0) return;

    try {
      const ctx = this.getAudioContext();
      if (!ctx) return;
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;
      const frequencies = type === 'alert'
        ? [880.00, 1174.66, 1318.51] // A5 -> D6 -> E6
        : [739.99, 932.33, 1108.73]; // Peaceful Farm Chime

      frequencies.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.12);

        gain.gain.setValueAtTime(0, now + idx * 0.12);
        gain.gain.linearRampToValueAtTime(this.volume * 0.65, now + idx * 0.12 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.48);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 0.5);
      });
    } catch (err) {
      // Audio autoplay policy or hardware limitation
    }
  }

  /**
   * Loud, lengthy, multi-cycle agricultural task alarm.
   * Rings continuously in repeated high-clarity bell chord cycles until stopAlarm() is called.
   * Auto-stops after 60 seconds as safety cutoff.
   */
  playAlarm(loop = true) {
    if (!this.soundEnabled || this.volume <= 0) return;

    // Stop any existing alarm before starting new
    this.stopAlarm();
    this.isAlarmActive = true;

    const playOneCycle = () => {
      if (!this.isAlarmActive) return;
      try {
        const ctx = this.getAudioContext();
        if (!ctx) return;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }

        const startTime = ctx.currentTime;
        const activeNodes = [];
        // 4 distinct loud ring bursts across ~3.2 seconds
        const pulses = [0, 0.85, 1.7, 2.55];

        pulses.forEach((pulseStart) => {
          // Harmonious agricultural bell chord progression:
          // 1046.5Hz (C6), 1318.5Hz (E6), 1567.9Hz (G6)
          const notes = [
            { freq: 1046.50, delay: 0.00, dur: 0.38, type: 'triangle' },
            { freq: 1318.51, delay: 0.11, dur: 0.42, type: 'sine' },
            { freq: 1567.98, delay: 0.22, dur: 0.48, type: 'sine' },
          ];

          notes.forEach(({ freq, delay, dur, type }) => {
            const t0 = startTime + pulseStart + delay;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();

            osc.type = type;
            osc.frequency.setValueAtTime(freq, t0);

            // Bright bell envelope with strong attack and clear ringing decay
            const peakVol = Math.min(1.0, this.volume * 0.95);
            gain.gain.setValueAtTime(0, t0);
            gain.gain.linearRampToValueAtTime(peakVol, t0 + 0.025);
            gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);

            osc.connect(gain);
            gain.connect(ctx.destination);

            osc.start(t0);
            osc.stop(t0 + dur);
            activeNodes.push({ osc, gain });
          });
        });

        this.currentAlarmNodes = activeNodes;
      } catch (err) {
        // Device limitation
      }
    };

    // Play first burst immediately
    playOneCycle();

    if (loop) {
      // Repeat cycle every 3.4 seconds for continuous, sustained ringing
      this.alarmInterval = setInterval(() => {
        if (!this.isAlarmActive) {
          if (this.alarmInterval) clearInterval(this.alarmInterval);
          return;
        }
        playOneCycle();
      }, 3400);

      // Auto-stop safety after 60 seconds
      this.alarmSafetyTimeout = setTimeout(() => {
        this.stopAlarm();
      }, 60000);
    }
  }

  stopAlarm() {
    this.isAlarmActive = false;
    if (this.alarmInterval) {
      clearInterval(this.alarmInterval);
      this.alarmInterval = null;
    }
    if (this.alarmSafetyTimeout) {
      clearTimeout(this.alarmSafetyTimeout);
      this.alarmSafetyTimeout = null;
    }
    if (this.currentAlarmNodes && this.currentAlarmNodes.length > 0) {
      this.currentAlarmNodes.forEach(({ osc, gain }) => {
        try {
          if (gain && gain.gain) gain.gain.setValueAtTime(0, 0);
          if (osc && osc.stop) osc.stop();
        } catch {}
      });
      this.currentAlarmNodes = [];
    }
  }

  isAlarmPlaying() {
    return Boolean(this.isAlarmActive);
  }
}

export const notificationSound = new NotificationAudioPlayer();

// Auto-unlock Web Audio on user gesture anywhere in Agri Mitra
if (typeof window !== 'undefined') {
  const unlockEvents = ['click', 'touchstart', 'keydown'];
  const handleUnlock = () => {
    notificationSound.unlock();
  };
  unlockEvents.forEach((evt) => {
    window.addEventListener(evt, handleUnlock, { passive: true });
  });
}
