// Pestaña Portafolio: benchmark frente a simulado, rentabilidades, atribución, frontera eficiente y estrés.
import { esc, fmt, fmtSigned, infoNote } from './util.js';
import * as P from './portafolio.js';
import { riskGauge } from './charts.js';

const K = P.BLOCKS;
const DEF = { base: 'COP', tplB: 'moderado', bench: null, hB: null, rebB: 'm', port: null, hP: null, rebP: 'm', hzA: '1A', range: '3A',
  mu: 'eq', views: [], fr: 'total', locks: [], from: '', tab: 'port', vis: 'mapa', slg: 'rv' };

// ---------------------------------------------------------------- estado
export function pfState(S) { return { ...DEF, ...(S.pf || {}) }; }
export function pfCfg(D, S) {
  const st = pfState(S);
  const tpl = P.template(D, st.tplB === 'libre' ? 'moderado' : st.tplB);
  const toArr = (o) => { const x = P.migrateW(o, D.ret); return K.map((k) => (x && x[k] != null ? +x[k] : 0)); };
  const wb = st.bench ? toArr(st.bench) : toArr(tpl.w);
  const hb = st.hB != null ? st.hB : tpl.h;
  const wp = st.port ? toArr(st.port) : wb.slice();
  const hp = st.hP != null ? st.hP : hb;
  return { st, B: { w: wb, h: hb, rebal: st.rebB, name: st.bench && st.tplB === 'libre' ? 'Benchmark personalizado' : tpl.name, note: st.bench && st.tplB === 'libre' ? '' : tpl.note },
    P: { w: wp, h: hp, rebal: st.rebP, name: 'Portafolio simulado' } };
}
// Pesos que se están moviendo con los controles (antes de soltarlos).
export const drag = { w: null };

const pct = (x, d = 1) => (x == null || !isFinite(x) ? '—' : `${fmt(x * 100, d)} %`);
const pctS = (x, d = 1) => (x == null || !isFinite(x) ? '—' : `${fmtSigned(x * 100, d)} %`);
const bp = (x) => (x == null || !isFinite(x) ? '—' : `${fmtSigned(x * 1e4, 0)} pb`);
const tone = (x) => (x == null || Math.abs(x) < 1e-9 ? 'neu' : x > 0 ? 'pos' : 'neg');
const norm = (w) => { const s = w.reduce((a, b) => a + b, 0) || 1; return w.map((x) => x / s); };
const seg = (act, opts, cur, label) => `<div class="seg sm" role="group" aria-label="${esc(label)}">${opts.map(([v, t]) =>
  `<button type="button" data-act="${act}" data-v="${v}" aria-pressed="${v === cur}">${esc(t)}</button>`).join('')}</div>`;

// Cálculos pesados con memoria (se repiten solo si cambian los datos o la configuración).
const memo = new Map();
function cached(key, fn) { if (!memo.has(key)) { if (memo.size > 40) memo.clear(); memo.set(key, fn()); } return memo.get(key); }

function muFor(c, cfg, base, cov) {
  const RT = c.D.ret, st = cfg.st;
  const wb = norm(cfg.B.w), rf = P.riskFree(RT, base).rf;
  const eq = P.equilibriumMu(cov.S, wb, rf);
  if (st.mu === 'hist') return P.historicalMu(cov);
  if (st.mu === 'val') { const v = P.valuationMu(c.D, RT, base, cfg.P.h); return v.map((x, i) => (x == null ? eq[i] : x)); }
  if (st.mu === 'bl') return P.blackLitterman(cov.S, eq, st.views || []);
  return eq;
}
export function frontierData(c, cfg) {
  const RT = c.D.ret, base = cfg.st.base;
  const key = `fr|${RT.fin}|${base}|${cfg.P.h}|${cfg.st.mu}|${JSON.stringify(cfg.st.views)}|${cfg.B.w.join(',')}|${cfg.st.fr}`;
  return cached(key, () => {
    const cov = P.covariance(RT, base, cfg.P.h);
    const mu = muFor(c, cfg, base, cov);
    const cap = K.map(() => 1);
    const wb = norm(cfg.B.w);
    const pts = P.frontier(cov.S, mu, cap, wb, cfg.st.fr === 'activo');
    return { S: cov.S, mu, cap, wb, pts, rf: P.riskFree(RT, base).rf };
  });
}

// ---------------------------------------------------------------- vista
export const PF_TABS = [['port', 'Portafolio'], ['efic', 'Eficiencia'], ['atr', 'Atribución'], ['estres', 'Estrés']];
export function viewPortfolio(c) {
  const RT = c.D.ret;
  if (!RT) {
    const st = c.D.status.ret || {};
    return `<h1 class="page-h">Portafolio</h1><p class="muted">${st.state === 'error' ? 'No se pudieron cargar las series del portafolio: ' + esc(st.msg) : 'Cargando las series diarias de retorno…'}</p>`;
  }
  const cfg = pfCfg(c.D, c.S), st = cfg.st;
  const tab = PF_TABS.some(([v]) => v === st.tab) ? st.tab : 'port';
  const baseName = (P.BASES.find((b) => b[0] === st.base) || P.BASES[0])[1].toLowerCase();
  const tabs = `<div class="seg mk pf-tabs" role="group" aria-label="Sección de Portafolio">${PF_TABS.map(([v, t]) => `<button type="button" data-act="pf-tab" data-v="${v}" aria-pressed="${v === tab}">${esc(t)}</button>`).join('')}</div>`;
  const mn = infoNote('Portafolio', methodPf());
  let head = `<h1 class="page-h pf-h">Portafolio${mn.btn}<small>Simulado frente a benchmark · en ${esc(baseName)} · datos al ${esc(fmtD(RT.fin))}</small></h1>${tabs}`;
  head += mn.div;
  if (tab === 'efic') return head + frontCard(c, cfg);
  if (tab === 'atr') return head + attrCard(c, cfg);
  if (tab === 'estres') return head + stressCard(c, cfg);
  return `${head}${cfgCard(c, cfg)}${riskCard(c, cfg)}${compCardPf(c, cfg)}${retCard(c, cfg)}`;
}

// ---------------------------------------------------------------- nivel de riesgo (SRRI, siempre en pesos)
export function riskData(c, cfg) {
  const RT = c.D.ret;
  const SP = cached(`wk|${RT.fin}|${cfg.P.h}`, () => P.weeklyCov(RT, cfg.P.h));
  const SB = cached(`wk|${RT.fin}|${cfg.B.h}`, () => P.weeklyCov(RT, cfg.B.h));
  return { SP, SB };
}
export function riskGaugeHtml(c, cfg, wp = null) {
  const { SP, SB } = riskData(c, cfg);
  const vp = P.volOf(SP.S, norm(wp || drag.w || cfg.P.w)), vb = P.volOf(SB.S, norm(cfg.B.w));
  const sp = P.srriStep(vp), sb = P.srriStep(vb);
  const svg = riskGauge(P.SRRI_STEPS, vp, vb, { label: sp ? sp.label : '—', lines: sp ? [P.SRRI_ZONES[sp.zone], P.SRRI_SUBS[sp.sub]] : null, sub: `${pct(vp)} anual`,
    aria: `Nivel de riesgo del simulado: ${sp ? sp.label : 'sin dato'}, volatilidad ${pct(vp)}; benchmark: ${sb ? sb.label : 'sin dato'}, ${pct(vb)}` });
  return { svg, vp, vb, sp, sb };
}
function riskCard(c, cfg) {
  const R = riskGaugeHtml(c, cfg), W = riskData(c, cfg).SP;
  const n = infoNote('Nivel de riesgo', `<p>Volatilidad anual en pesos con retornos semanales de los últimos 5 años (${esc(fmtD(W.from))} a ${esc(fmtD(W.to))}), con la cobertura de cada portafolio. Zonas con la escala SRRI de la regulación europea de fondos: Conservador hasta 5 % (clases 1 a 3), Moderado de 5 % a 10 % (clase 4, en tercios) y Agresivo más de 10 % (clases 5 a 7).</p>`);
  return `<section class="card pf-risk" aria-labelledby="h-rg"><div class="card-h"><h2 id="h-rg">Nivel de riesgo${n.btn}</h2><span class="badge">escala SRRI</span></div>
<div id="pf-rg">${R.svg}</div>
<div class="rg-leg"><span><i class="lp"></i>Simulado: ${esc(R.sp ? R.sp.label : '—')} (${pct(R.vp)})</span><span><i class="lb"></i>Benchmark: ${esc(R.sb ? R.sb.label : '—')} (${pct(R.vb)})</span></div>
${n.div}</section>`;
}

const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const fmtD = (d) => (d ? `${+d.slice(8, 10)} ${MES[+d.slice(5, 7) - 1]} ${d.slice(0, 4)}` : '');

function cfgCard(c, cfg) {
  const st = cfg.st;
  const tplOpts = P.TEMPLATES.map(([v, t]) => `<option value="${v}"${v === st.tplB ? ' selected' : ''}>${esc(t)}</option>`).join('');
  const hedgeTxt = st.base === 'COP' ? `Cobertura frente al peso: benchmark ${pct(cfg.B.h, 0)} · simulado ${pct(cfg.P.h, 0)}.` : 'La cobertura cambiaria aplica cuando la moneda es pesos.';
  return `<section class="card pf-cfg"><div class="card-h"><h2>Configuración</h2></div>
<div class="field"><label>Moneda</label>${seg('pf-base', P.BASES, st.base, 'Moneda de medición')}</div>
<div class="field"><label for="pf-tpl">Benchmark</label><select id="pf-tpl">${tplOpts}</select></div>
${cfg.B.note ? `<p class="note">${esc(cfg.B.note)}</p>` : ''}
<p class="note">${esc(hedgeTxt)} Rebalanceo: benchmark ${esc(rebName(cfg.B.rebal))}, simulado ${esc(rebName(cfg.P.rebal))}.</p>
<div class="btn-row"><button type="button" class="btn sm ghost" data-act="pf-edit" data-v="b">Editar benchmark</button><button type="button" class="btn sm" data-act="pf-edit" data-v="p">Editar simulado</button></div></section>`;
}
const rebName = (r) => (P.REBALS.find((x) => x[0] === r) || P.REBALS[0])[1].toLowerCase();

export function compCardPf(c, cfg) {
  const wb = norm(cfg.B.w), wp = norm(drag.w || cfg.P.w);
  const groups = [['rv', K.filter((k) => P.classOf(k) === 'rv')], ['rf', K.filter((k) => P.classOf(k) === 'rf')], ['caja', K.filter((k) => P.classOf(k) === 'caja')]];
  const row = (k) => {
    const i = K.indexOf(k), a = wb[i], b = wp[i];
    if (a < 5e-4 && b < 5e-4) return '';
    return `<tr><th scope="row">${esc(P.SHORT[k])}</th><td><span class="pf-bar b" style="--w:${Math.min(100, a * 100 * 1.6)}%"></span>${pct(a)}</td><td><span class="pf-bar p" style="--w:${Math.min(100, b * 100 * 1.6)}%"></span>${pct(b)}</td><td class="t-${tone(b - a)}">${fmtSigned((b - a) * 100, 1)}</td></tr>`;
  };
  const sub = (g, ks) => { const a = ks.reduce((s, k) => s + wb[K.indexOf(k)], 0), b = ks.reduce((s, k) => s + wp[K.indexOf(k)], 0);
    return `<tr class="sub"><th scope="row">${esc(P.CLASS[g])}</th><td>${pct(a)}</td><td>${pct(b)}</td><td class="t-${tone(b - a)}">${fmtSigned((b - a) * 100, 1)}</td></tr>`; };
  return `<section class="card"><div class="card-h"><h2>Composición</h2><span class="badge">pesos en %</span></div>
<table class="pf-t"><thead><tr><th></th><th>Benchmark</th><th>Simulado</th><th>Dif.</th></tr></thead><tbody>
${groups.map(([g, ks]) => sub(g, ks) + ks.map(row).join('')).join('')}</tbody></table></section>`;
}

export function retCard(c, cfg) {
  const RT = c.D.ret, st = cfg.st;
  const key = `rt|${RT.fin}|${st.base}|${JSON.stringify([cfg.P, cfg.B])}|${st.from}`;
  const rows = cached(key, () => P.returnsTable(RT, { ...cfg.P, w: norm(cfg.P.w) }, { ...cfg.B, w: norm(cfg.B.w) }, st.base, st.from));
  const RANGES = [['1A', '1A'], ['3A', '3A'], ['5A', '5A'], ['MAX', 'Todo']];
  return `<section class="card"><div class="card-h"><h2>Rentabilidad</h2></div>
<table class="pf-t pf-r"><thead><tr><th></th><th>Simulado</th><th>Benchmark</th><th>Exceso</th></tr></thead><tbody>
${rows.map((r) => `<tr><th scope="row">${esc(r.name)}${P.annualizes(r.id) ? '<small> anual</small>' : ''}${r.id === 'DESDE' ? `<small> ${esc(fmtD(r.from))}</small>` : ''}</th><td class="t-${tone(r.p)}">${pctS(r.p, 2)}</td><td class="t-${tone(r.b)}">${pctS(r.b, 2)}</td><td class="t-${tone(r.p - r.b)}"><b>${bp(r.p - r.b)}</b></td></tr>`).join('')}
</tbody></table>
<div class="hz-from"><label for="pf-from">Desde</label><input type="date" id="pf-from" value="${esc(st.from || RT.dates[Math.max(0, RT.n - 1 - P.YEAR)])}" min="${RT.dates[1]}" max="${RT.dates[RT.n - 2]}"></div>
<div class="card-h sub"><h3>Valor de 100 invertidos</h3>${seg('pf-range', RANGES, st.range, 'Rango del gráfico')}</div>
<div class="ichart" data-chart="pf-cum" aria-label="Valor acumulado del simulado y del benchmark"></div>
<div class="legend"><span><i class="sw1 pf-l-p"></i>Simulado</span><span><i class="sw1 pf-l-b"></i>Benchmark</span></div></section>`;
}
export function cumSeries(c) {
  const RT = c.D.ret, cfg = pfCfg(c.D, c.S), st = cfg.st;
  const back = { '1A': P.YEAR, '3A': 3 * P.YEAR, '5A': 5 * P.YEAR, MAX: RT.n - 1 }[st.range] || 3 * P.YEAR;
  const i0 = Math.max(0, RT.n - 1 - back);
  return P.cumPaths(RT, { ...cfg.P, w: norm(drag.w || cfg.P.w) }, { ...cfg.B, w: norm(cfg.B.w) }, st.base, i0);
}

function attrCard(c, cfg) {
  const RT = c.D.ret, st = cfg.st;
  const HZA = [['1M', '1M'], ['3M', '3M'], ['YTD', 'Año'], ['1A', '1A'], ['3A', '3A'], ['5A', '5A']];
  const key = `at|${RT.fin}|${st.base}|${JSON.stringify([cfg.P, cfg.B])}|${st.hzA}`;
  const A = cached(key, () => P.attribution(RT, { ...cfg.P, w: norm(cfg.P.w) }, { ...cfg.B, w: norm(cfg.B.w) }, st.base, st.hzA));
  // Absoluta: contribución por bloque (local + moneda)
  const abs = K.map((k, i) => ({ k, loc: A.absLoc[i], fx: A.absFx[i], t: A.absLoc[i] + A.absFx[i] })).filter((x) => Math.abs(x.t) > 5e-6 || Math.abs(x.loc) > 5e-6)
    .sort((a, b) => Math.abs(b.t) - Math.abs(a.t));
  const mx = Math.max(1e-6, ...abs.map((x) => Math.abs(x.loc) + Math.abs(x.fx)));
  const absRows = abs.map((x) => `<li><span class="pf-an">${esc(P.SHORT[x.k])}</span><span class="pf-ab">${barPair(x.loc, x.fx, mx)}</span><span class="pf-av t-${tone(x.t)}">${bp(x.t)}</span></li>`).join('');
  // Relativa: asignación por clase y moneda
  const byClass = { rv: 0, rf: 0, caja: 0 };
  K.forEach((k, i) => { byClass[P.classOf(k)] += A.alloc[i]; });
  const wf = [['Asignación en renta variable', byClass.rv], ['Asignación en renta fija', byClass.rf], ['Asignación en efectivo y dólar', byClass.caja], [st.base === 'LOC' ? 'Moneda (no aplica)' : 'Moneda y cobertura', A.fxEff]];
  const mxr = Math.max(1e-6, ...wf.map((x) => Math.abs(x[1])), Math.abs(A.ex));
  const topAlloc = K.map((k, i) => ({ k, a: A.alloc[i] })).filter((x) => Math.abs(x.a) > 1e-5).sort((a, b) => Math.abs(b.a) - Math.abs(a.a)).slice(0, 5);
  const an = infoNote('Atribución de desempeño', `<p>Selección: 0 pb, porque el simulado y el benchmark usan los mismos índices en cada bloque. Método Brinson-Fachler sobre retornos en moneda local, con el efecto moneda y cobertura aparte; períodos enlazados con Carino.</p>`);
  return `<section class="card"><div class="card-h wrap"><h2>Atribución de desempeño${an.btn}</h2>${seg('pf-hza', HZA, st.hzA, 'Horizonte de la atribución')}</div>
<p class="note">Del ${esc(fmtD(A.from))} al ${esc(fmtD(A.to))}: simulado ${pctS(A.TP, 2)}, benchmark ${pctS(A.TB, 2)}, exceso <b class="t-${tone(A.ex)}">${bp(A.ex)}</b>.</p>
<h3 class="pf-h3">Absoluta · aporte de cada bloque al simulado</h3>
<ul class="pf-abs">${absRows || '<li class="muted">Sin aportes en el período.</li>'}</ul>
<div class="legend"><span><i class="sw1 pf-l-loc"></i>Mercado local</span>${st.base === 'LOC' ? '' : '<span><i class="sw1 pf-l-fx"></i>Moneda</span>'}</div>
<h3 class="pf-h3">Relativa · de dónde sale el exceso frente al benchmark</h3>
<ul class="pf-wf">${wf.map(([n, v]) => `<li><span class="pf-an">${esc(n)}</span><span class="pf-ab">${barOne(v, mxr)}</span><span class="pf-av t-${tone(v)}">${bp(v)}</span></li>`).join('')}
<li class="tot"><span class="pf-an">Exceso total</span><span class="pf-ab">${barOne(A.ex, mxr)}</span><span class="pf-av t-${tone(A.ex)}"><b>${bp(A.ex)}</b></span></li></ul>
${topAlloc.length ? `<p class="note">Mayores efectos de asignación: ${topAlloc.map((x) => `${esc(P.SHORT[x.k])} ${bp(x.a)}`).join(' · ')}.</p>` : ''}
${an.div}</section>`;
}
function barOne(v, mx) {
  const w = Math.min(50, Math.abs(v) / mx * 50);
  return `<span class="pf-axis"></span><i class="pf-b ${v >= 0 ? 'pos' : 'neg'}" style="${v >= 0 ? 'left:50%' : `left:${50 - w}%`};width:${w}%"></i>`;
}
function barPair(loc, fx, mx) {
  const wl = Math.min(50, Math.abs(loc) / mx * 50), wf = Math.min(50, Math.abs(fx) / mx * 50);
  const l = loc >= 0 ? `left:50%` : `left:${50 - wl}%`;
  const fStart = (loc >= 0) === (fx >= 0) ? (loc >= 0 ? 50 + wl : 50 - wl - wf) : (fx >= 0 ? 50 : 50 - wf);
  return `<span class="pf-axis"></span><i class="pf-b loc ${loc >= 0 ? 'pos' : 'neg'}" style="${l};width:${wl}%"></i><i class="pf-b fx" style="left:${fStart}%;width:${wf}%"></i>`;
}

// ---------------------------------------------------------------- frontera
const LOCK_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const LOCK_OFF = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/></svg>';
const MU_SRC = [['eq', 'Equilibrio'], ['bl', 'Black-Litterman'], ['val', 'Valoración'], ['hist', 'Histórico']];
function frontCard(c, cfg) {
  const st = cfg.st, F = frontierData(c, cfg);
  const wp = norm(drag.w || cfg.P.w);
  const sp = P.stats(F.S, F.mu, wp, F.wb), sb = P.stats(F.S, F.mu, F.wb, F.wb);
  const act = st.fr === 'activo';
  const R = riskGaugeHtml(c, cfg, wp);
  const locks = new Set(st.locks || []);
  // v5.3: 16 bloques; los controles se agrupan por clase (pestañas) para que gráfica y controles quepan en un pantallazo.
  const slg = ['rv', 'rf', 'caja'].includes(st.slg) ? st.slg : 'rv';
  const gSum = (g) => K.reduce((a, k, i) => a + (P.classOf(k) === g ? wp[i] : 0), 0);
  const gTabs = `<div class="seg sm pf-slg" role="group" aria-label="Clase de activo">${[['rv', 'Acciones'], ['rf', 'Renta fija'], ['caja', 'Efectivo']].map(([g, t]) =>
    `<button type="button" data-act="pf-slg" data-v="${g}" aria-pressed="${g === slg}">${t} <b id="og-${g}">${fmt(gSum(g) * 100, 0)} %</b></button>`).join('')}</div>`;
  const slLab = (k) => P.SHORT[k].replace(/^(Acciones|Bonos) /, '').replace('Efectivo en pesos (IBR)', 'Pesos (IBR)').replace(/^otros EM/, 'Otros EM');
  const sliders = K.map((k, i) => `<li class="g-${P.classOf(k)}"><span class="pf-slh"><label for="sl-${k}" aria-label="${esc(P.SHORT[k])}">${esc(slLab(k))}</label><output id="o-${k}">${fmt(wp[i] * 100, 1)}</output><button type="button" class="pf-lock" data-act="pf-lock" data-v="${k}" aria-pressed="${locks.has(k)}" aria-label="Fijar ${esc(P.SHORT[k])}">${locks.has(k) ? LOCK_ON : LOCK_OFF}</button></span>
<input type="range" class="pf-sl" id="sl-${k}" data-k="${k}" min="0" max="100" step="0.5" value="${(wp[i] * 100).toFixed(1)}"${locks.has(k) ? ' disabled' : ''}></li>`).join('');
  const viewsBtn = st.mu === 'bl' ? `<button type="button" class="btn sm ghost" data-act="pf-views">Vistas (${(st.views || []).length})</button>` : '';
  const muOpts = MU_SRC.map(([v, t]) => `<option value="${v}"${v === st.mu ? ' selected' : ''}>${esc(t)}</option>`).join('');
  return `<section class="card pf-front" aria-label="Mapa de eficiencia">
<div class="pf-ef">
<div class="pf-ef-vis">
<div class="pf-ef-sw"><span class="pf-ef-t">Riesgo y frontera</span>${seg('pf-fr', [['total', 'Riesgo total'], ['activo', 'Activo']], st.fr, 'Tipo de frontera')}</div>
<div class="pf-ef-top">
<div class="pf-ef-g"><div class="pf-rgw" id="pf-rg">${R.svg}</div><div class="pf-fchart" id="pf-fchart">${frontSvg(F, sp, sb, act, frontH.h, frontH.w)}</div>
<div class="legend pf-leg"><span><i class="dot pf-d-p"></i>Simulado</span><span><i class="dot pf-d-b"></i>Benchmark</span><span class="pf-leg-f"><i class="sw1 pf-l-f"></i>Frontera</span></div></div>
<div class="pf-ef-st" id="pf-st">${statsTable(c, cfg, wp, F, sp, sb, R)}</div>
</div></div>
<div class="pf-ef-ctl">${gTabs}<ul class="pf-sls" data-g="${slg}">${sliders}</ul>
<div class="btn-row"><button type="button" class="btn sm ghost" data-act="pf-fbtn" data-v="bench">Igual al benchmark</button><button type="button" class="btn sm ghost" data-act="pf-fbtn" data-v="undo">Volver al actual</button><button type="button" class="btn sm" data-act="pf-fbtn" data-v="front">Llevar a la frontera</button></div>
</div></div>
<details class="pf-more"><summary>Supuestos</summary>
<div class="field"><label for="pf-mu-sel">Rentabilidad esperada</label><select id="pf-mu-sel">${muOpts}</select>${viewsBtn}</div>
<p class="note">Al mover un control, los demás bloques no fijados se ajustan en proporción para que todo sume 100 %. Sin posiciones cortas. Las definiciones de cada cifra están en la nota técnica (la «i» de la tabla).</p></details></section>`;
}
// Alto del gráfico de la frontera (en unidades del dibujo): en el iPad se ajusta al espacio que queda.
export const frontH = { h: 180, w: 340 };
// Estadísticos financieros del simulado y del benchmark, en cuatro bloques (se actualiza en vivo con los controles).
// La "i" abre la nota técnica con las definiciones y la clase SRRI (pedido de Leonardo, 2-dic).
const INFO = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6v.01"/></svg>';
function underFront(F, s) {
  const near = F.pts.reduce((best, p) => (Math.abs(p.sd - s.sd) < Math.abs(best.sd - s.sd) ? p : best), F.pts[0]);
  return near.mu - s.mu;
}
function exposures(c, cfg, w, h) {
  const sum = (f) => K.reduce((a, k, i) => a + (f(k) ? w[i] : 0), 0);
  const worst = P.stress(c.D.ret, w, h, cfg.st.base).reduce((m, x) => (m == null || x.tot < m.tot ? x : m), null);
  return { rv: sum((k) => P.classOf(k) === 'rv'), usd: sum((k) => !k.startsWith('co_') && k !== 'usd_caja') * (1 - h) + sum((k) => k === 'usd_caja'), worst };
}
export function statsTable(c, cfg, wp, F, sp, sb, R) {
  const sh = (s) => (s.sd > 1e-6 ? (s.mu - F.rf) / s.sd : null);
  const uf = (s) => { const g = underFront(F, s); return g > 1e-5 ? bp(-g) : 'en ella'; };
  const XP = exposures(c, cfg, wp, cfg.P.h), XB = exposures(c, cfg, F.wb, cfg.B.h);
  const L = (lg, s) => `<span class="lg">${lg}</span><span class="sh">${s}</span>`;
  const row = (t, a, b) => `<tr><th scope="row">${t}</th><td>${a}</td><td>${b}</td></tr>`;
  const grp = (t) => `<tr class="grp"><th scope="rowgroup" colspan="3">${t}</th></tr>`;
  const NA = '<span class="na">—</span>';
  return `<table class="pf-stt"><thead><tr><th class="pf-sti"><button type="button" class="ib" data-act="pf-nota" aria-label="Nota técnica: cómo se calcula cada cifra">${INFO}</button></th><th scope="col"><i class="dot pf-d-p"></i>Sim.</th><th scope="col"><i class="dot pf-d-b"></i>Bench.</th></tr></thead>
<tbody>${grp('Retorno y riesgo')}
${row(L('Rent. esperada', 'Rent. esp.'), pct(sp.mu), pct(sb.mu))}
${row('Volatilidad', pct(sp.sd), pct(sb.sd))}
${row('Sharpe', fmt(sh(sp), 2), fmt(sh(sb), 2))}
${row(L('Bajo la frontera', 'Bajo front.'), uf(sp), uf(sb))}</tbody>
<tbody>${grp('Riesgo histórico')}
${row(L('Vol. en pesos (5 años)', 'Vol. pesos'), pct(R.vp), pct(R.vb))}
${row(`${L('Peor caída en estrés', 'Peor caída')}${XP.worst ? `<small> ${esc(XP.worst.cod)}</small>` : ''}`, XP.worst ? pctS(XP.worst.tot, 0) : '—', XB.worst ? pctS(XB.worst.tot, 0) : '—')}</tbody>
<tbody>${grp('Exposición')}
${row(L('% en renta variable', '% renta var.'), pct(XP.rv, 0), pct(XB.rv, 0))}
${row(L('% en dólar sin cubrir', '% USD s/cub.'), pct(XP.usd, 0), pct(XB.usd, 0))}</tbody>
<tbody>${grp('Gestión activa')}
${row(L('Tracking error', 'Tracking'), pct(sp.te), NA)}
${row(L('Retorno activo', 'Ret. activo'), bp(sp.act), NA)}</tbody></table>`;
}
// Nota técnica de la tabla: definiciones de cada cifra y nivel de riesgo SRRI del simulado y del benchmark.
const SRRI_ROWS = [[1, 'hasta 0,5 %', 'Conservador Bajo'], [2, '0,5 % a 2 %', 'Conservador Medio'], [3, '2 % a 5 %', 'Conservador Alto'],
  [4, '5 % a 10 %', 'Moderado (en tercios: Bajo, Medio, Alto)'], [5, '10 % a 15 %', 'Agresivo Bajo'], [6, '15 % a 25 %', 'Agresivo Medio'], [7, 'más de 25 %', 'Agresivo Alto']];
export function statsNote(c, cfg, wp) {
  const st = cfg.st, F = frontierData(c, cfg), w = norm(wp || drag.w || cfg.P.w);
  const R = riskGaugeHtml(c, cfg, w), W = riskData(c, cfg).SP;
  const baseName = (P.BASES.find((b) => b[0] === st.base) || P.BASES[0])[1].toLowerCase();
  const muName = (MU_SRC.find((m) => m[0] === st.mu) || MU_SRC[0])[1];
  const eps = P.stress(c.D.ret, F.wb, cfg.B.h, st.base).map((e) => `${esc(e.name)} (${esc(e.cod)})`).join(', ');
  const d = (t, x) => `<dt>${t}</dt><dd>${x}</dd>`;
  const cls = (s) => (s ? s.cls : null);
  const tag = (n) => [cls(R.sp) === n ? '<i class="dot pf-d-p" title="Simulado"></i>' : '', cls(R.sb) === n ? '<i class="dot pf-d-b" title="Benchmark"></i>' : ''].join('');
  const scale = SRRI_ROWS.map(([n, v, z]) => `<tr${cls(R.sp) === n || cls(R.sb) === n ? ' class="on"' : ''}><td>${n}</td><td>${v}</td><td>${z}</td><td class="mk">${tag(n)}</td></tr>`).join('');
  return `<div class="pf-nota"><h2>Nota técnica</h2><p class="lead-n">Cómo se calcula cada cifra de la tabla. Medición en ${esc(baseName)}, con datos al ${esc(fmtD(c.D.ret.fin))}.</p>
<h3>Nivel de riesgo (escala SRRI)</h3>
<p class="srri-now"><span><i class="dot pf-d-p"></i>Simulado: <b>clase ${R.sp ? R.sp.cls : '—'}</b> · ${esc(R.sp ? R.sp.label : '—')} · ${pct(R.vp)}</span><span><i class="dot pf-d-b"></i>Benchmark: <b>clase ${R.sb ? R.sb.cls : '—'}</b> · ${esc(R.sb ? R.sb.label : '—')} · ${pct(R.vb)}</span></p>
<table class="pf-srri"><thead><tr><th>Clase</th><th>Volatilidad anual</th><th>Zona del velocímetro</th><th></th></tr></thead><tbody>${scale}</tbody></table>
<p class="nt">Escala de la regulación europea de fondos (guía CESR/10-673 de ESMA). Los cortes son fijos: no cambian con el mercado, así que la clase solo se mueve si cambia la volatilidad del portafolio. Se aplica a la volatilidad en pesos de 5 años con retornos semanales.</p>
<h3>Retorno y riesgo</h3><dl>
${d('Rentabilidad esperada', `Retorno anual esperado (en %) según la fuente elegida en Supuestos (hoy: ${esc(muName)}).`)}
${d('Volatilidad', 'Desviación estándar anual de los retornos (en %), con la covarianza de 5 años y vida media de 1 año (pesa más lo reciente). Es el eje horizontal de la frontera.')}
${d('Sharpe', `(Rentabilidad esperada − tasa libre de riesgo) ÷ volatilidad. Tasa libre de riesgo: IBR en pesos y tasa de fondos federales en dólares; hoy ${pct(F.rf)}.`)}
${d('Bajo la frontera', 'Rentabilidad esperada (en puntos básicos) que se deja de ganar frente al portafolio de la frontera con la misma volatilidad. «En ella» quiere decir que el portafolio ya es eficiente.')}</dl>
<h3>Riesgo histórico</h3><dl>
${d('Vol. en pesos (5 años)', `Desviación estándar anual (en %) de los retornos semanales de ${esc(fmtD(W.from))} a ${esc(fmtD(W.to))}, siempre en pesos y con la cobertura de cada portafolio. Es la medida del velocímetro y de la clase SRRI.`)}
${d('Peor caída en estrés', `Retorno acumulado (una pérdida, en %) del portafolio en el peor de los episodios históricos, con los pesos de hoy y sin rebalanceo: ${eps}. El año indica el episodio del simulado.`)}</dl>
<h3>Exposición</h3><dl>
${d('% en renta variable', 'Porcentaje del portafolio invertido en acciones.')}
${d('% en dólar sin cubrir', 'Porcentaje del portafolio expuesto al dólar frente al peso: inversiones en el exterior sin cobertura cambiaria más el dólar en efectivo.')}</dl>
<h3>Gestión activa</h3><dl>
${d('Tracking error', 'Desviación estándar anual (en %) de la diferencia de retornos entre el simulado y el benchmark.')}
${d('Retorno activo', 'Rentabilidad esperada del simulado menos la del benchmark, en puntos básicos.')}</dl>
<p class="nt">El benchmark no tiene tracking error ni retorno activo: es la referencia. Sin posiciones cortas. Información de mercado, no recomendación de inversión.</p></div>`;
}
export function kpis(sp, sb, gap, act, rf, R = null) {
  const it = (t, v, sub = '') => `<div><dt>${esc(t)}</dt><dd>${v}${sub ? `<small>${sub}</small>` : ''}</dd></div>`;
  const under = gap > 1e-5 ? bp(-gap) : 'en la frontera';
  if (act) return it('Retorno activo', bp(sp.act)) + it('Tracking error', pct(sp.te)) + it('Bajo la frontera', under);
  return it('Rent. esperada', pct(sp.mu), `bench. ${pct(sb.mu)}`) + it('Vol. del mapa', pct(sp.sd), `bench. ${pct(sb.sd)}`) +
    it('Bajo la frontera', under);
}
export function kpisAll(sp, sb, gap, act, rf) {
  const sh = (s) => (s.sd > 1e-6 ? (s.mu - rf) / s.sd : null);
  const it = (t, v) => `<div><dt>${esc(t)}</dt><dd>${v}</dd></div>`;
  return it('Rentabilidad esperada', `${pct(sp.mu)} <small>bench. ${pct(sb.mu)}</small>`) + it('Volatilidad', `${pct(sp.sd)} <small>bench. ${pct(sb.sd)}</small>`) +
    it('Sharpe', `${fmt(sh(sp), 2)} <small>bench. ${fmt(sh(sb), 2)}</small>`) + it('Tracking error', pct(sp.te)) +
    it('Retorno activo esperado', bp(sp.act)) + it(act ? 'Bajo la frontera activa' : 'Bajo la frontera', gap > 1e-5 ? bp(-gap) : 'en la frontera');
}
export function frontSvg(F, sp, sb, act, H = 180, W = 340) {
  const L = W < 260 ? 30 : 38, R = 8, T = 8, B = 24;
  const xs = F.pts.map((p) => (act ? p.te : p.sd)).concat([act ? sp.te : sp.sd, act ? 0 : sb.sd]);
  const ys = F.pts.map((p) => (act ? p.act : p.mu)).concat([act ? sp.act : sp.mu, act ? 0 : sb.mu]);
  const x0 = 0, x1 = Math.max(...xs) * 1.08 || 0.01;
  let y0 = Math.min(...ys), y1 = Math.max(...ys);
  const pad = (y1 - y0) * 0.12 || 0.005; y0 -= pad; y1 += pad;
  const X = (v) => L + (v - x0) / (x1 - x0) * (W - L - R), Y = (v) => T + (1 - (v - y0) / (y1 - y0)) * (H - T - B);
  const line = F.pts.map((p, i) => `${i ? 'L' : 'M'}${X(act ? p.te : p.sd).toFixed(1)} ${Y(act ? p.act : p.mu).toFixed(1)}`).join('');
  const tk = (a, b, n) => { const st = niceStep((b - a) / n); const out = []; for (let v = Math.ceil(a / st) * st; v <= b + 1e-12; v += st) out.push(v); return out; };
  const gx = tk(x0, x1, 4).map((v) => `<line x1="${X(v)}" x2="${X(v)}" y1="${T}" y2="${H - B}" class="c-grid"/><text x="${X(v)}" y="${H - B + 14}" class="c-xlab" text-anchor="middle">${fmt(v * 100, 0)}</text>`).join('');
  const gy = tk(y0, y1, 4).map((v) => `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="c-grid"/><text x="${L - 4}" y="${Y(v) + 3.5}" class="c-ylab" text-anchor="end">${act ? fmtSigned(v * 100, 1) : fmt(v * 100, 1)}</text>`).join('');
  const px = X(act ? sp.te : sp.sd), py = Y(act ? sp.act : sp.mu), bx = X(act ? 0 : sb.sd), by = Y(act ? 0 : sb.mu);
  return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Frontera eficiente con el benchmark y el portafolio simulado">${gx}${gy}
<text x="${W - R}" y="${T + 9}" class="c-xlab" text-anchor="end">${W < 260 ? (act ? 'x: TE · y: ret. activo (%)' : 'x: vol. · y: rent. esp. (%)') : `eje: ${act ? 'tracking error' : 'volatilidad'} (% anual) · ${act ? 'retorno activo' : 'rentabilidad esperada'} (%)`}</text>
<path d="${line}" class="pf-fl"/><circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="6" class="pf-pb"/><circle id="pf-pt" cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="7" class="pf-pp"/></svg>`;
}
function niceStep(x) { const p = Math.pow(10, Math.floor(Math.log10(x || 1e-3))), f = x / p; return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p; }

// Mueve un control: los bloques no fijados se ajustan en proporción.
export function moveSlider(w0, k, val, locks) {
  const i = K.indexOf(k), w = norm(w0).map((x) => x * 100);
  const locked = new Set(locks || []);
  const lockedSum = K.reduce((s, kk, j) => s + (locked.has(kk) && j !== i ? w[j] : 0), 0);
  const v = Math.max(0, Math.min(100 - lockedSum, val));
  const free = K.map((kk, j) => j !== i && !locked.has(kk));
  const freeSum = w.reduce((s, x, j) => s + (free[j] ? x : 0), 0);
  const rest = 100 - lockedSum - v;
  const out = w.map((x, j) => (j === i ? v : !free[j] ? x : freeSum > 1e-9 ? x / freeSum * rest : rest / free.filter(Boolean).length));
  return out.map((x) => x / 100);
}

// ---------------------------------------------------------------- estrés
function stressCard(c, cfg) {
  const RT = c.D.ret, st = cfg.st;
  const sp = P.stress(RT, norm(drag.w || cfg.P.w), cfg.P.h, st.base), sb = P.stress(RT, norm(cfg.B.w), cfg.B.h, st.base);
  const rows = sp.map((s, i) => {
    const b = sb[i];
    const top = Object.entries(s.by).filter(([, v]) => Math.abs(v) > 5e-4).sort((x, y) => x[1] - y[1]).slice(0, 2)
      .map(([k, v]) => `${esc(P.SHORT[k])} ${pctS(v, 1)}`).join(' · ');
    return `<tr><th scope="row">${esc(s.name)}<small>${esc(fmtD(s.from))} – ${esc(fmtD(s.to))}${top ? ` · ${top}` : ''}${s.missing.length ? ` · sin dato: ${s.missing.map((k) => esc(P.SHORT[k])).join(', ')}` : ''}</small></th>
<td class="t-${tone(s.tot)}">${pctS(s.tot, 1)}</td><td class="t-${tone(b.tot)}">${pctS(b.tot, 1)}</td><td class="t-${tone(s.tot - b.tot)}"><b>${bp(s.tot - b.tot)}</b></td></tr>`;
  }).join('');
  const sn = infoNote('Escenarios de estrés', '<p>Lo que habría pasado con los pesos de hoy si se repitieran los movimientos de cada episodio (sin rebalanceo). Retorno acumulado de cada portafolio en el episodio; la última columna es la diferencia en puntos básicos.</p>');
  return `<section class="card"><div class="card-h"><h2>Escenarios de estrés${sn.btn}</h2></div>${sn.div}
<table class="pf-t pf-r"><thead><tr><th></th><th>Simulado</th><th>Benchmark</th><th>Dif.</th></tr></thead><tbody>${rows}</tbody></table>
${hypBlock(c, cfg)}</section>`;
}
// v5.3: escenario hipotético editable (pendiente de la lista de la versión 5).
export const HYP_DEF = { tes: 0, usd: 0, eq: 0 };
const HYP_BTNS = [['tes', 'TES +100 pb'], ['usd', 'Dólar +10 %'], ['eq', 'Acciones −20 %'], ['all', 'Todo junto']];
function hypBlock(c, cfg) {
  const RT = c.D.ret, st = cfg.st, sh = { ...HYP_DEF, ...(st.hyp || {}) };
  const T = c.D.val && c.D.val.T, y10 = T && T.tes && T.tes['10'] && T.tes['10'].length ? T.tes['10'][T.tes['10'].length - 1][1] : 13;
  const cur = Object.entries(P.HYP_PRESETS).find(([, v]) => v.tes === sh.tes && v.usd === sh.usd && v.eq === sh.eq);
  const pre = `<div class="seg sm hy-pre" role="group" aria-label="Escenarios predefinidos">${HYP_BTNS.map(([v, t]) => `<button type="button" data-act="pf-hyp" data-v="${v}" aria-pressed="${!!cur && cur[0] === v}">${esc(t)}</button>`).join('')}</div>`;
  const inp = (id, lab, v, unit, step) => `<label class="hy-f"><span>${lab}</span><input type="number" inputmode="decimal" class="hy-in" id="hy-${id}" data-k="${id}" step="${step}" value="${v || ''}" placeholder="0"><small>${unit}</small></label>`;
  const form = `<div class="hy-form">${inp('tes', 'TES 10 años', sh.tes, 'pb', 25)}${inp('usd', 'Dólar/peso', sh.usd, '%', 1)}${inp('eq', 'S&amp;P 500', sh.eq, '%', 5)}</div>`;
  const nt = infoNote('Escenario hipotético', `<p>Escribe un choque instantáneo en uno o más factores: tasa del TES a 10 años (pb), dólar frente al peso (%) y S&amp;P 500 en dólares (%). Los demás bloques se mueven según su relación histórica con esos factores (esperanza condicional con la covarianza de retornos semanales de los últimos 3 años); un factor en cero queda libre y también se mueve según esa relación. El TES a 10 años se convierte en precio con su duración y convexidad a la tasa de hoy (${fmt(y10, 2)} %). Sin rebalanceo ni causación. Es una aproximación lineal: en una crisis real las correlaciones cambian.</p>`);
  const head = `<div class="card-h sub"><h3>Escenario hipotético${nt.btn}</h3>${sh.tes || sh.usd || sh.eq ? '<button type="button" class="btn sm ghost" data-act="pf-hyp" data-v="clear">Borrar</button>' : ''}</div>${nt.div}`;
  if (!(sh.tes || sh.usd || sh.eq)) return `<div class="hy">${head}${pre}${form}<p class="note">Elige un escenario o escribe tus propios choques.</p></div>`;
  const key = `hy|${RT.fin}|${st.base}|${JSON.stringify(sh)}|${(drag.w || cfg.P.w).join(',')}|${cfg.B.w.join(',')}|${cfg.P.h}|${cfg.B.h}`;
  const R = cached(key, () => ({ p: P.hypothetical(RT, norm(drag.w || cfg.P.w), cfg.P.h, st.base, sh, y10), b: P.hypothetical(RT, norm(cfg.B.w), cfg.B.h, st.base, sh, y10) }));
  const tesPb = sh.tes || -R.p.tes / P.tesPriceMove(100, y10).dmod * 1e4;
  const impl = [`TES 10 años ${fmtSigned(tesPb, 0)} pb${sh.tes ? '' : ' (implícito)'}`, `dólar ${fmtSigned(R.p.cop * 100, 1)} %${sh.usd ? '' : ' (implícito)'}`, `S&amp;P 500 ${fmtSigned(R.p.eq * 100, 1)} %${sh.eq ? '' : ' (implícito)'}`];
  const top = Object.entries(R.p.by).filter(([, v]) => Math.abs(v) > 5e-4).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 3)
    .map(([k, v]) => `${esc(P.SHORT[k])} ${pctS(v, 1)}`).join(' · ');
  return `<div class="hy">${head}${pre}${form}
<table class="pf-t pf-r"><thead><tr><th></th><th>Simulado</th><th>Benchmark</th><th>Dif.</th></tr></thead><tbody>
<tr><th scope="row">Impacto inmediato<small>${top ? `Más pesan: ${top}` : ''}</small></th><td class="t-${tone(R.p.tot)}">${pctS(R.p.tot, 1)}</td><td class="t-${tone(R.b.tot)}">${pctS(R.b.tot, 1)}</td><td class="t-${tone(R.p.tot - R.b.tot)}"><b>${bp(R.p.tot - R.b.tot)}</b></td></tr></tbody></table>
<p class="note">Movimientos: ${impl.join(' · ')}. En ${esc(st.base === 'COP' ? 'pesos' : st.base === 'USD' ? 'dólares' : 'moneda local')}, con la cobertura de cada portafolio.</p></div>`;
}

// ---------------------------------------------------------------- hojas de edición
export function editSheet(c, who) {
  const cfg = pfCfg(c.D, c.S), X = who === 'b' ? cfg.B : cfg.P;
  const w = norm(X.w);
  const rows = K.map((k, i) => `<li><label for="ed-${k}">${esc(P.SHORT[k])}</label><input type="number" inputmode="decimal" id="ed-${k}" data-k="${k}" class="pf-ed" min="0" max="100" step="0.5" value="${(w[i] * 100).toFixed(1)}"></li>`).join('');
  return `<h2>${who === 'b' ? 'Editar benchmark' : 'Editar portafolio simulado'}</h2>
<p class="note">Pesos en %. Al guardar se ajustan para que sumen 100 %.</p>
<ul class="pf-edl">${rows}</ul><p class="note" id="ed-sum"></p>
<div class="field"><label for="ed-h">Cobertura frente al peso: <output id="ed-ho">${fmt(X.h * 100, 0)}</output> %</label><input type="range" id="ed-h" min="0" max="100" step="5" value="${Math.round(X.h * 100)}"></div>
<div class="field"><label>Rebalanceo</label>${seg('pf-ed-reb', P.REBALS, X.rebal, 'Rebalanceo')}</div>
<div class="btn-row">${who === 'p' ? '<button type="button" class="btn sm ghost" data-act="pf-copy">Copiar del benchmark</button>' : ''}<button type="button" class="btn sm" data-act="pf-save" data-v="${who}">Guardar</button></div>`;
}
export function viewsSheet(c) {
  const cfg = pfCfg(c.D, c.S), F = frontierData(c, { ...cfg, st: { ...cfg.st, mu: 'eq' } });
  const vs = new Map((cfg.st.views || []).map((v) => [v.k, v]));
  const rows = K.map((k, i) => { const v = vs.get(k);
    return `<li><label for="vw-${k}">${esc(P.SHORT[k])}<small>equilibrio ${pct(F.mu[i])}</small></label><input type="number" inputmode="decimal" step="0.5" id="vw-${k}" data-k="${k}" class="pf-vw" placeholder="—" value="${v ? (v.q * 100).toFixed(1) : ''}">
<select data-k="${k}" class="pf-vc" aria-label="Confianza">${['alta', 'media', 'baja'].map((x) => `<option${(v ? v.c : 'media') === x ? ' selected' : ''}>${x}</option>`).join('')}</select></li>`; }).join('');
  return `<h2>Vistas para Black-Litterman</h2><p class="note">Rentabilidad esperada anual (%) para los bloques sobre los que tienes una opinión; deja en blanco los demás. La confianza define cuánto se aparta el resultado del equilibrio.</p>
<ul class="pf-vwl">${rows}</ul><div class="btn-row"><button type="button" class="btn sm ghost" data-act="pf-vval">Tomar de Valoración</button><button type="button" class="btn sm ghost" data-act="pf-vclear">Borrar vistas</button><button type="button" class="btn sm" data-act="pf-vsave">Guardar</button></div>`;
}

export function methodPf() {
  return `<div class="method"><p><b>Bloques.</b> Acciones y bonos a 10 años de EE.UU., Zona euro, China, EM sin China y Colombia, efectivo en pesos (IBR) y dólar en efectivo (tasa de fondos federales). Acciones con dividendos: S&amp;P 500, Euro Stoxx 50 y MSCI China; EM sin China con el ETF EMXC (y MSCI Emergentes menos China antes de 2017) y COLCAP con un dividendo aproximado. Bonos: retorno total estimado de un bono a 10 años de plazo constante a partir de su tasa diaria (causación, duración y convexidad).</p>
<p><b>Moneda.</b> En pesos, lo externo cubierto rinde su retorno en dólares más el diferencial IBR − tasa de la Fed, en lugar del movimiento del dólar; el bloque «Dólar» es la exposición cambiaria explícita. En moneda de origen, cada bloque se mide en su propia moneda.</p>
<p><b>Atribución.</b> Absoluta: aporte de cada bloque (peso × retorno), separando mercado local y moneda. Relativa: asignación Brinson-Fachler por bloque sobre retornos locales, más el efecto moneda y cobertura; los días se enlazan con el método de Carino para que todo sume el exceso del período.</p>
<p><b>Frontera.</b> Covarianzas de 5 años con ponderación exponencial (vida media de 1 año). Rentabilidad esperada: equilibrio implícito del benchmark (Sharpe de ${fmt(P.SHARPE_EQ, 2)}), Black-Litterman con tus vistas (τ = 0,05), Valoración (rentabilidad por utilidad esperada + inflación de largo plazo en acciones, tasa actual en bonos y efectivo) o promedio histórico de 5 años. Sin posiciones cortas.</p>
<p><b>Estrés.</b> Movimientos reales de cada bloque en cada episodio aplicados a los pesos de hoy. Información de mercado y herramienta de análisis, no recomendación de inversión.</p></div>`;
}
