// «Qué cambió desde tu última visita»: al salir de la app se guarda una foto de las señales en el teléfono;
// al volver (si pasó al menos una hora) se compara con lo de ahora y se muestran los cambios relevantes.
import { esc, fmt } from './util.js';

const KEY = 'bm:visita';
const KINDS = [['apetito', 'Brújula'], ['riesgo', 'Mapa de riesgos'], ['tendencia', 'Tendencia'], ['valoracion', 'Valoración']];
const QUOTES = ['spy', 'ezu', 'emxc', 'colo', 'usdcop', 'dgs10', 'tes10', 'hy', 'brent', 'gold'];
let prev = null, cur = null, dismissed = false;
try { prev = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { prev = null; }

function save() {
  if (!cur) return;
  try { localStorage.setItem(KEY, JSON.stringify({ ...cur, t: Date.now() })); } catch { /* sin espacio o modo privado */ }
}
if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(); });
  window.addEventListener('pagehide', save);
}

const lv = (I) => {
  if (!I || !I.date) return null;
  const v = I.daily(I.date).v;
  return v == null || !isFinite(v) ? null : Math.round(v * 10) / 10;
};

// Foto de las señales de ahora (se llama en cada render con datos reales).
export function snapshot(c) {
  if (!c || c.D.demo || !c.I || !c.I.apetito) return;
  const k = {};
  for (const [id] of KINDS) k[id] = lv(c.I[id]);
  const q = {};
  for (const id of QUOTES) {
    const x = c.q(id);
    if (x && x.value != null && isFinite(x.value)) q[id] = x.value;
  }
  const f = {};
  const Ir = c.I.riesgo;
  if (Ir && Ir.date) {
    const vals = Ir.daily(Ir.date).vals;
    Ir.comps.forEach((x, i) => { const p = vals[i] && vals[i].p; if (p != null && isFinite(p)) f[x.name] = Math.round(p); });
  }
  cur = { scope: c.ui.scope, k, q, f };
}

const nivel = (v) => (v >= 80 ? 'muy alto' : v >= 50 ? 'alto' : 'bajo');
const sgn = (x, d = 1) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${fmt(Math.abs(x), d)}`;

// Cambios relevantes, del más al menos importante.
export function sinceItems(c) {
  if (!prev || !cur || !prev.t) return [];
  const out = [];
  if (prev.scope === cur.scope) {
    for (const [id, name] of KINDS) {
      const a = prev.k && prev.k[id], b = cur.k[id];
      if (a == null || b == null) continue;
      const d = b - a;
      if (Math.abs(d) >= 3) out.push({ w: Math.abs(d) / 3, txt: `${name} ${fmt(a, 0)} → ${fmt(b, 0)}` });
    }
  }
  for (const id of QUOTES) {
    const a = prev.q && prev.q[id], b = cur.q[id];
    if (a == null || b == null || !a) continue;
    const x = c.q(id), it = x && x.it;
    if (!it) continue;
    const name = it.short || it.name;
    if (it.unit === 'rate' || it.unit === 'spread') {
      const bp = (b - a) * 100;
      if (Math.abs(bp) >= 8) out.push({ w: Math.abs(bp) / 10, txt: `${name} ${sgn(bp, 0)} pb` });
    } else {
      const p = (b / a - 1) * 100;
      const th = it.unit === 'fx' ? 0.6 : 1;
      if (Math.abs(p) >= th) out.push({ w: Math.abs(p) / th, txt: `${name} ${sgn(p)} %` });
    }
  }
  for (const [name, b] of Object.entries(cur.f)) {
    const a = prev.f && prev.f[name];
    if (a == null) continue;
    if (nivel(a) !== nivel(b)) out.push({ w: 4, txt: `${name}: ${b > a ? 'sube' : 'baja'} a riesgo ${nivel(b)} (${b})` });
  }
  return out.sort((x, y) => y.w - x.w).slice(0, 6).map((x) => x.txt);
}

export function dismissSince() { dismissed = true; }

export function sinceStrip(c) {
  if (dismissed || !prev || !prev.t || Date.now() - prev.t < 36e5) return '';
  const items = sinceItems(c);
  const d = new Date(prev.t);
  const cuando = d.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' }) + ', ' +
    d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
  return `<section class="since" aria-label="Qué cambió desde tu última visita">
<div class="since-h"><b>Desde tu última visita</b><small>${esc(cuando)}</small><button type="button" class="icon-btn since-x" data-act="since-x" aria-label="Ocultar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
${items.length ? `<ul>${items.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '<p class="note">Sin cambios relevantes en las señales.</p>'}</section>`;
}

// v5.2: «Desde tu última visita» integrado al tablero del inicio (una línea con los 4 cambios más relevantes),
// en lugar de la franja que empujaba hacia abajo la información principal.
export function sinceLine(c) {
  if (dismissed || !prev || !prev.t || Date.now() - prev.t < 36e5) return '';
  const items = sinceItems(c).slice(0, 4);
  const d = new Date(prev.t);
  const cuando = d.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' });
  return `<div class="ex-since" aria-label="Qué cambió desde tu última visita"><span class="ex-sh"><b>Desde tu última visita</b><small>${esc(cuando)}</small></span>
<span class="ex-si">${items.length ? items.map((t) => `<i>${esc(t)}</i>`).join('') : '<i class="q">Sin cambios relevantes</i>'}</span>
<button type="button" class="icon-btn since-x" data-act="since-x" aria-label="Ocultar los cambios desde la última visita"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>`;
}
