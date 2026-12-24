// Mis PV: motor de cálculo de las Pensiones Voluntarias de un cliente de Porvenir.
// Productos: 10 alternativas del Fondo Voluntario de Pensión Porvenir con datos oficiales de sus fichas técnicas al
// 31-oct-2026: los 4 diversificados (composición de la Rendición de Cuentas del primer semestre de 2026) y 6 alternativas
// especiales (Preferente Plus, Renta Fija Ecopetrol 2031, Acciones Colombia Pesos, Acciones Tech+, Acciones Inteligencia
// Artificial y Big Data, Crypto Porvenir). El valor de unidad se estima con los retornos diarios de los bloques de la app
// y se ajusta para reproducir la rentabilidad oficial de la ficha. Clientes: tres de demostración (inventados) y
// «Mi cuenta», con los datos que el usuario carga en su propio teléfono (nunca salen de él).
import * as P from './portafolio.js';

const K = P.BLOCKS;
// Fecha de las fichas técnicas. v5.3: las fichas se actualizan cada mes desde brujula-datos (datos/fichas_pv.json),
// sin republicar la app; los valores de abajo son los de respaldo (octubre de 2026).
export let FICHA_FECHA = '2026-10-31';
// Tipos de modelo:
//  v5.3: el TES de referencia de cada producto (tesK) es el de su plazo (1, 5 o 10 años); d se reescala para conservar
//  la volatilidad calibrada con el TES a 10 años (d × σ TES10 / σ TES del plazo).
//  div: diversificado. Renta fija colombiana = IBR + d × (TES − IBR); renta fija del exterior = fondos federales +
//       g × (Tesoro 10a − fondos federales); descob = % del portafolio sin cobertura cambiaria.
//  rf:  renta fija colombiana = IBR + d × (TES 10a − IBR).
//  co:  acciones colombianas = IBR + β × (MSCI Colombia − IBR).
//  beta: acciones del exterior = fondos federales + β × (acciones de EE.UU. − fondos federales), sin cobertura.
// d, g, β y descob se calibraron para que la volatilidad del modelo se parezca a la oficial (work/pv/calib*.mjs).
const DIV = [
  { id: 'cons', name: 'Diversificado Conservador', short: 'Conservador', grupo: 'Diversificados', kind: 'div', d: 0.05, tesK: 'co_rf1', g: 0.5, descob: 0.5, descobNota: 'informe de junio', inicio: '2005-01-01',
    cats: [['Liquidez', 39.9], ['Renta fija Colombia', 24.9], ['Renta fija desarrollados', 4.5], ['Renta fija emergentes', 29.6], ['Real Estate / FCP', 1.0]], compSrc: 'Rendición de Cuentas, jun-2026',
    comp: { co_caja: 39.9, co_rf: 25.9, us_rf: 34.1 },
    ficha: { valor: 2728858, part: 56443, com: 2.5, ext: 12.53, ret: { '1M': 11.25, '3M': 11.11, '1A': 9.01, '3A': 9.52, '5A': 8.75 }, vol: { '1A': 1.00, '3A': 1.40, '5A': 1.29 },
      top: [['Ministerio de Hacienda (TES)', 26.39], ['Banco Davivienda', 14.50], ['BBVA Colombia', 11.69], ['Gobierno de Panamá', 10.90], ['Findeter', 8.98]] },
    policy: 'Renta fija de corto plazo en pesos. Renta variable hasta 5 % y exposición cambiaria hasta 5 %. Índice de referencia: 20 % COLIBR + 80 % COLIBR + 20 pb.' },
  { id: 'basi', name: 'Diversificado Básico', short: 'Básico', grupo: 'Diversificados', kind: 'div', d: 0, g: 0.6, descob: 30, descobNota: 'texto del informe de junio; el modelo lo confirma', inicio: '2005-01-01',
    cats: [['Liquidez', 1.7], ['Renta fija Colombia', 28.2], ['Renta fija emergentes', 43.0], ['Real Estate / FCP', 7.5], ['Acciones Colombia', 9.1], ['Renta variable desarrollados', 9.4], ['Renta variable emergentes', 1.1]], compSrc: 'Rendición de Cuentas, jun-2026',
    comp: { co_caja: 1.7, co_rf: 35.7, us_rf: 43.0, co_rv: 9.1, us_rv: 9.4, em_rv: 0.825, cn_rv: 0.275 },
    ficha: { valor: 168770, part: 14360, com: 3.0, ext: 23.67, ret: { '1M': 2.98, '3M': 5.68, '1A': 3.27, '3A': 8.26, '5A': 5.22 }, vol: { '1A': 4.84, '3A': 4.40, '5A': 5.26 },
      top: [['Ministerio de Hacienda (TES)', 31.65], ['EPM', 7.62], ['Ecopetrol', 5.05], ['Banco GNB Sudameris', 4.67], ['Insight XI', 4.50]] },
    policy: 'Renta variable de 0 % a 30 %; renta fija local e internacional, que puede ser de duración alta. Horizonte de mediano plazo.' },
  { id: 'dina', name: 'Diversificado Dinámico', short: 'Dinámico', grupo: 'Diversificados', kind: 'div', d: 0, g: 0.6, descob: 36.3, descobNota: 'informe de junio', inicio: '2005-01-01',
    cats: [['Liquidez', 5.3], ['Renta fija Colombia', 28.4], ['Renta fija emergentes', 29.3], ['Real Estate / FCP', 1.1], ['Acciones Colombia', 13.3], ['Renta variable desarrollados', 19.9], ['Renta variable emergentes', 2.8]], compSrc: 'Rendición de Cuentas, jun-2026',
    comp: { co_caja: 5.3, co_rf: 29.5, us_rf: 29.3, co_rv: 13.3, us_rv: 19.9, em_rv: 2.1, cn_rv: 0.7 },
    ficha: { valor: 49645, part: 2316, com: 3.0, ext: 33.35, ret: { '1M': -12.79, '3M': 5.62, '1A': -1.33, '3A': 7.66, '5A': 4.46 }, vol: { '1A': 6.24, '3A': 5.93, '5A': 7.21 },
      top: [['Ministerio de Hacienda (TES)', 27.94], ['Banco GNB Sudameris', 9.29], ['Banistmo', 6.58], ['Promigas', 6.37], ['Oleoducto Central', 6.30]] },
    policy: 'Renta variable de 30 % a 60 %, local y global; renta fija local e internacional. Horizonte de largo plazo.' },
  { id: 'extr', name: 'Diversificado Extremo', short: 'Extremo', grupo: 'Diversificados', kind: 'div', d: 0, g: 0.5, descob: 37.5, descobNota: 'calibrado; el informe de junio decía 49,1 %, que hoy supera la inversión en el exterior', inicio: '2005-01-01',
    cats: [['Liquidez', 1.8], ['Renta fija Colombia', 13.8], ['Renta fija emergentes', 27.1], ['Real Estate / FCP', 1.4], ['Acciones Colombia', 17.1], ['Renta variable desarrollados', 33.4], ['Renta variable emergentes', 5.5]], compSrc: 'Rendición de Cuentas, jun-2026',
    comp: { co_caja: 1.8, co_rf: 15.2, us_rf: 27.1, co_rv: 17.1, us_rv: 33.4, em_rv: 4.125, cn_rv: 1.375 },
    ficha: { valor: 30199, part: 1160, com: 3.0, ext: 47.78, ret: { '1M': -18.15, '3M': 7.50, '1A': 4.09, '3A': 13.26, '5A': 6.93 }, vol: { '1A': 8.25, '3A': 7.85, '5A': 9.04 },
      top: [['Ministerio de Hacienda (TES)', 21.71], ['Technology Select Sector SPDR', 10.51], ['Promigas', 6.01], ['Grupo Cibest', 4.86], ['iShares Core S&P 500', 4.72]] },
    policy: 'Renta variable de 50 % a 70 %, local y global; renta fija local e internacional. Horizonte de largo plazo.' }
];
const EXTRA = [
  { id: 'pref', name: 'Preferente Plus', short: 'Preferente Plus', grupo: 'Renta fija', kind: 'rf', d: 0.05, tesK: 'co_rf1', descob: 0, descobNota: 'exposición cambiaria hasta 5 %', inicio: '2019-06-24',
    cats: [['Renta fija Colombia (corto plazo)', 100]], compSrc: 'ficha técnica, oct-2026', comp: { co_rf: 100 },
    model: 'Renta fija colombiana de corto plazo: IBR más una fracción del movimiento del TES a 1 año, con la misma volatilidad que la calibración original (0,05 veces el TES a 10 años).',
    ficha: { valor: 138946, part: 17188, com: 0.60, ext: 0.02, ret: { '1M': 10.23, '3M': 12.23, '1A': 11.48, '3A': 11.37, '5A': 11.01 }, vol: { '1A': 0.59, '3A': 0.68, '5A': 0.79 },
      top: [['Ministerio de Hacienda (TES)', 30.86], ['Banco Davivienda', 18.24], ['BBVA Colombia', 12.95], ['Findeter', 9.56], ['Bogotá Distrito Capital', 5.33]] },
    policy: 'Parte corta de la curva de rendimientos en pesos, con exposición cambiaria hasta 5 %. Índice de referencia: inflación + 1 %. Corto y mediano plazo.' },
  { id: 'eco31', name: 'Renta Fija Ecopetrol 2031', short: 'Ecopetrol 2031', grupo: 'Renta fija', kind: 'rf', d: 1.0, tesK: 'co_rf5', descob: 0, descobNota: 'en pesos; puede usar swaps de monedas', inicio: '2025-10-14', alphaFix: 0,
    cats: [['Bono de Ecopetrol', 98.2], ['Liquidez', 1.8]], compSrc: 'ficha técnica, oct-2026', comp: { co_rf: 98.2, co_caja: 1.8 },
    model: 'Un bono de Ecopetrol que vence hacia 2031, modelado con el TES a 5 años (plazo parecido) y una sensibilidad calibrada a la volatilidad oficial: el diferencial de crédito de Ecopetrol lo hace más volátil que el TES.',
    ficha: { valor: 111208, part: 796, com: 1.25, ext: 0.02, ret: { '1M': 42.48, '3M': 1.07, '1A': 14.11 }, vol: { '1A': 12.41 },
      top: [['Ecopetrol (bono)', 98.19], ['Banco de la República (liquidez)', 1.79], ['Citibank (liquidez)', 0.02]] },
    policy: 'Portafolio cerrado con vencimiento: compra un bono de Ecopetrol con vencimiento hacia 2031 y lo mantiene. Aporte mínimo $1 millón; permanencia de unos 6 años. Sin índice de referencia.' },
  { id: 'accol', name: 'Acciones Colombia Pesos', short: 'Acciones Colombia', grupo: 'Acciones', kind: 'co', beta: 1.05, descob: 0, descobNota: 'acciones en pesos', inicio: '2005-08-28',
    cats: [['Acciones colombianas', 95.5], ['Liquidez', 4.5]], compSrc: 'ficha técnica, oct-2026', comp: { co_rv: 95, co_caja: 5 },
    model: 'Acciones colombianas: 1,05 veces el movimiento del MSCI Colombia sobre el IBR, calibrado a la volatilidad oficial.',
    ficha: { valor: 73869, part: 2012, com: 3.0, ext: 2.39, ret: { '1M': -24.13, '3M': 23.29, '1A': 27.34, '3A': 37.49, '5A': 17.62 }, vol: { '1A': 20.90, '3A': 16.61, '5A': 18.34 },
      top: [['Grupo Cibest', 31.37], ['iShares COLCAP', 14.30], ['Grupo Sura', 10.92], ['Ecopetrol', 7.55], ['ISA', 6.85]] },
    policy: 'Acciones de la Bolsa de Valores de Colombia (y ETF, ADR o GDR de emisores colombianos), cerca del 95 % en renta variable. Índice de referencia: 5 % COLIBR + 95 % COLCAP. Largo plazo.' },
  { id: 'tech', name: 'Acciones Tech+', short: 'Tech+', grupo: 'Acciones', kind: 'beta', beta: 1.45, descob: 95, descobNota: 'con la exposición cambiaria de la inversión', inicio: '2021-09-19',
    cats: [['Acciones tecnológicas de EE.UU. (ETF)', 94.9], ['Liquidez', 5.1]], compSrc: 'ficha técnica, oct-2026', comp: { us_rv: 95, co_caja: 5 },
    model: 'Acciones tecnológicas de EE.UU.: 1,45 veces el movimiento de las acciones de EE.UU. sobre la tasa de fondos federales, en pesos y sin cobertura, calibrado a la volatilidad oficial.',
    ficha: { valor: 65741, part: 1202, com: 1.25, ext: 95.16, ret: { '1M': -74.45, '3M': 11.67, '1A': -4.38, '3A': 16.48, '5A': 10.43 }, vol: { '1A': 23.86, '3A': 22.55, '5A': 24.72 },
      top: [['Technology Select Sector SPDR', 66.32], ['Invesco Nasdaq 100 ETF', 28.62], ['Bancolombia (liquidez)', 4.84], ['Citibank (liquidez)', 0.20]] },
    policy: 'Replica el índice de tecnología del S&P 500 (IXT): cerca del 95 % en fondos del sector tecnológico de EE.UU., con la exposición cambiaria de la inversión. Índice de referencia: 5 % COLIBR + 95 % IXT. Largo plazo.' },
  { id: 'ia', name: 'Acciones Inteligencia Artificial y Big Data', short: 'IA y Big Data', grupo: 'Acciones', kind: 'beta', beta: 2.0, descob: 95, descobNota: 'en moneda original', inicio: '2025-12-21',
    cats: [['ETF de inteligencia artificial y big data', 95.2], ['Liquidez', 4.8]], compSrc: 'ficha técnica, oct-2026', comp: { us_rv: 95, co_caja: 5 },
    model: 'ETF de inteligencia artificial: 2 veces el movimiento de las acciones de EE.UU. sobre la tasa de fondos federales, en pesos y sin cobertura. Tiene menos de un año de historia; el modelo se calibró con su volatilidad de 3 meses y la de su índice de referencia.',
    ficha: { valor: 20425, part: 545, com: 1.25, ext: 95.20, ret: { '1M': -74.49, '3M': 13.35 }, vol: {},
      top: [['Global X AI & Technology ETF', 72.32], ['Xtrackers AI & Big Data UCITS', 22.83], ['Banco de la República (liquidez)', 4.39], ['Banco Davivienda (liquidez)', 0.41]] },
    policy: 'Cerca del 95 % en fondos de acciones de inteligencia artificial y big data, en moneda original. Índice de referencia: 5 % COLIBR + 47,5 % Global X AI & Technology + 47,5 % Xtrackers AI & Big Data. Largo plazo.' },
  { id: 'crypto', name: 'Crypto Porvenir', short: 'Crypto', grupo: 'Acciones', kind: 'beta', beta: 3.4, descob: 97, descobNota: 'ETF en dólares', inicio: '2026-04-17', proxy: true,
    cats: [['ETF de bitcoin (iShares IBIT)', 97.1], ['Liquidez', 2.9]], compSrc: 'ficha técnica, oct-2026', comp: { us_rv: 97, co_caja: 3 },
    model: 'Aproximación: la app todavía no tiene la serie del bitcoin, así que se modela como 3,4 veces el movimiento de las acciones de EE.UU., en pesos y sin cobertura, calibrado a la volatilidad oficial. Su nivel de riesgo, su correlación con lo demás y su estrés son aproximados.',
    ficha: { valor: 5109, part: 262, com: 1.25, ext: 97.14, ret: { '1M': -76.51, '3M': 119.05 }, vol: {},
      top: [['iShares Bitcoin Trust ETF', 97.07], ['Banco de la República (liquidez)', 2.79], ['Citibank (liquidez)', 0.07]] },
    policy: 'Mínimo 80 % en el iShares Bitcoin Trust (IBIT), que replica el precio del bitcoin. Índice de referencia: 95 % CME CF Bitcoin Reference Rate + 5 % COLIBR. Largo plazo.' }
];
export const PV = [...DIV, ...EXTRA].map((p) => {
  // v5.3: EM sin China en sus tres bloques y la renta fija local en el TES del plazo del producto.
  const comp = { ...P.migrateW(p.comp, null) };
  if (p.tesK && comp.co_rf != null) { comp[p.tesK] = (comp[p.tesK] || 0) + comp.co_rf; delete comp.co_rf; }
  p.comp = comp;
  const w = K.map((k) => comp[k] || 0), s = w.reduce((a, b) => a + b, 0);
  const ext = K.reduce((a, k, i) => a + (k.startsWith('co_') ? 0 : w[i]), 0);
  return { g: 0, d: 0, ...p, w: w.map((x) => x / s), ext: ext / s, h: ext > 0 ? Math.max(0, Math.min(1, 1 - p.descob / ext)) : 1 };
});
export const PV_IDX = Object.fromEntries(PV.map((p, i) => [p.id, i]));
// Los 4 diversificados como plantillas de benchmark en Portafolio (pendiente de la versión 4).
P.addTemplates(PV.filter((p) => p.kind === 'div').map((p) => ({
  id: 'pv-' + p.id, name: 'PV: ' + p.short, w: { ...p.comp }, h: p.h,
  note: `Composición del ${p.name} del Fondo Voluntario de Pensión Porvenir (${p.compSrc}), en los bloques de la app; ${String(p.descob).replace('.', ',')} % sin cobertura cambiaria.`
})));

// ---------------------------------------------------------------- clientes
// Clientes de demostración: inventados, para mostrar la herramienta sin datos reales. Perfil: 0 Conservador, 1 Moderado, 2 Agresivo.
export const DEMO = [
  { id: 'mod', nombre: 'Laura', desc: 'Moderada · 42 años · vivienda y retiro', perfil: 1, meta: { goal: 900e6, years: 15, monthly: 1.6e6 },
    mov: [['2021-03-15', 'basi', 30e6, 'Aporte inicial'], ['2021-03-15', 'dina', 25e6, 'Aporte inicial'], ['2022-12-15', 'pref', 10e6, 'Aporte extraordinario (prima)'],
      ['2023-12-15', 'dina', 12e6, 'Aporte extraordinario (prima)'], ['2024-07-10', 'pref', -6e6, 'Retiro parcial'], ['2025-06-16', 'accol', 5e6, 'Aporte extraordinario']],
    mensual: [['basi', 8e5, '2021-04'], ['dina', 6e5, '2022-01']] },
  { id: 'con', nombre: 'Andrés', desc: 'Conservador · 61 años · cerca de pensionarse', perfil: 0, meta: { goal: 700e6, years: 4, monthly: 1.5e6 },
    mov: [['2020-11-17', 'cons', 150e6, 'Aporte inicial'], ['2020-11-17', 'pref', 120e6, 'Aporte inicial'], ['2023-02-15', 'basi', 40e6, 'Aporte extraordinario'],
      ['2024-12-16', 'cons', -30e6, 'Retiro parcial'], ['2025-10-20', 'eco31', 60e6, 'Aporte al portafolio cerrado']],
    mensual: [['cons', 1.5e6, '2021-01']] },
  { id: 'agr', nombre: 'Camila', desc: 'Agresiva · 33 años · largo plazo', perfil: 2, meta: { goal: 600e6, years: 20, monthly: 1.2e6 },
    mov: [['2021-10-15', 'extr', 15e6, 'Aporte inicial'], ['2021-10-15', 'tech', 8e6, 'Aporte inicial'], ['2023-06-15', 'accol', 6e6, 'Aporte extraordinario'],
      ['2024-12-16', 'tech', -4e6, 'Retiro parcial'], ['2026-01-15', 'ia', 6e6, 'Aporte inicial'], ['2026-05-15', 'crypto', 2e6, 'Aporte inicial']],
    mensual: [['extr', 5e5, '2022-01'], ['tech', 3e5, '2022-01'], ['ia', 2e5, '2026-02']] }
];
// «Mi cuenta»: saldos por alternativa (foto a una fecha) y, si se tiene, el resumen desde el inicio del extracto.
// Se arma con lo que el usuario cargó en su teléfono (ajustes locales); nunca se envía a ningún servidor.
export function myClient(mia) {
  if (!mia || !mia.saldos) return null;
  const saldos = {};
  for (const [id, v] of Object.entries(mia.saldos)) if (PV_IDX[id] != null && +v > 1000) saldos[id] = +v;
  if (!Object.keys(saldos).length) return null;
  return { id: 'mia', nombre: 'Mi cuenta', desc: 'Solo en este teléfono', perfil: mia.perfil == null ? null : +mia.perfil,
    meta: { goal: 2000e6, years: 10, monthly: 0 }, snapshot: { fecha: mia.fecha || null, saldos }, resumen: mia.resumen || null };
}
export function clientList(S) {
  const pv = S.pv || {}, mine = pv.demo ? null : myClient(pv.mia);
  return mine ? [...DEMO, mine] : DEMO.slice();
}
export function currentClient(S) {
  const L = clientList(S), id = (S.pv || {}).cli;
  return L.find((c) => c.id === id) || L[0];
}
// Lee el archivo de «Mi cuenta» (JSON). Acepta los identificadores de la app o los nombres de las alternativas.
export const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
export const ALIAS = Object.fromEntries(PV.flatMap((p) => [[norm(p.id), p.id], [norm(p.name), p.id], [norm(p.short), p.id]]));
Object.assign(ALIAS, { [norm('Portafolio Crypto Porvenir')]: 'crypto', [norm('Acciones Inteligencia Artificial & Big Data')]: 'ia', [norm('Acciones Inteligencia Artificial y Big Data')]: 'ia', [norm('Renta Fija Ecopetrol 2031')]: 'eco31' });
export function parseMine(txt) {
  let j; try { j = JSON.parse(txt); } catch { return { error: 'El archivo no es un JSON válido.' }; }
  if (!j || typeof j !== 'object' || !j.saldos) return { error: 'El archivo no trae saldos por alternativa.' };
  const saldos = {}, unknown = [];
  for (const [k, v] of Object.entries(j.saldos)) { const id = ALIAS[norm(k)]; if (id) saldos[id] = (saldos[id] || 0) + (+v || 0); else unknown.push(k); }
  if (!Object.keys(saldos).length) return { error: 'Ninguna alternativa del archivo coincide con las de la app.' };
  const r = j.resumen && typeof j.resumen === 'object' ? j.resumen : null;
  const resumen = r ? { inicio: r.inicio || null, aportes: +r.aportes || 0, retiros: +r.retiros || 0, valorizacion: r.valorizacion != null ? +r.valorizacion : null, beneficio: r.beneficio != null ? +r.beneficio : null, rent: r.rent != null ? +r.rent : null } : null;
  return { mia: { fecha: j.fecha || null, perfil: j.perfil == null ? null : +j.perfil, saldos, resumen }, unknown };
}

// ---------------------------------------------------------------- valores de unidad
// Retornos diarios de los bloques para un producto, en pesos y con su cobertura.
// Volatilidad diaria de 5 años de un bloque (para reescalar d al cambiar de plazo de TES).
const sdMemo = new Map();
function sdOf(RT, k) {
  const key = `${RT.fin}|${k}`;
  if (sdMemo.has(key)) return sdMemo.get(key);
  const r = RT.blocks[k] && RT.blocks[k].r, n = RT.n, m = Math.min(n, 1305);
  let s = 0, s2 = 0;
  for (let i = n - m; i < n; i++) { s += r[i]; s2 += r[i] * r[i]; }
  const v = Math.sqrt(Math.max(0, s2 / m - (s / m) ** 2));
  sdMemo.set(key, v);
  return v;
}
export function dEff(RT, p) {
  const tk = p.tesK || 'co_rf';
  if (tk === 'co_rf' || !RT.blocks[tk]) return p.d;
  const a = sdOf(RT, 'co_rf'), b = sdOf(RT, tk);
  return b > 0 ? p.d * a / b : p.d;
}
function productReturns(RT, p) {
  const R = P.baseReturns(RT, 'COP', p.h), n = RT.n;
  const tk = p.tesK || 'co_rf', d = dEff(RT, p);
  const ibr = RT.blocks.co_caja.r, effr = RT.blocks.usd_caja.r, cop = RT.usdcop, ust = RT.blocks.us_rf.r, tes = RT.blocks[tk].r;
  const c = new Float64Array(n), e = new Float64Array(n);
  for (let i = 0; i < n; i++) { c[i] = ibr[i] + d * (tes[i] - ibr[i]); e[i] = effr[i] + p.g * (ust[i] - effr[i]) + (1 - p.h) * cop[i] + p.h * (ibr[i] - effr[i]); }
  const out = { ...R, [tk]: c, us_rf: e };
  if (p.kind === 'co') {
    const rv = RT.blocks.co_rv.r, x = new Float64Array(n);
    for (let i = 0; i < n; i++) x[i] = ibr[i] + p.beta * (rv[i] - ibr[i]);
    out.co_rv = x;
  } else if (p.kind === 'beta') {
    const b = RT.blocks.us_rv, x = new Float64Array(n);
    for (let i = 0; i < n; i++) x[i] = effr[i] + p.beta * (b.r[i] - effr[i]) + (b.fx ? b.fx[i] : 0) + (1 - p.h) * cop[i] + p.h * (ibr[i] - effr[i]);
    out.us_rv = x;
  }
  return out;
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
      if (k === (p.tesK || 'co_rf')) x = ibr + dEff(RT, p) * (b.r - ibr);
      else if (k === 'co_rv' && p.kind === 'co') x = ibr + p.beta * (b.r - ibr);
      else if (k.startsWith('co_')) x = b.r;
      else if (k === 'us_rf') x = effr + p.g * (b.r - effr) + (1 - p.h) * e.usdcop + p.h * carry;
      else if (k === 'usd_caja') x = b.r + e.usdcop;
      else if (k === 'us_rv' && p.kind === 'beta') x = effr + p.beta * (b.r - effr) + (b.fx || 0) + (1 - p.h) * e.usdcop + p.h * carry;
      else x = b.r + (b.fx || 0) + (1 - p.h) * e.usdcop + p.h * carry;
      tot += w * Math.expm1(x);
    });
    return { cod, name: e.nombre, from: e.desde, to: e.hasta, tot };
  });
}
// Ajuste del valor de unidad para que reproduzca la rentabilidad oficial de la ficha en las ventanas que publica (1 mes,
// 3 meses, 1, 3 y 5 años, efectivas anuales, al corte), desde su inicio de operaciones. Se suma una deriva diaria
// constante en cada tramo. Después del corte (y para la rentabilidad esperada) se usa la diferencia anual entre la
// rentabilidad oficial y la del modelo en la ventana más larga de 1 a 3 años; si el portafolio tiene menos de un año,
// se descuenta solo la comisión.
const WIN = [['1M', 30], ['3M', 92], ['1A', 365], ['3A', 1096], ['5A', 1826]];
function calibrateUnits(RT, u, i0, i1, p) {
  const f = p.ficha, T = lastIdx(RT, FICHA_FECHA);
  if (!f || T <= i0 || T > i1) return { u, post: null };
  const st = WIN.filter(([w, dd]) => f.ret[w] != null && addDays(FICHA_FECHA, -dd) >= p.inicio).map(([w, dd]) => [w, Math.max(i0, lastIdx(RT, addDays(FICHA_FECHA, -dd))), dd]);
  const a = [], seg = [];
  let prevStart = T, acc = 0;
  for (const [w, s, dd] of st) {
    const target = Math.log(Math.pow(1 + f.ret[w] / 100, dd / 365)), model = Math.log(u[T] / u[s]);
    const n = prevStart - s;
    const ai = n > 0 ? (target - model - acc) / n : 0;
    a.push(ai); seg.push([s, prevStart]); acc += ai * n; prevStart = s;
  }
  const long = st.map(([w], j) => j).filter((j) => st[j][0] === '1A' || st[j][0] === '3A').pop();
  let post;
  if (long != null) { const n = seg.slice(0, long + 1).reduce((x, [s, e]) => x + (e - s), 0); post = seg.slice(0, long + 1).reduce((x, [s, e], j) => x + a[j] * (e - s), 0) / (n || 1); }
  else post = Math.log(1 - f.com / 100) / P.YEAR;
  const drift = new Float64Array(RT.n);
  const last = a.length ? a[a.length - 1] : 0;
  for (let i = i0 + 1; i <= i1; i++) {
    let d = last;
    if (i > T) d = post; else for (let j = 0; j < seg.length; j++) if (i > seg[j][0] && i <= seg[j][1]) { d = a[j]; break; }
    drift[i] = d;
  }
  const v = new Float64Array(RT.n); v[i0] = u[i0];
  let cum = 0;
  for (let i = i0 + 1; i <= i1; i++) { cum += drift[i]; v[i] = u[i] * Math.exp(cum); }
  return { u: v, post };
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

// Productos: valores de unidad, covarianza, rentabilidad esperada y estrés (no dependen del cliente).
let memoU = { key: '', U: null };
// Aplica las fichas publicadas en brujula-datos si son más recientes que las incluidas en la app.
const FICHA_CAMPOS = ['valor', 'part', 'com', 'ext', 'ret', 'vol', 'top'];
export function applyFichas(F) {
  if (!F || !F.fecha || !F.productos || F.fecha <= FICHA_FECHA) return false;
  let n = 0;
  for (const p of PV) {
    const x = F.productos[p.id];
    if (!x || !x.ret) continue;
    for (const k of FICHA_CAMPOS) if (x[k] != null) p.ficha[k] = x[k];
    if (p.compSrc && /ficha técnica/.test(p.compSrc) && x.cats) { p.cats = x.cats; }
    n++;
  }
  if (!n) return false;
  FICHA_FECHA = F.fecha;
  memoU = { key: '', U: null };
  memoC.clear();
  return true;
}
function productsModel(D) {
  const RT = D.ret;
  if (D.pvf) applyFichas(D.pvf);
  const key = `${RT.fin}|${RT.n}|${D.val && D.val.generado}|${FICHA_FECHA}`;
  if (memoU.key === key) return memoU.U;
  const i1 = RT.n - 1, i0 = Math.max(1, firstIdx(RT, '2020-10-01'));
  const U = PV.map((p) => {
    const sim = P.simulate(RT, productReturns(RT, p), p.w, i0, i1, 'm');
    const u0 = new Float64Array(RT.n); u0[i0] = 1;
    for (let t = 0; t < sim.len; t++) u0[i0 + 1 + t] = u0[i0 + t] * (1 + sim.rp[t]);
    const cal = calibrateUnits(RT, u0, i0, i1, p);
    return { u: cal.u, raw: u0, alpha: cal.post != null ? Math.expm1(cal.post * P.YEAR) : null, start: Math.max(i0, firstIdx(RT, p.inicio)) };
  });
  // Riesgo: covarianza de los retornos semanales de cada producto (5 años, en pesos, con su cobertura; antes del inicio
  // de operaciones de un portafolio nuevo se usa su modelo).
  const ends = [];
  for (let i = i0; i <= i1; i++) {
    const d = new Date(RT.dates[i] + 'T00:00:00Z').getUTCDay(), nx = RT.dates[i + 1] ? new Date(RT.dates[i + 1] + 'T00:00:00Z').getUTCDay() : -1;
    if (nx === -1 || nx <= d) ends.push(i);
  }
  const W = Math.min(ends.length - 1, 260);
  const X = PV.map((_, p) => { const u = U[p].u, out = new Float64Array(W); for (let j = 0; j < W; j++) { const e1 = ends[ends.length - W + j], e0 = ends[ends.length - W + j - 1]; out[j] = u[e1] / u[e0] - 1; } return out; });
  const mean = X.map((x) => x.reduce((a, b) => a + b, 0) / W);
  const S = PV.map((_, a) => PV.map((__, b) => { let s = 0; for (let j = 0; j < W; j++) s += (X[a][j] - mean[a]) * (X[b][j] - mean[b]); return s / (W - 1) * 52; }));
  // Rentabilidad esperada: la de Valoración por bloque (con la cobertura de cada producto y su sensibilidad β), menos la
  // diferencia anual entre el portafolio real y su modelo (comisiones y selección).
  const rf = P.riskFree(RT, 'COP').cop;
  const muGross = PV.map((p) => {
    const v = P.valuationMu(D, RT, 'COP', p.h);
    const m = K.map((k, i) => (v[i] != null ? v[i] : rf + (k.endsWith('_rv') ? 0.05 : P.classOf(k) === 'rf' ? 0.01 : 0)));
    const ti = K.indexOf(p.tesK || 'co_rf');
    m[ti] = rf + dEff(RT, p) * (m[ti] - rf);
    if (p.kind === 'co') m[K.indexOf('co_rv')] = rf + p.beta * (m[K.indexOf('co_rv')] - rf);
    // Acciones temáticas y cripto: la rentabilidad esperada de las acciones de EE.UU., sin prima extra por su mayor riesgo.
    return K.reduce((a, k, i) => a + p.w[i] * m[i], 0);
  });
  // Ecopetrol 2031 se mantiene al vencimiento: su rentabilidad esperada es la tasa del bono, sin la diferencia histórica.
  const mu = muGross.map((x, i) => (PV[i].alphaFix != null ? x + PV[i].alphaFix : U[i].alpha != null ? x + Math.max(-0.06, Math.min(0.06, U[i].alpha)) : x));
  const stress = PV.map((p) => productStress(RT, p));
  const out = { RT, i0, i1, U, S, mu, muGross, rf, stress, weeks: W, from: RT.dates[ends[ends.length - W - 1] + 1], to: RT.dates[i1], fin: RT.fin };
  memoU = { key, U: out };
  return out;
}

const memoC = new Map();
// Todo lo que necesitan las pantallas para un cliente: posiciones, saldos, valor en el tiempo, riesgo y estrés.
export function pvModel(D, cli) {
  const RT = D.ret;
  if (!RT || !cli) return null;
  const B = productsModel(D);
  const key = `${FICHA_FECHA}|${B.fin}|${B.RT.n}|${cli.id}|${JSON.stringify(cli.snapshot || cli.mov)}|${JSON.stringify(cli.resumen || cli.mensual || null)}`;
  if (memoC.has(key)) return memoC.get(key);
  const { i0, i1, U } = B;
  let M;
  if (cli.snapshot) {
    // Foto de saldos: unidades fijas (las de hoy). La historia es la de tu mezcla de hoy (hipotética), 3 años hacia atrás.
    const saldo = PV.map((p) => cli.snapshot.saldos[p.id] || 0);
    const units = saldo.map((x, p) => x / U[p].u[i1]);
    const ia = Math.max(i0, i1 - 3 * 261);
    const val = [], byP = PV.map(() => []);
    for (let i = ia; i <= i1; i++) { let v = 0; PV.forEach((_, p) => { const x = units[p] * U[p].u[i]; byP[p].push(x); v += x; }); val.push(v); }
    const total = saldo.reduce((a, b) => a + b, 0);
    M = { ...B, cli, snapshot: true, ia, flows: [], val, net: null, byP, at: (arr, i) => arr[i - ia], saldo, total,
      share: saldo.map((x) => (total > 0 ? x / total : 0)), held: saldo.map((x) => x > 1000), netBy: PV.map(() => null), resumen: cli.resumen || null };
  } else {
    // Movimientos del cliente: aportes mensuales el día 15 (o el siguiente día hábil), más los movimientos puntuales.
    const flows = cli.mov.map(([d, id, v, t]) => ({ d, id, v, t }));
    const end = RT.dates[i1];
    for (const [id, v, from] of cli.mensual) {
      let y = +from.slice(0, 4), m = +from.slice(5, 7);
      for (;;) { const d = `${y}-${String(m).padStart(2, '0')}-15`; if (d > end) break; flows.push({ d, id, v, t: 'Aporte mensual' }); m++; if (m > 12) { m = 1; y++; } }
    }
    flows.forEach((f) => { f.p = PV_IDX[f.id]; f.i = Math.max(i0, U[f.p].start, firstIdx(RT, f.d)); f.d = RT.dates[f.i]; });
    flows.sort((a, b) => a.i - b.i);
    const units = PV.map(() => 0), ia = flows[0].i;
    const val = [], net = [], byP = PV.map(() => []);
    let fi = 0, acc = 0;
    for (let i = ia; i <= i1; i++) {
      while (fi < flows.length && flows[fi].i === i) { const f = flows[fi]; units[f.p] += f.v / U[f.p].u[i]; acc += f.v; fi++; }
      let v = 0; PV.forEach((_, p) => { const x = units[p] * U[p].u[i]; byP[p].push(x); v += x; });
      val.push(v); net.push(acc);
    }
    const saldo = PV.map((_, p) => byP[p][byP[p].length - 1]);
    const total = saldo.reduce((a, b) => a + b, 0);
    M = { ...B, cli, snapshot: false, ia, flows, val, net, byP, at: (arr, i) => arr[i - ia], saldo, total,
      share: saldo.map((x) => (total > 0 ? x / total : 0)), held: saldo.map((x) => x > 1000),
      netBy: PV.map((p) => flows.filter((f) => f.id === p.id).reduce((a, f) => a + f.v, 0)), resumen: null };
  }
  if (memoC.size > 12) memoC.clear();
  memoC.set(key, M);
  return M;
}

// Indicadores de una mezcla de productos (participaciones que suman 1).
export function mixStats(M, s) {
  const vol = Math.sqrt(Math.max(0, s.reduce((a, x, i) => a + s.reduce((b, y, j) => b + x * y * M.S[i][j], 0), 0)));
  const mu = s.reduce((a, x, i) => a + x * M.mu[i], 0);
  const blk = K.map((_, k) => s.reduce((a, x, i) => a + x * PV[i].w[k], 0));
  const rv = K.reduce((a, k, i) => a + (k.endsWith('_rv') ? blk[i] : 0), 0);
  const rfx = K.reduce((a, k, i) => a + (P.classOf(k) === 'rf' ? blk[i] : 0), 0);
  const co = s.reduce((a, x, i) => a + x * (1 - PV[i].ficha.ext / 100), 0);
  const usd = s.reduce((a, x, i) => a + x * PV[i].descob / 100, 0);
  const eps = M.stress[0].map((e, j) => ({ cod: e.cod, name: e.name, tot: s.reduce((a, x, i) => a + x * M.stress[i][j].tot, 0) }));
  const worst = eps.reduce((m, e) => (m == null || e.tot < m.tot ? e : m), null);
  const top = s.reduce((m, x, i) => (x > m.x ? { x, i } : m), { x: 0, i: -1 });
  return { vol, mu, step: P.srriStep(vol), rv, rf: rfx, liq: 1 - rv - rfx, co, ext: 1 - co, usd, worst, eps, blk, top };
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
  if (M.snapshot) {
    if (p != null) return unitReturn(M, p, per);
    if (per === 'INI') return M.resumen && M.resumen.rent != null ? { r: M.resumen.rent, T: M.resumen.inicio ? yearsBetween(M.resumen.inicio, M.to) : 1, cum: null, annual: true, src: 'porvenir' } : null;
    return mixReturn(M, per);
  }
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
// Rentabilidad de la mezcla de hoy (unidades fijas): para «Mi cuenta», que no tiene la historia de movimientos.
export function mixReturn(M, per) {
  const ia = periodStart(M, per), T = (M.i1 - ia) / P.YEAR;
  const cum = M.at(M.val, M.i1) / M.at(M.val, ia) - 1;
  return { cum, T, r: T >= 1 ? Math.pow(1 + cum, 1 / T) - 1 : cum, annual: T >= 1, src: 'mezcla' };
}
export function unitReturn(M, p, per) {
  let ia = per === 'INI' ? (M.flows.find((f) => f.p === p) || { i: M.ia }).i : periodStart(M, per);
  ia = Math.max(ia, M.U[p].start);
  const u = M.U[p].u, T = (M.i1 - ia) / P.YEAR;
  const cum = u[M.i1] / u[ia] - 1;
  return { cum, T, r: T >= 1 ? Math.pow(1 + cum, 1 / T) - 1 : cum, annual: T >= 1, short: ia > periodStart(M, per) };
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
