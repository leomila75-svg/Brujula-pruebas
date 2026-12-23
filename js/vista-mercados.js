// Mercados: calendario económico por región (idea 5) y tasas que descuenta el mercado, «WIRP» (idea 8).
import { esc, fmt, fmtSigned, infoNote } from './util.js';

const REG = { us: 'EE.UU.', eu: 'Zona euro', cn: 'China', co: 'Colombia', em: 'EM sin China' };
// v5.3: subregiones de EM sin China por país del evento.
const SUBREG = { latam: ['BR', 'MX', 'CL', 'PE', 'AR'], asia: ['TW', 'KR', 'IN', 'ID', 'TH', 'MY', 'PH', 'VN'] };
const inReg = (e, reg) => reg === 'todas' || e.region === reg || (SUBREG[reg] && e.region === 'em' && SUBREG[reg].includes(e.pais));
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

// v5.2: calendario con el dato OBSERVADO frente al esperado y la sorpresa calificada (positiva, negativa o en línea;
// leve, moderada o fuerte). Arriba, el balance de sorpresas de los últimos 10 días por región.
const SENT = { positiva: 'Positiva', negativa: 'Negativa', en_linea: 'En línea', arriba: 'Arriba', abajo: 'Abajo' };
const sTone = (so) => (!so ? 'neu' : so.sentido === 'positiva' ? 'pos' : so.sentido === 'negativa' ? 'neg' : 'neu');
const MAGW = { leve: 1, moderada: 2, fuerte: 3 };
function sMeter(e) {
  const so = e.sorpresa;
  if (!so) return '';
  const d = so.pb != null ? so.pb / 12.5 : so.desvio != null && isFinite(so.desvio) ? so.desvio : so.arriba == null ? 0 : so.arriba ? 1 : -1;
  const x = 50 + (Math.max(-3, Math.min(3, d)) / 3) * 46;
  const lab = so.sentido === 'en_linea' ? 'En línea' : `${SENT[so.sentido] || so.sentido}${so.magnitud ? ' ' + so.magnitud : ''}`;
  return `<span class="sp-row t-${sTone(so)}"><span class="sp-m" role="img" aria-label="Sorpresa ${esc(lab)}${so.desvio != null ? `, ${fmt(Math.abs(so.desvio), 1)} desviaciones ${so.desvio >= 0 ? 'por encima' : 'por debajo'} de lo esperado` : ''}"><i style="left:${x.toFixed(1)}%"></i></span><em>${esc(lab)}${so.pb ? ` · ${so.pb > 0 ? '+' : '−'}${Math.abs(so.pb)} pb` : so.desvio != null && so.sentido !== 'en_linea' ? ` · ${fmt(Math.abs(so.desvio), 1)}σ` : ''}</em></span>`;
}
function surpSummary(C, reg, hoyK) {
  const desde = addK(hoyK, -10);
  const evs = C.eventos.filter((e) => e.sorpresa && dayKey(bog(e.fecha)) >= desde && inReg(e, reg));
  if (!evs.length) return '';
  const regs = reg === 'todas' ? ['us', 'eu', 'cn', 'co', 'em'] : [reg];
  const rows = regs.map((r) => {
    const xs = evs.filter((e) => e.region === r);
    if (!xs.length) return '';
    const pos = xs.filter((e) => e.sorpresa.sentido === 'positiva'), neg = xs.filter((e) => e.sorpresa.sentido === 'negativa');
    const neu = xs.length - pos.length - neg.length;
    const net = pos.reduce((a, e) => a + (MAGW[e.sorpresa.magnitud] || 1), 0) - neg.reduce((a, e) => a + (MAGW[e.sorpresa.magnitud] || 1), 0);
    const w = (n) => ((100 * n) / xs.length).toFixed(1);
    return `<li><span class="ss-n">${esc(REG[r])}</span><span class="ss-b" role="img" aria-label="${esc(REG[r])}: ${pos.length} positivas, ${neu} en línea, ${neg.length} negativas"><i class="p" style="width:${w(pos.length)}%"></i><i class="z" style="width:${w(neu)}%"></i><i class="n" style="width:${w(neg.length)}%"></i></span><span class="ss-c">${pos.length}·${neu}·${neg.length}</span><b class="t-${net > 0 ? 'pos' : net < 0 ? 'neg' : 'neu'}">${net > 0 ? '+' : net < 0 ? '−' : ''}${Math.abs(net)}</b></li>`;
  }).join('');
  return `<section class="ss"><div class="ss-h"><b>Sorpresas de los últimos 10 días</b><small><i class="p"></i>positivas <i class="z"></i>en línea <i class="n"></i>negativas · neto ponderado</small></div><ul>${rows}</ul></section>`;
}
export function calendarCard(c, reg) {
  const C = c.D.cal;
  if (!C) return `<p class="muted">${c.D.status.cal && c.D.status.cal.state === 'error' ? 'No se pudo cargar el calendario: ' + esc(c.D.status.cal.msg) : 'Cargando el calendario…'}</p>`;
  const hoyK = dayKey(bog(new Date().toISOString()));
  const vista = c.S.calVista === 'res' ? 'res' : 'prox';
  const all = C.eventos.map((e, i) => ({ ...e, i, k: dayKey(bog(e.fecha)) })).filter((e) => inReg(e, reg));
  // Próximos: desde ayer en adelante (lo de hoy con su dato si ya salió). Resultados: los publicados de los últimos 10 días.
  const evs = vista === 'res' ? all.filter((e) => e.observado && e.k >= addK(hoyK, -10) && e.k <= hoyK).sort((a, b) => b.fecha.localeCompare(a.fecha))
    : all.filter((e) => e.k >= addK(hoyK, -1));
  const days = [...new Set(evs.map((e) => e.k))];
  const row = (e, k) => {
    const s = e.serie && C.series[e.serie];
    const right = e.observado ? `<span><b class="cal-o">${esc(ffNum(e.observado))}</b></span>${e.pronostico ? `<span>Esp. ${esc(ffNum(e.pronostico))}</span>` : ''}`
      : e.pronostico || e.anterior ? `${e.pronostico ? `<span>Esp. <b>${esc(ffNum(e.pronostico))}</b></span>` : ''}${e.anterior ? `<span>Ant. ${esc(ffNum(e.anterior))}</span>` : ''}`
        : s && e.ultimo ? `<span>Último <b>${esc(fmtUlt(e.ultimo, s.unidad))}</b></span><span>${esc(perTxt(e.ultimo[0]))}</span>` : '';
    return `<li class="${k < hoyK && vista === 'prox' ? 'past' : ''}${e.observado ? ' obs' : ''}"><button type="button" class="cal-e" data-act="cal-ev" data-v="${e.i}"${s ? '' : ' data-noser="1"'}>
<span class="cal-t">${esc(hora(e.fecha))}</span><span class="cal-n"><b>${esc(e.titulo)}</b><small><i class="cal-r r-${e.region}">${esc(REG[e.region] || e.region)}</i>${e.impacto === 'alto' ? '<i class="cal-imp" title="Impacto alto">●</i>' : ''}${s ? ' · serie' : ''}</small>${sMeter(e)}</span>
<span class="cal-v">${right}</span></button></li>`;
  };
  const list = reg === 'em' && !all.length ? emBlock(c) : days.length ? days.map((k) => `<h3 class="cal-d${k < hoyK && vista === 'prox' ? ' past' : ''}">${esc(dayName(k))}</h3><ul class="cal">${evs.filter((e) => e.k === k).map((e) => row(e, k)).join('')}</ul>`).join('')
    : `<p class="muted">${vista === 'res' ? 'No hay datos publicados con sorpresa en los últimos 10 días para esta región.' : 'No hay publicaciones de estos indicadores en los próximos días.'}</p>`;
  return `
<div class="cal-tg">${seg('cal-vista', [['prox', 'Próximos'], ['res', 'Resultados']], vista, 'Vista del calendario')}</div>
${surpSummary(C, reg, hoyK)}${list}${reg === 'em' && all.length ? emBlock(c) : ''}`;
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
function sorpNote(ev) {
  const so = ev.sorpresa;
  if (!so) return '';
  if (so.sentido === 'en_linea') return 'El dato salió en línea con lo que esperaba el mercado.';
  const lado = so.arriba ? 'por encima' : 'por debajo';
  const mag = so.pb ? ` (${Math.abs(so.pb)} pb: ${so.magnitud})` : so.desvio != null ? ` (${fmt(Math.abs(so.desvio), 1)} desviaciones estándar de sus sorpresas históricas: ${so.magnitud})` : '';
  const que = so.sentido === 'positiva' ? 'una sorpresa positiva para la economía y los mercados' : so.sentido === 'negativa' ? 'una sorpresa negativa para la economía y los mercados' : 'una sorpresa sin un sentido claro';
  return `Salió ${lado} de lo esperado${mag}: ${que}.`;
}
export function seriesSheet(c, key, ev) {
  const C = c.D.cal, s = C && C.series[key];
  const head = ev ? `<h2>${esc(ev.titulo)}</h2><p class="note pre">${esc(REG[ev.region] || '')} · ${esc(dayName(dayKey(bog(ev.fecha))))}, ${esc(hora(ev.fecha))} · fuente del calendario: ${esc(ev.fuente)}</p>
${ev.observado || ev.pronostico || ev.anterior ? `<dl class="pf-kpi">${ev.observado ? `<div><dt>Observado</dt><dd class="t-${sTone(ev.sorpresa)}">${esc(ffNum(ev.observado))}</dd></div>` : ''}${ev.pronostico ? `<div><dt>Esperado</dt><dd>${esc(ffNum(ev.pronostico))}</dd></div>` : ''}${ev.anterior ? `<div><dt>Anterior</dt><dd>${esc(ffNum(ev.anterior))}</dd></div>` : ''}</dl>` : ''}
${ev.sorpresa ? `<div class="sp-big">${sMeter(ev)}<p class="note pre">${esc(sorpNote(ev))}</p></div>` : ''}` : '';
  if (!s) return `${head}${ev && ev.observado ? '' : '<p class="muted">No hay una serie pública gratuita para este dato.</p>'}`;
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
// v5.3: la región la elige el mapa de arriba (Global = todas; Latam y Asia = sus países en Emergentes).
const WIRP_REG = { us: ['us'], eu: ['eu'], cn: ['cn'], colombia: ['co'], em: ['em'], latam: ['em'], asia: ['em'] };
const WIRP_PAIS = { latam: ['Brasil', 'México', 'Chile', 'Perú', 'Colombia'], asia: ['Taiwán', 'Corea', 'India', 'Indonesia', 'Tailandia', 'Malasia', 'Filipinas'] };
const WIRP_H = { us: 'us', eu: 'eu', colombia: 'co', cn: 'cn' };
export function wirpCard(c, sel, scope = 'global') {
  const W = c.D.wirp;
  if (!W) return `<p class="muted">${c.D.status.wirp && c.D.status.wirp.state === 'error' ? 'No se pudieron cargar las tasas esperadas: ' + esc(c.D.status.wirp.msg) : 'Cargando las tasas esperadas…'}</p>`;
  const R = W.regiones;
  const mov = (pb) => (pb == null ? '' : Math.abs(pb) < 5 ? 'sin cambio' : `${fmtSigned(pb / 25, 1)} mov. de 25 pb`);
  const reg = (k) => {
    const x = R[k];
    if (!x) return '';
    if (k === 'em') {
      const n = infoNote(x.nombre, `<p>${esc(x.nota)} Fuente: ${esc(x.fuente)}.</p>`);
      const ps = WIRP_PAIS[scope] ? x.paises.filter((p) => WIRP_PAIS[scope].includes(p.pais)) : x.paises;
      if (!ps.length) return `<p class="muted">Todavía no hay tasas esperadas para los países de ${scope === 'latam' ? 'Latam' : 'Asia sin China'}.</p>`;
      return `<section class="card wirp"><div class="card-h"><h2>${esc(x.nombre)}${n.btn}</h2></div><ul class="wp">${ps.map((p) => `<li><span class="wp-p">${esc(p.pais)}</span><span>${p.politica != null ? fmt(p.politica, 2) + ' %' : 'sin dato'}</span><span class="wp-c">${p.mercado_1a != null ? `1 año ${fmt(p.mercado_1a, 2)} % · <b>${fmtSigned(p.cambio_pb, 0)} pb</b>` : '—'}</span></li>`).join('')}</ul>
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
  const hk = WIRP_H[scope] || (H.some(([v]) => v === sel) ? sel : 'us');
  return `${(WIRP_REG[scope] || ['us', 'eu', 'co', 'cn', 'em']).map(reg).join('')}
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
  return `<p>Inflación, empleo, PIB, PMI, consumo, confianza y decisiones de tasas, en hora de Bogotá. <b>Próximos</b>: lo que viene, con el dato esperado. <b>Resultados</b>: lo publicado en los últimos 10 días, con el dato observado frente al esperado.</p>
<p><b>Sorpresa.</b> Positiva o negativa según lo que significa para la economía y los mercados (una inflación o un desempleo por encima de lo esperado es negativa; un PMI, un empleo o unas ventas por encima, positiva). Tamaño según cuántas desviaciones estándar de sus sorpresas históricas se alejó del consenso: leve (menos de 0,75), moderada (hasta 1,75) o fuerte; en las decisiones de tasas, según los puntos básicos de diferencia (hasta 10 leve, hasta 25 moderada, más fuerte). La barra muestra el dato frente al consenso (centro): a la derecha, por encima; a la izquierda, por debajo. Neto ponderado: leve 1, moderada 2, fuerte 3.</p>${C && C.nota ? `<p>${esc(C.nota)}</p>` : ''}`;
}
export const WIRP_NOTE = '<p>Lo que descuenta el mercado para la tasa de política de cada región. Cambio frente a la tasa de referencia de hoy: positivo = alzas, negativo = recortes.</p><p>El gráfico del cambio esperado a 12 meses acumula un dato por día desde el 1-dic-2026.</p>';

// ---------------------------------------------------------------- v5.3: curva de TES
// Curva cero cupón en pesos del Banco de la República (1, 5 y 10 años) hoy, hace un mes y hace un año; pendiente
// (10 menos 1 año) e inflación implícita (pesos menos UVR).
const atBack = (s, days) => {
  if (!s || !s.length) return null;
  const t = new Date(Date.parse(s[s.length - 1][0] + 'T00:00:00Z') - days * 864e5).toISOString().slice(0, 10);
  let lo = 0, hi = s.length - 1;
  if (s[0][0] > t) return null;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (s[m][0] <= t) lo = m; else hi = m - 1; }
  return s[lo][1];
};
const lastOf = (s) => (s && s.length ? s[s.length - 1] : null);
export const TES_NOTE = '<p>Curva de rendimientos cero cupón de los TES en pesos que estima el Banco de la República (1, 5 y 10 años), con los TES más negociados del SEN para los días que aún no publica. La pendiente es la tasa a 10 años menos la de 1 año: positiva y amplia = curva empinada (el mercado pide más por prestar a largo plazo); cerca de cero o negativa = curva plana o invertida (suele anticipar recortes de tasas o menor crecimiento). La inflación implícita es la tasa en pesos menos la tasa real de los TES UVR del mismo plazo: lo que el mercado descuenta para la inflación promedio de esos años (incluye una prima de riesgo).</p>';
export function tesCurveCard(c) {
  const T = c.D.val && c.D.val.T;
  if (!T || !T.tes || !T.tes['10'] || !T.tes['1'] || !T.tes['5']) return '';
  const PL = ['1', '5', '10'];
  const now = PL.map((p) => lastOf(T.tes[p]) && lastOf(T.tes[p])[1]);
  if (now.some((x) => x == null)) return '';
  const m1 = PL.map((p) => atBack(T.tes[p], 30)), y1 = PL.map((p) => atBack(T.tes[p], 365));
  const fecha = lastOf(T.tes['10'])[0];
  const all = [...now, ...m1, ...y1].filter((x) => x != null);
  const lo = Math.floor(Math.min(...all) * 2) / 2 - 0.25, hi = Math.ceil(Math.max(...all) * 2) / 2 + 0.25;
  const W = 320, H = 150, L = 34, R = 28, Tp = 14, B = 24;
  const xOf = (p) => L + (+p - 1) / 9 * (W - L - R), yOf = (v) => Tp + (hi - v) / (hi - lo) * (H - Tp - B);
  const ticks = []; for (let v = Math.ceil(lo * 2) / 2; v <= hi; v += 0.5) ticks.push(v);
  const step = ticks.length > 6 ? 2 : 1;
  const line = (ys, cls, name) => {
    const pts = PL.map((p, i) => (ys[i] == null ? null : [xOf(p), yOf(ys[i]), ys[i], p])).filter(Boolean);
    if (pts.length < 2) return '';
    return `<path class="${cls}" d="M${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join('L')}"/>${pts.map(([x, y, v, p]) => `<circle class="${cls}" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"><title>${name}, ${p} ${p === '1' ? 'año' : 'años'}: ${fmt(v, 2)} %</title></circle>`).join('')}`;
  };
  const lab = PL.map((p, i) => `<text class="tc-v" x="${(xOf(p) + (i === 0 ? 6 : 0)).toFixed(1)}" y="${(yOf(now[i]) - 9).toFixed(1)}"${i === 0 ? ' text-anchor="start"' : ''}>${fmt(now[i], 2)}</text>`).join('');
  const svg = `<svg class="tc-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Curva de TES: 1 año ${fmt(now[0], 2)} %, 5 años ${fmt(now[1], 2)} %, 10 años ${fmt(now[2], 2)} %">
${ticks.filter((_, i) => i % step === 0).map((v) => `<line class="tc-g" x1="${L}" x2="${W - R}" y1="${yOf(v).toFixed(1)}" y2="${yOf(v).toFixed(1)}"/><text class="tc-a" x="${L - 6}" y="${(yOf(v) + 4).toFixed(1)}">${fmt(v, 1)}</text>`).join('')}
${PL.map((p) => `<text class="tc-x" x="${xOf(p).toFixed(1)}" y="${H - 6}">${p} ${p === '1' ? 'año' : 'años'}</text>`).join('')}
${line(y1, 'tc-y', 'Hace 1 año')}${line(m1, 'tc-m', 'Hace 1 mes')}${line(now, 'tc-n', 'Hoy')}${lab}</svg>`;
  const pb = (a, b) => (a == null || b == null ? '—' : `${fmtSigned((a - b) * 100, 0)} pb`);
  const tone = (a, b) => (a == null || b == null || Math.abs(a - b) < 0.05 ? 'neu' : a > b ? 'neg' : 'pos');
  const slope = now[2] - now[0], slM = m1[2] != null && m1[0] != null ? m1[2] - m1[0] : null, slY = y1[2] != null && y1[0] != null ? y1[2] - y1[0] : null;
  const forma = slope > 1 ? 'empinada' : slope > 0.25 ? 'con pendiente moderada' : slope > -0.25 ? 'plana' : 'invertida';
  const camb = slM == null ? '' : Math.abs(slope - slM) < 0.1 ? 'sin cambio relevante en el último mes' : slope > slM ? `se empinó ${fmt((slope - slM) * 100, 0)} pb en el último mes` : `se aplanó ${fmt((slM - slope) * 100, 0)} pb en el último mes`;
  const be = (p) => lastOf(T.be && T.be[p]);
  const beRow = (p) => { const x = be(p); if (!x) return ''; const a = atBack(T.be[p], 30), b = atBack(T.be[p], 365);
    return `<tr><th scope="row">Inflación implícita ${p} años</th><td>${fmt(x[1], 2)} %</td><td>${pb(x[1], a)}</td><td>${pb(x[1], b)}</td></tr>`; };
  const n = infoNote('Curva de TES', TES_NOTE);
  return `<section class="card tc"><div class="card-h"><h2>Curva de TES${n.btn}</h2><span class="badge">${esc(fechaCorta(fecha))}</span></div>${n.div}
<p class="note pre">Curva ${esc(forma)}: 10 años ${fmt(slope * 100, 0)} pb por encima de 1 año${camb ? `; ${esc(camb)}` : ''}.</p>
${svg}<div class="legend tc-leg"><span><i class="sw1 tc-l-n"></i>Hoy</span><span><i class="sw1 tc-l-m"></i>Hace 1 mes</span><span><i class="sw1 tc-l-y"></i>Hace 1 año</span></div>
<table class="pf-t pf-r tc-t"><thead><tr><th></th><th>Hoy</th><th>1 mes</th><th>1 año</th></tr></thead><tbody>
${PL.map((p, i) => `<tr><th scope="row">TES ${p} ${p === '1' ? 'año' : 'años'}</th><td>${fmt(now[i], 2)} %</td><td class="t-${tone(now[i], m1[i])}">${pb(now[i], m1[i])}</td><td class="t-${tone(now[i], y1[i])}">${pb(now[i], y1[i])}</td></tr>`).join('')}
<tr class="sub"><th scope="row">Pendiente 10 − 1 años</th><td>${fmt(slope * 100, 0)} pb</td><td>${slM == null ? '—' : `${fmtSigned((slope - slM) * 100, 0)} pb`}</td><td>${slY == null ? '—' : `${fmtSigned((slope - slY) * 100, 0)} pb`}</td></tr>
${beRow('5')}${beRow('10')}</tbody></table>
<p class="note">Fuente: Banco de la República (curva cero cupón en pesos y en UVR) y SEN. Tasas que suben = precios de los TES que bajan.</p></section>`;
}
const fechaCorta = (d) => `${+d.slice(8, 10)} ${MES[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;
