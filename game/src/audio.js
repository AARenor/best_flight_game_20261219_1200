// Procedural turbines, wind and radio tones: no audio assets or requests.
export function createAudio() {
  let context = null;
  let turbine = null;
  let turbineGain = null;
  let windGain = null;
  let filter = null;
  function start() {
    if (!context) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      context = new Audio();
      turbine = context.createOscillator();
      turbine.type = 'sawtooth';
      turbineGain = context.createGain();
      turbineGain.gain.value = 0;
      turbine.connect(turbineGain).connect(context.destination);
      turbine.start();
      const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const samples = buffer.getChannelData(0);
      for (let i = 0; i < samples.length; i += 1) samples[i] = Math.random() * 2 - 1;
      const wind = context.createBufferSource();
      wind.buffer = buffer;
      wind.loop = true;
      filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      windGain = context.createGain();
      windGain.gain.value = 0;
      wind.connect(filter).connect(windGain).connect(context.destination);
      wind.start();
    }
    if (context.state === 'suspended') context.resume();
  }
  function tone(frequency, duration, level, type = 'sine') {
    if (!context) return;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, context.currentTime);
    gain.gain.setValueAtTime(level, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + duration);
  }
  return {
    start,
    update(throttle, speed, active) {
      if (!context) return;
      const t = context.currentTime;
      turbine.frequency.setTargetAtTime(40 + throttle * 75 + speed * 0.19, t, 0.12);
      turbineGain.gain.setTargetAtTime(active ? 0.014 + throttle * 0.025 : 0, t, 0.12);
      windGain.gain.setTargetAtTime(active ? Math.min(0.045, speed * 0.0003) : 0, t, 0.2);
      filter.frequency.setTargetAtTime(220 + speed * 6, t, 0.2);
    },
    fire() { tone(170, 0.1, 0.045, 'square'); },
    gate() { tone(740, 0.17, 0.055, 'triangle'); setTimeout(() => tone(1110, 0.2, 0.045, 'triangle'), 100); },
    hit() { tone(95, 0.28, 0.1, 'sawtooth'); },
    decoy() { tone(380, 0.3, 0.045, 'triangle'); },
    win() { tone(520, 0.2, 0.05, 'triangle'); setTimeout(() => tone(780, 0.35, 0.05, 'triangle'), 180); },
    crash() { tone(55, 0.6, 0.12, 'sawtooth'); },
  };
}
