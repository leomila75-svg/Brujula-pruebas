// Mis PV (v5): lo que significa el mercado de hoy para el PV del cliente, «¿qué pasa si…?» en Metas, radiografía por
// región y emisor, cuestionario de perfil de riesgo y calculadora del beneficio tributario de los aportes.
// Inspirado en Robinhood (impacto en tu portafolio), Empower y Wealthfront (probabilidad de éxito y escenarios),
// Morningstar X-Ray y Portfolio Risk Score, Fintual (metas) y AFP Habitat / Tyba (beneficio tributario).
import { esc, fmt, fmtSigned } from './util.js';
import { PV, mixStats, goalSim, dEff } from './mispv-motor.js';
import * as P from './portafolio.js';

const pct = (x, d = 1) => (x == null || !isFinite(x) ? '—' : `${fmt(x * 100, d)} %`);
const pp = (x, d = 2) => (x == null || !isFinite(x) ? '—' : `${fmtSigned(x * 100, d)} %`);

// ---------------------------------------------------------------- Hoy en tu PV
// Movimiento estimado del PV hoy con su composición y los movimientos del día de la app. Renta fija: duración aproximada
// (TES 10 años 6,5; Tesoro de EE.UU. 10 años 8,5) por la fracción de cada portafolio que sigue a esos bonos; dólar: la
// parte sin cobertura de cada portafolio por el movimiento del USD/COP.
const DRV = {
  accExt: 'Acciones del exterior', accCo: 'Acciones colombianas', rfCo: 'Renta fija colombiana (TES)', rfExt: 'Renta fija del exterior', usd: 'Dólar sin cubrir', cripto: 'Bitcoin'
};
export function pvHoy(c, M) {
  if (!M) return null;
  const q = (id) => { const x = c.q(id); return x && x.chg != null && isFinite(x.chg) ? x.chg : null; };
  const spy = q('spy'), ezu = q('ezu'), mchi = q('mchi'), emxc = q('emxc'), colo = q('colo'), cop = q('usdcop'), btc = q('btc');
  const dUs = q('dgs10'), dTes = q('tes10'), dTes1 = q('tes1'), dTes5 = q('tes5');
  if (spy == null && cop == null && colo == null) return null;
  const z = (x) => (x == null ? 0 : x / 100);
  const coRv = z(colo) + z(cop);                       // COLO está en dólares: en pesos, más el movimiento del dólar
  const rUs = dUs == null ? 0 : -8.5 * dUs / 100, rTes = dTes == null ? 0 : -6.5 * dTes / 100;
  // v5.3: TES por plazo (duración modificada aproximada: 1 año 0,95; 5 años 4,2); sin dato del día, el del TES a 10 años.
  const rTes5 = dTes5 != null ? -4.2 * dTes5 / 100 : rTes * 4.2 / 6.5, rTes1 = dTes1 != null ? -0.95 * dTes1 / 100 : rTes * 0.95 / 6.5;
  const K = P.BLOCKS, ix = (k) => K.indexOf(k);
  const acc = Object.fromEntries(Object.keys(DRV).map((k) => [k, 0]));
  PV.forEach((p, i) => {
    const s = M.share[i];
    if (!(s > 0)) return;
    const w = (k) => p.w[ix(k)] || 0;
    if (p.kind === 'beta') {
      if (p.id === 'crypto' && btc != null) acc.cripto += s * w('us_rv') * z(btc);
      else acc.accExt += s * w('us_rv') * (p.beta || 1) * z(spy);
    } else if (p.kind === 'co') {
      acc.accCo += s * w('co_rv') * (p.beta || 1) * coRv;
    } else {
      acc.accExt += s * (w('us_rv') * z(spy) + w('eu_rv') * z(ezu ?? spy) + w('cn_rv') * z(mchi ?? spy) + (w('as_rv') + w('la_rv') + w('ot_rv')) * z(emxc ?? spy));
      acc.accCo += s * w('co_rv') * coRv;
      acc.rfExt += s * (w('us_rf') + w('eu_rf') + w('cn_rf') + w('em_rf')) * (p.g || 0) * rUs;
      const dd = c.D && c.D.ret ? dEff(c.D.ret, p) : (p.d || 0), tk = p.tesK || 'co_rf';
      acc.rfCo += s * w(tk) * dd * (tk === 'co_rf1' ? rTes1 : tk === 'co_rf5' ? rTes5 : rTes);
    }
    acc.usd += s * (p.descob || 0) / 100 * z(cop);
  });
  const tot = Object.values(acc).reduce((a, b) => a + b, 0);
  const parts = Object.entries(acc).filter(([, v]) => Math.abs(v) >= 0.00005).map(([k, v]) => ({ k, name: DRV[k], v }))
    .sort((a, b) => Math.abs(b.v) - Math.abs(a.v));
  const src = { spy, colo, cop, dTes, dUs, btc };
  return { tot, amt: M.total * tot, parts, src };
}
// Frase corta para Inicio y texto de cada impulsor.
function drvTxt(p, S) {
  const s = S.src;
  const how = p.k === 'accExt' && s.spy != null ? `S&P 500 ${fmtSigned(s.spy, 2)} %` : p.k === 'accCo' && s.colo != null ? `COLO ${fmtSigned(s.colo, 2)} % en dólares` : p.k === 'usd' && s.cop != null ? `dólar ${fmtSigned(s.cop, 2)} % frente al peso`
    : p.k === 'rfCo' && s.dTes != null ? `TES 10 años ${fmtSigned(s.dTes * 100, 0)} pb` : p.k === 'rfExt' && s.dUs != null ? `Tesoro 10 años ${fmtSigned(s.dUs * 100, 0)} pb` : p.k === 'cripto' && s.btc != null ? `bitcoin ${fmtSigned(s.btc, 2)} %` : '';
  return { name: p.name, how };
}
export function hoyLine(c, M, cli, compact = false) {
  const H = pvHoy(c, M);
  if (!H) return '';
  const top = H.parts[0] ? drvTxt(H.parts[0], H) : null;
  return `<a class="pv-today" href="#mispv"><span class="pvt-k">Para tu PV${cli ? ` · ${esc(cli)}` : ''}</span><b class="t-${H.tot > 0 ? 'pos' : H.tot < 0 ? 'neg' : 'neu'}">≈ ${pp(H.tot)} hoy</b>${top && !compact ? `<small>Lo que más pesa: ${esc(top.name.toLowerCase())}${top.how ? ` (${esc(top.how)})` : ''}.</small>` : ''}</a>`;
}
export function hoyCard(c, M, money, moneyS) {
  const H = pvHoy(c, M);
  if (!H) return '';
  const rows = H.parts.slice(0, 4).map((p) => { const t = drvTxt(p, H); return `<li><span><b>${esc(t.name)}</b><small>${esc(t.how)}</small></span><span class="t-${p.v > 0 ? 'pos' : 'neg'}">${pp(p.v)}</span></li>`; }).join('');
  return `<section class="card pv-hoy"><div class="card-h"><h2>Lo que significa para tu PV hoy</h2></div>
<div class="pvh-top"><b class="t-${H.tot > 0 ? 'pos' : H.tot < 0 ? 'neg' : 'neu'}">≈ ${pp(H.tot)}</b><small>${money ? moneyS(H.amt) + ' · ' : ''}estimado con tu composición y los movimientos de hoy</small></div>
${rows ? `<ul class="pvh-rows">${rows}</ul>` : ''}
<p class="note">Aproximación: acciones según su índice, renta fija por su sensibilidad al TES o al Tesoro de EE.UU. a 10 años y dólar según la parte sin cobertura. El valor de unidad oficial de Porvenir puede diferir.</p></section>`;
}

// ---------------------------------------------------------------- Metas: probabilidad y «¿qué pasa si…?»
export const probLabel = (p) => (p >= 0.75 ? 'alta' : p >= 0.5 ? 'media' : 'baja');
const onehot = (i) => PV.map((_, j) => (j === i ? 1 : 0));
// Fuente de la meta: todo el PV (−1) o un portafolio (su saldo, su rentabilidad esperada y su volatilidad).
export function goalBase(M, mp) {
  if (mp >= 0 && M.held[mp]) { const X = mixStats(M, onehot(mp)); return { v0: M.saldo[mp], mu: X.mu, vol: X.vol, name: PV[mp].short }; }
  const X = mixStats(M, M.share);
  return { v0: M.total, mu: X.mu, vol: X.vol, name: 'Todo el PV' };
}
export function whatIf(M, st, money) {
  const B = goalBase(M, st.mp);
  const run = (o) => goalSim(B.v0, o.monthly ?? st.monthly, o.years ?? st.years, o.mu ?? B.mu, o.vol ?? B.vol, st.goal, 800).prob;
  const base = run({});
  const extra = Math.max(200000, Math.round(st.monthly * 0.25 / 100000) * 100000);
  const rows = [
    [`Aportas ${money(extra)} más al mes`, run({ monthly: st.monthly + extra })],
    [`Te retiras 3 años después (${st.years + 3} años)`, run({ years: st.years + 3 })]
  ];
  // Con el diversificado que más probabilidad da (si no es el de hoy).
  let best = null;
  PV.forEach((p, i) => {
    if (p.kind !== 'div') return;
    const X = mixStats(M, onehot(i)), pr = run({ mu: X.mu, vol: X.vol });
    if (!best || pr > best.pr) best = { i, pr };
  });
  if (best && Math.abs(best.pr - base) >= 0.02) rows.push([`Todo en el ${PV[best.i].short}`, best.pr]);
  const li = rows.map(([t, pr]) => { const d = pr - base; return `<li><span>${esc(t)}</span><b class="t-${d > 0.005 ? 'pos' : d < -0.005 ? 'neg' : 'neu'}">${fmt(pr * 100, 0)} %</b><small>${d >= 0 ? '+' : '−'}${fmt(Math.abs(d) * 100, 0)} pts</small></li>`; }).join('');
  return `<div class="pv-wi"><h3 class="lec-h">¿Qué pasa si…?</h3><ul>${li}</ul></div>`;
}

// ---------------------------------------------------------------- Radiografía: región y emisores
export function xray(M, X, money, hide) {
  const K = P.BLOCKS;
  const reg = {};
  K.forEach((k, j) => { if (k.endsWith('_caja')) return; const r = P.REGION[P.regionOf(k)]; reg[r] = (reg[r] || 0) + X.blk[j]; });
  const cash = K.reduce((a, k, j) => a + (k.endsWith('_caja') ? X.blk[j] : 0), 0);
  if (cash > 0) reg['Liquidez'] = cash;
  const regs = Object.entries(reg).filter(([, v]) => v > 0.002).sort((a, b) => b[1] - a[1]);
  const cls = ['k-co', 'k-ex', 'k-rv', 'k-rf', 'k-lq', 'k-x6'];
  const stack = `<span class="pv-stack" aria-hidden="true">${regs.map(([, v], i) => `<i class="${cls[i % cls.length]}" style="width:${(v * 100).toFixed(1)}%"></i>`).join('')}</span>`;
  const lg = `<span class="pv-lg">${regs.map(([t, v], i) => `<span><i class="${cls[i % cls.length]}"></i>${esc(t)} <b>${pct(v, 0)}</b></span>`).join('')}</span>`;
  // Emisores: principales inversiones de cada ficha, ponderadas por el peso del portafolio en el PV.
  const em = {};
  PV.forEach((p, i) => { const s = M.share[i]; if (!(s > 0) || !p.ficha || !p.ficha.top) return; for (const [n, v] of p.ficha.top) { if (/liquidez/i.test(n)) continue; em[n] = (em[n] || 0) + s * v / 100; } });
  const tops = Object.entries(em).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const mx = tops.length ? tops[0][1] : 1;
  const li = tops.map(([n, v]) => `<li><span>${esc(n)}</span><span class="pv-bar sm"><i style="width:${(v / mx * 100).toFixed(1)}%"></i></span><span>${pct(v, 1)}${hide ? '' : ` · ${money(M.total * v)}`}</span></li>`).join('');
  return `<div class="pv-in"><span class="pv-in-t">Por región</span>${stack}${lg}</div>
${li ? `<h3 class="lec-h">Principales emisores de todo el PV</h3><ul class="pv-comp pv-top pv-emi">${li}</ul><p class="note">Suma las principales inversiones publicadas en cada ficha técnica, ponderadas por tu saldo en cada portafolio (no incluye las inversiones que no aparecen entre las principales).</p>` : ''}`;
}

// ---------------------------------------------------------------- Cuestionario de perfil de riesgo
export const QUIZ = [
  ['¿Cuándo planeas usar la mayor parte de este dinero?', ['En menos de 3 años', 'Entre 3 y 7 años', 'En más de 7 años']],
  ['Si tu PV cae 15 % en un mes, ¿qué harías?', ['Lo retiro o lo paso a algo más seguro', 'Espero sin cambiar nada', 'Aprovecho para aportar más']],
  ['¿Qué prefieres?', ['Proteger lo que tengo aunque gane poco', 'Un equilibrio entre crecer y proteger', 'Crecer lo más posible aunque haya caídas fuertes']],
  ['¿Qué tanta experiencia tienes con acciones, fondos o divisas?', ['Poca o ninguna', 'Algo: he invertido en fondos', 'Bastante: invierto con frecuencia']],
  ['Si perdieras este dinero, ¿cómo afectaría tu vida?', ['Mucho: es casi todo mi ahorro', 'Algo: tengo otros ahorros', 'Poco: es una parte pequeña']]
];
export function quizPerfil(ans) {
  if (!ans || ans.length < QUIZ.length || ans.some((a) => a == null)) return null;
  // El horizonte corto y la tolerancia a las caídas pesan doble (como en los cuestionarios de idoneidad).
  const w = [2, 2, 1, 1, 1], sc = ans.reduce((a, x, i) => a + x * w[i], 0) / (2 * w.reduce((a, b) => a + b, 0));
  const hard = ans[0] === 0 || ans[1] === 0 ? 1 : 2; // horizonte corto o reacción de venta limitan el perfil
  return Math.min(hard, sc < 0.38 ? 0 : sc < 0.7 ? 1 : 2);
}
export const PERFIL_RANGO = ['volatilidad hasta 5 % al año', 'volatilidad entre 5 % y 10 % al año', 'volatilidad mayor a 10 % al año'];
export function quizSheet(cliName, ans, PERFIL) {
  const qs = QUIZ.map(([q, ops], i) => `<fieldset class="pv-q"><legend>${i + 1}. ${esc(q)}</legend>${ops.map((o, j) => `<button type="button" class="pv-qo" data-act="pv-qa" data-v="${i}:${j}" aria-pressed="${ans[i] === j}">${esc(o)}</button>`).join('')}</fieldset>`).join('');
  const r = quizPerfil(ans);
  return `<h2>Perfil de riesgo${cliName ? ` · ${esc(cliName)}` : ''}</h2><p class="muted">Cinco preguntas para estimar qué tanta variación tolera tu PV. Es orientativo: el perfil oficial lo define Porvenir en su encuesta.</p>
${qs}<div class="pv-qr">${r == null ? '<p class="muted">Responde todas las preguntas para ver tu perfil.</p>' : `<p class="pv-qres">Tu perfil estimado: <b>${esc(PERFIL[r])}</b><small>Rango de comodidad: ${esc(PERFIL_RANGO[r])}.</small></p><button type="button" class="btn" data-act="pv-qsave" data-v="${r}">Usar este perfil</button>`}</div>`;
}

// ---------------------------------------------------------------- Beneficio tributario (estimado)
// Reglas vigentes (Estatuto Tributario, con la Ley 2277 de 2022): los aportes voluntarios a fondos de pensiones son renta
// exenta hasta el 30 % del ingreso laboral o tributario del año y 3.800 UVT (art. 126-1); junto con la renta exenta laboral
// del 25 % (máx. 790 UVT) y las demás deducciones, no pueden pasar del 40 % del ingreso neto ni de 1.340 UVT al año
// (art. 336). Tabla del art. 241 para personas naturales. UVT 2026: $52.374 (Resolución DIAN 000238 de 2025).
export const UVT = 52374;
const TABLA = [[1090, 0, 0], [1700, 0.19, 1090], [4100, 0.28, 1700], [8670, 0.33, 4100], [18970, 0.35, 8670], [31000, 0.37, 18970], [Infinity, 0.39, 31000]];
function impuesto(base) {
  const u = base / UVT;
  if (u <= 1090) return 0;
  // Impuesto marginal acumulado por tramos (equivale a la tabla con sus sumas fijas).
  let t = 0, prev = 0;
  for (const [hasta, tar] of TABLA) { const tramo = Math.min(u, hasta) - prev; if (tramo > 0) t += tramo * tar; prev = hasta; if (u <= hasta) break; }
  return t * UVT;
}
const marginal = (base) => { const u = base / UVT; for (const [hasta, tar] of TABLA) if (u <= hasta) return tar; return 0.39; };
// ingreso: anual laboral; aporte: anual al PV; otras: otras deducciones o rentas exentas del año (dependientes, intereses
// de vivienda, AFC…). Aportes obligatorios a salud y pensión: 8 % del ingreso (ingreso no constitutivo de renta).
export function taxCalc(ingreso, aporte, otras = 0) {
  const incr = 0.08 * ingreso, neto = ingreso - incr;
  const tope40 = Math.min(0.4 * neto, 1340 * UVT);
  const calc = (a) => {
    const pv = Math.min(a, 0.3 * ingreso, 3800 * UVT);
    const lab = Math.min(0.25 * Math.max(0, neto - pv - otras), 790 * UVT);
    const ben = Math.min(pv + otras + lab, tope40);
    const base = Math.max(0, neto - ben);
    return { pv, lab, ben, base, imp: impuesto(base) };
  };
  const sin = calc(0), con = calc(aporte);
  // Aporte útil: el mayor aporte que todavía baja el impuesto (por los topes del 30 %, 3.800 UVT, 40 % y 1.340 UVT).
  let lo = 0, hi = Math.min(0.3 * ingreso, 3800 * UVT);
  const full = calc(hi).ben;
  for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (calc(m).ben < full - 1) lo = m; else hi = m; }
  return { ahorro: Math.max(0, sin.imp - con.imp), sin, con, util: hi, marg: marginal(sin.base), tope40, neto };
}
export function taxTop(st, money) {
  const T = taxCalc(st.ing * 12, st.apo * 12, st.otr * 12);
  const sobra = st.apo * 12 - T.util;
  return `<div class="pv-tx-top"><div class="pv-prob t-pos"><b>${money(T.ahorro)}</b><small>menos de impuesto de renta al año (estimado)</small></div>
<dl class="pv-kp sm"><div><dt>Aporte con beneficio</dt><dd>${money(T.util / 12)}</dd><small>al mes, como máximo</small></div><div><dt>Tarifa marginal</dt><dd>${fmt(T.marg * 100, 0)} %</dd><small>sin el aporte</small></div><div><dt>Beneficio usado</dt><dd>${money(T.con.ben)}</dd><small>de ${money(T.tope40)} posibles</small></div></dl>
${sobra > 12 * 50000 ? `<p class="pv-al al-warn"><span>!</span><b>Parte del aporte no da beneficio</b><small>Unos ${money(sobra / 12)} al mes superan los topes; igual se invierten en tu PV.</small></p>` : ''}</div>`;
}
export const TAX_NOTE = `<p><b>Cómo se calcula.</b> Los aportes a pensiones voluntarias son renta exenta hasta el 30 % del ingreso laboral del año y 3.800 UVT (art. 126-1 del Estatuto Tributario). Sumados a la renta exenta laboral del 25 % (máx. 790 UVT) y a tus demás deducciones, no pueden pasar del 40 % del ingreso neto ni de 1.340 UVT al año (art. 336, Ley 2277 de 2022). Ingreso neto: ingreso menos los aportes obligatorios a salud y pensión (se suponen en 8 %). Impuesto con la tabla del art. 241. UVT 2026: $52.374 (Resolución DIAN 000238 de 2025).</p>
<p><b>Condiciones.</b> El beneficio se mantiene si el dinero permanece al menos 10 años, o si se retira para comprar vivienda o para la pensión; si se retira antes sin cumplirlas, se pierde y se practica retención. Supone un asalariado residente; no incluye dependientes ni otras cédulas.</p>
<p><b>Estimación de referencia.</b> Usa las reglas vigentes en 2026; no es una asesoría tributaria. Para tu caso particular, consulta a tu asesor tributario.</p>`;
