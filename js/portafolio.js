// Módulo de portafolio (ideas 9, 11 y 15): bloques, plantillas de benchmark, rentabilidades por horizonte,
// atribución absoluta y relativa (Brinson-Fachler con efecto moneda), frontera eficiente con Black-Litterman
// y escenarios de estrés. Todo se calcula en el teléfono con las series diarias que arma GitHub (rendimientos.json).

export const BLOCKS = ['us_rv', 'eu_rv', 'cn_rv', 'em_rv', 'co_rv', 'us_rf', 'eu_rf', 'cn_rf', 'em_rf', 'co_rf', 'co_caja', 'usd_caja'];
export const SHORT = {
  us_rv: 'Acciones EE.UU.', eu_rv: 'Acciones Zona euro', cn_rv: 'Acciones China', em_rv: 'Acciones EM sin China', co_rv: 'Acciones Colombia',
  us_rf: 'Bonos EE.UU.', eu_rf: 'Bonos Zona euro', cn_rf: 'Bonos China', em_rf: 'Bonos EM sin China', co_rf: 'TES Colombia',
  co_caja: 'Efectivo en pesos (IBR)', usd_caja: 'Dólar'
};
export const CLASS = { rv: 'Renta variable', rf: 'Renta fija', caja: 'Efectivo y dólar' };
export const REGION = { us: 'EE.UU.', eu: 'Zona euro', cn: 'China', em: 'EM sin China', co: 'Colombia' };
export const classOf = (k) => (k.endsWith('_rv') ? 'rv' : k.endsWith('_rf') ? 'rf' : 'caja');
export const regionOf = (k) => (k === 'usd_caja' ? 'us' : k.slice(0, 2));
// Bloques en moneda extranjera a los que aplica la cobertura frente al peso (el bloque «Dólar» es la apuesta cambiaria explícita).
const FOREIGN = new Set(['us_rv', 'eu_rv', 'cn_rv', 'em_rv', 'us_rf', 'eu_rf', 'cn_rf', 'em_rf']);
export const BASES = [['COP', 'Pesos'], ['USD', 'Dólares'], ['LOC', 'Moneda de origen']];
export const REBALS = [['m', 'Mensual'], ['q', 'Trimestral'], ['n', 'Sin rebalanceo']];

// ---------------------------------------------------------------- datos
export function decodeRet(j) {
  if (!j || !j.bloques || !j.n) return null;
  const n = j.n, sc = j.escala || 1e5;
  const dates = new Array(n);
  let t = Date.parse(j.inicio + 'T00:00:00Z');
  for (let i = 0; i < n;) {
    const d = new Date(t), wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) dates[i++] = d.toISOString().slice(0, 10);
    t += 864e5;
  }
  const arr = (xs) => { const a = new Float64Array(n); let miss = 0; for (let i = 0; i < n; i++) { const x = xs[i]; if (x == null) miss++; else a[i] = x / sc; } return { a, miss }; };
  const blocks = {};
  for (const k of BLOCKS) {
    const b = j.bloques[k];
    if (!b) continue;
    const r = arr(b.r), f = b.fx ? arr(b.fx).a : null;
    blocks[k] = { meta: { nombre: b.nombre, moneda: b.moneda, fuente: b.fuente, region: b.region, clase: b.clase }, r: r.a, fx: f, miss: r.miss };
  }
  return { n, dates, blocks, usdcop: arr(j.usdcop).a, estres: j.estres || {}, gen: j.generado, fin: j.fin };
}

// Retornos logarítmicos diarios de cada bloque en la moneda base, con la cobertura h (0–1) del portafolio.
export function baseReturns(RT, base, h) {
  const n = RT.n, out = {};
  const ibr = RT.blocks.co_caja.r, effr = RT.blocks.usd_caja.r, cop = RT.usdcop;
  for (const k of BLOCKS) {
    const b = RT.blocks[k];
    const a = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      const loc = b.r[i], fx = b.fx ? b.fx[i] : 0;
      if (base === 'LOC') a[i] = loc;
      else if (base === 'USD') a[i] = loc + fx;
      else if (k.startsWith('co_')) a[i] = loc;                               // ya está en pesos
      else if (k === 'usd_caja') a[i] = loc + cop[i];                         // dólar en efectivo: tasa + dólar/peso
      else a[i] = loc + fx + (1 - h) * cop[i] + h * (ibr[i] - effr[i]);       // cubierto: diferencial IBR − EFFR
    }
    out[k] = a;
  }
  return out;
}

// ---------------------------------------------------------------- simulación
const mkey = (d, q) => (q ? d.slice(0, 4) + Math.floor((+d.slice(5, 7) - 1) / 3) : d.slice(0, 7));
// Recorre del día i0 (cierre base) al i1, con rebalanceo a los pesos W. Devuelve retornos diarios y pesos de inicio de día.
export function simulate(RT, R, W, i0, i1, rebal) {
  const K = BLOCKS.length, len = i1 - i0;
  const rp = new Float64Array(len), wt = new Array(len), gk = new Array(len);
  let w = W.slice();
  const s = W.reduce((a, b) => a + b, 0) || 1;
  w = w.map((x) => x / s);
  const Wn = w.slice();
  for (let t = 0; t < len; t++) {
    const i = i0 + 1 + t;
    const g = new Float64Array(K);
    let R_ = 0;
    for (let k = 0; k < K; k++) { g[k] = Math.expm1(R[BLOCKS[k]][i]); R_ += w[k] * g[k]; }
    rp[t] = R_; wt[t] = w.slice(); gk[t] = g;
    const nw = new Array(K);
    for (let k = 0; k < K; k++) nw[k] = w[k] * (1 + g[k]) / (1 + R_);
    w = nw;
    const next = RT.dates[i + 1];
    if (next && rebal !== 'n' && mkey(next, rebal === 'q') !== mkey(RT.dates[i], rebal === 'q')) w = Wn.slice();
  }
  return { rp, wt, gk, len };
}
const cum = (rp) => { let v = 1; for (const x of rp) v *= 1 + x; return v - 1; };

// ---------------------------------------------------------------- horizontes
// El eje son días hábiles de lunes a viernes (261 por año, festivos con retorno cero).
export const YEAR = 261;
export const HZ = [['1D', 'Día', 1], ['1S', 'Semana', 5], ['1M', 'Mes', 22], ['3M', '3 meses', 65], ['YTD', 'Año corrido', 0],
  ['1A', '1 año', YEAR], ['3A', '3 años', 3 * YEAR], ['5A', '5 años', 5 * YEAR], ['DESDE', 'Desde', 0]];
export function hzStart(RT, hz, from) {
  const last = RT.n - 1;
  const h = HZ.find((x) => x[0] === hz);
  if (hz === 'YTD') { const y = RT.dates[last].slice(0, 4); let i = last; while (i > 0 && RT.dates[i - 1].slice(0, 4) === y) i--; return Math.max(0, i - 1); }
  if (hz === 'DESDE') { let i = 0; const f = from || RT.dates[Math.max(0, last - YEAR)]; while (i < last && RT.dates[i + 1] <= f) i++; return i; }
  return Math.max(0, last - (h ? h[2] : 1));
}
export const annualizes = (hz) => hz === '3A' || hz === '5A';

// ---------------------------------------------------------------- atribución
// Absoluta (portafolio): contribución de cada bloque, separando mercado local y moneda, enlazada con Carino.
// Relativa: asignación Brinson-Fachler por bloque sobre retornos locales y efecto moneda/cobertura; enlazada con Carino.
export function attribution(RT, cfgP, cfgB, base, hz, from) {
  const i1 = RT.n - 1, i0 = hzStart(RT, hz, from);
  const Rp = baseReturns(RT, base, cfgP.h), Rb = baseReturns(RT, base, cfgB.h), RL = baseReturns(RT, 'LOC', 0);
  const P = simulate(RT, Rp, cfgP.w, i0, i1, cfgP.rebal), B = simulate(RT, Rb, cfgB.w, i0, i1, cfgB.rebal);
  const TP = cum(P.rp), TB = cum(B.rp);
  const K = BLOCKS.length;
  const kc = (r) => (Math.abs(r) < 1e-12 ? 1 : Math.log1p(r) / r);
  const KP = kc(TP);
  // relativo (Carino): coeficiente por día y total
  const krel = (a, b) => (Math.abs(a - b) < 1e-12 ? 1 / (1 + a) : (Math.log1p(a) - Math.log1p(b)) / (a - b));
  const KR = krel(TP, TB);
  const absLoc = new Float64Array(K), absFx = new Float64Array(K), alloc = new Float64Array(K);
  let fxEff = 0;
  for (let t = 0; t < P.len; t++) {
    const i = i0 + 1 + t;
    const cP = kc(P.rp[t]) / KP;
    const cR = krel(P.rp[t], B.rp[t]) / KR;
    let RbL = 0;
    const gl = new Float64Array(K);
    for (let k = 0; k < K; k++) { gl[k] = Math.expm1(RL[BLOCKS[k]][i]); RbL += B.wt[t][k] * gl[k]; }
    let allocT = 0;
    for (let k = 0; k < K; k++) {
      const wp = P.wt[t][k], wb = B.wt[t][k];
      absLoc[k] += cP * wp * gl[k];
      absFx[k] += cP * wp * (P.gk[t][k] - gl[k]);
      const a = (wp - wb) * (gl[k] - RbL);
      alloc[k] += cR * a; allocT += a;
    }
    fxEff += cR * ((P.rp[t] - B.rp[t]) - allocT);
  }
  return { i0, i1, from: RT.dates[i0], to: RT.dates[i1], TP, TB, absLoc, absFx, alloc, fxEff, ex: TP - TB };
}

// ---------------------------------------------------------------- rentabilidades por horizonte
export function returnsTable(RT, cfgP, cfgB, base, from) {
  const Rp = baseReturns(RT, base, cfgP.h), Rb = baseReturns(RT, base, cfgB.h);
  const i1 = RT.n - 1;
  return HZ.map(([id, name]) => {
    const i0 = hzStart(RT, id, from);
    if (i1 - i0 < 1) return { id, name, p: null, b: null };
    let p = cum(simulate(RT, Rp, cfgP.w, i0, i1, cfgP.rebal).rp), b = cum(simulate(RT, Rb, cfgB.w, i0, i1, cfgB.rebal).rp);
    if (annualizes(id)) { const yrs = (i1 - i0) / YEAR; p = (1 + p) ** (1 / yrs) - 1; b = (1 + b) ** (1 / yrs) - 1; }
    return { id, name, p, b, from: RT.dates[i0] };
  });
}
// Valor acumulado de ambos portafolios (para el gráfico), desde el inicio del rango.
export function cumPaths(RT, cfgP, cfgB, base, i0) {
  const i1 = RT.n - 1;
  const P = simulate(RT, baseReturns(RT, base, cfgP.h), cfgP.w, i0, i1, cfgP.rebal);
  const B = simulate(RT, baseReturns(RT, base, cfgB.h), cfgB.w, i0, i1, cfgB.rebal);
  const a = [[RT.dates[i0], 100]], b = [[RT.dates[i0], 100]];
  let vp = 100, vb = 100;
  for (let t = 0; t < P.len; t++) { vp *= 1 + P.rp[t]; vb *= 1 + B.rp[t]; a.push([RT.dates[i0 + 1 + t], vp]); b.push([RT.dates[i0 + 1 + t], vb]); }
  return { p: a, b };
}

// ---------------------------------------------------------------- plantillas de benchmark
// Pesos regionales de MSCI (capitalización): vienen del proceso de Valoración.
function capW(D, withCo = true) {
  const pw = (D.val && D.val.pesos) || {};
  const w = { us: pw.us ?? 0.78, eu: pw.ez ?? 0.086, cn: pw.cn ?? 0.027, em: pw.em ?? 0.108, co: withCo ? (pw.co ?? 0.0002) : 0 };
  const s = Object.values(w).reduce((a, b) => a + b, 0);
  for (const k of Object.keys(w)) w[k] /= s;
  return w;
}
const zero = () => Object.fromEntries(BLOCKS.map((k) => [k, 0]));
// Régimen de inversión de los fondos de pensiones obligatorias (Decreto 2555 de 2010, título 12; límites del texto
// original, por validar contra el compilado vigente): renta variable, exterior y exposición sin cobertura.
export const PENSIONES = {
  conservador: { name: 'Fondo Conservador', rv: [0, 20], ext: 40, sinCob: 10 },
  moderado: { name: 'Fondo Moderado', rv: [20, 45], ext: 60, sinCob: 35 },
  mayor: { name: 'Fondo de Mayor Riesgo', rv: [45, 70], ext: 70, sinCob: 50 }
};
// Plantillas que registran otros módulos (los diversificados de Pensiones Voluntarias, desde Mis PV).
const EXTRA_T = [];
export function addTemplates(list) {
  for (const t of list) {
    if (EXTRA_T.some((x) => x.id === t.id)) continue;
    EXTRA_T.push(t);
    TEMPLATES.splice(TEMPLATES.length - 1, 0, [t.id, t.name]);
  }
}
export function template(D, id) {
  const x = EXTRA_T.find((t) => t.id === id);
  if (x) return { id, name: x.name, w: { ...zero(), ...x.w }, h: x.h, rebal: 'm', note: x.note };
  const w = zero();
  if (id === '6040') {
    const c = capW(D);
    for (const r of ['us', 'eu', 'cn', 'em', 'co']) { w[r + '_rv'] = 60 * c[r]; w[r + '_rf'] = 40 * c[r]; }
    return { id, name: '60/40 global', w, h: 0, rebal: 'm',
      note: '60 % acciones y 40 % bonos, repartidos por región según la capitalización bursátil de MSCI (los mismos pesos para acciones y bonos). Sin cobertura.' };
  }
  const P = PENSIONES[id];
  if (P) {
    const rv = (P.rv[0] + P.rv[1]) / 2, extMid = P.ext / 2, sinCobMid = P.sinCob / 2;
    const c = capW(D, false);
    const rvExt = rv / 2, rvLoc = rv / 2;
    const rfExt = Math.max(0, extMid - rvExt), caja = 3;
    for (const r of ['us', 'eu', 'cn', 'em']) { w[r + '_rv'] = rvExt * c[r]; w[r + '_rf'] = rfExt * c[r]; }
    w.co_rv = rvLoc; w.co_caja = caja; w.co_rf = 100 - rv - rfExt - caja;
    const ext = rvExt + rfExt;
    const h = ext > 0 ? Math.max(0, Math.min(1, 1 - sinCobMid / ext)) : 0;
    return { id, name: P.name + ' (referencia)', w, h, rebal: 'm',
      note: `Renta variable en el punto medio de su límite (${fmtP(rv)}), mitad Colombia y mitad exterior por capitalización; exterior en el punto medio de su límite (${fmtP(extMid)}); exposición sin cobertura en el punto medio (${fmtP(sinCobMid)}), es decir, cobertura de ${fmtP(h * 100)}; 3 % en efectivo y el resto en TES. Límites del Decreto 2555 de 2010 (por validar contra el texto vigente).` };
  }
  return null;
}
const fmtP = (x) => `${(Math.round(x * 10) / 10).toString().replace('.', ',')} %`;
export const TEMPLATES = [['6040', '60/40 global'], ['conservador', 'Pensiones: Conservador'], ['moderado', 'Pensiones: Moderado'], ['mayor', 'Pensiones: Mayor Riesgo'], ['libre', 'Personalizado']];

// ---------------------------------------------------------------- estrés
export function stress(RT, W, h, base) {
  const out = [];
  for (const [cod, e] of Object.entries(RT.estres)) {
    const carry = (e.bloques.co_caja.r || 0) - (e.bloques.usd_caja.r || 0);
    const s = W.reduce((a, b) => a + b, 0) || 1;
    let tot = 0;
    const by = {};
    const missing = [];
    BLOCKS.forEach((k, idx) => {
      const b = e.bloques[k];
      const w = W[idx] / s;
      if (!b || b.r == null) { if (w > 0) missing.push(k); by[k] = 0; return; }
      let x;
      if (base === 'LOC') x = b.r;
      else if (base === 'USD') x = b.r + (b.fx || 0);
      else if (k.startsWith('co_')) x = b.r;
      else if (k === 'usd_caja') x = b.r + e.usdcop;
      else x = b.r + (b.fx || 0) + (1 - h) * e.usdcop + h * carry;
      by[k] = w * Math.expm1(x);
      tot += by[k];
    });
    out.push({ cod, name: e.nombre, from: e.desde, to: e.hasta, tot, by, missing });
  }
  return out;
}

// ---------------------------------------------------------------- álgebra mínima
const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const mv = (M, v) => M.map((row) => dot(row, v));
const qf = (M, v) => dot(v, mv(M, v));
function inv(M) {
  const n = M.length, A = M.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    const d = A[c][c] || 1e-12;
    for (let j = 0; j < 2 * n; j++) A[c][j] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = A[r][c]; if (f) for (let j = 0; j < 2 * n; j++) A[r][j] -= f * A[c][j]; }
  }
  return A.map((r) => r.slice(n));
}

// Covarianza anual de los retornos diarios en la moneda base (ponderación exponencial: vida media de 1 año).
export function covariance(RT, base, h, years = 5, halfLife = YEAR) {
  const R = baseReturns(RT, base, h), n = RT.n, K = BLOCKS.length;
  const i0 = Math.max(1, n - Math.round(years * YEAR));
  const lam = Math.pow(0.5, 1 / halfLife);
  const X = BLOCKS.map((k) => R[k]);
  let sw = 0; const m = new Float64Array(K);
  for (let i = i0; i < n; i++) { const w = Math.pow(lam, n - 1 - i); sw += w; for (let k = 0; k < K; k++) m[k] += w * X[k][i]; }
  for (let k = 0; k < K; k++) m[k] /= sw;
  const S = Array.from({ length: K }, () => new Array(K).fill(0));
  for (let i = i0; i < n; i++) {
    const w = Math.pow(lam, n - 1 - i) / sw;
    for (let a = 0; a < K; a++) { const da = X[a][i] - m[a]; for (let b = a; b < K; b++) S[a][b] += w * da * (X[b][i] - m[b]); }
  }
  for (let a = 0; a < K; a++) for (let b = 0; b < a; b++) S[a][b] = S[b][a];
  // media simple (sin ponderar) para el histórico
  const mean = new Float64Array(K);
  for (let k = 0; k < K; k++) { let s = 0; for (let i = i0; i < n; i++) s += X[k][i]; mean[k] = s / (n - i0); }
  return { S: S.map((r) => r.map((x) => x * YEAR)), meanLog: Array.from(mean, (x) => x * YEAR) };
}

// ---------------------------------------------------------------- rentabilidades esperadas
const INFL = { us: 2.5, eu: 2.0, cn: 1.0, em: 3.5, co: 4.0 };   // inflación de largo plazo supuesta (%)
export function riskFree(RT, base) {
  // Promedio de los últimos 20 días hábiles × 261: la suma de un año de causaciones diarias es la tasa anual.
  const avg = (a) => { let s = 0, c = 0; for (let i = RT.n - 1; i >= RT.n - 20 && i >= 0; i--) { s += a[i]; c++; } return c ? s / c : 0; };
  const ibr = Math.expm1(avg(RT.blocks.co_caja.r) * YEAR), effr = Math.expm1(avg(RT.blocks.usd_caja.r) * YEAR);
  return { cop: ibr, usd: effr, rf: base === 'COP' ? ibr : effr };
}
// A partir de la Valoración: acciones = rentabilidad por utilidad esperada (1/PU adelantado) + inflación de largo plazo;
// bonos = tasa a 10 años actual; efectivo = tasa de hoy. En pesos, lo cubierto suma el diferencial de tasas.
export function valuationMu(D, RT, base, h) {
  const R = D.val && D.val.R;
  const lastV = (s) => (s && s.length ? s[s.length - 1][1] : null);
  const vreg = { us: 'us', eu: 'ez', cn: 'cn', em: 'em', co: 'co' };
  const rf = riskFree(RT, base);
  return BLOCKS.map((k) => {
    const r = regionOf(k), c = classOf(k);
    let mu;
    if (c === 'rv') { const pe = R && R[vreg[r]] && lastV(R[vreg[r]].rv); mu = pe ? 1 / pe + INFL[r] / 100 : null; }
    else if (c === 'rf') { const y = R && R[vreg[r]] && lastV(R[vreg[r]].bono); mu = y != null ? y / 100 : null; }
    else mu = k === 'co_caja' ? rf.cop : rf.usd;
    if (mu == null) return null;
    if (base === 'COP' && FOREIGN.has(k)) mu += h * (rf.cop - rf.usd);
    return mu;
  });
}
// Equilibrio implícito del benchmark (optimización inversa): Π = δ Σ w_b, con δ calibrado para que el benchmark
// tenga un índice de Sharpe de 0,35 (δ = 0,35 / σ_b).
export const SHARPE_EQ = 0.35;
export function equilibriumMu(S, wb, rf) {
  const sb = Math.sqrt(Math.max(1e-10, qf(S, wb)));
  const delta = SHARPE_EQ / sb;
  return mv(S, wb).map((x) => rf + delta * x);
}
// Black-Litterman: vistas absolutas por bloque (q, confianza), τ = 0,05.
export function blackLitterman(S, prior, views, tau = 0.05) {
  const K = S.length;
  const idx = views.map((v) => BLOCKS.indexOf(v.k)).filter((i) => i >= 0);
  if (!idx.length) return prior.slice();
  const tS = S.map((r) => r.map((x) => x * tau));
  const tSi = inv(tS);
  const conf = { alta: 0.25, media: 1, baja: 4 };
  const A = tSi.map((r) => r.slice()), b = mv(tSi, prior);
  views.forEach((v) => {
    const i = BLOCKS.indexOf(v.k);
    if (i < 0) return;
    const om = tS[i][i] * (conf[v.c] || 1);
    A[i][i] += 1 / om; b[i] += v.q / om;
  });
  return mv(inv(A), b).slice(0, K);
}
export function historicalMu(cov) { return cov.meanLog.map((m, i) => m + cov.S[i][i] / 2); }

// ---------------------------------------------------------------- frontera eficiente (sin cortos, suma 100 %)
function projCapped(v, cap) {
  let lo = Math.min(...v) - 1, hi = Math.max(...v);
  for (let it = 0; it < 60; it++) {
    const mid = (lo + hi) / 2;
    const s = v.reduce((a, x, i) => a + Math.min(cap[i], Math.max(0, x - mid)), 0);
    if (s > 1) lo = mid; else hi = mid;
  }
  const t = (lo + hi) / 2;
  return v.map((x, i) => Math.min(cap[i], Math.max(0, x - t)));
}
function maxEig(S) { let v = S.map(() => 1); let l = 1; for (let i = 0; i < 40; i++) { const u = mv(S, v); l = Math.hypot(...u); v = u.map((x) => x / (l || 1)); } return l; }
// Maximiza μ'w − (λ/2)(w − w0)'Σ(w − w0) en el símplex con topes (w0 = 0: frontera total; w0 = benchmark: activa).
export function solve(S, mu, lam, cap, w0 = null, start = null) {
  const K = mu.length, L = maxEig(S);
  let w = start ? start.slice() : projCapped(new Array(K).fill(1 / K), cap);
  const step = 1 / (lam * L + 1e-9);
  for (let it = 0; it < 400; it++) {
    const d = w0 ? w.map((x, i) => x - w0[i]) : w;
    const g = mv(S, d);
    const nw = projCapped(w.map((x, i) => x + step * (mu[i] - lam * g[i])), cap);
    let diff = 0; for (let i = 0; i < K; i++) diff += Math.abs(nw[i] - w[i]);
    w = nw;
    if (diff < 1e-7) break;
  }
  return w;
}
export function stats(S, mu, w, wb = null) {
  const m = dot(mu, w), s = Math.sqrt(Math.max(0, qf(S, w)));
  const out = { mu: m, sd: s };
  if (wb) { const d = w.map((x, i) => x - wb[i]); out.te = Math.sqrt(Math.max(0, qf(S, d))); out.act = dot(mu, d); }
  return out;
}
export function frontier(S, mu, cap, wb = null, active = false) {
  const pts = [];
  let w = null;
  const lams = [];
  for (let i = 0; i <= 36; i++) lams.push(Math.pow(10, 3 - i * 4 / 36));       // de 1.000 a 0,1
  for (const lam of lams) {
    w = solve(S, mu, lam, cap, active ? wb : null, w);
    const st = stats(S, mu, w, wb);
    pts.push({ lam, w: w.slice(), ...st });
  }
  return pts;
}
// Punto de la frontera con el mismo riesgo (total o activo) que el portafolio: bisección sobre λ.
export function toFrontier(S, mu, cap, target, wb = null, active = false) {
  let lo = 0.05, hi = 5000, w = null;
  const risk = (x) => (active ? stats(S, mu, x, wb).te : stats(S, mu, x).sd);
  for (let it = 0; it < 40; it++) {
    const mid = Math.sqrt(lo * hi);
    w = solve(S, mu, mid, cap, active ? wb : null, w);
    if (risk(w) > target) lo = mid; else hi = mid;
  }
  return w;
}

// ---------------------------------------------------------------- nivel de riesgo (escala SRRI)
// Escala SRRI de la regulación europea de fondos (CESR/ESMA 10-673, 2010): volatilidad anual con retornos semanales
// de los últimos 5 años. Decisión de Leonardo (2-dic-2026): cortes fijos con esta escala y riesgo medido siempre en pesos.
// Zonas: Conservador = clases 1-3; Moderado = clase 4 en tercios; Agresivo = clases 5-7. Nueve escalones en total.
export const SRRI_STEPS = [
  { lo: 0, hi: 0.005, zone: 0, sub: 0, cls: 1 }, { lo: 0.005, hi: 0.02, zone: 0, sub: 1, cls: 2 }, { lo: 0.02, hi: 0.05, zone: 0, sub: 2, cls: 3 },
  { lo: 0.05, hi: 0.05 + 0.05 / 3, zone: 1, sub: 0, cls: 4 }, { lo: 0.05 + 0.05 / 3, hi: 0.05 + 0.1 / 3, zone: 1, sub: 1, cls: 4 }, { lo: 0.05 + 0.1 / 3, hi: 0.10, zone: 1, sub: 2, cls: 4 },
  { lo: 0.10, hi: 0.15, zone: 2, sub: 0, cls: 5 }, { lo: 0.15, hi: 0.25, zone: 2, sub: 1, cls: 6 }, { lo: 0.25, hi: 0.40, zone: 2, sub: 2, cls: 7 }
];
export const SRRI_ZONES = ['Conservador', 'Moderado', 'Agresivo'];
export const SRRI_SUBS = ['Bajo', 'Medio', 'Alto'];
export function srriStep(vol) {
  if (vol == null || !isFinite(vol)) return null;
  const i = SRRI_STEPS.findIndex((s) => vol < s.hi);
  const k = i < 0 ? SRRI_STEPS.length - 1 : i, s = SRRI_STEPS[k];
  return { i: k, ...s, label: `${SRRI_ZONES[s.zone]} ${SRRI_SUBS[s.sub]}` };
}
// Covarianza anual de retornos semanales (viernes a viernes, simples) de los últimos 5 años, siempre en pesos,
// con la cobertura h. Es estable: solo cambia cuando entra una semana nueva.
export function weeklyCov(RT, h, years = 5) {
  const R = baseReturns(RT, 'COP', h), K = BLOCKS.length;
  const ends = [];
  for (let i = 0; i < RT.n; i++) {
    const d = new Date(RT.dates[i] + 'T00:00:00Z').getUTCDay(), nx = RT.dates[i + 1] ? new Date(RT.dates[i + 1] + 'T00:00:00Z').getUTCDay() : -1;
    if (nx === -1 || nx <= d) ends.push(i);
  }
  const W = Math.min(ends.length - 1, Math.round(52 * years));
  const X = BLOCKS.map((k) => {
    const a = R[k], out = new Float64Array(W);
    for (let j = 0; j < W; j++) { const e1 = ends[ends.length - W + j], e0 = ends[ends.length - W + j - 1]; let s = 0; for (let i = e0 + 1; i <= e1; i++) s += a[i]; out[j] = Math.expm1(s); }
    return out;
  });
  const m = X.map((x) => x.reduce((s, v) => s + v, 0) / W);
  const S = Array.from({ length: K }, () => new Array(K).fill(0));
  for (let a = 0; a < K; a++) for (let b = a; b < K; b++) { let s = 0; for (let j = 0; j < W; j++) s += (X[a][j] - m[a]) * (X[b][j] - m[b]); S[a][b] = S[b][a] = s / (W - 1) * 52; }
  return { S, weeks: W, from: RT.dates[ends[ends.length - W - 1] + 1] || RT.dates[0], to: RT.dates[ends[ends.length - 1]] };
}
export function volOf(S, w) { return Math.sqrt(Math.max(0, qf(S, w))); }
