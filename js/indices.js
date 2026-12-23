// Instrumentos de la app (v2). Todos se miden con la misma vara:
// - Cada componente se mide cada día como PERCENTIL de sus últimos 5 años (o de la historia disponible,
//   como los spreads ICE de FRED, que solo traen 3 años). En Valoración la ventana se elige: 1, 3, 5 o 10 años.
// - El valor de un instrumento en un día es el promedio de sus componentes, orientados en el mismo sentido.
// - v5.2 (23-dic-2026, decisión de Leonardo): todos los instrumentos muestran SIEMPRE su nivel de hoy. El horizonte
//   elige contra cuándo se compara y cuánta trayectoria se ve: Día = frente a la sesión anterior; Semana = frente a
//   hace 5 sesiones; Mes = frente a hace 21; YTD = frente al cierre del año pasado; Desde = frente a la fecha elegida.
//   Además se guardan el promedio, el mínimo y el máximo del período (rango de la trayectoria).
//
// Instrumentos: Brújula (apetito por riesgo), Tendencia, Valoración y Mapa de riesgos (focos de riesgo).
import * as U from './util.js';
import { zScore } from './model.js';
import { fmtDate } from './charts.js';

const { fmt, fmtSigned } = U;
export const HORIZONS = [['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes'], ['ytd', 'YTD'], ['desde', 'Desde']];
export const SCOPES = [['global', 'Global'], ['us', 'EE.UU.'], ['eu', 'Zona euro'], ['cn', 'China'], ['em', 'EM sin China'], ['latam', 'Latam'], ['asia', 'Asia sin China'], ['colombia', 'Colombia']];
// v5.3: Latam y Asia sin China son subregiones de EM sin China (no entran dos veces en Global).
export const SUB_EM = ['latam', 'asia'];
export const scopeName = (sc) => (SCOPES.find(([v]) => v === sc) || [, 'Global'])[1];
export const YEARS = 5;
export const VAL_YEARS = [1, 3, 5, 10];
export const valYears = (S) => (VAL_YEARS.includes(+S.valYears) ? +S.valYears : YEARS);
export const valFx = (S) => (S.valFx === 'real' ? 'real' : 'nominal');
// Valoración por activo: agregada (los tres tercios) o solo acciones, solo bonos o solo moneda.
export const VAL_PARTS = [['all', 'Agregada'], ['rv', 'Acciones'], ['bono', 'Bonos'], ['fx', 'Moneda']];
export const valPart = (S) => (['rv', 'bono', 'fx'].includes(S.valPart) ? S.valPart : 'all');
const PART_TXT = { rv: 'solo acciones (P/U adelantado)', bono: 'solo bono soberano a 10 años', fx: 'solo moneda frente al dólar' };
const ok = (x) => x != null && isFinite(x);
const cap1 = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const parse = (s) => new Date(`${s}T00:00:00Z`);
export function defaultFrom() { const d = new Date(); d.setMonth(d.getMonth() - 3); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; }
export function normHz(h) { return h === 'ano' ? 'ytd' : HORIZONS.some(([v]) => v === h) ? h : 'dia'; }
export const hzName = (h) => (HORIZONS.find(([v]) => v === h) || [, 'Día'])[1];

// ---------- Memoria de cálculos (las series no cambian entre una pantalla y otra) ----------
const memo = new Map();
function sig(s) { return s && s.length ? `${s.length}|${s[0][0]}|${s[s.length - 1][0]}|${s[s.length - 1][1]}` : 'x'; }
function remember(key, fn) {
  if (memo.has(key)) return memo.get(key);
  if (memo.size > 600) memo.clear();
  const v = fn();
  memo.set(key, v);
  return v;
}

// ---------- Transformaciones ----------
// Desvío frente al promedio del último año (en log): para series con tendencia de largo plazo (dólar, monedas).
function devSeries(s, n = 252) {
  const out = []; let sum = 0;
  for (let i = 0; i < s.length; i++) {
    sum += s[i][1];
    if (i >= n) sum -= s[i - n][1];
    if (i >= n - 1 && s[i][1] > 0) out.push([s[i][0], Math.log(s[i][1] / (sum / n))]);
  }
  return out;
}
// Volatilidad realizada de 21 sesiones, anualizada (%).
function volSeries(s, n = 21) {
  const r = [];
  for (let i = 1; i < s.length; i++) if (s[i][1] > 0 && s[i - 1][1] > 0) r.push([s[i][0], Math.log(s[i][1] / s[i - 1][1])]);
  const out = []; let a = 0, b = 0;
  for (let i = 0; i < r.length; i++) {
    a += r[i][1]; b += r[i][1] * r[i][1];
    if (i >= n) { a -= r[i - n][1]; b -= r[i - n][1] * r[i - n][1]; }
    if (i >= n - 1) { const m = a / n, v = Math.max(0, (b - n * m * m) / (n - 1)); out.push([r[i][0], Math.sqrt(v * 252) * 100]); }
  }
  return out;
}
// Distancia (log) del precio a su media móvil de n sesiones.
function maSeries(s, n) {
  const out = []; let sum = 0;
  for (let i = 0; i < s.length; i++) {
    sum += s[i][1];
    if (i >= n) sum -= s[i - n][1];
    if (i >= n - 1 && s[i][1] > 0) out.push([s[i][0], Math.log(s[i][1] / (sum / n))]);
  }
  return out;
}
function derived(s, tf) {
  if (!s || s.length < 30) return null;
  if (tf === 'level') return s;
  return remember(`${tf}|${sig(s)}`, () => (tf === 'dev' ? devSeries(s) : tf === 'rvol' ? volSeries(s) : tf === 'ma50' ? maSeries(s, 50)
    : tf === 'ma200' ? maSeries(s, 200) : tf === 'mom125' ? maSeries(s, 125) : s));
}
// Demanda de refugio (como en el Fear & Greed de CNN): retorno de 20 sesiones del S&P 500 menos el retorno total
// aproximado del Tesoro a 10 años en el mismo lapso (duración ≈ 8,5 más el cupón devengado), en puntos porcentuales.
// Alto = el mercado prefiere acciones (apetito); bajo = busca la seguridad de los bonos (aversión).
function refugioSeries(spx, y10, n = 20, dur = 8.5) {
  if (!spx || !y10 || spx.length < 300 || y10.length < 300) return null;
  return remember(`ref|${sig(spx)}|${sig(y10)}`, () => {
    const out = [];
    for (let i = n; i < spx.length; i++) {
      const d = spx[i][0], d0 = spx[i - n][0];
      if (!(spx[i][1] > 0) || !(spx[i - n][1] > 0)) continue;
      const a = at(y10, d), b = at(y10, d0);
      if (!a || !b) continue;
      const rb = (-dur * (a[1] - b[1])) / 100 + (b[1] / 100) * ((parse(d) - parse(d0)) / 864e5 / 365);
      out.push([d, (spx[i][1] / spx[i - n][1] - 1 - rb) * 100]);
    }
    return out;
  });
}

// ---------- Percentil móvil (5 años por defecto; árbol de Fenwick sobre rangos) ----------
function pctSeries(s, years = YEARS) {
  return remember(`pct${years}|${sig(s)}`, () => {
    const n = s.length;
    if (n < 30) return [];
    const gap = (parse(s[n - 1][0]) - parse(s[0][0])) / 864e5 / Math.max(1, n - 1);
    const minObs = gap > 3 ? 40 : 200; // semanales vs diarias
    const vals = s.map((p) => p[1]);
    const uniq = Array.from(new Set(vals)).sort((a, b) => a - b);
    const rank = new Map(uniq.map((v, i) => [v, i + 1]));
    const bit = new Float64Array(uniq.length + 1);
    const add = (i, d) => { for (; i < bit.length; i += i & -i) bit[i] += d; };
    const sum = (i) => { let t = 0; for (; i > 0; i -= i & -i) t += bit[i]; return t; };
    const out = new Array(n);
    let lo = 0;
    for (let i = 0; i < n; i++) {
      const r = rank.get(vals[i]);
      add(r, 1);
      const d = s[i][0], cut = `${+d.slice(0, 4) - years}${d.slice(4)}`;
      while (lo < i && s[lo][0] <= cut) { add(rank.get(vals[lo]), -1); lo++; }
      const cnt = i - lo + 1, below = sum(r - 1), eq = sum(r) - below;
      out[i] = [d, cnt >= minObs ? (100 * (below + 0.5 * eq)) / cnt : null, cnt, s[lo][0]];
    }
    return out;
  });
}
// Valor en una fecha: último dato en o antes de esa fecha (como máximo 14 días de rezago).
function at(s, d) {
  if (!s || !s.length) return null;
  const i = U.idxOnOrBefore(s, d);
  if (i < 0) return null;
  if ((parse(d) - parse(s[i][0])) / 864e5 > 14) return null;
  return s[i];
}

// ---------- Calendario de sesiones (días hábiles) ----------
function isWk(d) { const w = parse(d).getUTCDay(); return w > 0 && w < 6; }
function prevWk(d) { let x = parse(d); do { x = new Date(x - 864e5); } while (x.getUTCDay() === 0 || x.getUTCDay() === 6); return iso(x); }
function lastWk(d) { return isWk(d) ? d : prevWk(d); }
export const wkDay = (d) => lastWk(d); // último día hábil en o antes de d
// «Brújula con memoria» (como el Fear & Greed de CNN): el valor diario de hoy frente al de la sesión anterior, hace una
// semana, un mes y un año.
export function memoria(I) {
  if (!I || !I.daily || !I.date) return [];
  const d0 = lastWk(I.date);
  const yr = new Date(parse(d0) - 365 * 864e5);
  const pts = [['Hoy', d0], ['Sesión ant.', prevWk(d0)], ['Hace 1 sem.', backWk(d0, 6)[0]], ['Hace 1 mes', backWk(d0, 22)[0]], ['Hace 1 año', lastWk(iso(yr))]];
  return pts.map(([label, d]) => { let v = null; try { v = I.daily(d).v; } catch (e) { /* sin dato */ } return { label, date: d, v: ok(v) ? v : null }; });
}
function backWk(end, n) { const out = [lastWk(end)]; while (out.length < n) out.unshift(prevWk(out[0])); return out; }
function rangeWk(from, end) {
  const out = []; let x = lastWk(end);
  while (x >= from) { out.unshift(x); x = prevWk(x); if (out.length > 3000) break; }
  return out;
}
// Ventana del horizonte: de la fecha de comparación (base) a hoy. Día: sesión anterior; Semana: hace 5 sesiones;
// Mes: hace 21; YTD: último día hábil del año pasado; Desde: la fecha elegida (o el día hábil anterior).
function windows(h, d0, S) {
  const n = h === 'dia' ? 2 : h === 'semana' ? 6 : h === 'mes' ? 22 : null;
  let cur;
  if (n) cur = backWk(d0, n);
  else {
    const from = h === 'ytd' ? prevWk(`${d0.slice(0, 4)}-01-01`) : lastWk(S.hzFrom || defaultFrom());
    cur = rangeWk(from < d0 ? from : prevWk(d0), d0);
    if (cur.length < 2) cur = backWk(d0, 2);
  }
  return { cur, base: cur[0], from: cur[0], to: cur[cur.length - 1] };
}

// ---------- Valoración: componentes desde el proceso diario de datos ----------
const VAL_REG = { us: 'us', eu: 'ez', cn: 'cn', em: 'em', latam: 'la', asia: 'as', colombia: 'co' };
export const VAL_SUB_NAMES = { la: 'Latinoamérica', as: 'Asia sin China' };
export const VAL_REG_NAMES = { us: 'EE.UU.', ez: 'Zona euro', cn: 'China', em: 'Emergentes sin China', co: 'Colombia' };
function valComps(D, S, r, extra = {}, only = 'all') {
  const R = D.val && D.val.R && D.val.R[r];
  if (!R) return [];
  const yrs = valYears(S), fx = valFx(S) === 'real' ? 'fxr' : 'fxn';
  const mk = (key, part, lab) => {
    const m = R.meta[part], s = R[part];
    if (!m || !s || !s.length) return null;
    return { key: `${key}_${r}`, name: `${lab}: ${m.nombre}`, sn: lab, s, tf: 'level', inv: m.sentido < 0, years: yrs,
      unit: m.unidad, vname: m.nombre, src: m.fuente, building: !!m.en_construccion, obs: m.obs, nObs: m.n_obs, reg: r, part, ...extra };
  };
  return [mk('pe', 'rv', 'Acciones'), mk('bono', 'bono', 'Bono 10 años'), mk('fx', fx, 'Moneda')].filter(Boolean)
    .filter((c) => only === 'all' || (only === 'fx' ? c.part.startsWith('fx') : c.part === only));
}

// v5.3: Asia sin China como canasta de Taiwán, Corea e India (pesos de la ficha MSCI EM Asia ex China, nov-2026).
const AXC_W = { EWT: 44, EWY: 29.3, INDA: 22.4 };
function asiaBasket(td) {
  const ss = Object.keys(AXC_W).map((k) => [k, td && td[k]]).filter(([, x]) => x && x.length > 60);
  if (ss.length < 2) return null;
  return remember(`axc|${ss.map(([k, x]) => k + sig(x)).join('|')}`, () => {
    const maps = ss.map(([k, x]) => [k, new Map(x)]);
    const dates = ss[0][1].map((p) => p[0]).filter((d) => maps.every(([, m]) => m.has(d)));
    const out = [];
    let lvl = 100, prev = null;
    for (const d of dates) {
      if (prev) {
        let num = 0, den = 0;
        for (const [k, m] of maps) { const a = m.get(prev), b = m.get(d); if (a > 0 && b > 0) { num += AXC_W[k] * Math.log(b / a); den += AXC_W[k]; } }
        if (den) lvl *= Math.exp(num / den);
      }
      out.push([d, +lvl.toFixed(4)]);
      prev = d;
    }
    return out;
  });
}

// ---------- Definición de componentes por instrumento y región ----------
// tf: level | dev | rvol | ma (tendencia: promedio de MM50 y MM200). inv: true = se invierte el percentil.
function compDefs(D, S, scope, kind, only = 'all') {
  const f = D.fred || {}, td = D.tdHist || {}, yh = D.yfHist || {}, trm = D.trm;
  const C = (key, name, s, tf, inv = false, extra = {}) => ({ key, name, s, tf, inv, ...extra });
  if (kind === 'apetito') {
    // Percentil alto = más aversión; la Brújula es 100 − promedio.
    const vix = C('vix', 'Volatilidad implícita (VIX)', f.VIXCLS, 'level');
    // v5.2: dos componentes del mercado accionario (Global y EE.UU.). Alto = apetito, por eso se invierten.
    const eqComps = [C('mom', 'Impulso del S&P 500 (frente a su media de 125 días)', f.SP500, 'mom125', true, { sn: 'Impulso S&P 500' }),
      C('refugio', 'Acciones frente a bonos (20 días)', refugioSeries(f.SP500, f.DGS10), 'level', true, { sn: 'Acciones vs. bonos' })];
    switch (scope) {
      case 'us': return [vix, C('baa', 'Crédito corporativo (Baa)', f.BAA10Y, 'level'), C('hy', 'Crédito high yield', f.BAMLH0A0HYM2, 'level', false, { short: true }), ...eqComps];
      case 'eu': return [C('ezuvol', 'Volatilidad Europa (EZU, 21 días)', td.EZU, 'rvol'), C('euhy', 'High yield en euros', f.BAMLHE00EHYIOAS, 'level', false, { short: true }),
        C('eur', 'Euro débil frente al dólar', f.DEXUSEU, 'dev', true), { ...vix, name: 'VIX (contagio global)' }];
      case 'cn': return [C('mchivol', 'Volatilidad China (MCHI, 21 días)', td.MCHI, 'rvol'), C('asia', 'Crédito corporativo Asia', f.BAMLEMRACRPIASIAOAS, 'level', false, { short: true }),
        C('cny', 'Yuan débil frente al dólar', f.DEXCHUS, 'dev')];
      // Emergentes sin China (China tiene su propia región).
      case 'em': return [C('emxcvol', 'Volatilidad EM sin China (EMXC, 21 días)', td.EMXC, 'rvol'), C('emhy', 'Crédito emergente (HY)', f.BAMLEMHBHYCRPIOAS, 'level', false, { short: true }),
        C('emxfx', 'Monedas EM sin China débiles', D.val && D.val.R.em && D.val.R.em.fxn, 'dev', true)];
      // v5.3: subregiones de EM sin China
      case 'latam': return [C('ilfvol', 'Volatilidad Latinoamérica (ILF, 21 días)', td.ILF, 'rvol'), C('lacorp', 'Crédito corporativo Latinoamérica', f.BAMLEMRLCRPILAOAS, 'level', false, { short: true }),
        C('lafx', 'Monedas de Latinoamérica débiles', D.val && D.val.R.la && D.val.R.la.fxn, 'dev', true)];
      case 'asia': return [C('axcvol', 'Volatilidad Asia sin China (Taiwán, Corea, India; 21 días)', asiaBasket(td), 'rvol'), C('asia', 'Crédito corporativo Asia', f.BAMLEMRACRPIASIAOAS, 'level', false, { short: true }),
        C('asfx', 'Monedas de Asia sin China débiles', D.val && D.val.R.as && D.val.R.as.fxn, 'dev', true)];
      case 'colombia': return [C('copvol', 'Volatilidad del peso (21 días)', trm, 'rvol'), C('copdev', 'Peso débil (frente a su promedio de 1 año)', trm, 'dev'),
        C('emhy', 'Crédito emergente (HY)', f.BAMLEMHBHYCRPIOAS, 'level', false, { short: true }), C('colovol', 'Volatilidad acciones (COLO, 21 días)', td.COLO, 'rvol')];
      default: return [vix, C('baa', 'Crédito corporativo (Baa)', f.BAA10Y, 'level'), C('emhy', 'Crédito emergente (HY)', f.BAMLEMHBHYCRPIOAS, 'level', false, { short: true }),
        C('usd', 'Dólar como refugio', f.DTWEXBGS, 'dev'), ...eqComps];
    }
  }
  if (kind === 'tendencia') {
    // Percentil alto = precio más estirado al alza frente a sus medias de 50 y 200 días.
    const T = (key, name, s, inv = false) => C(key, name, s, 'ma', inv);
    switch (scope) {
      case 'us': return [T('spx', 'S&P 500', f.SP500), T('ndx', 'Nasdaq 100', f.NASDAQ100)];
      case 'eu': return [T('sx5e', 'Euro Stoxx 50', yh['^STOXX50E']), T('ezu', 'Eurozona en dólares (EZU)', td.EZU)];
      case 'cn': return [T('mchi', 'China (MCHI)', td.MCHI), T('hsi', 'Hang Seng', yh['^HSI'])];
      case 'em': return [T('emxc', 'Emergentes sin China (EMXC)', td.EMXC), T('ilf', 'Latinoamérica (ILF)', td.ILF)];
      case 'latam': return [T('ilf', 'Latinoamérica (ILF)', td.ILF), T('lafx', 'Monedas de Latinoamérica', D.val && D.val.R.la && D.val.R.la.fxn)];
      case 'asia': return [T('axc', 'Asia sin China (Taiwán, Corea, India)', asiaBasket(td)), T('ewt', 'Taiwán (EWT)', td.EWT), T('ewy', 'Corea (EWY)', td.EWY), T('inda', 'India (INDA)', td.INDA)];
      case 'colombia': return [T('colo', 'Acciones (COLO)', td.COLO), T('cop', 'Peso colombiano', trm, true)];
      default: return [T('spx', 'S&P 500', f.SP500), T('ndx', 'Nasdaq 100', f.NASDAQ100), T('sx5e', 'Euro Stoxx 50', yh['^STOXX50E']),
        T('n225', 'Nikkei 225', f.NIKKEI225), T('eem', 'Emergentes (EEM)', td.EEM)];
    }
  }
  if (kind === 'valoracion') {
    // Puntaje alto = más caro. Tres tercios por región: acciones (P/U), bono 10 años (tasa baja = caro) y moneda
    // frente al dólar (fuerte = cara). Global = promedio de las regiones ponderado por capitalización (MSCI).
    if (scope === 'global') {
      const P = (D.val && D.val.pesos) || {};
      return Object.keys(VAL_REG_NAMES).flatMap((r) => valComps(D, S, r, { grp: r, w: +P[r] || 0 }, only));
    }
    return valComps(D, S, VAL_REG[scope] || 'us', {}, only);
  }
  // Mapa de riesgos: focos, percentil alto = más riesgo.
  const focos = [C('tasas', 'Tasas largas (UST 10 años)', f.DGS10, 'level', false, { sn: 'Tasas 10A' }),
    C('curva', 'Curva 2-10 aplanada o invertida', f.T10Y2Y, 'level', true, { sn: 'Curva' }),
    C('infl', 'Inflación esperada a 10 años', f.T10YIE, 'level', false, { sn: 'Inflación' }),
    C('estres', 'Estrés financiero (St. Louis)', f.STLFSI4, 'level', false, { sn: 'Estrés' }),
    C('brent', 'Petróleo (Brent)', f.DCOILBRENTEU, 'level', false, { sn: 'Brent' }),
    C('emfx', 'Monedas emergentes débiles', f.DTWEXEMEGS, 'dev', false, { sn: 'Monedas EM' })];
  if (scope === 'colombia') focos.push(C('cop', 'Peso colombiano débil', trm, 'dev', false, { sn: 'Peso' }));
  if (scope === 'colombia' && D.val && D.val.T && D.val.T.slope) focos.push(C('tescurva', 'Curva de TES 10-1 años empinada (prima de riesgo)', D.val.T.slope, 'level', false, { sn: 'Curva TES' }));
  if (scope === 'latam' && D.val && D.val.R.la) focos.push(C('lafx', 'Monedas de Latinoamérica débiles', D.val.R.la.fxn, 'dev', true, { sn: 'Monedas Latam' }));
  if (scope === 'asia' && D.val && D.val.R.as) focos.push(C('asfx', 'Monedas de Asia sin China débiles', D.val.R.as.fxn, 'dev', true, { sn: 'Monedas Asia' }));
  return focos;
}

// Percentil de un componente en una fecha (orientado: inv = 100 − percentil). Devuelve {p, raw}.
function compAt(c, d, M) {
  if (c.tf === 'manual') {
    const pe = c.pe === 'col' ? [M.peCol, M.peColMean, M.peColSd] : [M.peSpx, M.peSpxMean, M.peSpxSd];
    const z = zScore(pe[0], pe[1], pe[2]);
    return z == null ? null : { p: z, raw: +pe[0], manual: true, ref: +pe[1] };
  }
  if (c.building) {
    // Serie que se empezó a construir hace poco (P/U del COLCAP): se muestra el dato, pero no entra al puntaje
    // hasta tener historia suficiente para un percentil.
    const raw = at(c.s, d);
    const x = c.s.length >= 30 ? at(pctSeries(c.s, c.years || YEARS), d) : null;
    if (x && ok(x[1])) return { p: c.inv ? 100 - x[1] : x[1], pct: x[1], raw: raw && raw[1], since: x[3], date: x[0] };
    return raw ? { p: null, pct: null, raw: raw[1], date: raw[0], building: true, n: c.s.length, since: c.s[0][0] } : null;
  }
  if (!c.s || c.s.length < 30) return null;
  if (c.tf === 'ma') {
    const a = pctSeries(derived(c.s, 'ma50')), b = pctSeries(derived(c.s, 'ma200'));
    const x = at(a, d), y = at(b, d), raw = at(c.s, d);
    const ps = [x && x[1], y && y[1]].filter(ok);
    if (!ps.length) return null;
    const m = ps.reduce((s, v) => s + v, 0) / ps.length;
    const d50 = at(derived(c.s, 'ma50'), d), d200 = at(derived(c.s, 'ma200'), d);
    return { p: c.inv ? 100 - m : m, raw: raw && raw[1], d50: d50 && d50[1], d200: d200 && d200[1], since: (y || x)[3], date: (y || x)[0] };
  }
  const ser = derived(c.s, c.tf);
  if (!ser) return null;
  const x = at(pctSeries(ser, c.years || YEARS), d);
  if (!x || !ok(x[1])) return null;
  const raw = at(ser, d);
  return { p: c.inv ? 100 - x[1] : x[1], pct: x[1], raw: raw && raw[1], since: x[3], date: x[0] };
}

// ---------- Cálculo de un instrumento en un horizonte ----------
const ZONES = {
  apetito: ['Aversión extrema', 'Aversión al riesgo', 'Neutral', 'Apetito por riesgo', 'Euforia'],
  tendencia: ['Bajista fuerte', 'Bajista', 'Lateral', 'Alcista', 'Alcista fuerte'],
  valoracion: ['Muy barata', 'Barata', 'Neutral', 'Exigente', 'Muy exigente'],
  riesgo: ['Muy bajo', 'Bajo', 'Medio', 'Alto', 'Muy alto']
};
export const zoneFor = (kind, x) => (ok(x) ? ZONES[kind][Math.min(4, Math.max(0, Math.floor(x / 20)))] : 'Sin datos');
export const zIdx = (x) => (ok(x) ? Math.min(4, Math.max(0, Math.floor(x / 20))) : null);
const NAMES = { apetito: 'Apetito por riesgo', tendencia: 'Tendencia', valoracion: 'Valoración', riesgo: 'Mapa de riesgos' };

function evalDate(D, comps) {
  let last = null;
  for (const c of comps) if (c.s && c.s.length) { const d = c.s[c.s.length - 1][0]; if (!last || d > last) last = d; }
  if (D.liveDate && (!last || D.liveDate > last)) last = D.liveDate;
  return last ? lastWk(last) : null;
}
const meanOf = (xs) => { const v = xs.filter(ok); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
// Pesos de la Brújula (apetito por riesgo) por región: los elige el usuario; por defecto, iguales.
// Se guardan en S.bruW[scope][clave] como números relativos; aquí se devuelven normalizados (suman 1).
export function bruWeights(S, scope, keys) {
  const raw = (S.bruW && S.bruW[scope]) || {};
  const w = keys.map((k) => (ok(+raw[k]) && +raw[k] >= 0 ? +raw[k] : 1));
  const t = w.reduce((a, b) => a + b, 0);
  return t > 0 ? w.map((x) => x / t) : keys.map(() => 1 / keys.length);
}
const wmeanOf = (xs, w) => { let n = 0, d = 0; xs.forEach((x, i) => { if (ok(x) && w[i] > 0) { n += w[i] * x; d += w[i]; } }); return d ? n / d : null; };

function instrument(D, S, scope, kind, only = 'all') {
  const comps = compDefs(D, S, scope, kind, only).filter((c) => c.tf === 'manual' || (c.s && (c.s.length >= 30 || c.building)));
  const grouped = comps.some((c) => c.grp);
  const groups = grouped ? Array.from(new Set(comps.map((c) => c.grp))) : [];
  const d0 = evalDate(D, comps);
  if (!d0 || !comps.length) return null;
  const M = S.manual || {};
  const BW = kind === 'apetito' && !grouped ? bruWeights(S, scope, comps.map((c) => c.key)) : null;
  // Valor diario del instrumento (Apetito = 100 − aversión promedio, ponderada con los pesos elegidos).
  const dayCache = new Map();
  const daily = (d) => {
    if (dayCache.has(d)) return dayCache.get(d);
    const vals = comps.map((c) => compAt(c, d, M));
    let m, gv = null;
    if (grouped) {
      // Promedio de cada región y luego promedio ponderado por capitalización.
      gv = {};
      let num = 0, den = 0;
      for (const g of groups) {
        const xs = comps.map((c, i) => (c.grp === g ? vals[i] && vals[i].p : null));
        const gm = meanOf(xs);
        gv[g] = gm;
        const w = comps.find((c) => c.grp === g).w || 0;
        if (gm != null && w > 0) { num += w * gm; den += w; }
      }
      m = den ? num / den : null;
    } else m = BW ? wmeanOf(vals.map((v) => v && v.p), BW) : meanOf(vals.map((v) => v && v.p));
    const v = m == null ? null : kind === 'apetito' ? 100 - m : m;
    const r = { v, vals, gv };
    dayCache.set(d, r);
    return r;
  };
  const byH = {};
  for (const [h] of HORIZONS) {
    const w = windows(h, d0, S);
    // Nivel de hoy y nivel en la fecha de comparación; además promedio, mínimo y máximo del período.
    const path = w.cur.map((d) => daily(d).v).filter(ok);
    const cur = daily(w.to).v, prev = daily(w.base).v;
    const avg = meanOf(path), lo = path.length ? Math.min(...path) : null, hi = path.length ? Math.max(...path) : null;
    // Componentes promediados en la ventana (orientados como el instrumento).
    const cvals = grouped ? groups.map((g) => {
      // Global: una fila por región (su puntaje y sus tres partes de hoy).
      const dt = daily(w.to), db = daily(w.base), wt = comps.find((c) => c.grp === g).w || 0;
      const parts = comps.map((c, i) => (c.grp === g ? { sn: c.sn, p: dt.vals[i] && dt.vals[i].p, pct: dt.vals[i] && dt.vals[i].pct, raw: dt.vals[i] && dt.vals[i].raw,
        building: !!(dt.vals[i] && dt.vals[i].building), unit: c.unit, vname: c.vname } : null)).filter(Boolean);
      return { key: 'g_' + g, name: `${VAL_REG_NAMES[g]} · peso ${wt >= 0.01 ? fmt(wt * 100, 1) : fmt(wt * 100, 2)}%`, sn: VAL_REG_NAMES[g], tf: 'grp', grp: g, w: wt,
        v: dt.gv[g], prev: db.gv[g], now: { p: dt.gv[g], parts } };
    }) : comps.map((c, i) => {
      const now = daily(w.to).vals[i], base = daily(w.base).vals[i];
      return { key: c.key, name: c.name, sn: c.sn || c.name, tf: c.tf, short: c.short, v: now && now.p, prev: base && base.p, now, inv: c.inv, w: BW ? BW[i] : null,
        years: c.years, unit: c.unit, vname: c.vname, src: c.src, building: c.building, obs: c.obs, nObs: c.nObs, reg: c.reg, part: c.part };
    });
    byH[h] = { value: cur, prev, delta: ok(cur) && ok(prev) ? cur - prev : null, avg, lo, hi, from: w.from, to: w.to, n: w.cur.length, comps: cvals, w };
  }
  const vy = valYears(S);
  const note = kind === 'valoracion' ? `${only !== 'all' ? cap1(PART_TXT[only]) + ' · ' : ''}Percentil de ${vy} ${vy === 1 ? 'año' : 'años'}${only === 'all' || only === 'fx' ? ` · moneda ${valFx(S)}` : ''}${scope === 'global' ? ' · regiones ponderadas por capitalización bursátil (MSCI)' : ''}.`
    : kind === 'riesgo' && scope !== 'colombia' ? 'Focos globales (los mismos para todas las regiones).' : '';
  return { kind, name: NAMES[kind], part: only, scope, scopeName: scopeName(scope), date: d0, live: !!(D.liveDate && d0 === lastWk(D.liveDate)), byH, daily, comps, note, grouped };
}

// Serie para el gráfico del horizonte: Día y Semana muestran el último mes; Mes, tres meses; YTD y Desde, el período.
export function seriesFor(I, h, S) {
  if (!I) return [];
  const H = I.byH[h];
  const dates = h === 'dia' ? backWk(I.date, 21) : h === 'semana' ? backWk(I.date, 42) : h === 'mes' ? backWk(I.date, 63) : H.w.cur;
  const step = Math.max(1, Math.floor(dates.length / 160));
  const out = [];
  for (let i = 0; i < dates.length; i += step) { const v = I.daily(dates[i]).v; if (ok(v)) out.push([dates[i], v]); }
  const last = I.daily(dates[dates.length - 1]).v;
  if (ok(last) && (!out.length || out[out.length - 1][0] !== dates[dates.length - 1])) out.push([dates[dates.length - 1], last]);
  return out;
}

// Todo lo que muestra la app para una región: los cuatro instrumentos.
export function allInstruments(D, S, scope) {
  const out = {};
  for (const k of ['apetito', 'tendencia', 'valoracion', 'riesgo']) {
    try { out[k] = instrument(D, S, scope, k); } catch (e) { console.error(e); out[k] = null; }
  }
  // Lo que muestran las tarjetas de Valoración: la agregada o la del activo elegido. La lectura usa siempre la agregada.
  const vp = valPart(S);
  if (vp === 'all') out.valView = out.valoracion;
  else { try { out.valView = instrument(D, S, scope, 'valoracion', vp); } catch (e) { console.error(e); out.valView = null; } }
  return out;
}

// Vista de un instrumento en el horizonte elegido (lo que consumen las pantallas y la lectura).
export function view(I, h) {
  if (!I) return null;
  const H = I.byH[h] || I.byH.dia;
  const kind = I.kind;
  return {
    kind, name: I.name, scope: I.scope, scopeName: I.scopeName, horizon: h, date: I.date, live: I.live, note: I.note,
    value: H.value, zone: zoneFor(kind === 'riesgo' ? 'riesgo' : kind, H.value), delta: H.delta, prev: H.prev, from: H.from, to: H.to, n: H.n,
    avg: H.avg, lo: H.lo, hi: H.hi,
    comps: H.comps.map((c) => {
      const flip = kind === 'apetito';
      const sc = (x) => (x == null ? null : flip ? 100 - x : x);
      const pctNow = c.now && c.now.pct != null ? c.now.pct : null; // percentil del indicador tal cual
      return { ...c, score: sc(c.v), scorePrev: sc(c.prev), scoreNow: c.now ? sc(c.now.p) : null, pctNow, d: c.v != null && c.prev != null ? (flip ? -(c.v - c.prev) : c.v - c.prev) : null };
    }),
    byH: Object.fromEntries(HORIZONS.map(([k]) => [k, I.byH[k] ? I.byH[k].value : null]))
  };
}

// Tono de estado para el nivel de riesgo (0–100): bajo, medio, alto, muy alto.
export const riskTone = (x) => (!ok(x) ? 'neu' : x < 40 ? 'good' : x < 60 ? 'warn' : x < 80 ? 'serious' : 'critical');
// Cuadrante de un foco en el Mapa de riesgos: nivel (horizonte) frente a su cambio.
export function focoState(c) {
  const v = c.score, d = c.d;
  if (!ok(v)) return { key: 'na', label: 'Sin dato', tone: 'neu' };
  const flat = !ok(d) || Math.abs(d) < 1;
  if (v >= 50) {
    if (flat) return { key: 'alto', label: 'Alto', tone: v >= 80 ? 'serious' : 'warn' };
    return d > 0 ? { key: 'alerta', label: 'Alerta', tone: v >= 80 ? 'critical' : 'serious' } : { key: 'alivio', label: 'Alivio', tone: 'warn' };
  }
  if (flat) return { key: 'calma', label: 'Bajo', tone: 'good' };
  return d > 0 ? { key: 'vigilar', label: 'Vigilar', tone: 'warn' } : { key: 'calma', label: 'Calma', tone: 'good' };
}

// Texto del período para notas y deltas.
export function perText(h, V) {
  if (h === 'dia') return { now: 'hoy', cmp: 'frente a la sesión anterior', short: 'vs. ayer' };
  if (h === 'semana') return { now: 'hoy', cmp: 'frente a hace una semana (5 sesiones)', short: 'vs. hace 1 semana' };
  if (h === 'mes') return { now: 'hoy', cmp: 'frente a hace un mes (21 sesiones)', short: 'vs. hace 1 mes' };
  if (h === 'ytd') return { now: 'hoy', cmp: 'frente al cierre del año pasado', short: 'en el año' };
  const f = V && V.from ? fmtDate(V.from, 'short') : 'la fecha elegida';
  return { now: 'hoy', cmp: `frente al ${f}`, short: `vs. ${f}` };
}

// Detalle de un componente para hojas y listas.
const fmtVal = (c, v) => {
  if (!ok(v)) return '—';
  if (c.unit === 'x') return `${fmt(v, 1)}x`;
  if (c.unit === '%') return `${fmt(v, 2)}%`;
  const n = c.vname || '';
  return n.startsWith('USD/COP') ? fmt(v, 0) : n.startsWith('EUR/USD') ? fmt(v, 4) : n.startsWith('USD/CNY') ? fmt(v, 3) : fmt(v, 1);
};
export { fmtVal };
export function compSub(c, kind) {
  const n = c.now;
  if (!n) return 'Sin dato';
  if (c.tf === 'grp') {
    const ps = n.parts || [];
    // Un solo activo elegido: su nivel y su percentil (o el aviso de historia en construcción).
    if (ps.length === 1) { const x = ps[0]; return `${fmtVal(x, x.raw)}${ok(x.pct) ? ` · pctl. ${fmt(x.pct, 0)}` : x.building ? ' · historia en construcción' : ''}`; }
    return ps.map((x) => `${x.sn === 'Bono 10 años' ? 'Bono' : x.sn} ${ok(x.p) ? fmt(x.p, 0) : '—'}`).join(' · ');
  }
  if (c.tf === 'manual') return `${fmt(n.raw, 1)}x frente a ${fmt(n.ref, 1)}x de referencia (manual)`;
  if (n.building) return `${fmtVal(c, n.raw)} · historia en construcción desde el ${fmtDate(n.since, 'short')} (${n.n} ${n.n === 1 ? 'dato' : 'datos'}); entra al puntaje con un año de historia`;
  if (c.tf === 'ma') return `${n.d50 == null ? '—' : fmtSigned(n.d50 * 100, 1) + '% vs. MM50'} · ${n.d200 == null ? '—' : fmtSigned(n.d200 * 100, 1) + '% vs. MM200'}`;
  const W = c.years || YEARS;
  const yrs = n.since && n.date ? (parse(n.date) - parse(n.since)) / 3.156e10 : null;
  const p = ok(n.pct) ? ` · pctl. ${fmt(n.pct, 0)}` : '';
  const ventana = yrs != null && isFinite(yrs) && yrs < W - 0.4 ? ` (historia de ${fmt(Math.max(0.5, yrs), yrs < 2 ? 1 : 0)} años)` : '';
  if (c.part) return `${fmtVal(c, n.raw)}${p}${ventana}`;
  if (c.tf === 'dev') return `${fmtSigned(n.raw * 100, 1)}% vs. su promedio de 1 año${p}${ventana}`;
  if (c.tf === 'rvol') return `${fmt(n.raw, 1)}% anualizada${p}${ventana}`;
  if (c.tf === 'mom125') return `${fmtSigned(n.raw * 100, 1)}% vs. su media de 125 días${p}${ventana}`;
  if (c.key === 'refugio') return `${String(fmtSigned(n.raw, 1)).replace(/^-/, '−')} pp a favor de las ${n.raw >= 0 ? 'acciones' : 'bonos'} en 20 días${p}${ventana}`;
  const raw = c.key === 'vix' || c.key === 'vxeem' ? fmt(n.raw, 1)
    : ['baa', 'hy', 'emhy', 'euhy', 'asia'].includes(c.key) ? `${fmt(n.raw * 100, 0)} pb`
      : ['tasas', 'infl', 'real'].includes(c.key) ? `${fmt(n.raw, 2)}%`
        : c.key === 'curva' ? `${fmt(n.raw * 100, 0)} pb`
          : c.key === 'brent' ? `US$${fmt(n.raw, 2)}`
            : c.key === 'copval' ? fmt(n.raw, 0) : fmt(n.raw, 2);
  return `${String(raw).replace(/^-/, '−')}${p}${ventana}`;
}
