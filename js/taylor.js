// Mi Taylor Made: portafolio a la medida dentro del Fondo Voluntario de Pensión, con política de inversión propia,
// límites por clase de activo, benchmark propio, composición estratégica semestral y posiciones tácticas. Cliente,
// saldos, límites y benchmark son inventados (demostración). Los retornos de cada clase salen de los bloques de la app.
import { esc, fmt, fmtSigned, infoNote } from './util.js';
import { riskGauge } from './charts.js';
import * as P from './portafolio.js';
import { money, setHide } from './mispv.js';

const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fmtD = (d) => (d ? `${+d.slice(8, 10)} ${MES[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '');
const pct = (x, d = 1) => (x == null || !isFinite(x) ? '—' : `${fmt(x * 100, d)} %`);
const pctS = (x, d = 1) => (x == null || !isFinite(x) ? '—' : `${fmtSigned(x * 100, d)} %`);
const pp = (x, d = 1) => (x == null || !isFinite(x) ? '—' : `${fmtSigned(x * 100, d)} pp`);
const tone = (x) => (x == null ? 'neu' : x > 0.0005 ? 'pos' : x < -0.0005 ? 'neg' : 'neu');
const seg = (act, opts, cur, label) => `<div class="seg sm" role="group" aria-label="${esc(label)}">${opts.map(([v, t]) =>
  `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${v === cur}">${esc(t)}</button>`).join('')}</div>`;

// ---------------------------------------------------------------- cliente de demostración (inventado)
export const TM_CLASSES = [
  { id: 'liq', name: 'Liquidez', short: 'Liquidez', lo: 0, hi: 0.20 },
  { id: 'rfco', name: 'Renta fija Colombia', short: 'RF Col.', lo: 0.20, hi: 0.60 },
  { id: 'rfint', name: 'Renta fija internacional', short: 'RF Int.', lo: 0.10, hi: 0.40 },
  { id: 'acco', name: 'Acciones Colombia', short: 'Acc. Col.', lo: 0, hi: 0.15 },
  { id: 'acint', name: 'Acciones internacionales', short: 'Acc. Int.', lo: 0.10, hi: 0.35 }
];
export const TM = {
  nombre: 'Portafolio Horizonte', desc: 'Apreciación moderada con protección de capital', saldo: 8400e6, inicio: '2024-03-01',
  bench: [0.05, 0.40, 0.25, 0.05, 0.25], actual: [0.08, 0.36, 0.22, 0.07, 0.27],
  descob: { lo: 0, hi: 0.30, bench: 0.15, actual: 0.18 }, limTE: 0.03, limVol: 0.08, horizonte: '5 años o más',
  estrategia: 'segundo semestre de 2026', comite: '2027-01-20', informe: '2027-01-15'
};
// Acciones internacionales: 70 % EE.UU., 15 % zona euro y 15 % emergentes sin China (repartido en sus tres bloques).
const acint = (RT) => [['us_rv', 0.7], ['eu_rv', 0.15], ...Object.entries(P.emSplit(RT)).map(([k, x]) => [k, 0.15 * x])];
// v5.3: renta fija Colombia = TES a 5 años (duración parecida a la de antes: 0,6 veces el TES a 10 años sobre el IBR).
// Sin la serie de 5 años, se usa la aproximación anterior.
const D_RFCO = 0.6, G_RFINT = 0.6;
const hasT5 = (RT) => !!(RT.blocks.co_rf5 && RT.blocks.co_rf5.miss < RT.n * 0.2);
const hOf = (w, descob) => { const ext = w[2] + w[4]; return ext > 0 ? Math.max(0, Math.min(1, 1 - descob / ext)) : 1; };

// Retornos diarios (logarítmicos, en pesos) de las 5 clases con la cobertura h.
const memoR = new Map();
function classReturns(RT, h) {
  const key = `${RT.fin}|${RT.n}|${h.toFixed(4)}`;
  if (memoR.has(key)) return memoR.get(key);
  const R = P.baseReturns(RT, 'COP', h), n = RT.n, B = RT.blocks;
  const ibr = B.co_caja.r, effr = B.usd_caja.r, tes = B.co_rf.r, ust = B.us_rf.r, cop = RT.usdcop, t5 = hasT5(RT) ? B.co_rf5.r : null;
  const liq = new Float64Array(n), rfco = new Float64Array(n), rfint = new Float64Array(n), ai = new Float64Array(n), AI = acint(RT);
  for (let i = 0; i < n; i++) {
    liq[i] = ibr[i]; rfco[i] = t5 ? t5[i] : ibr[i] + D_RFCO * (tes[i] - ibr[i]);
    rfint[i] = effr[i] + G_RFINT * (ust[i] - effr[i]) + (1 - h) * cop[i] + h * (ibr[i] - effr[i]);
    ai[i] = Math.log(AI.reduce((a, [k, w]) => a + w * Math.exp(R[k][i]), 0));
  }
  const out = [liq, rfco, rfint, R.co_rv, ai];
  if (memoR.size > 20) memoR.clear();
  memoR.set(key, out);
  return out;
}
// Portafolio con rebalanceo mensual: retornos diarios simples desde i0.
function simPath(RT, w, descob, i0, i1) {
  const C = classReturns(RT, hOf(w, descob)), out = new Float64Array(i1 - i0);
  let cur = w.slice(), m = RT.dates[i0].slice(0, 7);
  for (let i = i0 + 1; i <= i1; i++) {
    const mm = RT.dates[i].slice(0, 7);
    if (mm !== m) { cur = w.slice(); m = mm; }
    let tot = 0; const g = cur.map((x, k) => x * Math.exp(C[k][i])); tot = g.reduce((a, b) => a + b, 0);
    out[i - i0 - 1] = tot - 1; cur = g.map((x) => x / tot);
  }
  return out;
}
function weekly(RT, rets, i0) {
  const out = []; let acc = 1;
  for (let i = i0 + 1, k = 0; k < rets.length; i++, k++) {
    acc *= 1 + rets[k];
    const d = new Date(RT.dates[i] + 'T00:00:00Z').getUTCDay(), nx = RT.dates[i + 1] ? new Date(RT.dates[i + 1] + 'T00:00:00Z').getUTCDay() : -1;
    if (nx === -1 || nx <= d) { out.push(acc - 1); acc = 1; }
  }
  return out;
}
const sd = (x) => { const m = x.reduce((a, b) => a + b, 0) / x.length; return Math.sqrt(x.reduce((a, b) => a + (b - m) ** 2, 0) / (x.length - 1)); };
const firstIdx = (RT, d) => { let lo = 0, hi = RT.n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (RT.dates[m] < d) lo = m + 1; else hi = m; } return lo; };

// Covarianza semanal (5 años) de las clases, con la cobertura del portafolio; rentabilidad esperada por clase.
let memoM = { key: '', M: null };
export function tmModel(D) {
  const RT = D.ret;
  if (!RT) return null;
  const key = `${RT.fin}|${RT.n}|${D.val && D.val.generado}`;
  if (memoM.key === key) return memoM.M;
  const i1 = RT.n - 1, h = hOf(TM.actual, TM.descob.actual), C = classReturns(RT, h);
  const i5 = Math.max(1, i1 - 5 * 261), weeks = C.map((c) => weekly(RT, Array.from(c.slice(i5 + 1, i1 + 1), Math.expm1), i5));
  const W = weeks[0].length, mean = weeks.map((x) => x.reduce((a, b) => a + b, 0) / W);
  const S = weeks.map((a, i) => weeks.map((b, j) => { let s = 0; for (let k = 0; k < W; k++) s += (a[k] - mean[i]) * (b[k] - mean[j]); return s / (W - 1) * 52; }));
  const rf = P.riskFree(RT, 'COP').cop, v = P.valuationMu(D, RT, 'COP', h), bi = (k) => P.BLOCKS.indexOf(k);
  const vm = (k, prem) => (v[bi(k)] != null ? v[bi(k)] : rf + prem);
  const mu = [rf, hasT5(RT) ? vm('co_rf5', 0.01) : rf + D_RFCO * (vm('co_rf', 0.01) - rf), vm('us_rf', 0.005), vm('co_rv', 0.05), acint(RT).reduce((a, [k, w]) => a + w * vm(k, 0.05), 0)];
  // Desempeño desde el inicio del portafolio: actual (táctico) y benchmark, cada uno con su cobertura.
  const ia = firstIdx(RT, TM.inicio);
  const rp = simPath(RT, TM.actual, TM.descob.actual, ia, i1), rb = simPath(RT, TM.bench, TM.descob.bench, ia, i1);
  const cum = (r) => { const out = new Float64Array(r.length + 1); out[0] = 1; for (let k = 0; k < r.length; k++) out[k + 1] = out[k] * (1 + r[k]); return out; };
  const M = { RT, i1, ia, S, mu, rf, h, rp, rb, vp: cum(rp), vb: cum(rb), to: RT.dates[i1] };
  memoM = { key, M };
  return M;
}
const blocksOf = (w, RT) => { const W = P.BLOCKS.map(() => 0), bi = (k) => P.BLOCKS.indexOf(k); W[bi('co_caja')] = w[0]; W[bi(hasT5(RT) ? 'co_rf5' : 'co_rf')] = w[1]; W[bi('us_rf')] = w[2]; W[bi('co_rv')] = w[3]; acint(RT).forEach(([k, x]) => { W[bi(k)] += w[4] * x; }); return W; };
const qf = (S, w) => w.reduce((a, x, i) => a + w.reduce((b, y, j) => b + x * y * S[i][j], 0), 0);
// Indicadores de una mezcla (pesos por clase y descobertura): riesgo absoluto y relativo, rentabilidad esperada,
// cumplimiento de límites y peor caída en estrés.
export function tmStats(M, w, descob = TM.descob.actual) {
  const d = w.map((x, i) => x - TM.bench[i]);
  const vol = Math.sqrt(Math.max(0, qf(M.S, w))), te = Math.sqrt(Math.max(0, qf(M.S, d)));
  const mu = w.reduce((a, x, i) => a + x * M.mu[i], 0), mub = TM.bench.reduce((a, x, i) => a + x * M.mu[i], 0);
  const out = TM_CLASSES.map((c, i) => (w[i] < c.lo - 1e-6 ? -1 : w[i] > c.hi + 1e-6 ? 1 : 0));
  const dOut = descob < TM.descob.lo - 1e-6 ? -1 : descob > TM.descob.hi + 1e-6 ? 1 : 0;
  const st = P.stress(M.RT, blocksOf(w, M.RT), hOf(w, descob), 'COP'), worst = st.reduce((m, e) => (m == null || e.tot < m.tot ? e : m), null);
  const fails = out.filter((x) => x).length + (dOut ? 1 : 0) + (te > TM.limTE ? 1 : 0) + (vol > TM.limVol ? 1 : 0);
  const near = TM_CLASSES.filter((c, i) => !out[i] && (w[i] - c.lo < 0.02 || c.hi - w[i] < 0.02)).length;
  return { vol, te, mu, act: mu - mub, step: P.srriStep(vol), out, dOut, worst, fails, near };
}
// Rentabilidad de un período (portafolio, benchmark y alfa) y atribución por clase (efecto asignación).
export const TM_PERIODS = [['1M', '1 mes'], ['3M', '3 meses'], ['YTD', 'Año corrido'], ['1A', '1 año'], ['INI', 'Desde el inicio']];
function perStart(M, per) {
  const back = { '1M': 22, '3M': 65, '1A': 261 }[per];
  if (back) return Math.max(M.ia, M.i1 - back);
  if (per === 'YTD') return Math.max(M.ia, firstIdx(M.RT, M.to.slice(0, 4) + '-01-01') - 1);
  return M.ia;
}
export function tmPeriod(M, per) {
  const s = perStart(M, per), k = s - M.ia, T = (M.i1 - s) / P.YEAR;
  const cp = M.vp[M.vp.length - 1] / M.vp[k] - 1, cb = M.vb[M.vb.length - 1] / M.vb[k] - 1;
  const ann = (c) => (T >= 1 ? Math.pow(1 + c, 1 / T) - 1 : c);
  const C = classReturns(M.RT, M.h);
  const rc = C.map((c) => { let x = 0; for (let i = s + 1; i <= M.i1; i++) x += c[i]; return Math.expm1(x); });
  const Rb = TM.bench.reduce((a, x, i) => a + x * rc[i], 0);
  const alloc = TM_CLASSES.map((c, i) => (TM.actual[i] - TM.bench[i]) * (rc[i] - Rb));
  const other = (cp - cb) - alloc.reduce((a, b) => a + b, 0);
  return { p: ann(cp), b: ann(cb), alpha: ann(cp) - ann(cb), annual: T >= 1, alloc, other, rc, cum: cp - cb };
}

// ---------------------------------------------------------------- frontera con límites (mín. y máx. por clase)
function project(v, lo, hi) {
  let a = Math.min(...v.map((x, i) => x - hi[i])) - 1, b = Math.max(...v.map((x, i) => x - lo[i])) + 1;
  for (let it = 0; it < 60; it++) { const t = (a + b) / 2, s = v.reduce((q, x, i) => q + Math.min(hi[i], Math.max(lo[i], x - t)), 0); if (s > 1) a = t; else b = t; }
  const t = (a + b) / 2; return v.map((x, i) => Math.min(hi[i], Math.max(lo[i], x - t)));
}
function solveBox(S, mu, lam, lo, hi, w0, start) {
  let w = start || project(mu.map(() => 1 / mu.length), lo, hi);
  const L = Math.max(...S.map((r) => r.reduce((a, b) => a + Math.abs(b), 0))), step = 1 / (lam * L + 1e-9);
  for (let it = 0; it < 300; it++) {
    const d = w0 ? w.map((x, i) => x - w0[i]) : w, g = S.map((r) => r.reduce((a, x, j) => a + x * d[j], 0));
    const nw = project(w.map((x, i) => x + step * (mu[i] - lam * g[i])), lo, hi);
    let diff = 0; for (let i = 0; i < w.length; i++) diff += Math.abs(nw[i] - w[i]); w = nw; if (diff < 1e-8) break;
  }
  return w;
}
const memoF = new Map();
export function tmFrontier(M, rel) {
  const key = `${memoM.key}|${rel}`;
  if (memoF.has(key)) return memoF.get(key);
  const lo = TM_CLASSES.map((c) => c.lo), hi = TM_CLASSES.map((c) => c.hi), pts = [];
  let w = null;
  for (let i = 0; i <= 30; i++) {
    const lam = Math.pow(10, 3 - i * 3.5 / 30);
    w = solveBox(M.S, M.mu, lam, lo, hi, rel ? TM.bench : null, w);
    const s = tmStats(M, w); pts.push({ x: rel ? s.te : s.vol, y: rel ? s.act : s.mu, w: w.slice() });
  }
  memoF.set(key, pts);
  return pts;
}

// ---------------------------------------------------------------- vistas
export const TM_TABS = [['res', 'Resumen'], ['lim', 'Límites'], ['des', 'Desempeño'], ['est', 'Estrategia']];
export function tmState(S) {
  const st = S.tm || {};
  const w = Array.isArray(st.w) && st.w.length === 5 ? st.w : null;
  return { tab: TM_TABS.some(([v]) => v === st.tab) ? st.tab : 'res', per: TM_PERIODS.some(([v]) => v === st.per) ? st.per : '1A',
    mode: st.mode === 'rel' ? 'rel' : 'abs', w, hide: !!(S.pv || {}).hide };
}
const METHOD = `<p><b>Demostración.</b> Mi Taylor Made muestra cómo vería un cliente su portafolio a la medida dentro del Fondo Voluntario de Pensión. El cliente, su saldo, su política, sus límites, su benchmark y sus posiciones son inventados.</p>
<p><b>Qué es Taylor Made.</b> Un portafolio independiente con política de inversión propia: perfil y objetivos, límites mínimos y máximos por clase de activo, benchmark propio, composición estratégica que se define cada semestre y posiciones tácticas dentro de los límites. Se controla el riesgo absoluto (no salirse del perfil) y el relativo (no alejarse del benchmark).</p>
<p><b>Cómo se calcula.</b> Cada clase con los bloques de la app, en pesos: liquidez al IBR; renta fija Colombia al TES a 5 años de la curva cero cupón del Banco de la República; renta fija internacional a la tasa de fondos federales más 0,6 veces el movimiento del Tesoro a 10 años, cubierta salvo la descobertura; acciones Colombia al MSCI Colombia; acciones internacionales 70 % EE.UU., 15 % zona euro y 15 % emergentes sin China (Asia sin China, Latam y otros emergentes, con sus pesos del MSCI). Rebalanceo mensual. Riesgo: volatilidad anual con retornos semanales de 5 años (escala SRRI). Tracking error: volatilidad de la diferencia con el benchmark. Rentabilidad esperada: la de Valoración por clase. Peor caída: el peor episodio histórico de estrés con la composición de hoy.</p>
<p><b>Desempeño.</b> Simulado desde el inicio del portafolio con la composición actual y la del benchmark (sin comisiones). La atribución muestra el efecto de asignación por clase; «Cobertura y otros» recoge la diferencia de descobertura y la interacción. En la versión integrada se usarían el valor de unidad y las posiciones reales que reporta Porvenir.</p>`;

function header(st) {
  return `<div class="pv-cli"><div class="pv-cli-b tm-cli">${'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10l8-6 8 6v10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 20v-6h6v6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>'}<span><b>${esc(TM.nombre)}<em class="pv-tag">Demo</em></b><small>${esc(TM.desc)}</small></span><i></i></div>
<button type="button" class="pv-eye" data-act="pv-hide" aria-pressed="${st.hide}" aria-label="${st.hide ? 'Mostrar montos' : 'Ocultar montos'}">${st.hide ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10.8 10.8 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.3 4.2M6.2 6.3C3.6 8.1 2 12 2 12s3.6 7 10 7c1.7 0 3.2-.5 4.5-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>' : '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>'}</button></div>
<p class="pv-proto">Cliente de demostración · política, límites y cifras inventados</p>`;
}
export function moduleSwitch(cur) {
  return `<nav class="seg sm pv-mod" aria-label="Módulo"><a href="#mispv" aria-current="${cur === 'pv' ? 'page' : 'false'}">Mis PV</a><a href="#taylor" aria-current="${cur === 'tm' ? 'page' : 'false'}">Taylor Made</a></nav>`;
}
export function viewTaylor(c) {
  const st = tmState(c.S);
  setHide(st.hide);
  const M = tmModel(c.D), n = infoNote('Mi Taylor Made', METHOD);
  const head = (sub) => `<div class="pv-h1row"><h1 class="page-h">Taylor Made${n.btn}</h1>${moduleSwitch('tm')}</div><p class="pv-sub">${sub}</p>${n.div}`;
  if (!M) return `${head('Portafolio a la medida')}<p class="muted">Cargando…</p>`;
  const tabs = `<div class="seg mk pv-tabs" role="group" aria-label="Sección de Mi Taylor Made">${TM_TABS.map(([v, t]) => `<button type="button" data-act="tm-tab" data-v="${v}" aria-pressed="${v === st.tab}">${esc(t)}</button>`).join('')}</div>`;
  const top = `${head(`Mi portafolio a la medida · al ${esc(fmtD(M.to))}`)}${header(st)}${tabs}`;
  if (st.tab === 'lim') return top + limites(M);
  if (st.tab === 'des') return top + desempeno(M, st);
  if (st.tab === 'est') return top + estrategia(M, st);
  return top + resumen(M);
}
const gaugeOf = (X, Xb) => riskGauge(P.SRRI_STEPS, X.vol, Xb ? Xb.vol : null, { label: X.step ? X.step.label : '—', lines: X.step ? [P.SRRI_ZONES[X.step.zone], P.SRRI_SUBS[X.step.sub]] : null, sub: `${pct(X.vol)} anual` });

function resumen(M) {
  const X = tmStats(M, TM.actual), Xb = tmStats(M, TM.bench, TM.descob.bench), ini = tmPeriod(M, 'INI'), ytd = tmPeriod(M, 'YTD');
  const sem = X.fails ? { k: 'up', i: '!', t: `${X.fails} ${X.fails === 1 ? 'límite excedido' : 'límites excedidos'}`, d: 'Revisa la vista Límites.' }
    : X.near ? { k: 'na', i: '·', t: 'Dentro de los límites', d: `${X.near} ${X.near === 1 ? 'clase está' : 'clases están'} a menos de 2 pp de un límite.` }
      : { k: 'ok', i: '✓', t: 'Todo dentro de los límites', d: 'Clases de activo, descobertura, tracking error y volatilidad.' };
  const n1 = infoNote('Riesgo absoluto y relativo', '<p>Velocímetro: volatilidad anual del portafolio en pesos (escala SRRI); el punto gris es el benchmark. Tracking error: qué tanto se aleja el portafolio de su benchmark (volatilidad anual de la diferencia). Los límites de la política son de demostración.</p>');
  return `<section class="card pv-hero"><div class="pv-tot"><small>Saldo</small><b>${money(TM.saldo)}</b><span class="t-${tone(ini.alpha)}">${pctS(ini.alpha, 2)} anual frente al benchmark desde ${esc(fmtD(TM.inicio))}</span></div>
<dl class="pv-kp"><div><dt>Rentabilidad anual</dt><dd class="t-${tone(ini.p)}">${pct(ini.p)}</dd><small>desde el inicio</small></div><div><dt>Benchmark</dt><dd>${pct(ini.b)}</dd><small>mismo período</small></div><div><dt>Este año</dt><dd class="t-${tone(ytd.alpha)}">${pp(ytd.alpha, 2)}</dd><small>alfa año corrido</small></div></dl></section>
<section class="card"><div class="card-h"><h2>Riesgo${n1.btn}</h2></div>${n1.div}
<div class="tm-risk"><div class="pv-rg">${gaugeOf(X, Xb)}</div>
<dl class="tm-lim"><div class="${X.vol > TM.limVol ? 'bad' : ''}"><dt>Volatilidad</dt><dd>${pct(X.vol)}</dd><small>límite ${pct(TM.limVol, 0)}</small></div>
<div class="${X.te > TM.limTE ? 'bad' : ''}"><dt>Tracking error</dt><dd>${pct(X.te, 2)}</dd><small>límite ${pct(TM.limTE, 0)}</small></div>
<div><dt>Peor caída</dt><dd class="t-neg">${X.worst ? pctS(X.worst.tot, 0) : '—'}</dd><small>${X.worst ? esc(X.worst.cod) : ''}</small></div></dl></div>
<p class="pv-al al-${sem.k}"><span>${sem.i}</span><b>${esc(sem.t)}</b><small>${esc(sem.d)}</small></p></section>
<section class="card"><div class="card-h"><h2>Seguimiento</h2></div><ul class="pv-mov">
<li><span><b>Composición estratégica vigente</b><small>${esc(TM.estrategia)}</small></span><b>${esc(TM.horizonte)}</b></li>
<li><span><b>Próximo comité de inversiones</b><small>define la estrategia del siguiente semestre</small></span><b>${esc(fmtD(TM.comite))}</b></li>
<li><span><b>Próximo informe trimestral</b><small>desempeño y composición</small></span><b>${esc(fmtD(TM.informe))}</b></li></ul>
<p class="note">En la versión integrada, aquí estarían el gestor del portafolio y el consultor de Pensiones Voluntarias, con sus canales de contacto.</p></section>`;
}

function limRow(name, lo, hi, cur, bench, out) {
  const span = 0.7, x = (v) => Math.max(0, Math.min(100, v / span * 100));
  return `<li class="${out ? 'bad' : ''}"><span class="tm-ln"><b>${esc(name)}</b><small>${pct(lo, 0)} – ${pct(hi, 0)}</small></span>
<span class="tm-bar" aria-hidden="true"><i class="rng" style="left:${x(lo).toFixed(1)}%;width:${(x(hi) - x(lo)).toFixed(1)}%"></i><i class="bm" style="left:${x(bench).toFixed(1)}%"></i><i class="cur" style="left:${x(cur).toFixed(1)}%"></i></span>
<span class="tm-v"><b>${pct(cur, 0)}</b><small>bench. ${pct(bench, 0)}</small></span></li>`;
}
function limites(M) {
  const X = tmStats(M, TM.actual);
  const n = infoNote('Política y límites', '<p>Cada barra va de 0 % a 70 % del portafolio. Zona clara: el rango permitido por la política (mínimo y máximo). Línea gris: el benchmark (composición estratégica del semestre). Triángulo: la composición actual. Las diferencias frente al benchmark son las posiciones tácticas. La descobertura es la parte del portafolio expuesta al dólar sin cubrir.</p>');
  const rows = TM_CLASSES.map((c, i) => limRow(c.name, c.lo, c.hi, TM.actual[i], TM.bench[i], X.out[i])).join('') + limRow('Descobertura (dólar sin cubrir)', TM.descob.lo, TM.descob.hi, TM.descob.actual, TM.descob.bench, X.dOut);
  const tact = TM_CLASSES.map((c, i) => ({ c, d: TM.actual[i] - TM.bench[i] })).filter((x) => Math.abs(x.d) > 0.001);
  return `<section class="card"><div class="card-h"><h2>Política y límites${n.btn}</h2></div>${n.div}
<div class="legend tm-lg"><span><i class="sw rng"></i>Rango permitido</span><span><i class="sw bm"></i>Benchmark</span><span><i class="sw cur"></i>Actual</span></div>
<ul class="tm-lims">${rows}</ul></section>
<section class="card"><div class="card-h"><h2>Posiciones tácticas</h2><span class="badge">frente al benchmark</span></div>
<ul class="pv-mov">${tact.map(({ c, d }) => `<li><span><b>${esc(c.name)}</b><small>${d > 0 ? 'sobreponderada' : 'subponderada'}</small></span><b class="t-${tone(d)}">${pp(d, 0)}</b></li>`).join('')}
<li><span><b>Descobertura</b><small>${TM.descob.actual > TM.descob.bench ? 'más dólar sin cubrir' : 'menos dólar sin cubrir'}</small></span><b>${pp(TM.descob.actual - TM.descob.bench, 0)}</b></li></ul></section>`;
}

function desempeno(M, st) {
  const R = tmPeriod(M, st.per), pname = TM_PERIODS.find(([v]) => v === st.per)[1];
  const n = infoNote('Desempeño frente al benchmark', '<p>Valor de 100 invertidos al inicio del portafolio: el portafolio (composición actual) y su benchmark, simulados con los datos de la app y sin comisiones. Alfa: diferencia de rentabilidad con el benchmark (anual desde 1 año). Atribución: cuánto aportó cada decisión de asignación en el período, en puntos porcentuales acumulados (peso frente al benchmark por el desempeño relativo de la clase); «Cobertura y otros» recoge la descobertura distinta, la interacción y el efecto del rebalanceo.</p>');
  const mx = Math.max(0.0005, ...R.alloc.map(Math.abs), Math.abs(R.other));
  const bar = (t, v) => `<li><span>${esc(t)}</span><span class="tm-at" aria-hidden="true"><i class="${v >= 0 ? 'p' : 'n'}" style="${v >= 0 ? 'left:50%' : `right:50%`};width:${(Math.abs(v) / mx * 50).toFixed(1)}%"></i></span><b class="t-${tone(v)}">${pp(v, 2)}</b></li>`;
  const rows = TM_PERIODS.map(([v, t]) => { const r = tmPeriod(M, v); return `<tr${v === st.per ? ' class="on"' : ''}><th scope="row">${esc(t)}</th><td>${pctS(r.p)}</td><td>${pctS(r.b)}</td><td class="t-${tone(r.alpha)}">${pp(r.alpha, 2)}</td></tr>`; }).join('');
  return `<section class="card pv-perf"><div class="card-h wrap"><h2>Portafolio y benchmark${n.btn}</h2></div>${n.div}
<div class="ichart" data-chart="tm-cum" aria-label="Valor de 100 invertidos: portafolio y benchmark"></div>
<div class="legend"><span><i class="sw1 pv-l-v"></i>Portafolio</span><span><i class="sw1 pv-l-a"></i>Benchmark</span></div></section>
<section class="card"><div class="card-h"><h2>Rentabilidad y alfa</h2></div>
<table class="pf-t pv-t tm-t"><thead><tr><th></th><th>Portafolio</th><th>Bench.</th><th>Alfa</th></tr></thead><tbody>${rows}</tbody></table></section>
<section class="card"><div class="card-h wrap"><h2>Atribución · ${esc(pname)}</h2>${seg('tm-per', TM_PERIODS.map(([v]) => [v, v === 'INI' ? 'Inicio' : v === 'YTD' ? 'Año' : v]), st.per, 'Período')}</div>
<ul class="tm-ats">${TM_CLASSES.map((c, i) => bar(c.name, R.alloc[i])).join('')}${bar('Cobertura y otros', R.other)}</ul>
<p class="pv-fx">Total del período (acumulado): ${pp(R.cum, 2)}${R.annual ? ` · ${pp(R.alpha, 2)} anual` : ''}.</p></section>`;
}
export function tmCumSeries(c) {
  const M = tmModel(c.D);
  if (!M) return null;
  const n = M.vp.length, step = Math.max(1, Math.floor(n / 300)), s = [], b = [];
  for (let k = 0; k < n; k += step) { const d = M.RT.dates[M.ia + k]; s.push([d, M.vp[k] * 100]); b.push([d, M.vb[k] * 100]); }
  s.push([M.to, M.vp[n - 1] * 100]); b.push([M.to, M.vb[n - 1] * 100]);
  return { s, b };
}

// Estrategia: frontera con los límites de la política (absoluta o relativa al benchmark) y simulador táctico.
export function estTop(M, st, w) {
  const rel = st.mode === 'rel', F = tmFrontier(M, rel), X = tmStats(M, w), X0 = tmStats(M, TM.actual), Xb = tmStats(M, TM.bench, TM.descob.bench);
  const W = 340, H = 132, L = 40, R = 10, T = 10, B = 22;
  const pt = (s) => ({ x: rel ? s.te : s.vol, y: rel ? s.act : s.mu });
  const all = [...F, pt(X), pt(X0), pt(Xb)];
  let x0 = 0, x1 = Math.max(...all.map((p) => p.x)) * 1.12, y0 = Math.min(...all.map((p) => p.y)), y1 = Math.max(...all.map((p) => p.y));
  const pad = (y1 - y0) * 0.15 || 0.005; y0 -= pad; y1 += pad;
  const sx = (v) => L + (v - x0) / (x1 - x0) * (W - L - R), sy = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const path = 'M' + F.map((p) => `${sx(p.x).toFixed(1)} ${sy(p.y).toFixed(1)}`).join('L');
  const tick = (v) => `${fmt(v * 100, 1)}%`;
  const gx = [0, 0.4, 0.8].map((f) => x0 + f * (x1 - x0)), gy = [0, 0.5, 1].map((f) => y0 + f * (y1 - y0));
  const lim = rel ? TM.limTE : TM.limVol;
  const dot = (p, cls, r) => `<circle cx="${sx(p.x).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="${r}" class="${cls}"/>`;
  const svg = `<svg class="tm-fr" viewBox="0 0 ${W} ${H}" role="img" aria-label="Frontera eficiente con los límites de la política">
${gy.map((v) => `<line x1="${L}" x2="${W - R}" y1="${sy(v).toFixed(1)}" y2="${sy(v).toFixed(1)}" class="c-grid"/><text x="${L - 4}" y="${(sy(v) + 3.5).toFixed(1)}" class="c-ylab" text-anchor="end">${tick(v)}</text>`).join('')}
${gx.map((v, k) => `<text x="${sx(v).toFixed(1)}" y="${H - 6}" class="c-xlab" text-anchor="${k ? 'middle' : 'start'}">${tick(v)}</text>`).join('')}
${lim < x1 ? `<line x1="${sx(lim).toFixed(1)}" x2="${sx(lim).toFixed(1)}" y1="${T}" y2="${H - B}" class="tm-limline"/><text x="${(sx(lim) - 3).toFixed(1)}" y="${T + 9}" class="c-xlab" text-anchor="end">límite</text>` : ''}
<path d="${path}" class="tm-front"/>${dot(pt(Xb), 'tm-pb', 4.5)}${dot(pt(X0), 'tm-p0', 4.5)}${dot(pt(X), 'tm-p1', 5.5)}
<text x="${W - R}" y="${H - 6}" class="c-xlab" text-anchor="end">${rel ? 'TE' : 'vol.'}</text></svg>`;
  const row = (t, a, b, bad) => `<tr${bad ? ' class="bad"' : ''}><th scope="row">${t}</th><td>${a}</td><td>${b}</td></tr>`;
  return `${svg}<div class="legend tm-lg2"><span><i class="dot tm-pb"></i>Benchmark</span><span><i class="dot tm-p0"></i>Hoy</span><span><i class="dot tm-p1"></i>Simulado</span><span><i class="sw1 tm-fl"></i>Frontera</span></div>
<table class="pf-stt pv-stt tm-stt"><thead><tr><th></th><th>Hoy</th><th>Simulado</th></tr></thead><tbody>
${row('Rent. esperada', pct(X0.mu), pct(X.mu))}${row('Volatilidad', pct(X0.vol), pct(X.vol), X.vol > TM.limVol)}${row('Tracking error', pct(X0.te, 2), pct(X.te, 2), X.te > TM.limTE)}
${row('Límites', X0.fails ? `${X0.fails} fuera` : 'OK', X.fails ? `${X.fails} fuera` : 'OK', X.fails > 0)}</tbody></table>`;
}
function estrategia(M, st) {
  const w = st.w || TM.actual;
  const n = infoNote('Estrategia', '<p>Frontera eficiente con los límites mínimos y máximos de la política: la mejor rentabilidad esperada para cada nivel de riesgo. Absoluta: frente a la volatilidad. Relativa: rentabilidad activa frente al tracking error con el benchmark. Mueve las barras para simular posiciones tácticas; en rojo, lo que se sale de un límite. Simulación informativa, no una recomendación.</p>');
  const X = tmStats(M, w);
  const sl = TM_CLASSES.map((c, i) => `<li class="${X.out[i] ? 'bad' : ''}"><span class="pf-slh"><label for="tms-${i}">${esc(c.short)}</label><output id="tmo-${i}">${fmt(w[i] * 100, 0)} %</output></span>
<input type="range" class="tm-sl" id="tms-${i}" data-i="${i}" min="0" max="70" step="1" value="${Math.round(w[i] * 100)}"></li>`).join('');
  return `<section class="card pv-sim"><div class="pv-sim-h tm-est-h"><h2>Frontera${n.btn}</h2>${seg('tm-mode', [['abs', 'Absoluta'], ['rel', 'Relativa']], st.mode, 'Tipo de frontera')}</div>${n.div}
<div id="tm-est-top">${estTop(M, st, w)}</div>
<ul class="pf-sls pv-sls tm-sls">${sl}</ul>
<div class="btn-row"><button type="button" class="btn sm ghost" data-act="tm-reset" data-v="hoy">Composición de hoy</button><button type="button" class="btn sm ghost" data-act="tm-reset" data-v="bench">Benchmark</button></div></section>`;
}
