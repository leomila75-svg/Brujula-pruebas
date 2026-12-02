// Persistencia local (solo en este dispositivo): ajustes, claves y caché de datos.
import { MANUAL_DEFAULTS } from './config.js';
import { PRELOADED_KEYS } from './keys.js';

const P = 'bm:';
function read(k, fallback) {
  try { const v = localStorage.getItem(P + k); return v == null ? fallback : JSON.parse(v); } catch { return fallback; }
}
function write(k, v) {
  try { localStorage.setItem(P + k, JSON.stringify(v)); return true; } catch { return false; }
}
function remove(k) { try { localStorage.removeItem(P + k); } catch { /* sin almacenamiento */ } }

const DEFAULT_SETTINGS = {
  keys: { fred: '', finnhub: '', twelvedata: '' },
  manual: { ...MANUAL_DEFAULTS },
  cvd: false,          // paleta azul/naranja
  autoRefresh: true,
  scope: 'global',
  hz: 'dia',           // horizonte de la Brújula: dia, semana, mes, ytd, desde
  hzFrom: '',          // fecha de inicio del horizonte «Desde» (YYYY-MM-DD); vacío = hace 3 meses
  voice: '',           // voz de «Escuchar» (voiceURI); vacío = la más natural en español latino
  rate: 1,             // velocidad de la voz
  cls: 'todos',
  per: '1D',
  valYears: 5,         // ventana de los percentiles de Valoración: 1, 3, 5 o 10 años
  valFx: 'nominal',    // moneda en Valoración: nominal o real (ajustada por inflación)
  valPart: 'all',      // Valoración por activo: all (agregada), rv (acciones), bono o fx (moneda)
  mapView: 'matriz',   // Mapa de riesgos: matriz (nivel × cambio) o telaraña
  radarCmp: '1m',      // telaraña: comparar el nivel de hoy con no, 1s, 1m, 3m, 1a o fecha
  radarFrom: ''        // fecha elegida para comparar (YYYY-MM-DD)
};

function mergeKeys(saved) {
  const out = {};
  for (const k of Object.keys(DEFAULT_SETTINGS.keys)) out[k] = (saved[k] || PRELOADED_KEYS[k] || '').trim();
  return out;
}

export const settings = {
  get() {
    const s = read('settings', null) || {};
    return {
      ...DEFAULT_SETTINGS, ...s,
      keys: mergeKeys(s.keys || {}),
      // Los datos manuales siguen los valores por defecto de cada versión hasta que el usuario los edite.
      manual: s.manualEdited ? { ...DEFAULT_SETTINGS.manual, ...(s.manual || {}) } : { ...DEFAULT_SETTINGS.manual }
    };
  },
  set(patch) {
    const cur = settings.get();
    const next = { ...cur, ...patch };
    if (patch.keys) next.keys = { ...cur.keys, ...patch.keys };
    if (patch.manual) {
      next.manual = { ...cur.manual, ...patch.manual };
      if (Object.keys(patch.manual).length) next.manualEdited = true;
    }
    write('settings', next);
    return next;
  },
  export() {
    const s = settings.get();
    const raw = read('settings', null) || {};
    return btoa(unescape(encodeURIComponent(JSON.stringify({ v: 1, keys: s.keys, manual: raw.manualEdited ? s.manual : {}, cvd: s.cvd }))));
  },
  import(str) {
    const o = JSON.parse(decodeURIComponent(escape(atob(String(str).trim()))));
    if (!o || o.v !== 1) throw new Error('Formato no reconocido');
    return settings.set({ keys: o.keys || {}, manual: o.manual || {}, cvd: !!o.cvd });
  }
};

// Series [fecha, valor] guardadas en forma compacta (días de diferencia + valores): 10 años caben en el celular.
function pack(d) {
  if (!Array.isArray(d) || d.length < 40 || !Array.isArray(d[0]) || d[0].length !== 2 || typeof d[0][0] !== 'string') return d;
  let prev = Date.parse(d[0][0] + 'T00:00:00Z');
  const o = [], v = [];
  for (const p of d) {
    const t = Date.parse(p[0] + 'T00:00:00Z');
    if (!isFinite(t) || p.length !== 2) return d;
    o.push(Math.round((t - prev) / 864e5)); prev = t; v.push(p[1]);
  }
  return { __s: 1, b: d[0][0], o: o.join(','), v };
}
function unpack(d) {
  if (!d || d.__s !== 1) return d;
  const o = d.o.split(',');
  let t = Date.parse(d.b + 'T00:00:00Z');
  const out = new Array(o.length);
  for (let i = 0; i < o.length; i++) { t += +o[i] * 864e5; out[i] = [new Date(t).toISOString().slice(0, 10), d.v[i]]; }
  return out;
}

// Caché con marca de tiempo: { t: ms, d: datos }.
export const cache = {
  get(k) { const e = read('c:' + k, null); return e && e.d && e.d.__s ? { ...e, d: unpack(e.d) } : e; },
  fresh(k, ttl) { const e = cache.get(k); return !!(e && Date.now() - e.t < ttl); },
  set(k, d) {
    const p = pack(d);
    if (!write('c:' + k, { t: Date.now(), d: p })) {
      cache.clear(); // si se llena el almacenamiento, se limpia y se reintenta
      write('c:' + k, { t: Date.now(), d: p });
    }
  },
  clear() {
    try {
      const ks = [];
      for (let i = 0; i < localStorage.length; i++) { const key = localStorage.key(i); if (key && key.startsWith(P + 'c:')) ks.push(key); }
      ks.forEach((x) => localStorage.removeItem(x));
    } catch { /* sin almacenamiento */ }
  }
};

export const meta = {
  get: (k, f) => read('m:' + k, f),
  set: (k, v) => write('m:' + k, v),
  del: (k) => remove('m:' + k)
};
