// Valoración › activos de la región (v5.3 p22, pedido de Leonardo del 24-dic): debajo del mapa y del puntaje de la
// región, filas con el nombre y la valoración de más activos: los sectores y las mayores empresas que sigue Utilidades,
// con su P/U adelantado, la prima o el descuento frente al P/U del índice de la región, el crecimiento esperado de la
// utilidad y el PEG (P/U dividido por el crecimiento).
import { esc, fmt, fmtSigned, infoNote } from './util.js';
import { scopeName } from './indices.js';

const NOMBRES = {
  '2330.TW': 'TSMC', '005930.KS': 'Samsung', '000660.KS': 'SK Hynix', '2222.SR': 'Saudi Aramco', 'RELIANCE.NS': 'Reliance',
  '2454.TW': 'MediaTek', '2317.TW': 'Foxconn', 'HDFCBANK.NS': 'HDFC Bank', 'ICICIBANK.NS': 'ICICI Bank', 'INFY.NS': 'Infosys',
  'TCS.NS': 'Tata Consultancy', '005380.KS': 'Hyundai', '035420.KS': 'Naver', 'PETR4.SA': 'Petrobras', 'ITUB4.SA': 'Itaú',
  'VALE3.SA': 'Vale', 'BBAS3.SA': 'Banco do Brasil', 'AMXB.MX': 'América Móvil', 'WALMEX.MX': 'Walmex', 'FEMSAUBD.MX': 'Femsa',
  'GFNORTEO.MX': 'Banorte', '0700.HK': 'Tencent', '9988.HK': 'Alibaba', '1398.HK': 'ICBC', '0939.HK': 'China Construction Bank',
  '600519.SS': 'Kweichow Moutai', '0941.HK': 'China Mobile', '0857.HK': 'PetroChina', '3690.HK': 'Meituan', '1211.HK': 'BYD',
  '1288.HK': 'Agricultural Bank of China', '3988.HK': 'Bank of China', 'ASML.AS': 'ASML', 'MC.PA': 'LVMH', 'SAP.DE': 'SAP',
  'SIE.DE': 'Siemens', 'OR.PA': "L'Oréal", 'ITX.MC': 'Inditex', 'TTE.PA': 'TotalEnergies', 'ALV.DE': 'Allianz', 'AIR.PA': 'Airbus',
  'IBE.MC': 'Iberdrola', 'SAN.MC': 'Santander', 'RMS.PA': 'Hermès', 'SU.PA': 'Schneider Electric', 'DTE.DE': 'Deutsche Telekom',
  'RHM.DE': 'Rheinmetall', 'EC': 'Ecopetrol', 'CIB': 'Grupo Cibest', 'ISA.CL': 'ISA', 'GRUPOSURA.CL': 'Grupo Sura',
  'GEB.CL': 'Grupo Energía Bogotá', 'PFDAVVNDA.CL': 'Davivienda', 'AVAL': 'Grupo Aval', 'GRUPOARGOS.CL': 'Grupo Argos',
  'CEMARGOS.CL': 'Cementos Argos', 'BOGOTA.CL': 'Banco de Bogotá', 'CORFICOLCF.CL': 'Corficolombiana', 'CELSIA.CL': 'Celsia',
  'PROMIGAS.CL': 'Promigas', 'MINEROS.CL': 'Mineros', 'GOOGL': 'Alphabet', 'META': 'Meta', 'BRK-B': 'Berkshire Hathaway', 'JPM': 'JP Morgan'
};
export function shortName(e) {
  let n = NOMBRES[e.s] || e.n || e.s;
  n = n.trim().replace(/[,.]?\s+(Inc\.?|Incorporated|Corporation|Corp\.?|Company|Co\.|Ltd\.?|LTD\.?|LIMITED|Limited|PLC|plc|S\.A\.|SA|AG|SE|N\.V\.|NV|Holdings?|Group|& Co\.?)$/, '');
  n = n.replace(/[,.]?\s+(Inc\.?|Corporation|Corp\.?|Platforms|Technologies|Technology)$/i, '');
  return n === n.toUpperCase() ? n.toLowerCase().replace(/\b\p{L}/gu, (m) => m.toUpperCase()) : n;
}
const LATAM = /\.(SA|MX|SN|LM|BA)$/, ASIA = /\.(TW|TWO|KS|KQ|NS|BO|JK|BK|SI|KL)$/;
export function companiesOf(U, scope) {
  const E = (U && U.empresas) || [];
  let xs;
  if (scope === 'us') xs = E.filter((e) => e.reg === 'us');
  else if (scope === 'eu' || scope === 'cn' || scope === 'colombia') xs = E.filter((e) => e.reg === scope);
  else if (scope === 'latam') xs = E.filter((e) => e.reg === 'em' && LATAM.test(e.s));
  else if (scope === 'asia') xs = E.filter((e) => e.reg === 'em' && ASIA.test(e.s));
  else if (scope === 'em') xs = E.filter((e) => e.reg === 'em');
  else xs = E.slice();
  return xs.sort((a, b) => (b.cap || 0) - (a.cap || 0));
}
const peOf = (e) => (e.pe_fwd > 0 && e.pe_fwd < 150 ? e.pe_fwd : e.pe_tr > 0 && e.pe_tr < 150 ? e.pe_tr : null);
// P/U de un grupo: armónico ponderado por capitalización (como se calcula el P/U de un índice).
function groupPe(xs) {
  let c = 0, e = 0;
  for (const x of xs) { const p = peOf(x); if (p && x.cap) { c += x.cap; e += x.cap / p; } }
  return e > 0 ? c / e : null;
}
function groupG(xs) {
  let c = 0, s = 0;
  for (const x of xs) if (x.g1 != null && Math.abs(x.g1) < 200 && x.cap) { c += x.cap; s += x.cap * x.g1; }
  return c > 0 ? s / c : null;
}
const VAL_REG = { us: 'us', eu: 'ez', cn: 'cn', em: 'em', latam: 'la', asia: 'as', colombia: 'co' };
const lastOf = (s) => (s && s.length ? s[s.length - 1][1] : null);
// Prima frente al índice: barra centrada en 0 (−50 % a +50 %); color por zona (descuento, neutral, prima alta).
function zOf(pr) { return pr == null ? 'na' : pr < -0.15 ? 'z0' : pr < -0.05 ? 'z1' : pr <= 0.15 ? 'z2' : pr <= 0.35 ? 'z3' : 'z4'; }
function prBar(pr) {
  if (pr == null) return '<span class="va-bar" aria-hidden="true"></span>';
  const v = Math.max(-0.5, Math.min(0.5, pr)), w = Math.abs(v) * 100, l = v < 0 ? 50 - w : 50;
  return `<span class="va-bar" aria-hidden="true"><i class="${zOf(pr)}" style="left:${l.toFixed(1)}%;width:${Math.max(1.5, w).toFixed(1)}%"></i></span>`;
}
function row(name, sub, pe, pr, g, v = '') {
  const peg = pe && g > 0 ? pe / g : null;
  const inner = `<span class="va-n"><b>${esc(name)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>
<span class="va-pe">${pe ? `${fmt(pe, 1)}x` : '—'}</span>${prBar(pr)}<span class="va-pr ${zOf(pr)}">${pr == null ? '—' : `${fmtSigned(pr * 100, 0)} %`}</span>
<span class="va-g">${g == null ? '—' : `${fmtSigned(g, 0)} %`}</span><span class="va-peg">${peg == null ? '—' : fmt(peg, 1)}</span>`;
  return v ? `<li><button type="button" class="va-row" data-act="ut-co" data-v="${esc(v)}" aria-label="${esc(name)}: P/U ${pe ? fmt(pe, 1) : 'sin dato'}">${inner}</button></li>` : `<li><div class="va-row">${inner}</div></li>`;
}
export function assetsCard(c) {
  const scope = c.ui.scope, U = c.D.ute, R = c.D.val && c.D.val.R && c.D.val.R[VAL_REG[scope]];
  const xs = companiesOf(U, scope);
  if (!xs.length) return `<section class="card va"><h2>Activos de la región</h2><p class="muted">${U ? 'Sin empresas en esta región.' : 'Cargando empresas…'}</p></section>`;
  const idxPe = lastOf(R && R.rv) || groupPe(xs);
  const idxName = (R && R.meta && R.meta.rv && R.meta.rv.nombre) || 'índice de la región';
  const pr = (pe) => (pe && idxPe ? pe / idxPe - 1 : null);
  const secs = {};
  for (const e of xs) (secs[e.sec] = secs[e.sec] || []).push(e);
  const capT = xs.reduce((a, e) => a + (e.cap || 0), 0) || 1;
  const sRows = Object.entries(secs).map(([sec, v]) => ({ sec, v, cap: v.reduce((a, e) => a + (e.cap || 0), 0) }))
    .sort((a, b) => b.cap - a.cap).slice(0, 8)
    .map((S) => { const pe = groupPe(S.v); return row(S.sec, `${fmt(S.cap / capT * 100, 0)} % · ${S.v.length} ${S.v.length === 1 ? 'empresa' : 'empresas'}`, pe, pr(pe), groupG(S.v)); }).join('');
  const eRows = xs.slice(0, 12).map((e) => { const pe = peOf(e); return row(shortName(e), e.sec, pe, pr(pe), e.g1 != null && Math.abs(e.g1) < 200 ? e.g1 : null, `${e.s}|${e.reg}|${e.sec}`); }).join('');
  const n = infoNote('Activos de la región', `<p><b>P/U</b>: precio sobre utilidad esperada de los próximos 12 meses (si no hay, la de los últimos 12). En sectores, el P/U del grupo ponderado por capitalización, como se calcula el de un índice. <b>Prima</b>: cuánto más caro (o más barato) está frente al P/U del índice de la región (${esc(idxName)}: ${idxPe ? fmt(idxPe, 1) + 'x' : '—'}). <b>Crec.</b>: crecimiento esperado de la utilidad por acción el próximo año (consenso de analistas). <b>PEG</b>: P/U dividido por ese crecimiento; cerca de 1 o menos suele leerse como precio razonable para su crecimiento. Datos de Yahoo Finance de las mayores empresas de la región (las de Utilidades). Una prima no significa que la acción esté cara frente a su propia historia: compara con el índice de hoy.</p>`);
  const head = '<div class="va-h" aria-hidden="true"><span></span><span>P/U</span><span>Prima vs. índice</span><span></span><span>Crec.</span><span>PEG</span></div>';
  return `<section class="card va"><div class="card-h"><h2>Activos · ${esc(scopeName(scope))}${n.btn}</h2></div>${n.div}
<p class="note pre">Índice de referencia: ${esc(idxName)}${idxPe ? ` · P/U ${fmt(idxPe, 1)}x` : ''}.</p>
<h3 class="lec-h">Por sector</h3>${head}<ul class="va-l">${sRows}</ul>
<h3 class="lec-h">Mayores empresas</h3>${head}<ul class="va-l">${eRows}</ul>
<div class="zb-lab va-zl" aria-hidden="true"><span>Descuento</span><span>En línea</span><span>Prima alta</span></div></section>`;
}
