// Orquestación de datos: caché local primero (arranque instantáneo), luego actualización por fuente.
import { FRED_IDS, ETFS, TD_QUOTES, TTL, YF_QUOTES, YF_HIST, VAL_URL, RET_URL, CAL_URL, WIRP_URL, ALR_URL, MH_URL, UT_URL, UTE_URL, PVF_URL } from './config.js';
import { decodeRet } from './portafolio.js';
import { cache, settings, meta } from './store.js';
import * as api from './api.js';
import { demoData } from './demo.js';
import { addDays, todayStr } from './util.js';

export const D = {
  fred: {}, tdHist: {}, trm: null, fh: {}, tdq: {}, news: [], coNews: [], gNews: [], yf: {}, yfHist: {}, val: null, ret: null, cal: null, wirp: null, alr: null,
  demo: false, loading: 0, version: 0,
  status: { fred: { state: 'idle' }, fh: { state: 'idle' }, td: { state: 'idle' }, trm: { state: 'idle' }, news: { state: 'idle' }, conews: { state: 'idle' }, gnews: { state: 'idle' }, yf: { state: 'idle' }, val: { state: 'idle' }, ret: { state: 'idle' }, cal: { state: 'idle' }, wirp: { state: 'idle' }, alr: { state: 'idle' }, mh: { state: 'idle' } }
};

export function hasAnyKey(s = settings.get()) {
  return !!(s.keys.fred || s.keys.finnhub || s.keys.twelvedata);
}

function reset() {
  D.fred = {}; D.tdHist = {}; D.trm = null; D.fh = {}; D.tdq = {}; D.news = []; D.coNews = []; D.gNews = []; D.yf = {}; D.yfHist = {};
}

// ---------- Datos de Valoración (proceso diario en GitHub) ----------
// Series compactas: d0 = primera fecha, dd = días entre datos, v = valores.
function decSerie(c) {
  if (!c || !c.dd) return null;
  let t = Date.parse(c.d0 + 'T00:00:00Z');
  const out = new Array(c.v.length);
  for (let i = 0; i < c.v.length; i++) { t += c.dd[i] * 864e5; out[i] = [new Date(t).toISOString().slice(0, 10), c.v[i]]; }
  return out;
}
export function decodeVal(j) {
  if (!j || !j.regiones) return null;
  const meta = (c) => (c ? { nombre: c.nombre, sentido: c.sentido, unidad: c.unidad, fuente: c.fuente, nota: c.nota, ultimo: c.ultimo, n_obs: c.n_obs, obs: c.obs, en_construccion: !!c.en_construccion, detalle: c.detalle } : null);
  const R = {};
  // v5.3: Latinoamérica y Asia sin China vienen aparte («regiones_em») para no cambiar la app publicada.
  for (const [r, x] of Object.entries({ ...j.regiones, ...(j.regiones_em || {}) })) {
    R[r] = { nombre: x.nombre, rv: decSerie(x.rv), bono: decSerie(x.bono), fxn: decSerie(x.fx && x.fx.nominal), fxr: decSerie(x.fx && x.fx.real),
      meta: { rv: meta(x.rv), bono: meta(x.bono), fxn: meta(x.fx && x.fx.nominal), fxr: meta(x.fx && x.fx.real) } };
  }
  const extra = {};
  for (const [k, c] of Object.entries(j.extra || {})) if (c && c.dd) extra[k] = decSerie(c);
  // v5.3: curva de TES (1, 5 y 10 años), tasas reales (UVR), inflación implícita y pendiente 10 − 1 años.
  const T = { tes: {}, uvr: {}, be: {}, meta: {} };
  const X = j.extra || {};
  for (const [pl, c] of Object.entries(X.tes || {})) { T.tes[pl] = decSerie(c); T.meta['tes' + pl] = meta(c); }
  for (const [pl, c] of Object.entries(X.tes_uvr || {})) { T.uvr[pl] = decSerie(c); T.meta['uvr' + pl] = meta(c); }
  for (const [pl, c] of Object.entries(X.inflacion_implicita || {})) { T.be[pl] = decSerie(c); T.meta['be' + pl] = meta(c); }
  if (T.tes['10'] && T.tes['1']) {
    const m1 = new Map(T.tes['1']);
    T.slope = T.tes['10'].filter(([d]) => m1.has(d)).map(([d, v]) => [d, +(v - m1.get(d)).toFixed(3)]);
  }
  return { generado: j.generado, pesos: j.pesos_global || {}, pesosNota: j.pesos_global_nota || '', pesosEmx: j.pesos_emx || {}, R, extra, T };
}
async function loadVal(force, onUpdate) {
  if (!force && D.val && cache.fresh('val', TTL.val)) return;
  D.status.val = { state: 'loading' };
  try {
    const r = await fetch(VAL_URL, { cache: 'no-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    const v = decodeVal(j);
    if (!v) throw new Error('formato no reconocido');
    D.val = v; cache.set('val', j);
    D.status.val = { state: 'ok', t: Date.now(), gen: j.generado };
  } catch (e) { D.status.val = errStatus(e); }
  bump(onUpdate);
}

// ---------- Series de retorno del portafolio (proceso diario en GitHub) ----------
// Son ~260 KB: se guardan en el almacenamiento de archivos del navegador (Cache Storage), no en localStorage.
const BIG = 'bm-datos';
async function bigGet(key) {
  try { const c = await caches.open(BIG); const r = await c.match(key); return r ? await r.json() : null; } catch { return null; }
}
async function bigPut(key, obj, t) {
  try { const c = await caches.open(BIG); await c.put(key, new Response(JSON.stringify(obj), { headers: { 'content-type': 'application/json', 'x-t': String(t) } })); } catch { /* sin almacenamiento */ }
}
async function bigAge(key) {
  try { const c = await caches.open(BIG); const r = await c.match(key); return r ? Date.now() - +(r.headers.get('x-t') || 0) : Infinity; } catch { return Infinity; }
}
// Archivos públicos de GitHub guardados en Cache Storage: portafolio, calendario económico y tasas esperadas.
const BIGS = {
  ret: { url: RET_URL, dec: decodeRet, ttl: TTL.ret },
  cal: { url: CAL_URL, dec: (j) => (j && j.eventos ? j : null), ttl: TTL.cal },
  wirp: { url: WIRP_URL, dec: (j) => (j && j.regiones ? j : null), ttl: TTL.cal },
  alr: { url: ALR_URL, dec: (j) => (j && j.estado ? j : null), ttl: TTL.alr },
  mh: { url: MH_URL, dec: (j) => (j && (j.global || j.colombia) ? j : null), ttl: TTL.mh },
  ut: { url: UT_URL, dec: (j) => (j && j.regiones ? j : null), ttl: TTL.ut, v: 2 },
  // Por sector y por acción (~150 KB): solo se descarga al entrar a Utilidades.
  ute: { url: UTE_URL, dec: (j) => (j && j.regiones && j.empresas ? j : null), ttl: TTL.ut },
  pvf: { url: PVF_URL, dec: (j) => (j && j.fecha && j.productos ? j : null), ttl: TTL.ut }
};
const bigLoaded = {};
async function loadBig(k, force, onUpdate) {
  const B = BIGS[k], key = `/${k}${B.v ? '-v' + B.v : ''}.json`;
  if (!bigLoaded[k]) {
    bigLoaded[k] = true;
    const j = await bigGet(key);
    if (j && !D[k]) { D[k] = B.dec(j); bump(onUpdate); }
  }
  if (!force && D[k] && (await bigAge(key)) < B.ttl) return;
  D.status[k] = { state: 'loading' };
  try {
    const r = await fetch(B.url, { cache: 'no-cache' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    const v = B.dec(j);
    if (!v) throw new Error('formato no reconocido');
    D[k] = v; await bigPut(key, j, Date.now());
    D.status[k] = { state: 'ok', t: Date.now(), gen: j.generado };
  } catch (e) { D.status[k] = errStatus(e); }
  bump(onUpdate);
}
export const loadRet = (force, onUpdate) => loadBig('ret', force, onUpdate);
// Utilidades: los dos archivos (el de sectores y acciones solo cuando se pide).
export const loadUt = (force, onUpdate) => Promise.allSettled(['ut', 'ute'].map((k) => loadBig(k, force, onUpdate)));
const loadPub = (force, onUpdate) => Promise.allSettled(['ret', 'cal', 'wirp', 'alr', 'mh', 'ut', 'pvf', ...(bigLoaded.ute ? ['ute'] : [])].map((k) => loadBig(k, force, onUpdate)));

export function hydrate() {
  reset();
  // v2 necesita 10 años de historia: la caché anterior (3 años) se descarta una sola vez.
  if (meta.get('cachev', 1) < 2) { cache.clear(); meta.set('cachev', 2); }
  for (const id of FRED_IDS) { const e = cache.get('fred:' + id); if (e) D.fred[id] = e.d; }
  for (const s of ETFS) { const e = cache.get('tdh:' + s); if (e) D.tdHist[s] = e.d; }
  const t = cache.get('trm'); if (t) D.trm = t.d;
  const q = cache.get('fhq'); if (q) D.fh = q.d;
  const tq = cache.get('tdq'); if (tq) D.tdq = tq.d;
  const n = cache.get('news'); if (n) D.news = n.d;
  const cn = cache.get('conews'); if (cn) D.coNews = cn.d;
  const gn = cache.get('gnews'); if (gn) D.gNews = gn.d;
  const yq = cache.get('yfq'); if (yq) D.yf = yq.d;
  for (const s of YF_HIST) { const e = cache.get('yfh:' + s); if (e) D.yfHist[s] = e.d; }
  const vl = cache.get('val'); if (vl) D.val = decodeVal(vl.d);
  D.version++;
}

async function pool(items, size, fn) {
  const queue = items.slice();
  const workers = Array.from({ length: Math.min(size, queue.length) }, async () => {
    while (queue.length) { const it = queue.shift(); await fn(it); }
  });
  await Promise.all(workers);
}
function bump(onUpdate) { D.version++; onUpdate && onUpdate(); }

// Historias largas (10 años): se descargan completas una vez al mes; entre tanto solo se pide el tramo reciente
// y se une a lo guardado. Así cada actualización pesa unos pocos KB y no gasta el ancho de banda del sitio.
const FULL_EVERY = 30 * 864e5;
function needFull(k, have) { return !have || have.length < 30 || Date.now() - meta.get('full:' + k, 0) > FULL_EVERY; }
function markFull(k) { meta.set('full:' + k, Date.now()); }
function merge(old, fresh) {
  if (!fresh || !fresh.length) return old;
  if (!old || !old.length) return fresh;
  const cut = fresh[0][0];
  return old.filter((p) => p[0] < cut).concat(fresh);
}
function errStatus(e) { return { state: 'error', msg: e.message, kind: e.kind || 'http', t: Date.now() }; }

async function loadFred(key, force, onUpdate) {
  // 11 años: 10 de ventana para los percentiles + 1 para promediar horizontes (los spreads ICE solo traen 3).
  const start = addDays(todayStr(), -Math.round(365.25 * 11) - 20);
  const ids = FRED_IDS.filter((id) => force || !D.fred[id] || !cache.fresh('fred:' + id, TTL.fred));
  if (!ids.length) { if (D.status.fred.state !== 'ok') D.status.fred = { state: 'ok', t: (cache.get('fred:VIXCLS') || {}).t }; return; }
  D.status.fred = { state: 'loading' }; bump(onUpdate);
  let firstErr = null, ok = 0;
  await pool(ids, 6, async (id) => {
    try {
      const have = D.fred[id], full = needFull('fred:' + id, have);
      // Incremental: desde 3 semanas antes del último dato (recoge revisiones recientes).
      const s = await api.fredSeries(id, key, full ? start : addDays(have[have.length - 1][0], -21));
      if (s.length) { const m = full ? s : merge(have, s); D.fred[id] = m; cache.set('fred:' + id, m); if (full) markFull('fred:' + id); ok++; }
    } catch (e) { firstErr = firstErr || e; }
  });
  D.status.fred = (firstErr && !ok) ? errStatus(firstErr) : { state: 'ok', t: Date.now(), partial: firstErr ? firstErr.message : null };
  bump(onUpdate);
}

async function loadFh(key, force, onUpdate) {
  if (!force && cache.fresh('fhq', TTL.fhQuote) && Object.keys(D.fh).length) return;
  D.status.fh = { state: 'loading' }; bump(onUpdate);
  const out = { ...D.fh };
  let firstErr = null, ok = 0;
  await pool(ETFS, 5, async (sym) => {
    try { out[sym] = await api.fhQuote(sym, key); ok++; } catch (e) { firstErr = firstErr || e; }
  });
  if (ok) { D.fh = out; cache.set('fhq', out); }
  D.status.fh = (firstErr && !ok) ? errStatus(firstErr) : { state: 'ok', t: Date.now(), partial: firstErr ? firstErr.message : null };
  bump(onUpdate);
}

async function loadNews(key, force, onUpdate) {
  if (!force && cache.fresh('news', TTL.news) && D.news.length) return;
  D.status.news = { state: 'loading' };
  try {
    const n = await api.fhNews(key);
    D.news = n; cache.set('news', n);
    D.status.news = { state: 'ok', t: Date.now() };
  } catch (e) { D.status.news = errStatus(e); }
  bump(onUpdate);
}

// Yahoo: cotizaciones de índices, futuros y preapertura (sin clave) e historia diaria de índices sin FRED.
async function loadYf(force, onUpdate) {
  if (!force && cache.fresh('yfq', TTL.yfQuote) && Object.keys(D.yf).length) return;
  D.status.yf = { state: 'loading' };
  const out = { ...D.yf };
  let firstErr = null, ok = 0;
  await pool(YF_QUOTES, 5, async (sym) => {
    try { out[sym] = await api.yfQuote(sym); ok++; } catch (e) { firstErr = firstErr || e; }
  });
  if (ok) { D.yf = out; cache.set('yfq', out); }
  for (const sym of YF_HIST) {
    if (!force && D.yfHist[sym] && cache.fresh('yfh:' + sym, TTL.yfHist)) continue;
    try {
      const have = D.yfHist[sym], full = needFull('yfh:' + sym, have);
      const s = await api.yfDaily(sym, full ? '10y' : '1mo');
      if (s.length) { const m = full ? s : merge(have, s); D.yfHist[sym] = m; cache.set('yfh:' + sym, m); if (full) markFull('yfh:' + sym); }
    } catch (e) { firstErr = firstErr || e; }
  }
  D.status.yf = (firstErr && !ok) ? errStatus(firstErr) : { state: 'ok', t: Date.now(), partial: firstErr ? firstErr.message : null };
  bump(onUpdate);
}

async function loadGNews(force, onUpdate) {
  if (!force && cache.fresh('gnews', TTL.gNews) && D.gNews.length) return;
  D.status.gnews = { state: 'loading' };
  try {
    const n = await api.globalNews();
    if (n.length) { D.gNews = n; cache.set('gnews', n); }
    D.status.gnews = { state: 'ok', t: Date.now() };
  } catch (e) { D.status.gnews = errStatus(e); }
  bump(onUpdate);
}

async function loadCoNews(force, onUpdate) {
  if (!force && cache.fresh('conews', TTL.coNews) && D.coNews.length) return;
  D.status.conews = { state: 'loading' };
  try {
    const n = await api.coNews();
    if (n.length) { D.coNews = n; cache.set('conews', n); }
    D.status.conews = { state: 'ok', t: Date.now() };
  } catch (e) { D.status.conews = errStatus(e); }
  bump(onUpdate);
}

async function loadTrm(force, onUpdate) {
  if (!force && D.trm && cache.fresh('trm', TTL.trm)) return;
  D.status.trm = { state: 'loading' };
  try {
    const full = needFull('trm', D.trm);
    const s = await api.trmSeries(full ? 3000 : 40);
    if (s.length) { const m = full ? s : merge(D.trm, s); D.trm = m; cache.set('trm', m); if (full) markFull('trm'); }
    D.status.trm = { state: 'ok', t: Date.now() };
  } catch (e) { D.status.trm = errStatus(e); }
  bump(onUpdate);
}

// Twelve Data: primero las cotizaciones (7 créditos), luego las historias de ETF de a una (cola con límite).
async function loadTd(key, force, onUpdate) {
  D.status.td = { state: 'loading', step: 'cotizaciones' }; bump(onUpdate);
  let firstErr = null, ok = 0;
  if (force || !cache.fresh('tdq', TTL.tdQuote) || !Object.keys(D.tdq).length) {
    try {
      const q = await api.tdQuotes(TD_QUOTES, key);
      if (Object.keys(q).length) { D.tdq = { ...D.tdq, ...q }; cache.set('tdq', D.tdq); ok++; }
    } catch (e) { firstErr = e; }
    bump(onUpdate);
  } else ok++;
  if (firstErr && firstErr.kind === 'auth') { D.status.td = errStatus(firstErr); bump(onUpdate); return; }
  const order = ['COLO', 'EMXC', 'EEM', 'EZU', 'EWJ', 'MCHI', 'ILF', 'GLD', 'CPER'];
  const stale = order.filter((s) => force || !D.tdHist[s] || !cache.fresh('tdh:' + s, TTL.tdHist));
  for (let i = 0; i < stale.length; i++) {
    const sym = stale[i];
    D.status.td = { state: 'loading', step: `historias ${i + 1}/${stale.length}` }; bump(onUpdate);
    try {
      const have = D.tdHist[sym], full = needFull('tdh:' + sym, have);
      const s = await api.tdSeries(sym, key, full ? 2800 : 30);
      if (s.length) { const m = full ? s : merge(have, s); D.tdHist[sym] = m; cache.set('tdh:' + sym, m); if (full) markFull('tdh:' + sym); ok++; }
    } catch (e) {
      firstErr = firstErr || e;
      if (e.kind === 'auth' || (e.kind === 'rate' && /diario/.test(e.message))) break;
    }
    bump(onUpdate);
  }
  D.status.td = (firstErr && !ok) ? errStatus(firstErr) : { state: 'ok', t: Date.now(), partial: firstErr ? firstErr.message : null };
  bump(onUpdate);
}

let running = null;
let tdRunning = null;
export function busy() { return !!running || !!tdRunning; }
export function refresh(force, onUpdate) {
  if (running) return running;
  running = (async () => {
    const s = settings.get();
    if (!hasAnyKey(s)) {
      Object.assign(D, demoData());
      D.demo = true;
      for (const k of Object.keys(D.status)) D.status[k] = { state: 'demo' };
      bump(onUpdate);
      await Promise.allSettled([loadVal(force, onUpdate), loadPub(force, onUpdate)]);   // datos públicos: funcionan también sin claves
      return;
    }
    if (D.demo) { D.demo = false; hydrate(); }
    D.loading++; bump(onUpdate);
    const jobs = [loadVal(force, onUpdate), loadPub(force, onUpdate), loadTrm(force, onUpdate), loadCoNews(force, onUpdate), loadGNews(force, onUpdate), loadYf(force, onUpdate)];
    if (s.keys.fred) jobs.push(loadFred(s.keys.fred, force, onUpdate)); else D.status.fred = { state: 'missing' };
    if (s.keys.finnhub) { jobs.push(loadFh(s.keys.finnhub, force, onUpdate)); jobs.push(loadNews(s.keys.finnhub, force, onUpdate)); }
    else { D.status.fh = { state: 'missing' }; D.status.news = { state: 'missing' }; }
    // Twelve Data corre aparte: su cola respeta 8 créditos/min y no debe frenar las demás fuentes.
    if (s.keys.twelvedata) {
      if (!tdRunning) tdRunning = loadTd(s.keys.twelvedata, force, onUpdate).catch(() => {}).finally(() => { tdRunning = null; bump(onUpdate); });
    } else D.status.td = { state: 'missing' };
    await Promise.allSettled(jobs);
    D.loading--;
    cache.set('upd', Date.now());
    bump(onUpdate);
  })().finally(() => { running = null; });
  return running;
}

export function lastUpdate() { const u = cache.get('upd'); return u ? u.d : null; }
