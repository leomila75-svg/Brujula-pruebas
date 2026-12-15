// «Perspectiva de largo plazo» (inspirada en la Guide to the Markets de J.P. Morgan): gráficas que se actualizan solas con
// los retornos diarios del proceso de datos de la app (desde junio de 2015): rentabilidad por clase de activo año a año
// en pesos, caídas dentro de cada año frente a la rentabilidad del año y el costo de perderse los mejores días.
import { esc, fmt, fmtSigned } from './util.js';

const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fd = (d) => `${+d.slice(8, 10)} ${MES[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}`;

const ASSETS = [
  ['us_rv', 'Acciones EE.UU.', 'EE.UU.', '#3A6FD8'], ['eu_rv', 'Acciones Zona euro', 'Europa', '#5B8DEF'], ['cn_rv', 'Acciones China', 'China', '#E1694A'],
  ['em_rv', 'Acciones EM sin China', 'EM', '#E9A84B'], ['co_rv', 'Acciones Colombia', 'Colombia', '#D9C24C'], ['us_rf', 'Bonos EE.UU.', 'B. EE.UU.', '#2CB5C8'],
  ['em_rf', 'Bonos EM sin China', 'B. EM', '#3FAE7A'], ['co_rf', 'TES Colombia', 'TES', '#7BC67E'], ['co_caja', 'Efectivo en pesos', 'Efectivo', '#8090A8'],
  ['usd_caja', 'Dólar', 'Dólar', '#B9A6FF'], ['mix', 'Mezcla ilustrativa', 'Mezcla', '#ECF1F8']
];
// Mezcla ilustrativa (no es un portafolio de Porvenir): 20 % acciones EE.UU., 5 % Zona euro, 5 % EM, 10 % Colombia,
// 15 % bonos EE.UU., 30 % TES, 15 % efectivo en pesos; rebalanceo diario.
const MIX = { us_rv: 0.2, eu_rv: 0.05, em_rv: 0.05, co_rv: 0.1, us_rf: 0.15, co_rf: 0.3, co_caja: 0.15 };
export const LP_TABS = [['quilt', 'Año a año'], ['caidas', 'Caídas del año'], ['mejores', 'Mejores días']];

// Retornos diarios logarítmicos en pesos de cada bloque (o en su moneda de origen, local = true).
function series(RT, k, local = false) {
  if (k === 'mix') {
    const out = new Float64Array(RT.n);
    for (const [b, w] of Object.entries(MIX)) { const s = series(RT, b); for (let i = 0; i < RT.n; i++) out[i] += w * Math.expm1(s[i]); }
    for (let i = 0; i < RT.n; i++) out[i] = Math.log1p(out[i]);
    return out;
  }
  const B = RT.blocks[k];
  if (!B) return null;
  if (local || k.startsWith('co_')) return B.r;
  const out = new Float64Array(RT.n), fx = B.fx, cop = RT.usdcop;
  for (let i = 0; i < RT.n; i++) out[i] = B.r[i] + (fx ? fx[i] : 0) + cop[i];
  return out;
}
const memo = { key: '', v: null };
function years(RT) {
  const ys = [];
  for (let i = 0; i < RT.n; i++) { const y = +RT.dates[i].slice(0, 4); if (!ys.length || ys[ys.length - 1].y !== y) ys.push({ y, i0: i, i1: i }); else ys[ys.length - 1].i1 = i; }
  return ys.filter((x) => x.i0 > 0 || RT.dates[0].slice(5) <= '01-05');
}
function annual(RT) {
  const key = RT.gen + RT.n;
  if (memo.key === key) return memo.v;
  const ys = years(RT);
  const rows = ASSETS.map(([k]) => { const s = series(RT, k); return s ? ys.map(({ i0, i1 }) => { let a = 0; for (let i = i0; i <= i1; i++) a += s[i]; return Math.expm1(a); }) : null; });
  memo.key = key; memo.v = { ys, rows };
  return memo.v;
}

// ---------------------------------------------------------------- 1. Año a año (en pesos)
function quilt(RT) {
  const { ys, rows } = annual(RT);
  const last = RT.dates[RT.n - 1];
  const cols = ys.map((y, j) => ({ y: y.y, ytd: j === ys.length - 1 && last.slice(5) < '12-24', cells: ASSETS.map((a, i) => ({ a, v: rows[i] ? rows[i][j] : null })).filter((x) => x.v != null).sort((p, q) => q.v - p.v) })).reverse();
  const col = (cl) => `<div class="lpq-col"><b>${cl.y}${cl.ytd ? '<small>año corrido</small>' : ''}</b>${cl.cells.map(({ a, v }) => `<span class="lpq-c${a[0] === 'mix' ? ' mix' : ''}" style="--c:${a[3]}"><i>${esc(a[2])}</i>${fmtSigned(v * 100, 1)}%</span>`).join('')}</div>`;
  // Rentabilidad anualizada y volatilidad de todo el período.
  const T = (RT.n - 1) / 261;
  const stats = ASSETS.map(([k, n, s, c]) => { const x = series(RT, k); if (!x) return null; let a = 0, q = 0; for (let i = 1; i < RT.n; i++) { a += x[i]; q += x[i] * x[i]; } const m = a / (RT.n - 1); return { n, c, r: Math.expm1(a / T), vol: Math.sqrt(Math.max(0, q / (RT.n - 1) - m * m) * 261) }; }).filter(Boolean);
  const tbl = `<table class="pf-t lpq-t"><thead><tr><th>Desde ${esc(fd(RT.dates[0]).replace(/^\d+ /, ''))}</th><th>Anual</th><th>Volatilidad</th></tr></thead><tbody>${stats.map((x) => `<tr><th scope="row"><i class="lpq-d" style="--c:${x.c}"></i>${esc(x.n)}</th><td class="t-${x.r >= 0 ? 'pos' : 'neg'}">${fmtSigned(x.r * 100, 1)} %</td><td>${fmt(x.vol * 100, 1)} %</td></tr>`).join('')}</tbody></table>`;
  return `<p class="lp-q">¿Qué clase de activo ganó cada año? Nunca es la misma: por eso conviene diversificar.</p>
<div class="lpq" role="img" aria-label="Rentabilidad en pesos de cada clase de activo por año, ordenada de mayor a menor"><div class="lpq-in">${cols.map(col).join('')}</div></div>
<p class="note">Rentabilidad en pesos colombianos (acciones y bonos del exterior incluyen el movimiento del dólar), con dividendos o cupones según la serie de cada bloque. Desliza hacia la derecha para ver años anteriores.</p>${tbl}
<p class="note">Mezcla ilustrativa (no es un portafolio de Porvenir): 20 % acciones EE.UU., 5 % Zona euro, 5 % EM sin China, 10 % Colombia, 15 % bonos EE.UU., 30 % TES y 15 % efectivo en pesos.</p>`;
}

// ---------------------------------------------------------------- 2. Caídas dentro del año
function caidas(RT, which) {
  const k = which === 'co' ? 'co_rv' : 'us_rv', name = which === 'co' ? 'Acciones Colombia (en pesos)' : 'Acciones EE.UU. (en dólares)';
  const s = series(RT, k, true);
  if (!s) return '<p class="muted">Sin datos.</p>';
  const ys = years(RT).map(({ y, i0, i1 }) => { let a = 0, pk = 0, dd = 0; for (let i = i0; i <= i1; i++) { a += s[i]; pk = Math.max(pk, a); dd = Math.min(dd, a - pk); } return { y, r: Math.expm1(a), dd: Math.expm1(dd) }; });
  const W = 340, H = 190, L = 30, R = 6, T = 14, B = 22, n = ys.length;
  const top = Math.max(0.1, ...ys.map((x) => x.r)), bot = Math.min(-0.1, ...ys.map((x) => Math.min(x.r, x.dd)));
  const yv = (v) => T + (top - v) / (top - bot) * (H - T - B), bw = (W - L - R) / n;
  const grid = []; for (let v = Math.ceil(bot * 10) / 10; v <= top + 1e-9; v += 0.1) grid.push(`<line x1="${L}" x2="${W - R}" y1="${yv(v).toFixed(1)}" y2="${yv(v).toFixed(1)}" class="c-grid${Math.abs(v) < 1e-9 ? ' zero' : ''}"/><text x="${L - 3}" y="${(yv(v) + 3).toFixed(1)}" class="c-ylab" text-anchor="end">${fmt(v * 100, 0)}</text>`);
  const bars = ys.map((x, i) => { const cx = L + bw * (i + 0.5), y0 = yv(0), y1 = yv(x.r); return `<rect x="${(cx - bw * 0.32).toFixed(1)}" y="${Math.min(y0, y1).toFixed(1)}" width="${(bw * 0.64).toFixed(1)}" height="${Math.max(1, Math.abs(y1 - y0)).toFixed(1)}" rx="2" class="${x.r >= 0 ? 'lp-up' : 'lp-dn'}"/><circle cx="${cx.toFixed(1)}" cy="${yv(x.dd).toFixed(1)}" r="3.2" class="lp-dd"/><text x="${cx.toFixed(1)}" y="${H - 7}" class="c-xlab" text-anchor="middle">${String(x.y).slice(2)}</text>`; }).join('');
  const pos = ys.filter((x) => x.r > 0).length, avg = ys.reduce((a, x) => a + x.dd, 0) / n;
  return `<p class="lp-q">Aun en los años buenos hay caídas fuertes en el camino. ${esc(name)}.</p>
<div class="seg sm" role="group" aria-label="Mercado">${[['us', 'EE.UU.'], ['co', 'Colombia']].map(([v, t]) => `<button type="button" data-act="lpa" data-v="${v}" aria-pressed="${(which || 'us') === v}">${t}</button>`).join('')}</div>
<svg class="lp-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="Rentabilidad de cada año y su peor caída dentro del año">${grid.join('')}${bars}</svg>
<div class="legend left"><span><i class="sq lp-up"></i>Rentabilidad del año (%)</span><span><i class="dot lp-dd"></i>Peor caída dentro del año</span></div>
<p class="note">${pos} de ${n} años terminaron en positivo, aunque la caída promedio dentro del año fue de ${fmt(Math.abs(avg) * 100, 1)} %. Último año: hasta el ${esc(fd(RT.dates[RT.n - 1]))}.</p>`;
}

// ---------------------------------------------------------------- 3. El costo de perderse los mejores días
function mejores(RT, which) {
  const k = which === 'co' ? 'co_rv' : 'us_rv', name = which === 'co' ? 'Acciones Colombia (en pesos)' : 'Acciones EE.UU. (en dólares)';
  const s = series(RT, k, true);
  if (!s) return '<p class="muted">Sin datos.</p>';
  const sorted = Array.from(s).sort((a, b) => b - a), tot = s.reduce((a, b) => a + b, 0), T = (RT.n - 1) / 261;
  const rows = [0, 10, 20, 30].map((m) => { const a = tot - sorted.slice(0, m).reduce((x, y) => x + y, 0); return { m, v: 100 * Math.exp(a), r: Math.expm1(a / T) }; });
  const mx = Math.max(...rows.map((x) => x.v));
  const li = rows.map((x) => `<li><span>${x.m ? `Sin los ${x.m} mejores días` : 'Siempre invertido'}</span><span class="pv-bar"><i class="${x.m ? 'lp-miss' : 'lp-full'}" style="width:${(x.v / mx * 100).toFixed(1)}%"></i></span><b>${fmt(x.v, 0)}</b><small class="t-${x.r >= 0 ? 'pos' : 'neg'}">${fmtSigned(x.r * 100, 1)} % anual</small></li>`).join('');
  return `<p class="lp-q">Salirse del mercado para evitar las caídas suele costar caro: los mejores días llegan cerca de los peores. ${esc(name)}: cuánto valen hoy 100 invertidos el ${esc(fd(RT.dates[0]))}.</p>
<div class="seg sm" role="group" aria-label="Mercado">${[['us', 'EE.UU.'], ['co', 'Colombia']].map(([v, t]) => `<button type="button" data-act="lpa" data-v="${v}" aria-pressed="${(which || 'us') === v}">${t}</button>`).join('')}</div>
<ul class="lp-mb">${li}</ul><p class="note">${fmt(RT.n, 0)} sesiones hasta el ${esc(fd(RT.dates[RT.n - 1]))}. Sin impuestos ni comisiones; en la moneda de origen.</p>`;
}

export function lpCard(c) {
  const RT = c.D.ret;
  if (!RT || !RT.blocks || !RT.n) return '';
  const tab = LP_TABS.some(([v]) => v === c.S.lp) ? c.S.lp : 'quilt', which = c.S.lpa === 'co' ? 'co' : 'us';
  let body = '';
  try { body = tab === 'caidas' ? caidas(RT, which) : tab === 'mejores' ? mejores(RT, which) : quilt(RT); } catch (e) { console.error(e); body = '<p class="muted">No se pudo calcular.</p>'; }
  return `<section class="card lp"><div class="card-h"><h2>Perspectiva de largo plazo</h2></div>
<div class="seg mk" role="group" aria-label="Gráfica">${LP_TABS.map(([v, t]) => `<button type="button" data-act="lp" data-v="${v}" aria-pressed="${v === tab}">${t}</button>`).join('')}</div>
${body}<p class="foot">Datos: retornos diarios del proceso de datos de la app (fuentes públicas por bloque; ver Portafolio). Información de mercado, no recomendación de inversión.</p></section>`;
}
