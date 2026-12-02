// Clientes de las APIs. Todas las llamadas pasan por /api/* (proxy definido en _redirects de Netlify),
// así el navegador no se bloquea por CORS. Las claves viven solo en este dispositivo.
import { meta } from './store.js';
import { sleep } from './util.js';

export class ApiError extends Error {
  constructor(msg, status = 0, kind = 'http') { super(msg); this.status = status; this.kind = kind; }
}

const BASE = (typeof window !== 'undefined' && window.BM_API_BASE) || '/api';
// Finnhub, Twelve Data y datos.gov.co aceptan llamadas directas desde el navegador (CORS abierto, verificado el
// 1-dic-2026): van directo y no consumen créditos de Netlify. FRED, Yahoo y Google Noticias siguen por el proxy.
const DIRECT = (typeof window !== 'undefined' && window.BM_API_BASE) ? null : {
  finnhub: 'https://finnhub.io/api/v1', td: 'https://api.twelvedata.com', trm: 'https://www.datos.gov.co/resource/32sa-8pi3.json'
};
const FH = DIRECT ? DIRECT.finnhub : `${BASE}/finnhub`;
const TD = DIRECT ? DIRECT.td : `${BASE}/td`;
const TRM = DIRECT ? DIRECT.trm : `${BASE}/trm`;

function pickMsg(j) {
  if (!j || typeof j !== 'object') return '';
  return j.error_message || j.message || j.error || '';
}
function kindOf(status, msg) {
  if (status === 401 || status === 403 || /api.?key|token|not registered|invalid key|unauthor/i.test(msg)) return 'auth';
  if (status === 429 || /limit|credits/i.test(msg)) return 'rate';
  return 'http';
}

function friendly(kind, msg) {
  if (kind === 'auth') return 'Clave no válida o sin permiso para este dato';
  if (kind === 'rate') return 'Límite de consultas del plan gratuito alcanzado; se reintentará';
  return String(msg).split(/\.\s/)[0].slice(0, 140);
}

async function getJSON(url, timeout = 20000) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeout);
  let r;
  try {
    r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
  } catch (e) {
    throw new ApiError(e && e.name === 'AbortError' ? 'Tiempo de espera agotado' : 'Sin conexión a internet', 0, 'net');
  } finally {
    clearTimeout(timer);
  }
  const text = await r.text();
  let j = null;
  try { j = JSON.parse(text); } catch {
    if (r.status === 404 || /<html/i.test(text)) {
      throw new ApiError('El proxy /api no responde: publica la carpeta completa en Netlify (incluye el archivo _redirects).', r.status, 'proxy');
    }
    throw new ApiError('Respuesta no válida del proveedor', r.status, 'parse');
  }
  if (!r.ok) {
    const msg = pickMsg(j) || ('Error HTTP ' + r.status);
    const kind = kindOf(r.status, msg);
    throw new ApiError(friendly(kind, msg), r.status, kind);
  }
  return j;
}

// ---------- FRED ----------
export async function fredSeries(id, key, start) {
  const qs = new URLSearchParams({ series_id: id, api_key: key, file_type: 'json', observation_start: start });
  const j = await getJSON(`${BASE}/fred/series/observations?${qs}`);
  if (j.error_message) { const k = kindOf(j.error_code, j.error_message); throw new ApiError(friendly(k, j.error_message), j.error_code || 0, k); }
  return (j.observations || [])
    .filter((o) => o.value !== '.' && o.value !== '' && isFinite(+o.value))
    .map((o) => [o.date, +o.value]);
}

// ---------- Finnhub ----------
export async function fhQuote(sym, key) {
  const qs = new URLSearchParams({ symbol: sym, token: key });
  const j = await getJSON(`${FH}/quote?${qs}`);
  if (j.error) { const k = kindOf(0, j.error); throw new ApiError(friendly(k, j.error), 0, k); }
  if (!j.c) throw new ApiError('Sin cotización para ' + sym, 0, 'http');
  return { v: +j.c, chg: +j.dp, abs: +j.d, pc: +j.pc, t: j.t ? j.t * 1000 : Date.now() };
}
export async function fhNews(key) {
  const qs = new URLSearchParams({ category: 'general', token: key });
  const j = await getJSON(`${FH}/news?${qs}`);
  if (!Array.isArray(j)) throw new ApiError(pickMsg(j) || 'Noticias no disponibles', 0, kindOf(0, pickMsg(j)));
  return j.slice(0, 40).map((n) => ({
    id: n.id, t: (n.datetime || 0) * 1000, title: n.headline || '', summary: n.summary || '',
    source: n.source || '', url: n.url || '', related: n.related || '', category: n.category || ''
  }));
}

// ---------- Twelve Data (plan gratuito: 8 créditos/min, 800/día) ----------
const tdLog = [];
let tdChain = Promise.resolve();
export function tdAcquire(credits) {
  const run = async () => {
    if (typeof window !== 'undefined' && window.BM_NOLIMIT) return;
    for (;;) {
      const now = Date.now();
      while (tdLog.length && now - tdLog[0] > 61000) tdLog.shift();
      if (tdLog.length + credits <= 8) { for (let i = 0; i < credits; i++) tdLog.push(now); break; }
      await sleep(61000 - (now - tdLog[0]) + 300);
    }
    const day = new Date().toISOString().slice(0, 10);
    const u = meta.get('tdUse', { d: day, n: 0 });
    const used = u.d === day ? u.n : 0;
    if (used + credits > 790) throw new ApiError('Cupo diario de Twelve Data agotado (800 créditos)', 429, 'rate');
    meta.set('tdUse', { d: day, n: used + credits });
  };
  const p = tdChain.then(run);
  tdChain = p.catch(() => {});
  return p;
}
function tdCheck(j) {
  if (j && j.status === 'error') { const k = kindOf(j.code, j.message || ''); throw new ApiError(friendly(k, j.message || 'Error de Twelve Data'), j.code || 0, k); }
}
export async function tdQuotes(syms, key) {
  await tdAcquire(syms.length);
  const qs = new URLSearchParams({ symbol: syms.join(','), apikey: key });
  const j = await getJSON(`${TD}/quote?${qs}`);
  tdCheck(j);
  const map = syms.length === 1 ? { [syms[0]]: j } : j;
  const out = {};
  for (const s of syms) {
    const q = map && map[s];
    if (q && q.status !== 'error' && q.close != null) {
      out[s] = { v: +q.close, chg: +q.percent_change, abs: +q.change, pc: +q.previous_close, t: q.timestamp ? q.timestamp * 1000 : Date.now() };
    }
  }
  return out;
}
export async function tdSeries(sym, key, n = 2800) {
  await tdAcquire(1);
  const qs = new URLSearchParams({ symbol: sym, interval: '1day', outputsize: String(n), apikey: key });
  const j = await getJSON(`${TD}/time_series?${qs}`);
  tdCheck(j);
  return (j.values || []).map((v) => [String(v.datetime).slice(0, 10), +v.close]).filter((p) => isFinite(p[1])).reverse();
}

// ---------- TRM (datos.gov.co, sin clave) ----------
export async function trmSeries(limit = 3000) {
  const qs = new URLSearchParams({ $select: 'valor,vigenciadesde', $order: 'vigenciadesde DESC', $limit: String(limit) });
  const j = await getJSON(`${TRM}?${qs}`);
  if (!Array.isArray(j)) throw new ApiError('TRM no disponible', 0, 'http');
  const seen = new Set();
  const out = [];
  for (const r of j) {
    const d = String(r.vigenciadesde || '').slice(0, 10);
    const v = +r.valor;
    if (d && isFinite(v) && !seen.has(d)) { seen.add(d); out.push([d, v]); }
  }
  return out.reverse();
}

// ---------- Yahoo Finance (sin clave): índices, futuros y preapertura ----------
function yfResult(j) {
  const r = j && j.chart && j.chart.result && j.chart.result[0];
  if (!r || !r.meta) throw new ApiError((j && j.chart && j.chart.error && j.chart.error.description) || 'Sin datos de Yahoo', 0, 'http');
  return r;
}
const per = (p) => (p && isFinite(p.start) && isFinite(p.end) ? [p.start * 1000, p.end * 1000] : null);
export async function yfQuote(sym) {
  const qs = new URLSearchParams({ interval: '5m', range: '1d', includePrePost: 'true' });
  const r = yfResult(await getJSON(`${BASE}/yf/v8/finance/chart/${encodeURIComponent(sym)}?${qs}`));
  const m = r.meta;
  const price = +m.regularMarketPrice;
  const base = isFinite(+m.previousClose) ? +m.previousClose : +m.chartPreviousClose;
  let pct = +m.regularMarketChangePercent;
  if (!isFinite(pct) && isFinite(price) && base) pct = (price / base - 1) * 100;
  // Último precio negociado (incluye preapertura y posapertura de ETF).
  const closes = (r.indicators && r.indicators.quote && r.indicators.quote[0] && r.indicators.quote[0].close) || [];
  let i = closes.length - 1;
  while (i >= 0 && !(closes[i] > 0)) i--;
  const tp = m.currentTradingPeriod || {};
  return {
    sym, type: m.instrumentType || '', price, pct, t: (m.regularMarketTime || 0) * 1000,
    reg: per(tp.regular), pre: per(tp.pre), post: per(tp.post),
    ext: i >= 0 ? { p: +closes[i], t: r.timestamp[i] * 1000 } : null,
    fetched: Date.now()
  };
}
export async function yfDaily(sym, range = '10y') {
  const qs = new URLSearchParams({ interval: '1d', range });
  const r = yfResult(await getJSON(`${BASE}/yf/v8/finance/chart/${encodeURIComponent(sym)}?${qs}`));
  const off = (r.meta.gmtoffset || 0) * 1000;
  const closes = (r.indicators.quote[0] || {}).close || [];
  const out = [];
  (r.timestamp || []).forEach((ts, k) => {
    const v = closes[k];
    if (v > 0) {
      const d = new Date(ts * 1000 + off).toISOString().slice(0, 10);
      if (out.length && out[out.length - 1][0] === d) out[out.length - 1][1] = +v; else out.push([d, +v]);
    }
  });
  return out;
}

// ---------- Titulares de Colombia (Google Noticias, RSS en español, sin clave) ----------
async function getRss(path, params) {
  const qs = new URLSearchParams(params);
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 15000);
  let text;
  try {
    const r = await fetch(`${BASE}/gn${path}?${qs}`, { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) throw new ApiError('Titulares no disponibles (HTTP ' + r.status + ')', r.status, 'http');
    text = await r.text();
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(e && e.name === 'AbortError' ? 'Tiempo de espera agotado' : 'Sin conexión a internet', 0, 'net');
  } finally { clearTimeout(timer); }
  const doc = new DOMParser().parseFromString(text, 'text/xml');
  if (doc.querySelector('parsererror') || !doc.querySelector('rss, channel')) throw new ApiError('Titulares no disponibles', 0, 'parse');
  const seen = new Set();
  const out = [];
  let pos = 0;
  for (const it of doc.querySelectorAll('item')) {
    const srcEl = it.querySelector('source');
    const src = (srcEl || {}).textContent || '';
    const srcUrl = (srcEl && srcEl.getAttribute('url')) || '';
    let title = (it.querySelector('title') || {}).textContent || '';
    if (src && title.endsWith(' - ' + src)) title = title.slice(0, -(src.length + 3));
    const key = title.toLowerCase().slice(0, 60);
    if (!title || seen.has(key)) continue;
    seen.add(key);
    const t = Date.parse((it.querySelector('pubDate') || {}).textContent || '') || 0;
    out.push({ id: key, t, title: title.trim(), source: src.trim(), srcUrl, url: (it.querySelector('link') || {}).textContent || '', pos: pos++ });
  }
  return out;
}

// Colombia: búsqueda en español de temas de mercado locales.
const CO_QUERY = '(dólar OR TES OR "Banco de la República" OR Ecopetrol OR inflación OR Hacienda OR "tasa de cambio" OR "déficit fiscal") Colombia when:2d';
export async function coNews() {
  const out = await getRss('/search', { q: CO_QUERY, hl: 'es-419', gl: 'CO', ceid: 'CO:es-419' });
  return out.sort((a, b) => b.t - a.t).slice(0, 30);
}

// Global: noticias principales de negocios (orden de relevancia de Google, en inglés) y búsqueda de mercados en español.
const GL_QUERY = '(Wall Street OR bolsas OR futuros OR "Reserva Federal" OR Nasdaq OR petróleo OR dólar OR acciones OR mercados) when:1d';
export async function globalNews() {
  const [top, es] = await Promise.allSettled([
    // Portada de negocios (EE.UU., inglés). La ruta /headlines/section/topic/BUSINESS redirige a esta.
    getRss('/topics/CAAqKggKIiRDQkFTRlFvSUwyMHZNRGx6TVdZU0JXVnVMVlZUR2dKVlV5Z0FQAQ', { hl: 'en-US', gl: 'US', ceid: 'US:en' }),
    getRss('/search', { q: GL_QUERY, hl: 'es-419', gl: 'US', ceid: 'US:es-419' })
  ]);
  const a = top.status === 'fulfilled' ? top.value.slice(0, 30).map((n) => ({ ...n, feed: 'top', lang: 'en' })) : [];
  const b = es.status === 'fulfilled' ? es.value.slice(0, 40).map((n) => ({ ...n, feed: 'es', lang: 'es' })) : [];
  if (!a.length && !b.length) throw (top.reason || es.reason || new ApiError('Titulares no disponibles', 0, 'http'));
  return [...a, ...b];
}

// ---------- Pruebas de conexión (Ajustes) ----------
export async function testKey(provider, key) {
  if (provider === 'fred') {
    const d = new Date(Date.now() - 20 * 864e5).toISOString().slice(0, 10);
    const s = await fredSeries('DGS10', key, d);
    return `FRED responde: UST 10 años al ${s.length ? s[s.length - 1][0] : '—'}`;
  }
  if (provider === 'finnhub') {
    const q = await fhQuote('SPY', key);
    return `Finnhub responde: SPY en ${q.v}`;
  }
  const q = await tdQuotes(['EUR/USD'], key);
  if (!q['EUR/USD']) throw new ApiError('Twelve Data no devolvió EUR/USD', 0, 'http');
  return `Twelve Data responde: EUR/USD en ${q['EUR/USD'].v}`;
}
