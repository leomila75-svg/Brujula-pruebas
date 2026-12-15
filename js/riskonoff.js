// Tono del día: Risk on / Risk off con su intensidad (idea 7 de la v4; decidido por Leonardo el 2-dic-2026).
// Puntaje = promedio de los movimientos de hoy medidos en desviaciones típicas (volatilidad diaria de 60 sesiones),
// cada uno con el signo que corresponde al apetito por riesgo. Solo cuentan los activos con dato de hoy.
//  Global: S&P 500 (+), VIX (−), dólar amplio (−) y monedas emergentes (peso mexicano y real; + cuando se aprecian).
//  Colombia: acciones colombianas (+), peso colombiano (+ cuando se aprecia) y TES a 10 años (− cuando sube la tasa).
// Intensidad: |puntaje| < 0,25 neutral; 0,25–0,75 leve; 0,75–1,5 moderado; 1,5 o más agresivo.
export const RO_CUTS = [0.25, 0.75, 1.5];
export const RO_SETS = {
  global: [['spy', 1, 'S&P 500'], ['vix', -1, 'VIX'], ['broad', -1, 'Dólar amplio'], ['usdmxn', -1, 'Peso mexicano', 'em'], ['usdbrl', -1, 'Real brasileño', 'em']],
  colombia: [['colo', 1, 'Acciones Colombia'], ['usdcop', -1, 'Peso colombiano'], ['tes10', -1, 'TES 10 años']]
};
export function riskTone(c, scope, zf) {
  const set = RO_SETS[scope === 'colombia' ? 'colombia' : 'global'];
  const parts = [];
  for (const [id, sign, label, grp] of set) {
    const m = zf(c, id, false);
    if (!m || !m.today || m.z == null || !isFinite(m.z)) continue;
    parts.push({ id, label, grp, z: m.z, s: sign * m.z, move: m.move, unit: m.unit });
  }
  // Las monedas emergentes cuentan como un solo componente (promedio).
  const em = parts.filter((p) => p.grp === 'em');
  const comps = parts.filter((p) => p.grp !== 'em').map((p) => p.s);
  if (em.length) comps.push(em.reduce((a, p) => a + p.s, 0) / em.length);
  if (comps.length < 2) return { ok: false, parts, scope };
  const score = comps.reduce((a, b) => a + b, 0) / comps.length;
  const a = Math.abs(score);
  const level = a < RO_CUTS[0] ? 0 : a < RO_CUTS[1] ? 1 : a < RO_CUTS[2] ? 2 : 3;
  const dir = level === 0 ? 'neutral' : score > 0 ? 'on' : 'off';
  const label = level === 0 ? 'Neutral' : `Risk ${dir} ${['', 'leve', 'moderado', 'agresivo'][level]}`;
  return { ok: true, score, level, dir, label, parts, n: comps.length, scope };
}
// Barra de siete tramos centrada en neutral: Risk off a la izquierda, Risk on a la derecha.
export function roBar(T) {
  if (!T || !T.ok) return '';
  const edges = [-3, -1.5, -0.75, -0.25, 0.25, 0.75, 1.5, 3];
  const s = Math.max(-3, Math.min(3, T.score));
  let k = edges.findIndex((e, i) => i > 0 && s <= e); if (k < 1) k = 7;
  const pos = ((k - 1) + (s - edges[k - 1]) / (edges[k] - edges[k - 1])) / 7 * 100;
  const segs = [3, 2, 1, 0, 1, 2, 3].map((lv, i) => `<i class="ro-s ${i < 3 ? 'off' : i > 3 ? 'on' : 'neu'} l${lv}"></i>`).join('');
  const fmtZ = (z) => `${z >= 0 ? '+' : '−'}${Math.abs(z).toFixed(1).replace('.', ',')}σ`;
  const det = T.parts.map((p) => `${p.label} ${fmtZ(p.s)}`).join(' · ');
  return `<div class="ro" role="img" aria-label="Tono de hoy: ${T.label}. Puntaje ${fmtZ(T.score)}: ${det}"><div class="ro-bar">${segs}<b class="ro-mk" style="left:${pos.toFixed(1)}%"></b></div>
<div class="ro-lab"><span>Risk off</span><span class="ro-now ro-${T.dir}"><small>Tono de hoy:</small> ${T.label}</span><span>Risk on</span></div></div>`;
}
export function roDetail(T) {
  if (!T || !T.parts || !T.parts.length) return '';
  const fmtZ = (z) => `${z >= 0 ? '+' : '−'}${Math.abs(z).toFixed(1).replace('.', ',')}σ`;
  return `Cálculo del tono (${T.scope === 'colombia' ? 'Colombia' : 'global'}): ${T.parts.map((p) => `${p.label} ${fmtZ(p.s)}`).join(', ')}` +
    (T.ok ? `; promedio ${fmtZ(T.score)}. Cada movimiento de hoy se mide frente a su volatilidad diaria habitual (60 sesiones), con el signo del apetito por riesgo. Neutral por debajo de 0,25σ; leve hasta 0,75σ; moderado hasta 1,5σ; agresivo desde 1,5σ.` : '. Faltan datos de hoy para calcularlo.');
}
