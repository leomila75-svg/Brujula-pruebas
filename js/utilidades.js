// Utilidades (v5.1, pedido de Leonardo el 15-dic-2026): lo que ganan las empresas, lo esperado frente a lo observado.
//  1. Temporada de resultados de EE.UU. (S&P 500, FactSet Earnings Insight): % que reportó, % que superó lo esperado y
//     sorpresa agregada frente a sus promedios de 5 y 10 años, crecimiento esperado al cierre del trimestre frente al
//     observado, ingresos y lo que se espera para el trimestre siguiente y los años calendario.
//  2. Esperado frente a observado, trimestre a trimestre (S&P 500).
//  3. Utilidades esperadas a 12 meses del S&P 500 (semanal) y sus revisiones.
//  4. Por región (fichas MSCI): crecimiento esperado hace 12 meses frente al observado en esos 12 meses, crecimiento
//     esperado para los próximos 12 meses y revisiones de las utilidades esperadas a 3 meses.
// Datos: datos/utilidades.json del repositorio de datos (proceso «Utilidades de las empresas», diario).
import { esc, fmt, fmtSigned, infoNote } from './util.js';
import { fmtDate } from './charts.js';

const REG = ['global', 'us', 'eu', 'cn', 'em', 'colombia'];
const SHORT = { global: 'Global', us: 'EE.UU.', eu: 'Zona euro', cn: 'China', em: 'EM sin China', colombia: 'Colombia' };
const ok = (v) => v != null && isFinite(v);
const pc = (v, d = 1) => (ok(v) ? `${fmtSigned(v, d)} %` : '—');
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fd = (d) => (d ? `${+d.slice(8, 10)} ${MES[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '');
const qName = (q) => String(q || '').replace(/^Q(\d) (\d{4})$/, '$1T $2');
const MONTHS_EN = { january: 0, february: 1, march: 2, april: 3, may: 4, june: 5, july: 6, august: 7, september: 8, october: 9, november: 10, december: 11 };
const fdEn = (t) => { const m = String(t || '').toLowerCase().match(/([a-z]+)\s+(\d{1,2})/); return m && MONTHS_EN[m[1]] != null ? `${+m[2]} ${MES[MONTHS_EN[m[1]]]}` : ''; };

export const UT_METHOD = `<p><b>Qué muestra.</b> Lo que ganan las empresas cotizadas: las utilidades por acción que esperan los analistas y las que se publican, y su crecimiento frente al mismo período del año anterior.</p>
<p><b>Temporada de resultados (EE.UU.).</b> Del informe semanal Earnings Insight de FactSet sobre el S&amp;P 500: qué porcentaje de las empresas ya publicó, cuántas superaron lo esperado y por cuánto (sorpresa agregada), frente a sus promedios de 5 y 10 años. <b>Esperado</b> = crecimiento que se esperaba al cierre del trimestre; <b>observado</b> = crecimiento con lo ya publicado y lo estimado para las que faltan (FactSet lo llama «blended»).</p>
<p><b>Por región.</b> Con las fichas mensuales de MSCI (P/U de los últimos 12 meses y P/U esperado a 12 meses) y el precio del índice: utilidades esperadas a 12 meses = precio ÷ P/U esperado; utilidades de los últimos 12 meses = precio ÷ P/U de 12 meses. <b>Crecimiento esperado</b> = P/U de 12 meses ÷ P/U esperado − 1. <b>Observado</b> = utilidades de los últimos 12 meses de hoy frente a las de hace un año. <b>Revisión</b> = cambio de las utilidades esperadas a 12 meses en 3 o 12 meses.</p>
<p class="muted">Precios: los del índice (S&amp;P 500) o del ETF que lo replica; para Colombia, el COLCAP como aproximación del MSCI Colombia. Los índices MSCI van en dólares; Colombia, en pesos. Son fuentes públicas para uso personal: para mostrarlo a clientes hacen falta datos con licencia.</p>`;

// ---------- Gráficos (SVG con rótulos directos) ----------
// Anillo: porcentaje de empresas que ya publicó.
function ring(p) {
  const r = 30, L = 2 * Math.PI * r, f = ok(p) ? Math.max(0, Math.min(100, p)) / 100 : 0;
  return `<svg class="ut-ring" viewBox="0 0 76 76" role="img" aria-label="${ok(p) ? `${fmt(p, 0)} % de las empresas ya publicó` : 'Sin dato'}">
<circle cx="38" cy="38" r="${r}" class="rg-bg"/><circle cx="38" cy="38" r="${r}" class="rg-fg" stroke-dasharray="${(L * f).toFixed(1)} ${L.toFixed(1)}" transform="rotate(-90 38 38)"/>
<text x="38" y="42" class="rg-v">${ok(p) ? `${fmt(p, 0)}%` : '—'}</text></svg>`;
}
// Viñeta: valor de hoy frente a los promedios de 5 y 10 años (marcas).
function bullet(v, a5, a10, max, unit, label) {
  const X = (x) => Math.max(0, Math.min(100, (x / max) * 100)).toFixed(1);
  const mk = (x, t) => (ok(x) ? `<i class="bl-mk" style="left:${X(x)}%" title="${t}"></i>` : '');
  // La barra va en un solo color (la cifra es buena o mala por sí misma); el veredicto frente al promedio va en texto.
  const vs = ok(v) && ok(a5) ? (Math.abs(v - a5) < 0.5 ? ['', 'En línea con su promedio de 5 años'] : v > a5 ? ['up', '▲ Por encima de su promedio de 5 años'] : ['dn', '▼ Por debajo de su promedio de 5 años']) : null;
  return `<div class="bl" role="img" aria-label="${esc(`${label}: ${fmt(v, 1)}${unit}; promedio 5 años ${fmt(a5, 1)}${unit}; 10 años ${fmt(a10, 1)}${unit}`)}">
<div class="bl-h"><span>${esc(label)}${vs ? `<small class="bl-v ${vs[0]}">${vs[1]}</small>` : ''}</span><b>${ok(v) ? `${fmt(v, unit === '%' ? 0 : 1)} %` : '—'}</b></div>
<div class="bl-t"><i class="bl-b" style="width:${ok(v) ? X(v) : 0}%"></i>${mk(a5, '5 años')}${mk(a10, '10 años')}</div>
<div class="bl-l"><span>Promedio 5 años: ${ok(a5) ? `${fmt(a5, 1)} %` : '—'}</span><span>10 años: ${ok(a10) ? `${fmt(a10, 1)} %` : '—'}</span></div></div>`;
}
// Dos barras en la misma escala: esperado (contorno) y observado (relleno).
function pair(esp, obs, labEsp, labObs) {
  const vals = [esp, obs].filter(ok);
  if (!vals.length) return '<p class="muted">Sin datos todavía.</p>';
  const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), rg = hi - lo || 1;
  const bar = (v, cls, lab) => {
    if (!ok(v)) return `<div class="pr-r"><span class="pr-l">${lab}</span><span class="pr-t"></span><b>—</b></div>`;
    const z = ((0 - lo) / rg) * 100, w = (Math.abs(v) / rg) * 100, left = v >= 0 ? z : z - w;
    return `<div class="pr-r"><span class="pr-l">${lab}</span><span class="pr-t"><i class="pr-z" style="left:${z.toFixed(1)}%"></i><i class="pr-b ${cls}" style="left:${left.toFixed(1)}%;width:${Math.max(1.5, w).toFixed(1)}%"></i></span><b>${pc(v)}</b></div>`;
  };
  return `<div class="pr">${bar(esp, 'esp', labEsp)}${bar(obs, 'obs', labObs)}</div>`;
}
const diffTxt = (esp, obs) => {
  if (!ok(esp) || !ok(obs)) return '';
  const d = obs - esp;
  if (Math.abs(d) < 0.3) return '<p class="ut-dif">En línea con lo esperado.</p>';
  return `<p class="ut-dif ${d > 0 ? 'up' : 'dn'}">${d > 0 ? '▲' : '▼'} ${fmt(Math.abs(d), 1)} puntos ${d > 0 ? 'mejor' : 'peor'} de lo esperado</p>`;
};

// Barras agrupadas por trimestre: esperado (contorno) y observado (relleno), con la diferencia arriba.
function quarters(T) {
  const xs = T.filter((t) => ok(t.crec_obs)).slice(-8);
  if (xs.length < 2) return '';
  const W = 340, H = 178, top = 26, bot = 30, left = 6, right = 6;
  const vals = xs.flatMap((t) => [t.crec_esp, t.crec_obs]).filter(ok);
  const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals) * 1.08, rg = hi - lo || 1;
  const Y = (v) => top + (1 - (v - lo) / rg) * (H - top - bot);
  const slot = (W - left - right) / xs.length, bw = Math.min(14, slot * 0.3);
  const g = xs.map((t, i) => {
    const cx = left + slot * (i + 0.5), x1 = cx - bw - 1, x2 = cx + 1;
    const rect = (x, v, cls) => (ok(v) ? `<rect x="${x.toFixed(1)}" y="${Math.min(Y(v), Y(0)).toFixed(1)}" width="${bw.toFixed(1)}" height="${Math.max(1, Math.abs(Y(v) - Y(0))).toFixed(1)}" rx="2" class="${cls}"/>` : '');
    const d = ok(t.crec_esp) ? t.crec_obs - t.crec_esp : null;
    const lab = ok(d) ? `<text x="${cx.toFixed(1)}" y="${(Math.min(Y(t.crec_obs), Y(t.crec_esp ?? 0)) - 6).toFixed(1)}" class="qd ${d >= 0 ? 'up' : 'dn'}">${fmtSigned(d, 1)}</text>` : '';
    return `${rect(x1, t.crec_esp, 'qb esp')}${rect(x2, t.crec_obs, 'qb obs')}${lab}<text x="${cx.toFixed(1)}" y="${H - 12}" class="qx">${esc(qName(t.q).replace(' 20', " '"))}</text>`;
  }).join('');
  const desc = xs.map((t) => `${qName(t.q)}: esperado ${pc(t.crec_esp)}, observado ${pc(t.crec_obs)}`).join('; ');
  return `<svg class="ut-q" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(desc)}"><line x1="0" x2="${W}" y1="${Y(0).toFixed(1)}" y2="${Y(0).toFixed(1)}" class="q0"/>${g}</svg>`;
}

// Línea de las utilidades esperadas a 12 meses (con área tenue y rótulos del inicio y el final).
function line(pts, { W = 340, H = 150, unit = '', dec = 0, base = false } = {}) {
  if (!pts || pts.length < 3) return '';
  const top = 16, bot = 22, left = 4, right = 4;
  const vs = pts.map((p) => p[1]);
  let lo = Math.min(...vs), hi = Math.max(...vs); const pad = (hi - lo) * 0.12 || 1; lo -= pad; hi += pad;
  const t0 = Date.parse(pts[0][0]), t1 = Date.parse(pts[pts.length - 1][0]), tr = t1 - t0 || 1;
  const X = (d) => left + ((Date.parse(d) - t0) / tr) * (W - left - right), Y = (v) => top + (1 - (v - lo) / (hi - lo)) * (H - top - bot);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join('');
  const area = `${d}L${X(pts[pts.length - 1][0]).toFixed(1)} ${H - bot}L${X(pts[0][0]).toFixed(1)} ${H - bot}Z`;
  const years = [];
  for (let y = +pts[0][0].slice(0, 4) + 1; y <= +pts[pts.length - 1][0].slice(0, 4); y++) {
    const x = X(`${y}-01-01`);
    years.push(`<line x1="${x.toFixed(1)}" x2="${x.toFixed(1)}" y1="${top}" y2="${H - bot}" class="lg"/><text x="${x.toFixed(1)}" y="${H - 6}" class="lx">${y}</text>`);
  }
  const a = pts[0], b = pts[pts.length - 1];
  const bl = base ? `<line x1="${left}" x2="${W - right}" y1="${Y(100).toFixed(1)}" y2="${Y(100).toFixed(1)}" class="lb"/>` : '';
  return `<svg class="ut-l" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(`De ${fmt(a[1], dec)}${unit} (${fd(a[0])}) a ${fmt(b[1], dec)}${unit} (${fd(b[0])})`)}">
${years.join('')}${bl}<path d="${area}" class="la"/><path d="${d}" class="ll"/>
<circle cx="${X(b[0]).toFixed(1)}" cy="${Y(b[1]).toFixed(1)}" r="4" class="ld"/>
<text x="${(X(a[0]) + 2).toFixed(1)}" y="${(Y(a[1]) - 7).toFixed(1)}" class="lv s">${fmt(a[1], dec)}${unit}</text>
<text x="${(X(b[0]) - 2).toFixed(1)}" y="${(Y(b[1]) - 9).toFixed(1)}" class="lv e">${fmt(b[1], dec)}${unit}</text></svg>`;
}
const rev = (v, lab) => (ok(v) ? `<span class="ut-rev ${v > 0.2 ? 'up' : v < -0.2 ? 'dn' : ''}"><small>${lab}</small><b>${v > 0.2 ? '▲' : v < -0.2 ? '▼' : '•'} ${fmtSigned(v, 1)} %</b></span>` : `<span class="ut-rev"><small>${lab}</small><b>—</b></span>`);
const epsRev = (h, dias) => {
  if (!h || h.length < 3) return null;
  const u = h[h.length - 1], lim = new Date(Date.parse(u[0]) - dias * 864e5).toISOString().slice(0, 10);
  const c = h.filter((p) => p[0] <= lim).pop();
  return c ? (u[1] / c[1] - 1) * 100 : null;
};

// ---------- Tarjetas ----------
function seasonCard(S) {
  const A = S.temporada, P = S.previa;
  const anual = S.anual || (A && A.anual) || [];
  const sig = P || (A && A.siguiente);
  const nxt = `${sig && !P && ok(sig.crec_esp) ? `<li><span>${esc(qName(sig.trimestre))}</span><b>${pc(sig.crec_esp)}</b></li>` : ''}${anual.filter((x) => ok(x.crec_esp)).map((x) => `<li><span>Año ${x.anio}</span><b>${pc(x.crec_esp)}</b></li>`).join('')}`;
  // Entre temporadas: la previa del trimestre que viene (esperado al inicio frente a esperado hoy).
  const prev = P && ok(P.crec_esp) ? `<div class="ut-prev"><h3 class="lec-h">Próxima temporada · ${esc(qName(P.trimestre))}</h3>
${ok(P.inicio) ? `${pair(P.inicio, P.crec_esp, `Esperado${P.fecha_inicio ? ` al ${esc(fdEn(P.fecha_inicio))}` : ' al inicio'}`, 'Esperado hoy')}${revTxt(P.inicio, P.crec_esp)}` : `<p class="ut-ing">Crecimiento esperado: <b>${pc(P.crec_esp)}</b>.</p>`}
<p class="note">Las empresas empiezan a publicar unas dos semanas después del cierre del trimestre.</p></div>` : '';
  if (!A || !A.trimestre) {
    return `<section class="card ut"><div class="card-h"><h2>Temporada de resultados<span class="h-sub">EE.UU. · S&amp;P 500</span></h2></div>${prev || '<p class="muted">Todavía no hay datos del informe de FactSet.</p>'}
${nxt ? `<h3 class="lec-h">Lo que se espera</h3><ul class="ut-next">${nxt}</ul>` : ''}</section>`;
  }
  const q = qName(A.trimestre), fe = fdEn(A.fecha_esp);
  const done = A.cerrada || (ok(A.reportado) && A.reportado >= 97);
  const head = A.cerrada ? `Última temporada completa · ${esc(q)}` : `${esc(q)} · en curso`;
  return `<section class="card ut" aria-labelledby="h-ut-t"><div class="card-h"><h2 id="h-ut-t">Temporada de resultados<span class="h-sub">EE.UU. · S&amp;P 500 · ${head}</span></h2></div>
<div class="ut-top">${ring(A.reportado)}<div class="ut-top-t"><b>${ok(A.reportado) ? `${fmt(A.reportado, 0)} % ${A.cerrada ? 'había publicado' : 'ya publicó'}` : 'Temporada'}</b><small>${A.cerrada ? `Último informe de esa temporada: ${esc(fd(A.informe))}` : `${done ? 'Temporada casi completa' : 'Temporada en curso'} · informe del ${esc(fd(A.informe))}`}</small></div></div>
${bullet(A.superan, A.superan5, A.superan10, 100, '%', 'Superaron lo esperado (utilidades)')}
${ok(A.sorpresa) ? bullet(A.sorpresa, A.sorpresa5, A.sorpresa10, Math.max(12, (A.sorpresa || 0) * 1.3, (A.sorpresa5 || 0) * 1.3), ' %', 'Sorpresa agregada (cuánto por encima de lo esperado)') : ''}
<h3 class="lec-h">Crecimiento de las utilidades del trimestre</h3>
${pair(A.crec_esp, A.crec_obs, `Esperado${fe ? ` al ${esc(fe)}` : ''}`, 'Observado')}${diffTxt(A.crec_esp, A.crec_obs)}
${ok(A.ingresos_obs) ? `<p class="ut-ing">Ingresos: crecen <b>${pc(A.ingresos_obs)}</b>${ok(A.ingresos_superan) ? ` · ${fmt(A.ingresos_superan, 0)} % de las empresas superó lo esperado` : ''}.</p>` : ''}
${prev}${nxt ? `<h3 class="lec-h">Lo que se espera ahora</h3><ul class="ut-next">${nxt}</ul>` : ''}
<p class="foot">Fuente: FactSet, Earnings Insight (${esc(fd(A.informe))}${S.ultimo && S.ultimo.informe && S.ultimo.informe !== A.informe ? ` y ${esc(fd(S.ultimo.informe))}` : ''}). Crecimiento frente al mismo trimestre del año anterior.</p></section>`;
}
// Revisión de lo esperado (al inicio frente a hoy).
const revTxt = (a, b) => {
  if (!ok(a) || !ok(b)) return '';
  const d = b - a;
  if (Math.abs(d) < 0.3) return '<p class="ut-dif">Sin cambios en lo esperado.</p>';
  return `<p class="ut-dif ${d > 0 ? 'up' : 'dn'}">${d > 0 ? '▲ Revisado al alza' : '▼ Revisado a la baja'} en ${fmt(Math.abs(d), 1)} puntos</p>`;
};
function historyCard(T) {
  const svg = quarters(T || []);
  const body = svg ? `${svg}<div class="legend left"><span><i class="sq esp"></i>Esperado al cierre del trimestre</span><span><i class="sq obs"></i>Observado</span></div>
<p class="note">Arriba de cada par: diferencia en puntos (observado − esperado). Cada trimestre, con el informe de unas 10 semanas después de su cierre.</p>`
    : '<p class="muted">En construcción: el historial se arma con los informes de FactSet de los trimestres anteriores.</p>';
  return `<section class="card ut"><div class="card-h"><h2>Esperado frente a observado<span class="h-sub">Crecimiento por trimestre · S&amp;P 500</span></h2></div>${body}</section>`;
}
function epsCard(S) {
  const h = (S && S.eps_fwd_hist) || [];
  const svg = line(h, { dec: 0 });
  if (!svg) return '';
  return `<section class="card ut"><div class="card-h"><h2>Utilidades esperadas a 12 meses<span class="h-sub">S&amp;P 500 · US$ por acción</span></h2></div>
<div class="ut-revs">${rev(epsRev(h, 91), 'Revisión 3 meses')}${rev(epsRev(h, 365), 'Revisión 12 meses')}</div>${svg}
<p class="note">Suma de lo que los analistas esperan que ganen las empresas del índice en los próximos 12 meses (precio ÷ P/U esperado, FactSet), semanal. Si sube, las expectativas mejoran.</p></section>`;
}
// Por región: esperado hace 12 meses frente a observado (mancuerna), esperado para los próximos 12 meses y revisión.
function regionsCard(R) {
  const xs = REG.map((k) => [k, R[k]]).filter(([, x]) => x);
  if (!xs.length) return '';
  const vals = xs.flatMap(([, x]) => [x.esp_hace12, x.crec_obs]).filter(ok);
  const lo = Math.min(0, ...vals), hi = Math.max(5, ...vals) * 1.04, rg = hi - lo;
  const P = (v) => (((v - lo) / rg) * 100).toFixed(1);
  const rows = xs.map(([k, x]) => {
    const has = ok(x.crec_obs) && ok(x.esp_hace12);
    const d = has ? x.crec_obs - x.esp_hace12 : null;
    const db = has ? `<span class="db-t"><i class="db-z" style="left:${P(0)}%"></i><i class="db-l ${d >= 0 ? 'up' : 'dn'}" style="left:${P(Math.min(x.crec_obs, x.esp_hace12))}%;width:${(Math.abs(d) / rg * 100).toFixed(1)}%"></i><i class="db-e" style="left:${P(x.esp_hace12)}%"></i><i class="db-o" style="left:${P(x.crec_obs)}%"></i></span>`
      : '<span class="db-t na"></span>';
    const lab = `${SHORT[k]}: esperado hace 12 meses ${pc(x.esp_hace12)}, observado ${pc(x.crec_obs)}, esperado próximos 12 meses ${pc(x.crec_esp)}, revisión 3 meses ${pc(x.rev3m)}`;
    const r3 = ok(x.rev3m) ? `<span class="${x.rev3m > 0.2 ? 'up' : x.rev3m < -0.2 ? 'dn' : ''}">${x.rev3m > 0.2 ? '▲' : x.rev3m < -0.2 ? '▼' : '•'} ${fmtSigned(x.rev3m, 1)} % en 3 meses</span>` : '';
    return `<li><button type="button" class="ur" data-act="ut-reg" data-v="${k}" aria-label="${esc(lab)}">
<span class="ur-top"><b>${esc(SHORT[k])}</b><span class="ur-f"><small>Próx. 12 m</small><b>${pc(x.crec_esp)}</b></span></span>${db}
<span class="ur-sub"><span>${has ? `${pc(x.esp_hace12)} → <b class="${d >= 0 ? 'up' : 'dn'}">${pc(x.crec_obs)}</b>` : 'Falta la historia de 12 meses'}</span>${r3}</span></button></li>`;
  }).join('');
  const f = xs.map(([, x]) => x.fecha).filter(Boolean).sort().pop();
  return `<section class="card ut" aria-labelledby="h-ut-r"><div class="card-h"><h2 id="h-ut-r">Por región<span class="h-sub">Crecimiento de las utilidades en 12 meses</span></h2></div>
<ul class="urs">${rows}</ul>
<div class="db-ax" aria-hidden="true"><span style="left:${P(0)}%">0 %</span><span style="left:100%">${fmtSigned(hi, 0)} %</span>${lo < 0 ? `<span style="left:0%">${fmtSigned(lo, 0)} %</span>` : ''}</div>
<div class="legend left"><span><i class="dot esp"></i>Esperado hace 12 meses</span><span><i class="dot obs"></i>Observado (últimos 12 meses)</span></div>
<p class="note">La línea va de lo que se esperaba hace 12 meses (círculo) a lo observado (punto): verde si fue mejor, roja si fue peor. «Próx. 12 m»: crecimiento que se espera hoy; a la derecha, cuánto cambiaron esas expectativas en 3 meses. Toca una región para ver su detalle. Fichas MSCI${f ? ` al ${esc(fd(f))}` : ''}.</p></section>`;
}

export function utRegSheet(c, k) {
  const U = c.D.ut, x = U && U.regiones && U.regiones[k];
  if (!x) return `<h2>Utilidades · ${esc(SHORT[k] || k)}</h2><p class="muted">Sin datos todavía.</p>`;
  const has = ok(x.crec_obs) && ok(x.esp_hace12);
  return `<h2>Utilidades · ${esc(SHORT[k])}</h2><p class="muted">${esc(String(x.nombre || '').replace(/^.*\((.*)\)$/, '$1'))}${x.moneda ? ` · en ${x.moneda === 'COP' ? 'pesos' : 'dólares'}` : ''}${x.fecha ? ` · ${esc(fd(x.fecha))}` : ''}</p>
<h3 class="lec-h">Últimos 12 meses: esperado frente a observado</h3>
${has ? `${pair(x.esp_hace12, x.crec_obs, `Esperado (${esc(fd(x.fecha_hace12))})`, `Observado${x.fecha_obs ? ` (${esc(fd(x.fecha_obs))})` : ''}`)}${diffTxt(x.esp_hace12, x.crec_obs)}` : '<p class="muted">En construcción: falta la historia de 12 meses del P/U de esta región.</p>'}
<h3 class="lec-h">Próximos 12 meses</h3>
<div class="ut-revs">${`<span class="ut-rev"><small>Crecimiento esperado</small><b>${pc(x.crec_esp)}</b></span>`}${rev(x.rev3m, 'Revisión 3 meses')}${rev(x.rev12m, 'Revisión 12 meses')}</div>
${x.eps_idx && x.eps_idx.length > 2 ? `<h3 class="lec-h">Utilidades esperadas a 12 meses</h3>${line(x.eps_idx, { dec: 0, base: true })}<p class="note">Índice: 100 = ${esc(fd(x.eps_idx[0][0]))}. Precio del índice ÷ P/U esperado a 12 meses, mensual.</p>` : ''}
<p class="note">P/U de los últimos 12 meses ${ok(x.pe_tr) ? fmt(x.pe_tr, 1) : '—'} · P/U esperado ${ok(x.pe_fwd) ? fmt(x.pe_fwd, 1) : '—'}.</p>
<h3 class="lec-h">Cómo se calcula</h3><div class="method">${UT_METHOD}</div>`;
}

export function viewUtilidades(c, head) {
  const U = c.D.ut, nt = infoNote('Utilidades', UT_METHOD);
  const top = `${head('Utilidades', nt.btn, 'Lo que ganan las empresas: lo esperado frente a lo observado')}${nt.div}`;
  if (!U) {
    const st = c.D.status && c.D.status.ut;
    return `${top}<section class="card"><p class="muted">${st && st.state === 'error' ? `No se pudieron cargar los datos de utilidades: ${esc(st.msg)}` : 'Cargando los datos de utilidades…'}</p></section>`;
  }
  const S = U.sp500 || {};
  return `${top}${seasonCard(S)}${regionsCard(U.regiones || {})}${historyCard(S.trimestres)}${epsCard(S)}
<p class="foot">Actualizado ${esc(fd((U.generado || '').slice(0, 10)))}. Fuentes: FactSet (Earnings Insight) y MSCI (fichas de los índices). Uso personal.</p>`;
}
