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

    // Load sound & music preferences from localStorage
    const savedSound = localStorage.getItem("advent_sound_enabled");
    if (savedSound !== null) {
      this.soundEnabled = savedSound === "true";
    }
    const savedMusic = localStorage.getItem("advent_music_enabled");
    this.musicAutoStart = savedMusic === null ? true : savedMusic === "true";
    this.currentTrackIndex = 0;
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

  // Toggle Background New Year Music
  toggleMusic() {
    if (this.musicPlaying) {
      this.stopMusic();
      localStorage.setItem("advent_music_enabled", "false");
      this.musicAutoStart = false;
      return false;
    } else {
      localStorage.setItem("advent_music_enabled", "true");
      this.musicAutoStart = true;
      this.startMusic();
      return true;
    }
  }

  tryAutoStartMusic() {
    if (this.musicAutoStart && this.soundEnabled && !this.musicPlaying) {
      this.startMusic();
      return true;
    }
    return this.musicPlaying;
  }

  startMusic() {
    this.initContext();
    if (!this.ctx) return;
    if (this.musicPlaying) return;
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

    // Festive New Year Playlist: Shchedryk (Carol of the Bells) + Jingle Bells + We Wish You a Merry Christmas
    const tracks = [
      // 1. Щедрик (Carol of the Bells)
      [
        { f: 493.88, b: 164.81, d: 240 }, { f: 466.16, b: 0, d: 120 }, { f: 493.88, b: 0, d: 120 }, { f: 392.00, b: 196.00, d: 240 },
        { f: 493.88, b: 164.81, d: 240 }, { f: 466.16, b: 0, d: 120 }, { f: 493.88, b: 0, d: 120 }, { f: 392.00, b: 196.00, d: 240 },
        { f: 493.88, b: 146.83, d: 240 }, { f: 466.16, b: 0, d: 120 }, { f: 493.88, b: 0, d: 120 }, { f: 392.00, b: 196.00, d: 240 },
        { f: 493.88, b: 130.81, d: 240 }, { f: 466.16, b: 0, d: 120 }, { f: 493.88, b: 0, d: 120 }, { f: 392.00, b: 196.00, d: 240 },
        { f: 659.25, b: 164.81, d: 240 }, { f: 587.33, b: 0, d: 120 }, { f: 659.25, b: 0, d: 120 }, { f: 493.88, b: 196.00, d: 240 },
        { f: 659.25, b: 146.83, d: 240 }, { f: 587.33, b: 0, d: 120 }, { f: 659.25, b: 0, d: 120 }, { f: 493.88, b: 196.00, d: 240 },
        { f: 783.99, b: 130.81, d: 240 }, { f: 739.99, b: 0, d: 120 }, { f: 659.25, b: 0, d: 120 }, { f: 587.33, b: 146.83, d: 240 },
        { f: 659.25, b: 164.81, d: 240 }, { f: 587.33, b: 0, d: 120 }, { f: 493.88, b: 0, d: 120 }, { f: 392.00, b: 164.81, d: 420 }
      ],
      // 2. Jingle Bells
      [
        { f: 659.25, b: 261.63, d: 240 }, { f: 659.25, b: 0, d: 240 }, { f: 659.25, b: 196.00, d: 460 },
        { f: 659.25, b: 261.63, d: 240 }, { f: 659.25, b: 0, d: 240 }, { f: 659.25, b: 196.00, d: 460 },
        { f: 659.25, b: 261.63, d: 240 }, { f: 783.99, b: 0, d: 240 }, { f: 523.25, b: 196.00, d: 340 }, { f: 587.33, b: 0, d: 140 },
        { f: 659.25, b: 261.63, d: 760 },
        { f: 698.46, b: 174.61, d: 240 }, { f: 698.46, b: 0, d: 240 }, { f: 698.46, b: 220.00, d: 340 }, { f: 698.46, b: 0, d: 140 },
        { f: 698.46, b: 261.63, d: 240 }, { f: 659.25, b: 0, d: 240 }, { f: 659.25, b: 196.00, d: 240 }, { f: 659.25, b: 0, d: 240 },
        { f: 659.25, b: 196.00, d: 240 }, { f: 587.33, b: 0, d: 240 }, { f: 587.33, b: 146.83, d: 240 }, { f: 659.25, b: 0, d: 240 },
        { f: 587.33, b: 196.00, d: 460 }, { f: 783.99, b: 196.00, d: 480 }
      ],
      // 3. We Wish You a Merry Christmas
      [
        { f: 392.00, b: 196.00, d: 280 }, { f: 523.25, b: 261.63, d: 280 }, { f: 523.25, b: 0, d: 140 }, { f: 587.33, b: 0, d: 140 }, { f: 523.25, b: 0, d: 140 }, { f: 493.88, b: 0, d: 140 },
        { f: 440.00, b: 220.00, d: 280 }, { f: 440.00, b: 0, d: 280 }, { f: 440.00, b: 174.61, d: 280 },
        { f: 587.33, b: 146.83, d: 280 }, { f: 587.33, b: 0, d: 140 }, { f: 659.25, b: 0, d: 140 }, { f: 587.33, b: 0, d: 140 }, { f: 523.25, b: 0, d: 140 },
        { f: 493.88, b: 196.00, d: 280 }, { f: 392.00, b: 0, d: 280 }, { f: 392.00, b: 196.00, d: 280 },
        { f: 659.25, b: 261.63, d: 280 }, { f: 659.25, b: 0, d: 140 }, { f: 698.46, b: 0, d: 140 }, { f: 659.25, b: 0, d: 140 }, { f: 587.33, b: 0, d: 140 },
        { f: 523.25, b: 220.00, d: 280 }, { f: 440.00, b: 0, d: 280 }, { f: 392.00, b: 174.61, d: 140 }, { f: 392.00, b: 0, d: 140 },
        { f: 440.00, b: 146.83, d: 280 }, { f: 587.33, b: 196.00, d: 280 }, { f: 493.88, b: 0, d: 280 },
        { f: 523.25, b: 261.63, d: 620 }
      ]
    ];

    const track = tracks[this.currentTrackIndex];
    const note = track[this.currentNoteIndex];
    const now = this.ctx.currentTime;
    const durSec = note.d / 1000;

    // Lead celesta / music-box tone (sine + soft harmonic overtone)
    const osc = this.ctx.createOscillator();
    const oscHarm = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    const gainHarm = this.ctx.createGain();

    osc.type = "triangle";
    osc.frequency.setValueAtTime(note.f, now);
    oscHarm.type = "sine";
    oscHarm.frequency.setValueAtTime(note.f * 2, now);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.075, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durSec * 1.15);

    gainHarm.gain.setValueAtTime(0.001, now);
    gainHarm.gain.linearRampToValueAtTime(0.02, now + 0.015);
    gainHarm.gain.exponentialRampToValueAtTime(0.0001, now + durSec * 0.7);

    osc.connect(gain);
    oscHarm.connect(gainHarm);
    gain.connect(this.ctx.destination);
    gainHarm.connect(this.ctx.destination);

    osc.start(now);
    oscHarm.start(now);
    osc.stop(now + durSec * 1.2);
    oscHarm.stop(now + durSec * 0.8);

    // Warm soft bass accompaniment on downbeats
    if (note.b && note.b > 0) {
      const bassOsc = this.ctx.createOscillator();
      const bassGain = this.ctx.createGain();
      bassOsc.type = "sine";
      bassOsc.frequency.setValueAtTime(note.b, now);
      bassGain.gain.setValueAtTime(0.001, now);
      bassGain.gain.linearRampToValueAtTime(0.045, now + 0.03);
      bassGain.gain.exponentialRampToValueAtTime(0.0001, now + durSec * 1.6);
      bassOsc.connect(bassGain);
      bassGain.connect(this.ctx.destination);
      bassOsc.start(now);
      bassOsc.stop(now + durSec * 1.65);
    }

    this.currentNoteIndex++;
    if (this.currentNoteIndex >= track.length) {
      this.currentNoteIndex = 0;
      this.currentTrackIndex = (this.currentTrackIndex + 1) % tracks.length;
    }

    this.musicTimer = setTimeout(() => {
      this.playNextJingleNote();
    }, note.d + 25);
  }
}

window.holidayAudio = new HolidayAudio();
