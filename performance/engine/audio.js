/** Procedural WebAudio effects. AudioContext is created only from enable(),
 * which the UI calls directly from a user gesture. Failure never affects game play. */
export function createAudioSystem() {
  const AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext;
  let context = null;
  let master = null;
  let engine = null;
  let engineHarmonic = null;
  let siren = null;
  let enabled = false;
  let stepDistance = 0;
  let disposed = false;

  function ensureContext() {
    if (disposed || !AudioContextClass) return false;
    try {
      if (!context) {
        context = new AudioContextClass();
        master = context.createGain();
        master.gain.value = 0.62;
        master.connect(context.destination);

        const filter = context.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 560;
        filter.Q.value = 0.7;
        filter.connect(master);
        const engineGain = context.createGain();
        engineGain.gain.value = 0;
        engineGain.connect(filter);
        engine = context.createOscillator();
        engine.type = 'sawtooth';
        engine.frequency.value = 55;
        engine.connect(engineGain);
        engine.start();

        const harmonicGain = context.createGain();
        harmonicGain.gain.value = 0;
        harmonicGain.connect(master);
        engineHarmonic = context.createOscillator();
        engineHarmonic.type = 'triangle';
        engineHarmonic.frequency.value = 110;
        engineHarmonic.connect(harmonicGain);
        engineHarmonic.start();

        const sirenGain = context.createGain();
        sirenGain.gain.value = 0;
        sirenGain.connect(master);
        siren = context.createOscillator();
        siren.type = 'triangle';
        siren.frequency.value = 720;
        siren.connect(sirenGain);
        siren.start();
        engine.gainNode = engineGain;
        engineHarmonic.gainNode = harmonicGain;
        siren.gainNode = sirenGain;
      }
      if (context.state === 'suspended') context.resume().catch(() => {});
      return true;
    } catch (_) {
      return false;
    }
  }

  function setEnabled(value) {
    if (disposed) return false;
    if (!value) {
      enabled = false;
      if (context && master) master.gain.setTargetAtTime(0, context.currentTime, 0.035);
      return true;
    }
    if (!ensureContext()) { enabled = false; return false; }
    enabled = true;
    master.gain.setTargetAtTime(0.62, context.currentTime, 0.04);
    return true;
  }

  function playInteraction() {
    if (!enabled || !context || context.state !== 'running') return;
    try {
      const now = context.currentTime;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(820, now + 0.075);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.11, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      osc.connect(gain); gain.connect(master);
      osc.start(now); osc.stop(now + 0.14);
      osc.onended = () => { try { osc.disconnect(); gain.disconnect(); } catch (_) {} };
    } catch (_) { /* Sound is optional. */ }
  }

  function playFootstep() {
    if (!enabled || !context || context.state !== 'running') return;
    try {
      const now = context.currentTime;
      const osc = context.createOscillator();
      const gain = context.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(68, now + 0.075);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.085);
      osc.connect(gain); gain.connect(master);
      osc.start(now); osc.stop(now + 0.09);
      osc.onended = () => { try { osc.disconnect(); gain.disconnect(); } catch (_) {} };
    } catch (_) { /* Sound is optional. */ }
  }

  function update(dt, state = {}) {
    if (!enabled || !context || context.state !== 'running' || disposed) return;
    const now = context.currentTime;
    const speed = Math.abs(Number(state.vehicleSpeed) || 0);
    const driving = !!state.inVehicle;
    const wanted = Math.max(0, Math.min(3, Number(state.wanted) || 0));
    const throttle = Math.max(0, Math.min(1, Number(state.throttle) || 0));
    const engineLevel = driving ? 0.035 + Math.min(0.12, speed * 0.0024) + throttle * 0.018 : 0;
    engine.gainNode.gain.setTargetAtTime(engineLevel, now, 0.09);
    engineHarmonic.gainNode.gain.setTargetAtTime(driving ? engineLevel * 0.38 : 0, now, 0.11);
    const rpm = 48 + Math.min(110, speed * 2.15) + throttle * 12;
    engine.frequency.setTargetAtTime(rpm, now, 0.08);
    engineHarmonic.frequency.setTargetAtTime(rpm * 2.01, now, 0.08);

    const sirenLevel = wanted ? 0.027 + wanted * 0.008 : 0;
    siren.gainNode.gain.setTargetAtTime(sirenLevel, now, 0.08);
    const sweep = 690 + (Math.sin(now * (wanted ? 5.1 : 0)) + 1) * 170;
    siren.frequency.setTargetAtTime(sweep, now, 0.045);

    const walkSpeed = Math.hypot(Number(state.walkX) || 0, Number(state.walkZ) || 0);
    if (!driving && !state.swimming && walkSpeed > 0.55) {
      stepDistance += walkSpeed * Math.max(0, Math.min(0.05, Number(dt) || 0));
      const stride = state.running ? 0.95 : 1.25;
      while (stepDistance >= stride) { stepDistance -= stride; playFootstep(); }
    } else {
      stepDistance = 0;
    }
  }

  function dispose() {
    disposed = true;
    enabled = false;
    if (context) {
      try { context.close(); } catch (_) { /* Ignore platform cleanup errors. */ }
      context = null;
    }
  }

  return { setEnabled, get enabled() { return enabled; }, get supported() { return !!AudioContextClass; }, update, playInteraction, dispose };
}
