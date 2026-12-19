// Original WebAudio engine, wind and warning cues; no audio files or network.
export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let windGain = null;
  let windFilter = null;
  let started = false;
  function ensure() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    engine.frequency.value = 55;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engine.connect(engineGain).connect(ctx.destination);
    engine.start();
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter).connect(windGain).connect(ctx.destination);
    noise.start();
  }
  function start() {
    ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume();
    started = true;
  }
  function update(throttle, speed, active = true) {
    if (!ctx || !started) return;
    const t = ctx.currentTime;
    const level = active ? 1 : 0;
    engine.frequency.setTargetAtTime(48 + throttle * 88 + speed * 0.25, t, 0.1);
    engineGain.gain.setTargetAtTime(level * (0.025 + throttle * 0.045), t, 0.1);
    windGain.gain.setTargetAtTime(level * Math.min(0.07, speed * 0.00065), t, 0.2);
    windFilter.frequency.setTargetAtTime(280 + speed * 8, t, 0.2);
  }
  function beep(freq, duration, volume, type = 'square') {
    if (!ctx || !started) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }
  return {
    start, update,
    gate() { beep(880, 0.16, 0.07); setTimeout(() => beep(1320, 0.22, 0.06), 100); },
    hit() { beep(105, 0.22, 0.12, 'sawtooth'); },
    fire() { beep(220, 0.07, 0.045); },
    vent() { beep(420, 0.25, 0.05, 'triangle'); },
    win() { beep(660, 0.15, 0.07); setTimeout(() => beep(990, 0.15, 0.07), 150); setTimeout(() => beep(1320, 0.3, 0.07), 300); },
    crash() { beep(70, 0.55, 0.14, 'sawtooth'); },
  };
}
