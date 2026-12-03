// Datos de demostración (sin claves): series sintéticas deterministas con niveles verosímiles.
// Se muestran con una etiqueta visible de "Modo demostración".
import { addDays, todayStr } from './util.js';

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}
function gauss(r) { return Math.sqrt(-2 * Math.log(r() + 1e-12)) * Math.cos(2 * Math.PI * r()); }

function bizDates(n, step = 1) {
  const out = [];
  let d = todayStr();
  // el último dato es del día hábil anterior (como los cierres de FRED)
  d = addDays(d, -1);
  while (out.length < n) {
    const wd = new Date(d + 'T12:00:00Z').getUTCDay();
    if (step === 7 || (wd !== 0 && wd !== 6)) out.push(d);
    d = addDays(d, step === 7 ? -7 : -1);
  }
  return out.reverse();
}
// Puente browniano geométrico de `start` a `end`.
function geo(seed, n, start, end, vol) {
  const r = rng(seed), w = [0];
  for (let i = 1; i < n; i++) w.push(w[i - 1] + gauss(r) * vol);
  const a = Math.log(start), b = Math.log(end), last = w[n - 1];
  return w.map((x, i) => { const t = i / (n - 1); return Math.exp(a + (b - a) * t + x - last * t); });
}
// Proceso con reversión a la media, ajustado para terminar en `end`.
function ou(seed, n, mean, end, noise, speed = 0.03, floor = -Infinity) {
  const r = rng(seed), v = [mean];
  for (let i = 1; i < n; i++) v.push(Math.max(floor, v[i - 1] + speed * (mean - v[i - 1]) + gauss(r) * noise));
  const shift = end - v[n - 1];
  return v.map((x, i) => Math.max(floor, x + shift * (i / (n - 1))));
}
const zip = (dates, vals, dec = 4) => dates.map((d, i) => [d, +vals[i].toFixed(dec)]);

export function demoData() {
  const N = 2700; // ≈ 10,4 años hábiles (v2 mide percentiles de 10 años)
  const dates = bizDates(N);
  const weekly = bizDates(560, 7);
  const g = (seed, s, e, vol, dec = 2) => zip(dates, geo(seed, N, s, e, vol), dec);
  const fred = {
    SP500: g(11, 4500, 7412.35, 0.009),
    NASDAQ100: g(12, 15800, 26940.1, 0.012),
    NIKKEI225: g(13, 32000, 51240, 0.011),
    VIXCLS: zip(dates, ou(14, N, 16.5, 17.8, 1.1, 0.06, 10), 2),
    BAMLH0A0HYM2: zip(dates, ou(15, N, 3.5, 3.18, 0.05, 0.02, 2.4), 2),
    BAMLEMHBHYCRPIOAS: zip(dates, ou(16, N, 5.6, 4.9, 0.07, 0.02, 3.5), 2),
    STLFSI4: zip(weekly, ou(17, weekly.length, -0.2, -0.45, 0.18, 0.08), 3),
    DGS10: zip(dates, ou(18, N, 4.2, 4.58, 0.05, 0.01, 2), 2),
    DGS2: zip(dates, ou(19, N, 4.4, 4.05, 0.05, 0.01, 1), 2),
    DFII10: zip(dates, ou(20, N, 1.9, 2.12, 0.04, 0.01), 2),
    DTWEXBGS: g(21, 121, 118.2, 0.003, 3),
    DTWEXEMEGS: g(22, 129, 126.4, 0.0025, 3),
    DCOILBRENTEU: g(23, 84, 112.8, 0.019),
    DCOILWTICO: g(24, 79, 108.35, 0.02),
    DEXUSEU: g(25, 1.07, 1.1685, 0.004, 4),
    DEXJPUS: g(26, 147, 151.2, 0.006),
    DEXCHUS: g(27, 7.25, 7.12, 0.002, 4),
    DEXMXUS: g(28, 17.4, 18.12, 0.007, 4),
    DEXBZUS: g(29, 4.95, 5.28, 0.008, 4),
    CBBTCUSD: g(30, 36000, 78420, 0.03, 0),
    CBETHUSD: g(31, 2000, 2140, 0.038, 0),
    DFEDTARU: dates.map((d) => [d, 4.0]),
    BAMLHE00EHYIOAS: zip(dates, ou(32, N, 3.6, 3.37, 0.04, 0.02, 2.5), 2),
    BAMLEMRACRPIASIAOAS: zip(dates, ou(33, N, 1.3, 1.05, 0.02, 0.02, 0.7), 2),
    BAA10Y: zip(dates, ou(34, N, 2.1, 1.61, 0.03, 0.01, 1.2), 2),
    VXEEMCLS: zip(dates, ou(35, N, 21, 22.5, 1.2, 0.05, 12), 2),
    T10YIE: zip(dates, ou(36, N, 2.2, 2.31, 0.03, 0.01, 0.5), 2)
  };
  // Los spreads ICE de FRED solo traen 3 años.
  for (const k of ['BAMLH0A0HYM2', 'BAMLEMHBHYCRPIOAS', 'BAMLHE00EHYIOAS', 'BAMLEMRACRPIASIAOAS']) fred[k] = fred[k].slice(-780);
  const t10 = fred.DGS10, t2 = fred.DGS2;
  fred.T10Y2Y = t10.map((p, i) => [p[0], +(p[1] - t2[i][1]).toFixed(2)]);

  const td = (seed, s, e, vol) => zip(dates.slice(-2600), geo(seed, 2600, s, e, vol), 2);
  const tdHist = {
    SPY: td(41, 520, 739.5, 0.009), QQQ: td(42, 430, 655.3, 0.012), EZU: td(43, 47, 58.6, 0.009),
    EWJ: td(44, 66, 78.2, 0.009), MCHI: td(45, 44, 57.9, 0.016), EEM: td(46, 41, 52.3, 0.01),
    EMXC: td(54, 48, 66.8, 0.01),
    ILF: td(47, 24, 30.4, 0.013), COLO: td(48, 23, 33.1, 0.012), GLD: td(49, 240, 366.4, 0.01), CPER: td(50, 26, 33.6, 0.013)
  };
  const trm = zip(dates, geo(51, N, 3950, 3218.4, 0.006), 2);

  const live = (s, chg) => { const v = s[s.length - 1][1] * (1 + chg / 100); return { v: +v.toFixed(2), chg, abs: +(v - s[s.length - 1][1]).toFixed(2), pc: s[s.length - 1][1], t: Date.now() }; };
  const fh = {
    SPY: live(tdHist.SPY, 0.62), QQQ: live(tdHist.QQQ, 0.95), EZU: live(tdHist.EZU, 0.31), EWJ: live(tdHist.EWJ, -0.42),
    MCHI: live(tdHist.MCHI, -0.85), EEM: live(tdHist.EEM, 0.18), EMXC: live(tdHist.EMXC, 0.22), ILF: live(tdHist.ILF, 0.74), COLO: live(tdHist.COLO, 0.35),
    GLD: live(tdHist.GLD, 0.4), CPER: live(tdHist.CPER, 0.55)
  };
  const tdq = {
    'USD/COP': live(trm, -0.41), 'EUR/USD': live(fred.DEXUSEU, 0.22), 'USD/JPY': live(fred.DEXJPUS, -0.15),
    'USD/MXN': live(fred.DEXMXUS, -0.35), 'USD/BRL': live(fred.DEXBZUS, -0.4), 'BTC/USD': live(fred.CBBTCUSD, 1.8), 'ETH/USD': live(fred.CBETHUSD, 2.3)
  };
  const now = Date.now();
  const news = [
    { id: 1, t: now - 18 * 60e3, title: 'El Brent se mantiene por encima de US$110 por riesgo de oferta', summary: 'Titular de demostración: así se verán las noticias de Finnhub con sus temas detectados.', source: 'Reuters (demo)', dom: 'reuters.com', url: '' },
    { id: 2, t: now - 52 * 60e3, title: 'Tecnológicas lideran el avance de Wall Street tras resultados de chips', summary: 'Titular de demostración.', source: 'CNBC (demo)', dom: 'cnbc.com', url: '' },
    { id: 3, t: now - 2 * 3600e3, title: 'Inflation data and Fed rate path keep Treasury yields near highs', summary: 'Demo headline: Finnhub publishes most news in English.', source: 'Bloomberg (demo)', dom: 'bloomberg.com', url: '' },
    { id: 4, t: now - 3 * 3600e3, title: 'China stimulus hopes fade as property data disappoint', summary: 'Demo headline.', source: 'Financial Times (demo)', dom: 'ft.com', url: '' },
    { id: 5, t: now - 5 * 3600e3, title: 'Bitcoin rebounds as crypto ETF inflows return', summary: 'Demo headline.', source: 'MarketWatch (demo)', dom: 'marketwatch.com', url: '' }
  ];
  const coNews = [
    { id: 'c1', t: now - 40 * 60e3, title: 'Titular de demostración: el dólar abre la semana a la baja en Colombia', source: 'La República (demo)', dom: 'larepublica.co', url: '' },
    { id: 'c2', t: now - 3 * 3600e3, title: 'Titular de demostración: Hacienda adjudica TES en subasta', source: 'Portafolio (demo)', dom: 'portafolio.co', url: '' },
    { id: 'c3', t: now - 6 * 3600e3, title: 'Titular de demostración: Ecopetrol y el precio del petróleo', source: 'Valora Analitik (demo)', dom: 'valoraanalitik.com', url: '' }
  ];
  const yfHist = { '^STOXX50E': zip(dates, geo(52, N, 4300, 6061.23, 0.009), 2), '^HSI': zip(dates, geo(53, N, 17000, 25800, 0.013), 2) };
  return { fred, tdHist, trm, fh, tdq, news, coNews, yf: {}, yfHist };
}
