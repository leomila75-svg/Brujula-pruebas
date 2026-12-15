// Lectura del extracto de Pensiones Voluntarias en PDF, en el mismo teléfono (propuesta 11, inspirada en Google Finance):
// el PDF nunca sale del equipo. pdf.js (Mozilla, Apache 2.0) se carga solo cuando el usuario elige un PDF.
// El lector busca, línea por línea, el nombre de cada alternativa de la app y el monto en pesos de esa línea (o de las
// dos siguientes); para cada alternativa toma el mayor monto encontrado (el saldo, no los movimientos) y la fecha de
// corte. El usuario revisa y corrige las cifras antes de guardarlas.
import { ALIAS, norm, PV } from './mispv-motor.js';

const MESES = { ene: 1, enero: 1, feb: 2, febrero: 2, mar: 3, marzo: 3, abr: 4, abril: 4, may: 5, mayo: 5, jun: 6, junio: 6, jul: 7, julio: 7, ago: 8, agosto: 8, sep: 9, sept: 9, septiembre: 9, oct: 10, octubre: 10, nov: 11, noviembre: 11, dic: 12, diciembre: 12 };

export async function pdfLines(file) {
  const pdfjs = await import('../vendor/pdfjs/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
  const lines = [];
  for (let p = 1; p <= Math.min(doc.numPages, 20); p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    const rows = [];
    for (const it of tc.items) {
      if (!it.str || !it.str.trim()) continue;
      const x = it.transform[4], y = it.transform[5];
      let r = rows.find((q) => Math.abs(q.y - y) < 3);
      if (!r) { r = { y, items: [] }; rows.push(r); }
      r.items.push({ x, s: it.str });
    }
    rows.sort((a, b) => b.y - a.y).forEach((r) => lines.push(r.items.sort((a, b) => a.x - b.x).map((i) => i.s).join(' ').replace(/\s+/g, ' ').trim()));
  }
  try { doc.destroy(); } catch (e) { /* nada */ }
  return lines;
}

// Montos en formato colombiano ($ 12.345.678,90) o estadounidense (12,345,678.90); al menos 4 cifras enteras.
const AMT = /\$?\s?\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?/g;
export function parseNum(s) {
  let t = s.replace(/[$\s]/g, '');
  const lastDot = t.lastIndexOf('.'), lastCom = t.lastIndexOf(',');
  const dec = Math.max(lastDot, lastCom);
  if (dec > -1 && t.length - dec - 1 <= 2 && t.length - dec - 1 > 0) t = t.slice(0, dec).replace(/[.,]/g, '') + '.' + t.slice(dec + 1);
  else t = t.replace(/[.,]/g, '');
  const v = parseFloat(t);
  return isFinite(v) ? v : null;
}
function fecha(lines) {
  const out = [];
  lines.forEach((l, i) => {
    const w = /corte|fecha|saldo|al /i.test(l) ? 2 : 1;
    for (const m of l.matchAll(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/g)) out.push({ d: `${m[3]}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`, w, i });
    for (const m of l.toLowerCase().matchAll(/\b(\d{1,2})\s+(?:de\s+)?([a-záéíóú]+)\.?\s+(?:de\s+)?(\d{4})\b/g)) { const mm = MESES[m[2].normalize('NFD').replace(/[̀-ͯ]/g, '')]; if (mm) out.push({ d: `${m[3]}-${String(mm).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`, w, i }); }
  });
  const ok = out.filter((x) => x.d >= '2000-01-01' && x.d <= new Date().toISOString().slice(0, 10));
  ok.sort((a, b) => b.w - a.w || (b.d > a.d ? 1 : -1));
  return ok.length ? ok[0].d : null;
}
export function parseExtracto(lines) {
  const keys = Object.keys(ALIAS).filter((k) => k.length >= 5).sort((a, b) => b.length - a.length);
  const best = {};
  lines.forEach((l, i) => {
    const n = ` ${norm(l)} `;
    const k = keys.find((x) => n.includes(` ${x} `));
    if (!k) return;
    const id = ALIAS[k];
    let amts = [...l.matchAll(AMT)].map((m) => parseNum(m[0])).filter((v) => v != null && v >= 1000);
    for (let j = 1; !amts.length && j <= 2 && lines[i + j]; j++) {
      if (keys.some((x) => ` ${norm(lines[i + j])} `.includes(` ${x} `))) break;
      amts = [...lines[i + j].matchAll(AMT)].map((m) => parseNum(m[0])).filter((v) => v != null && v >= 1000);
    }
    if (!amts.length) return;
    const v = Math.max(...amts);
    if (!best[id] || v > best[id]) best[id] = v;
  });
  return { fecha: fecha(lines), saldos: best, n: Object.keys(best).length, names: Object.keys(best).map((id) => (PV.find((p) => p.id === id) || {}).name || id) };
}
