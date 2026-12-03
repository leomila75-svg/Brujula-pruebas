// Mis PV (prototipo): las Pensiones Voluntarias del cliente en Porvenir. Cuatro vistas (Resumen, Desempeño, Simular y
// Metas), hoja de cada producto, hoja del asesor e informe en PDF. Cálculos en mispv-motor.js.
import { esc, fmt, fmtSigned, infoNote } from './util.js';
import { riskGauge } from './charts.js';
import * as P from './portafolio.js';
import { PV, CLIENTE, pvModel, mixStats, clientReturn, unitReturn, cashReturn, PERIODS, goalSim, FICHA_FECHA } from './mispv-motor.js';

const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fmtD = (d) => (d ? `${+d.slice(8, 10)} ${MES[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '');
const pct = (x, d = 1) => (x == null || !isFinite(x) ? '—' : `${fmt(x * 100, d)} %`);
const pctS = (x, d = 1) => (x == null || !isFinite(x) ? '—' : `${fmtSigned(x * 100, d)} %`);
// Pesos colombianos en millones: «$ 254,6 M»; desde mil millones, sin decimales.
export const money = (v) => (v == null || !isFinite(v) ? '—' : `$ ${fmt(v / 1e6, Math.abs(v) >= 1e9 ? 0 : 1)} M`);
const moneyS = (v) => (v == null || !isFinite(v) ? '—' : `${v >= 0 ? '+' : '−'}${money(Math.abs(v))}`);
const tone = (x) => (x == null ? 'neu' : x > 0.0005 ? 'pos' : x < -0.0005 ? 'neg' : 'neu');
const seg = (act, opts, cur, label) => `<div class="seg sm" role="group" aria-label="${esc(label)}">${opts.map(([v, t]) =>
  `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${v === cur}">${esc(t)}</button>`).join('')}</div>`;
const PERFIL = ['Conservador', 'Moderado', 'Agresivo'];

export const PV_TABS = [['res', 'Resumen'], ['des', 'Desempeño'], ['sim', 'Simular'], ['met', 'Metas']];
export function pvState(S) {
  const st = S.pv || {};
  const alloc = Array.isArray(st.alloc) && st.alloc.length === PV.length ? st.alloc : null;
  return { tab: PV_TABS.some(([v]) => v === st.tab) ? st.tab : 'res', per: PERIODS.some(([v]) => v === st.per) ? st.per : '1A',
    amt: +st.amt > 0 ? +st.amt : 10e6, alloc, goal: +st.goal > 0 ? +st.goal : 2000e6, years: +st.years > 0 ? +st.years : 15, monthly: st.monthly != null ? +st.monthly : 2e6 };
}

const METHOD = `<p><b>Prototipo.</b> El cliente y sus movimientos son de ejemplo. En la versión integrada, saldos, movimientos, valores de unidad y perfil de riesgo llegarían de Porvenir con la autorización del cliente; los documentos oficiales (extracto, certificados) seguirían en la plataforma de Porvenir.</p>
<p><b>Datos de los portafolios.</b> Los 4 diversificados del Fondo Voluntario de Pensión Porvenir. Composición: Rendición de Cuentas del primer semestre de 2026 (la más reciente con detalle por tipo de activo; la ficha de octubre confirma la renta variable). Rentabilidades, volatilidades, inversión en el exterior, principales inversiones, valor y partícipes: fichas técnicas al 31 de octubre de 2026 (la de noviembre aún no está publicada).</p>
<p><b>Cómo se modela cada portafolio.</b> Liquidez al IBR. Renta fija colombiana (y Real Estate / FCP) al IBR más una fracción del movimiento del TES a 10 años. Renta fija del exterior (desarrollados y emergentes, sobre todo en dólares) a la tasa de fondos federales más una fracción del movimiento del bono del Tesoro de EE.UU. a 10 años. Acciones colombianas al MSCI Colombia; renta variable de desarrollados a EE.UU. (las mayores posiciones son ETF de EE.UU.); renta variable emergente 75 % EM sin China y 25 % China. Esas fracciones y el porcentaje sin cobertura cambiaria se calibraron para que la volatilidad del modelo a 1, 3 y 5 años se parezca a la oficial: Conservador 0,05 y 0,5, sin cobertura 0,5 %; Básico 0 y 0,6, 30 %; Dinámico 0 y 0,6, 36,3 %; Extremo 0 y 0,5, 37,5 %.</p>
<p><b>Valor de unidad.</b> Estimado con los retornos diarios de esos componentes (en pesos, rebalanceo mensual) y ajustado para que su rentabilidad coincida con la oficial de la ficha a 1 mes, 3 meses, 1, 3 y 5 años (neta de comisiones). Después del corte de la ficha se aplica la diferencia promedio de los últimos 3 años. En la versión integrada se usaría el valor de unidad oficial de cada día.</p>
<p><b>Rentabilidad de tu dinero.</b> Tasa interna de retorno con tus aportes y retiros (ponderada por dinero): mide lo que de verdad ganó tu plata. La de cada portafolio es la del valor de unidad (ponderada por tiempo). Anual desde un año; en períodos más cortos, la del período.</p>
<p><b>Nivel de riesgo.</b> Escala SRRI de la regulación europea de fondos: volatilidad anual en pesos con retornos semanales de 5 años. Conservador hasta 5 %; Moderado de 5 % a 10 %; Agresivo más de 10 %. Se compara con tu perfil de riesgo.</p>
<p><b>Rentabilidad esperada.</b> La de Valoración (utilidad esperada más inflación de largo plazo en acciones, tasa a 10 años en bonos, tasa de hoy en efectivo, con la cobertura de cada portafolio), menos la diferencia promedio de los últimos 3 años entre cada portafolio real y su modelo (comisiones y selección). Es una estimación, no una promesa.</p>
<p><b>Peor caída.</b> El peor de los episodios históricos de estrés (2008, 2013, 2020, Colombia 2022) con la composición de hoy.</p>
<p><b>Metas.</b> 1.500 escenarios mensuales con la rentabilidad esperada y la volatilidad de tu mezcla, sin impuestos. Proyección, no promesa.</p>`;

// ---------------------------------------------------------------- vista principal
export function viewMisPV(c) {
  const M = pvModel(c.D);
  const n = infoNote('Mis PV', METHOD);
  const head = (sub) => `<h1 class="page-h">Mis PV${n.btn}<small>${sub}</small></h1>${n.div}`;
  if (!M) {
    const st = c.D.status.ret || {};
    return `${head('Pensiones Voluntarias')}<p class="muted">${st.state === 'error' ? 'No se pudieron cargar las series: ' + esc(st.msg) : 'Cargando tus Pensiones Voluntarias…'}</p>`;
  }
  const st = pvState(c.S);
  const tabs = `<div class="seg mk pv-tabs" role="group" aria-label="Sección de Mis PV">${PV_TABS.map(([v, t]) => `<button type="button" data-act="pv-tab" data-v="${v}" aria-pressed="${v === st.tab}">${esc(t)}</button>`).join('')}</div>`;
  const top = `${head(`Pensiones Voluntarias Porvenir · al ${esc(fmtD(M.to))}`)}<p class="pv-proto">Prototipo · ${esc(CLIENTE.nombre.toLowerCase())}</p>${tabs}`;
  if (st.tab === 'des') return top + desempeno(c, M, st);
  if (st.tab === 'sim') return top + simular(c, M, st);
  if (st.tab === 'met') return top + metas(c, M, st);
  return top + resumen(c, M, st);
}

function align(step, perfil) {
  if (!step) return { k: 'na', t: 'Sin dato', d: '' };
  if (step.zone === perfil) return { k: 'ok', t: 'Alineado con tu perfil', d: `Tu PV está en ${step.label}; tu perfil es ${PERFIL[perfil]}.` };
  if (step.zone > perfil) return { k: 'up', t: 'Por encima de tu perfil', d: `Tu PV está en ${step.label}, más riesgo que tu perfil ${PERFIL[perfil]}.` };
  return { k: 'dn', t: 'Por debajo de tu perfil', d: `Tu PV está en ${step.label}, menos riesgo que tu perfil ${PERFIL[perfil]}.` };
}
const ALIGN_IC = { ok: '✓', up: '↑', dn: '↓', na: '·' };
const gaugeOf = (X, Xb = null, aria = '') => riskGauge(P.SRRI_STEPS, X.vol, Xb ? Xb.vol : null, {
  label: X.step ? X.step.label : '—', lines: X.step ? [P.SRRI_ZONES[X.step.zone], P.SRRI_SUBS[X.step.sub]] : null, sub: `${pct(X.vol)} anual`, aria });

// ---------------------------------------------------------------- Resumen
function resumen(c, M, st) {
  const X = mixStats(M, M.share), A = align(X.step, CLIENTE.perfil);
  const net = M.net[M.net.length - 1], gain = M.total - net;
  const ini = clientReturn(M, 'INI'), ytd = clientReturn(M, 'YTD');
  const rows = PV.map((p, i) => ({ p, i })).filter(({ i }) => M.held[i]).map(({ p, i }) => {
    const r = clientReturn(M, 'INI', i), sd = Math.sqrt(M.S[i][i]), step = P.srriStep(sd);
    return `<li><button type="button" class="pv-row" data-act="pv-prod" data-v="${i}" aria-label="Ver ${esc(p.name)}">
<span class="pv-n"><b>${esc(p.short)}</b><small>${esc(step ? step.label : '')} · ${pct(M.share[i], 0)} del total</small></span>
<span class="pv-bar" aria-hidden="true"><i class="pv-c${i}" style="width:${Math.max(2, M.share[i] * 100).toFixed(1)}%"></i></span>
<span class="pv-v"><b>${money(M.saldo[i])}</b><small class="t-${tone(r && r.r)}">${r ? `${pctS(r.annual ? r.r : r.cum)}${r.annual ? ' anual' : ''}` : ''}</small></span></button></li>`;
  }).join('');
  const others = PV.map((p, i) => ({ p, i })).filter(({ i }) => !M.held[i]).map(({ p, i }) => `<button type="button" class="chip" data-act="pv-prod" data-v="${i}">${esc(p.short)}</button>`).join('');
  const stack = (parts) => `<span class="pv-stack" aria-hidden="true">${parts.map(([v, cls]) => `<i class="${cls}" style="width:${(v * 100).toFixed(1)}%"></i>`).join('')}</span>`;
  const lg = (parts) => `<span class="pv-lg">${parts.map(([v, cls, t]) => `<span><i class="${cls}"></i>${esc(t)} <b>${pct(v, 0)}</b></span>`).join('')}</span>`;
  const n1 = infoNote('Tu nivel de riesgo', '<p>Volatilidad anual en pesos de tu PV completo (retornos semanales de 5 años), con la escala SRRI: Conservador hasta 5 %, Moderado de 5 % a 10 %, Agresivo más de 10 %. Se compara con tu perfil de riesgo; en la versión integrada, el perfil viene de tu encuesta en Porvenir.</p>');
  const n2 = infoNote('Tu PV por dentro', '<p>Suma lo que hay dentro de cada portafolio, ponderado por tu saldo en cada uno, con la composición publicada por Porvenir. Dólar sin cubrir: la parte de tu PV que sube o baja con el dólar frente al peso. Peor caída: la del peor episodio histórico de estrés con la composición de hoy.</p>');
  return `<section class="card pv-hero"><div class="pv-tot"><small>Saldo total</small><b>${money(M.total)}</b>
<span class="t-${tone(gain)}">${moneyS(gain)} (${pctS(net > 0 ? gain / net : null)}) sobre lo que has aportado</span></div>
<dl class="pv-kp"><div><dt>Rentabilidad anual de tu dinero</dt><dd class="t-${tone(ini && ini.r)}">${ini ? pct(ini.r) : '—'}</dd><small>desde ${esc(fmtD(M.flows[0].d))}</small></div>
<div><dt>Este año</dt><dd class="t-${tone(ytd && ytd.cum)}">${ytd ? pctS(ytd.cum) : '—'}</dd><small>año corrido</small></div>
<div><dt>Aportes netos</dt><dd>${money(net)}</dd><small>aportes − retiros</small></div></dl></section>
<section class="card pv-risk"><div class="card-h"><h2>Tu nivel de riesgo${n1.btn}</h2></div>${n1.div}
<div class="pv-rg">${gaugeOf(X, null, `Nivel de riesgo de tu PV: ${X.step ? X.step.label : 'sin dato'}, volatilidad ${pct(X.vol)}`)}</div>
<p class="pv-al al-${A.k}"><span>${ALIGN_IC[A.k]}</span><b>${esc(A.t)}</b><small>${esc(A.d)}</small></p></section>
<section class="card"><div class="card-h"><h2>Por producto</h2><span class="badge">${PV.filter((_, i) => M.held[i]).length} portafolios</span></div>
<ul class="pv-rows">${rows}</ul>${others ? `<p class="pv-oth"><small>También disponibles:</small>${others}</p>` : ''}</section>
<section class="card"><div class="card-h"><h2>Tu PV por dentro${n2.btn}</h2></div>${n2.div}
<div class="pv-in"><span class="pv-in-t">Por clase de activo</span>${stack([[X.rv, 'k-rv'], [X.rf, 'k-rf'], [X.liq, 'k-lq']])}${lg([[X.rv, 'k-rv', 'Renta variable'], [X.rf, 'k-rf', 'Renta fija'], [X.liq, 'k-lq', 'Liquidez']])}</div>
<div class="pv-in"><span class="pv-in-t">Por origen</span>${stack([[X.co, 'k-co'], [X.ext, 'k-ex']])}${lg([[X.co, 'k-co', 'Colombia'], [X.ext, 'k-ex', 'Exterior']])}</div>
<dl class="pv-kp sm"><div><dt>Dólar sin cubrir</dt><dd>${pct(X.usd, 0)}</dd></div><div><dt>Rentabilidad esperada</dt><dd>${pct(X.mu)}</dd></div>
<div><dt>Peor caída en estrés</dt><dd class="t-neg">${X.worst ? pctS(X.worst.tot, 0) : '—'}</dd><small>${X.worst ? esc(X.worst.cod) : ''}</small></div></dl></section>
<div class="btn-row pv-btns"><a class="btn sm" href="#informe-pv">Informe en PDF</a><button type="button" class="btn sm ghost" data-act="pv-asesor">Hablar con mi asesor</button></div>`;
}

// ---------------------------------------------------------------- Desempeño
function desempeno(c, M, st) {
  const per = st.per, pname = PERIODS.find(([v]) => v === per)[1];
  const fr = (r) => (r == null ? '—' : pctS(r.annual ? r.r : r.cum));
  const tot = clientReturn(M, per);
  const rows = PV.map((p, i) => {
    if (!M.held[i]) return '';
    const r = unitReturn(M, i, per), g = M.saldo[i] - M.netBy[i];
    return `<tr><th scope="row"><i class="pv-dot pv-c${i}"></i>${esc(p.short)}<small>${money(M.saldo[i])} · ganancia ${moneyS(g)}</small></th><td class="t-${tone(r.r)}">${fr(r)}</td></tr>`;
  }).join('');
  const refs = PV.map((p, i) => (M.held[i] ? '' : `<tr class="ref"><th scope="row">${esc(p.short)}<small>no lo tienes</small></th><td class="t-${tone(unitReturn(M, i, per).r)}">${fr(unitReturn(M, i, per))}</td></tr>`)).join('');
  const ibr = cashReturn(M, per);
  const ipc = c.D.cal && c.D.cal.series && c.D.cal.series.ipc_CO && c.D.cal.series.ipc_CO.datos;
  const infl = ipc && ipc.length ? ipc[ipc.length - 1][1] / 100 : null;
  const n = infoNote('Desempeño', '<p><b>Tu PV</b>: rentabilidad de tu dinero (tasa interna de retorno con tus aportes y retiros). <b>Cada portafolio</b>: la de su valor de unidad (estimado en el prototipo). Anual en 1 año, 3 años y desde el inicio; en 1 mes y año corrido, la del período. <b>Referencias</b>: los portafolios que no tienes, el efectivo en pesos (IBR) y la inflación de los últimos 12 meses.</p>');
  const real = tot && infl != null && (per === '1A' || per === '3A' || per === 'INI') ? (1 + tot.r) / (1 + infl) - 1 : null;
  return `<section class="card pv-perf"><div class="card-h wrap"><h2>Valor de tu PV y lo aportado${n.btn}</h2></div>${n.div}
<div class="ichart" data-chart="pv-val" aria-label="Valor de tu PV y aportes netos acumulados"></div>
<div class="legend"><span><i class="sw1 pv-l-v"></i>Valor de tu PV</span><span><i class="sw1 pv-l-a"></i>Aportes netos</span></div></section>
<section class="card"><div class="card-h wrap"><h2>Rentabilidad</h2>${seg('pv-per', PERIODS.map(([v, t]) => [v, v === 'INI' ? 'Inicio' : v === 'YTD' ? 'Año' : v]), per, 'Período')}</div>
<p class="pv-big"><span>Tu PV · ${esc(pname)}</span><b class="t-${tone(tot && tot.r)}">${fr(tot)}</b>${tot && tot.annual ? '<small>anual</small>' : ''}${real != null ? `<small class="pv-real">real (después de inflación): ${pctS(real)}</small>` : ''}</p>
<table class="pf-t pv-t"><thead><tr><th></th><th>${tot && tot.annual ? 'Anual' : 'Período'}</th></tr></thead><tbody>${rows}
${refs ? `<tr class="sep"><th colspan="2">Referencias</th></tr>${refs}` : ''}
<tr class="ref"><th scope="row">Efectivo en pesos (IBR)</th><td>${fr(ibr)}</td></tr>
${infl != null ? `<tr class="ref"><th scope="row">Inflación<small>últimos 12 meses</small></th><td>${pct(infl)}</td></tr>` : ''}</tbody></table></section>
${movimientos(M)}
<div class="btn-row pv-btns"><a class="btn sm" href="#informe-pv">Informe en PDF</a></div>`;
}
function movimientos(M) {
  const last = M.flows.slice().reverse().filter((f) => f.t !== 'Aporte mensual').slice(0, 4);
  const monthly = M.flows.filter((f) => f.t === 'Aporte mensual' && f.d >= M.to.slice(0, 4) + '-01-01').reduce((a, f) => a + f.v, 0);
  return `<section class="card"><div class="card-h"><h2>Movimientos</h2></div><ul class="pv-mov">
${monthly ? `<li><span><b>Aportes mensuales</b><small>este año</small></span><b>${money(monthly)}</b></li>` : ''}
${last.map((f) => `<li><span><b>${esc(f.t)}</b><small>${esc(PV[f.p].short)} · ${esc(fmtD(f.d))}</small></span><b class="t-${f.v < 0 ? 'neg' : 'neu'}">${moneyS(f.v)}</b></li>`).join('')}</ul></section>`;
}

// ---------------------------------------------------------------- Simular un aporte
export function simCalc(M, st) {
  const alloc = st.alloc || M.share.map((x) => x * 100);
  const s = alloc.reduce((a, b) => a + b, 0) || 1, a = alloc.map((x) => x / s);
  const after = M.saldo.map((x, i) => x + st.amt * a[i]), T = after.reduce((x, y) => x + y, 0);
  return { a, after, T, X0: mixStats(M, M.share), X1: mixStats(M, after.map((x) => x / T)) };
}
export function simTop(M, st) {
  const R = simCalc(M, st), A0 = align(R.X0.step, CLIENTE.perfil), A1 = align(R.X1.step, CLIENTE.perfil);
  const row = (t, a, b) => `<tr><th scope="row">${t}</th><td>${a}</td><td>${b}</td></tr>`;
  return `<div class="pv-sim-g">${gaugeOf(R.X1, R.X0, `Nivel de riesgo después del aporte: ${R.X1.step ? R.X1.step.label : ''}`)}
<p class="pv-al sm al-${A1.k}"><span>${ALIGN_IC[A1.k]}</span><b>${esc(A1.t)}</b></p></div>
<table class="pf-stt pv-stt"><thead><tr><th></th><th scope="col"><i class="dot pv-d0"></i>Hoy</th><th scope="col"><i class="dot pv-d1"></i>Después</th></tr></thead><tbody>
${row('Saldo', money(M.total), money(R.T))}
${row('Rent. esp.', pct(R.X0.mu), pct(R.X1.mu))}
${row('Volatilidad', pct(R.X0.vol), pct(R.X1.vol))}
${row(`Peor caída`, pctS(R.X0.worst && R.X0.worst.tot, 0), pctS(R.X1.worst && R.X1.worst.tot, 0))}
${row('% renta var.', pct(R.X0.rv, 0), pct(R.X1.rv, 0))}
${row('% USD s/cub.', pct(R.X0.usd, 0), pct(R.X1.usd, 0))}</tbody></table>`;
}
function simular(c, M, st) {
  const R = simCalc(M, st);
  const sl = PV.map((p, i) => `<li><span class="pf-slh"><label for="pvs-${i}"><i class="pv-dot pv-c${i}"></i>${esc(p.short)}</label><output id="pvo-${i}">${fmt(R.a[i] * 100, 0)} %</output></span>
<input type="range" class="pv-sl" id="pvs-${i}" data-i="${i}" min="0" max="100" step="1" value="${Math.round(R.a[i] * 100)}"></li>`).join('');
  const n = infoNote('Simular un aporte', '<p>Reparte un aporte nuevo entre los portafolios diversificados y mira, antes de hacerlo, cómo cambian tu nivel de riesgo, la rentabilidad esperada, la volatilidad, la peor caída en estrés y tu exposición a acciones y al dólar. El velocímetro muestra el resultado (triángulo) y tu situación de hoy (punto gris). Es una simulación informativa, no una recomendación.</p>');
  return `<section class="card pv-sim"><div class="pv-sim-h"><h2>¿Dónde pongo mi próximo aporte?${n.btn}</h2></div>${n.div}
<div class="pv-sim-top" id="pv-sim-top">${simTop(M, st)}</div>
<div class="pv-amt"><label for="pv-amt">Aporte</label><output id="pv-amto">${money(st.amt)}</output>
<input type="range" id="pv-amt" min="500000" max="100000000" step="500000" value="${st.amt}"></div>
<ul class="pf-sls pv-sls">${sl}</ul>
<div class="btn-row"><button type="button" class="btn sm ghost" data-act="pv-mix" data-v="hoy">Como mi mezcla de hoy</button><button type="button" class="btn sm ghost" data-act="pv-mix" data-v="igual">Repartir igual</button></div></section>`;
}

// ---------------------------------------------------------------- Metas
export function goalTop(M, st) {
  const X = mixStats(M, M.share), G = goalSim(M.total, st.monthly, st.years, X.mu, X.vol, st.goal);
  const W = 340, H = 168, L = 46, R = 8, T = 10, B = 22;
  const top = Math.max(st.goal * 1.12, ...G.band.map((b) => b.p90)) || 1;
  const x = (y) => L + y / st.years * (W - L - R), yv = (v) => T + (1 - v / top) * (H - T - B);
  const area = `M${G.band.map((b) => `${x(b.y).toFixed(1)} ${yv(b.p90).toFixed(1)}`).join('L')}L${G.band.slice().reverse().map((b) => `${x(b.y).toFixed(1)} ${yv(b.p10).toFixed(1)}`).join('L')}Z`;
  const med = `M${G.band.map((b) => `${x(b.y).toFixed(1)} ${yv(b.p50).toFixed(1)}`).join('L')}`;
  const apo = `M${G.band.map((b) => `${x(b.y).toFixed(1)} ${yv(b.aport).toFixed(1)}`).join('L')}`;
  const step = top > 4e9 ? 1e9 : top > 1.5e9 ? 5e8 : top > 6e8 ? 2e8 : 1e8;
  const gy = []; for (let v = 0; v <= top; v += step) gy.push(`<line x1="${L}" x2="${W - R}" y1="${yv(v).toFixed(1)}" y2="${yv(v).toFixed(1)}" class="c-grid"/><text x="${L - 4}" y="${(yv(v) + 3.5).toFixed(1)}" class="c-ylab" text-anchor="end">${fmt(v / 1e6, 0)}</text>`);
  const ys = st.years <= 10 ? 2 : st.years <= 20 ? 5 : 10, gx = [];
  for (let y = 0; y <= st.years; y += ys) gx.push(`<text x="${x(y).toFixed(1)}" y="${H - 6}" class="c-xlab" text-anchor="middle">${y === 0 ? 'hoy' : y + ' a'}</text>`);
  const end = G.band[G.band.length - 1], prob = G.prob;
  const pt = prob >= 0.75 ? 'pos' : prob >= 0.5 ? 'warn' : 'neg';
  return `<div class="pv-goal-h"><div class="pv-prob t-${pt}"><b>${fmt(prob * 100, 0)} %</b><small>probabilidad de llegar a ${money(st.goal)} en ${st.years} ${st.years === 1 ? 'año' : 'años'}</small></div>
<dl class="pv-kp sm"><div><dt>Escenario medio</dt><dd>${money(end.p50)}</dd></div><div><dt>Escenario bajo</dt><dd>${money(end.p10)}</dd></div><div><dt>Aportarías</dt><dd>${money(end.aport)}</dd></div></dl></div>
<svg class="pv-fan" viewBox="0 0 ${W} ${H}" role="img" aria-label="Proyección de tu PV: escenarios entre el 10 % y el 90 %, escenario medio y meta">${gy.join('')}${gx.join('')}
<path d="${area}" class="pv-band"/><path d="${apo}" class="pv-apo"/><path d="${med}" class="pv-med"/>
<line x1="${L}" x2="${W - R}" y1="${yv(st.goal).toFixed(1)}" y2="${yv(st.goal).toFixed(1)}" class="pv-goal"/><text x="${W - R - 2}" y="${(yv(st.goal) - 4).toFixed(1)}" class="pv-goal-t" text-anchor="end">Meta ${money(st.goal)}</text>
<text x="${L + 2}" y="${T + 9}" class="c-xlab">millones de pesos</text></svg>`;
}
function metas(c, M, st) {
  const X = mixStats(M, M.share);
  const n = infoNote('Metas', `<p>1.500 escenarios mes a mes con la rentabilidad esperada (${pct(X.mu)}) y la volatilidad (${pct(X.vol)}) de tu mezcla de hoy, partiendo de tu saldo y sumando el aporte mensual. Banda: del escenario bajo (10 %) al alto (90 %); línea: escenario medio; línea tenue: lo que habrías aportado. Sin comisiones ni impuestos. Proyección, no promesa.</p>`);
  const sl = (id, lab, min, max, step, v, out) => `<li><span class="pf-slh"><label for="${id}">${lab}</label><output id="${id}-o">${out}</output></span><input type="range" class="pvg" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"></li>`;
  return `<section class="card pv-met"><div class="pv-sim-h"><h2>¿Llego a mi meta?${n.btn}</h2></div>${n.div}
<div id="pv-goal-top">${goalTop(M, st)}</div>
<ul class="pf-sls pv-gls">${sl('pvg-goal', 'Meta', 50e6, 3000e6, 10e6, st.goal, money(st.goal))}${sl('pvg-years', 'Años', 1, 30, 1, st.years, `${st.years}`)}${sl('pvg-month', 'Aporte mensual', 0, 20e6, 1e5, st.monthly, money(st.monthly))}</ul></section>`;
}

// ---------------------------------------------------------------- hojas
export function prodSheet(c, i) {
  const M = pvModel(c.D), p = PV[i];
  if (!M || !p) return '<p class="muted">Sin datos.</p>';
  const sd = Math.sqrt(M.S[i][i]), step = P.srriStep(sd), worst = M.stress[i].reduce((m, e) => (m == null || e.tot < m.tot ? e : m), null);
  const f = p.ficha, mx = Math.max(...p.cats.map(([, v]) => v));
  const comp = p.cats.map(([t, v]) => `<li><span>${esc(t)}</span><span class="pv-bar sm"><i style="width:${(v / mx * 100).toFixed(1)}%"></i></span><span>${fmt(v, 1)} %</span></li>`).join('');
  const pf = (x) => `${fmtSigned(x, 2)} %`;
  const off = `<table class="pf-t pv-t pv-of"><thead><tr><th></th><th>1 mes</th><th>3 meses</th><th>1 año</th><th>3 años</th><th>5 años</th></tr></thead><tbody>
<tr><th scope="row">Rentabilidad</th>${['1M', '3M', '1A', '3A', '5A'].map((w) => `<td class="t-${tone(f.ret[w])}">${pf(f.ret[w])}</td>`).join('')}</tr>
<tr><th scope="row">Volatilidad</th><td></td><td></td>${['1A', '3A', '5A'].map((w) => `<td>${fmt(f.vol[w], 2)} %</td>`).join('')}</tr></tbody></table>`;
  return `<h2>${esc(p.name)}</h2><p class="muted">${esc(p.policy)}</p>
<dl class="pv-kp sm"><div><dt>Nivel de riesgo</dt><dd>${esc(step ? step.label : '—')}</dd><small>${pct(sd)} anual (5 años)</small></div><div><dt>Rentabilidad esperada</dt><dd>${pct(M.mu[i])}</dd><small>neta</small></div><div><dt>Peor caída</dt><dd class="t-neg">${worst ? pctS(worst.tot, 0) : '—'}</dd><small>${worst ? esc(worst.cod) : ''}</small></div></dl>
<h3 class="lec-h">Ficha técnica al ${esc(fmtD(FICHA_FECHA))}</h3>
<p class="pv-fx">Rentabilidad efectiva anual y volatilidad oficiales de Porvenir.</p>${off}
<dl class="pv-kp sm"><div><dt>Valor del portafolio</dt><dd>$ ${fmt(f.valor / 1e3, f.valor >= 1e6 ? 0 : 1)} mil M</dd></div><div><dt>Partícipes</dt><dd>${fmt(f.part, 0)}</dd></div><div><dt>Comisión máx.</dt><dd>${fmt(f.com, 2)} %</dd><small>de administración</small></div></dl>
<dl class="pv-kp sm"><div><dt>Emisores del exterior</dt><dd>${fmt(f.ext, 1)} %</dd></div><div><dt>Sin cobertura cambiaria</dt><dd>${fmt(p.descob, 1)} %</dd><small>${esc(p.descobNota)}</small></div><div><dt>Renta variable</dt><dd>${fmt(p.cats.filter(([t]) => /Acciones|Renta variable|Real Estate/.test(t)).reduce((a, [, v]) => a + v, 0), 1)} %</dd><small>incluye Real Estate / FCP</small></div></dl>
<h3 class="lec-h">Composición (Rendición de Cuentas, jun-2026)</h3><ul class="pv-comp">${comp}</ul>
<h3 class="lec-h">Principales inversiones (oct-2026)</h3><ul class="pv-comp pv-top">${f.top.map(([n, v]) => `<li><span>${esc(n)}</span><span>${fmt(v, 2)} %</span></li>`).join('')}</ul>
${M.held[i] ? `<p class="note">Tu saldo: ${money(M.saldo[i])} · ${pct(M.share[i], 0)} de tu PV.</p>` : '<p class="note">No lo tienes hoy. Puedes probarlo en Simular.</p>'}
<a class="link block" href="https://integraciones.masivapp.com/FichasTecnicasPorvenir" target="_blank" rel="noopener">Fichas técnicas oficiales en Porvenir</a>`;
}
export function asesorText(c) {
  const M = pvModel(c.D);
  if (!M) return '';
  const X = mixStats(M, M.share), ini = clientReturn(M, 'INI');
  return `Mi PV al ${fmtD(M.to)}: saldo ${money(M.total)}; rentabilidad anual de mi dinero ${ini ? pct(ini.r) : '—'}; nivel de riesgo ${X.step ? X.step.label : '—'} (${pct(X.vol)}). Productos: ${PV.filter((_, i) => M.held[i]).map((p) => `${p.short} ${money(M.saldo[PV.indexOf(p)])}`).join(', ')}. Quiero revisar mis aportes.`;
}
export function asesorSheet(c) {
  return `<h2>Hablar con mi asesor</h2><p class="muted">En la versión integrada, aquí estarían tu asesor de Porvenir y los canales para escribirle o agendar una llamada.</p>
<h3 class="lec-h">Resumen para compartir</h3><p class="pv-share" id="pv-share-t">${esc(asesorText(c))}</p>
<div class="btn-row"><button type="button" class="btn sm" data-act="pv-share">Compartir resumen</button></div>`;
}

// ---------------------------------------------------------------- gráfico de la vista Desempeño
export function pvValSeries(c) {
  const M = pvModel(c.D);
  if (!M) return null;
  const n = M.val.length, step = Math.max(1, Math.floor(n / 300)), s = [], a = [];
  for (let k = 0; k < n; k += step) { const d = M.RT.dates[M.ia + k]; s.push([d, M.val[k] / 1e6]); a.push([d, M.net[k] / 1e6]); }
  s.push([M.to, M.val[n - 1] / 1e6]); a.push([M.to, M.net[n - 1] / 1e6]);
  return { s, a };
}

// ---------------------------------------------------------------- informe en PDF
export function viewPvReport(c, CMP) {
  const M = pvModel(c.D);
  if (!M) return '<p class="muted">Cargando…</p>';
  const X = mixStats(M, M.share), A = align(X.step, CLIENTE.perfil), net = M.net[M.net.length - 1];
  const now = new Date();
  const fecha = now.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
  const fr = (r) => (r == null ? '—' : pctS(r.annual ? r.r : r.cum));
  const pers = PERIODS;
  const perRow = (t, f) => `<tr><th scope="row">${t}</th>${pers.map(([v]) => `<td>${f(v)}</td>`).join('')}</tr>`;
  const prodRows = PV.map((p, i) => (M.held[i] ? `<tr><th scope="row">${esc(p.name)}</th><td>${money(M.saldo[i])}</td><td>${pct(M.share[i], 0)}</td><td>${money(M.netBy[i])}</td><td>${moneyS(M.saldo[i] - M.netBy[i])}</td><td>${esc((P.srriStep(Math.sqrt(M.S[i][i])) || {}).label || '—')}</td></tr>` : '')).join('');
  return `<div class="rep-cfg no-print"><h1 class="page-h">Informe de Mis PV</h1>
<p class="note pre">En iPhone: toca «Generar PDF», luego el ícono de Compartir del cuadro de impresión y «Guardar en Archivos».</p>
<div class="inrow"><button type="button" class="btn" data-act="rep-print">Generar PDF</button><a class="btn sm ghost" href="#mispv">Volver</a></div></div>
<article class="report rep-clientes pv-rep">
<header class="rep-top"><div class="rep-tt">${CMP}<div><h1>Mis Pensiones Voluntarias · Informe</h1><p>${esc(CLIENTE.nombre)} · Fondo Voluntario de Pensión Porvenir · datos al ${esc(fmtD(M.to))} · generado el ${esc(fecha)}</p></div></div></header>
<p class="pv-proto">Prototipo con un cliente de ejemplo y valores de unidad estimados. No reemplaza el extracto oficial de Porvenir.</p>
<h2 class="rep-h">Resumen</h2>
<dl class="pv-kp"><div><dt>Saldo total</dt><dd>${money(M.total)}</dd></div><div><dt>Aportes netos</dt><dd>${money(net)}</dd></div><div><dt>Ganancia</dt><dd>${moneyS(M.total - net)}</dd></div>
<div><dt>Rentabilidad anual de tu dinero</dt><dd>${fr(clientReturn(M, 'INI'))}</dd></div></dl>
<div class="pv-rep-risk"><div class="pv-rg">${gaugeOf(X)}</div><div><p class="pv-al al-${A.k}"><span>${ALIGN_IC[A.k]}</span><b>${esc(A.t)}</b><small>${esc(A.d)}</small></p>
<dl class="pv-kp sm"><div><dt>Renta variable</dt><dd>${pct(X.rv, 0)}</dd></div><div><dt>Exterior</dt><dd>${pct(X.ext, 0)}</dd></div><div><dt>Dólar sin cubrir</dt><dd>${pct(X.usd, 0)}</dd></div>
<div><dt>Rentabilidad esperada</dt><dd>${pct(X.mu)}</dd></div><div><dt>Peor caída en estrés</dt><dd>${X.worst ? pctS(X.worst.tot, 0) + ' (' + esc(X.worst.cod) + ')' : '—'}</dd></div></dl></div></div>
<h2 class="rep-h">Tus portafolios</h2>
<div class="pv-scroll"><table class="pf-t pv-rt"><thead><tr><th></th><th>Saldo</th><th>Part.</th><th>Aportes netos</th><th>Ganancia</th><th>Nivel de riesgo</th></tr></thead><tbody>${prodRows}</tbody></table></div>
<h2 class="rep-h">Desempeño</h2>
<div class="ichart" data-chart="pv-val" aria-label="Valor de tu PV y aportes netos"></div>
<div class="pv-scroll"><table class="pf-t pv-rt"><thead><tr><th></th>${pers.map(([v, t]) => `<th>${esc(t)}</th>`).join('')}</tr></thead><tbody>
${perRow('<b>Tu PV</b>', (v) => fr(clientReturn(M, v)))}
${PV.map((p, i) => (M.held[i] ? perRow(esc(p.short), (v) => fr(unitReturn(M, i, v))) : '')).join('')}
${perRow('Efectivo en pesos (IBR)', (v) => fr(cashReturn(M, v)))}</tbody></table></div>
<p class="rep-note">Tu PV: tasa interna de retorno con tus aportes y retiros. Portafolios: valor de unidad. Anual en 1 año, 3 años y desde el inicio.</p>
<h2 class="rep-h">Cómo se calcula</h2><div class="method">${METHOD}</div>
<footer class="rep-foot"><p>Brújula de Mercado · Mis PV (prototipo). Información con fines informativos; no constituye recomendación, oferta ni asesoría de inversión. Rentabilidades pasadas no garantizan rentabilidades futuras.</p></footer></article>`;
}
