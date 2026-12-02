// Lectura en voz alta: elige la voz en español más natural del dispositivo (acento latino primero),
// adapta abreviaturas y cifras para que se oigan bien, y lee por frases para que suene fluido.

export const voiceState = { on: false };
const synth = () => (typeof window !== 'undefined' ? window.speechSynthesis : null);

// Voces de efectos o muy sintéticas que no deben elegirse (Apple «Eloquence» y voces novedad).
const NOVELTY = /eloquence|\b(eddy|flo|grandma|grandpa|abuela|abuelo|reed|rocko|sandy|shelley|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|albert|junior|kathy|ralph)\b/i;
const REGION = { 'es-co': 'Colombia', 'es-mx': 'México', 'es-us': 'Estados Unidos', 'es-419': 'Latinoamérica', 'es-ar': 'Argentina', 'es-cl': 'Chile', 'es-pe': 'Perú', 'es-ve': 'Venezuela', 'es-es': 'España' };
const langOf = (v) => String(v.lang || '').toLowerCase().replace('_', '-');

function quality(v) {
  const id = `${v.name} ${v.voiceURI}`;
  if (/premium/i.test(id)) return 'Premium';
  if (/natural|neural/i.test(id)) return 'Natural';
  if (/enhanced|mejorad/i.test(id)) return 'Mejorada';
  if (/google/i.test(id)) return 'Google';
  return '';
}
function score(v) {
  const lang = langOf(v), id = `${v.name} ${v.voiceURI}`;
  let s = { 'es-co': 30, 'es-mx': 28, 'es-us': 27, 'es-419': 26 }[lang] ?? (lang === 'es-es' ? 4 : 20);
  const q = quality(v);
  s += q === 'Premium' ? 45 : q === 'Natural' ? 42 : q === 'Mejorada' ? 35 : q === 'Google' ? 25 : 0;
  if (/online/i.test(id)) s += 5;
  if (/compact/i.test(id)) s -= 5;
  if (/\b(paulina|salome|dalia|gonzalo|jorge|juan|marisol|camila|sabina)\b/i.test(id)) s += 3;
  return s;
}
export function spanishVoices() {
  const S = synth();
  if (!S) return [];
  return S.getVoices().filter((v) => /^es\b|^es[-_]/i.test(v.lang || '') && !NOVELTY.test(`${v.name} ${v.voiceURI}`))
    .sort((a, b) => score(b) - score(a));
}
export function voiceLabel(v) {
  const name = String(v.name || '').replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s*-\s*Spanish.*$/i, '').replace(/\s+Online\b/i, '').replace(/\s{2,}/g, ' ').trim();
  const reg = REGION[langOf(v)] || v.lang;
  const q = quality(v);
  return `${name}${name.includes(reg) ? '' : ` · ${reg}`}${q && !name.toLowerCase().includes(q.toLowerCase()) ? ` · ${q}` : ''}`;
}
export function pickVoice(uri) {
  const list = spanishVoices();
  return (uri && list.find((v) => v.voiceURI === uri)) || list[0] || null;
}

// ---------- Texto para el oído ----------
const MESES = { ene: 'enero', feb: 'febrero', mar: 'marzo', abr: 'abril', may: 'mayo', jun: 'junio', jul: 'julio', ago: 'agosto', sep: 'septiembre', oct: 'octubre', nov: 'noviembre', dic: 'diciembre' };
export function cleanForSpeech(t) {
  return String(t || '')
    .replace(/[▲▼«»"“”]/g, '')
    .replace(/El ETF COLO \(MSCI Colombia\)/g, 'El ETF de acciones colombianas')
    .replace(/\s?\((?:EEM|COLO|ILF|MCHI|EZU|EWJ|SPY|QQQ|GLD|CPER)\)/g, '')
    .replace(/\bCOLO\b/g, 'el ETF colombiano')
    .replace(/S&P/g, 'S and P')
    .replace(/&/g, ' y ')
    .replace(/\bEE\.\s?UU\.(\s+[A-ZÁÉÍÓÚÑ])/g, 'Estados Unidos.$1')
    .replace(/\bEE\.\s?UU\.?/g, 'Estados Unidos')
    .replace(/\bTES 10A\s*[–-]\s*UST 10A\b/g, 'entre los TES y el Tesoro a 10 años')
    .replace(/\bUST 10 años\b|\bUST 10A\b/g, 'la tasa del Tesoro a 10 años')
    .replace(/\bTES–UST\b|\bTES-UST\b/g, 'entre TES y Tesoro')
    .replace(/\bTES 10A\b/g, 'TES a 10 años')
    .replace(/\bUST\b/g, 'Tesoro')
    .replace(/\b10A\b/g, '10 años')
    .replace(/US\$\s?(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)/g, '$1 dólares')
    .replace(/US\$/g, 'dólares ')
    .replace(/\b([Ee]l) USD\/COP\b/g, '$1 dólar en pesos')
    .replace(/\bUSD\/COP\b/g, 'el dólar en pesos')
    .replace(/\bEUR\/USD\b/g, 'el euro frente al dólar')
    .replace(/\bUSD\/CNY\b/g, 'el dólar frente al yuan')
    .replace(/\bMXN y BRL\b/g, 'peso mexicano y real brasileño')
    .replace(/\bde BanRep\b/g, 'del Banco de la República')
    .replace(/\bBanRep\b/g, 'el Banco de la República')
    .replace(/\bP\/U adelantado\b/g, 'relación precio utilidad esperada')
    .replace(/\bP\/U\b/g, 'relación precio utilidad')
    .replace(/\bHY\b/g, 'high yield')
    .replace(/\bEM\b/g, 'emergentes')
    .replace(/\bMM(\d+)\b/g, 'media de $1 días')
    .replace(/\b2s10s\b/g, 'dos diez')
    .replace(/\bYTD\b/g, 'en lo corrido del año')
    .replace(/\bvs\.\s?/g, 'frente a ')
    .replace(/(\d)x\b/g, '$1 veces')
    .replace(/(\d)\s?σ/g, '$1 desviaciones')
    .replace(/σ/g, 'desviaciones')
    .replace(/\bpb\b/g, 'puntos básicos')
    .replace(/\bpp\b/g, 'puntos porcentuales')
    .replace(/\bpts\b/g, 'puntos')
    .replace(/(^|[\s(])\+(?=\d)/g, '$1más ')
    .replace(/(^|[\s(])[−-](?=\d)/g, '$1menos ')
    .replace(/\b(cae|caen|baja|bajan|pierde|pierden|retrocede|retroceden|cede|ceden|se debilita|se deprecia)\s+menos\s+/g, '$1 ')
    .replace(/\b(sube|suben|gana|ganan|avanza|avanzan|se fortalece|se aprecia)\s+más\s+(?=\d)/g, '$1 ')
    .replace(/\b(\d{1,2}) (ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)\b/g, (m, d, k) => `${d} de ${MESES[k]}`)
    .replace(/·/g, ',')
    .replace(/\s*;\s*/g, ', ')
    // Cifras para el oído: menos decimales y «por ciento» en palabras.
    .replace(/(\d{1,3}(?:\.\d{3})+|\d+),(\d+)(\s?%)?/g, (m, ent, dec, pct) => sayNum(ent, dec, !!pct) + (pct ? ' por ciento' : ''))
    .replace(/(\d)\s?%/g, '$1 por ciento')
    // Paréntesis y guiones largos: pausas cortas en lugar de un cambio brusco de tono.
    .replace(/\s*\(\s*/g, ', ').replace(/\s*\)\s*(?=[.,;:!?]|$)/g, '').replace(/\s*\)\s*/g, ', ')
    .replace(/\s+[–—]\s+/g, ', ')
    .replace(/,\s*,/g, ',').replace(/,\s*([.!?:])/g, '$1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
// Redondea según el tamaño: 13,114 % → 13,1 %; 0,457 % → 0,46 %; 4.325,57 → 4.326.
function sayNum(ent, dec, pct) {
  const x = +(ent.replace(/\./g, '') + '.' + dec);
  if (!isFinite(x)) return `${ent},${dec}`;
  const a = Math.abs(x);
  const nd = a >= 100 ? 0 : pct ? (a >= 1 ? 1 : 2) : (a >= 10 ? 1 : 2);
  const r = x.toFixed(Math.min(nd, dec.length));
  const [i, f] = r.split('.');
  const iFmt = i.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const fTrim = (f || '').replace(/0+$/, '');
  return fTrim ? `${iFmt},${fTrim}` : iFmt;
}
// Bloques de frases completas de hasta ~360 caracteres: menos cortes y una entonación más continua.
// (Algunos navegadores cortan textos muy largos, por eso no se lee todo de una sola vez.)
function chunks(text) {
  const sent = text.replace(/([.!?])\s+/g, '$1\u0001').split('\u0001');
  const out = [];
  let cur = '';
  for (const s of sent) {
    if ((cur + ' ' + s).length > 360 && cur) { out.push(cur); cur = s; } else cur = cur ? `${cur} ${s}` : s;
  }
  if (cur) out.push(cur);
  return out;
}

// Lee el texto frase por frase: cada frase se encola cuando termina la anterior y, tras la última, se detiene.
// (Encolar todo de una vez hacía que Safari en iPhone y iPad repitiera la lectura al volver a la app.)
let run = 0;
export function speakText(text, { voiceURI = '', rate = 1, onChange } = {}) {
  const S = synth();
  if (!S) return false;
  // Cancelar solo si hay algo sonando: en Safari, cancelar y hablar seguido a veces silencia la primera frase.
  if (S.speaking || S.pending) S.cancel();
  const id = ++run;
  const v = pickVoice(voiceURI);
  const parts = chunks(cleanForSpeech(text));
  let i = 0;
  const done = () => {
    if (id !== run) return;
    run++;
    voiceState.on = false;
    onChange && onChange(false);
  };
  const next = () => {
    if (id !== run) return;            // otra lectura empezó o se detuvo
    if (i >= parts.length) { done(); return; }
    const u = new SpeechSynthesisUtterance(parts[i++]);
    if (v) { u.voice = v; u.lang = v.lang; } else u.lang = 'es-MX';
    u.rate = rate; u.pitch = 1;
    let ended = false;                  // Safari a veces dispara «end» dos veces
    const fin = () => { if (ended) return; ended = true; next(); };
    u.onend = fin;
    u.onerror = (e) => { if (e && (e.error === 'interrupted' || e.error === 'canceled')) { if (!ended) { ended = true; done(); } } else fin(); };
    S.speak(u);
  };
  voiceState.on = true;
  onChange && onChange(true);
  next();
  return true;
}
export function stopSpeaking() {
  const S = synth();
  run++;
  voiceState.on = false;
  if (S && (S.speaking || S.pending)) S.cancel();
}
// Frases para la voz neuronal: una por una (la primera suena antes), uniendo las muy cortas.
export function sentencesFor(text) {
  const raw = cleanForSpeech(text).replace(/([.!?])\s+/g, '$1\u0001').split('\u0001').map((x) => x.trim()).filter(Boolean);
  const out = [];
  for (const x of raw) { if (out.length && out[out.length - 1].length < 50) out[out.length - 1] += ' ' + x; else out.push(x); }
  return out;
}
