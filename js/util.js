// Utilidades: formato numérico (es-CO), escape HTML y matemáticas de series.
// Una serie es un arreglo ascendente de [fecha 'YYYY-MM-DD', valor].

const NF = {};
export function fmt(v, d = 2) {
  if (v == null || !isFinite(v)) return '—';
  const k = String(d);
  if (!NF[k]) NF[k] = new Intl.NumberFormat('es-CO', { minimumFractionDigits: d, maximumFractionDigits: d });
  return NF[k].format(v);
}
export function fmtSigned(v, d = 2) {
  if (v == null || !isFinite(v)) return '—';
  const s = fmt(Math.abs(v), d);
  return (v > 0 ? '+' : v < 0 ? '−' : '') + s;
}
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export function esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]); }

export function addDays(dateStr, days) {
  const d = new Date(dateStr + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
export function todayStr() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// Último índice con fecha <= dateStr (búsqueda binaria). -1 si no hay.
export function idxOnOrBefore(s, dateStr) {
  let lo = 0, hi = s.length - 1, ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (s[mid][0] <= dateStr) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}
export function valAt(s, k = 0) {
  if (!s || !s.length) return null;
  const i = s.length - 1 - k;
  return i >= 0 ? s[i][1] : null;
}
export function dateAt(s, k = 0) {
  if (!s || !s.length) return null;
  const i = s.length - 1 - k;
  return i >= 0 ? s[i][0] : null;
}
// Variación relativa desde hace `days` días calendario (respecto al dato k desde el final).
export function changeSince(s, days, k = 0) {
  if (!s || s.length < 2) return null;
  const i = s.length - 1 - k;
  if (i < 1) return null;
  const j = idxOnOrBefore(s, addDays(s[i][0], -days));
  if (j < 0 || j >= i || !s[j][1]) return null;
  return s[i][1] / s[j][1] - 1;
}
// Diferencia absoluta desde hace `days` días (para tasas y spreads).
export function diffSince(s, days, k = 0) {
  if (!s || s.length < 2) return null;
  const i = s.length - 1 - k;
  if (i < 1) return null;
  const j = idxOnOrBefore(s, addDays(s[i][0], -days));
  if (j < 0 || j >= i) return null;
  return s[i][1] - s[j][1];
}
export function ytdChange(s, abs = false) {
  if (!s || s.length < 2) return null;
  const last = s[s.length - 1];
  const y = Number(last[0].slice(0, 4));
  const j = idxOnOrBefore(s, (y - 1) + '-12-31');
  if (j < 0 || j >= s.length - 1) return null;
  return abs ? last[1] - s[j][1] : last[1] / s[j][1] - 1;
}
export function dayChange(s, abs = false, k = 0) {
  if (!s || s.length < 2 + k) return null;
  const a = s[s.length - 1 - k][1], b = s[s.length - 2 - k][1];
  return abs ? a - b : (b ? a / b - 1 : null);
}
export function sma(s, n, k = 0) {
  if (!s) return null;
  const end = s.length - 1 - k;
  if (end - n + 1 < 0) return null;
  let t = 0;
  for (let i = end - n + 1; i <= end; i++) t += s[i][1];
  return t / n;
}
export function smaSeries(s, n) {
  const out = [];
  if (!s || s.length < n) return out;
  let t = 0;
  for (let i = 0; i < s.length; i++) {
    t += s[i][1];
    if (i >= n) t -= s[i - n][1];
    if (i >= n - 1) out.push([s[i][0], t / n]);
  }
  return out;
}
// Percentil (0–100) del dato k dentro de la ventana de `years` años que termina en él.
export function percentile(s, k = 0, years = 3) {
  if (!s) return null;
  const end = s.length - 1 - k;
  if (end < 20) return null;
  const cur = s[end][1];
  const start = addDays(s[end][0], -Math.round(365.25 * years));
  let n = 0, c = 0;
  for (let i = end; i >= 0 && s[i][0] >= start; i--) { n++; if (s[i][1] <= cur) c++; }
  return n >= 20 ? (c / n) * 100 : null;
}
export function realizedVol(s, n, end) {
  if (!s || end - n < 0) return null;
  let m = 0;
  const r = [];
  for (let i = end - n + 1; i <= end; i++) {
    if (!(s[i - 1][1] > 0) || !(s[i][1] > 0)) return null;
    const x = Math.log(s[i][1] / s[i - 1][1]);
    r.push(x); m += x;
  }
  m /= r.length;
  let v = 0;
  for (const x of r) v += (x - m) * (x - m);
  return Math.sqrt((v / (r.length - 1)) * 252) * 100;
}
export function volPercentile(s, k = 0, years = 3, n = 21) {
  if (!s) return null;
  const end = s.length - 1 - k;
  const cur = realizedVol(s, n, end);
  if (cur == null) return null;
  const start = addDays(s[end][0], -Math.round(365.25 * years));
  let cnt = 0, le = 0;
  for (let i = end; i >= n && s[i][0] >= start; i--) {
    const v = realizedVol(s, n, i);
    if (v == null) break;
    cnt++; if (v <= cur) le++;
  }
  return cnt >= 20 ? { vol: cur, pct: (le / cnt) * 100 } : null;
}
export function minMaxSince(s, days) {
  if (!s || !s.length) return null;
  const start = addDays(s[s.length - 1][0], -days);
  let lo = Infinity, hi = -Infinity;
  for (let i = s.length - 1; i >= 0 && s[i][0] >= start; i--) { lo = Math.min(lo, s[i][1]); hi = Math.max(hi, s[i][1]); }
  return isFinite(lo) ? { lo, hi } : null;
}
export function sliceDays(s, days) {
  if (!s || !s.length) return [];
  const j = idxOnOrBefore(s, addDays(s[s.length - 1][0], -days));
  return s.slice(Math.max(0, j));
}
export function avg(arr) {
  const v = arr.filter((x) => x != null && isFinite(x));
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

// Nota metodológica detrás de una «i»: el texto queda oculto en la página y se abre en la hoja inferior.
// Uso: const n = infoNote('Título', html); poner n.btn junto al título y n.div en cualquier parte de la vista.
const INFO_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6v.01"/></svg>';
let infoSeq = 0;
export function infoNote(title, html) {
  const id = 'mt' + (++infoSeq);
  return { btn: `<button type="button" class="ib" data-act="meth" data-v="${id}" data-t="${esc(title)}" aria-label="Cómo se calcula: ${esc(title)}">${INFO_SVG}</button>`,
    div: `<div class="meth" id="${id}" hidden>${html}</div>` };
}
