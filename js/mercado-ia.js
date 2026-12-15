// «El mercado hoy» escrito con IA: lo genera un proceso en GitHub unas cinco veces al día (un modelo de lenguaje a partir
// de titulares públicos y de los movimientos del mercado) junto con su audio en voz neuronal (Kokoro). Si el texto no está
// o es viejo, la app usa su lectura por reglas de siempre; si el audio no carga, la voz del teléfono.

const H = 3600e3;
const bogota = (t) => new Date(t - 5 * H);   // hora de Bogotá (UTC−5, sin horario de verano)

// Vigente: menos de 20 horas; el fin de semana y el lunes antes de las 7 a. m., hasta 66 horas (balance del sábado).
export function aiFor(D, scope) {
  const M = D && D.mh;
  const ai = M && (scope === 'colombia' ? M.colombia : scope === 'global' ? M.global : null);
  if (!ai || !ai.titular) return null;
  const gen = Date.parse(M.generado), age = Date.now() - gen;
  const b = bogota(Date.now()), wd = b.getUTCDay();
  const max = wd === 0 || wd === 6 || (wd === 1 && b.getUTCHours() < 7) ? 66 * H : 20 * H;
  if (!isFinite(age) || age > max) return null;
  const au = M.audio && M.audio[scope === 'colombia' ? 'colombia' : 'global'];
  return { ...ai, gen, audio: au && au.url ? au : null, rss: M.fuentes_rss || [] };
}

// Sobrepone la síntesis con IA a la lectura por reglas: conserva el tono Risk on/off, los impulsores y los titulares.
export function withAI(L, ai) {
  if (!ai) return L;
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
export function whyFor(D, id) {
  const ai = aiFor(D, 'global');
  const x = ai && (ai.porque || []).find((p) => p.id === id);
  return x ? { texto: x.texto, ai } : null;
}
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
