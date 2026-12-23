// «El mercado hoy» escrito con IA: lo genera un proceso en GitHub unas cinco veces al día (un modelo de lenguaje a partir
// de titulares públicos y de los movimientos del mercado) junto con su audio en voz neuronal (Kokoro). Si el texto no está
// o es viejo, la app usa su lectura por reglas de siempre; si el audio no carga, la voz del teléfono.

const H = 3600e3;
const bogota = (t) => new Date(t - 5 * H);   // hora de Bogotá (UTC−5, sin horario de verano)

// Texto con IA de la región (Global, EE.UU., Zona euro, China, Emergentes sin China o Colombia), con su audio.
// Vigencia: de un día hábil, el texto debe ser de hoy (desde las 5 a. m. de Bogotá); el fin de semana vale el del
// sábado (o del viernes). Además se compara con el mercado en vivo: si el activo de referencia de la región se mueve
// en sentido contrario al que describe el texto (más de 0,5 puntos de diferencia), el texto se da por desactualizado.
// Devuelve { ai } vigente, { stale } desactualizado o null si no hay texto.
export function aiFor(D, scope, q) {
  const M = D && D.mh;
  const ai = M && M[scope];
  if (!ai || !ai.titular) return null;
  const gen = Date.parse(ai.generado || M.generado);
  if (!isFinite(gen)) return null;
  const now = Date.now(), b = bogota(now), g = bogota(gen), wd = b.getUTCDay();
  const day = (x) => x.toISOString().slice(0, 10);
  const au = M.audio && M.audio[scope];
  const out = { ...ai, gen, audio: au && au.url ? au : null, rss: ai.fuentes_rss || M.fuentes_rss || [] };
  let stale = ai.incoherente ? 'no coincide con el movimiento de hoy' : '';
  if (wd >= 1 && wd <= 5) {
    if (b.getUTCHours() >= 5 && day(g) < day(b)) stale = 'es de un día anterior';
  } else if (now - gen > 72 * H) stale = 'tiene más de tres días';
  if (!stale && ai.ref && ai.ref.chg != null && q) {
    try {
      const x = q(ai.ref.id), live = x && x.chg;
      if (live != null && isFinite(live) && Math.sign(live) !== Math.sign(ai.ref.chg) && Math.abs(live - ai.ref.chg) > 0.5) stale = 'no coincide con el movimiento de hoy';
    } catch (e) { /* sin cotización */ }
  }
  return stale ? { stale, ai: out } : { ai: out };
}

// Sobrepone la síntesis con IA a la lectura por reglas: conserva el tono Risk on/off, los impulsores y los titulares.
export function withAI(L, res) {
  if (!res) return L;
  if (res.stale) return { ...L, aiStale: { why: res.stale, gen: res.ai.gen } };  // aiTime() lee .gen
  const ai = res.ai;
  const paras = (ai.parrafos || []).filter(Boolean);
  return {
    ...L,
    headline: ai.titular,
    short: ai.resumen || paras[0] || L.short,
    body: paras.join(' ') || ai.resumen || L.body,
    paras,
    watch: (ai.vigilar && ai.vigilar.length ? ai.vigilar : L.watch),
    ai
  };
}

// «¿Por qué se movió?» (Robinhood, Google Finance, Morningstar): dos líneas de la síntesis con IA para un activo.
// Busca la explicación en el texto vigente de cualquier región (primero Global) y la descarta si el activo hoy se
// mueve en sentido contrario al que se explicó (el texto quedó viejo).
const SC_ORDER = ['global', 'us', 'eu', 'cn', 'em', 'latam', 'asia', 'colombia'];
export function whyFor(D, id, chg) {
  for (const sc of SC_ORDER) {
    const r = aiFor(D, sc);
    if (!r || r.stale) continue;
    const x = (r.ai.porque || []).find((p) => p.id === id);
    if (!x) continue;
    if (chg != null && isFinite(chg) && Math.abs(chg) > 0.15 && x.chg != null && Math.sign(x.chg) !== Math.sign(chg)) return null;
    return { texto: x.texto, ai: r.ai };
  }
  return null;
}
// v5.3: en qué momento del día de Nueva York se escribió (lo marca el proceso de datos).
const MOM = { preapertura: 'antes de la apertura', apertura: 'en la apertura', 'sesión': 'durante la sesión', cierre: 'al cierre', 'fin de semana': 'fin de semana' };
export const aiMoment = (ai) => (ai && MOM[ai.momento]) || '';
export function aiTime(ai) {
  const b = bogota(ai.gen);
  const h = b.getUTCHours(), m = b.getUTCMinutes();
  const hoy = bogota(Date.now()).toISOString().slice(0, 10) === b.toISOString().slice(0, 10);
  const dia = hoy ? '' : `${['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][b.getUTCDay()]} `;
  return `${dia}${(h % 12) || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`;
}

// ---------- Audio con voz neuronal ----------
export const audioState = { on: false };
let player = null;
const blobs = {};   // url → URL local del mp3 ya descargado
const pending = {};

// Descarga el mp3 en segundo plano (≈0,7 MB) para que «Escuchar» suene al instante, también en iPhone.
export function prefetchAudio(url) {
  if (!url || blobs[url] || pending[url]) return pending[url] || Promise.resolve(blobs[url]);
  pending[url] = fetch(url).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
    .then((b) => (blobs[url] = URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' }))))
    .catch(() => null)
    .finally(() => { delete pending[url]; });
  return pending[url];
}

export function stopAudio() {
  if (player) { try { player.pause(); } catch (e) { /* nada */ } player = null; }
  audioState.on = false;
}

// Devuelve una promesa: true si sonó, false si hay que usar la voz del teléfono.
export function playAudio(url, { rate = 1, onChange } = {}) {
  stopAudio();
  const start = (src) => {
    const a = new Audio(src);
    a.playbackRate = rate; a.preservesPitch = true;
    player = a; audioState.on = true; onChange && onChange(true);
    const end = () => { if (player === a) { player = null; audioState.on = false; onChange && onChange(false); } };
    a.addEventListener('ended', end); a.addEventListener('error', end);
    return a.play().then(() => true).catch(() => { end(); return false; });
  };
  if (blobs[url]) return start(blobs[url]);
  return prefetchAudio(url).then((src) => (src ? start(src) : false));
}
