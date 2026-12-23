// Modelo: cotizaciones derivadas, índice Brújula, pilares, rosa de riesgos y mapa de regiones (la lectura está en lectura.js).
import { INSTRUMENTS, CLASSES, REGIONS, RISK_DIMS, WEIGHTS } from './config.js';
import * as U from './util.js';

const { fmt, fmtSigned } = U;
const byId = Object.fromEntries(INSTRUMENTS.map((i) => [i.id, i]));
export const inst = (id) => byId[id];
const isRateUnit = (it) => it.unit === 'rate' || it.unit === 'spread';

// Series del proceso de Valoración (GitHub): TES 10A, tasa BanRep y canasta de monedas EM sin China.
export function valSeries(D, k) {
  const V = D.val;
  if (!V) return null;
  if (k === 'tes') return (V.R.co && V.R.co.bono) || null;
  // v5.3: curva de TES e inflación implícita
  if (k === 'tes1' || k === 'tes5') return (V.T && V.T.tes[k.slice(3)]) || null;
  if (k === 'be10' || k === 'be5') return (V.T && V.T.be[k.slice(2)]) || null;
  if (k === 'tpm') return (V.extra && V.extra.tpm) || null;
  if (k === 'emfx') return (V.R.em && V.R.em.fxn) || null;
  return null;
}
export function histOf(D, it) {
  if (!it || !it.hist) return null;
  if (it.hist.val) return valSeries(D, it.hist.val);
  if (it.hist.fred) return D.fred[it.hist.fred] || null;
  if (it.hist.td) return D.tdHist[it.hist.td] || null;
  if (it.hist.trm) return D.trm || null;
  if (it.hist.yf) return (D.yfHist && D.yfHist[it.hist.yf]) || null;
  return null;
}
// Serie para rentabilidades: usa la alternativa de FRED si falta la historia del ETF.
export function retSeries(D, it) {
  return histOf(D, it) || (it && it.alt && it.alt.fred ? D.fred[it.alt.fred] : null) || null;
}
function liveOf(D, it) {
  if (!it.live) return null;
  if (it.live.fh) return D.fh[it.live.fh] || null;
  if (it.live.td) return D.tdq[it.live.td] || null;
  return null;
}

// ---------- Sesiones: índice en horario, futuro o preapertura fuera de él ----------
const inP = (p, now) => !!(p && now >= p[0] && now < p[1]);
// ¿Está abierta la bolsa de Nueva York? Usa el horario que reporta Yahoo para el S&P 500; si falta,
// el reloj de Nueva York (lunes a viernes, 9:30–16:00; no considera feriados).
export function usOpen(D, now = Date.now()) {
  const g = D.yf && D.yf['^GSPC'];
  if (g && g.reg && now - g.fetched < 36 * 3600e3 && now < g.reg[1] + 12 * 3600e3) return inP(g.reg, now);
  const ny = new Date(new Date(now).toLocaleString('en-US', { timeZone: 'America/New_York' }));
  const wd = ny.getDay(), m = ny.getHours() * 60 + ny.getMinutes();
  return wd >= 1 && wd <= 5 && m >= 570 && m < 960;
}
const dayLabel = (t) => {
  if (!t) return '';
  const d = new Date(t);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return 'hoy';
  return ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'][d.getDay()] + ' ' + d.getDate();
};
// Movimiento "de hoy" de un instrumento con datos intradía: { v, chg, t, src, label }.
// src: 'live' (sesión abierta), 'fut' (futuro), 'pre' (preapertura de ETF), 'close' (último cierre).
export function liveMove(D, it, now = Date.now()) {
  const y = it.yf, Y = D.yf || {};
  if (y && y.fut) {
    const cash = Y[y.cash], fut = Y[y.fut];
    if (cash && isFinite(cash.price) && inP(cash.reg, now)) return { v: cash.price, chg: cash.pct, t: cash.t, src: 'live', label: 'En vivo' };
    if (fut && isFinite(fut.price) && isFinite(fut.pct)) {
      const fresh = now - fut.t < 3 * 3600e3;
      return { v: fut.price, chg: fut.pct, t: fut.t, src: 'fut', label: fresh ? 'Futuro' : `Futuro · ${dayLabel(fut.t)}` };
    }
    if (cash && isFinite(cash.price)) return { v: cash.price, chg: cash.pct, t: cash.t, src: 'close', label: `Cierre ${dayLabel(cash.t)}` };
  }
  if (y && y.cash) {
    const x = Y[y.cash];
    if (x && isFinite(x.price)) {
      const open = inP(x.reg, now);
      return { v: x.price, chg: x.pct, t: x.t, src: open ? 'live' : 'close', label: open ? 'En vivo' : `Cierre ${dayLabel(x.t)}` };
    }
  }
  if (y && y.etf) {
    const x = Y[y.etf];
    const lq = liveOf(D, it);
    if (!usOpen(D, now)) {
      // Preapertura: último precio negociado desde las 4:00 de Nueva York frente al cierre anterior.
      if (x && x.ext && inP(x.pre, now) && x.ext.t >= x.pre[0] && isFinite(x.price) && x.price > 0) {
        return { v: x.ext.p, chg: (x.ext.p / x.price - 1) * 100, t: x.ext.t, src: 'pre', label: 'Preapertura' };
      }
      // Sin preapertura: variación del futuro del subyacente (oro, cobre) aplicada al último cierre del ETF.
      const p = y.proxy && Y[y.proxy];
      const base = lq && isFinite(lq.v) ? lq.v : (x && isFinite(x.price) ? x.price : null);
      if (p && isFinite(p.pct) && p.t && now - p.t < 12 * 3600e3 && base) {
        return { v: base * (1 + p.pct / 100), chg: p.pct, t: p.t, src: 'est', label: 'Estimado (futuro)' };
      }
      if (lq && isFinite(lq.v)) return { v: lq.v, chg: lq.chg, t: lq.t, src: 'close', label: `Cierre ${dayLabel(lq.t)}` };
      if (x && isFinite(x.price)) return { v: x.price, chg: x.pct, t: x.t, src: 'close', label: `Cierre ${dayLabel(x.t)}` };
    }
    if (lq && isFinite(lq.v)) return { v: lq.v, chg: lq.chg, t: lq.t, src: 'live', label: 'En vivo' };
    if (x && isFinite(x.price)) return { v: x.price, chg: x.pct, t: x.t, src: 'live', label: 'En vivo' };
  }
  return null;
}

function valueText(it, v) {
  if (v == null || !isFinite(v)) return '—';
  if (it.unit === 'rate') return fmt(v, 2) + '%';
  if (it.unit === 'spread') return fmt(v * 100, 0) + ' pb';
  return fmt(v, it.dec != null ? it.dec : 2);
}
function trendLabel(it, s) {
  if (!s || s.length < 70) return '';
  if (isRateUnit(it)) {
    const d = U.diffSince(s, 90);
    if (d == null) return '';
    if (it.unit === 'spread' && !it.goodDown) return d > 0.15 ? 'Se empina' : d < -0.15 ? 'Se aplana' : 'Estable';
    return d > 0.15 ? (it.unit === 'spread' ? 'Se amplía' : 'Tasa al alza') : d < -0.15 ? (it.unit === 'spread' ? 'Se cierra' : 'Tasa a la baja') : 'Estable';
  }
  if (s.length < 200) return '';
  const dist = U.valAt(s) / U.sma(s, 200) - 1;
  return dist > 0.03 ? 'Alcista' : dist < -0.03 ? 'Bajista' : 'Lateral';
}

export function quote(D, S, id) {
  const it = byId[id];
  if (!it) return null;
  const s = histOf(D, it);
  const rs = retSeries(D, it);
  let value = null, chg = null, live = false, asOf = null, manual = false, src = null, srcLabel = '';
  if (it.manual) { value = +S.manual[it.manual]; asOf = S.manual.updated; manual = true; }
  const mv = it.yf ? liveMove(D, it) : null;
  const lq = mv ? null : liveOf(D, it);
  if (mv && isFinite(mv.v)) { value = mv.v; chg = isFinite(mv.chg) ? mv.chg : null; live = mv.src === 'live' || mv.src === 'fut' || mv.src === 'pre'; asOf = mv.t; src = mv.src; srcLabel = mv.label; }
  else if (lq && isFinite(lq.v)) {
    value = lq.v; chg = isFinite(lq.chg) ? lq.chg : null; asOf = lq.t;
    // Un ETF de EE.UU. con la bolsa cerrada muestra el cierre de su última sesión, no "hoy".
    if (it.live.fh && !usOpen(D)) { live = false; src = 'close'; srcLabel = `Cierre ${dayLabel(lq.t)}`; }
    else { live = true; src = 'live'; srcLabel = 'En vivo'; }
  }
  else if (s && s.length) {
    value = U.valAt(s);
    if (s.liveAt) { live = true; src = s.liveKind === 'est' ? 'est' : 'live'; srcLabel = s.liveKind === 'est' ? 'Estimado hoy' : 'En vivo'; }
    if (isRateUnit(it)) chg = U.dayChange(s, true);
    else { const r = U.dayChange(s); chg = r == null ? null : r * 100; }
    asOf = s.liveAt || U.dateAt(s);
  }
  const rate = isRateUnit(it);
  const mag = chg == null ? null : (rate ? Math.abs(chg * 100) : Math.abs(chg));
  const dir = chg == null || chg === 0 ? 0 : (chg > 0 ? 1 : -1);
  let tone = 'neu';
  if (dir && !it.neutral) tone = (it.goodDown ? dir < 0 : dir > 0) ? 'pos' : 'neg';
  const arrow = dir > 0 ? '▲' : dir < 0 ? '▼' : '';
  const chgText = mag == null ? (manual ? 'manual' : '—') : `${arrow} ${fmt(mag, rate ? 0 : 2)}${rate ? ' pb' : '%'}`.trim();
  const sp = rs ? rs.slice(-40).map((p) => p[1]) : [];
  return {
    it, id, value, valueText: valueText(it, value), chg, chgText, tone, dir, live, manual, asOf, src, srcLabel,
    spark: sp, trend: trendLabel(it, s || rs), hasHist: !!(s && s.length > 5)
  };
}

export function tilesFor(cls) {
  const c = CLASSES.find((x) => x.id === cls) || CLASSES[0];
  return c.ids ? c.ids : INSTRUMENTS.filter((i) => i.cls === c.id).map((i) => i.id);
}

// ---------- Bandas y etiquetas ----------
const ZONES = ['Aversión extrema', 'Aversión al riesgo', 'Neutral', 'Apetito por riesgo', 'Euforia'];
export const zoneOf = (x) => ZONES[Math.min(4, Math.max(0, Math.floor(x / 20)))];
const BANDS = {
  riesgo: [['Bajo', 'good'], ['Contenido', 'good'], ['Moderado', 'warn'], ['Elevado', 'serious'], ['Crítico', 'critical']],
  tendencia: [['Bajista fuerte', 'neg'], ['Bajista', 'neg'], ['Lateral', 'neu'], ['Alcista', 'pos'], ['Alcista fuerte', 'pos']],
  valoracion: [['Muy atractiva', 'good'], ['Atractiva', 'good'], ['Neutral', 'neu'], ['Exigente', 'warn'], ['Muy exigente', 'serious']],
  // Horizontes Día y Semana: el riesgo se mide por su cambio (50 = sin cambio) y la amplitud por cuántos activos van a favor.
  riesgoCambio: [['Cae fuerte', 'good'], ['Cae', 'good'], ['Estable', 'neu'], ['Sube', 'warn'], ['Sube fuerte', 'serious']],
  amplitud: [['Muy negativa', 'neg'], ['Negativa', 'neg'], ['Mixta', 'neu'], ['Positiva', 'pos'], ['Muy positiva', 'pos']]
};
export function band(kind, x) {
  if (x == null || !isFinite(x)) return { label: 'Sin datos', tone: 'neu', level: 0, score: null };
  const i = Math.min(4, Math.max(0, Math.floor(x / 20)));
  return { label: BANDS[kind][i][0], tone: BANDS[kind][i][1], level: i + 1, score: x };
}

function kAt(s, date) {
  if (!s || !s.length || !date) return null;
  const i = U.idxOnOrBefore(s, date);
  return i < 0 ? null : s.length - 1 - i;
}
const pctAt = (s, date) => { const k = kAt(s, date); return k == null ? null : U.percentile(s, k, 3); };
const valAtDate = (s, date) => { const k = kAt(s, date); return k == null ? null : U.valAt(s, k); };
function trendComp(name, s, date, invert = false) {
  const k = kAt(s, date);
  if (k == null) return { name, dist: null, score: null };
  const p = U.valAt(s, k), m = U.sma(s, 200, k);
  if (p == null || !m) return { name, dist: null, score: null };
  const dist = invert ? m / p - 1 : p / m - 1;
  return { name, dist, score: U.clamp(50 + 400 * dist, 0, 100) };
}

// ---------- Pilares: global ----------
function riesgoG(D, date) {
  const dims = RISK_DIMS.map((d) => {
    const s = D.fred[d.fred];
    return { ...d, p: pctAt(s, date), v: valAtDate(s, date) };
  });
  return { score: U.avg(dims.map((x) => x.p)), dims };
}
function tendG(D, date) {
  const comps = [
    trendComp('S&P 500', D.fred.SP500, date),
    trendComp('Nasdaq 100', D.fred.NASDAQ100, date),
    trendComp('Nikkei 225', D.fred.NIKKEI225, date),
    trendComp('Emergentes (EEM)', D.tdHist.EEM, date),
    trendComp('Eurozona (EZU)', D.tdHist.EZU, date)
  ];
  const valid = comps.filter((c) => c.dist != null);
  return { score: U.avg(comps.map((c) => c.score)), comps, above: valid.filter((c) => c.dist > 0).length, n: valid.length };
}
export function zScore(pe, mean, sd) {
  const z = (+pe - +mean) / +sd;
  return isFinite(z) ? U.clamp(50 + 25 * z, 0, 100) : null;
}
function valG(D, M, date) {
  const p = pctAt(D.fred.BAMLH0A0HYM2, date);
  const credit = p == null ? null : 100 - p;
  const eq = zScore(M.peSpx, M.peSpxMean, M.peSpxSd);
  return {
    score: U.avg([credit, eq]),
    comps: [
      { name: 'Crédito: spread high yield', score: credit, note: p == null ? 'Sin datos de FRED' : `Spread en percentil ${fmt(p, 0)} de 3 años (más estrecho = más caro)` },
      { name: 'Acciones: P/U adelantado S&P 500', score: eq, note: `${fmt(+M.peSpx, 1)}x frente a ${fmt(+M.peSpxMean, 1)}x de referencia (dato manual)` }
    ]
  };
}

// ---------- Pilares: Colombia ----------
function riesgoCO(D, date) {
  const em = D.fred.BAMLEMHBHYCRPIOAS;
  const kT = kAt(D.trm, date), kC = kAt(D.tdHist.COLO, date);
  const cop = kT == null ? null : U.volPercentile(D.trm, kT);
  const colo = kC == null ? null : U.volPercentile(D.tdHist.COLO, kC);
  const dims = [
    { key: 'em', name: 'Spread HY emergentes', p: pctAt(em, date), v: valAtDate(em, date) },
    { key: 'copvol', name: 'Volatilidad USD/COP (21 días)', p: cop ? cop.pct : null, v: cop ? cop.vol : null },
    { key: 'colovol', name: 'Volatilidad acciones (COLO, 21 días)', p: colo ? colo.pct : null, v: colo ? colo.vol : null }
  ];
  return { score: U.avg(dims.map((x) => x.p)), dims };
}
function tendCO(D, date) {
  const comps = [
    trendComp('Acciones (COLO)', D.tdHist.COLO, date),
    trendComp('Peso (TRM, invertida)', D.trm, date, true)
  ];
  const valid = comps.filter((c) => c.dist != null);
  return { score: U.avg(comps.map((c) => c.score)), comps, above: valid.filter((c) => c.dist > 0).length, n: valid.length };
}
function valCO(M) {
  const eq = zScore(M.peCol, M.peColMean, M.peColSd);
  return { score: eq, comps: [{ name: 'Acciones: P/U COLCAP', score: eq, note: `${fmt(+M.peCol, 1)}x frente a ${fmt(+M.peColMean, 1)}x de referencia (dato manual)` }] };
}

// ---------- Índice Brújula ----------
export function brujula(D, S, scope) {
  const M = S.manual;
  const co = scope === 'colombia';
  const ref = co ? (D.trm || D.fred.BAMLEMHBHYCRPIOAS) : (D.fred.VIXCLS || D.fred.SP500 || D.tdHist.SPY);
  if (!ref || ref.length < 3) return null;
  const at = (date) => {
    const r = co ? riesgoCO(D, date) : riesgoG(D, date);
    const t = co ? tendCO(D, date) : tendG(D, date);
    const v = co ? valCO(M) : valG(D, M, date);
    const parts = [[WEIGHTS.riesgo, r.score == null ? null : 100 - r.score], [WEIGHTS.tendencia, t.score], [WEIGHTS.valoracion, v.score]]
      .filter((p) => p[1] != null);
    const w = parts.reduce((a, p) => a + p[0], 0);
    return { score: w ? parts.reduce((a, p) => a + p[0] * p[1], 0) / w : null, r, t, v };
  };
  let d0 = ref[ref.length - 1][0], d1 = ref[ref.length - 2][0];
  // Con datos de hoy (vivo.js): se evalúa en la fecha de hoy y se compara con el último cierre.
  if (D.liveDate && D.liveDate > d0) { d1 = d0; d0 = D.liveDate; }
  const now = at(d0), prev = at(d1);
  return {
    ...now, date: d0, prevDate: d1, live: !!(D.liveDate && d0 === D.liveDate),
    delta: now.score != null && prev.score != null ? now.score - prev.score : null,
    zone: now.score == null ? null : zoneOf(now.score),
    pillars: { riesgo: band('riesgo', now.r.score), tendencia: band('tendencia', now.t.score), valoracion: band('valoracion', now.v.score) }
  };
}

// ---------- Rosa de riesgos ----------
function alertText(x) {
  if (x.v == null) return 'Sin dato';
  switch (x.key) {
    case 'vol': return `VIX en ${fmt(x.v, 1)}`;
    case 'cred': return `Spread HY en ${fmt(x.v * 100, 0)} pb`;
    case 'estres': return `Índice St. Louis Fed en ${fmt(x.v, 2)}`;
    case 'tasas': return `UST 10 años en ${fmt(x.v, 2)}%`;
    case 'dolar': return `Dólar amplio en ${fmt(x.v, 1)}`;
    case 'em': return `Spread HY EM en ${fmt(x.v * 100, 0)} pb`;
    default: return fmt(x.v, 2);
  }
}
export { alertText };
export function rosa(D) {
  const ref = D.fred.VIXCLS || D.fred.DGS10;
  if (!ref || ref.length < 30) return null;
  const d0 = ref[ref.length - 1][0];
  const today = riesgoG(D, d0).dims;
  const month = riesgoG(D, U.addDays(d0, -30)).dims;
  const overall = U.avg(today.map((x) => x.p));
  const alerts = today.filter((x) => x.p != null)
    .map((x) => ({ ...x, band: band('riesgo', x.p), text: alertText(x) }))
    .sort((a, b) => b.p - a.p);
  return { today, month, overall, band: band('riesgo', overall), alerts, date: d0 };
}

// ---------- Mapa de regiones ----------
export const PERIODS = ['1D', '1S', '1M', 'YTD'];
export const VMAX = { '1D': [1, 0.5], '1S': [2.5, 1.5], '1M': [5, 3], 'YTD': [20, 12] };
function retOver(s, per) {
  if (!s || s.length < 2) return null;
  if (per === '1D') return U.dayChange(s);
  if (per === '1S') return U.changeSince(s, 7);
  if (per === '1M') return U.changeSince(s, 30);
  return U.ytdChange(s);
}
export function heatmap(D, per) {
  return REGIONS.map((r) => {
    const it = byId[r.eq];
    let eq = null, src = null;
    const mv = per === '1D' ? (it.yf ? liveMove(D, it) : null) : null;
    const lq = it.live && D.fh[it.live.fh];
    if (mv && isFinite(mv.chg)) { eq = mv.chg / 100; src = mv.src; }
    else if (per === '1D' && lq && isFinite(lq.chg)) eq = lq.chg / 100;
    else eq = retOver(retSeries(D, it), per);
    let fx = null;
    // 1D: si hay cotización en vivo de la divisa (Twelve Data), se usa; si no, el último cierre diario.
    const live = per === '1D' && r.fx.td ? r.fx.td.map((sym) => D.tdq[sym]).filter((q) => q && isFinite(q.chg)) : [];
    if (live.length && live.length === r.fx.td.length) fx = U.avg(live.map((q) => q.chg / 100));
    else if (r.fx.fred) fx = retOver(D.fred[r.fx.fred], per);
    else if (r.fx.trm) fx = retOver(D.trm, per);
    else if (r.fx.val) fx = retOver(valSeries(D, r.fx.val), per);
    else if (r.fx.avg) fx = U.avg(r.fx.avg.map((id) => retOver(D.fred[id], per)));
    if (fx != null && r.fx.inv) fx = 1 / (1 + fx) - 1;
    const tag = src === 'fut' ? 'futuro' : src === 'pre' ? 'preapertura' : '';
    return { name: r.name, eq, fx, src, ticker: [(it.yf && it.yf.etf) || it.short || (it.live && it.live.fh) || '', tag].filter(Boolean).join(' · '), fxNote: r.fxNote || '' };
  });
}

// ---------- Noticias: temas detectados por palabras clave ----------
const TOPICS = [
  ['Tecnología', /\b(ai|a\.i\.|ia|chip|chips|nvidia|huang|semiconductor\w*|tech|tecnol\w*|microsoft|apple|alphabet|google|amazon|meta|tesla|openai|anthropic|inteligencia artificial)\b/i],
  ['Acciones', /\b(stocks?|wall street|s&p|nasdaq|dow|futures|equit\w*|acciones|bolsas?|futuros|índices?)\b/i],
  ['Tasas', /\b(fed|fomc|powell|rate|rates|treasur\w*|yields?|bonds?|tasas?|bonos|banco central)\b/i],
  ['Inflación', /\b(inflation|cpi|pce|prices|inflaci[oó]n|precios)\b/i],
  ['Petróleo', /\b(oil|crude|opec\+?|brent|wti|petr[oó]leo|crudo)\b/i],
  ['Dólar', /\b(dollar|d[oó]lar|forex|divisas?)\b/i],
  ['Geopolítica', /\b(war|iran|israel|russia|ukraine|sanctions?|tariffs?|geopolit\w*|guerra|aranceles?|bloqueo|blockade)\b/i],
  ['China', /\b(china|chinese|beijing|yuan|chin[oa]s?)\b/i],
  ['Resultados', /\b(earnings|profit|revenue|guidance|results|resultados|ganancias|utilidades)\b/i],
  ['Cripto', /\b(bitcoin|crypto\w*|ether|ethereum|cripto\w*)\b/i],
  ['Oro', /\b(gold|oro)\b/i],
  ['Colombia', /\b(colombia\w*|bogot\w*|ecopetrol)\b/i]
];
export function tagNews(n) {
  const text = (n.title || '') + ' ' + (n.summary || '');
  return TOPICS.filter(([, re]) => re.test(text)).map(([t]) => t).slice(0, 3);
}
