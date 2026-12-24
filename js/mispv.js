// Mis PV: las Pensiones Voluntarias del cliente en Porvenir. Cuatro vistas (Resumen, Desempeño, Simular y Metas), hoja de
// cada producto, selector de cliente (tres de demostración y «Mi cuenta», con datos solo en el teléfono), hoja del
// asesor e informe en PDF. Cálculos en mispv-motor.js.
import { esc, fmt, fmtSigned, infoNote } from './util.js';
import { riskGauge } from './charts.js';
import * as P from './portafolio.js';
import { moduleSwitch } from './taylor.js';
import { hoyCard, whatIf, probLabel, goalBase, xray, quizSheet, PERFIL_RANGO, taxTop, TAX_NOTE } from './mispv-extra.js';
import { PV, PV_IDX, DEMO, pvModel, mixStats, clientReturn, mixReturn, unitReturn, cashReturn, PERIODS, goalSim, FICHA_FECHA, currentClient, clientList, myClient } from './mispv-motor.js';

const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fmtD = (d) => (d ? `${+d.slice(8, 10)} ${MES[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '');
const pct = (x, d = 1) => (x == null || !isFinite(x) ? '—' : `${fmt(x * 100, d)} %`);
const pctS = (x, d = 1) => (x == null || !isFinite(x) ? '—' : `${fmtSigned(x * 100, d)} %`);
// Ocultar montos: con el ojo activado, los pesos se reemplazan por puntos (los porcentajes siguen visibles).
let HIDE = false;
export function setHide(v) { HIDE = !!v; }
export const isHidden = () => HIDE;
// Pesos colombianos en millones: «$ 254,6 M»; desde mil millones, sin decimales.
export const money = (v) => (v == null || !isFinite(v) ? '—' : HIDE ? '$ •••' : `$ ${fmt(v / 1e6, Math.abs(v) >= 1e9 ? 0 : 1)} M`);
const moneyS = (v) => (v == null || !isFinite(v) ? '—' : HIDE ? '•••' : `${v >= 0 ? '+' : '−'}${money(Math.abs(v))}`);
const tone = (x) => (x == null ? 'neu' : x > 0.0005 ? 'pos' : x < -0.0005 ? 'neg' : 'neu');
const seg = (act, opts, cur, label) => `<div class="seg sm" role="group" aria-label="${esc(label)}">${opts.map(([v, t]) =>
  `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${v === cur}">${esc(t)}</button>`).join('')}</div>`;
export const PERFIL = ['Conservador', 'Moderado', 'Agresivo'];
const EYE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.3 4.2M6.2 6.3C3.6 8.1 2 12 2 12s3.6 7 10 7c1.7 0 3.2-.5 4.5-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
const USER = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M4 20c1.5-4 4.5-6 8-6s6.5 2 8 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

export const PV_TABS = [['res', 'Resumen'], ['des', 'Desempeño'], ['sim', 'Simular'], ['met', 'Metas']];
export function pvState(S) {
  const st = S.pv || {};
  let cli = currentClient(S);
  const alloc = Array.isArray(st.alloc) && st.alloc.length === PV.length ? st.alloc : null;
  // Metas: varias por cliente (Fintual); cada una con su monto, plazo, aporte y fuente (todo el PV o un portafolio).
  const raw = (st.metas || {})[cli.id] || {};
  const list = Array.isArray(raw.list) && raw.list.length ? raw.list
    : [{ n: 'Retiro', goal: +raw.goal > 0 ? +raw.goal : cli.meta.goal, years: +raw.years > 0 ? +raw.years : cli.meta.years, monthly: raw.monthly != null ? +raw.monthly : cli.meta.monthly, mp: -1 }];
  const sel = Math.min(list.length - 1, Math.max(0, +raw.sel || 0)), g = list[sel];
  const perf = (st.perfiles || {})[cli.id];
  if (perf != null && cli.id !== 'mia') cli = { ...cli, perfil: perf };
  const tx = st.tx || {};
  return { cli, metas: list, sel, mp: g.mp != null ? +g.mp : -1, gname: g.n || 'Meta',
    tx: { ing: +tx.ing > 0 ? +tx.ing : 15e6, apo: tx.apo != null ? +tx.apo : 2e6, otr: tx.otr != null ? +tx.otr : 0 }, tab: PV_TABS.some(([v]) => v === st.tab) ? st.tab : 'res', per: PERIODS.some(([v]) => v === st.per) ? st.per : '1A',
    amt: +st.amt > 0 ? +st.amt : 10e6, alloc, add: Array.isArray(st.add) ? st.add.filter((i) => PV[i]) : [], modo: st.modo === 'apo' ? 'apo' : 'pv',
    musrc: ['val', 'hist', 'mio'].includes(st.musrc) ? st.musrc : 'val', mymu: Array.isArray(st.mymu) && st.mymu.length === PV.length ? st.mymu : PV.map(() => null),
    goal: +g.goal > 0 ? +g.goal : cli.meta.goal, years: +g.years > 0 ? +g.years : cli.meta.years, monthly: g.monthly != null ? +g.monthly : cli.meta.monthly,
    hide: !!st.hide, demo: !!st.demo };
}
// Supuesto de rentabilidad esperada (24-dic, pedido de Leonardo): Valoración (el del modelo), Histórico (la rentabilidad
// anual de la ficha: 5 años, o 3 o 1 si no hay) o Mis supuestos (los escribe el cliente; se guardan solo en su teléfono).
// Se usa en todo Mis PV: Resumen, Simular, eficiencia y Metas. Si a un portafolio le falta el dato, usa el de Valoración.
export const MU_SRCS = [['val', 'Valoración'], ['hist', 'Histórico'], ['mio', 'Mis supuestos']];
export function histMu(p) {
  const r = (p.ficha && p.ficha.ret) || {};
  const w = ['5A', '3A', '1A'].find((k) => r[k] != null);
  return w ? { v: r[w] / 100, w } : null;
}
const memoMu = new WeakMap();
export function withMu(M, st) {
  if (!M || !st || st.musrc === 'val') return M;
  const mu = M.mu.map((x, i) => {
    if (st.musrc === 'hist') { const h = histMu(PV[i]); return h ? h.v : x; }
    const m = st.mymu && st.mymu[i];
    return m != null && isFinite(m) ? m / 100 : x;
  });
  const key = `${st.musrc}|${mu.map((x) => x.toFixed(5)).join(',')}`, o = memoMu.get(M);
  if (o && o.key === key) return o.M;
  const M2 = { ...M, mu, muVal: M.mu };
  memoMu.set(M, { key, M: M2 });
  return M2;
}
export const pvModelFor = (c) => withMu(pvModel(c.D, currentClient(c.S)), pvState(c.S));

const METHOD = `<p><b>Clientes.</b> Laura, Andrés y Camila son clientes de demostración: sus nombres, saldos y movimientos son inventados. «Mi cuenta» usa los saldos que el usuario carga en su propio teléfono; se guardan solo ahí y no se envían a ningún servidor. En la versión integrada, saldos, movimientos, valores de unidad y perfil llegarían de Porvenir con la autorización del cliente; los documentos oficiales (extracto, certificados) seguirían en la plataforma de Porvenir.</p>
<p><b>Datos de los portafolios.</b> 10 alternativas del Fondo Voluntario de Pensión Porvenir: los 4 diversificados, Preferente Plus, Renta Fija Ecopetrol 2031, Acciones Colombia Pesos, Acciones Tech+, Acciones Inteligencia Artificial y Big Data, y Crypto Porvenir. Rentabilidades, volatilidades, inversión en el exterior, principales inversiones, valor y partícipes: fichas técnicas al 31 de octubre de 2026. Composición de los diversificados: Rendición de Cuentas del primer semestre de 2026.</p>
<p><b>Cómo se modela cada portafolio.</b> Liquidez al IBR. Renta fija colombiana al IBR más una fracción del movimiento del TES a 10 años (0,05 en Conservador y Preferente Plus; 1 en Ecopetrol 2031). Renta fija del exterior a la tasa de fondos federales más una fracción del movimiento del bono del Tesoro de EE.UU. a 10 años. Acciones colombianas al MSCI Colombia (Acciones Colombia Pesos: 1,05 veces su movimiento). Acciones temáticas al movimiento de las acciones de EE.UU. multiplicado por su sensibilidad: Tech+ 1,45; Inteligencia Artificial 2; Crypto 3,4, en pesos y sin cobertura. Crypto es una aproximación porque la app aún no tiene la serie del bitcoin. Fracciones, sensibilidades y cobertura cambiaria se calibraron con la volatilidad oficial de cada portafolio.</p>
<p><b>Valor de unidad.</b> Estimado con esos componentes (en pesos, rebalanceo mensual) y ajustado para que su rentabilidad coincida con la oficial de la ficha en cada ventana que publica (neta de comisiones). Después del corte de la ficha se aplica la diferencia anual entre el portafolio real y su modelo. En la versión integrada se usaría el valor de unidad oficial de cada día.</p>
<p><b>Rentabilidad de tu dinero.</b> En los clientes de demostración, tasa interna de retorno con sus aportes y retiros (ponderada por dinero). En «Mi cuenta», la rentabilidad anual que reporta Porvenir desde el inicio; para los demás períodos, la de tu mezcla de hoy con los valores de unidad (ponderada por tiempo). La de cada portafolio es la de su valor de unidad. Anual desde un año; en períodos más cortos, la del período.</p>
<p><b>Nivel de riesgo.</b> Escala SRRI de la regulación europea de fondos: volatilidad anual en pesos con retornos semanales de 5 años. Conservador hasta 5 %; Moderado de 5 % a 10 %; Agresivo más de 10 %. Se compara con el perfil de riesgo del cliente.</p>
<p><b>Rentabilidad esperada.</b> La de Valoración por bloque (utilidad esperada más inflación de largo plazo en acciones, tasa a 10 años en bonos, tasa de hoy en efectivo), con la cobertura de cada portafolio, menos la diferencia anual entre cada portafolio real y su modelo (comisiones y selección). Acciones temáticas y cripto: la de las acciones de EE.UU., sin prima extra por su mayor riesgo. Ecopetrol 2031: la tasa del bono, porque se mantiene al vencimiento. Es una estimación, no una promesa.</p>
<p><b>Peor caída.</b> El peor de los episodios históricos de estrés (2008, 2013, 2020, Colombia 2022) con la composición de hoy.</p>
<p><b>Metas.</b> 1.500 escenarios mensuales con la rentabilidad esperada y la volatilidad de la mezcla, sin impuestos. Proyección, no promesa.</p>`;

// ---------------------------------------------------------------- vista principal
function clientBar(st) {
  const cli = st.cli, mine = cli.id === 'mia';
  const tag = mine ? 'Tus datos' : 'Demo';
  return `<div class="pv-cli"><button type="button" class="pv-cli-b" data-act="pv-cli" aria-label="Cambiar de cliente">${USER}<span><b>${esc(cli.nombre)}<em class="pv-tag${mine ? ' mine' : ''}">${tag}</em></b><small>${esc(cli.desc)}</small></span><i aria-hidden="true">▾</i></button>
<button type="button" class="pv-eye" data-act="pv-hide" aria-pressed="${st.hide}" aria-label="${st.hide ? 'Mostrar montos' : 'Ocultar montos'}">${st.hide ? EYE_OFF : EYE}</button></div>
<p class="pv-proto">${mine ? 'Tus datos · guardados solo en este teléfono' : st.demo ? 'Modo demostración · cliente y cifras inventados' : 'Cliente de demostración · cifras inventadas'}</p>`;
}
export function viewMisPV(c) {
  const st = pvState(c.S);
  setHide(st.hide);
  const M = withMu(pvModel(c.D, st.cli), st);
  const n = infoNote('Mis PV', METHOD);
  const head = (sub) => `<div class="pv-h1row"><h1 class="page-h">Mis PV${n.btn}</h1>${moduleSwitch('pv')}</div><p class="pv-sub">${sub}</p>${n.div}`;
  if (!M) {
    const s = c.D.status.ret || {};
    return `${head('Pensiones Voluntarias')}<p class="muted">${s.state === 'error' ? 'No se pudieron cargar las series: ' + esc(s.msg) : 'Cargando tus Pensiones Voluntarias…'}</p>`;
  }
  const tabs = `<div class="seg mk pv-tabs" role="group" aria-label="Sección de Mis PV">${PV_TABS.map(([v, t]) => `<button type="button" data-act="pv-tab" data-v="${v}" aria-pressed="${v === st.tab}">${esc(t)}</button>`).join('')}</div>`;
  const top = `${head(`Pensiones Voluntarias Porvenir · al ${esc(fmtD(M.snapshot && st.cli.snapshot.fecha ? st.cli.snapshot.fecha : M.to))}`)}${clientBar(st)}${tabs}`;
  if (st.tab === 'des') return top + desempeno(c, M, st);
  if (st.tab === 'sim') return top + simular(c, M, st);
  if (st.tab === 'met') return top + metas(c, M, st);
  return top + resumen(c, M, st);
}

function align(step, perfil) {
  if (!step) return { k: 'na', t: 'Sin dato', d: '' };
  if (perfil == null) return { k: 'na', t: 'Sin perfil de riesgo', d: `Tu PV está en ${step.label}. Elige tu perfil en «${'Cliente'}» para compararlo.` };
  if (step.zone === perfil) return { k: 'ok', t: 'Alineado con el perfil', d: `El PV está en ${step.label}; el perfil es ${PERFIL[perfil]}.` };
  if (step.zone > perfil) return { k: 'up', t: 'Por encima del perfil', d: `El PV está en ${step.label}, más riesgo que el perfil ${PERFIL[perfil]}.` };
  return { k: 'dn', t: 'Por debajo del perfil', d: `El PV está en ${step.label}, menos riesgo que el perfil ${PERFIL[perfil]}.` };
}
const ALIGN_IC = { ok: '✓', up: '↑', dn: '↓', na: '·' };
const gaugeOf = (X, Xb = null, aria = '') => riskGauge(P.SRRI_STEPS, X.vol, Xb ? Xb.vol : null, {
  label: X.step ? X.step.label : '—', lines: X.step ? [P.SRRI_ZONES[X.step.zone], P.SRRI_SUBS[X.step.sub]] : null, sub: `${pct(X.vol)} anual`, aria });
const order = (M) => PV.map((p, i) => i).filter((i) => M.held[i]).sort((a, b) => M.saldo[b] - M.saldo[a]);
const fr = (r) => (r == null ? '—' : pctS(r.annual ? r.r : r.cum));

// ---------------------------------------------------------------- Resumen
function resumen(c, M, st) {
  const X = mixStats(M, M.share), A = align(X.step, st.cli.perfil);
  let hero;
  if (M.snapshot) {
    const R = M.resumen, net = R ? R.aportes + R.retiros : null, ytd = mixReturn(M, 'YTD');
    const gain = R && R.valorizacion != null ? R.valorizacion : net != null ? M.total - net : null;
    hero = `<div class="pv-tot"><small>Saldo total</small><b>${money(M.total)}</b>
${R ? `<span class="t-${tone(gain)}">${moneyS(gain)} de valorización desde ${esc(fmtD(R.inicio))}</span>` : `<span class="muted">Saldos al ${esc(fmtD(st.cli.snapshot.fecha))}</span>`}</div>
<dl class="pv-kp"><div><dt>Rentabilidad anual</dt><dd class="t-${tone(R && R.rent)}">${R && R.rent != null ? pct(R.rent, 2) : '—'}</dd><small>reportada por Porvenir</small></div>
<div><dt>Este año</dt><dd class="t-${tone(ytd && ytd.cum)}">${ytd ? pctS(ytd.cum) : '—'}</dd><small>con tu mezcla de hoy</small></div>
<div><dt>Aportes netos</dt><dd>${net != null ? money(net) : '—'}</dd><small>aportes − retiros</small></div></dl>`;
  } else {
    const net = M.net[M.net.length - 1], gain = M.total - net, ini = clientReturn(M, 'INI'), ytd = clientReturn(M, 'YTD');
    hero = `<div class="pv-tot"><small>Saldo total</small><b>${money(M.total)}</b>
<span class="t-${tone(gain)}">${moneyS(gain)} (${pctS(net > 0 ? gain / net : null)}) sobre lo aportado</span></div>
<dl class="pv-kp"><div><dt>Rentabilidad anual del dinero</dt><dd class="t-${tone(ini && ini.r)}">${ini ? pct(ini.r) : '—'}</dd><small>desde ${esc(fmtD(M.flows[0].d))}</small></div>
<div><dt>Este año</dt><dd class="t-${tone(ytd && ytd.cum)}">${ytd ? pctS(ytd.cum) : '—'}</dd><small>año corrido</small></div>
<div><dt>Aportes netos</dt><dd>${money(net)}</dd><small>aportes − retiros</small></div></dl>`;
  }
  const rows = order(M).map((i) => {
    const p = PV[i], sd = Math.sqrt(M.S[i][i]), step = P.srriStep(sd);
    const r = M.snapshot ? unitReturn(M, i, '1A') : clientReturn(M, 'INI', i), lab = M.snapshot ? (r && r.annual ? '1 año' : 'desde su inicio') : (r && r.annual ? 'anual' : '');
    return `<li><button type="button" class="pv-row" data-act="pv-prod" data-v="${i}" aria-label="Ver ${esc(p.name)}">
<span class="pv-n"><b>${esc(p.short)}</b><small>${esc(step ? step.label : '')} · ${pct(M.share[i], 0)} del total</small></span>
<span class="pv-bar" aria-hidden="true"><i class="pv-c${i}" style="width:${Math.max(2, M.share[i] * 100).toFixed(1)}%"></i></span>
<span class="pv-v"><b>${money(M.saldo[i])}</b><small class="t-${tone(r && r.r)}">${r ? `${pctS(r.annual ? r.r : r.cum)} ${lab}` : ''}</small></span></button></li>`;
  }).join('');
  const others = PV.map((p, i) => ({ p, i })).filter(({ i }) => !M.held[i]).map(({ p, i }) => `<button type="button" class="chip" data-act="pv-prod" data-v="${i}">${esc(p.short)}</button>`).join('');
  const stack = (parts) => `<span class="pv-stack" aria-hidden="true">${parts.map(([v, cls]) => `<i class="${cls}" style="width:${(v * 100).toFixed(1)}%"></i>`).join('')}</span>`;
  const lg = (parts) => `<span class="pv-lg">${parts.map(([v, cls, t]) => `<span><i class="${cls}"></i>${esc(t)} <b>${pct(v, 0)}</b></span>`).join('')}</span>`;
  const n1 = infoNote('Nivel de riesgo', '<p>Volatilidad anual en pesos del PV completo (retornos semanales de 5 años), con la escala SRRI: Conservador hasta 5 %, Moderado de 5 % a 10 %, Agresivo más de 10 %. Se compara con el perfil de riesgo del cliente; en la versión integrada, el perfil viene de la encuesta en Porvenir.</p>');
  const n2 = infoNote('El PV por dentro', '<p>Suma lo que hay dentro de cada portafolio, ponderado por el saldo en cada uno, con la composición publicada por Porvenir. Dólar sin cubrir: la parte del PV que sube o baja con el dólar frente al peso. Concentración: el portafolio con más saldo. Peor caída: la del peor episodio histórico de estrés con la composición de hoy.</p>');
  const conc = X.top.i >= 0 ? `<div><dt>Mayor concentración</dt><dd>${pct(X.top.x, 0)}</dd><small>${esc(PV[X.top.i].short)}</small></div>` : '';
  return `<section class="card pv-hero">${hero}</section>
${hoyCard(c, M, !HIDE, moneyS)}
<section class="card pv-risk"><div class="card-h"><h2>Nivel de riesgo${n1.btn}</h2></div>${n1.div}
<div class="pv-rg">${gaugeOf(X, null, `Nivel de riesgo del PV: ${X.step ? X.step.label : 'sin dato'}, volatilidad ${pct(X.vol)}`)}</div>
<p class="pv-al al-${A.k}"><span>${ALIGN_IC[A.k]}</span><b>${esc(A.t)}</b><small>${esc(A.d)}${st.cli.perfil != null ? ` Rango de comodidad: ${esc(PERFIL_RANGO[st.cli.perfil])}.` : ''}</small></p>
<button type="button" class="link block pv-qlink" data-act="pv-quiz">¿Cuál es mi perfil? Responde 5 preguntas${'›'}</button></section>
<section class="card"><div class="card-h"><h2>Por producto</h2><span class="badge">${PV.filter((_, i) => M.held[i]).length} portafolios</span></div>
<ul class="pv-rows">${rows}</ul>${others ? `<p class="pv-oth"><small>También disponibles:</small>${others}</p>` : ''}</section>
<section class="card"><div class="card-h"><h2>El PV por dentro${n2.btn}</h2></div>${n2.div}
<div class="pv-in"><span class="pv-in-t">Por clase de activo</span>${stack([[X.rv, 'k-rv'], [X.rf, 'k-rf'], [X.liq, 'k-lq']])}${lg([[X.rv, 'k-rv', 'Renta variable'], [X.rf, 'k-rf', 'Renta fija'], [X.liq, 'k-lq', 'Liquidez']])}</div>
<div class="pv-in"><span class="pv-in-t">Por origen</span>${stack([[X.co, 'k-co'], [X.ext, 'k-ex']])}${lg([[X.co, 'k-co', 'Colombia'], [X.ext, 'k-ex', 'Exterior']])}</div>
<dl class="pv-kp sm pv-kp4"><div><dt>Dólar sin cubrir</dt><dd>${pct(X.usd, 0)}</dd></div><div><dt>Rentabilidad esperada</dt><dd>${pct(X.mu)}</dd></div>
<div><dt>Peor caída en estrés</dt><dd class="t-neg">${X.worst ? pctS(X.worst.tot, 0) : '—'}</dd><small>${X.worst ? esc(X.worst.cod) : ''}</small></div>${conc}</dl>
${xray(M, X, money, HIDE)}</section>
<div class="btn-row pv-btns"><a class="btn sm" href="#informe-pv">Informe en PDF</a><button type="button" class="btn sm ghost" data-act="pv-asesor">Hablar con mi asesor</button></div>`;
}

// ---------------------------------------------------------------- Desempeño
function desempeno(c, M, st) {
  const per = st.per, pname = PERIODS.find(([v]) => v === per)[1];
  const tot = M.snapshot ? (per === 'INI' ? clientReturn(M, 'INI') : mixReturn(M, per)) : clientReturn(M, per);
  const rows = order(M).map((i) => {
    const p = PV[i], r = unitReturn(M, i, per);
    const sub = M.snapshot ? `${money(M.saldo[i])}${r.short ? ' · desde su inicio' : ''}` : `${money(M.saldo[i])} · ganancia ${moneyS(M.saldo[i] - M.netBy[i])}`;
    return `<tr><th scope="row"><i class="pv-dot pv-c${i}"></i>${esc(p.short)}<small>${sub}</small></th><td class="t-${tone(r.r)}">${fr(r)}</td></tr>`;
  }).join('');
  const refs = PV.map((p, i) => ({ p, i })).filter(({ i }) => !M.held[i] && PV[i].grupo === 'Diversificados').map(({ p, i }) => { const r = unitReturn(M, i, per); return `<tr class="ref"><th scope="row">${esc(p.short)}<small>no lo tiene</small></th><td class="t-${tone(r.r)}">${fr(r)}</td></tr>`; }).join('');
  const ibr = cashReturn(M, per);
  const ipc = c.D.cal && c.D.cal.series && c.D.cal.series.ipc_CO && c.D.cal.series.ipc_CO.datos;
  const infl = ipc && ipc.length ? ipc[ipc.length - 1][1] / 100 : null;
  const n = infoNote('Desempeño', M.snapshot
    ? '<p><b>Mi cuenta</b>: «Desde el inicio» es la rentabilidad anual que reporta Porvenir. Para los demás períodos se usa tu mezcla de hoy con los valores de unidad (como si hubieras tenido estos mismos saldos todo el período), porque la app no tiene tus movimientos. <b>Gráfico</b>: el valor de tu mezcla de hoy en los últimos 3 años. <b>Cada portafolio</b>: la de su valor de unidad (estimado). <b>Referencias</b>: diversificados que no tienes, efectivo en pesos (IBR) e inflación.</p>'
    : '<p><b>El PV</b>: rentabilidad del dinero (tasa interna de retorno con aportes y retiros). <b>Cada portafolio</b>: la de su valor de unidad (estimado). Anual en 1 año, 3 años y desde el inicio; en 1 mes y año corrido, la del período. <b>Referencias</b>: diversificados que no tiene, efectivo en pesos (IBR) e inflación de los últimos 12 meses.</p>');
  const real = tot && tot.annual && infl != null && (per === '1A' || per === '3A' || per === 'INI') ? (1 + tot.r) / (1 + infl) - 1 : null;
  const chartT = M.snapshot ? 'Tu mezcla de hoy, últimos 3 años' : 'Valor del PV y lo aportado';
  const legend = M.snapshot ? `<span><i class="sw1 pv-l-v"></i>Valor de tu mezcla de hoy${HIDE ? ' (base 100)' : ''}</span>` : `<span><i class="sw1 pv-l-v"></i>Valor del PV${HIDE ? ' (base 100)' : ''}</span>${HIDE ? '' : '<span><i class="sw1 pv-l-a"></i>Aportes netos</span>'}`;
  const big = M.snapshot && per !== 'INI' ? 'Tu mezcla de hoy' : M.snapshot ? 'Tu PV (Porvenir)' : 'El PV';
  return `<section class="card pv-perf"><div class="card-h wrap"><h2>${chartT}${n.btn}</h2></div>${n.div}
<div class="ichart" data-chart="pv-val" aria-label="${esc(chartT)}"></div>
<div class="legend">${legend}</div></section>
<section class="card"><div class="card-h wrap"><h2>Rentabilidad</h2>${seg('pv-per', PERIODS.map(([v, t]) => [v, v === 'INI' ? 'Inicio' : v === 'YTD' ? 'Año' : v]), per, 'Período')}</div>
<p class="pv-big"><span>${big} · ${esc(pname)}</span><b class="t-${tone(tot && tot.r)}">${fr(tot)}</b>${tot && tot.annual ? '<small>anual</small>' : ''}${real != null ? `<small class="pv-real">real (después de inflación): ${pctS(real)}</small>` : ''}</p>
<table class="pf-t pv-t"><thead><tr><th></th><th>${tot && tot.annual ? 'Anual' : 'Período'}</th></tr></thead><tbody>${rows}
${refs ? `<tr class="sep"><th colspan="2">Referencias</th></tr>${refs}` : '<tr class="sep"><th colspan="2">Referencias</th></tr>'}
<tr class="ref"><th scope="row">Efectivo en pesos (IBR)</th><td>${fr(ibr)}</td></tr>
${infl != null ? `<tr class="ref"><th scope="row">Inflación<small>últimos 12 meses</small></th><td>${pct(infl)}</td></tr>` : ''}</tbody></table></section>
${M.snapshot ? desdeInicio(M) : movimientos(M)}
<div class="btn-row pv-btns"><a class="btn sm" href="#informe-pv">Informe en PDF</a></div>`;
}
function desdeInicio(M) {
  const R = M.resumen;
  if (!R) return '<section class="card"><div class="card-h"><h2>Desde el inicio</h2></div><p class="muted">Carga el resumen de tu extracto (aportes, retiros y rentabilidad) para verlo aquí.</p></section>';
  const li = (t, v, cls = 'neu', sub = '') => `<li><span><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span><b class="t-${cls}">${v}</b></li>`;
  return `<section class="card"><div class="card-h"><h2>Desde el inicio</h2><span class="badge">${esc(fmtD(R.inicio))}</span></div><ul class="pv-mov">
${li('Aportes', money(R.aportes))}${li('Retiros', moneyS(R.retiros), R.retiros < 0 ? 'neg' : 'neu')}
${R.valorizacion != null ? li('Valorización', moneyS(R.valorizacion), tone(R.valorizacion)) : ''}${R.beneficio ? li('Beneficio tributario', moneyS(R.beneficio), 'neu') : ''}
${R.rent != null ? li('Rentabilidad anual', pct(R.rent, 2), tone(R.rent), 'reportada por Porvenir') : ''}</ul></section>`;
}
function movimientos(M) {
  const last = M.flows.slice().reverse().filter((f) => f.t !== 'Aporte mensual').slice(0, 4);
  const monthly = M.flows.filter((f) => f.t === 'Aporte mensual' && f.d >= M.to.slice(0, 4) + '-01-01').reduce((a, f) => a + f.v, 0);
  return `<section class="card"><div class="card-h"><h2>Movimientos</h2></div><ul class="pv-mov">
${monthly ? `<li><span><b>Aportes mensuales</b><small>este año</small></span><b>${money(monthly)}</b></li>` : ''}
${last.map((f) => `<li><span><b>${esc(f.t)}</b><small>${esc(PV[f.p].short)} · ${esc(fmtD(f.d))}</small></span><b class="t-${f.v < 0 ? 'neg' : 'neu'}">${moneyS(f.v)}</b></li>`).join('')}</ul></section>`;
}

// ---------------------------------------------------------------- Simular un aporte
// Portafolios con control: los que tiene el cliente, los que agregó y los que tienen parte del aporte.
export function pvShown(M, st) {
  const set = new Set(PV.map((_, i) => i).filter((i) => M.held[i] || st.add.includes(i) || (st.alloc && st.alloc[i] > 0)));
  if (!set.size) PV.forEach((p, i) => { if (p.grupo === 'Diversificados') set.add(i); });
  return [...set].sort((a, b) => a - b);
}
// 24-dic: dos formas de simular. «Todo mi PV»: las barras son la composición de todo el saldo (traslados entre
// portafolios), y cada movimiento cambia el riesgo y la rentabilidad. «Un aporte»: las barras reparten solo el aporte
// nuevo (con saldos grandes el cambio es pequeño; por eso cada cifra muestra cuánto cambió).
export function simCalc(M, st) {
  if (st.modo !== 'apo') {
    const alloc = st.alloc || M.share.map((x) => x * 100);
    const s = alloc.reduce((a, b) => a + b, 0) || 1, a = alloc.map((x) => x / s);
    const after = a.map((x) => x * M.total), mov = after.reduce((t, x, i) => t + Math.max(0, x - M.saldo[i]), 0);
    return { a, after, T: M.total, mov, X0: mixStats(M, M.share), X1: mixStats(M, a), w1: a };
  }
  const alloc = st.alloc || M.share.map((x) => x * 100);
  const s = alloc.reduce((a, b) => a + b, 0) || 1, a = alloc.map((x) => x / s);
  const after = M.saldo.map((x, i) => x + st.amt * a[i]), T = after.reduce((x, y) => x + y, 0);
  const w1 = after.map((x) => x / T);
  return { a, after, T, X0: mixStats(M, M.share), X1: mixStats(M, w1), w1 };
}
// Frontera eficiente de los 10 portafolios (sin cortos, suma 100 %), con la rentabilidad esperada y las covarianzas del
// modelo de Mis PV. «Eficiencia»: qué parte de la rentabilidad de la frontera con el mismo riesgo logra la mezcla.
const memoFr = new WeakMap();
const TEMATICOS = new Set(['tech', 'ia', 'crypto']);
export function pvFrontier(M) {
  if (memoFr.has(M)) return memoFr.get(M);
  // Topes (decisión de Leonardo, 24-dic): máximo 40 % por portafolio y 20 % en cada temático (Tech+, IA y Crypto),
  // para que la frontera no salga en soluciones de esquina por los supuestos de rentabilidad.
  const cap = PV.map((p) => (TEMATICOS.has(p.id) ? 0.2 : 0.4)), F0 = P.frontier(M.S, M.mu, cap).map((q) => ({ x: q.sd, y: q.mu, w: q.w }));
  F0.sort((a, b) => a.x - b.x);
  // Solo la parte eficiente (rentabilidad creciente con el riesgo) y sin puntos repetidos.
  const F = [];
  for (const q of F0) { const l = F[F.length - 1]; if (!l || (q.x - l.x > 0.0005 && q.y > l.y + 1e-5)) F.push(q); }
  const out = { F, cap };
  memoFr.set(M, out);
  return out;
}
export function effOf(M, w) {
  const { F, cap } = pvFrontier(M), X = mixStats(M, w);
  const wf = P.toFrontier(M.S, M.mu, cap, X.vol), Xf = mixStats(M, wf);
  const muF = Math.max(Xf.mu, X.mu);
  return { X, wf, Xf, gap: muF - X.mu, eff: muF > 0 ? Math.min(1, X.mu / muF) : null, F };
}
const dlt = (d, k = 100, dec = 1, unit = '') => {
  if (d == null || !isFinite(d) || Math.abs(d * k) < Math.pow(10, -dec) / 2) return '';
  return ` <i class="pv-dl ${d > 0 ? 'up' : 'dn'}">${d > 0 ? '▲' : '▼'}${fmt(Math.abs(d * k), dec)}${unit}</i>`;
};
export function simTop(M, st) {
  const R = simCalc(M, st), A1 = align(R.X1.step, st.cli.perfil), E0 = effOf(M, M.share), E1 = effOf(M, R.w1);
  const row = (t, a, b, d) => `<tr><th scope="row">${t}</th><td>${a}</td><td>${b}${d || ''}</td></tr>`;
  const w = (X) => X.worst && X.worst.tot;
  const apo = st.modo === 'apo';
  return `<div class="pv-sim-g">${gaugeOf(R.X1, R.X0, `Nivel de riesgo ${apo ? 'después del aporte' : 'con la mezcla simulada'}: ${R.X1.step ? R.X1.step.label : ''}`)}
<p class="pv-al sm al-${A1.k}"><span>${ALIGN_IC[A1.k]}</span><b>${esc(A1.t)}</b></p></div>
<table class="pf-stt pv-stt"><thead><tr><th></th><th scope="col"><i class="dot pv-d0"></i>Hoy</th><th scope="col"><i class="dot pv-d1"></i>${apo ? 'Después' : 'Simulado'}</th></tr></thead><tbody>
${apo ? row('Saldo', money(M.total), money(R.T)) : row('A trasladar', '—', money(R.mov))}
${row('Rent. esp.', pct(R.X0.mu), pct(R.X1.mu), dlt(R.X1.mu - R.X0.mu))}
${row('Volatilidad', pct(R.X0.vol), pct(R.X1.vol), dlt(R.X1.vol - R.X0.vol))}
${row('Peor caída', pctS(w(R.X0), 0), pctS(w(R.X1), 0), dlt(w(R.X1) - w(R.X0), 100, 0))}
${row('% renta var.', pct(R.X0.rv, 0), pct(R.X1.rv, 0), dlt(R.X1.rv - R.X0.rv, 100, 0))}
${row('% USD s/cub.', pct(R.X0.usd, 0), pct(R.X1.usd, 0), dlt(R.X1.usd - R.X0.usd, 100, 0))}
${row('Eficiencia', pct(E0.eff, 0), pct(E1.eff, 0), dlt(E1.eff - E0.eff, 100, 0))}</tbody></table>`;
}
// Optimizador: dónde queda la mezcla simulada frente a la frontera y si el cambio la vuelve más o menos eficiente.
export function effTop(M, st) {
  const R = simCalc(M, st), E0 = effOf(M, M.share), E1 = effOf(M, R.w1), F = E1.F;
  const W = 340, H = 128, L = 38, Rr = 10, T = 10, B = 22;
  const pts = [...F, { x: E0.X.vol, y: E0.X.mu }, { x: E1.X.vol, y: E1.X.mu }];
  const x1 = Math.max(...pts.map((q) => q.x)) * 1.08 || 0.1;
  let y0 = Math.min(...pts.map((q) => q.y)), y1 = Math.max(...pts.map((q) => q.y));
  const pad = (y1 - y0) * 0.12 || 0.005; y0 -= pad; y1 += pad;
  const sx = (v) => L + v / x1 * (W - L - Rr), sy = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const tick = (v) => `${fmt(v * 100, 0)}%`;
  const gy = [0, 0.5, 1].map((f) => y0 + f * (y1 - y0)), gx = [0, 0.3, 0.6].map((f) => f * x1);
  const path = 'M' + F.map((q) => `${sx(q.x).toFixed(1)} ${sy(q.y).toFixed(1)}`).join('L');
  const dot = (x, y, cls, r) => `<circle cx="${sx(x).toFixed(1)}" cy="${sy(y).toFixed(1)}" r="${r}" class="${cls}"/>`;
  const gapLine = E1.gap > 0.0005 ? `<line x1="${sx(E1.X.vol).toFixed(1)}" x2="${sx(E1.X.vol).toFixed(1)}" y1="${sy(E1.X.mu).toFixed(1)}" y2="${sy(E1.Xf.mu).toFixed(1)}" class="pv-gap"/>` : '';
  const svg = `<svg class="tm-fr pv-fr" viewBox="0 0 ${W} ${H}" role="img" aria-label="Frontera eficiente de los portafolios: hoy, simulado y la mezcla eficiente con el mismo riesgo">
${gy.map((v) => `<line x1="${L}" x2="${W - Rr}" y1="${sy(v).toFixed(1)}" y2="${sy(v).toFixed(1)}" class="c-grid"/><text x="${L - 4}" y="${(sy(v) + 3.5).toFixed(1)}" class="c-ylab" text-anchor="end">${fmt(v * 100, 1)}%</text>`).join('')}
${gx.map((v, k) => `<text x="${sx(v).toFixed(1)}" y="${H - 6}" class="c-xlab" text-anchor="${k ? 'middle' : 'start'}">${tick(v)}</text>`).join('')}
<path d="${path}" class="tm-front"/>${gapLine}${dot(E1.Xf.vol, E1.Xf.mu, 'pv-pf', 4.5)}${dot(E0.X.vol, E0.X.mu, 'tm-p0', 4.5)}${dot(E1.X.vol, E1.X.mu, 'tm-p1', 5.5)}
<text x="${W - Rr}" y="${H - 6}" class="c-xlab" text-anchor="end">volatilidad</text><text x="${L + 2}" y="${T + 8}" class="c-xlab">rent. esperada</text></svg>`;
  const d = E1.eff - E0.eff, dv = E1.X.vol - E0.X.vol;
  const k = Math.abs(d) < 0.005 ? 'neu' : d > 0 ? 'pos' : 'neg';
  const verb = k === 'neu' ? 'igual de eficiente que hoy' : k === 'pos' ? 'más eficiente que hoy' : 'menos eficiente que hoy';
  const riesgo = Math.abs(dv) < 0.0005 ? 'con el mismo riesgo' : dv > 0 ? `con más riesgo (${fmtSigned(dv * 100, 1)} pp de volatilidad)` : `con menos riesgo (${fmtSigned(dv * 100, 1)} pp de volatilidad)`;
  const mix = E1.wf.map((x, i) => ({ x, i })).filter((q) => q.x >= 0.03).sort((a, b) => b.x - a.x).slice(0, 4)
    .map((q) => `<li><i class="pv-dot pv-c${q.i}"></i>${esc(PV[q.i].short)} <b>${fmt(q.x * 100, 0)} %</b></li>`).join('');
  return `<div class="pv-efg"><div>${svg}<div class="legend tm-lg2"><span><i class="dot tm-p0"></i>Hoy</span><span><i class="dot tm-p1"></i>Simulado</span><span><i class="dot pv-pf"></i>Eficiente con tu riesgo</span><span><i class="sw1 tm-fl"></i>Frontera</span></div></div><div>
<p class="pv-ef e-${k}"><b>La mezcla simulada es ${verb}</b> ${riesgo}: logra el ${pct(E1.eff, 0)} de la rentabilidad esperada de la frontera con su mismo riesgo (hoy, el ${pct(E0.eff, 0)})${E1.gap > 0.0005 ? `; le faltan ${fmt(E1.gap * 100, 1)} pp` : ''}.</p>
<p class="pv-efm"><small>Con ese riesgo (${pct(E1.Xf.vol)}) y el supuesto «${esc((MU_SRCS.find(([v]) => v === st.musrc) || MU_SRCS[0])[1])}», la frontera combina:</small></p><ul class="pv-efl">${mix}</ul></div></div>`;
}
function taxCard(st) {
  const n = infoNote('Beneficio tributario', TAX_NOTE);
  const sl = (id, lab, min, max, step, v) => `<li><span class="pf-slh"><label for="${id}">${lab}</label><output id="${id}-o">${money(v)}</output></span><input type="range" class="pvt" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"></li>`;
  return `<section class="card pv-tx"><div class="pv-sim-h"><h2>¿Cuánto me ahorro en impuestos?${n.btn}</h2></div>${n.div}
<div id="pv-tx-top">${taxTop(st.tx, money)}</div>
<ul class="pf-sls pv-gls">${sl('pvt-ing', 'Ingreso laboral mensual', 2e6, 80e6, 5e5, st.tx.ing)}${sl('pvt-apo', 'Aporte mensual al PV', 0, 30e6, 1e5, st.tx.apo)}${sl('pvt-otr', 'Otras deducciones al mes', 0, 10e6, 1e5, st.tx.otr)}</ul>
<p class="note">Estimación con las reglas tributarias de 2026 para un asalariado residente. No es una asesoría tributaria.</p></section>`;
}
function simular(c, M, st) {
  const R = simCalc(M, st), shown = pvShown(M, st), apo = st.modo === 'apo';
  const sl = shown.map((i, j) => { const p = PV[i]; return `<li><span class="pf-slh"><label for="pvs-${i}"><i class="pv-dot pv-c${i}"></i>${esc(p.short)}</label><output id="pvo-${i}">${fmt(R.a[i] * 100, 0)} %</output></span>
<input type="range" class="pv-sl" id="pvs-${i}" data-i="${i}" data-j="${j}" min="0" max="100" step="1" value="${Math.round(R.a[i] * 100)}"></li>`; }).join('');
  const more = PV.map((p, i) => ({ p, i })).filter(({ i }) => !shown.includes(i)).map(({ p, i }) => `<button type="button" class="chip" data-act="pv-add" data-v="${i}">+ ${esc(p.short)}</button>`).join('');
  const n = infoNote('Simular cambios', '<p><b>Todo mi PV:</b> las barras son la composición de todo tu saldo; al moverlas simulas traslados entre portafolios. <b>Un aporte:</b> las barras reparten solo un aporte nuevo; con saldos grandes el cambio es pequeño. En los dos casos ves cómo cambian el nivel de riesgo, la rentabilidad esperada, la volatilidad, la peor caída en estrés, la exposición a acciones y al dólar, y la eficiencia (▲▼: cuánto cambió frente a hoy). Con «+» agregas un portafolio que no tienes. El velocímetro muestra el resultado (triángulo) y la situación de hoy (punto gris). Es una simulación informativa, no una recomendación.</p>');
  const en = infoNote('Eficiencia', '<p>La frontera eficiente es la mejor rentabilidad esperada que se puede lograr combinando los 10 portafolios para cada nivel de volatilidad (sin posiciones en contra, sumando 100 %, con máximo 40 % por portafolio y 20 % en cada temático: Tech+, IA y Crypto). La eficiencia es qué parte de esa rentabilidad logra tu mezcla con su mismo riesgo: 100 % es estar en la frontera. Rentabilidad esperada, con el supuesto que elijas (se usa en todo Mis PV: Resumen, Simular y Metas). <b>Valoración</b>: la de cada clase que tiene el portafolio (acciones: 1 ÷ P/U adelantado + inflación de largo plazo; bonos: tasa de hoy; liquidez: IBR; exterior cubierto: más el diferencial de tasas), ajustada por la diferencia anual entre el portafolio real y su modelo (comisiones y selección, con tope de ±6 puntos). <b>Histórico</b>: la rentabilidad anual de la ficha técnica a 5 años (o a 3 o 1 año si el portafolio es más nuevo; sin historia, la de Valoración). <b>Mis supuestos</b>: los que escribas para cada portafolio, guardados solo en este teléfono. Volatilidades y correlaciones: semanales de 5 años. Sin montos mínimos. Es una referencia matemática, no una recomendación: no considera tus objetivos, tu horizonte ni la liquidez de cada portafolio.</p>');
  const modo = `<div class="seg sm pv-modo" role="group" aria-label="Qué simular"><button type="button" data-act="pv-modo" data-v="pv" aria-pressed="${!apo}">Todo mi PV</button><button type="button" data-act="pv-modo" data-v="apo" aria-pressed="${apo}">Un aporte</button></div>`;
  return `<section class="card pv-sim"><div class="pv-sim-h"><h2>${apo ? '¿Dónde pongo mi próximo aporte?' : '¿Y si cambio mi mezcla?'}${n.btn}</h2>${modo}</div>${n.div}
<div class="pv-sim-top" id="pv-sim-top">${simTop(M, st)}</div>
${apo ? `<div class="pv-amt"><label for="pv-amt">Aporte</label><output id="pv-amto">${money(st.amt)}</output>
<input type="range" id="pv-amt" min="500000" max="100000000" step="500000" value="${st.amt}"></div>` : '<p class="pv-slt"><small>Composición de todo tu PV (suma 100 %)</small></p>'}
<ul class="pf-sls pv-sls">${sl}</ul>
${more ? `<p class="pv-oth pv-add"><small>Agregar:</small>${more}</p>` : ''}
<div class="btn-row"><button type="button" class="btn sm ghost" data-act="pv-mix" data-v="hoy">Como la mezcla de hoy</button><button type="button" class="btn sm ghost" data-act="pv-mix" data-v="igual">Repartir igual</button></div></section>
<section class="card pv-eff"><div class="pv-sim-h"><h2>¿Más o menos eficiente?${en.btn}</h2></div>${en.div}
<div class="pv-musel"><span class="lab">Rentabilidad esperada</span><div class="seg sm" role="group" aria-label="Supuesto de rentabilidad esperada">${MU_SRCS.map(([v, t]) => `<button type="button" data-act="pv-musrc" data-v="${v}" aria-pressed="${st.musrc === v}">${t}</button>`).join('')}</div>
<button type="button" class="link" data-act="pv-musheet">${st.musrc === 'mio' ? 'Editar mis supuestos' : 'Ver los supuestos'}</button></div>
<div id="pv-eff-top">${effTop(M, st)}</div>
<div class="btn-row"><button type="button" class="btn sm ghost" data-act="pv-eff">Probar la mezcla eficiente con este riesgo</button></div></section>${taxCard(st)}`;
}

// Hoja de supuestos: Valoración, Histórico y los del cliente, lado a lado; editar uno activa «Mis supuestos».
export function muSheet(c) {
  const st = pvState(c.S), M0 = pvModel(c.D, st.cli);
  if (!M0) return '<p class="muted">Cargando…</p>';
  const rows = PV.map((p, i) => {
    const h = histMu(p), m = st.mymu[i];
    return `<tr><th scope="row"><i class="pv-dot pv-c${i}"></i>${esc(p.short)}</th><td>${pct(M0.mu[i])}</td><td>${h ? `${pct(h.v)}<small> ${h.w}</small>` : '—'}</td>
<td><input type="number" inputmode="decimal" step="0.1" class="pv-mu" data-i="${i}" placeholder="${fmt(M0.mu[i] * 100, 1)}" value="${m != null && isFinite(m) ? m : ''}" aria-label="Mi supuesto para ${esc(p.short)} (% anual)"></td></tr>`;
  }).join('');
  return `<h2>Rentabilidad esperada</h2><p class="note">% efectivo anual. Escribe tu supuesto en la última columna (vacío = el de Valoración). Se guarda solo en este teléfono y activa «Mis supuestos».</p>
<table class="pf-t pv-mut"><thead><tr><th></th><th>Valoración</th><th>Histórico</th><th>Mío</th></tr></thead><tbody>${rows}</tbody></table>
<div class="btn-row"><button type="button" class="btn sm ghost" data-act="pv-mucopy" data-v="val">Copiar Valoración</button><button type="button" class="btn sm ghost" data-act="pv-mucopy" data-v="hist">Copiar Histórico</button><button type="button" class="btn sm ghost" data-act="pv-mucopy" data-v="">Borrar</button></div>
<p class="note">Histórico: ficha técnica al ${esc(fmtD(FICHA_FECHA))} (5 años, o 3 o 1 si el portafolio es más nuevo). Es una referencia, no una promesa de rentabilidad.</p>`;
}

// ---------------------------------------------------------------- Metas
export function goalTop(M, st) {
  const GB = goalBase(M, st.mp), G = goalSim(GB.v0, st.monthly, st.years, GB.mu, GB.vol, st.goal);
  const W = 340, H = 100, L = 46, R = 8, T = 10, B = 22;
  const top = Math.max(st.goal * 1.12, ...G.band.map((b) => b.p90)) || 1;
  const x = (y) => L + y / st.years * (W - L - R), yv = (v) => T + (1 - v / top) * (H - T - B);
  const area = `M${G.band.map((b) => `${x(b.y).toFixed(1)} ${yv(b.p90).toFixed(1)}`).join('L')}L${G.band.slice().reverse().map((b) => `${x(b.y).toFixed(1)} ${yv(b.p10).toFixed(1)}`).join('L')}Z`;
  const med = `M${G.band.map((b) => `${x(b.y).toFixed(1)} ${yv(b.p50).toFixed(1)}`).join('L')}`;
  const apo = `M${G.band.map((b) => `${x(b.y).toFixed(1)} ${yv(b.aport).toFixed(1)}`).join('L')}`;
  const step = top > 8e9 ? 2e9 : top > 4e9 ? 1e9 : top > 1.5e9 ? 5e8 : top > 6e8 ? 2e8 : 1e8;
  const gy = []; for (let v = 0; v <= top; v += step) gy.push(`<line x1="${L}" x2="${W - R}" y1="${yv(v).toFixed(1)}" y2="${yv(v).toFixed(1)}" class="c-grid"/>${HIDE ? '' : `<text x="${L - 4}" y="${(yv(v) + 3.5).toFixed(1)}" class="c-ylab" text-anchor="end">${fmt(v / 1e6, 0)}</text>`}`);
  const ys = st.years <= 10 ? 2 : st.years <= 20 ? 5 : 10, gx = [];
  for (let y = 0; y <= st.years; y += ys) gx.push(`<text x="${x(y).toFixed(1)}" y="${H - 6}" class="c-xlab" text-anchor="middle">${y === 0 ? 'hoy' : y + ' a'}</text>`);
  const end = G.band[G.band.length - 1], prob = G.prob;
  const pt = prob >= 0.75 ? 'pos' : prob >= 0.5 ? 'warn' : 'neg';
  const goalT = HIDE ? 'la meta' : money(st.goal);
  return `<div class="pv-goal-h"><div class="pv-prob t-${pt}"><b>${fmt(prob * 100, 0)} %</b><small>probabilidad <em>${probLabel(prob)}</em> de llegar a ${goalT} en ${st.years} ${st.years === 1 ? 'año' : 'años'}</small></div>
<dl class="pv-kp sm"><div><dt>Escenario medio</dt><dd>${money(end.p50)}</dd></div><div><dt>Escenario bajo</dt><dd>${money(end.p10)}</dd></div><div><dt>Aportaría</dt><dd>${money(end.aport)}</dd></div></dl></div>
<svg class="pv-fan" viewBox="0 0 ${W} ${H}" role="img" aria-label="Proyección del PV: escenarios entre el 10 % y el 90 %, escenario medio y meta">${gy.join('')}${gx.join('')}
<path d="${area}" class="pv-band"/><path d="${apo}" class="pv-apo"/><path d="${med}" class="pv-med"/>
<line x1="${L}" x2="${W - R}" y1="${yv(st.goal).toFixed(1)}" y2="${yv(st.goal).toFixed(1)}" class="pv-goal"/><text x="${W - R - 2}" y="${(yv(st.goal) - 4).toFixed(1)}" class="pv-goal-t" text-anchor="end">Meta${HIDE ? '' : ' ' + money(st.goal)}</text>
${HIDE ? '' : `<text x="${L + 2}" y="${T + 9}" class="c-xlab">millones de pesos</text>`}</svg>`;
}
export const goalWhatIf = (M, st) => whatIf(M, st, money);
function metas(c, M, st) {
  const X = mixStats(M, M.share);
  const n = infoNote('Metas', `<p>1.500 escenarios mes a mes con la rentabilidad esperada (${pct(X.mu)}) y la volatilidad (${pct(X.vol)}) de la mezcla de hoy, partiendo del saldo y sumando el aporte mensual. Banda: del escenario bajo (10 %) al alto (90 %); línea: escenario medio; línea tenue: lo aportado. Sin comisiones ni impuestos. Proyección, no promesa.</p>`);
  const sl = (id, lab, min, max, step, v, out) => `<li><span class="pf-slh"><label for="${id}">${lab}</label><output id="${id}-o">${out}</output></span><input type="range" class="pvg" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"></li>`;
  const gmax = Math.max(3000e6, Math.ceil(M.total * 3 / 1e8) * 1e8);
  const chips = st.metas.map((g, k) => `<button type="button" class="chip" data-act="pv-gsel" data-v="${k}" aria-pressed="${k === st.sel}">${esc(g.n || 'Meta')}</button>`).join('');
  const srcs = [[-1, 'Todo el PV']].concat(PV.map((p, i) => [i, p.short]).filter(([i]) => M.held[i]));
  const src = `<select id="pvg-src" class="pv-gsrc" aria-label="Con qué se financia la meta">${srcs.map(([i, t]) => `<option value="${i}"${i === st.mp ? ' selected' : ''}>Con: ${esc(t)}</option>`).join('')}</select>`;
  return `<section class="card pv-met"><div class="pv-sim-h"><h2>¿Llego a mi meta?${n.btn}</h2></div>${n.div}
<div class="pv-gchips">${chips}${st.metas.length < 4 ? '<button type="button" class="chip" data-act="pv-gadd" aria-label="Agregar una meta">+</button>' : ''}${src}</div>
<div id="pv-goal-top">${goalTop(M, st)}</div>
<ul class="pf-sls pv-gls">${sl('pvg-goal', 'Meta', 50e6, gmax, 10e6, st.goal, money(st.goal))}${sl('pvg-years', 'Años', 1, 30, 1, st.years, `${st.years}`)}${sl('pvg-month', 'Aporte mensual', 0, 20e6, 1e5, st.monthly, money(st.monthly))}</ul><div id="pv-wi">${whatIf(M, st, money)}</div>${st.metas.length > 1 ? `<button type="button" class="link pv-gdel" data-act="pv-gdel">Quitar la meta «${esc(st.gname)}»</button>` : ''}</section>`;
}

// ---------------------------------------------------------------- hojas
export function prodSheet(c, i) {
  const M = pvModelFor(c), p = PV[i];
  if (!M || !p) return '<p class="muted">Sin datos.</p>';
  setHide(pvState(c.S).hide);
  const sd = Math.sqrt(M.S[i][i]), step = P.srriStep(sd), worst = M.stress[i].reduce((m, e) => (m == null || e.tot < m.tot ? e : m), null);
  const f = p.ficha, mx = Math.max(...p.cats.map(([, v]) => v));
  const comp = p.cats.map(([t, v]) => `<li><span>${esc(t)}</span><span class="pv-bar sm"><i style="width:${(v / mx * 100).toFixed(1)}%"></i></span><span>${fmt(v, 1)} %</span></li>`).join('');
  const pf = (x) => (x == null ? '—' : `${fmtSigned(x, 2)} %`);
  const vf = (x) => (x == null ? '—' : `${fmt(x, 2)} %`);
  const off = `<table class="pf-t pv-t pv-of"><thead><tr><th></th><th>1 mes</th><th>3 meses</th><th>1 año</th><th>3 años</th><th>5 años</th></tr></thead><tbody>
<tr><th scope="row">Rentabilidad</th>${['1M', '3M', '1A', '3A', '5A'].map((w) => `<td class="t-${tone(f.ret[w])}">${pf(f.ret[w])}</td>`).join('')}</tr>
<tr><th scope="row">Volatilidad</th><td></td><td></td>${['1A', '3A', '5A'].map((w) => `<td>${vf(f.vol[w])}</td>`).join('')}</tr></tbody></table>`;
  const rv = P.BLOCKS.reduce((a, k, j) => a + (k.endsWith('_rv') ? p.w[j] : 0), 0);
  const young = p.inicio > '2025-10-31';
  return `<h2>${esc(p.name)}</h2><p class="muted">${esc(p.policy)}</p>
<dl class="pv-kp sm"><div><dt>Nivel de riesgo</dt><dd>${esc(step ? step.label : '—')}</dd><small>${pct(sd)} anual (5 años)</small></div><div><dt>Rentabilidad esperada</dt><dd>${pct(M.mu[i])}</dd><small>neta</small></div><div><dt>Peor caída</dt><dd class="t-neg">${worst ? pctS(worst.tot, 0) : '—'}</dd><small>${worst ? esc(worst.cod) : ''}</small></div></dl>
${p.model ? `<p class="pv-fx${p.proxy ? ' pv-warn' : ''}">${esc(p.model)}${young ? ` Inició operaciones el ${esc(fmtD(p.inicio))}: antes de esa fecha, riesgo y estrés usan solo el modelo.` : ''}</p>` : ''}
<h3 class="lec-h">Ficha técnica al ${esc(fmtD(FICHA_FECHA))}</h3>
<p class="pv-fx">Rentabilidad efectiva anual y volatilidad oficiales de Porvenir («—»: el portafolio aún no tiene esa historia).</p>${off}
<dl class="pv-kp sm"><div><dt>Valor del portafolio</dt><dd>$ ${fmt(f.valor / 1e3, f.valor >= 1e6 ? 0 : 1)} mil M</dd></div><div><dt>Partícipes</dt><dd>${fmt(f.part, 0)}</dd></div><div><dt>Comisión máx.</dt><dd>${fmt(f.com, 2)} %</dd><small>de administración</small></div></dl>
<dl class="pv-kp sm"><div><dt>Emisores del exterior</dt><dd>${fmt(f.ext, 1)} %</dd></div><div><dt>Sin cobertura cambiaria</dt><dd>${fmt(p.descob, 1)} %</dd><small>${esc(p.descobNota)}</small></div><div><dt>Renta variable</dt><dd>${fmt(rv * 100, 1)} %</dd><small>según el modelo</small></div></dl>
<h3 class="lec-h">Composición (${esc(p.compSrc)})</h3><ul class="pv-comp">${comp}</ul>
<h3 class="lec-h">Principales inversiones (oct-2026)</h3><ul class="pv-comp pv-top">${f.top.map(([nm, v]) => `<li><span>${esc(nm)}</span><span>${fmt(v, 2)} %</span></li>`).join('')}</ul>
${M.held[i] ? `<p class="note">Saldo: ${money(M.saldo[i])} · ${pct(M.share[i], 0)} del PV.</p>` : '<p class="note">No está en este PV. Se puede probar en Simular.</p>'}
<a class="link block" href="https://integraciones.masivapp.com/FichasTecnicasPorvenir" target="_blank" rel="noopener">Fichas técnicas oficiales en Porvenir</a>`;
}
export function asesorText(c) {
  const M = pvModelFor(c);
  if (!M) return '';
  const X = mixStats(M, M.share), ini = clientReturn(M, 'INI');
  return `Mi PV al ${fmtD(M.snapshot && M.cli.snapshot.fecha ? M.cli.snapshot.fecha : M.to)}: saldo ${money(M.total)}; rentabilidad anual ${ini ? pct(ini.r) : '—'}; nivel de riesgo ${X.step ? X.step.label : '—'} (${pct(X.vol)}). Productos: ${order(M).map((i) => `${PV[i].short} ${money(M.saldo[i])}`).join(', ')}. Quiero revisar mis aportes.`;
}
export function asesorSheet(c) {
  setHide(pvState(c.S).hide);
  return `<h2>Hablar con mi asesor</h2><p class="muted">En la versión integrada, aquí estarían el asesor de Porvenir y los canales para escribirle o agendar una llamada.</p>
<h3 class="lec-h">Resumen para compartir</h3><p class="pv-share" id="pv-share-t">${esc(asesorText(c))}</p>
<div class="btn-row"><button type="button" class="btn sm" data-act="pv-share">Compartir resumen</button></div>`;
}
// Selector de cliente, modo demostración y «Mi cuenta».
export function clientSheet(c) {
  const st = pvState(c.S), pv = c.S.pv || {}, mine = myClient(pv.mia);
  const item = (cl, extra = '') => `<li><button type="button" class="pv-cl${cl.id === st.cli.id ? ' on' : ''}" data-act="pv-pick" data-v="${cl.id}"><b>${esc(cl.nombre)}</b><small>${esc(cl.desc)}</small>${extra}</button></li>`;
  const perfilSeg = (cur) => seg('pv-perfil', PERFIL.map((t, i) => [String(i), t]), cur == null ? '' : String(cur), 'Perfil de riesgo');
  let mia;
  if (st.demo) mia = '<p class="note">Modo demostración activo: «Mi cuenta» está oculta. Desactívalo para verla.</p>';
  else if (mine) mia = `<ul class="pv-cls">${item(mine)}</ul>
<div class="pv-prf"><span>Perfil de riesgo</span>${perfilSeg(mine.perfil)}</div>
<div class="btn-row"><label class="btn sm ghost pv-file">Actualizar con archivo o PDF<input type="file" id="pv-file" accept=".json,application/json,.pdf,application/pdf"></label><button type="button" class="btn sm ghost" data-act="pv-manual">Editar a mano</button><button type="button" class="btn sm ghost danger" data-act="pv-del">Borrar mis datos</button></div>`;
  else mia = `<p class="muted">Carga tus saldos por alternativa. Se guardan solo en este teléfono: no van a ningún servidor ni al sitio de la app.</p>
<div class="btn-row"><label class="btn sm pv-file">Cargar archivo o extracto PDF<input type="file" id="pv-file" accept=".json,application/json,.pdf,application/pdf"></label><button type="button" class="btn sm ghost" data-act="pv-manual">Ingresar a mano</button></div>`;
  return `<h2>Cliente</h2>
<h3 class="lec-h">Clientes de demostración</h3><p class="pv-fx">Nombres, saldos y movimientos inventados, para mostrar la herramienta.</p>
<ul class="pv-cls">${DEMO.map((cl) => item(cl)).join('')}</ul>
<h3 class="lec-h">Mi cuenta</h3>${mia}
<div class="pv-sw"><span><b>Modo demostración</b><small>Oculta «Mi cuenta» y muestra solo clientes inventados, para presentar la app.</small></span>
<button type="button" class="switch" role="switch" data-act="pv-demo" aria-checked="${st.demo}"><i></i></button></div>
<div class="pv-sw"><span><b>Ocultar montos</b><small>Muestra solo porcentajes; también con el ojo junto al cliente.</small></span>
<button type="button" class="switch" role="switch" data-act="pv-hide" aria-checked="${st.hide}"><i></i></button></div>`;
}
export function manualSheet(c, draft = null) {
  const pv = c.S.pv || {}, m = draft || pv.mia || {}, s = m.saldos || {}, R = m.resumen || {};
  const num = (v) => (v ? String(Math.round(v / 1e4) / 100) : '');
  const rows = PV.map((p) => `<li><label for="pvm-${p.id}">${esc(p.name)}</label><input type="number" inputmode="decimal" min="0" step="0.01" id="pvm-${p.id}" data-id="${p.id}" class="pvm" value="${num(s[p.id])}" placeholder="0"></li>`).join('');
  const leido = draft && draft.leido ? `<p class="pv-al al-ok"><span>✓</span><b>Leí tu extracto en este teléfono</b><small>Encontré ${draft.leido.n} ${draft.leido.n === 1 ? 'alternativa' : 'alternativas'}${draft.fecha ? ` con corte al ${esc(draft.fecha)}` : ''}. Revisa y corrige las cifras antes de guardar; el PDF no salió del teléfono.</small></p>` : '';
  return `<h2>Mi cuenta</h2>${leido}<p class="muted">Saldos en <b>millones de pesos</b>, tal como aparecen en «Saldo detallado de mi cuenta» de Porvenir. Se guardan solo en este teléfono.</p>
<div class="pv-form"><label for="pvm-fecha">Fecha de los saldos</label><input type="date" id="pvm-fecha" value="${esc(m.fecha || '')}"></div>
<ul class="pv-man">${rows}</ul>
<h3 class="lec-h">Desde el inicio (opcional)</h3><p class="pv-fx">De «Saldo de mi cuenta» en Porvenir, consultando desde el inicio.</p>
<ul class="pv-man"><li><label for="pvm-ini">Fecha inicial</label><input type="date" id="pvm-ini" value="${esc(R.inicio || '')}"></li>
<li><label for="pvm-apo">Aportes (millones)</label><input type="number" inputmode="decimal" step="0.01" id="pvm-apo" value="${num(R.aportes)}"></li>
<li><label for="pvm-ret">Retiros (millones, sin signo)</label><input type="number" inputmode="decimal" step="0.01" id="pvm-ret" value="${R.retiros ? num(Math.abs(R.retiros)) : ''}"></li>
<li><label for="pvm-val">Valorización (millones)</label><input type="number" inputmode="decimal" step="0.01" id="pvm-val" value="${R.valorizacion != null ? num(R.valorizacion) : ''}"></li>
<li><label for="pvm-ren">Rentabilidad efectiva anual (%)</label><input type="number" inputmode="decimal" step="0.01" id="pvm-ren" value="${R.rent != null ? String(Math.round(R.rent * 1e4) / 100) : ''}"></li></ul>
<div class="btn-row"><button type="button" class="btn" data-act="pv-save">Guardar en este teléfono</button></div>`;
}

// ---------------------------------------------------------------- gráfico de la vista Desempeño
export function pvValSeries(c) {
  const M = pvModelFor(c);
  if (!M) return null;
  const hide = pvState(c.S).hide, base = M.val[0] || 1;
  const n = M.val.length, step = Math.max(1, Math.floor(n / 300)), s = [], a = [];
  const sv = (v) => (hide ? v / base * 100 : v / 1e6);
  for (let k = 0; k < n; k += step) { const d = M.RT.dates[M.ia + k]; s.push([d, sv(M.val[k])]); if (M.net && !hide) a.push([d, M.net[k] / 1e6]); }
  s.push([M.to, sv(M.val[n - 1])]); if (M.net && !hide) a.push([M.to, M.net[n - 1] / 1e6]);
  return { s, a: a.length ? a : null, hide };
}

// ---------------------------------------------------------------- informe en PDF
export function viewPvReport(c, CMP) {
  const st = pvState(c.S);
  setHide(st.hide);
  const M = withMu(pvModel(c.D, st.cli), st);
  if (!M) return '<p class="muted">Cargando…</p>';
  const X = mixStats(M, M.share), A = align(X.step, st.cli.perfil);
  const R = M.resumen, net = M.snapshot ? (R ? R.aportes + R.retiros : null) : M.net[M.net.length - 1];
  const now = new Date();
  const fecha = now.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
  const pers = PERIODS;
  const perRow = (t, f) => `<tr><th scope="row">${t}</th>${pers.map(([v]) => `<td>${f(v)}</td>`).join('')}</tr>`;
  const prodRows = order(M).map((i) => `<tr><th scope="row">${esc(PV[i].name)}</th><td>${money(M.saldo[i])}</td><td>${pct(M.share[i], 0)}</td><td>${M.snapshot ? '—' : money(M.netBy[i])}</td><td>${M.snapshot ? '—' : moneyS(M.saldo[i] - M.netBy[i])}</td><td>${esc((P.srriStep(Math.sqrt(M.S[i][i])) || {}).label || '—')}</td></tr>`).join('');
  const who = st.cli.id === 'mia' ? 'Mi cuenta' : `${st.cli.nombre} (cliente de demostración)`;
  const note = st.cli.id === 'mia' ? 'Saldos cargados por el usuario; valores de unidad estimados. No reemplaza el extracto oficial de Porvenir.' : 'Cliente de demostración con cifras inventadas y valores de unidad estimados. No reemplaza el extracto oficial de Porvenir.';
  const tuRow = M.snapshot ? perRow('<b>Tu mezcla de hoy</b>', (v) => (v === 'INI' ? fr(clientReturn(M, 'INI')) : fr(mixReturn(M, v)))) : perRow('<b>El PV</b>', (v) => fr(clientReturn(M, v)));
  return `<div class="rep-cfg no-print"><h1 class="page-h">Informe de Mis PV</h1>
<p class="note pre">En iPhone: toca «Generar PDF», luego el ícono de Compartir del cuadro de impresión y «Guardar en Archivos».</p>
<div class="inrow"><button type="button" class="btn" data-act="rep-print">Generar PDF</button><a class="btn sm ghost" href="#mispv">Volver</a></div></div>
<article class="report rep-clientes pv-rep">
<header class="rep-top"><div class="rep-tt">${CMP}<div><h1>Mis Pensiones Voluntarias · Informe</h1><p>${esc(who)} · Fondo Voluntario de Pensión Porvenir · datos al ${esc(fmtD(M.to))} · generado el ${esc(fecha)}</p></div></div></header>
<p class="pv-proto">${esc(note)}</p>
<h2 class="rep-h">Resumen</h2>
<dl class="pv-kp"><div><dt>Saldo total</dt><dd>${money(M.total)}</dd></div><div><dt>Aportes netos</dt><dd>${net != null ? money(net) : '—'}</dd></div><div><dt>${M.snapshot ? 'Valorización' : 'Ganancia'}</dt><dd>${M.snapshot ? (R && R.valorizacion != null ? moneyS(R.valorizacion) : '—') : moneyS(M.total - net)}</dd></div>
<div><dt>Rentabilidad anual</dt><dd>${fr(clientReturn(M, 'INI'))}</dd>${M.snapshot ? '<small>reportada por Porvenir</small>' : ''}</div></dl>
<div class="pv-rep-risk"><div class="pv-rg">${gaugeOf(X)}</div><div><p class="pv-al al-${A.k}"><span>${ALIGN_IC[A.k]}</span><b>${esc(A.t)}</b><small>${esc(A.d)}</small></p>
<dl class="pv-kp sm"><div><dt>Renta variable</dt><dd>${pct(X.rv, 0)}</dd></div><div><dt>Exterior</dt><dd>${pct(X.ext, 0)}</dd></div><div><dt>Dólar sin cubrir</dt><dd>${pct(X.usd, 0)}</dd></div>
<div><dt>Rentabilidad esperada</dt><dd>${pct(X.mu)}</dd></div><div><dt>Peor caída en estrés</dt><dd>${X.worst ? pctS(X.worst.tot, 0) + ' (' + esc(X.worst.cod) + ')' : '—'}</dd></div></dl></div></div>
<h2 class="rep-h">Portafolios</h2>
<div class="pv-scroll"><table class="pf-t pv-rt"><thead><tr><th></th><th>Saldo</th><th>Part.</th><th>Aportes netos</th><th>Ganancia</th><th>Nivel de riesgo</th></tr></thead><tbody>${prodRows}</tbody></table></div>
<h2 class="rep-h">Desempeño</h2>
<div class="ichart" data-chart="pv-val" aria-label="Valor del PV"></div>
<div class="pv-scroll"><table class="pf-t pv-rt"><thead><tr><th></th>${pers.map(([, t]) => `<th>${esc(t)}</th>`).join('')}</tr></thead><tbody>
${tuRow}
${order(M).map((i) => perRow(esc(PV[i].short), (v) => fr(unitReturn(M, i, v)))).join('')}
${perRow('Efectivo en pesos (IBR)', (v) => fr(cashReturn(M, v)))}</tbody></table></div>
<p class="rep-note">${M.snapshot ? 'Desde el inicio: rentabilidad reportada por Porvenir. Otros períodos: la mezcla de hoy con los valores de unidad.' : 'El PV: tasa interna de retorno con aportes y retiros.'} Portafolios: valor de unidad. Anual en 1 año, 3 años y desde el inicio.</p>
<h2 class="rep-h">Cómo se calcula</h2><div class="method">${METHOD}</div>
<footer class="rep-foot"><p>Brújula de Mercado · Mis PV. Información con fines informativos; no constituye recomendación, oferta ni asesoría de inversión. Rentabilidades pasadas no garantizan rentabilidades futuras.</p></footer></article>`;
}
export { clientList, PV_IDX };
