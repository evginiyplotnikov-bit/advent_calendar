/**
 * Web Audio API Synthesizer for Holiday Sounds & Jingle Bells Music
 * Zero external audio files required - works offline & in any browser!
 */

class HolidayAudio {
  constructor() {
    this.ctx = null;
    this.soundEnabled = true;
    this.musicEnabled = false;
    this.musicPlaying = false;
    this.musicTimer = null;
    this.currentNoteIndex = 0;

    // Load sound settings from localStorage
    const savedSound = localStorage.getItem("advent_sound_enabled");
    if (savedSound !== null) {
      this.soundEnabled = savedSound === "true";
    }
  }

  initContext() {
    if (!this.ctx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) {
        this.ctx = new AudioContext();
      }
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  toggleSound() {
    this.soundEnabled = !this.soundEnabled;
    localStorage.setItem("advent_sound_enabled", this.soundEnabled);
    if (!this.soundEnabled && this.musicPlaying) {
      this.stopMusic();
    }
    return this.soundEnabled;
  }

  // Soft click / hover pop
  playPop() {
    if (!this.soundEnabled) return;
    this.initContext();
    if (!this.ctx) return;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const now = this.ctx.currentTime;

    osc.type = "sine";
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);

    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + 0.08);
  }

  // Magic holiday chime when opening a gift box
  playGiftOpen() {
    if (!this.soundEnabled) return;
    this.initContext();
    if (!this.ctx) return;

    const notes = [523.25, 659.25, 783.99, 1046.50, 1318.51]; // C5, E5, G5, C6, E6
    const now = this.ctx.currentTime;

    notes.forEach((freq, index) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const noteTime = now + index * 0.07;

      osc.type = "triangle";
      osc.frequency.setValueAtTime(freq, noteTime);

      gain.gain.setValueAtTime(0.001, noteTime);
      gain.gain.linearRampToValueAtTime(0.18, noteTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, noteTime + 0.45);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(noteTime);
      osc.stop(noteTime + 0.46);
    });
  }

  // Success celebration chime
  playSuccess() {
    if (!this.soundEnabled) return;
    this.initContext();
    if (!this.ctx) return;

    const chords = [
      { f: 587.33, t: 0.0 }, // D5
      { f: 739.99, t: 0.1 }, // F#5
      { f: 880.00, t: 0.2 }, // A5
      { f: 1174.66, t: 0.3 } // D6
    ];

    const now = this.ctx.currentTime;
    chords.forEach(c => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(c.f, now + c.t);

      gain.gain.setValueAtTime(0.001, now + c.t);
      gain.gain.linearRampToValueAtTime(0.2, now + c.t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + c.t + 0.6);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(now + c.t);
      osc.stop(now + c.t + 0.65);
    });
  }

  // Achievement Fanfare
  playFanfare() {
    if (!this.soundEnabled) return;
    this.initContext();
    if (!this.ctx) return;

    const fanfareNotes = [
      { f: 523.25, dur: 0.15, wait: 0.0 }, // C5
      { f: 523.25, dur: 0.15, wait: 0.16 }, // C5
      { f: 523.25, dur: 0.15, wait: 0.32 }, // C5
      { f: 659.25, dur: 0.3, wait: 0.48 }, // E5
      { f: 587.33, dur: 0.15, wait: 0.8 }, // D5
      { f: 783.99, dur: 0.5, wait: 0.98 }  // G5
    ];

    const now = this.ctx.currentTime;
    fanfareNotes.forEach(n => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const t = now + n.wait;

      osc.type = "triangle";
      osc.frequency.setValueAtTime(n.f, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.22, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t + n.dur);

      osc.connect(gain);
      gain.connect(this.ctx.destination);

      osc.start(t);
      osc.stop(t + n.dur + 0.05);
    });
  }

  // Toggle Background Jingle Bells Melody
  toggleMusic() {
    if (this.musicPlaying) {
      this.stopMusic();
      return false;
    } else {
      this.startMusic();
      return true;
    }
  }

  startMusic() {
    this.initContext();
    if (!this.ctx) return;
    this.musicPlaying = true;
    this.musicEnabled = true;
    this.playNextJingleNote();
  }

  stopMusic() {
    this.musicPlaying = false;
    this.musicEnabled = false;
    if (this.musicTimer) {
      clearTimeout(this.musicTimer);
      this.musicTimer = null;
    }
  }

  playNextJingleNote() {
    if (!this.musicPlaying || !this.soundEnabled) {
      this.musicPlaying = false;
      return;
    }

    // Classic Jingle Bells Melody notes (E5, G5, C5, D5, etc.) and beat durations (in ms)
    const melody = [
      { f: 659.25, d: 250 }, { f: 659.25, d: 250 }, { f: 659.25, d: 500 }, // Jingle bells
      { f: 659.25, d: 250 }, { f: 659.25, d: 250 }, { f: 659.25, d: 500 }, // Jingle bells
      { f: 659.25, d: 250 }, { f: 783.99, d: 250 }, { f: 523.25, d: 350 }, { f: 587.33, d: 150 }, // Jingle all the
      { f: 659.25, d: 800 }, // way!
      { f: 698.46, d: 250 }, { f: 698.46, d: 250 }, { f: 698.46, d: 350 }, { f: 698.46, d: 150 }, // Oh what fun it
      { f: 698.46, d: 250 }, { f: 659.25, d: 250 }, { f: 659.25, d: 250 }, { f: 659.25, d: 250 }, // is to ride in a
      { f: 659.25, d: 250 }, { f: 587.33, d: 250 }, { f: 587.33, d: 250 }, { f: 659.25, d: 250 }, // one horse open
      { f: 587.33, d: 500 }, { f: 783.99, d: 500 } // sleigh!
    ];

    const note = melody[this.currentNoteIndex];
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    // Use gentle bell-like organ timbre
    osc.type = "sine";
    osc.frequency.setValueAtTime(note.f, now);

    const durSec = note.d / 1000;
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.09, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durSec * 0.95);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + durSec);

    this.currentNoteIndex = (this.currentNoteIndex + 1) % melody.length;
    this.musicTimer = setTimeout(() => {
      this.playNextJingleNote();
    }, note.d + 30);
  }
}

window.holidayAudio = new HolidayAudio();
