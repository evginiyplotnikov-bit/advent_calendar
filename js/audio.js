/**
 * Holiday Audio Engine — 6-Л «Майбутні зірочки» Advent Calendar 2026
 * Rich Christmas music via Web Audio API (no external files needed).
 * Tracks: Щедрик · Jingle Bells · O Christmas Tree · Silent Night
 */

class HolidayAudio {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    this.reverbNode = null;

    this.soundEnabled = true;
    this.musicEnabled = false;
    this.musicPlaying = false;
    this.musicTimer = null;
    this.currentNoteIndex = 0;
    this.currentTrackIndex = 0;

    const savedSound = localStorage.getItem('advent_sound_enabled');
    if (savedSound !== null) this.soundEnabled = savedSound === 'true';

    const savedMusic = localStorage.getItem('advent_music_enabled');
    this.musicAutoStart = savedMusic === null ? true : savedMusic === 'true';
  }

  // ─── Context & Routing ──────────────────────────────────────────────────────

  initContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();

      // Master gain
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.72;
      this.masterGain.connect(this.ctx.destination);

      // Simple convolution reverb (all-pass approximation via delay)
      this._buildReverb();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  _buildReverb() {
    // Simple 3-tap delay reverb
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

  // ─── Music Toggle ───────────────────────────────────────────────────────────

  toggleMusic() {
    this.initContext(); if (!this.ctx) return false;
    if (this.musicPlaying) {
      this.stopMusic();
    } else {
      this.startMusic();
    }
    localStorage.setItem('advent_music_enabled', this.musicPlaying.toString());
    return this.musicPlaying;
  }

  toggleSound() {
    this.soundEnabled = !this.soundEnabled;
    localStorage.setItem('advent_sound_enabled', this.soundEnabled);
    if (!this.soundEnabled && this.musicPlaying) this.stopMusic();
    return this.soundEnabled;
  }

  startMusic() {
    if (this.musicPlaying) return;
    this.initContext(); if (!this.ctx) return;
    this.musicPlaying = true;
    this.currentNoteIndex = 0;
    this._scheduleNote();
  }

  stopMusic() {
    this.musicPlaying = false;
    if (this.musicTimer) { clearTimeout(this.musicTimer); this.musicTimer = null; }
  }

  autoStartIfNeeded() {
    if (this.musicAutoStart && !this.musicPlaying) this.startMusic();
  }

  // ─── Music Engine ───────────────────────────────────────────────────────────

  _scheduleNote() {
    if (!this.musicPlaying || !this.ctx) return;
    if (this.ctx.state === 'suspended') { this.ctx.resume(); }

    const tracks = this._getTracks();
    const track = tracks[this.currentTrackIndex % tracks.length];
    const note = track[this.currentNoteIndex % track.length];
    const now = this.ctx.currentTime;
    const durSec = note.d / 1000;
    const dest = this.reverbNode || this.masterGain || this.ctx.destination;

    // ── Lead voice: warm celesta/bells tone ─────────────────────────────────
    this._playNote(note.f, 'triangle', 0.08, durSec * 1.1, 0, dest, now);
    // Harmonic overtone (one octave up, softer)
    this._playNote(note.f * 2, 'sine', 0.022, durSec * 0.65, 0, dest, now);
    // Slight detune for chorus warmth
    this._playNote(note.f * 1.003, 'sine', 0.03, durSec * 0.9, 0, dest, now);

    // ── Bass / accompaniment ─────────────────────────────────────────────────
    if (note.b && note.b > 0) {
      this._playNote(note.b,     'sine', 0.055, durSec * 1.5, 0, dest, now);
      this._playNote(note.b * 2, 'triangle', 0.018, durSec * 1.0, 0, dest, now);
    }

    // ── Optional chord sparkle on accents ────────────────────────────────────
    if (note.chord) {
      note.chord.forEach((cf, ci) => {
        this._playNote(cf, 'sine', 0.025, durSec * 0.7, ci * 0.01, dest, now);
      });
    }

    // Advance index
    this.currentNoteIndex++;
    if (this.currentNoteIndex >= track.length) {
      this.currentNoteIndex = 0;
      this.currentTrackIndex = (this.currentTrackIndex + 1) % tracks.length;
    }

    this.musicTimer = setTimeout(() => this._scheduleNote(), note.d + 20);
  }

  _playNote(freq, type, vol, durSec, startDelay, dest, ctxNow) {
    if (!freq || freq <= 0) return;
    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = ctxNow + startDelay;
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(vol, t + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + durSec);
      osc.connect(gain);
      gain.connect(dest);
      osc.start(t);
      osc.stop(t + durSec + 0.02);
    } catch (e) {}
  }

  // ─── Track Data ─────────────────────────────────────────────────────────────
  // Format: { f: melody Hz, b: bass Hz, d: duration ms, chord: [Hz,...] optional }
  // Tempos are approx 76-90 BPM for a cozy feeling

  _getTracks() {
    const C4=261.63, D4=293.66, E4=329.63, F4=349.23, G4=392.00,
          A4=440.00, B4=493.88, C5=523.25, D5=587.33, E5=659.25,
          F5=698.46, G5=783.99, A5=880.00, B5=987.77, C6=1046.50,
          D6=1174.66, E6=1318.51;

    // ── 1. Щедрик (Carol of the Bells) ──────────────────────────────────────
    const shchedryk = [
      // Вступ — чотири ноти мотив
      {f:A5,b:A4,d:150},{f:G5,b:0,d:150},{f:A5,b:0,d:150},{f:E5,b:A4,d:300},
      {f:A5,b:A4,d:150},{f:G5,b:0,d:150},{f:A5,b:0,d:150},{f:E5,b:A4,d:300},
      {f:A5,b:C5,d:150},{f:B5,b:0,d:150},{f:C6,b:0,d:150},{f:B5,b:C5,d:150},
      {f:A5,b:0,d:150},{f:G5,b:0,d:150},{f:A5,b:A4,d:300},

      {f:F5,b:F4,d:150},{f:E5,b:0,d:150},{f:F5,b:0,d:150},{f:D5,b:F4,d:300},
      {f:F5,b:F4,d:150},{f:E5,b:0,d:150},{f:F5,b:0,d:150},{f:D5,b:F4,d:300},
      {f:F5,b:F4,d:150},{f:G5,b:0,d:150},{f:A5,b:0,d:150},{f:G5,b:F4,d:150},
      {f:F5,b:0,d:150},{f:E5,b:0,d:150},{f:F5,b:F4,d:300},

      {f:E5,b:A4,d:150},{f:D5,b:0,d:150},{f:E5,b:0,d:150},{f:C5,b:A4,d:300},
      {f:E5,b:A4,d:150},{f:D5,b:0,d:150},{f:E5,b:0,d:150},{f:C5,b:A4,d:300},
      {f:G5,b:E4,d:150},{f:A5,b:0,d:150},{f:B5,b:0,d:150},{f:A5,b:E4,d:150},
      {f:G5,b:0,d:150},{f:F5,b:0,d:150},{f:E5,b:A4,d:300},

      // Повтор головного мотиву
      {f:A5,b:A4,d:150},{f:G5,b:0,d:150},{f:A5,b:0,d:150},{f:E5,b:A4,d:300},
      {f:A5,b:A4,d:150},{f:G5,b:0,d:150},{f:A5,b:0,d:150},{f:E5,b:A4,d:600},
    ];

    // ── 2. Jingle Bells (весела та бадьора) ──────────────────────────────────
    const jingle = [
      // "Dashing through the snow..."
      {f:E5,b:C4,d:240},{f:E5,b:0,d:240},{f:E5,b:C4,d:480},
      {f:E5,b:C4,d:240},{f:E5,b:0,d:240},{f:E5,b:C4,d:480},
      {f:E5,b:G4,d:240},{f:G5,b:0,d:240},{f:C5,b:C4,d:360},{f:D5,b:0,d:120},
      {f:E5,b:C4,d:960},

      {f:F5,b:F4,d:240},{f:F5,b:0,d:240},{f:F5,b:F4,d:360},{f:F5,b:0,d:120},
      {f:F5,b:C4,d:240},{f:E5,b:0,d:240},{f:E5,b:C4,d:240},{f:E5,b:0,d:240},
      {f:E5,b:G4,d:240},{f:D5,b:0,d:240},{f:D5,b:G4,d:240},{f:E5,b:0,d:240},
      {f:D5,b:G4,d:480},{f:G5,b:G4,d:480},

      // Приспів "Jingle bells, jingle bells..."
      {f:E5,b:C4,d:240},{f:E5,b:0,d:240},{f:E5,b:C4,d:480},
      {f:E5,b:C4,d:240},{f:E5,b:0,d:240},{f:E5,b:C4,d:480},
      {f:E5,b:G4,d:240},{f:G5,b:0,d:240},{f:C5,b:C4,d:360},{f:D5,b:0,d:120},
      {f:E5,b:C4,d:960},

      {f:F5,b:F4,d:240},{f:F5,b:0,d:240},{f:F5,b:F4,d:240},{f:F5,b:0,d:240},
      {f:F5,b:C4,d:240},{f:E5,b:0,d:240},{f:E5,b:C4,d:240},{f:E5,b:0,d:240},
      {f:G5,b:G4,d:240},{f:G5,b:0,d:240},{f:F5,b:F4,d:240},{f:D5,b:0,d:240},
      {f:C5,b:C4,d:960},
    ];

    // ── 3. O Christmas Tree (O Tannenbaum) ───────────────────────────────────
    const oTree = [
      {f:G4,b:C4,d:280},
      {f:C5,b:C4,d:280},{f:C5,b:0,d:140},{f:D5,b:0,d:140},{f:C5,b:C4,d:280},{f:B4,b:0,d:280},
      {f:A4,b:F4,d:280},{f:A4,b:0,d:140},{f:B4,b:0,d:140},{f:A4,b:F4,d:280},{f:G4,b:0,d:280},
      {f:G4,b:C4,d:420},{f:E5,b:0,d:140},{f:E5,b:C4,d:280},

      {f:F5,b:F4,d:280},{f:F5,b:0,d:140},{f:G5,b:0,d:140},{f:F5,b:F4,d:280},{f:E5,b:0,d:280},
      {f:D5,b:G4,d:280},{f:D5,b:0,d:140},{f:E5,b:0,d:140},{f:D5,b:G4,d:280},{f:C5,b:0,d:280},
      {f:C5,b:C4,d:420},{f:G4,b:0,d:140},{f:G4,b:C4,d:280},

      {f:A4,b:F4,d:280},{f:A4,b:0,d:280},{f:D5,b:F4,d:560},
      {f:B4,b:G4,d:280},{f:B4,b:0,d:280},{f:E5,b:G4,d:560},
      {f:C5,b:C4,d:280},{f:C5,b:0,d:140},{f:D5,b:0,d:140},{f:C5,b:C4,d:280},{f:B4,b:0,d:280},
      {f:A4,b:F4,d:560},{f:G4,b:C4,d:560},

      {f:F5,b:F4,d:280},{f:F5,b:0,d:140},{f:G5,b:0,d:140},{f:F5,b:F4,d:280},{f:E5,b:0,d:280},
      {f:D5,b:G4,d:280},{f:D5,b:0,d:140},{f:E5,b:0,d:140},{f:D5,b:G4,d:280},{f:C5,b:0,d:280},
      {f:C5,b:C4,d:840},
    ];

    // ── 4. Silent Night (Тиха ніч) ───────────────────────────────────────────
    const silentNight = [
      // "Silent night, holy night..."
      {f:G4,b:C4,d:400},{f:A4,b:0,d:200},{f:G4,b:C4,d:600},
      {f:E4,b:C4,d:800},

      {f:G4,b:F4,d:400},{f:A4,b:0,d:200},{f:G4,b:F4,d:600},
      {f:E4,b:F4,d:800},

      {f:D5,b:G4,d:400},{f:D5,b:0,d:200},{f:B4,b:G4,d:800},

      {f:C5,b:C4,d:400},{f:C5,b:0,d:200},{f:G4,b:C4,d:800},

      {f:A4,b:F4,d:400},{f:A4,b:0,d:200},{f:C5,b:F4,d:400},{f:B4,b:0,d:200},{f:A4,b:F4,d:400},
      {f:G4,b:C4,d:400},{f:A4,b:0,d:200},{f:G4,b:C4,d:400},{f:E4,b:C4,d:800},

      {f:A4,b:F4,d:400},{f:A4,b:0,d:200},{f:C5,b:F4,d:400},{f:B4,b:0,d:200},{f:A4,b:F4,d:400},
      {f:G4,b:C4,d:400},{f:A4,b:0,d:200},{f:G4,b:C4,d:400},{f:E4,b:C4,d:800},

      {f:D5,b:G4,d:400},{f:D5,b:0,d:200},{f:F5,b:G4,d:600},{f:D5,b:G4,d:400},
      {f:B4,b:G4,d:800},

      {f:C5,b:C4,d:400},{f:C5,b:0,d:200},{f:E5,b:C4,d:600},{f:C5,b:C4,d:400},
      {f:G4,b:C4,d:800},

      {f:E5,b:F4,d:600},{f:C5,b:0,d:400},{f:B4,b:F4,d:400},{f:G4,b:C4,d:400},
      {f:D5,b:G4,d:800},

      {f:C5,b:C4,d:800},{f:G4,b:0,d:400},{f:E4,b:C4,d:400},
      {f:G4,b:C4,d:400},{f:F4,b:0,d:200},{f:E4,b:C4,d:400},
      {f:C4,b:C4,d:1200},
    ];

    return [shchedryk, jingle, oTree, silentNight];
  }
}

window.holidayAudio = new HolidayAudio();
