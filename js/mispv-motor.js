// Mis PV (prototipo): motor de cálculo de las Pensiones Voluntarias de un cliente de Porvenir.
// Productos: los 4 portafolios diversificados del Fondo Voluntario de Pensión Porvenir, con la composición publicada en
// la Rendición de Cuentas del primer semestre de 2026 (ver claude/ideas-version-4.md, idea 2), llevada a los bloques de
// la app. El valor de unidad se estima con los retornos diarios de esos bloques (rebalanceo mensual, en pesos, con la
// cobertura de cada portafolio). En la versión integrada, saldos, movimientos y valores de unidad vendrían de Porvenir.
import * as P from './portafolio.js';

const K = P.BLOCKS;
// Datos oficiales de la ficha técnica de octubre de 2026 (rentabilidades efectivas anuales y volatilidades, en %),
// con la composición de la Rendición de Cuentas del primer semestre de 2026 (% del portafolio, categorías de Porvenir).
// Supuestos del modelo, calibrados para que las volatilidades a 1, 3 y 5 años se parezcan a las oficiales:
//  d: duración de la renta fija colombiana frente al TES a 10 años (0 = se comporta como el IBR);
//  g: duración de la renta fija del exterior frente al bono del Tesoro de EE.UU. a 10 años;
//  descob: % del portafolio sin cobertura cambiaria (dólar frente al peso).
// La rentabilidad del valor de unidad se ajusta además para que coincida con la oficial a 1 mes, 3 meses, 1, 3 y 5 años.
export const FICHA_FECHA = '2026-10-31';
export const PV = [
  { id: 'cons', name: 'Diversificado Conservador', short: 'Conservador', d: 0.05, g: 0.5, descob: 0.5, descobNota: 'informe de junio',
    cats: [['Liquidez', 39.9], ['Renta fija Colombia', 24.9], ['Renta fija desarrollados', 4.5], ['Renta fija emergentes', 29.6], ['Real Estate / FCP', 1.0]],
    comp: { co_caja: 39.9, co_rf: 25.9, us_rf: 34.1 },
    ficha: { valor: 2728858, part: 56443, com: 2.5, ext: 12.53, ret: { '1M': 11.25, '3M': 11.11, '1A': 9.01, '3A': 9.52, '5A': 8.75 }, vol: { '1A': 1.00, '3A': 1.40, '5A': 1.29 },
      top: [['Ministerio de Hacienda (TES)', 26.39], ['Banco Davivienda', 14.50], ['BBVA Colombia', 11.69], ['Gobierno de Panamá', 10.90], ['Findeter', 8.98]] },
    policy: 'Renta fija de corto plazo en pesos. Renta variable hasta 5 % y exposición cambiaria hasta 5 %. Índice de referencia: 20 % COLIBR + 80 % COLIBR + 20 pb.' },
  { id: 'basi', name: 'Diversificado Básico', short: 'Básico', d: 0, g: 0.6, descob: 30, descobNota: 'texto del informe de junio; el modelo lo confirma',
    cats: [['Liquidez', 1.7], ['Renta fija Colombia', 28.2], ['Renta fija emergentes', 43.0], ['Real Estate / FCP', 7.5], ['Acciones Colombia', 9.1], ['Renta variable desarrollados', 9.4], ['Renta variable emergentes', 1.1]],
    comp: { co_caja: 1.7, co_rf: 35.7, us_rf: 43.0, co_rv: 9.1, us_rv: 9.4, em_rv: 0.825, cn_rv: 0.275 },
    ficha: { valor: 168770, part: 14360, com: 3.0, ext: 23.67, ret: { '1M': 2.98, '3M': 5.68, '1A': 3.27, '3A': 8.26, '5A': 5.22 }, vol: { '1A': 4.84, '3A': 4.40, '5A': 5.26 },
      top: [['Ministerio de Hacienda (TES)', 31.65], ['EPM', 7.62], ['Ecopetrol', 5.05], ['Banco GNB Sudameris', 4.67], ['Insight XI', 4.50]] },
    policy: 'Renta variable de 0 % a 30 %; renta fija local e internacional, que puede ser de duración alta. Horizonte de mediano plazo.' },
  { id: 'dina', name: 'Diversificado Dinámico', short: 'Dinámico', d: 0, g: 0.6, descob: 36.3, descobNota: 'informe de junio',
    cats: [['Liquidez', 5.3], ['Renta fija Colombia', 28.4], ['Renta fija emergentes', 29.3], ['Real Estate / FCP', 1.1], ['Acciones Colombia', 13.3], ['Renta variable desarrollados', 19.9], ['Renta variable emergentes', 2.8]],
    comp: { co_caja: 5.3, co_rf: 29.5, us_rf: 29.3, co_rv: 13.3, us_rv: 19.9, em_rv: 2.1, cn_rv: 0.7 },
    ficha: { valor: 49645, part: 2316, com: 3.0, ext: 33.35, ret: { '1M': -12.79, '3M': 5.62, '1A': -1.33, '3A': 7.66, '5A': 4.46 }, vol: { '1A': 6.24, '3A': 5.93, '5A': 7.21 },
      top: [['Ministerio de Hacienda (TES)', 27.94], ['Banco GNB Sudameris', 9.29], ['Banistmo', 6.58], ['Promigas', 6.37], ['Oleoducto Central', 6.30]] },
    policy: 'Renta variable de 30 % a 60 %, local y global; renta fija local e internacional. Horizonte de largo plazo.' },
  { id: 'extr', name: 'Diversificado Extremo', short: 'Extremo', d: 0, g: 0.5, descob: 37.5, descobNota: 'calibrado; el informe de junio decía 49,1 %, que hoy supera la inversión en el exterior',
    cats: [['Liquidez', 1.8], ['Renta fija Colombia', 13.8], ['Renta fija emergentes', 27.1], ['Real Estate / FCP', 1.4], ['Acciones Colombia', 17.1], ['Renta variable desarrollados', 33.4], ['Renta variable emergentes', 5.5]],
    comp: { co_caja: 1.8, co_rf: 15.2, us_rf: 27.1, co_rv: 17.1, us_rv: 33.4, em_rv: 4.125, cn_rv: 1.375 },
    ficha: { valor: 30199, part: 1160, com: 3.0, ext: 47.78, ret: { '1M': -18.15, '3M': 7.50, '1A': 4.09, '3A': 13.26, '5A': 6.93 }, vol: { '1A': 8.25, '3A': 7.85, '5A': 9.04 },
      top: [['Ministerio de Hacienda (TES)', 21.71], ['Technology Select Sector SPDR', 10.51], ['Promigas', 6.01], ['Grupo Cibest', 4.86], ['iShares Core S&P 500', 4.72]] },
    policy: 'Renta variable de 50 % a 70 %, local y global; renta fija local e internacional. Horizonte de largo plazo.' }
].map((p) => {
  const w = K.map((k) => p.comp[k] || 0), s = w.reduce((a, b) => a + b, 0);
  const ext = K.reduce((a, k, i) => a + (k.startsWith('co_') ? 0 : w[i]), 0);
  return { ...p, w: w.map((x) => x / s), ext: ext / s, h: ext > 0 ? Math.max(0, Math.min(1, 1 - p.descob / ext)) : 1 };
});
export const PV_IDX = Object.fromEntries(PV.map((p, i) => [p.id, i]));

// Cliente de ejemplo (prototipo). Perfil de riesgo: 0 Conservador, 1 Moderado, 2 Agresivo (zonas del velocímetro SRRI).
export const CLIENTE = {
  nombre: 'Cliente de ejemplo', perfil: 1,
  mov: [['2021-03-15', 'cons', 20e6, 'Aporte inicial'], ['2021-03-15', 'dina', 40e6, 'Aporte inicial'], ['2023-06-15', 'extr', 10e6, 'Aporte inicial'],
    ['2023-12-15', 'dina', 15e6, 'Aporte extraordinario (prima)'], ['2024-07-10', 'cons', -8e6, 'Retiro parcial']],
  mensual: [['cons', 5e5, '2022-01'], ['dina', 1e6, '2022-01'], ['extr', 5e5, '2024-01']]
};

// Retornos diarios de los bloques para un producto, en pesos y con su cobertura. Renta fija colombiana: IBR + d × (TES − IBR).
// Renta fija del exterior (desarrollados y emergentes, sobre todo en dólares): tasa de fondos federales + g × (Tesoro − fondos federales).
function productReturns(RT, p) {
  const R = P.baseReturns(RT, 'COP', p.h), n = RT.n;
  const ibr = RT.blocks.co_caja.r, effr = RT.blocks.usd_caja.r, cop = RT.usdcop, ust = RT.blocks.us_rf.r, tes = RT.blocks.co_rf.r;
  const e = new Float64Array(n), c = new Float64Array(n);
  for (let i = 0; i < n; i++) { c[i] = ibr[i] + p.d * (tes[i] - ibr[i]); e[i] = effr[i] + p.g * (ust[i] - effr[i]) + (1 - p.h) * cop[i] + p.h * (ibr[i] - effr[i]); }
  return { ...R, co_rf: c, us_rf: e };
}
// Escenarios de estrés de un producto (mismos episodios que P.stress, con los mismos supuestos).
function productStress(RT, p) {
  return Object.entries(RT.estres).map(([cod, e]) => {
    const ibr = e.bloques.co_caja.r || 0, effr = e.bloques.usd_caja.r || 0, carry = ibr - effr;
    let tot = 0;
    K.forEach((k, i) => {
      const b = e.bloques[k], w = p.w[i];
      if (!w || !b || b.r == null) return;
      let x;
      if (k === 'co_rf') x = ibr + p.d * (b.r - ibr);
      else if (k.startsWith('co_')) x = b.r;
      else if (k === 'us_rf') x = effr + p.g * (b.r - effr) + (1 - p.h) * e.usdcop + p.h * carry;
      else if (k === 'usd_caja') x = b.r + e.usdcop;
      else x = b.r + (b.fx || 0) + (1 - p.h) * e.usdcop + p.h * carry;
      tot += w * Math.expm1(x);
    });
    return { cod, name: e.nombre, from: e.desde, to: e.hasta, tot };
  });
}
// Ajuste del valor de unidad para que reproduzca la rentabilidad oficial de la ficha (1 mes, 3 meses, 1, 3 y 5 años,
// efectivas anuales, al corte de la ficha). Se suma una deriva diaria constante en cada tramo; antes de 5 años se usa la
// del tramo de 3 a 5 años y después del corte, la deriva promedio de los últimos 3 años.
const WIN = [['1M', 30], ['3M', 92], ['1A', 365], ['3A', 1096], ['5A', 1826]];
function calibrateUnits(RT, u, i0, i1, f) {
  const T = lastIdx(RT, FICHA_FECHA);
  if (!f || T <= i0 || T > i1) return { u, a: null };
  const st = WIN.map(([w, dd]) => [w, Math.max(i0, lastIdx(RT, addDays(FICHA_FECHA, -dd))), dd]);
  const a = [], seg = [];
  let prevStart = T, acc = 0;
  for (const [w, s, dd] of st) {
    const target = Math.log(Math.pow(1 + f.ret[w] / 100, dd / 365)), model = Math.log(u[T] / u[s]);
    const n = prevStart - s;
    const ai = n > 0 ? (target - model - acc) / n : 0;
    a.push(ai); seg.push([s, prevStart]); acc += ai * n; prevStart = s;
  }
  const n3 = seg.slice(0, 4).reduce((x, [s, e]) => x + (e - s), 0);
  const post = seg.slice(0, 4).reduce((x, [s, e], j) => x + a[j] * (e - s), 0) / (n3 || 1);
  const drift = new Float64Array(RT.n);
  for (let i = i0 + 1; i <= i1; i++) {
    let d = a[a.length - 1];
    if (i > T) d = post; else for (let j = 0; j < seg.length; j++) if (i > seg[j][0] && i <= seg[j][1]) { d = a[j]; break; }
    drift[i] = d;
  }
  const v = new Float64Array(RT.n); v[i0] = u[i0];
  let cum = 0;
  for (let i = i0 + 1; i <= i1; i++) { cum += drift[i]; v[i] = u[i] * Math.exp(cum); }
  return { u: v, a, post };
}
const lastIdx = (RT, d) => { let lo = 0, hi = RT.n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (RT.dates[m] <= d) lo = m; else hi = m - 1; } return lo; };
const addDays = (d, k) => new Date(Date.parse(d + 'T00:00:00Z') + k * 864e5).toISOString().slice(0, 10);

const firstIdx = (RT, d) => { let lo = 0, hi = RT.n - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (RT.dates[m] < d) lo = m + 1; else hi = m; } return lo; };
const yearsBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / (365.25 * 864e5);

// Tasa interna de retorno anual (flujos: [fecha, monto]; aportes negativos, saldo final positivo).
export function xirr(cfs) {
  if (cfs.length < 2) return null;
  const t0 = cfs[0][0];
  const f = (r) => cfs.reduce((s, [d, v]) => s + v / Math.pow(1 + r, yearsBetween(t0, d)), 0);
  let lo = -0.95, hi = 3, flo = f(lo), fhi = f(hi);
  if (!isFinite(flo) || !isFinite(fhi) || flo * fhi > 0) return null;
  for (let i = 0; i < 120; i++) { const m = (lo + hi) / 2, fm = f(m); if (flo * fm <= 0) { hi = m; fhi = fm; } else { lo = m; flo = fm; } }
  return (lo + hi) / 2;
}

let memo = { key: '', M: null };
// Todo lo que necesitan las pantallas: valores de unidad, posiciones, saldos, riesgo, rentabilidad esperada y estrés.
export function pvModel(D) {
  const RT = D.ret;
  if (!RT) return null;
  const key = `${RT.fin}|${RT.n}|${D.val && D.val.generado}`;
  if (memo.key === key) return memo.M;
  const i1 = RT.n - 1, i0 = Math.max(1, firstIdx(RT, '2020-10-01'));
  // Valor de unidad estimado de cada producto (1 al inicio) y retornos diarios.
  const U = PV.map((p) => {
    const sim = P.simulate(RT, productReturns(RT, p), p.w, i0, i1, 'm');
    const u0 = new Float64Array(RT.n); u0[i0] = 1;
    for (let t = 0; t < sim.len; t++) u0[i0 + 1 + t] = u0[i0 + t] * (1 + sim.rp[t]);
    const cal = calibrateUnits(RT, u0, i0, i1, p.ficha);
    return { u: cal.u, raw: u0, alpha: cal.post != null ? Math.expm1(cal.post * P.YEAR) : null };
  });
  // Movimientos del cliente: aportes mensuales el día 15 (o el siguiente día hábil), más los movimientos puntuales.
  const flows = CLIENTE.mov.map(([d, id, v, t]) => ({ d, id, v, t }));
  const end = RT.dates[i1];
  for (const [id, v, from] of CLIENTE.mensual) {
    let y = +from.slice(0, 4), m = +from.slice(5, 7);
    for (;;) { const d = `${y}-${String(m).padStart(2, '0')}-15`; if (d > end) break; flows.push({ d, id, v, t: 'Aporte mensual' }); m++; if (m > 12) { m = 1; y++; } }
  }
  flows.forEach((f) => { f.i = Math.max(i0, firstIdx(RT, f.d)); f.d = RT.dates[f.i]; f.p = PV_IDX[f.id]; });
  flows.sort((a, b) => a.i - b.i);
  // Unidades por producto a lo largo del tiempo, saldo total y aportes netos acumulados.
  const units = PV.map(() => 0), ia = flows[0].i;
  const val = [], net = [], byP = PV.map(() => []);
  let fi = 0, acc = 0;
  for (let i = ia; i <= i1; i++) {
    while (fi < flows.length && flows[fi].i === i) { const f = flows[fi]; units[f.p] += f.v / U[f.p].u[i]; acc += f.v; fi++; }
    let v = 0; PV.forEach((_, p) => { const x = units[p] * U[p].u[i]; byP[p].push(x); v += x; });
    val.push(v); net.push(acc);
  }
  const at = (arr, i) => arr[i - ia];
  const saldo = PV.map((_, p) => byP[p][byP[p].length - 1]);
  const total = saldo.reduce((a, b) => a + b, 0);
  const share = saldo.map((x) => (total > 0 ? x / total : 0));
  const held = saldo.map((x) => x > 1);
  const netBy = PV.map((p) => flows.filter((f) => f.id === p.id).reduce((a, f) => a + f.v, 0));
  // Riesgo: covarianza de los retornos semanales de cada producto (5 años, en pesos, con su cobertura).
  const ends = [];
  for (let i = i0; i <= i1; i++) {
    const d = new Date(RT.dates[i] + 'T00:00:00Z').getUTCDay(), nx = RT.dates[i + 1] ? new Date(RT.dates[i + 1] + 'T00:00:00Z').getUTCDay() : -1;
    if (nx === -1 || nx <= d) ends.push(i);
  }
  const W = Math.min(ends.length - 1, 260);
  const X = PV.map((_, p) => { const u = U[p].u, out = new Float64Array(W); for (let j = 0; j < W; j++) { const e1 = ends[ends.length - W + j], e0 = ends[ends.length - W + j - 1]; out[j] = u[e1] / u[e0] - 1; } return out; });
  const mean = X.map((x) => x.reduce((a, b) => a + b, 0) / W);
  const S = PV.map((_, a) => PV.map((__, b) => { let s = 0; for (let j = 0; j < W; j++) s += (X[a][j] - mean[a]) * (X[b][j] - mean[b]); return s / (W - 1) * 52; }));
  // Rentabilidad esperada: la de Valoración (utilidad esperada + inflación en acciones, tasa a 10 años en bonos, tasa de
  // hoy en efectivo), con la cobertura de cada producto. Si falta un dato, efectivo + prima por clase.
  const rf = P.riskFree(RT, 'COP').cop;
  const mu = PV.map((p) => {
    const v = P.valuationMu(D, RT, 'COP', p.h);
    const m = K.map((k, i) => (v[i] != null ? v[i] : rf + (k.endsWith('_rv') ? 0.05 : k.endsWith('_rf') ? 0.01 : 0)));
    m[K.indexOf('co_rf')] = rf + p.d * (m[K.indexOf('co_rf')] - rf);
    return K.reduce((a, k, i) => a + p.w[i] * m[i], 0);
  });
  // Neta: menos la diferencia promedio de los últimos 3 años entre el portafolio real y su modelo (comisiones, selección).
  const muGross = mu.slice();
  PV.forEach((p, i) => { if (U[i].alpha != null) mu[i] = muGross[i] + U[i].alpha; });
  const stress = PV.map((p) => productStress(RT, p));
  const M = {
    RT, i0, i1, ia, U, flows, val, net, byP, at, saldo, total, share, held, netBy, S, mu, muGross, rf, stress, weeks: W,
    from: RT.dates[ends[ends.length - W - 1] + 1], to: RT.dates[i1], fin: RT.fin
  };
  memo = { key, M };
  return M;
}

// Indicadores de una mezcla de productos (participaciones que suman 1).
export function mixStats(M, s) {
  const vol = Math.sqrt(Math.max(0, s.reduce((a, x, i) => a + s.reduce((b, y, j) => b + x * y * M.S[i][j], 0), 0)));
  const mu = s.reduce((a, x, i) => a + x * M.mu[i], 0);
  const blk = K.map((_, k) => s.reduce((a, x, i) => a + x * PV[i].w[k], 0));
  const rv = K.reduce((a, k, i) => a + (k.endsWith('_rv') ? blk[i] : 0), 0);
  const rfx = K.reduce((a, k, i) => a + (k.endsWith('_rf') ? blk[i] : 0), 0);
  const co = s.reduce((a, x, i) => a + x * (1 - PV[i].ficha.ext / 100), 0);
  const usd = s.reduce((a, x, i) => a + x * PV[i].descob / 100, 0);
  const eps = M.stress[0].map((e, j) => ({ cod: e.cod, name: e.name, tot: s.reduce((a, x, i) => a + x * M.stress[i][j].tot, 0) }));
  const worst = eps.reduce((m, e) => (m == null || e.tot < m.tot ? e : m), null);
  return { vol, mu, step: P.srriStep(vol), rv, rf: rfx, liq: 1 - rv - rfx, co, ext: 1 - co, usd, worst, eps, blk };
}

// Rentabilidad de un período: del cliente (ponderada por dinero, con sus aportes y retiros) y de cada producto (valor de unidad).
export const PERIODS = [['1M', '1 mes'], ['YTD', 'Año corrido'], ['1A', '1 año'], ['3A', '3 años'], ['INI', 'Desde el inicio']];
export function periodStart(M, per) {
  const RT = M.RT;
  if (per === '1M') return Math.max(M.ia, M.i1 - 22);
  if (per === 'YTD') return Math.max(M.ia, firstIdx(RT, M.to.slice(0, 4) + '-01-01') - 1);
  if (per === '1A') return Math.max(M.ia, M.i1 - 261);
  if (per === '3A') return Math.max(M.ia, M.i1 - 783);
  return M.ia;
}
export function clientReturn(M, per, p = null) {
  const ia = periodStart(M, per), RT = M.RT;
  const V = (i) => (p == null ? M.at(M.val, i) : M.byP[p][i - M.ia]);
  const cfs = [];
  const v0 = V(ia), first = M.flows.filter((f) => (p == null || f.p === p));
  if (v0 > 1) cfs.push([RT.dates[ia], -v0]);
  for (const f of first) if (f.i > ia || (v0 <= 1 && f.i === ia)) cfs.push([f.d, -f.v]);
  if (!cfs.length) return null;
  cfs.push([RT.dates[M.i1], V(M.i1)]);
  const r = xirr(cfs);
  if (r == null) return null;
  const T = yearsBetween(cfs[0][0], RT.dates[M.i1]);
  return { r, T, cum: Math.pow(1 + r, T) - 1, annual: T >= 1 };
}
export function unitReturn(M, p, per) {
  const ia = per === 'INI' ? (M.flows.find((f) => f.p === p) || { i: M.ia }).i : periodStart(M, per);
  const u = M.U[p].u, T = (M.i1 - ia) / P.YEAR;
  const cum = u[M.i1] / u[ia] - 1;
  return { cum, T, r: T >= 1 ? Math.pow(1 + cum, 1 / T) - 1 : cum, annual: T >= 1 };
}
export function cashReturn(M, per) {
  const ia = periodStart(M, per), r = M.RT.blocks.co_caja.r;
  let s = 0; for (let i = ia + 1; i <= M.i1; i++) s += r[i];
  const T = (M.i1 - ia) / P.YEAR, cum = Math.expm1(s);
  return { cum, T, r: T >= 1 ? Math.pow(1 + cum, 1 / T) - 1 : cum, annual: T >= 1 };
}

// Proyección de una meta: Monte Carlo mensual con la rentabilidad esperada y la volatilidad de la mezcla (semilla fija,
// para que el resultado no salte al mover los controles). Devuelve percentiles por año y la probabilidad de llegar.
export function goalSim(v0, monthly, years, mu, vol, goal, n = 1500) {
  let seed = 12345;
  const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const gauss = () => { let u = 0, v = 0; while (u === 0) u = rnd(); while (v === 0) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const m = Math.round(years * 12), dm = (Math.log(1 + mu) - vol * vol / 2) / 12, sm = vol / Math.sqrt(12);
  const yearly = Array.from({ length: years + 1 }, () => new Float64Array(n));
  let hit = 0;
  for (let k = 0; k < n; k++) {
    let v = v0; yearly[0][k] = v;
    for (let t = 1; t <= m; t++) { v = (v + monthly) * Math.exp(dm + sm * gauss()); if (t % 12 === 0) yearly[t / 12][k] = v; }
    if (v >= goal) hit++;
  }
  const pct = (arr, q) => { const a = Array.from(arr).sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(q * a.length))]; };
  const band = yearly.map((a, y) => ({ y, p10: pct(a, 0.1), p50: pct(a, 0.5), p90: pct(a, 0.9), aport: v0 + monthly * 12 * y }));
  return { band, prob: hit / n };
}
