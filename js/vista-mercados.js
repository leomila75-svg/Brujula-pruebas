// Mercados: calendario económico por región (idea 5) y tasas que descuenta el mercado, «WIRP» (idea 8).
import { esc, fmt, fmtSigned, infoNote } from './util.js';

const REG = { us: 'EE.UU.', eu: 'Zona euro', cn: 'China', co: 'Colombia', em: 'EM sin China' };
const CAT = { inflacion: 'Inflación', empleo: 'Empleo', pib: 'PIB', pmi: 'PMI', tasas: 'Tasas' };
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const seg = (act, opts, cur, label) => `<div class="seg sm" role="group" aria-label="${esc(label)}">${opts.map(([v, t]) =>
  `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${v === cur}">${esc(t)}</button>`).join('')}</div>`;

// Fecha y hora en Bogotá
const bog = (iso) => new Date(new Date(iso).toLocaleString('en-US', { timeZone: 'America/Bogota' }));
const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function dayName(k) {
  const hoy = bog(new Date().toISOString()), d = new Date(k + 'T12:00:00');
  const diff = Math.round((d - new Date(dayKey(hoy) + 'T12:00:00')) / 864e5);
  const base = `${DIAS[d.getDay()]} ${d.getDate()} ${MES[d.getMonth()]}`;
  return diff === 0 ? `Hoy · ${base}` : diff === 1 ? `Mañana · ${base}` : diff === -1 ? `Ayer · ${base}` : base.charAt(0).toUpperCase() + base.slice(1);
}
const hora = (iso) => { const d = bog(iso); const h = d.getHours(), m = d.getMinutes(); return h === 0 && m === 0 ? 'Todo el día' : `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'a. m.' : 'p. m.'}`; };
// Cifras de Forex Factory en formato colombiano (coma decimal, signo menos tipográfico).
const ffNum = (x) => String(x).replace(/(\d)\.(\d)/g, '$1,$2').replace(/^-/, '−');
const fmtUlt = (s, u) => (s ? `${fmt(s[1], Math.abs(s[1]) < 10 ? 1 : 1)}${u === '%' ? ' %' : ''}` : '');

export function calendarCard(c, reg) {
  const C = c.D.cal;
  if (!C) return `<p class="muted">${c.D.status.cal && c.D.status.cal.state === 'error' ? 'No se pudo cargar el calendario: ' + esc(c.D.status.cal.msg) : 'Cargando el calendario…'}</p>`;
  const hoyK = dayKey(bog(new Date().toISOString()));
  const evs = C.eventos.map((e, i) => ({ ...e, i, k: dayKey(bog(e.fecha)) }))
    .filter((e) => (reg === 'todas' || e.region === reg) && e.k >= addK(hoyK, -2));
  const days = [...new Set(evs.map((e) => e.k))];
  const R = [['todas', 'Todas'], ['us', 'EE.UU.'], ['eu', 'Zona euro'], ['cn', 'China'], ['co', 'Colombia'], ['em', 'EM']];
  const list = reg === 'em' ? emBlock(c) : days.length ? days.map((k) => `<h3 class="cal-d${k < hoyK ? ' past' : ''}">${esc(dayName(k))}</h3><ul class="cal">${evs.filter((e) => e.k === k).map((e) => {
    const s = e.serie && C.series[e.serie];
    const right = e.pronostico || e.anterior ? `${e.pronostico ? `<span>Esp. <b>${esc(ffNum(e.pronostico))}</b></span>` : ''}${e.anterior ? `<span>Ant. ${esc(ffNum(e.anterior))}</span>` : ''}`
      : s && e.ultimo ? `<span>Último <b>${esc(fmtUlt(e.ultimo, s.unidad))}</b></span><span>${esc(perTxt(e.ultimo[0]))}</span>` : '';
    return `<li class="${k < hoyK ? 'past' : ''}"><button type="button" class="cal-e" data-act="cal-ev" data-v="${e.i}"${s ? '' : ' data-noser="1"'}>
<span class="cal-t">${esc(hora(e.fecha))}</span><span class="cal-n"><b>${esc(e.titulo)}</b><small><i class="cal-r r-${e.region}">${esc(REG[e.region] || e.region)}</i>${e.impacto === 'alto' ? '<i class="cal-imp" title="Impacto alto">●</i>' : ''}${s ? ' · ver serie' : ''}</small></span>
<span class="cal-v">${right}</span></button></li>`;
  }).join('')}</ul>`).join('') : '<p class="muted">No hay publicaciones de estos indicadores en los próximos días.</p>';
  return `${seg('cal-reg', R, reg, 'Región del calendario')}
${list}`;
}
const addK = (k, n) => { const d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() + n); return dayKey(d); };
const perTxt = (p) => (/^\d{4}-\d{2}$/.test(p) ? `${MES[+p.slice(5) - 1]} ${p.slice(0, 4)}` : /^\d{4}-Q\d$/.test(p) ? `T${p.slice(6)} ${p.slice(0, 4)}` : p);
function emBlock(c) {
  const C = c.D.cal, S = C.series;
  const rows = [['BR', 'Brasil'], ['IN', 'India'], ['KR', 'Corea'], ['ZA', 'Sudáfrica']].map(([k, n]) => {
    const t = S['tasa_' + k], ip = S['ipc_' + k];
    const lt = t && t.datos[t.datos.length - 1], li = ip && ip.datos[ip.datos.length - 1];
    return `<li><span class="cal-n"><b>${esc(n)}</b><small>Tasa de política ${lt ? fmt(lt[1], 2) + ' %' : '—'} · inflación ${li ? fmt(li[1], 1) + ' % (' + esc(perTxt(li[0])) + ')' : '—'}</small></span>
${t ? `<button type="button" class="btn sm ghost" data-act="cal-ser" data-v="tasa_${k}">Tasa</button>` : ''}${ip ? `<button type="button" class="btn sm ghost" data-act="cal-ser" data-v="ipc_${k}">Inflación</button>` : ''}</li>`;
  }).join('');
  return `<p class="note">No hay un calendario público gratuito para Emergentes sin China. Estas son sus tasas de política e inflación más recientes (BIS).</p><ul class="cal em">${rows}</ul>`;
}
export function seriesSheet(c, key, ev) {
  const C = c.D.cal, s = C && C.series[key];
  const head = ev ? `<h2>${esc(ev.titulo)}</h2><p class="note pre">${esc(REG[ev.region] || '')} · ${esc(dayName(dayKey(bog(ev.fecha))))}, ${esc(hora(ev.fecha))} · fuente del calendario: ${esc(ev.fuente)}</p>
${ev.pronostico || ev.anterior ? `<dl class="pf-kpi">${ev.pronostico ? `<div><dt>Esperado</dt><dd>${esc(ffNum(ev.pronostico))}</dd></div>` : ''}${ev.anterior ? `<div><dt>Anterior</dt><dd>${esc(ffNum(ev.anterior))}</dd></div>` : ''}</dl>` : ''}` : '';
  if (!s) return `${head}<p class="muted">No hay una serie pública gratuita para este dato.</p>`;
  const last = s.datos[s.datos.length - 1], prev = s.datos[s.datos.length - 2];
  return `${head}<h3 class="pf-h3">${esc(s.nombre)}</h3>
<p class="note pre">Último: <b>${fmt(last[1], 2)}${s.unidad === '%' ? ' %' : ''}</b> (${esc(perTxt(last[0]))})${prev ? ` · anterior ${fmt(prev[1], 2)}${s.unidad === '%' ? ' %' : ''} (${esc(perTxt(prev[0]))})` : ''}. Fuente: ${esc(s.fuente)}.</p>
<div class="ichart" data-chart="cal-serie" data-key="${esc(key)}" aria-label="${esc(s.nombre)}"></div>`;
}
// Serie del calendario como [fecha, valor] para el gráfico de líneas
export function calSeries(c, key) {
  const s = c.D.cal && c.D.cal.series[key];
  if (!s) return [];
  return s.datos.map(([p, v]) => [/^\d{4}-\d{2}$/.test(p) ? p + '-15' : /^\d{4}-Q\d$/.test(p) ? `${p.slice(0, 4)}-${String((+p.slice(6)) * 3 - 1).padStart(2, '0')}-15` : p, v]);
}

// ---------------------------------------------------------------- WIRP
export function wirpCard(c, sel) {
  const W = c.D.wirp;
  if (!W) return `<p class="muted">${c.D.status.wirp && c.D.status.wirp.state === 'error' ? 'No se pudieron cargar las tasas esperadas: ' + esc(c.D.status.wirp.msg) : 'Cargando las tasas esperadas…'}</p>`;
  const R = W.regiones;
  const mov = (pb) => (pb == null ? '' : Math.abs(pb) < 5 ? 'sin cambio' : `${fmtSigned(pb / 25, 1)} mov. de 25 pb`);
  const reg = (k) => {
    const x = R[k];
    if (!x) return '';
    if (k === 'em') {
      const n = infoNote(x.nombre, `<p>${esc(x.nota)} Fuente: ${esc(x.fuente)}.</p>`);
      return `<section class="card wirp"><div class="card-h"><h2>${esc(x.nombre)}${n.btn}</h2></div><ul class="wp">${x.paises.map((p) => `<li><span class="wp-p">${esc(p.pais)}</span><span>${p.politica != null ? fmt(p.politica, 2) + ' %' : 'sin dato'}</span><span class="wp-c">${p.mercado_1a != null ? `1 año ${fmt(p.mercado_1a, 2)} % · <b>${fmtSigned(p.cambio_pb, 0)} pb</b>` : '—'}</span></li>`).join('')}</ul>
${n.div}</section>`;
    }
    const us = k === 'us';
    const n = infoNote(x.nombre, `<p>Referencia: ${esc(x.referencia.nombre)} ${fmt(x.referencia.valor, 2)} %. ${esc(x.nota)} Fuente: ${esc(x.fuente)}.</p>`);
    return `<section class="card wirp${sel === k ? ' on' : ''}"><div class="card-h"><h2>${esc(x.nombre)}${n.btn}</h2><span class="badge">Hoy ${esc(x.politica.texto)}</span></div>
${x.anterior ? '<p class="note pre">Datos de la corrida anterior.</p>' : ''}
<table class="pf-t wp-t"><thead><tr><th></th><th>Tasa</th><th>Cambio</th>${us ? '<th>Alza</th><th>Recorte</th>' : '<th></th>'}</tr></thead><tbody>
${x.mercado.map((m) => `<tr><th scope="row">${esc(m.plazo)}</th><td>${fmt(m.tasa, 2)} %</td><td class="${m.cambio_pb > 4 ? 't-neg' : m.cambio_pb < -4 ? 't-pos' : 't-neu'}"><b>${fmtSigned(m.cambio_pb, 0)} pb</b><small>${esc(mov(m.cambio_pb))}</small></td>${us ? `<td>${m.prob_alza} %</td><td>${m.prob_recorte} %</td>` : '<td></td>'}</tr>`).join('')}
</tbody></table>${n.div}</section>`;
  };
  const H = [['us', 'EE.UU.'], ['eu', 'Zona euro'], ['co', 'Colombia'], ['cn', 'China']];
  const hk = H.some(([v]) => v === sel) ? sel : 'us';
  return `${['us', 'eu', 'co', 'cn', 'em'].map(reg).join('')}
<section class="card"><div class="card-h wrap"><h2>Cambio esperado a 12 meses</h2>${seg('wirp-h', H, hk, 'Región del gráfico')}</div>
<div class="ichart" data-chart="wirp-h" data-v="${hk}" aria-label="Historia del cambio esperado a 12 meses"></div></section>`;
}
export function wirpSeries(c, k) {
  const h = (c.D.wirp && c.D.wirp.historia_12m) || {};
  return Object.entries(h).filter(([, v]) => v && v[k] != null).map(([d, v]) => [d, v[k]]);
}

// Notas de método de Mercados (van en la «i» del título).
export function calNote(c) {
  const C = c.D.cal;
  return `<p>Inflación, empleo, PIB, PMI y decisiones de tasas, en hora de Bogotá. Toca un dato para ver su serie.</p>${C && C.nota ? `<p>${esc(C.nota)}</p>` : ''}`;
}
export const WIRP_NOTE = '<p>Lo que descuenta el mercado para la tasa de política de cada región. Cambio frente a la tasa de referencia de hoy: positivo = alzas, negativo = recortes.</p><p>El gráfico del cambio esperado a 12 meses acumula un dato por día desde el 1-dic-2026.</p>';
