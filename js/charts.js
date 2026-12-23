// Gráficos en SVG: brújula (medidor), rosa de riesgos, sparklines y gráfico de línea interactivo.
import { fmt, clamp, esc } from './util.js';

const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
export function fmtDate(d, mode = 'full') {
  if (!d) return '—';
  const [y, m, dd] = d.split('-');
  if (mode === 'month') return `${MES[+m - 1]} ${y.slice(2)}`;
  if (mode === 'short') return `${+dd} ${MES[+m - 1]}`;
  return `${+dd} ${MES[+m - 1]} ${y}`;
}

// ---------- Brújula ----------
const ARCS = [
  ['M34 146 A116 116 0 0 1 55.1 79.3', 'z0'], ['M57.2 76.4 A116 116 0 0 1 112.4 36.3', 'z1'],
  ['M115.9 35.1 A116 116 0 0 1 184.1 35.1', 'z2'], ['M187.6 36.3 A116 116 0 0 1 242.8 76.4', 'z3'],
  ['M244.9 79.3 A116 116 0 0 1 266 146', 'z4']
];
const TICK_MINOR = 'M50.2 130.2L45.3 129.4M53.9 114.8L49.2 113.2M60 100.1L55.6 97.9M68.3 86.6L64.2 83.7M90.6 64.3L87.7 60.2M104.1 56L101.9 51.6M118.8 49.9L117.2 45.2M134.2 46.2L133.4 41.3M165.8 46.2L166.6 41.3M181.2 49.9L182.8 45.2M195.9 56L198.1 51.6M209.4 64.3L212.3 60.2M231.7 86.6L235.8 83.7M240 100.1L244.4 97.9M246.1 114.8L250.8 113.2M249.8 130.2L254.7 129.4';
const TICK_MAJOR = 'M54 146L44 146M82.1 78.1L75 71M150 50L150 40M217.9 78.1L225 71M246 146L256 146';
// Velocímetro con aguja de centro (v5.2): la aguja sale del eje y llega al arco; el número va debajo del eje.
// «gk» identifica el velocímetro para animar su aguja cuando cambia el valor (ver anim.js).
export function gauge(score, label = '', gk = 'main') {
  const has = score != null && isFinite(score);
  const rot = has ? +((clamp(score, 0, 100) - 50) * 1.8).toFixed(1) : 0;
  return `<svg class="gauge" viewBox="0 0 300 206" role="img" aria-label="${esc(label)}" data-gk="${esc(gk)}" data-r="${rot}">
${ARCS.map(([d, c]) => `<path d="${d}" class="arc ${c}"/>`).join('')}
<path d="${TICK_MINOR}" class="tick"/><path d="${TICK_MAJOR}" class="tick major"/>
<text x="34" y="166" class="g-end">Aversión</text><text x="266" y="166" class="g-end">Euforia</text>
${has ? `<g class="ndl" transform="rotate(${rot} 150 146)"><path d="M150 52 L155.5 146 L150 162 L144.5 146 Z" class="needle"/><path d="M150 52 L150 146" class="needle-l"/></g>` : ''}
<circle cx="150" cy="146" r="10" class="hub"/><circle cx="150" cy="146" r="3.6" class="hub-in"/>
<text x="150" y="201" class="g-score">${has ? Math.round(score) : '—'}</text>
</svg>`;
}

// ---------- Sparkline ----------
export function spark(vals, tone = 'neu', w = 56, h = 24) {
  if (!vals || vals.length < 3) return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"></svg>`;
  let lo = Infinity, hi = -Infinity;
  for (const v of vals) { if (v < lo) lo = v; if (v > hi) hi = v; }
  const rg = hi - lo || 1, p = 2;
  const d = vals.map((v, i) => (i ? 'L' : 'M') + (p + (i * (w - 2 * p)) / (vals.length - 1)).toFixed(1) + ' ' + (p + (1 - (v - lo) / rg) * (h - 2 * p)).toFixed(1)).join('');
  return `<svg class="spark ${tone}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}"/></svg>`;
}

// ---------- Barra de zonas (0–100, cinco tramos) con marcador de hoy y del período anterior ----------
export function zoneBar(v, prev, label = '') {
  const has = v != null && isFinite(v);
  const pv = prev != null && isFinite(prev);
  const L = (x) => Math.max(1, Math.min(99, x)).toFixed(1);
  return `<span class="zbar" role="img" aria-label="${esc(label)}">${pv ? `<i class="zb-prev" style="left:${L(prev)}%"></i>` : ''}${has ? `<i class="zb-mk" style="left:${L(v)}%"></i>` : ''}</span>`;
}

// ---------- Telaraña de riesgos: un eje por foco; hacia afuera, más riesgo ----------
// pts (en un orden fijo): [{ sn, name, x (nivel 0–100), prev (nivel del período anterior), tone, state }]
// Área llena = ahora; línea punteada = período anterior. Bandas de fondo con los cortes de riesgo (40, 60 y 80).
export function riskRadar(pts, opt = {}) {
  const P0 = pts.filter((p) => p.x != null && isFinite(p.x));
  const n = P0.length;
  if (n < 3) return '';
  const W = 380, H = 300, cx = 190, cy = 150, R = 100;
  const ang = (i) => -Math.PI / 2 + (2 * Math.PI * i) / n;
  const pt = (i, v) => [cx + R * (Math.max(0, Math.min(100, v)) / 100) * Math.cos(ang(i)), cy + R * (Math.max(0, Math.min(100, v)) / 100) * Math.sin(ang(i))];
  const path = (vals) => vals.map((v, i) => pt(i, v)).map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('') + 'Z';
  const ring = (v) => path(Array(n).fill(v));
  const bands = `<path d="${ring(60)}${ring(40)}" class="rd-b2" fill-rule="evenodd"/><path d="${ring(80)}${ring(60)}" class="rd-b3" fill-rule="evenodd"/>` +
    `<path d="${ring(100)}${ring(80)}" class="rd-b4" fill-rule="evenodd"/>`;
  const rings = [20, 40, 60, 80].map((v) => `<path d="${ring(v)}" class="rd-ring"/>`).join('') + `<path d="${ring(100)}" class="rd-ring o"/>`;
  const spokes = P0.map((_, i) => { const [x, y] = pt(i, 100); return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" class="rd-sp"/>`; }).join('');
  // Escala sobre el eje de arriba, corrida a la derecha para no tapar la línea.
  const scale = [40, 60, 80].map((v) => `<text x="${cx + 4}" y="${(cy - R * v / 100 + 3.5).toFixed(1)}" class="rd-t">${v}</text>`).join('');
  const hasPrev = P0.some((p) => p.prev != null && isFinite(p.prev));
  const prev = hasPrev ? `<path d="${path(P0.map((p) => (p.prev != null && isFinite(p.prev) ? p.prev : p.x)))}" class="rd-prev"/>` : '';
  const now = `<path d="${path(P0.map((p) => p.x))}" class="rd-now"/>`;
  const marks = P0.map((p, i) => {
    const [x, y] = pt(i, p.x);
    const a = ang(i), c = Math.cos(a), sn = Math.sin(a);
    const lx = cx + (R + 14) * c, ly = cy + (R + 14) * sn;
    const anchor = Math.abs(c) < 0.25 ? 'middle' : c > 0 ? 'start' : 'end';
    const [o1, o2] = sn < -0.6 ? [-13, -1] : sn > 0.6 ? [10, 23] : [-3, 10];
    const d = p.prev != null && isFinite(p.prev) ? p.x - p.prev : null;
    const val = `${Math.round(p.x)}${d != null && Math.abs(d) >= 0.5 ? ` · ${d > 0 ? '+' : '−'}${Math.abs(Math.round(d))}` : ''}`;
    const tip = `${p.name}: nivel ${Math.round(p.x)}${d == null ? '' : `, antes ${Math.round(p.prev)}`} (${p.state})`;
    return `<g class="rd-p t-${p.tone}"><title>${esc(tip)}</title><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" class="rd-dot"/>` +
      `<text x="${lx.toFixed(1)}" y="${(ly + o1).toFixed(1)}" class="rd-n" text-anchor="${anchor}">${esc(p.sn)}</text>` +
      `<text x="${lx.toFixed(1)}" y="${(ly + o2).toFixed(1)}" class="rd-v" text-anchor="${anchor}">${esc(val)}</text></g>`;
  }).join('');
  const desc = P0.map((p) => `${p.name}: ${Math.round(p.x)}${p.prev != null && isFinite(p.prev) ? ` (antes ${Math.round(p.prev)})` : ''}`).join('; ');
  return `<svg class="rd" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.label || 'Telaraña de riesgos')}: ${esc(desc)}">${bands}${rings}${spokes}${scale}${prev}${now}${marks}</svg>`;
}

// ---------- Mapa de riesgos: nivel (eje horizontal) frente a su cambio en el horizonte (eje vertical) ----------
// pts: [{ sn, name, x (0–100), y (cambio en puntos), tone, state }]
// Cuadrantes con color por riesgo: alto (alerta), moderado (vigilar y alivio) y bajo (calma). Los ejes llevan su
// propia escala de color: nivel de verde a rojo (→) y cambio de verde (cede) a rojo (sube).
let mqN = 0;
export function riskMatrix(pts, opt = {}) {
  const W = 360, H = 286, L = 44, R = 12, T = 14, B = 46;
  const pw = W - L - R, ph = H - T - B;
  const id = `mq${++mqN}`;
  const vals = pts.filter((p) => p.x != null && isFinite(p.x));
  const m = Math.max(10, ...vals.map((p) => (isFinite(p.y) ? Math.abs(p.y) : 0)));
  const ym = Math.ceil(m / 5) * 5;
  const X = (x) => L + (Math.max(0, Math.min(100, x)) / 100) * pw;
  const Y = (y) => T + (1 - (Math.max(-ym, Math.min(ym, isFinite(y) ? y : 0)) + ym) / (2 * ym)) * ph;
  const cx = X(50), cy = Y(0);
  const defs = `<defs>
<radialGradient id="${id}a" cx="1" cy="0" r="1.25"><stop offset="0" stop-color="var(--critical)" stop-opacity=".42"/><stop offset="1" stop-color="var(--serious)" stop-opacity=".10"/></radialGradient>
<radialGradient id="${id}c" cx="0" cy="1" r="1.25"><stop offset="0" stop-color="var(--good)" stop-opacity=".30"/><stop offset="1" stop-color="var(--good)" stop-opacity=".05"/></radialGradient>
<linearGradient id="${id}x" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="var(--good)"/><stop offset=".45" stop-color="var(--warn)"/><stop offset=".75" stop-color="var(--serious)"/><stop offset="1" stop-color="var(--critical)"/></linearGradient>
<linearGradient id="${id}y" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--critical)"/><stop offset=".5" stop-color="var(--t3)"/><stop offset="1" stop-color="var(--good)"/></linearGradient></defs>`;
  const q = (x, y, w, h, fill, cls) => `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" ${fill ? `fill="${fill}"` : ''} class="${cls}"/>`;
  const quads = q(L, T, cx - L, cy - T, '', 'mq-vig') + q(cx, T, L + pw - cx, cy - T, `url(#${id}a)`, 'mq-ale') +
    q(L, cy, cx - L, T + ph - cy, `url(#${id}c)`, 'mq-cal') + q(cx, cy, L + pw - cx, T + ph - cy, '', 'mq-ali');
  const ql = `<text x="${L + 7}" y="${T + 14}" class="mq-l q-mod">VIGILAR</text><text x="${L + 7}" y="${T + 25}" class="mq-s">bajo y sube</text>` +
    `<text x="${L + pw - 7}" y="${T + 14}" class="mq-l q-alt" text-anchor="end">ALERTA</text><text x="${L + pw - 7}" y="${T + 25}" class="mq-s" text-anchor="end">alto y sube</text>` +
    `<text x="${L + 7}" y="${T + ph - 18}" class="mq-l q-baj">CALMA</text><text x="${L + 7}" y="${T + ph - 7}" class="mq-s">bajo y cede</text>` +
    `<text x="${L + pw - 7}" y="${T + ph - 18}" class="mq-l q-mod" text-anchor="end">ALIVIO</text><text x="${L + pw - 7}" y="${T + ph - 7}" class="mq-s" text-anchor="end">alto y cede</text>`;
  // Ejes: líneas medias y barras de color con su escala.
  const by = T + ph + 6, bx = L - 10;
  const axes = `<rect x="${L}" y="${T}" width="${pw}" height="${ph}" class="mq-frame"/>` +
    `<line x1="${cx}" x2="${cx}" y1="${T}" y2="${T + ph}" class="mq-ax"/><line x1="${L}" x2="${L + pw}" y1="${cy}" y2="${cy}" class="mq-ax"/>` +
    `<rect x="${L}" y="${by}" width="${pw}" height="5" rx="2.5" fill="url(#${id}x)"/>` +
    `<rect x="${bx}" y="${T}" width="5" height="${ph}" rx="2.5" fill="url(#${id}y)"/>` +
    `<text x="${bx - 4}" y="${T + 8}" class="mq-t" text-anchor="end">+${ym}</text><text x="${bx - 4}" y="${cy + 3.5}" class="mq-t" text-anchor="end">0</text><text x="${bx - 4}" y="${T + ph}" class="mq-t" text-anchor="end">−${ym}</text>` +
    `<text x="${L}" y="${by + 17}" class="mq-t">0 · bajo</text><text x="${cx}" y="${by + 17}" class="mq-t" text-anchor="middle">50</text><text x="${L + pw}" y="${by + 17}" class="mq-t" text-anchor="end">alto · 100</text>` +
    `<text x="${L + pw / 2}" y="${H - 2}" class="mq-t mq-tt" text-anchor="middle">Nivel: percentil a ${opt.years || 5} años →</text>` +
    `<text x="9" y="${T + ph / 2}" class="mq-t mq-tt" text-anchor="middle" transform="rotate(-90 9 ${T + ph / 2})">Cambio (pts) →</text>`;
  // Puntos superpuestos: se separan unos píxeles en vertical (la lista de abajo da los valores exactos).
  const P = vals.map((p) => ({ p, px: X(p.x), py: Y(p.y) })).sort((a, b) => a.px - b.px || a.py - b.py);
  P.forEach((d, i) => {
    for (let k = 0; k < 4; k++) {
      const near = P.slice(0, i).find((o) => Math.abs(o.px - d.px) < 11 && Math.abs(o.py - d.py) < 11);
      if (!near) break;
      d.py = Math.min(T + ph - 6, Math.max(T + 6, near.py + (d.py >= near.py ? 11 : -11)));
    }
  });
  // Etiquetas sin choques: se prueban posiciones a la derecha, a la izquierda, arriba y abajo de cada punto.
  const boxes = P.map((d) => ({ x: d.px - 7, y: d.py - 7, w: 14, h: 14 }));
  // Los nombres de los cuadrantes también ocupan lugar: las etiquetas de los puntos los evitan.
  for (const [x, y] of [[L + 3, T + 3], [L + pw - 75, T + 3], [L + 3, T + ph - 30], [L + pw - 75, T + ph - 30]]) boxes.push({ x, y, w: 72, h: 27 });
  const hit = (b) => boxes.some((o) => b.x < o.x + o.w && b.x + b.w > o.x && b.y < o.y + o.h && b.y + b.h > o.y);
  const inside = (b) => b.x >= L - 2 && b.x + b.w <= L + pw + 2 && b.y >= T && b.y + b.h <= T + ph;
  const marks = P.map((d) => {
    const { p, px, py } = d;
    const w = 6.7 * String(p.sn).length + 4, h = 13;
    const cands = [{ x: px + 9, y: py - 8, a: 'start' }, { x: px - 9 - w, y: py - 8, a: 'end' }, { x: px - w / 2, y: py - 22, a: 'middle' }, { x: px - w / 2, y: py + 9, a: 'middle' }];
    for (const dy of [-13, 13, -26, 26, -39, 39, -52, 52]) cands.push({ x: px + 9, y: py - 8 + dy, a: 'start' }, { x: px - 9 - w, y: py - 8 + dy, a: 'end' });
    // Si ninguna posición queda libre, la que menos se superpone.
    const over = (b) => boxes.reduce((t, o) => t + Math.max(0, Math.min(b.x + b.w, o.x + o.w) - Math.max(b.x, o.x)) * Math.max(0, Math.min(b.y + b.h, o.y + o.h) - Math.max(b.y, o.y)), 0);
    const ins = cands.filter((k) => inside({ x: k.x, y: k.y, w, h }));
    let c = ins.find((k) => !hit({ x: k.x, y: k.y, w, h })) || ins.sort((m, n) => over({ x: m.x, y: m.y, w, h }) - over({ x: n.x, y: n.y, w, h }))[0] || cands[0];
    boxes.push({ x: c.x, y: c.y, w, h });
    const lx = c.a === 'start' ? c.x : c.a === 'end' ? c.x + w : c.x + w / 2;
    const tip = `${p.name}: nivel ${Math.round(p.x)}, cambio ${p.y >= 0 ? '+' : '−'}${Math.abs(Math.round(p.y))} pts (${p.state})`;
    const lead = Math.abs(c.y + 8 - py) > 10 && c.a !== 'middle' ? `<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${(c.a === 'start' ? c.x - 1 : c.x + w + 1).toFixed(1)}" y2="${(c.y + 8).toFixed(1)}" class="mq-ld"/>` : '';
    return `<g class="mq-p t-${p.tone}"><title>${esc(tip)}</title>${lead}<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="6" class="mq-dot"/>` +
      `<text x="${lx.toFixed(1)}" y="${(c.y + 11).toFixed(1)}" class="mq-n" text-anchor="${c.a}">${esc(p.sn)}</text></g>`;
  }).join('');
  const desc = vals.map((p) => `${p.name}: nivel ${Math.round(p.x)}, ${p.state.toLowerCase()}`).join('; ');
  return `<svg class="mq" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.label || 'Mapa de riesgos')}: ${esc(desc)}">${defs}${quads}${axes}${ql}${marks}</svg>`;
}

// ---------- Gráfico de línea interactivo ----------
function niceStep(x) {
  const e = Math.pow(10, Math.floor(Math.log10(x)));
  const f = x / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
}
function ticks(lo, hi, n = 4) {
  if (!(hi > lo)) { hi = lo + 1; lo = lo - 1; }
  let step = niceStep((hi - lo) / n);
  let a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step;
  let guard = 0;
  while ((b - a) / step > 6 && guard++ < 10) { step = niceStep(step * 1.05); a = Math.floor(lo / step) * step; b = Math.ceil(hi / step) * step; }
  const vals = [];
  for (let v = a; v <= b + step / 2; v += step) vals.push(v);
  return { lo: a, hi: b, vals, step };
}

const observers = new Set();
export function disconnectCharts() { observers.forEach((o) => o.disconnect()); observers.clear(); }

export function mountLine(el, opt) {
  const { s, ma, fmtV } = opt;
  const draw = () => {
    const W = Math.round(el.clientWidth), H = Math.round(el.clientHeight);
    if (!s || s.length < 3) { el.innerHTML = '<p class="empty">Aún no hay historia suficiente para graficar.</p>'; return; }
    if (W < 80) return;
    const padR = opt.fixed ? 30 : 52, padT = opt.fixed ? 8 : 12, padB = 24;
    const pw = W - padR, ph = H - padT - padB;
    const maMap = ma && ma.length ? new Map(ma) : null;
    const mav = maMap ? s.map((p) => (maMap.has(p[0]) ? maMap.get(p[0]) : null)) : null;
    let lo = Infinity, hi = -Infinity;
    for (const p of s) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); }
    if (mav) for (const v of mav) if (v != null) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    const t = opt.fixed ? { lo: opt.fixed[0], hi: opt.fixed[1], vals: H < 150 ? [0, 50, 100] : [0, 20, 40, 60, 80, 100], step: 20 } : ticks(lo, hi, 4);
    const X = (i) => (i / (s.length - 1)) * pw;
    const Y = (v) => padT + (1 - (v - t.lo) / (t.hi - t.lo)) * ph;
    const line = s.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('');
    const area = `${line}L${pw} ${padT + ph}L0 ${padT + ph}Z`;
    let maPath = '';
    if (mav) { let on = false; mav.forEach((v, i) => { if (v == null) { on = false; return; } maPath += (on ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1); on = true; }); }
    const dec = t.step >= 1 ? (Number.isInteger(t.step) ? 0 : 1) : (t.step >= 0.1 ? 1 : t.step >= 0.01 ? 2 : 3);
    const grid = t.vals.map((v) => `<line x1="0" x2="${pw}" y1="${Y(v).toFixed(1)}" y2="${Y(v).toFixed(1)}" class="c-grid"/><text x="${W}" y="${(Y(v) + 3.5).toFixed(1)}" class="c-ylab">${fmt(v, dec)}</text>`).join('');
    const span = (new Date(s[s.length - 1][0]) - new Date(s[0][0])) / 864e5;
    const mode = span > 200 ? 'month' : 'short';
    const mid = Math.floor((s.length - 1) / 2);
    const xl = `<text x="0" y="${H - 6}" class="c-xlab" text-anchor="start">${fmtDate(s[0][0], mode)}</text>` +
      (W > 260 ? `<text x="${(pw / 2).toFixed(1)}" y="${H - 6}" class="c-xlab" text-anchor="middle">${fmtDate(s[mid][0], mode)}</text>` : '') +
      `<text x="${pw}" y="${H - 6}" class="c-xlab" text-anchor="end">${fmtDate(s[s.length - 1][0], mode)}</text>`;
    // Ventana del horizonte (Día, Semana o Mes dentro de una serie más larga).
    let hl = '';
    if (opt.hl && opt.hl[0] > s[0][0]) {
      const i0 = s.findIndex((p) => p[0] >= opt.hl[0]);
      if (i0 > 0) { const x0 = X(Math.max(0, i0 - 0.5)); hl = `<rect x="${x0.toFixed(1)}" y="${padT}" width="${Math.max(3, pw - x0).toFixed(1)}" height="${ph}" class="c-hl"/>`; }
    }
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(opt.label || 'Gráfico')}">
${hl}${grid}<path d="${area}" class="c-area"/>${maPath ? `<path d="${maPath}" class="c-ma"/>` : ''}<path d="${line}" class="c-line"/>
${xl}<g class="c-xh" style="display:none"><line x1="0" x2="0" y1="${padT}" y2="${padT + ph}"/><circle r="5" cx="0" cy="0"/></g>
<rect x="0" y="0" width="${pw}" height="${padT + ph}" fill="transparent" class="c-hit"/></svg><div class="c-tip" hidden></div>`;
    const svg = el.querySelector('svg'), xh = svg.querySelector('.c-xh'), tip = el.querySelector('.c-tip');
    const ln = xh.querySelector('line'), dot = xh.querySelector('circle');
    const move = (ev) => {
      const r = svg.getBoundingClientRect();
      const i = Math.round(clamp((ev.clientX - r.left) / (pw * (r.width / W)), 0, 1) * (s.length - 1));
      const x = X(i), y = Y(s[i][1]);
      xh.style.display = '';
      ln.setAttribute('x1', x); ln.setAttribute('x2', x);
      dot.setAttribute('cx', x); dot.setAttribute('cy', y);
      const m = mav && mav[i] != null ? `<span>Media: ${esc(fmtV(mav[i]))}</span>` : '';
      tip.innerHTML = `<b>${esc(fmtV(s[i][1]))}</b><span>${fmtDate(s[i][0])}</span>${m}`;
      tip.hidden = false;
      tip.style.left = clamp(x, 64, W - 64) + 'px';
    };
    const hide = () => { xh.style.display = 'none'; tip.hidden = true; };
    svg.addEventListener('pointermove', move);
    svg.addEventListener('pointerdown', move);
    svg.addEventListener('pointerleave', hide);
  };
  const ro = new ResizeObserver(() => draw());
  ro.observe(el);
  observers.add(ro);
  draw();
}

// ---------- Velocímetro de riesgo (escala SRRI): 3 zonas × 3 escalones, aguja del simulado y marca del benchmark ----------
// steps: lista de {lo, hi, zone, sub} (ver portafolio.js). vp/vb: volatilidad anual (fracción). Cada escalón ocupa 20°.
export function riskGauge(steps, vp, vb, center = {}) {
  const cx = 150, cy = 146, r = 108, n = steps.length, span = 180 / n;
  const uid = 'rg' + Math.random().toString(36).slice(2, 7);
  const pos = (v) => {
    if (v == null || !isFinite(v)) return null;
    for (let i = 0; i < n; i++) { const s = steps[i]; if (v < s.hi || i === n - 1) return i + Math.max(0, Math.min(1, (v - s.lo) / (s.hi - s.lo))); }
    return n;
  };
  const P = (deg, rr = r) => { const a = deg * Math.PI / 180; return [cx + rr * Math.cos(a), cy - rr * Math.sin(a)]; };
  const arc = (d0, d1, rr = r) => { const [x0, y0] = P(d0, rr), [x1, y1] = P(d1, rr); return `M${x0.toFixed(1)} ${y0.toFixed(1)}A${rr} ${rr} 0 0 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
  const segs = steps.map((s, i) => {
    const gapL = i > 0 && steps[i - 1].zone !== s.zone ? 1.6 : 0.5, gapR = i < n - 1 && steps[i + 1].zone !== s.zone ? 1.6 : 0.5;
    return `<path d="${arc(180 - i * span - gapL, 180 - (i + 1) * span + gapR)}" class="rg-seg rz${s.zone} rs${s.sub}"/>`;
  }).join('');
  // Nombres de las zonas siguiendo la curva, por fuera de la banda.
  const zl = ['Conservador', 'Moderado', 'Agresivo'].map((t, z) => `<path id="${uid}z${z}" d="${arc(180 - z * 3 * span, 180 - (z + 1) * 3 * span, r + 17)}" fill="none"/>` +
    `<text class="rg-zl"><textPath href="#${uid}z${z}" startOffset="50%" text-anchor="middle">${t}</textPath></text>`).join('');
  const tick = (i, t, inside = true) => { const d = 180 - i * span; const [x0, y0] = P(d, r - 11), [x1, y1] = P(d, r - 17), [tx, ty] = P(d, r - 27);
    return `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" class="rg-tk"/>${inside ? `<text x="${tx.toFixed(1)}" y="${(ty + 4).toFixed(1)}" class="rg-tl" text-anchor="middle">${t}</text>` : ''}`; };
  const ends = `<text x="${(cx - r).toFixed(1)}" y="${cy + 16}" class="rg-tl" text-anchor="middle">0 %</text><text x="${(cx + r).toFixed(1)}" y="${cy + 16}" class="rg-tl" text-anchor="middle">40 %</text>`;
  const ticks = tick(3, '5 %') + tick(6, '10 %') + ends;
  const pp = pos(vp), pb = pos(vb);
  // Simulado: puntero sobre la banda (como el de la Brújula de Inicio). Benchmark: punto gris sobre la banda.
  const needle = pp == null ? '' : `<g class="rg-np" transform="rotate(${(pp * span - 90).toFixed(1)} ${cx} ${cy})"><path d="M${cx} ${cy - r + 12} L${cx - 8} ${cy - r - 16} L${cx + 8} ${cy - r - 16} Z"/></g>`;
  const bmark = pb == null ? '' : (() => { const [x, y] = P(180 - pb * span, r); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6.5" class="rg-nb"/>`; })();
  return `<svg class="rgauge" viewBox="0 0 300 172" role="img" aria-label="${esc(center.aria || 'Nivel de riesgo')}">${segs}${ticks}${zl}${bmark}${needle}
${center.lines && center.lines.length === 2
    ? `<text x="${cx}" y="${cy - 38}" class="rg-l">${esc(center.lines[0])}</text><text x="${cx}" y="${cy - 13}" class="rg-l">${esc(center.lines[1])}</text><text x="${cx}" y="${cy + 10}" class="rg-s">${esc(center.sub || '')}</text>`
    : `<text x="${cx}" y="${cy - 32}" class="rg-l">${esc(center.label || '—')}</text><text x="${cx}" y="${cy - 12}" class="rg-s">${esc(center.sub || '')}</text>`}</svg>`;
}
