// Datos "de hoy": agrega a las series de cierres un punto con el precio en vivo (índice en sesión,
// futuro antes de la apertura, preapertura de ETF, VIX y tasa a 10 años en vivo, dólar y crudo).
// Así la Brújula, la rosa, el mapa y la lectura reflejan la sesión en curso, no solo el último cierre.
import { todayStr } from './util.js';
import { liveMove, inst } from './model.js';

const pad = (n) => String(n).padStart(2, '0');
const localDate = (t) => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const num = (x) => typeof x === 'number' && isFinite(x);

export function withLive(D) {
  if (D.demo || !D.yf || !Object.keys(D.yf).length) return D;
  const today = todayStr(), now = Date.now(), Y = D.yf;
  const L = { ...D, fred: { ...D.fred }, tdHist: { ...D.tdHist }, yfHist: { ...(D.yfHist || {}) }, _close: D, liveTags: [] };
  const fresh = (x) => !!(x && num(x.price) && x.t && localDate(x.t) === today && now - x.t < 14 * 3600e3);
  const last = (s) => (s && s.length ? s[s.length - 1][1] : null);
  const add = (obj, key, val, t, tag, kind = 'live') => {
    const s = obj[key];
    if (!s || s.length < 2 || !num(val) || s[s.length - 1][0] >= today) return false;
    const ns = s.slice();
    ns.push([today, +val]);
    ns.liveAt = t; ns.liveKind = kind;
    obj[key] = ns;
    if (!L.liveTags.includes(tag)) L.liveTags.push(tag);
    return true;
  };

  // Riesgo: niveles en vivo (VIX, UST 10 años) y variación del día aplicada al último cierre (dólar amplio vía DXY).
  if (fresh(Y['^VIX'])) add(L.fred, 'VIXCLS', Y['^VIX'].price, Y['^VIX'].t, 'VIX');
  if (fresh(Y['^TNX'])) add(L.fred, 'DGS10', Y['^TNX'].price, Y['^TNX'].t, 'UST 10A');
  const dxy = Y['DX-Y.NYB'];
  if (fresh(dxy) && num(dxy.pct) && num(last(D.fred.DTWEXBGS))) add(L.fred, 'DTWEXBGS', last(D.fred.DTWEXBGS) * (1 + dxy.pct / 100), dxy.t, 'dólar', 'est');
  // Crudo: futuros del Brent y del WTI (la serie diaria de FRED llega con rezago).
  if (fresh(Y['BZ=F'])) add(L.fred, 'DCOILBRENTEU', Y['BZ=F'].price, Y['BZ=F'].t, 'Brent');
  if (fresh(Y['CL=F'])) add(L.fred, 'DCOILWTICO', Y['CL=F'].price, Y['CL=F'].t, 'WTI');

  // Acciones de EE.UU.: índice si ya operó hoy; si no, el futuro aplicado al último cierre.
  const us = (fredId, cashSym, futSym, tag) => {
    const cash = Y[cashSym], fut = Y[futSym];
    if (fresh(cash) && cash.reg && cash.t >= cash.reg[0]) return add(L.fred, fredId, cash.price, cash.t, tag);
    if (fresh(fut) && num(fut.pct) && num(last(D.fred[fredId]))) return add(L.fred, fredId, last(D.fred[fredId]) * (1 + fut.pct / 100), fut.t, tag + ' (futuro)', 'est');
    return false;
  };
  us('SP500', '^GSPC', 'ES=F', 'S&P 500');
  us('NASDAQ100', '^NDX', 'NQ=F', 'Nasdaq 100');
  us('DJIA', '^DJI', 'YM=F', 'Dow Jones');
  if (fresh(Y['^N225'])) add(L.fred, 'NIKKEI225', Y['^N225'].price, Y['^N225'].t, 'Nikkei');

  // ETF de EE.UU.: precio de hoy (sesión o preapertura).
  for (const id of ['eem', 'colo', 'mchi', 'ilf']) {
    const it = inst(id), mv = liveMove(D, it);
    if (mv && num(mv.v) && mv.t && localDate(mv.t) === today) add(L.tdHist, it.hist.td, mv.v, mv.t, it.short || it.name, mv.src === 'pre' ? 'pre' : 'live');
  }
  // EZU (Eurozona en dólares): cotización propia si ya operó hoy; si no, Euro Stoxx 50 × EUR/USD del día.
  const ezu = D.fh.EZU, sx = Y['^STOXX50E'], eur = D.tdq['EUR/USD'];
  if (ezu && num(ezu.v) && ezu.t && localDate(ezu.t) === today) add(L.tdHist, 'EZU', ezu.v, ezu.t, 'Europa');
  else if (fresh(sx) && num(sx.pct) && num(last(D.tdHist.EZU))) {
    const fx = eur && num(eur.chg) ? eur.chg : 0;
    add(L.tdHist, 'EZU', last(D.tdHist.EZU) * (1 + sx.pct / 100) * (1 + fx / 100), sx.t, 'Europa', 'est');
  }
  // Índices con historia de Yahoo (Euro Stoxx 50, Hang Seng): precio de hoy; reemplaza la barra parcial si ya existe.
  for (const [sym, tag] of [['^STOXX50E', 'Euro Stoxx 50'], ['^HSI', 'Hang Seng']]) {
    const q = Y[sym], s = L.yfHist[sym];
    if (!fresh(q) || !s || s.length < 2) continue;
    const ns = s.slice();
    if (ns[ns.length - 1][0] === today) ns[ns.length - 1] = [today, +q.price]; else ns.push([today, +q.price]);
    ns.liveAt = q.t; ns.liveKind = 'live';
    L.yfHist[sym] = ns;
    if (!L.liveTags.includes(tag)) L.liveTags.push(tag);
  }
  // Divisas de la Brújula por región (FRED llega con rezago): nivel en vivo de EUR/USD y USD/CNY.
  if (eur && num(eur.v) && eur.t && localDate(eur.t) === today) add(L.fred, 'DEXUSEU', eur.v, eur.t, 'EUR/USD');
  if (fresh(Y['CNY=X'])) add(L.fred, 'DEXCHUS', Y['CNY=X'].price, Y['CNY=X'].t, 'USD/CNY');
  // Peso: cotización en vivo de USD/COP (solo si la TRM aún no tiene un dato de hoy).
  const cop = D.tdq['USD/COP'];
  if (cop && num(cop.v) && cop.t && localDate(cop.t) === today && D.trm && D.trm.length && D.trm[D.trm.length - 1][0] < today) {
    const ns = D.trm.slice(); ns.push([today, cop.v]); ns.liveAt = cop.t; ns.liveKind = 'live';
    L.trm = ns; L.liveTags.push('USD/COP');
  }

  if (!L.liveTags.length) return D;
  L.liveDate = today;
  return L;
}
