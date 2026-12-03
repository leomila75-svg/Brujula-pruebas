// Régimen de mercado (idea 16): risk-on o risk-off a partir de los movimientos de 20 días y de las correlaciones
// móviles de 60 días entre acciones, bonos y dólar. Usa las series diarias del portafolio (rendimientos.json).
import { esc, fmt, fmtSigned, infoNote } from './util.js';

const corr = (a, b) => {
  const n = a.length; let ma = 0, mb = 0;
  for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; }
  ma /= n; mb /= n;
  let sab = 0, saa = 0, sbb = 0;
  for (let i = 0; i < n; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; }
  return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : null;
};
const sum = (a, i0, i1) => { let s = 0; for (let i = i0; i <= i1; i++) s += a[i]; return s; };
const sd = (a, i0, i1) => { const n = i1 - i0 + 1; let m = 0; for (let i = i0; i <= i1; i++) m += a[i]; m /= n; let v = 0; for (let i = i0; i <= i1; i++) v += (a[i] - m) ** 2; return Math.sqrt(v / Math.max(1, n - 1)); };

function series(RT) {
  const B = RT.blocks, n = RT.n;
  const eq = B.us_rv.r, bond = B.us_rf.r;
  const usd = new Float64Array(n), emfx = B.em_rv.fx || new Float64Array(n), cop = new Float64Array(n), emUsd = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    usd[i] = -(B.eu_rv.fx ? B.eu_rv.fx[i] : 0);          // dólar frente al euro (sube = dólar más fuerte)
    cop[i] = -RT.usdcop[i];                               // peso frente al dólar (sube = peso más fuerte)
    emUsd[i] = B.em_rv.r[i] + (B.em_rv.fx ? B.em_rv.fx[i] : 0);
  }
  return { eq, bond, usd, emfx, cop, emUsd };
}
// Puntaje risk-on/off de un día: promedio de z-scores de 20 días (acciones, monedas emergentes, dólar invertido).
function scoreAt(X, i) {
  const z = (a, sign = 1) => { const v = sd(a, i - 260, i) * Math.sqrt(20); return v > 0 ? sign * sum(a, i - 19, i) / v : 0; };
  return (z(X.eq) + z(X.emfx) + z(X.usd, -1)) / 3;
}
let memoR = { k: null, v: null };
export function regimeOf(RT) {
  if (!RT) return null;
  if (memoR.k !== RT.fin + '|' + RT.n) memoR = { k: RT.fin + '|' + RT.n, v: regime(RT) };
  return memoR.v;
}
export function regime(RT) {
  if (!RT || RT.n < 400) return null;
  const X = series(RT), n = RT.n, last = n - 1;
  const win = (a, i) => Array.from(a.slice(i - 59, i + 1));
  const c = (a, b, i) => corr(win(a, i), win(b, i));
  const now = { sb: c(X.eq, X.bond, last), sd: c(X.eq, X.usd, last), ce: c(X.cop, X.emUsd, last) };
  const prev = { sb: c(X.eq, X.bond, last - 21), sd: c(X.eq, X.usd, last - 21), ce: c(X.cop, X.emUsd, last - 21) };
  const sc = scoreAt(X, last), sc20 = scoreAt(X, last - 20);
  const hist = [], histSc = [];
  for (let i = Math.max(300, n - 2 * 261); i <= last; i += 2) {
    const v = c(X.eq, X.bond, i); if (v != null) hist.push([RT.dates[i], v]);
    histSc.push([RT.dates[i], scoreAt(X, i)]);
  }
  const label = sc >= 0.75 ? 'Risk-on' : sc >= 0.25 ? 'Risk-on moderado' : sc > -0.25 ? 'Neutral' : sc > -0.75 ? 'Risk-off moderado' : 'Risk-off';
  const tone = sc >= 0.25 ? 'pos' : sc <= -0.25 ? 'neg' : 'neu';
  return { score: sc, score20: sc20, label, tone, now, prev, hist, histSc, date: RT.dates[last] };
}
const sbTxt = (v) => (v == null ? '' : v > 0.3 ? 'Acciones y bonos se mueven juntos: los bonos no protegen; las tasas y la inflación mandan.'
  : v < -0.3 ? 'Acciones y bonos se mueven en sentido contrario: los bonos vuelven a servir de refugio.'
    : 'Relación débil entre acciones y bonos.');
const sdTxt = (v) => (v == null ? '' : v < -0.3 ? 'El dólar sube cuando caen las acciones: funciona como refugio.'
  : v > 0.3 ? 'Dólar y acciones suben juntos: el dólar no está actuando como refugio.' : 'Relación débil entre acciones y dólar.');
const ceTxt = (v) => (v == null ? '' : v > 0.4 ? 'El peso se mueve con las bolsas emergentes: cotiza como activo de riesgo.'
  : v < 0.1 ? 'El peso se mueve por factores propios, poco ligado a las bolsas emergentes.' : 'Ligadura moderada del peso con las bolsas emergentes.');

export function regimeCard(R) {
  if (!R) return '';
  const row = (t, v, p, txt) => `<li><span class="rg-n">${esc(t)}<small>${esc(txt)}</small></span><span class="rg-v"><b>${fmtSigned(v, 2)}</b><small>hace 1 mes ${fmtSigned(p, 2)}</small></span></li>`;
  const n = infoNote('Régimen de mercado', `<p>Movimiento de 20 días de las acciones de EE.UU., las monedas emergentes y el dólar, medido contra su volatilidad: ${fmtSigned(R.score, 2)} (hace un mes ${fmtSigned(R.score20, 2)}). Por encima de +0,25 domina el apetito por riesgo; por debajo de −0,25, la aversión.</p><p>Correlaciones de 60 días hábiles (−1 a +1). El gráfico muestra la correlación entre acciones y bonos de EE.UU. de los últimos 2 años.</p>`);
  return `<section class="card" aria-labelledby="h-rgm"><div class="card-h"><h2 id="h-rgm">Régimen de mercado${n.btn}</h2><span class="badge t-${R.tone}">${esc(R.label)}</span></div>
${n.div}
<ul class="rg">${row('Acciones y bonos de EE.UU.', R.now.sb, R.prev.sb, sbTxt(R.now.sb))}${row('Acciones y dólar', R.now.sd, R.prev.sd, sdTxt(R.now.sd))}${row('Peso colombiano y bolsas emergentes', R.now.ce, R.prev.ce, ceTxt(R.now.ce))}</ul>
<div class="ichart sm" data-chart="regimen" aria-label="Correlación de 60 días entre acciones y bonos de EE.UU., últimos 2 años"></div>
<p class="note">Correlación acciones–bonos de EE.UU., últimos 2 años.</p></section>`;
}
// Frase para la Lectura del día cuando el régimen cambió en el último mes.
export function regimeWatch(R) {
  if (!R) return null;
  const flip = (a, b) => a != null && b != null && Math.sign(a) !== Math.sign(b) && Math.abs(a - b) > 0.4;
  if (flip(R.now.sb, R.prev.sb)) return R.now.sb > 0 ? 'Cambio de régimen: acciones y bonos volvieron a moverse juntos en el último mes; los bonos protegen menos ante caídas.' : 'Cambio de régimen: los bonos volvieron a moverse contra las acciones en el último mes y recuperan su papel de refugio.';
  if ((R.score >= 0.25) !== (R.score20 >= 0.25) || (R.score <= -0.25) !== (R.score20 <= -0.25)) return `Régimen de mercado: pasa a ${R.label.toLowerCase()} (${fmt(R.score, 2)}) frente a hace un mes.`;
  return null;
}
