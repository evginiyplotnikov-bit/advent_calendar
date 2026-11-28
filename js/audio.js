/**
 * Holiday Audio Engine — 6-Л «Майбутні зірочки» Advent Calendar 2026
 * Plays uploaded background MP3 (audio/bg-music.mp3) + Web Audio API SFX.
 */

class HolidayAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.reverbNode = null;

    this.soundEnabled = true;
    this.musicPlaying = false;
    this.bgAudio = null;

    const savedSound = localStorage.getItem('advent_sound_enabled');
    if (savedSound !== null) this.soundEnabled = savedSound === 'true';

    const savedMusic = localStorage.getItem('advent_music_enabled');
    this.musicAutoStart = savedMusic === null ? true : savedMusic === 'true';

    this._initBgAudio();
  }

  _initBgAudio() {
    try {
      this.bgAudio = new Audio('audio/bg-music.mp3');
      this.bgAudio.loop = true;
      this.bgAudio.volume = 0.35;
      this.bgAudio.preload = 'auto';
    } catch (e) {
      this.bgAudio = null;
    }
  }

  // ─── Context & Routing (SFX) ────────────────────────────────────────────────

  initContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.72;
      this.masterGain.connect(this.ctx.destination);

      this._buildReverb();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  _buildReverb() {
    this.reverbNode = this.ctx.createGain();
    this.reverbNode.gain.value = 1;

    const delays = [0.07, 0.14, 0.22];
    const decays = [0.38, 0.22, 0.12];

    delays.forEach((t, i) => {
      const delay = this.ctx.createDelay(0.5);
      delay.delayTime.value = t;
      const fb = this.ctx.createGain();
      fb.gain.value = decays[i];
      this.reverbNode.connect(delay);
      delay.connect(fb);
      fb.connect(this.masterGain);
    });

    this.reverbNode.connect(this.masterGain);
  }

  // ─── SFX ────────────────────────────────────────────────────────────────────

  playPop() {
    if (!this.soundEnabled) return;
    this.initContext(); if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(900, now + 0.07);
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    osc.connect(gain); gain.connect(this.masterGain || this.ctx.destination);
    osc.start(now); osc.stop(now + 0.08);
  }

  playGiftOpen() {
    if (!this.soundEnabled) return;
    this.initContext(); if (!this.ctx) return;
    const melody = [523.25, 659.25, 783.99, 1046.50, 1318.51];
    const now = this.ctx.currentTime;
    melody.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + i * 0.075;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.2, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      osc.connect(gain); gain.connect(this.reverbNode || this.ctx.destination);
      osc.start(t); osc.stop(t + 0.52);
    });
  }

  playSuccess() {
    if (!this.soundEnabled) return;
    this.initContext(); if (!this.ctx) return;
    [[587.33, 0],[739.99, 0.1],[880, 0.2],[1174.66, 0.32]].forEach(([f, t]) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const now = this.ctx.currentTime + t;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.18, now + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      osc.connect(gain); gain.connect(this.reverbNode || this.ctx.destination);
      osc.start(now); osc.stop(now + 0.65);
    });
  }

  playFanfare() {
    if (!this.soundEnabled) return;
    this.initContext(); if (!this.ctx) return;
    const seq = [
      [523.25,0.14,0],[523.25,0.14,0.16],[523.25,0.14,0.32],
      [659.25,0.28,0.48],[587.33,0.14,0.8],[783.99,0.5,0.98]
    ];
    const now = this.ctx.currentTime;
    seq.forEach(([f, dur, wait]) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + wait;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.22, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(gain); gain.connect(this.reverbNode || this.ctx.destination);
      osc.start(t); osc.stop(t + dur + 0.05);
    });
  }

  // ─── Background Music Controls ──────────────────────────────────────────────

  toggleSound() {
    this.soundEnabled = !this.soundEnabled;
    localStorage.setItem('advent_sound_enabled', this.soundEnabled);
    if (!this.soundEnabled && this.musicPlaying) {
      this.stopMusic();
    }
    return this.soundEnabled;
  }

  toggleMusic() {
    if (this.musicPlaying) {
      this.stopMusic();
      this.musicAutoStart = false;
    } else {
      this.startMusic();
      this.musicAutoStart = true;
    }
    localStorage.setItem('advent_music_enabled', this.musicPlaying.toString());
    return this.musicPlaying;
  }

  startMusic() {
    if (!this.bgAudio) this._initBgAudio();
    if (!this.bgAudio) return false;

    this.musicPlaying = true;
    const playPromise = this.bgAudio.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        // Autoplay blocked by browser until user interacts
        this.musicPlaying = false;
        const musicBtn = document.getElementById('btn-music');
        if (musicBtn) musicBtn.innerHTML = '<span>🎵 Музика: Пауза</span>';
      });
    }
    return true;
  }

  stopMusic() {
    this.musicPlaying = false;
    if (this.bgAudio) {
      this.bgAudio.pause();
    }
  }

  tryAutoStartMusic() {
    if (this.musicAutoStart && this.soundEnabled && !this.musicPlaying) {
      return this.startMusic();
    }
    return this.musicPlaying;
  }

  autoStartIfNeeded() {
    return this.tryAutoStartMusic();
  }
}

window.holidayAudio = new HolidayAudio();
