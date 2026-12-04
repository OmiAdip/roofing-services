// Sound effects, generated in the browser (no audio files, ~1KB). Browsers only allow sound after the first click/tap.
(() => {
  let ctx = null, muted = false; // sound on by default; visitors can turn it off
  try { muted = localStorage.getItem('zMute') === '1'; } catch {}
  const unlock = () => { if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch {} } ctx?.resume?.(); };
  // phones only grant audio on a finished tap (touchend/click), desktops on mousedown/keydown: listen to all, keep trying until it runs
  ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach((e) => addEventListener(e, unlock, { capture: true, passive: true }));
  // modern UI palette: soft attack, short glassy sines, a touch of filtering; master bus keeps it gentle
  let bus = null;
  const out = () => { if (!bus) { const comp = ctx.createDynamicsCompressor(), hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 180; bus = hp; hp.connect(comp).connect(ctx.destination); } return bus; };
  const ok = () => { if (muted || !ctx || ctx.state === 'closed') return false; if (ctx.state !== 'running') ctx.resume?.(); return true; }; // sounds queued while resuming play right after
  const note = (freq, at, dur, vol, glide = 1) => {
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(freq, t); if (glide !== 1) o.frequency.exponentialRampToValueAtTime(freq * glide, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(out()); o.start(t); o.stop(t + dur + 0.03);
  };
  const air = (dur, vol, from, to) => {
    const t = ctx.currentTime, b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = b; f.type = 'bandpass'; f.Q.value = 0.8; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + dur * 0.35); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f).connect(g).connect(out()); n.start(t);
  };
  // app-style taps (think iOS keyboard / toggles): tiny filtered noise transients + a short muted body, no melody
  const burst = (dur, vol, type, freq, q = 0.7) => {
    const t = ctx.currentTime, b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    n.buffer = b; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = vol;
    n.connect(f).connect(g).connect(out()); n.start(t);
  };
  let lastTick = 0;
  window.zSound = {
    tick: () => { if (!ok()) return; const n = performance.now(); if (n - lastTick < 60) return; lastTick = n; burst(0.006, 0.05, 'highpass', 5000); },
    blip: () => { if (!ok()) return; burst(0.01, 0.09, 'bandpass', 1800, 1); note(420, 0, 0.035, 0.05); },
    click: () => { if (!ok()) return; burst(0.008, 0.14, 'bandpass', 2600, 1.2); note(640, 0, 0.025, 0.04); },
    whoosh: () => { if (!ok()) return; air(0.16, 0.018, 1400, 3200); },
  };
  document.addEventListener('click', (e) => { if (e.target.closest('a, button, summary, .btn') && !e.target.closest('.sound-toggle')) window.zSound.click(); });
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'sound-toggle';
  const show = () => { btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/>' + (muted ? '<path d="M17 9l5 6M22 9l-5 6"/>' : '<path d="M17 8.5a5 5 0 0 1 0 7M19.5 6a8.5 8.5 0 0 1 0 12"/>') + '</svg>'; btn.setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off'); btn.setAttribute('aria-pressed', String(!muted)); };
  btn.addEventListener('click', () => { muted = !muted; try { localStorage.setItem('zMute', muted ? '1' : '0'); } catch {} show(); if (!muted) { unlock(); setTimeout(() => window.zSound.blip(), 30); } });
  show();
  const add = () => document.body.appendChild(btn);
  document.body ? add() : addEventListener('DOMContentLoaded', add);
})();

// Page behaviour: headline mask on load, staggered entrances, a soft tick as sections arrive.
(() => {
  const y = document.getElementById('year'); if (y) y.textContent = new Date().getFullYear();
  requestAnimationFrame(() => requestAnimationFrame(() => document.documentElement.classList.add('loaded')));

  // stagger: each part of a section gets a little more delay than the one before
  document.querySelectorAll('section').forEach((sec) => {
    sec.querySelectorAll('.rv').forEach((el, i) => el.style.setProperty('--d', `${Math.min(i, 6) * 80}ms`));
  });
  const targets = document.querySelectorAll('.rv');
  if (!('IntersectionObserver' in window)) { targets.forEach((el) => el.classList.add('in')); return; }
  let last = 0;
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add('in');
      io.unobserve(e.target);
      const n = performance.now();
      if (n - last > 400) { last = n; window.zSound?.tick(); }
    });
  }, { rootMargin: '0px 0px -12% 0px' });
  targets.forEach((el) => io.observe(el));
})();

// Gallery arrows: move the strip by one photo.
(() => {
  const strip = document.querySelector('.strip');
  if (!strip) return;
  document.querySelectorAll('.arrow').forEach((b) => b.addEventListener('click', () => {
    const fig = strip.querySelector('figure');
    strip.scrollBy({ left: (fig ? fig.offsetWidth + 18 : 400) * Number(b.dataset.dir), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }));
})();
