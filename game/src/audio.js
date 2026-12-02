// Copper Canyon Rush — sound: tiny WebAudio synth, no audio files. An
// engine hum that follows the player's speed, countdown beeps, a lap chime
// and a short finish fanfare. Everything is created lazily on first user
// gesture so browsers allow it.

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 60;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engineOsc.start();
      return true;
    } catch {
      return false;
    }
  }

  function beep(freq, when, dur, type, vol) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, ctx.currentTime + when);
    gain.gain.linearRampToValueAtTime(vol || 0.18, ctx.currentTime + when + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + dur + 0.05);
  }

  return {
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    setMuted(m) {
      muted = m;
      if (engineGain) engineGain.gain.value = 0;
    },
    isMuted() {
      return muted;
    },
    // Call every frame while racing: speed 0..1, offTrack for a rougher note.
    engine(speed01, offTrack, running) {
      if (!ctx || muted) return;
      if (!running || speed01 < 0.02) {
        engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
        return;
      }
      const freq = 55 + speed01 * 165 + (offTrack ? 14 : 0);
      engineOsc.frequency.setTargetAtTime(freq, ctx.currentTime, 0.08);
      engineGain.gain.setTargetAtTime(0.05 + speed01 * 0.05, ctx.currentTime, 0.1);
    },
    countdown(final) {
      if (!ensure()) return;
      beep(final ? 880 : 440, 0, final ? 0.45 : 0.18, 'square', 0.16);
    },
    lapChime() {
      if (!ensure()) return;
      beep(660, 0, 0.12, 'sine', 0.2);
      beep(990, 0.1, 0.2, 'sine', 0.2);
    },
    bump() {
      if (!ensure()) return;
      beep(140, 0, 0.09, 'triangle', 0.22);
    },
    fanfare() {
      if (!ensure()) return;
      const notes = [523, 659, 784, 1047];
      notes.forEach((f, i) => beep(f, i * 0.13, 0.22, 'triangle', 0.2));
    },
  };
}
