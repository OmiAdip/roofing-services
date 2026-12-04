// One house, one crew. Each service card moves the camera to a part of the roof and the crew does that job.
// It opens as a technical drawing that fills with colour. Plain 2D canvas, no libraries.
(() => {
  const cv = document.getElementById('scene');
  const cards = [...document.querySelectorAll('.story .card')];
  if (!cv || !cv.getContext || !cards.length) { document.documentElement.classList.remove('has-scene'); return; }
  const pin = cv.parentElement, story = document.querySelector('.story'), bar = document.querySelector('.bar');
  const main = cv.getContext('2d');
  // each job's crew is drawn on its own layer so it can fade while the camera moves between jobs
  const layer = document.createElement('canvas'), lctx = layer.getContext('2d');
  let ctx = main;
  const N = cards.length;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const uiCount = document.querySelector('.pin-count'), uiLabel = document.querySelector('.pin-label'), uiBar = document.querySelector('.pin-bar i');
  const NAMES = ['The house', ...cards.slice(1).map((c) => c.querySelector('h2').textContent)];

  const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
  const ss = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const hash = (k) => { const v = Math.sin(k * 127.1 + 311.7) * 43758.5453; return v - Math.floor(v); };
  const hx = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
  const edgeFade = (u, T, e = 0.5) => Math.min(ss(0, e, u), 1 - ss(T - e, T, u));

  // ---------- colour ----------
  const RED = '#bb1f11', RED_D = '#8f160b', INK = '#1c2230', WALL = '#fffaf2', WALL2 = '#f4ece0', TRIM = '#ffffff';
  const GLASS = '#a9dcf7', LIT = '#ffd66e', MEMB = '#9fc4e0', BATTEN = '#e2a65a', LEAD = '#9aa6b4', LEAD_OLD = '#857463';
  const BRICK = '#c4553a', MORTAR = '#f2d6c6', GUT = '#eef1f4', WATER = '#3aa0ea', GRASS = '#62c35c', BUSH = '#3faa4f', BUSH2 = '#2f9442';
  const COAT = '#22407a', COAT2 = '#182f5c', PANTS = '#353a46', PANTS2 = '#2a2e38', HELM = '#ffc21a', STRIPE = '#e9f1ff', BOOT = '#1b1d22';
  const SKIN = ['#c98d63', '#8a5a3b', '#e5b48f'];
  const TILE = ['#bb1f11', '#c22514', '#b51d10', '#c42a17'];
  // sky inside the round backdrop, one per card: [top, bottom]
  const SKY = [
    ['#8fd3f8', '#e9f7ff'], ['#6ec6f5', '#dff4ff'], ['#8ca5ba', '#d3dfe8'], ['#5fbff4', '#e2f5ff'],
    ['#7ccff7', '#ecf9ff'], ['#7fc6f0', '#fff0dd'], ['#93b3cb', '#e2ecf3'], ['#ff9d6a', '#ffe3a6'],
  ].map((p) => p.map(hx));
  // camera per card: centre x, centre y, width and height (metres) that must stay in view
  const VIEW = [
    [-1.4, -5.1, 23, 14], [-0.4, -6.2, 17, 13.4], [1.9, -7.3, 9.5, 7.6], [2.4, -7.5, 10.5, 7.8],
    [-7.0, -3.0, 7.2, 6.2], [2.5, -9.1, 5.8, 5.0], [5.0, -3.3, 7.4, 8.4], [-0.4, -6.4, 18, 12.4],
  ];

  // ---------- house geometry (metres, ground at y = 0, up is negative) ----------
  const EY = -6, RY = -9.4, HW0 = 5.9, HW1 = 3.1, ROWS = 10, RH = (EY - RY) / ROWS, TW = 0.44;
  const hwAt = (y) => lerp(HW0, HW1, (EY - y) / (EY - RY));
  const rowY = (j) => EY - j * RH; // bottom edge of tile row j
  const offOf = (j) => (j % 2) * TW / 2;
  const CRACK = { j: 3, k: 3 }, CX = (CRACK.k + 0.5) * TW + offOf(CRACK.j), CY = rowY(CRACK.j) - RH / 2;
  const MOSS = Array.from({ length: 30 }, (_, i) => { const j = 1 + Math.floor(hash(i + 40) * 8), y = rowY(j) - RH * hash(i + 70), hw = hwAt(y) - 0.4; return [lerp(-hw, hw, hash(i + 90)), y, 0.12 + hash(i + 7) * 0.12]; });

  // ---------- layout ----------
  let W = 0, H = 0, dpr = 1, S = 1, CXW = 0, CYW = 0;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 1.75);
    W = pin.clientWidth; H = pin.clientHeight;
    for (const c of [cv, layer]) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  }
  const world = (c) => c.setTransform(dpr * S, 0, 0, dpr * S, dpr * (W / 2 - CXW * S), dpr * (H * 0.46 - CYW * S));
  const toScreen = (x, y) => [W / 2 + (x - CXW) * S, H * 0.46 + (y - CYW) * S];

  // ---------- drawing helpers ----------
  let BP = false; // blueprint pass: outlines only, in red
  const line = (a, b, w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); };
  const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); };
  const path = (pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };
  function shape(pts, fill, lw = 0.045) {
    path(pts);
    if (BP) { ctx.strokeStyle = RED; ctx.lineWidth = 0.04; ctx.stroke(); return; }
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (lw) { ctx.strokeStyle = INK; ctx.lineWidth = lw; ctx.stroke(); }
  }
  const rect = (x, y, w, h, fill, lw) => shape([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], fill, lw);

  // ---------- people ----------
  function ik(s, t, l1, l2, bend) {
    const dx = t[0] - s[0], dy = t[1] - s[1], d = Math.max(1e-4, Math.hypot(dx, dy)), dd = Math.min(d, l1 + l2 - 1e-3);
    const a = Math.atan2(dy, dx), b = Math.acos(clamp((l1 * l1 + dd * dd - l2 * l2) / (2 * l1 * dd), -1, 1));
    return [[s[0] + Math.cos(a + bend * b) * l1, s[1] + Math.sin(a + bend * b) * l1], [s[0] + (dx / d) * dd, s[1] + (dy / d) * dd]];
  }
  const walk = (ph, amp = 1) => [0.34 * amp * Math.sin(ph), -0.5 * amp * Math.max(0, Math.sin(ph + 1.4)), 0.34 * amp * Math.sin(ph + Math.PI), -0.5 * amp * Math.max(0, Math.sin(ph + Math.PI + 1.4))];
  const STAND = [-0.07, -0.02, 0.09, -0.04], KNEEL = [0.15, -1.55, 1.2, -1.2];
  // feet at (x, y); hands are given as [x, height above the feet] (negative = up)
  function person(x, y, o) {
    ctx.save(); ctx.translate(0, y);
    const f = o.face || 1, hy = -(o.hip ?? 0.93) + (o.bob || 0), lean = o.lean || 0, skin = o.skin || SKIN[0];
    const hip = [x, hy], sh = [x + Math.sin(lean) * 0.56 * f, hy - Math.cos(lean) * 0.56];
    const legs = o.legs || STAND;
    const leg = (a, b) => { const k = [hip[0] + Math.sin(a) * 0.47 * f, hip[1] + Math.cos(a) * 0.47]; return [k, [k[0] + Math.sin(a + b) * 0.47 * f, k[1] + Math.cos(a + b) * 0.47]]; };
    const [bk, bf] = leg(legs[0], legs[1]), [fk, ff] = leg(legs[2], legs[3]);
    const hands = o.hands || [[sh[0] - 0.05 * f, sh[1] + 0.58], [sh[0] + 0.08 * f, sh[1] + 0.57]];
    const [be, bh] = ik(sh, hands[0], 0.3, 0.29, f), [fe, fh] = ik(sh, hands[1], 0.3, 0.29, f);
    const drawLeg = (k, ft, c) => { line(hip, k, 0.17, c); line(k, ft, 0.145, c); line([ft[0] - 0.05 * f, ft[1] - 0.04], [ft[0] + 0.13 * f, ft[1] - 0.04], 0.1, BOOT); };
    const drawArm = (e, h, c) => { line(sh, e, 0.12, c); line(e, h, 0.105, c); dot(h[0], h[1], 0.058, skin); };
    drawLeg(bk, bf, PANTS2); drawArm(be, bh, COAT2);
    line(hip, sh, 0.32, PANTS);
    line([lerp(hip[0], sh[0], 0.28), lerp(hip[1], sh[1], 0.28)], sh, 0.35, COAT);
    const m = [lerp(hip[0], sh[0], 0.55), lerp(hip[1], sh[1], 0.55)];
    line([m[0] - 0.17, m[1]], [m[0] + 0.17, m[1]], 0.045, STRIPE);
    const nod = o.nod || 0, hd = [sh[0] + Math.sin(lean + nod) * 0.22 * f, sh[1] - Math.cos(lean + nod) * 0.22];
    line(sh, hd, 0.11, skin); dot(hd[0], hd[1], 0.118, skin);
    ctx.fillStyle = HELM; ctx.beginPath(); ctx.arc(hd[0], hd[1] - 0.03, 0.138, Math.PI, 0); ctx.fill();
    line([hd[0] - 0.12 * f, hd[1] - 0.025], [hd[0] + 0.2 * f, hd[1] - 0.025], 0.04, HELM);
    drawLeg(fk, ff, PANTS); drawArm(fe, fh, COAT);
    ctx.restore();
    return { sh: [sh[0], sh[1] + y], hands: [[bh[0], bh[1] + y], [fh[0], fh[1] + y]] };
  }
  function ladder(x0, y0, x1, y1, w = 0.46) {
    const len = Math.hypot(x1 - x0, y1 - y0), nx = -(y1 - y0) / len * w / 2, ny = (x1 - x0) / len * w / 2;
    const n = Math.floor(len / 0.3);
    for (let i = 1; i < n; i++) { const u = i / n; line([lerp(x0, x1, u) - nx, lerp(y0, y1, u) - ny], [lerp(x0, x1, u) + nx, lerp(y0, y1, u) + ny], 0.045, '#9aa3ad'); }
    line([x0 - nx, y0 - ny], [x1 - nx, y1 - ny], 0.07, '#b9c1ca'); line([x0 + nx, y0 + ny], [x1 + nx, y1 + ny], 0.07, '#b9c1ca');
  }
  // stateless particles: each one's path is a function of time, so nothing to store
  function spray(t, n, rate, x, y, vx, vy, spread, g, life, size, color, key, floor = 99) {
    ctx.fillStyle = color;
    for (let k = 0; k < n; k++) {
      const ph = (t * rate + hash(k + key)) % 1, age = ph * life;
      const px = x + (vx + (hash(k * 3 + key) - 0.5) * spread) * age, py = y + (vy + (hash(k * 7 + key) - 0.5) * spread) * age + 0.5 * g * age * age;
      if (py > floor) continue;
      ctx.globalAlpha = 1 - ph; ctx.fillRect(px - size / 2, py - size / 2, size, size);
    }
    ctx.globalAlpha = 1;
  }
  function sparkle(x, y, r, a) {
    if (a <= 0) return;
    ctx.globalAlpha = a; ctx.fillStyle = '#ffffff';
    path([[x, y - r], [x + r * 0.25, y - r * 0.25], [x + r, y], [x + r * 0.25, y + r * 0.25], [x, y + r], [x - r * 0.25, y + r * 0.25], [x - r, y], [x - r * 0.25, y - r * 0.25]]); ctx.fill();
    ctx.globalAlpha = 1;
  }

  // ---------- the house ----------
  function windowAt(cx, top, w, h, lit) {
    rect(cx - w / 2, top, w, h, TRIM);
    rect(cx - w / 2 + 0.09, top + 0.09, w - 0.18, h - 0.18, BP ? null : GLASS, 0.03);
    if (!BP) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; path([[cx - w / 2 + 0.09, top + h * 0.55], [cx - w / 2 + 0.09 + w * 0.35, top + 0.09], [cx - w / 2 + 0.09 + w * 0.55, top + 0.09], [cx - w / 2 + 0.09, top + h * 0.85]]); ctx.fill();
      if (lit > 0) { ctx.fillStyle = rgb(hx(LIT), lit); ctx.fillRect(cx - w / 2 + 0.09, top + 0.09, w - 0.18, h - 0.18); }
      line([cx, top + 0.09], [cx, top + h - 0.09], 0.06, TRIM); line([cx - w / 2 + 0.09, top + h * 0.45], [cx + w / 2 - 0.09, top + h * 0.45], 0.06, TRIM);
    }
    rect(cx - w / 2 - 0.12, top + h, w + 0.24, 0.12, WALL2, 0.035);
  }
  function roofTiles(st) {
    const pts = [[-HW0, EY], [HW0, EY], [HW1, RY], [-HW1, RY]];
    if (BP) {
      shape(pts);
      ctx.strokeStyle = 'rgba(187,31,17,0.45)'; ctx.lineWidth = 0.02; ctx.beginPath();
      for (let j = 1; j < ROWS; j++) { const y = rowY(j); ctx.moveTo(-hwAt(y), y); ctx.lineTo(hwAt(y), y); }
      ctx.stroke(); return;
    }
    // what sits under the tiles: breathable membrane and battens
    shape(pts, MEMB, 0);
    for (let j = 0; j < ROWS; j++) { const y = rowY(j) - RH + 0.06; line([-hwAt(y) + 0.1, y], [hwAt(y) - 0.1, y], 0.07, BATTEN); }
    for (let j = 0; j < ROWS; j++) {
      const yb = rowY(j), yt = yb - RH, off = offOf(j), hb = hwAt(yb), ht = hwAt(yt - 0.03);
      ctx.save(); path([[-hb, yb], [hb, yb], [ht, yt - 0.03], [-ht, yt - 0.03]]); ctx.clip();
      for (let k = Math.floor((-hb - off) / TW); k * TW + off < hb; k++) {
        const x0 = k * TW + off, cx = x0 + TW / 2, a = st.tileA(j, k, cx);
        if (a <= 0.01) continue;
        ctx.globalAlpha = a;
        ctx.fillStyle = TILE[(hash(j * 57 + k * 13) * TILE.length) | 0]; ctx.fillRect(x0, yt - 0.03, TW, RH + 0.03);
        ctx.fillStyle = 'rgba(255,255,255,0.11)'; ctx.fillRect(x0 + 0.05, yt, 0.1, RH);
        ctx.fillStyle = 'rgba(70,0,0,0.22)'; ctx.fillRect(x0 + TW - 0.05, yt, 0.05, RH);
        ctx.fillStyle = 'rgba(70,0,0,0.38)'; ctx.fillRect(x0, yb - 0.055, TW, 0.055);
      }
      ctx.globalAlpha = 1; ctx.restore();
    }
    // the cracked tile the drone finds
    if (st.crack > 0) {
      ctx.globalAlpha = st.crack;
      ctx.strokeStyle = '#2a0703'; ctx.lineWidth = 0.035; ctx.beginPath();
      ctx.moveTo(CX - 0.16, CY - 0.15); ctx.lineTo(CX - 0.02, CY - 0.02); ctx.lineTo(CX - 0.1, CY + 0.05); ctx.lineTo(CX + 0.08, CY + 0.16); ctx.stroke();
      ctx.fillStyle = '#4a0d06'; ctx.fillRect(CX - TW / 2, CY - RH / 2, TW, 0.06);
      ctx.globalAlpha = 1;
    }
    // moss: drawn ahead of the cleaning lance
    if (st.moss > 0) {
      MOSS.forEach(([x, y, r], i) => {
        if (x < st.cleanX) return;
        ctx.globalAlpha = st.moss;
        dot(x, y, r, '#86b33c'); dot(x + r * 0.7, y + r * 0.2, r * 0.7, '#6c9a2c'); dot(x - r * 0.6, y + r * 0.3, r * 0.6, '#9cc54a');
        ctx.globalAlpha = 1;
      });
    }
    line([-HW0, EY], [-HW1, RY], 0.1, RED_D); line([HW0, EY], [HW1, RY], 0.1, RED_D);
    line([-HW1 - 0.05, RY], [HW1 + 0.05, RY], 0.2, RED_D);
    for (let x = -HW1; x <= HW1 + 0.01; x += 0.5) dot(x, RY, 0.12, '#a51b0e');
    shape(pts, null, 0.05);
  }
  function chimney(st) {
    const x0 = 2.1, x1 = 2.95, top = -10.6, base = -8.15;
    rect(x0, top, x1 - x0, base - top, BRICK, 0.045);
    if (!BP) {
      ctx.strokeStyle = MORTAR; ctx.lineWidth = 0.025; ctx.beginPath();
      for (let y = top + 0.2, r = 0; y < base; y += 0.2, r++) {
        ctx.moveTo(x0, y); ctx.lineTo(x1, y);
        for (let x = x0 + (r % 2 ? 0.2 : 0.4); x < x1; x += 0.4) { ctx.moveTo(x, y - 0.2); ctx.lineTo(x, y); }
      }
      ctx.stroke();
    }
    rect(x0 - 0.1, top - 0.2, x1 - x0 + 0.2, 0.2, '#ddd6cd', 0.04);
    rect(2.36, top - 0.65, 0.34, 0.45, '#c8703f', 0.04);
    rect(2.32, top - 0.7, 0.42, 0.08, '#b5602f', 0.03);
    // flashing apron where chimney meets tiles: new lead spreads across while the crew works
    const ap = [[x0 - 0.1, base - 0.12], [x1 + 0.1, base - 0.12], [x1 + 0.16, base + 0.18], [x0 - 0.16, base + 0.18]];
    shape(ap, LEAD_OLD, 0.03);
    if (!BP && st.flash > 0) {
      const xr = lerp(x0 - 0.16, x1 + 0.16, st.flash);
      ctx.save(); path(ap); ctx.clip();
      ctx.fillStyle = LEAD; ctx.fillRect(x0 - 0.2, base - 0.2, xr - x0 + 0.2, 0.5);
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(x0 - 0.2, base - 0.1, xr - x0 + 0.2, 0.04);
      ctx.restore();
      shape(ap, null, 0.03);
    }
    if (!BP && st.flash < 1) { ctx.globalAlpha = 1 - st.flash; ctx.strokeStyle = '#3a2a20'; ctx.lineWidth = 0.025; ctx.beginPath(); ctx.moveTo(2.4, base - 0.05); ctx.lineTo(2.5, base + 0.1); ctx.lineTo(2.45, base + 0.17); ctx.stroke(); ctx.globalAlpha = 1; }
  }
  function gutter(st) {
    const y = EY + 0.1;
    rect(-HW0 - 0.06, EY, 2 * HW0 + 0.12, 0.24, TRIM, 0.04); // fascia
    // left run stays put; the right run sags until the crew re-hangs it
    rect(-HW0 - 0.15, y, HW0 + 0.15 + 3.6, 0.26, GUT, 0.04);
    ctx.save(); ctx.translate(3.6, y); ctx.rotate(st.sag * 0.085);
    rect(0, 0, HW0 + 0.15 - 3.6, 0.26, GUT, 0.04);
    ctx.restore();
    // downpipe
    rect(5.32, y + 0.26, 0.2, -y - 0.6, GUT, 0.04);
    shape([[5.32, -0.34], [5.52, -0.34], [5.72, -0.12], [5.72, -0.02], [5.5, -0.02], [5.32, -0.18]], GUT, 0.04);
    for (let by = -1.2; by > y + 0.5; by -= 1.6) rect(5.27, by, 0.3, 0.08, '#c9d1da', 0.025);
  }
  function house(st) {
    // garage with its flat roof
    rect(-9.3, -3.3, 4.3, 3.3, WALL2);
    rect(-8.75, -2.55, 3.2, 2.55, TRIM);
    if (!BP) { ctx.strokeStyle = '#d6cfc4'; ctx.lineWidth = 0.035; ctx.beginPath(); for (let y = -2.25; y < 0; y += 0.32) { ctx.moveTo(-8.7, y); ctx.lineTo(-5.6, y); } ctx.stroke(); }
    const fr = [[-9.45, -3.38], [-5.0, -3.38], [-5.0, -3.95], [-9.15, -3.95]];
    shape(fr, '#8b867d', 0.04);
    if (!BP) {
      ctx.save(); path(fr); ctx.clip();
      if (st.puddle) { ctx.fillStyle = 'rgba(120,190,235,0.75)'; ctx.beginPath(); ctx.ellipse(-6.3, -3.64, 0.75, 0.12, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#3b4456'; ctx.fillRect(-9.5, -4, st.flatX + 9.5, 0.7);
      ctx.strokeStyle = 'rgba(255,255,255,0.18)'; ctx.lineWidth = 0.025; ctx.beginPath();
      for (let x = -8.5; x < st.flatX; x += 1) { ctx.moveTo(x, -3.95); ctx.lineTo(x - 0.1, -3.38); }
      ctx.stroke(); ctx.restore();
      shape(fr, null, 0.04);
    }
    rect(-9.55, -3.45, 4.55, 0.2, '#e9edf1', 0.04);
    // main walls
    rect(-5, EY, 10, -EY, WALL);
    rect(-5, -0.38, 10, 0.38, '#e8e0d4', 0.04);
    if (!BP) { ctx.fillStyle = 'rgba(120,90,60,0.06)'; ctx.fillRect(3.6, EY, 1.4, -EY - 0.38); }
    for (const x of [-3.2, 0, 3.2]) windowAt(x, -5.25, x ? 1.3 : 1.05, 1.5, st.lit);
    windowAt(-3.2, -3.2, 1.7, 1.7, st.lit); windowAt(3.2, -3.2, 1.7, 1.7, st.lit);
    rect(-0.62, -2.42, 1.24, 2.04, RED);
    rect(-0.4, -2.2, 0.8, 0.5, BP ? null : (st.lit > 0 ? LIT : GLASS), 0.03);
    if (!BP) dot(0.38, -1.15, 0.05, '#ffd66e');
    shape([[-1.0, -2.46], [0, -3.02], [1.0, -2.46]], RED_D, 0.04);
    rect(-0.9, -0.38, 1.8, 0.12, '#d8cfc2', 0.03);
    roofTiles(st);
    chimney(st);
    gutter(st);
  }

  // ---------- backdrop: a round sky behind the house, on grid paper ----------
  function backdrop(st, time, sky, fill) {
    ctx.save();
    ctx.beginPath(); ctx.arc(0, -6, 11.2, 0, Math.PI * 2); ctx.clip();
    ctx.beginPath(); ctx.rect(-12, -18, 24, 18); ctx.clip();
    ctx.globalAlpha = fill;
    const g = ctx.createLinearGradient(0, -17, 0, 0);
    g.addColorStop(0, rgb(sky[0])); g.addColorStop(1, rgb(sky[1]));
    ctx.fillStyle = g; ctx.fillRect(-12, -18, 24, 18);
    // sun: high and pale by day, low and gold at the end
    const sk = ss(4.5, 7, st.cam), sx = lerp(-6.2, -6.8, sk), sy = lerp(-13, -8.6, sk), sun = mixc(hx('#fff8de'), hx('#ffd36b'), sk);
    const sa = 1 - st.rain * 0.85;
    const halo = ctx.createRadialGradient(sx, sy, 0, sx, sy, 4);
    halo.addColorStop(0, rgb(sun, 0.55 * sa)); halo.addColorStop(1, rgb(sun, 0));
    ctx.fillStyle = halo; ctx.fillRect(sx - 4, sy - 4, 8, 8);
    dot(sx, sy, 1.05, rgb(sun, sa));
    // clouds, greyer and lower when it rains
    for (let i = 0; i < 5; i++) {
      const x = ((hash(i) * 30 + time * (0.18 + i * 0.05)) % 30) - 15, y = -14.6 + hash(i + 5) * 3.6 + st.rain * 0.8;
      const c = rgb(mixc([255, 255, 255], [196, 207, 218], st.rain), 0.95), r = 0.7 + hash(i + 2) * 0.5;
      dot(x, y, r, c); dot(x + r * 0.9, y + 0.15, r * 0.75, c); dot(x - r * 0.9, y + 0.2, r * 0.65, c);
      ctx.fillStyle = c; ctx.fillRect(x - r * 1.5, y + 0.1, r * 3.2, r * 0.6);
    }
    // lawn and two shrubs
    ctx.fillStyle = GRASS; ctx.fillRect(-12, -0.5, 24, 0.5);
    for (const [x, r] of [[6.9, 0.8], [7.6, 0.55], [8.7, 0.7]]) { dot(x, -r * 0.55, r, BUSH); dot(x - r * 0.3, -r * 0.75, r * 0.55, BUSH2); }
    ctx.globalAlpha = 1;
    ctx.restore();
    // ground line with a hatched edge, like a section drawing
    line([-13, 0], [13, 0], 0.06, INK);
    ctx.strokeStyle = 'rgba(187,31,17,0.28)'; ctx.lineWidth = 0.025; ctx.beginPath();
    for (let x = -12.6; x < 12.6; x += 0.35) { ctx.moveTo(x, 0.05); ctx.lineTo(x - 0.25, 0.32); }
    ctx.stroke();
  }
  function rain(st, time) {
    if (st.rain <= 0.01) return;
    ctx.save(); ctx.beginPath(); ctx.arc(0, -6, 11.2, 0, Math.PI * 2); ctx.clip();
    ctx.strokeStyle = `rgba(255,255,255,${0.75 * st.rain})`; ctx.lineWidth = 0.04; ctx.beginPath();
    for (let k = 0; k < 140; k++) {
      const x = -12 + hash(k) * 24, y = ((time * 11 + hash(k + 3) * 18) % 18) - 17;
      if (y > -0.2) continue;
      ctx.moveTo(x, y); ctx.lineTo(x - 0.12, y + 0.55);
    }
    ctx.stroke(); ctx.restore();
  }

  // ---------- the jobs ----------
  function intro(now) {
    // two roofers carry a ladder in once the drawing has filled
    const e = still ? 1 : ss(0, 1, (now - t0 - 2300) / 4200), moving = e > 0 && e < 1;
    const x1 = lerp(15, 7.0, e), ph = (now / 1000) * 7.5;
    ladder(x1 - 0.6, -1.4, x1 + 3.1, -1.4, 0.4);
    [[x1, SKIN[0], 0], [x1 + 2.5, SKIN[1], Math.PI]].forEach(([x, skin, o]) =>
      person(x, 0, { face: -1, skin, legs: moving ? walk(ph + o, 0.85) : STAND, bob: moving ? -Math.abs(Math.sin(ph + o)) * 0.03 : 0, hands: [[x - 0.12, -1.42], [x + 0.1, -1.4]] }));
  }
  function inspect(t) {
    const gx = -2.1;
    person(gx, 0, { face: 1, nod: -0.45, skin: SKIN[2], hands: [[gx + 0.28, -1.18], [gx + 0.42, -1.22]] });
    ctx.save(); ctx.translate(gx + 0.38, -1.25); ctx.rotate(-0.5);
    ctx.fillStyle = INK; ctx.fillRect(-0.2, -0.13, 0.4, 0.26); ctx.fillStyle = '#7fd6ff'; ctx.fillRect(-0.17, -0.1, 0.34, 0.2);
    ctx.restore();
    // the drone sweeps the roof; its beam lights the cracked tile when it passes
    const u = 0.5 - 0.5 * Math.cos(t * 0.5), dx = lerp(-3.4, 3.6, u), dy = -11.3 + Math.sin(t * 1.8) * 0.12;
    const g = ctx.createLinearGradient(0, dy, 0, -7.6);
    g.addColorStop(0, 'rgba(187,31,17,0.05)'); g.addColorStop(1, 'rgba(187,31,17,0.22)');
    ctx.fillStyle = g; path([[dx - 0.1, dy + 0.15], [dx + 0.1, dy + 0.15], [dx + 1.2, -7.7], [dx - 1.2, -7.7]]); ctx.fill();
    line([dx - 1.2, -7.7], [dx + 1.2, -7.7], 0.04, 'rgba(187,31,17,0.7)');
    line([dx - 0.62, dy - 0.05], [dx + 0.62, dy - 0.05], 0.06, INK);
    for (const s of [-1, 1]) {
      line([dx + s * 0.62, dy - 0.05], [dx + s * 0.62, dy - 0.16], 0.04, INK);
      const sp = Math.abs(Math.sin(t * 40 + s)) * 0.32 + 0.06;
      ctx.fillStyle = 'rgba(28,34,48,0.45)'; ctx.beginPath(); ctx.ellipse(dx + s * 0.62, dy - 0.18, sp, 0.035, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = INK; ctx.beginPath(); ctx.roundRect(dx - 0.3, dy - 0.12, 0.6, 0.22, 0.08); ctx.fill();
    dot(dx, dy + 0.13, 0.07, '#2c3446'); dot(dx + 0.2, dy - 0.02, 0.035, (t * 2) % 1 < 0.5 ? '#ff3b2a' : '#5a1a14');
    const near = 1 - clamp(Math.abs(dx - CX) / 1.4);
    ctx.strokeStyle = `rgba(187,31,17,${0.35 + 0.65 * near})`; ctx.lineWidth = 0.05;
    ctx.beginPath(); ctx.arc(CX, CY, 0.38 + 0.06 * Math.sin(t * 6), 0, Math.PI * 2); ctx.stroke();
  }
  // the repair loop: 0-2 find, 2-3.2 lift the cracked tile out, 3.2-4.4 slide a new one in, then done
  const T2 = 7;
  function repair(t) {
    const ph = t % T2, x = 2.32, y = rowY(2);
    ladder(4.15, 0, 3.75, EY + 0.15);
    const bucket = [2.95, y - 0.02];
    shape([[bucket[0] - 0.17, bucket[1] - 0.32], [bucket[0] + 0.17, bucket[1] - 0.32], [bucket[0] + 0.13, bucket[1]], [bucket[0] - 0.13, bucket[1]]], '#c9ced6', 0.03);
    const slot = [CX - x, CY - y + 0.02], bin = [bucket[0] - x + 0.02, -0.38], rest = [-0.25, -0.3];
    let hand, carry = null;
    if (ph < 2) hand = [slot[0] + Math.sin(ph * 5) * 0.04, slot[1]];
    else if (ph < 3.2) { const u = ss(2, 3.1, ph); hand = [lerp(slot[0], bin[0], u), lerp(slot[1], bin[1], u) - Math.sin(u * Math.PI) * 0.25]; carry = 'old'; }
    else if (ph < 4.4) { const u = ss(3.2, 4.3, ph); hand = [lerp(bin[0], slot[0], u), lerp(bin[1], slot[1], u) - Math.sin(u * Math.PI) * 0.25]; carry = 'new'; }
    else { const u = ss(4.4, 5, ph); hand = [lerp(slot[0], rest[0], u), lerp(slot[1], rest[1], u)]; }
    const p = person(x, y, { face: -1, hip: 0.6, legs: KNEEL, lean: 0.45, skin: SKIN[1], hands: [[x + hand[0] + 0.06, hand[1] + 0.06], [x + hand[0], hand[1]]] });
    if (carry) {
      const [hx2, hy2] = p.hands[1];
      ctx.fillStyle = carry === 'old' ? '#8c2a1d' : TILE[1]; ctx.fillRect(hx2 - TW / 2, hy2 - RH / 2, TW, RH);
      if (carry === 'old') line([hx2 - 0.1, hy2 - 0.1], [hx2 + 0.08, hy2 + 0.1], 0.03, '#2a0703');
    }
    // the leak: drips from the eave until the tile is changed
    const leak = ss(0, 0.5, ph) * (1 - ss(3.6, 4.4, ph));
    ctx.fillStyle = `rgba(58,160,234,${leak})`;
    for (let k = 0; k < 3; k++) { const v = (t * 1.3 + k / 3) % 1; ctx.beginPath(); ctx.ellipse(CX + 0.05, EY + 0.45 + v * 2.2, 0.05, 0.08, 0, 0, Math.PI * 2); ctx.fill(); }
  }
  // the re-roof loop: old tiles come off top-down, then new ones go on bottom-up, row by row
  const T3 = 12, stripAt = (j) => 0.8 + (6 - j) * 0.28, layAt = (j, cx) => 4.2 + j + clamp((cx - 0.5) / (hwAt(rowY(j)) - 0.5)) * 0.85;
  const inZone = (j, cx) => j <= 6 && cx > 0.5 && cx < hwAt(rowY(j)) - 0.1;
  function scaffold() {
    for (const x of [0.8, 3.4, 6.0]) line([x, 0], [x, EY - 0.9], 0.07, '#8c96a3');
    for (const y of [-2.2, EY + 0.55]) line([0.6, y], [6.2, y], 0.07, '#8c96a3');
    line([0.6, EY - 0.45], [6.2, EY - 0.45], 0.06, RED);
    rect(0.6, EY + 0.45, 5.6, 0.12, '#d9a865', 0.03);
  }
  function reroof(t) {
    const ph = t % T3;
    scaffold();
    // the tile hand on the scaffold, with a stack on his shoulder
    const sx = 4.7, bob = Math.sin(t * 2) * 0.02;
    for (let i = 0; i < 4; i++) { ctx.fillStyle = TILE[i % 2]; ctx.fillRect(sx + 0.12, EY + 0.45 - 1.62 + bob - i * 0.07, 0.5, 0.07); }
    person(sx, EY + 0.45, { face: -1, skin: SKIN[0], bob, hands: [[sx + 0.3, -1.62], [sx - 0.1, -1.0]] });
    // the roofer: strips at the top, then lays row by row from the eave up
    let x, y, hand;
    if (ph < 4.2) { x = 2.7; y = rowY(5) + 0.05; const r = Math.sin(t * 5); hand = [[x + 0.45, -0.55 + r * 0.08], [x + 0.55, -0.48 - r * 0.08]]; }
    else {
      const j = clamp(Math.floor(ph - 4.2), 0, 6), u = clamp((ph - 4.2 - j) / 0.85), xt = lerp(0.5, hwAt(rowY(j)) - 0.1, u);
      x = xt - 0.5; y = rowY(j) + 0.12; hand = [[xt - 0.08, -0.36], [xt + 0.02, -0.42 + Math.sin(t * 9) * 0.03]];
    }
    person(x, y, { face: 1, hip: 0.6, legs: KNEEL, lean: 0.35, skin: SKIN[2], hands: hand });
    if (ph > 0.8 && ph < 3) spray(t, 8, 1.3, 3.3, rowY(6), 0.6, -0.4, 0.8, 3, 0.6, 0.07, '#c9a48a', 3);
  }
  // the flat roof loop: torch-on felt rolled out from left to right
  const T4 = 9, flatAt = (ph) => lerp(-9.3, -5.0, clamp((ph - 0.6) / 6.6));
  function flat(t) {
    const ph = t % T4, xr = flatAt(ph), y = -3.6;
    shape([[-9.05, y - 0.55], [-8.75, y - 0.55], [-8.75, y], [-9.05, y]], '#e2572b', 0.03);
    ctx.fillStyle = '#2f3746'; ctx.beginPath(); ctx.roundRect(xr - 0.05, -3.98, 0.32, 0.62, 0.14); ctx.fill();
    const x = Math.max(-9.0, xr - 0.75);
    const p = person(x, y, { face: 1, hip: 0.6, legs: KNEEL, lean: 0.4, skin: SKIN[0], hands: [[x + 0.48, -0.32], [x + 0.58, -0.36]] });
    const [fx, fy] = p.hands[1];
    line([fx, fy], [fx + 0.32, fy + 0.18], 0.05, '#4a515e');
    const fl = 0.8 + Math.sin(t * 30) * 0.2;
    dot(fx + 0.4, fy + 0.22, 0.09 * fl, 'rgba(255,170,40,0.9)'); dot(fx + 0.45, fy + 0.24, 0.05 * fl, 'rgba(255,240,170,0.95)');
    spray(t, 6, 3, fx + 0.42, fy + 0.2, 0.5, -0.3, 0.5, -0.5, 0.3, 0.05, '#ffb43c', 9);
  }
  // chimney loop: lead dressed along the apron with a mallet, then a glint
  const T5 = 8, flashAt = (ph) => clamp((ph - 0.5) / 5);
  function chim(t) {
    const ph = t % T5, p = flashAt(ph), hx2 = lerp(2.0, 3.05, p), x = hx2 + 0.62, y = -7.72;
    const tap = Math.abs(Math.sin(t * 9)) * 0.12 * (ph < 5.6 ? 1 : 0);
    const pp = person(x, y, { face: -1, hip: 0.6, legs: KNEEL, lean: 0.5, skin: SKIN[1], hands: [[hx2 + 0.12, -0.36], [hx2 + 0.02, -0.5 - tap]] });
    const [mx, my] = pp.hands[1];
    line([mx, my], [mx - 0.02, my - 0.24], 0.04, '#7a5a3a'); rect(mx - 0.1, my - 0.32, 0.2, 0.1, '#dcdfe3', 0.02);
    for (let i = 0; i < 3; i++) sparkle(2.1 + i * 0.4, -8.08 + (i % 2) * 0.1, 0.12, ss(5.6, 6, ph) * (1 - ss(7.2, 7.6, ph)) * (0.6 + 0.4 * Math.sin(t * 6 + i)));
  }
  // gutter loop: the sagging run spills, the roofer re-hangs it, then water runs to the drain
  const T6 = 8, sagAt = (ph) => ss(0, 0.4, ph) * (1 - ss(3, 4.2, ph));
  function gutters(t) {
    const ph = t % T6, sag = sagAt(ph);
    ladder(6.95, 0, 6.15, EY + 0.25);
    const x = 6.27, y = -4.25;
    const reach = ph > 2.6 && ph < 4.6 ? 1 : 0;
    person(x, y, { face: -1, skin: SKIN[2], hands: reach ? [[5.85, -1.62], [5.7, -1.66 + sag * 0.1]] : [[6.12, -1.25], [6.05, -1.32]] });
    if (sag > 0.15) {
      const ex = 5.95, ey = EY + 0.36 + sag * 0.2;
      ctx.fillStyle = `rgba(58,160,234,${sag})`;
      for (let k = 0; k < 4; k++) { const v = (t * 1.6 + k / 4) % 1; ctx.beginPath(); ctx.ellipse(ex, ey + v * 5.4, 0.05, 0.09, 0, 0, Math.PI * 2); ctx.fill(); }
    }
    if (ph > 4.4) spray(t, 14, 2.2, 5.66, -0.1, 0.7, -0.9, 0.9, 6, 0.4, 0.06, WATER, 21, 0);
  }
  // cleaning loop: the lance sweeps from left to right and the moss goes with it
  const T7 = 11, cleanAt = (ph) => lerp(-6.4, 6.4, clamp((ph - 0.8) / 9));
  function clean(t) {
    const ph = t % T7, cx = cleanAt(ph), x = clamp(cx - 2.0, -4.6, 3.9), y = rowY(1) + 0.02;
    const tipY = -7.1 - 1.0 * (0.5 + 0.5 * Math.sin(t * 2.3)), tip = [Math.min(cx - 0.1, x + 2.3), tipY];
    const p = person(x, y, { face: 1, skin: SKIN[0], lean: 0.05, hands: [[x + 0.3, -1.05], [x + 0.55, -1.2]] });
    line(p.hands[0], tip, 0.05, '#cfd5dc'); dot(tip[0], tip[1], 0.05, INK);
    spray(t, 22, 3, tip[0], tip[1], 0.9, 0.4, 0.9, 1.5, 0.35, 0.05, '#e8f6ff', 31);
    for (let i = 0; i < 6; i++) { const sx = cx - 0.6 - hash(i + 3) * 3.5, sy = rowY(1 + Math.floor(hash(i + 8) * 7)) - 0.15; sparkle(sx, sy, 0.13, (0.5 + 0.5 * Math.sin(t * 4 + i * 2)) * (sx > -hwAt(sy) && sx < hwAt(sy) ? 1 : 0)); }
  }
  const JOBS = [null, inspect, repair, reroof, flat, chim, gutters, clean];
  const LOOP = [0, 0, T2, T3, T4, T5, T6, T7];

  // ---------- labels (screen space, so the text stays crisp at any zoom) ----------
  // [x, y, text, side (-1 left, 1 right), 1 above or -1 below]
  const LABELS = [null, [CX, CY, 'Cracked tile spotted', -1, 1], [CX, CY, 'Leak traced to one tile', -1, 1], [1.1, rowY(4) - 0.1, 'Membrane and treated battens', -1, -1],
    [-7.8, -3.62, 'Torch-on felt, laid to a fall', -1, -1], [2.2, -8.05, 'New lead flashing', -1, 1], [4.6, EY + 0.25, 'Seamless gutter', -1, -1], [-2.6, rowY(6), 'Moss off, coat on', -1, 1]];
  function label(x, y, text, side, up, a) {
    if (a <= 0.02) return;
    const [sx, sy] = toScreen(x, y), left = side < 0, mob = W < 520;
    main.setTransform(dpr, 0, 0, dpr, 0, 0);
    main.globalAlpha = a;
    main.font = `600 ${mob ? 12 : 14}px Archivo, system-ui, sans-serif`;
    const tw = main.measureText(text).width, lx = sx + (left ? -1 : 1) * (mob ? 30 : 44), ly = sy - up * (mob ? 38 : 52);
    main.strokeStyle = RED; main.lineWidth = 1.5; main.beginPath(); main.moveTo(sx, sy); main.lineTo(lx, ly); main.stroke();
    main.fillStyle = '#fff'; main.beginPath(); main.arc(sx, sy, 5, 0, Math.PI * 2); main.fill();
    main.fillStyle = RED; main.beginPath(); main.arc(sx, sy, 3.2, 0, Math.PI * 2); main.fill();
    const bw = tw + 22, bh = mob ? 26 : 30, bx = clamp(left ? lx - bw : lx, 6, W - bw - 6);
    main.fillStyle = '#fff'; main.fillRect(bx, ly - bh / 2, bw, bh);
    main.fillStyle = RED; main.fillRect(left ? bx + bw - 4 : bx, ly - bh / 2, 4, bh);
    main.fillStyle = INK; main.textBaseline = 'middle'; main.fillText(text, bx + (left ? 9 : 13), ly + 1);
    main.globalAlpha = 1;
  }
  // the blueprint notes shown while the drawing fills in
  function notes(a) {
    if (a <= 0.02) return;
    main.setTransform(dpr, 0, 0, dpr, 0, 0); main.globalAlpha = a;
    main.strokeStyle = RED; main.fillStyle = RED; main.lineWidth = 1.2;
    main.font = `600 ${W < 520 ? 11 : 13}px Archivo, system-ui, sans-serif`; main.textBaseline = 'middle'; main.textAlign = 'center';
    const [ax, ay] = toScreen(-5, 0.9), [bx] = toScreen(5, 0.9);
    main.beginPath(); main.moveTo(ax, ay); main.lineTo(bx, ay); main.moveTo(ax, ay - 6); main.lineTo(ax, ay + 6); main.moveTo(bx, ay - 6); main.lineTo(bx, ay + 6); main.stroke();
    main.fillStyle = '#fff'; main.fillRect((ax + bx) / 2 - 30, ay - 9, 60, 18); main.fillStyle = RED; main.fillText('10.0 m', (ax + bx) / 2, ay);
    const [rx, ry] = toScreen(0, RY - 0.9); main.fillText('RIDGE  +9.4 m', rx, ry);
    const [px, py] = toScreen(-HW0 + 0.4, EY - 0.55);
    main.beginPath(); main.arc(px - 12, py + 12, 22, -Math.PI / 2 - 0.2, -0.5, false); main.stroke(); main.textAlign = 'left'; main.fillText('35°', px + 10, py - 8);
    main.textAlign = 'start'; main.globalAlpha = 1;
  }

  // ---------- scroll position: which card sits in the middle of the reading area ----------
  function progress() {
    const mob = innerWidth < 860, top = mob ? pin.getBoundingClientRect().bottom : (bar ? bar.offsetHeight : 0);
    const anchor = top + (innerHeight - top) * 0.5;
    let prev = 0;
    for (let i = 0; i < N; i++) {
      const r = cards[i].getBoundingClientRect(), c = r.top + r.height / 2;
      if (c > anchor) return i === 0 ? 0 : i - 1 + clamp((anchor - prev) / (c - prev));
      prev = c;
    }
    return N - 1;
  }

  let camF = 0, last = performance.now(), active = -1;
  const t0 = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || !W) return;
    const sr = story.getBoundingClientRect();
    if (sr.bottom < 0 || sr.top > innerHeight) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const time = still ? 2.5 : now / 1000;
    const f = progress(), k = Math.min(Math.floor(f), N - 2), target = k + ss(0.25, 0.75, f - k);
    camF += (target - camF) * (still ? 1 : 1 - Math.exp(-dt * 5));
    const wOf = (i) => clamp(1 - Math.abs(camF - i) * 2);
    const tOf = (i) => (LOOP[i] ? (time + i * 1.7) % LOOP[i] : 0);

    // camera
    const k0 = Math.min(Math.floor(camF), N - 2), a = camF - k0;
    const v = VIEW[k0].map((x, j) => lerp(x, VIEW[k0 + 1][j], a));
    S = Math.min(W / v[2], H / v[3]); CXW = v[0]; CYW = v[1];
    const sky = [0, 1].map((j) => mixc(SKY[k0][j], SKY[k0 + 1][j], a));

    // how the house looks right now, blended across the jobs near the camera
    const w = JOBS.map((_, i) => wOf(i)), ph = JOBS.map((_, i) => tOf(i));
    const p2 = ph[2], p3 = ph[3];
    const gap = ss(1.95, 2.1, p2) * (1 - ss(4.25, 4.4, p2));
    const st = {
      cam: camF,
      rain: w[2] + 0.5 * w[6],
      crack: Math.max(w[1], w[2] * ss(0, 0.5, p2) * (1 - ss(1.9, 2.05, p2))),
      tileA: (j, kk, cx) => {
        let off = 0;
        if (w[2] > 0 && j === CRACK.j && kk === CRACK.k) off = Math.max(off, w[2] * gap);
        if (w[3] > 0 && inZone(j, cx)) off = Math.max(off, w[3] * (1 - Math.max(1 - ss(stripAt(j), stripAt(j) + 0.15, p3), ss(layAt(j, cx), layAt(j, cx) + 0.15, p3))));
        return 1 - off;
      },
      flatX: lerp(-5.0, flatAt(ph[4]), w[4]),
      flash: lerp(1, flashAt(ph[5]), w[5]),
      sag: w[6] * sagAt(ph[6]),
      moss: w[7] * ss(0, 0.6, ph[7]),
      cleanX: cleanAt(ph[7]),
      lit: w[7] * 0.85,
    };
    st.puddle = st.flatX < -6.3;

    // paper and grid
    main.setTransform(dpr, 0, 0, dpr, 0, 0);
    main.fillStyle = '#fff'; main.fillRect(0, 0, W, H);
    main.strokeStyle = 'rgba(187,31,17,0.07)'; main.lineWidth = 1; main.beginPath();
    const gs = 28, ox = (W / 2 - CXW * S) % gs, oy = (H * 0.46 - CYW * S) % gs;
    for (let x = ox; x < W; x += gs) { main.moveTo(Math.round(x) + 0.5, 0); main.lineTo(Math.round(x) + 0.5, H); }
    for (let y = oy; y < H; y += gs) { main.moveTo(0, Math.round(y) + 0.5); main.lineTo(W, Math.round(y) + 0.5); }
    main.stroke();

    // the drawing draws itself, then fills with colour from the ground up
    const lineRev = still ? 1 : ss(0, 1, (now - t0) / 1500), fillRev = still ? 1 : ss(0, 1, (now - t0 - 1100) / 1300);
    ctx = main; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    world(main);
    backdrop(st, time, sky, fillRev);
    if (fillRev > 0) {
      ctx.save(); ctx.beginPath(); ctx.rect(-30, lerp(1, -12.5, fillRev), 60, 40); ctx.clip();
      house(st); ctx.restore();
    }
    if (fillRev < 1) {
      ctx.save(); main.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.beginPath(); ctx.rect(0, 0, W * lineRev, H); world(main); ctx.clip();
      ctx.globalAlpha = 1 - fillRev; BP = true; house(st); BP = false; ctx.globalAlpha = 1; ctx.restore();
    }
    rain(st, time);

    // each job's crew on its own layer, faded in and out with the camera
    for (let i = 0; i < N; i++) {
      const fn = i === 0 ? (fillRev > 0.6 ? intro : null) : JOBS[i];
      const alpha = w[i] * (LOOP[i] ? edgeFade(ph[i], LOOP[i], 0.45) : 1);
      if (!fn || alpha <= 0.01) continue;
      lctx.setTransform(1, 0, 0, 1, 0, 0); lctx.clearRect(0, 0, layer.width, layer.height);
      ctx = lctx; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; world(lctx);
      fn(i === 0 ? now : time + i * 1.7);
      ctx = main;
      main.setTransform(1, 0, 0, 1, 0, 0); main.globalAlpha = alpha; main.drawImage(layer, 0, 0); main.globalAlpha = 1;
    }
    for (let i = 1; i < N; i++) if (w[i] > 0.02) label(...LABELS[i], ss(0.5, 1, w[i]));
    notes((1 - 0.6 * fillRev) * (1 - ss(0.05, 0.4, camF)) * lineRev);

    const now2 = Math.round(camF);
    if (now2 !== active) {
      active = now2;
      if (uiCount) uiCount.textContent = String(active).padStart(2, '0');
      if (uiLabel) uiLabel.textContent = NAMES[active] || '';
      if (uiBar) uiBar.style.width = `${(active / (N - 1)) * 100}%`;
      if (now - t0 > 1500) window.zSound?.blip();
    }
  }

  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(pin); else addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
})();
