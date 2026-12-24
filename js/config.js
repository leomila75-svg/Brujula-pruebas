// Catálogo de instrumentos, series y parámetros de la metodología.
// Fuentes: fred (FRED, cierres diarios), fh (Finnhub, cotización en vivo de ETF de EE.UU.),
// td (Twelve Data: cotización en vivo de divisas/cripto e historia diaria de ETF), trm (datos.gov.co).

export const VERSION = '5.3.0-p24';

// Datos de Valoración (P/U adelantado, bonos 10A y monedas por región) que arma cada día un proceso automático
// en GitHub (repositorio público leomila75-svg/brujula-datos). No usa claves ni créditos de Netlify.
export const VAL_URL = 'https://raw.githubusercontent.com/leomila75-svg/brujula-datos/main/datos/valoracion.json';
// Series diarias de retorno por bloque para el módulo de portafolio (mismo proceso de GitHub).
export const RET_URL = 'https://raw.githubusercontent.com/leomila75-svg/brujula-datos/main/datos/rendimientos.json';
// Calendario económico por región y tasas que descuenta el mercado (WIRP), del mismo proceso.
export const CAL_URL = 'https://raw.githubusercontent.com/leomila75-svg/brujula-datos/main/datos/calendario.json';
export const WIRP_URL = 'https://raw.githubusercontent.com/leomila75-svg/brujula-datos/main/datos/wirp.json';
// Alertas de riesgo (VIX y volatilidad), revisadas cada hora en GitHub en días hábiles.
export const ALR_URL = 'https://raw.githubusercontent.com/leomila75-svg/brujula-datos/main/datos/alertas.json';
// «El mercado hoy» escrito con IA y su audio con voz neuronal (Kokoro), unas cinco veces al día.
export const MH_URL = 'https://raw.githubusercontent.com/leomila75-svg/brujula-datos/main/datos/mercado_hoy.json';
export const UT_URL = 'https://raw.githubusercontent.com/leomila75-svg/brujula-datos/main/datos/utilidades.json';
export const UTE_URL = 'https://raw.githubusercontent.com/leomila75-svg/brujula-datos/main/datos/utilidades_empresas.json';
// Fichas técnicas mensuales de Pensiones Voluntarias Porvenir (las sube Claude cada mes; públicas).
export const PVF_URL = 'https://raw.githubusercontent.com/leomila75-svg/brujula-datos/main/datos/fichas_pv.json';
// Clave pública VAPID para las notificaciones (la privada vive solo como secreto de GitHub).
export const VAPID_PUBLIC = 'BDnOO9AqOrMvqvTlw6DPlPw3OgjzMKmul6lleDdeUK44VLKQYknuZEyD82bPhgVwVMbdKSW-BuJguyLXZ5t227Q';

// Series de FRED que se descargan (≈ 3 años + margen).
export const FRED_IDS = [
  'SP500', 'NASDAQ100', 'NIKKEI225', 'DJIA',    // tendencia (v5.2: Dow Jones)
  'VIXCLS', 'BAMLH0A0HYM2', 'BAMLEMHBHYCRPIOAS', 'STLFSI4', // riesgo
  'BAA10Y', 'VXEEMCLS', 'T10YIE',               // v2: crédito Baa (historia larga), volatilidad emergentes, inflación esperada
  'BAMLHE00EHYIOAS', 'BAMLEMRACRPIASIAOAS',     // crédito: high yield en euros y corporativo Asia emergente (Brújula por región)
  'BAMLEMRLCRPILAOAS',                           // v5.3: crédito corporativo de Latinoamérica
  'DGS10', 'DGS2', 'T10Y2Y', 'DFII10',          // tasas
  'DTWEXBGS', 'DTWEXEMEGS',                      // dólar
  'DFEDTARU',                                    // tasa de la Fed (límite superior)
  'DCOILBRENTEU', 'DCOILWTICO',                  // petróleo
  'DEXUSEU', 'DEXJPUS', 'DEXCHUS', 'DEXMXUS', 'DEXBZUS', // divisas
  'CBBTCUSD', 'CBETHUSD'                         // cripto
];

// ETF de EE.UU. con cotización en vivo (Finnhub) e historia diaria (Twelve Data).
export const ETFS = ['EZU', 'EWJ', 'MCHI', 'EEM', 'EMXC', 'ILF', 'COLO', 'GLD', 'CPER', 'EWT', 'EWY', 'INDA']; // v5.3: Taiwán, Corea e India (Asia sin China)
// Yahoo Finance (sin clave): índices, futuros y preapertura de ETF, para que la app sirva desde las 6 a. m.
// Los índices de EE.UU. usan el índice durante la sesión (9:30–16:00 Nueva York) y el futuro E-mini fuera de ella.
export const YF_QUOTES = ['ES=F', 'NQ=F', 'YM=F', '^GSPC', '^NDX', '^DJI', '^STOXX50E', '^N225', 'EEM', 'EMXC', 'MCHI', 'ILF', 'EWT', 'EWY', 'INDA', 'COLO',
  '^VIX', '^TNX', 'DX-Y.NYB', 'BZ=F', 'CL=F', 'GC=F', 'HG=F', '^HSI', 'CNY=X'];  // VIX, UST 10A, DXY y crudo en vivo para la Brújula del día
// Historia diaria desde Yahoo para índices sin serie en FRED.
export const YF_HIST = ['^STOXX50E', '^HSI'];
// Divisas y cripto con cotización en vivo (Twelve Data, 1 crédito por símbolo).
export const TD_QUOTES = ['USD/COP', 'EUR/USD', 'USD/JPY', 'USD/MXN', 'USD/BRL', 'BTC/USD', 'ETH/USD'];

// unit: 'usd' precio en dólares, 'fx' tipo de cambio, 'rate' tasa en %, 'spread' en % mostrado en pb,
// 'idx' índice. goodDown: la valorización ocurre cuando el número baja (tasas, spreads, USD/xxx desde
// la óptica de la moneda local se maneja aparte). neutral: sin color de valorización.
export const INSTRUMENTS = [
  // Acciones: índices (con futuro fuera de horario en EE.UU.) y ETF de EE.UU. (con preapertura)
  { id: 'spy', short: 'S&P 500', name: 'S&P 500', sub: 'Índice · EE.UU.', cls: 'acc', unit: 'idx', dec: 2, yf: { cash: '^GSPC', fut: 'ES=F', futName: 'E-mini S&P 500' }, hist: { fred: 'SP500' } },
  { id: 'qqq', short: 'Nasdaq 100', name: 'Nasdaq 100', sub: 'Índice · EE.UU.', cls: 'acc', unit: 'idx', dec: 2, yf: { cash: '^NDX', fut: 'NQ=F', futName: 'E-mini Nasdaq 100' }, hist: { fred: 'NASDAQ100' } },
  { id: 'dji', short: 'Dow Jones', name: 'Dow Jones', sub: 'Índice · EE.UU.', cls: 'acc', unit: 'idx', dec: 2, yf: { cash: '^DJI', fut: 'YM=F', futName: 'E-mini Dow' }, hist: { fred: 'DJIA' } },
  { id: 'ezu', short: 'Euro Stoxx 50', name: 'Euro Stoxx 50', sub: 'Índice · Europa', cls: 'acc', unit: 'idx', dec: 2, yf: { cash: '^STOXX50E' }, hist: { yf: '^STOXX50E' } },
  { id: 'ewj', short: 'Nikkei', name: 'Nikkei 225', sub: 'Índice · Japón', cls: 'acc', unit: 'idx', dec: 2, yf: { cash: '^N225' }, hist: { fred: 'NIKKEI225' } },
  { id: 'mchi', name: 'China', sub: 'MCHI · MSCI China', cls: 'acc', unit: 'usd', live: { fh: 'MCHI' }, yf: { etf: 'MCHI' }, hist: { td: 'MCHI' } },
  { id: 'eem', short: 'Emergentes', name: 'Emergentes', sub: 'EEM · MSCI EM', cls: 'acc', unit: 'usd', live: { fh: 'EEM' }, yf: { etf: 'EEM' }, hist: { td: 'EEM' } },
  { id: 'emxc', short: 'EM sin China', name: 'Emergentes sin China', sub: 'EMXC · MSCI EM ex China', cls: 'acc', unit: 'usd', live: { fh: 'EMXC' }, yf: { etf: 'EMXC' }, hist: { td: 'EMXC' } },
  { id: 'ilf', name: 'Latinoamérica', sub: 'ILF · S&P Latin Am. 40', cls: 'acc', unit: 'usd', live: { fh: 'ILF' }, yf: { etf: 'ILF' }, hist: { td: 'ILF' } },
  // v5.3: Asia sin China por país (Taiwán, Corea e India pesan 95 % de MSCI EM Asia ex China)
  { id: 'ewt', name: 'Taiwán', sub: 'EWT · MSCI Taiwan', cls: 'acc', unit: 'usd', live: { fh: 'EWT' }, yf: { etf: 'EWT' }, hist: { td: 'EWT' } },
  { id: 'ewy', name: 'Corea', sub: 'EWY · MSCI South Korea', cls: 'acc', unit: 'usd', live: { fh: 'EWY' }, yf: { etf: 'EWY' }, hist: { td: 'EWY' } },
  { id: 'inda', name: 'India', sub: 'INDA · MSCI India', cls: 'acc', unit: 'usd', live: { fh: 'INDA' }, yf: { etf: 'INDA' }, hist: { td: 'INDA' } },
  { id: 'colo', short: 'COLO', name: 'Colombia', sub: 'COLO · MSCI Colombia', cls: 'acc', unit: 'usd', live: { fh: 'COLO' }, yf: { etf: 'COLO' }, hist: { td: 'COLO' } },
  // v5.2: VIX, la única referencia de volatilidad de la app (opciones del S&P 500 a 1 mes).
  { id: 'vix', short: 'VIX', name: 'VIX', sub: 'Volatilidad implícita del S&P 500 a 1 mes', cls: 'rf', unit: 'idx', dec: 2, goodDown: true, yf: { cash: '^VIX' }, hist: { fred: 'VIXCLS' } },
  // Renta fija y crédito (FRED)
  { id: 'dgs2', name: 'UST 2 años', sub: 'Tesoro EE.UU.', cls: 'rf', unit: 'rate', goodDown: true, hist: { fred: 'DGS2' } },
  { id: 'dgs10', short: 'UST 10A', name: 'UST 10 años', sub: 'Tesoro EE.UU.', cls: 'rf', unit: 'rate', goodDown: true, hist: { fred: 'DGS10' } },
  { id: 'curve', name: 'Curva 2s10s', sub: 'UST 10A − 2A', cls: 'rf', unit: 'spread', neutral: true, hist: { fred: 'T10Y2Y' } },
  { id: 'real10', name: 'Tasa real 10A', sub: 'TIPS EE.UU.', cls: 'rf', unit: 'rate', goodDown: true, hist: { fred: 'DFII10' } },
  { id: 'hy', name: 'Spread high yield', sub: 'ICE BofA EE.UU.', cls: 'rf', unit: 'spread', goodDown: true, hist: { fred: 'BAMLH0A0HYM2' } },
  { id: 'emhy', name: 'Spread HY emergentes', sub: 'ICE BofA EM', cls: 'rf', unit: 'spread', goodDown: true, hist: { fred: 'BAMLEMHBHYCRPIOAS' } },
  { id: 'tes1', short: 'TES 1A', name: 'TES 1 año', sub: 'Banco de la República: curva oficial + SEN', cls: 'rf', unit: 'rate', goodDown: true, hist: { val: 'tes1' } },
  { id: 'tes5', short: 'TES 5A', name: 'TES 5 años', sub: 'Banco de la República: curva oficial + SEN', cls: 'rf', unit: 'rate', goodDown: true, hist: { val: 'tes5' } },
  { id: 'tes10', short: 'TES 10A', name: 'TES 10 años', sub: 'Banco de la República: curva oficial + SEN', cls: 'rf', unit: 'rate', goodDown: true, hist: { val: 'tes' } },
  { id: 'beco10', short: 'Infl. impl. 10A', name: 'Inflación implícita Colombia 10 años', sub: 'TES pesos − TES UVR (Banco de la República)', cls: 'rf', unit: 'rate', goodDown: true, hist: { val: 'be10' } },
  { id: 'banrep', name: 'Tasa BanRep', sub: 'Política monetaria', cls: 'rf', unit: 'rate', goodDown: true, hist: { val: 'tpm' } },
  // Divisas
  { id: 'usdcop', name: 'USD/COP', sub: 'Peso colombiano', cls: 'fx', unit: 'fx', dec: 2, live: { td: 'USD/COP' }, hist: { trm: true } },
  { id: 'eurusd', name: 'EUR/USD', sub: 'Euro', cls: 'fx', unit: 'fx', dec: 4, live: { td: 'EUR/USD' }, hist: { fred: 'DEXUSEU' } },
  { id: 'usdjpy', name: 'USD/JPY', sub: 'Yen', cls: 'fx', unit: 'fx', dec: 2, live: { td: 'USD/JPY' }, hist: { fred: 'DEXJPUS' } },
  { id: 'usdmxn', name: 'USD/MXN', sub: 'Peso mexicano', cls: 'fx', unit: 'fx', dec: 4, live: { td: 'USD/MXN' }, hist: { fred: 'DEXMXUS' } },
  { id: 'usdbrl', name: 'USD/BRL', sub: 'Real brasileño', cls: 'fx', unit: 'fx', dec: 4, live: { td: 'USD/BRL' }, hist: { fred: 'DEXBZUS' } },
  { id: 'broad', name: 'Dólar amplio', sub: 'Índice Fed', cls: 'fx', unit: 'idx', dec: 2, hist: { fred: 'DTWEXBGS' } },
  // Materias primas
  { id: 'brent', name: 'Brent', sub: 'US$/barril', cls: 'mp', unit: 'usd', hist: { fred: 'DCOILBRENTEU' } },
  { id: 'wti', name: 'WTI', sub: 'US$/barril', cls: 'mp', unit: 'usd', hist: { fred: 'DCOILWTICO' } },
  { id: 'gold', short: 'Oro (GLD)', name: 'Oro', sub: 'GLD · ETF', cls: 'mp', unit: 'usd', live: { fh: 'GLD' }, yf: { etf: 'GLD', proxy: 'GC=F' }, hist: { td: 'GLD' } },
  { id: 'copper', name: 'Cobre', sub: 'CPER · ETF', cls: 'mp', unit: 'usd', live: { fh: 'CPER' }, yf: { etf: 'CPER', proxy: 'HG=F' }, hist: { td: 'CPER' } },
  // Cripto
  { id: 'btc', name: 'Bitcoin', sub: 'BTC/USD', cls: 'cr', unit: 'usd', dec: 0, live: { td: 'BTC/USD' }, hist: { fred: 'CBBTCUSD' } },
  { id: 'eth', name: 'Ether', sub: 'ETH/USD', cls: 'cr', unit: 'usd', dec: 0, live: { td: 'ETH/USD' }, hist: { fred: 'CBETHUSD' } }
];

export const CLASSES = [
  { id: 'todos', label: 'Destacados', ids: ['spy', 'qqq', 'ezu', 'emxc', 'colo', 'usdcop', 'dgs10', 'tes10'] },
  { id: 'acc', label: 'Acciones' },
  { id: 'rf', label: 'Renta fija' },
  { id: 'fx', label: 'Divisas' },
  { id: 'mp', label: 'Materias primas' },
  { id: 'cr', label: 'Cripto' }
];

export const TICKER = ['spy', 'qqq', 'ezu', 'emxc', 'colo', 'usdcop', 'dgs10', 'tes10', 'brent', 'gold', 'btc'];

// Mapa de regiones: acciones por ETF, divisa frente al USD (inv: la serie es moneda local por USD).
export const REGIONS = [
  { name: 'EE.UU.', eq: 'spy', fx: { fred: 'DTWEXBGS' }, fxNote: 'dólar amplio' },
  { name: 'Europa', eq: 'ezu', fx: { fred: 'DEXUSEU', td: ['EUR/USD'] } },
  { name: 'Japón', eq: 'ewj', fx: { fred: 'DEXJPUS', inv: true, td: ['USD/JPY'] } },
  { name: 'China', eq: 'mchi', fx: { fred: 'DEXCHUS', inv: true } },
  { name: 'EM sin China', eq: 'emxc', fx: { val: 'emfx' }, fxNote: 'canasta MSCI EM ex China' },
  { name: 'LatAm', eq: 'ilf', fx: { avg: ['DEXMXUS', 'DEXBZUS'], inv: true, td: ['USD/MXN', 'USD/BRL'] } },
  { name: 'Colombia', eq: 'colo', fx: { trm: true, inv: true, td: ['USD/COP'] } }
];

// Rosa de riesgos global: percentil a 3 años de cada indicador (más alto = más riesgo).
export const RISK_DIMS = [
  { key: 'vol', name: 'Volatilidad', fred: 'VIXCLS' },
  { key: 'cred', name: 'Crédito', fred: 'BAMLH0A0HYM2' },
  { key: 'estres', name: 'Estrés', fred: 'STLFSI4' },
  { key: 'tasas', name: 'Tasas', fred: 'DGS10' },
  { key: 'dolar', name: 'Dólar', fred: 'DTWEXBGS' },
  { key: 'em', name: 'Emergentes', fred: 'BAMLEMHBHYCRPIOAS' }
];

// Pesos del índice Brújula (0 = aversión extrema, 100 = euforia).
export const WEIGHTS = { riesgo: 0.4, tendencia: 0.4, valoracion: 0.2 };

// Datos manuales por defecto (editables en Ajustes). Referencias aproximadas, no oficiales.
export const MANUAL_DEFAULTS = {
  banrep: 12.25,  // decisión del 30-oct-2026
  tes10: 13.3,    // TES 2036, referencia aproximada de octubre de 2026
  peSpx: 22.4, peSpxMean: 18.5, peSpxSd: 2.5,
  peCol: 9.0, peColMean: 11.0, peColSd: 2.0,
  updated: '2026-10-30'
};

export const TTL = {
  fred: 6 * 3600e3,
  tdHist: 12 * 3600e3,
  trm: 6 * 3600e3,
  fhQuote: 90e3,
  tdQuote: 10 * 60e3,
  news: 15 * 60e3,
  coNews: 30 * 60e3,
  yfQuote: 90e3,
  gNews: 10 * 60e3,
  yfHist: 12 * 3600e3,
  val: 2 * 3600e3,
  ret: 6 * 3600e3,
  cal: 3 * 3600e3,
  alr: 20 * 60e3,
  mh: 15 * 60e3,
  ut: 3600e3
};

export const KEY_LINKS = {
  fred: 'https://fredaccount.stlouisfed.org/apikeys',
  finnhub: 'https://finnhub.io/register',
  twelvedata: 'https://twelvedata.com/register'
};
