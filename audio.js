window.MC = window.MC || {};

MC.Audio = {
  ctx: null,
  stations: ["SYNTHWAVE FM", "WEST COAST BEATS", "CYBER PULSE RADIO", "RADIO OFF"],
  stationIdx: 0,
  beatTimer: 0,
  step: 0,

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  },

  cycleRadio() {
    this.ensureContext();
    this.stationIdx = (this.stationIdx + 1) % this.stations.length;
    return this.stations[this.stationIdx];
  },

  getCurrentStation() {
    return this.stations[this.stationIdx];
  },

  playTone(freq, duration, type, volume) {
    this.ensureContext();
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(volume || 0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  },

  playShot(weaponId) {
    this.ensureContext();
    if (!this.ctx) return;
    if (weaponId === "baton") {
      this.playTone(190, 0.08, "triangle", 0.2);
    } else if (weaponId === "plasma" || weaponId === "railgun") {
      this.playTone(920, 0.14, "sawtooth", 0.16);
      this.playTone(340, 0.18, "sine", 0.18);
    } else if (weaponId === "rpg") {
      this.playTone(130, 0.32, "sawtooth", 0.25);
    } else if (weaponId === "shotgun") {
      this.playTone(145, 0.18, "square", 0.24);
    } else {
      this.playTone(260, 0.09, "square", 0.16);
    }
  },

  playExplosion() {
    this.ensureContext();
    if (!this.ctx) return;
    this.playTone(75, 0.45, "sawtooth", 0.32);
    this.playTone(48, 0.55, "square", 0.28);
  },

  updateRadio(dt, inVehicle) {
    if (!inVehicle || this.stationIdx === 3 || !this.ctx) return;
    this.beatTimer -= dt;
    if (this.beatTimer <= 0) {
      this.beatTimer = 0.26;
      const s = this.step % 8;
      this.step++;

      if (this.stationIdx === 0) {
        // Synthwave FM bassline
        const notes = [110, 110, 130.8, 146.8, 164.8, 146.8, 130.8, 98];
        this.playTone(notes[s], 0.18, "sawtooth", 0.045);
      } else if (this.stationIdx === 1) {
        // West Coast Beats
        const notes = [82.4, 0, 98, 110, 82.4, 0, 123.5, 98];
        if (notes[s] > 0) this.playTone(notes[s], 0.2, "triangle", 0.06);
      } else if (this.stationIdx === 2) {
        // Cyber Pulse
        const notes = [146.8, 293.6, 146.8, 220, 174.6, 349.2, 164.8, 329.6];
        this.playTone(notes[s], 0.14, "square", 0.035);
      }
    }
  }
};
