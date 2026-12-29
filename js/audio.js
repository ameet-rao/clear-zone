/* Small synthesized sounds. Nothing plays before the first tap or key press. */
(function (root) {
  'use strict';
  let ctx = null, on = true, out = null;
  function ready() {
    if (!on) return false;
    try {
      if (!ctx) {
        const A = root.AudioContext || root.webkitAudioContext; if (!A) return false;
        ctx = new A(); out = ctx.createGain(); out.gain.value = 0.16; out.connect(ctx.destination);
      }
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    } catch (e) { return false; }
  }
  function tone(f, at, len, type, vol, to) {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.5, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + len + 0.03);
  }
  const S = {
    tap: () => tone(520, 0, 0.05, 'triangle', 0.25),
    flip: () => { tone(300, 0, 0.09, 'triangle', 0.3, 460); },
    right: (streak) => { const k = Math.pow(2, Math.min(streak || 1, 8) / 12); tone(523 * k, 0, 0.16, 'sine', 0.55); tone(784 * k, 0.07, 0.26, 'sine', 0.5); if (streak >= 3) tone(1046 * k, 0.14, 0.3, 'sine', 0.35); },
    wrong: () => { tone(196, 0, 0.2, 'triangle', 0.5, 150); tone(147, 0.09, 0.26, 'triangle', 0.4, 118); },
    pop: (n) => tone(420 + 70 * (n || 0), 0, 0.09, 'sine', 0.4, 900 + 70 * (n || 0)),
    tick: () => tone(880, 0, 0.035, 'square', 0.12),
    end: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.32, 'sine', 0.45))
  };
  root.CZAudio = { set(v) { on = v; }, play(name, x) { if (ready()) try { S[name](x); } catch (e) { /* sound is optional */ } } };
})(globalThis);
