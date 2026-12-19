// Engine, wind and warning sounds synthesised with WebAudio: no audio files, no network.
// The engine's pitch tracks throttle and speed; wind rises with airspeed; a beep sounds
// on stall, a thump on damage. The context starts on the first user gesture (browser policy).

export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let windGain = null;
  let windFilter = null;
  let started = false;

  function ensure() {
    if (ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineGain);
    engineGain.connect(ctx.destination);
    engineOsc.start();
    // Wind: filtered noise
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 400;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    noise.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(ctx.destination);
    noise.start();
  }

  function start() {
    ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume();
    started = true;
  }

  function update(throttle, speed, stall, damage) {
    if (!ctx || !started) return;
    const t = ctx.currentTime;
    const freq = 50 + throttle * 80 + speed * 0.3;
    engineOsc.frequency.setTargetAtTime(freq, t, 0.1);
    engineGain.gain.setTargetAtTime(0.03 + throttle * 0.05, t, 0.1);
    windGain.gain.setTargetAtTime(Math.min(0.08, speed * 0.0008), t, 0.2);
    windFilter.frequency.setTargetAtTime(300 + speed * 8, t, 0.2);
  }

  function beep(freq, duration, volume) {
    if (!ctx || !started) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = freq;
    osc.type = 'square';
    gain.gain.setValueAtTime(volume, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  return {
    start,
    update,
    stall() { beep(880, 0.15, 0.08); },
    hit() { beep(120, 0.2, 0.12); },
    ring() { beep(1320, 0.12, 0.06); },
    fire() { beep(200, 0.08, 0.05); },
    flare() { beep(540, 0.12, 0.07); setTimeout(() => beep(960, 0.28, 0.06), 110); },
    win() { beep(660, 0.15, 0.08); setTimeout(() => beep(880, 0.15, 0.08), 160); setTimeout(() => beep(1320, 0.3, 0.08), 320); },
    crash() { beep(80, 0.5, 0.15); },
  };
}
