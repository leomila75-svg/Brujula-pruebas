// Vistas: cada función devuelve HTML. Los eventos se manejan por delegación en app.js (data-act).
import { CLASSES, KEY_LINKS, VERSION, TICKER } from './config.js';
import { gauge, spark, zoneBar, riskMatrix, riskRadar, fmtDate } from './charts.js';
import { quote, tilesFor, heatmap, PERIODS, VMAX, tagNews, inst, retSeries } from './model.js';
import { rankedNews, HZ_TXT } from './lectura.js';
import { roBar, roDetail } from './riskonoff.js';
import { VAL_REG_NAMES, HORIZONS, SCOPES, scopeName, defaultFrom, hzName, perText, compSub, zoneFor, zIdx, riskTone, focoState, YEARS, VAL_YEARS, VAL_PARTS, valYears, valFx, valPart, fmtVal, wkDay, memoria, seriesFor } from './indices.js';
import { spanishVoices, voiceLabel, pickVoice, voiceState } from './voz.js';
import { aiTime, aiMoment, audioState, whyFor } from './mercado-ia.js';
import { pvModelFor, pvState } from './mispv.js';
import { hoyLine } from './mispv-extra.js';
import { lpCard } from './largo-plazo.js';
import { assetsCard } from './vista-valoracion.js';
import { sinceLine } from './visita.js';
import { MAP_W, MAP_H, MAP_PATHS, MAP_LABELS } from './mapa-datos.js';
import { regimeOf, regimeCard } from './regimen.js';
import { calendarCard, wirpCard, calNote, WIRP_NOTE, tesCurveCard } from './vista-mercados.js';
import { pfCfg, compCardPf, retCard, methodPf } from './vista-portafolio.js';
import { infoNote, fmt, fmtSigned, esc, addDays, todayStr, valAt, percentile, diffSince, changeSince, ytdChange, minMaxSince, sma, volPercentile } from './util.js';

const I = {
  info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.6v.01"/></svg>',
  shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7.5 3v5.5c0 4.6-3.2 8.3-7.5 9.5-4.3-1.2-7.5-4.9-7.5-9.5V6z"/></svg>',
  trend: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 16.5l5.5-5.5 4 4 7.5-7.5"/><path d="M15 7.5h5.5V13"/></svg>',
  scale: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v16M7.5 20h9M5 7h14"/><path d="M5 7l-2.5 6.5a3 3 0 0 0 5 0zM19 7l-2.5 6.5a3 3 0 0 0 5 0z"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 15v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4.5" height="6.5" rx="1.6"/><rect x="16.5" y="14" width="4.5" height="6.5" rx="1.6"/></svg>',
  chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6l-6 6 6 6"/></svg>',
  alert: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l9 15.5H3z"/><path d="M12 10v4.5M12 17.2v.01"/></svg>',
  oct: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.3 3h7.4L21 8.3v7.4L15.7 21H8.3L3 15.7V8.3z"/><path d="M12 8v5M12 16.2v.01"/></svg>',
  ok: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8.3 12.3l2.5 2.5 5-5.3"/></svg>',
  lines: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 6h14M5 10.5h14M5 15h9M5 19.5h6"/></svg>',
  stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="2"/></svg>',
  news: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5h11v14H6.5A1.5 1.5 0 0 1 5 17.5z"/><path d="M16 9h3v8.5a1.5 1.5 0 0 1-3 0M8 9h5M8 12.5h5M8 16h3"/></svg>',
  ext: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>'
};
const toneIcon = (tone) => (tone === 'serious' || tone === 'critical' ? I.oct : tone === 'warn' ? I.alert : I.ok);

export function relTime(ms) {
  if (!ms) return '—';
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'ahora';
  if (m < 60) return `hace ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} d`;
}
const asOfText = (q) => (q.srcLabel ? q.srcLabel : q.live ? 'En vivo' : q.manual ? 'Manual' : q.asOf ? 'Cierre ' + fmtDate(q.asOf, 'short') : '');
// En acciones se prioriza mostrar si el dato es futuro, preapertura o cierre (no la tendencia).
const footText = (q) => (q.src && q.src !== 'live' ? asOfText(q) : (q.trend || asOfText(q)));
const tkTag = (q) => (q.src === 'fut' ? ' fut.' : q.src === 'pre' ? ' pre' : '');

// ---------- Piezas compartidas ----------
function seg(act, options, current, label) {
  return `<div class="seg" role="group" aria-label="${esc(label)}">${options.map(([v, t]) =>
    `<button type="button" data-act="${act}" data-v="${esc(v)}" aria-pressed="${v === current}">${esc(t)}</button>`).join('')}</div>`;
}
function chips(current, withFav = false) {
  const list = withFav ? [{ id: 'fav', label: '★ Mi lista' }, ...CLASSES] : CLASSES;
  return `<div class="chips" role="group" aria-label="Clase de activo">${list.map((c) =>
    `<button type="button" class="chip" data-act="cls" data-v="${c.id}" aria-pressed="${c.id === current}">${esc(c.label)}</button>`).join('')}</div>`;
}
const idsFor = (c, cls) => (cls === 'fav' && favs(c).length ? favs(c) : tilesFor(cls === 'fav' ? 'todos' : cls));
function meter(level, tone) {
  return `<span class="meter t-${tone}" aria-hidden="true">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= level ? 'on' : ''}"></i>`).join('')}</span>`;
}
// Antigüedad de los datos que arma el proceso diario en GitHub (Valoración, TES, bonos y monedas).
// Corre a las 5:17 a. m., 7:37 a. m. y 5:43 p. m.; si pasan más de 26 horas sin datos nuevos, se avisa.
export function valAge(c) {
  const g = c.D.val && c.D.val.generado;
  if (!g) return null;
  const t = Date.parse(g);
  if (!isFinite(t)) return null;
  const h = (Date.now() - t) / 36e5;
  const d = new Date(t);
  const hoy = new Date();
  const same = d.toDateString() === hoy.toDateString();
  const ayer = new Date(hoy.getTime() - 864e5).toDateString() === d.toDateString();
  const hora = d.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
  const dia = same ? 'hoy' : ayer ? 'ayer' : d.toLocaleDateString('es-CO', { weekday: 'short', day: 'numeric', month: 'short' });
  return { h, stale: h > 26, txt: `${dia}, ${hora}` };
}
export function banner(c) {
  if (c.D.demo) {
    return `<div class="banner demo"><div><strong>Modo demostración.</strong> Las cifras son sintéticas. Conecta tus claves gratuitas para ver datos en vivo.</div><a class="btn sm" href="#ajustes">Conectar</a></div>`;
  }
  const errs = Object.entries(c.D.status).filter(([, v]) => v.state === 'error');
  const missing = Object.entries(c.D.status).filter(([k, v]) => v.state === 'missing' && k !== 'news');
  if (errs.length) {
    const names = { fred: 'FRED', fh: 'Finnhub', td: 'Twelve Data', trm: 'TRM', news: 'Noticias', conews: 'Noticias de Colombia', gnews: 'Google Noticias', yf: 'Yahoo Finance', val: 'Datos de Valoración', ret: 'Datos del portafolio', cal: 'Calendario económico', wirp: 'Tasas esperadas' };
    return `<div class="banner err"><div><strong>Algunas fuentes fallaron:</strong> ${errs.map(([k, v]) => `${names[k] || k} (${esc(v.msg)})`).join(' · ')}</div><a class="btn sm" href="#ajustes">Revisar</a></div>`;
  }
  const va = valAge(c);
  if (va && va.stale) {
    return `<div class="banner"><div><strong>Datos de Valoración atrasados:</strong> la última actualización del proceso diario fue ${esc(va.txt)}. Se muestran los últimos datos disponibles.</div></div>`;
  }
  if (missing.length) {
    return `<div class="banner"><div>Faltan claves para completar el tablero (${missing.map(([k]) => ({ fred: 'FRED', fh: 'Finnhub', td: 'Twelve Data' }[k] || k)).join(', ')}).</div><a class="btn sm" href="#ajustes">Agregar</a></div>`;
  }
  return '';
}

function tile(q) {
  return `<a class="tile" href="#activo-${q.id}" aria-label="${esc(q.it.name)} ${esc(q.valueText)}, ${esc(q.chgText)}">
<span class="tile-top"><span class="tile-name"><b>${esc(q.it.name)}</b><small>${esc(q.it.sub)}</small></span>${spark(q.spark, q.tone)}</span>
<span class="tile-val">${esc(q.valueText)}</span>
<span class="tile-foot"><span class="chg t-${q.tone}">${esc(q.chgText)}</span><small>${esc(footText(q))}</small></span></a>`;
}

// ---------- Inicio ----------
// «Mi lista» (Bloomberg, Koyfin): los favoritos del usuario reemplazan las cotizaciones clave de Inicio.
export const favs = (c) => (Array.isArray(c.S.fav) ? c.S.fav.filter((id) => inst(id)) : []);
function ticker(c) {
  const F = favs(c), ids = F.length ? F : TICKER;
  return `<div class="ticker${F.length ? ' mine' : ''}" aria-label="${F.length ? 'Mi lista' : 'Cotizaciones clave'}">${F.length ? '<a class="tk tk-star" href="#mercados" aria-label="Mi lista">★</a>' : ''}${ids.map((id) => {
    const q = c.q(id);
    return `<a class="tk" href="#activo-${id}"><span class="tk-h"><span>${esc((q.it.short || q.it.name) + tkTag(q))}</span><span class="t-${q.tone}">${esc(q.chgText)}</span></span><b>${esc(q.valueText)}</b></a>`;
  }).join('')}</div>`;
}

// ---------- Instrumentos ----------
export const KIND = {
  apetito: { title: 'Brújula', sub: 'Apetito por riesgo', q: '¿Qué tan dispuesto está el mercado a asumir riesgo?' },
  tendencia: { title: 'Tendencia', sub: '', q: '¿Los precios suben o bajan de forma sostenida frente a sus medias de 50 y 200 días?' },
  valoracion: { title: 'Valoración', sub: '', q: '¿Qué tan caros están los activos frente a su historia?' },
  riesgo: { title: 'Mapa de riesgos', sub: '', q: '¿Dónde se están acumulando los riesgos que podrían cambiar el rumbo?' }
};
const KICON = { apetito: I.shield, tendencia: I.trend, valoracion: I.scale, riesgo: I.alert };
// Tono del cambio: más apetito o más tendencia es positivo; más riesgo es negativo; la valoración es neutra.
const dTone = (kind, d) => (d == null || Math.abs(d) < 0.5 ? 'neu' : kind === 'valoracion' ? 'neu' : (kind === 'riesgo' ? -d : d) > 0 ? 'pos' : 'neg');
function deltaTxt(V, short = false) {
  if (!V || V.delta == null) return '';
  const a = Math.abs(V.delta);
  const P = perText(V.horizon, V), cmp = short ? P.short : P.cmp;
  return a < 0.5 ? `Sin cambio ${cmp}` : `${V.delta > 0 ? '▲' : '▼'} ${fmt(a, 1)} pts ${cmp}`;
}
const NEED = {
  global: 'datos de FRED', us: 'datos de FRED', eu: 'datos de FRED, Yahoo Finance (Euro Stoxx 50) y la historia de EZU (Twelve Data)', cn: 'datos de FRED y la historia de MCHI (Twelve Data)',
  em: 'datos de FRED y la historia de EMXC (Twelve Data)', colombia: 'datos de FRED, la TRM y la historia de COLO (Twelve Data)',
  latam: 'datos de FRED, la historia de ILF (Twelve Data) y las monedas de la región', asia: 'datos de FRED, la historia de EWT, EWY e INDA (Twelve Data) y las monedas de la región'
};

// Selector de horizonte (uno solo para toda la app: si se cambia aquí, cambia en todos los módulos). v5.2: el valor es
// siempre el de hoy; cada botón muestra cuánto cambió frente al inicio de su horizonte.
function hzSeg(c, kind = 'apetito', mini = false) {
  const Ik = c.I && (kind === 'valoracion' ? c.I.valView || c.I.valoracion : c.I[kind]);
  const from = c.S.hzFrom || defaultFrom();
  if (mini) {
    return `<div class="seg hz mini" role="group" aria-label="Horizonte (se aplica a toda la app)">${HORIZONS.map(([v, t]) => `<button type="button" data-act="hz" data-v="${v}" aria-pressed="${v === c.ui.hz}">${esc(v === 'desde' ? fmtDate(from, 'short') : t)}</button>`).join('')}</div>`;
  }
  const seg = `<div class="seg hz" role="group" aria-label="Horizonte: cambio frente al inicio de cada período (se aplica a toda la app)">${HORIZONS.map(([v, t]) => {
    const H = Ik && Ik.byH[v];
    const dd = H && H.delta != null ? H.delta : null;
    const lab = v === 'desde' ? `Desde el ${fmtDate(from)}` : v === 'dia' ? 'Día' : t;
    const tone = dTone(kind, dd);
    return `<button type="button" data-act="hz" data-v="${v}" aria-pressed="${v === c.ui.hz}" aria-label="${esc(lab)}${dd == null ? '' : `: ${dd >= 0 ? 'sube' : 'baja'} ${fmt(Math.abs(dd), 0)} puntos`}"><span>${esc(t)}</span>${dd == null ? `<small>${v === 'desde' ? esc(fmtDate(from, 'short')) : '—'}</small>` : `<b class="hd t-${tone}">${Math.abs(dd) < 0.5 ? '=' : `${dd > 0 ? '▲' : '▼'}${fmt(Math.abs(dd), 0)}`}</b>`}</button>`;
  }).join('')}</div>`;
  if (c.ui.hz !== 'desde') return seg;
  const max = addDays(todayStr(), -1), min = addDays(todayStr(), -1826);
  return `${seg}<div class="hz-from"><label for="hz-from">Comparar desde</label><input type="date" id="hz-from" value="${esc(from)}" min="${min}" max="${max}"><span>hasta hoy</span></div>`;
}
// Selector de región: mapa del mundo con la región elegida resaltada; las etiquetas sobre el mapa son los botones.
// v5.3: EM sin China = Latam + Asia sin China + EMEA (tocar EMEA elige EM sin China).
const MAP_KEY = { us: 'usa', eu: 'euro', cn: 'china', latam: 'latam', asia: 'asia', em: 'emea', colombia: 'colombia' };
const MAP_ON = { em: ['latam', 'asia', 'emea'] };
const MAP_LAB = { em: 'emx' };
function scopeChips(c) {
  const sel = c.ui.scope;
  const fillOf = (k) => (sel === 'global' || MAP_KEY[sel] === k || (MAP_ON[sel] || []).includes(k) ? 'on' : 'reg');
  const svg = `<svg viewBox="0 0 ${MAP_W} ${MAP_H}" preserveAspectRatio="none" aria-hidden="true"><path class="m-rest" d="${MAP_PATHS.rest}"/>${
    Object.entries(MAP_KEY).map(([v, k]) => `<path class="m-${fillOf(k)}" data-act="scope" data-v="${v}" d="${MAP_PATHS[k]}"/>`).join('')}</svg>`;
  const lab = SCOPES.map(([v, t]) => {
    const [x, y] = MAP_LABELS[v === 'global' ? 'global' : MAP_LAB[v] || MAP_KEY[v]];
    return `<button type="button" class="m-lab" style="left:${x}%;top:${y}%" data-act="scope" data-v="${v}" aria-pressed="${v === sel}">${esc(t)}</button>`;
  }).join('');
  return `<div class="mapsel" role="group" aria-label="Región">${svg}${lab}</div>`;
}
// v5.3 (pedido de Leonardo, 23-dic): el mapa es el selector de región estándar, arriba en Inicio, Mercados y Riesgo.
// Al bajar en la pantalla, una píldora fija bajo el encabezado recuerda la región y, al tocarla, sube al mapa.
const PIN_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-6.2-6.5-11A6.5 6.5 0 0 1 18.5 10c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/></svg>';
export function regionBar(c) {
  return `<div class="regbar" aria-label="Región elegida: ${esc(scopeName(c.ui.scope))}">${scopeChips(c)}</div>
<button type="button" class="regpin" data-act="regpin" aria-hidden="true" tabindex="-1" aria-label="Región: ${esc(scopeName(c.ui.scope))}. Toca para cambiarla">${PIN_SVG}<b>${esc(scopeName(c.ui.scope))}</b><small>Cambiar</small></button>`;
}
// Activos de cada región en Mercados › Activos (Global = todos).
const REG_IDS = {
  us: ['spy', 'qqq', 'dji', 'vix', 'dgs2', 'dgs10', 'curve', 'real10', 'hy', 'broad', 'wti'],
  eu: ['ezu', 'eurusd'], cn: ['mchi', 'copper'],
  em: ['emxc', 'eem', 'ilf', 'ewt', 'ewy', 'inda', 'emhy', 'usdmxn', 'usdbrl'],
  latam: ['ilf', 'usdmxn', 'usdbrl', 'emhy', 'copper'], asia: ['ewt', 'ewy', 'inda', 'eem'],
  colombia: ['colo', 'usdcop', 'tes1', 'tes5', 'tes10', 'beco10', 'banrep', 'brent']
};
// Con una región elegida, «Destacados» muestra todos sus activos; las demás clases se filtran por región.
const inScope = (c, ids) => {
  const R = REG_IDS[c.ui.scope];
  if (!R) return ids;
  if (!c.ui.cls || c.ui.cls === 'todos') return R.slice();
  return ids.filter((id) => R.includes(id));
};
// Valoración: las tarjetas muestran la agregada o la del activo elegido (Acciones, Bonos o Moneda).
const vOf = (c, kind) => (kind === 'valoracion' ? c.V.valView || c.V.valoracion : c.V[kind]);
const iOf = (c, kind) => (kind === 'valoracion' ? c.I.valView || c.I.valoracion : c.I[kind]);
const chartKind = (kind) => (kind === 'valoracion' ? 'valView' : kind);
// Selector de activo de Valoración (va en la tarjeta, en Riesgo y en el detalle).
function valPartSel(c) {
  return `<div class="valpart">${seg('valpart', VAL_PARTS, valPart(c.S), 'Valoración por activo')}</div>`;
}
const PART_NAME = { rv: 'Acciones', bono: 'Bonos 10 años', fx: 'Moneda' };
// Sin puntaje (p. ej., P/U del COLCAP en construcción): se muestran los datos que sí hay.
function valEmpty(c, V) {
  const rows = V && V.comps && V.comps.length ? `<ul class="cms">${compRows(V, 'valoracion')}</ul>` : '';
  return `<p class="muted">${rows ? 'Todavía sin puntaje: la historia de este dato está en construcción.' : 'Sin datos suficientes todavía.'}</p>${rows}`;
}
// Componentes de un instrumento: barra = puntaje orientado como el instrumento (0–100).
function compRows(V, kind, max = 99) {
  // v5.2: barra y dato son los de hoy; la flecha es el cambio frente al inicio del horizonte elegido.
  const pre = '';
  return V.comps.slice(0, max).map((x) => {
    const sc = kind === 'apetito' ? x.score : x.v;
    const d = kind === 'apetito' ? x.d : x.v != null && x.prev != null ? x.v - x.prev : null;
    const dt = d == null || Math.abs(d) < 1 ? '' : `<small class="t-${dTone(kind, d)}">${d > 0 ? '▲' : '▼'}${fmt(Math.abs(d), 0)}</small>`;
    const bar = kind === 'riesgo' ? `r-${riskTone(sc)}` : `z${zIdx(sc)}`;
    const wt = kind === 'apetito' && x.w != null ? ` · peso ${fmt(x.w * 100, 0)} %` : '';
    return `<li class="cm"><span class="cm-n"><b>${esc(x.name)}</b><small>${esc(pre + compSub(x, kind) + wt)}</small></span><span class="d-bar" aria-hidden="true"><i class="${bar}" style="width:${sc == null ? 0 : Math.max(2, Math.round(sc))}%"></i></span><span class="cm-v">${sc == null ? '—' : fmt(sc, 0)}${dt}</span></li>`;
  }).join('');
}

// Fila de memoria de la Brújula: valor diario de la sesión anterior, hace una semana, un mes y un año.
function memRow(c) {
  const m = memoria(c.I && c.I.apetito).slice(1).filter((x) => x.v != null);
  if (!m.length) return '';
  const zt = (v) => (v < 20 ? 'z1' : v < 40 ? 'z2' : v < 60 ? 'z3' : v < 80 ? 'z4' : 'z5');
  return `<ul class="memo" aria-label="Brújula en fechas anteriores">${m.map((x) => `<li title="${esc(zoneFor('apetito', x.v))} · ${esc(x.date)}"><small>${esc(x.label)}</small><b class="${zt(x.v)}">${fmt(x.v, 0)}</b><span>${esc(zoneFor('apetito', x.v))}</span></li>`).join('')}</ul>`;
}
export function brujulaCard(c, opt = {}) {
  const V = c.V.apetito, sc = c.ui.scope, scName = scopeName(sc), withG = opt.gauge !== false;
  let body;
  if (!V || V.value == null) {
    body = `${withG ? gauge(null, 'Brújula sin datos') : ''}${hzSeg(c)}<p class="muted center">Se necesitan ${NEED[sc] || NEED.global} para calcular la Brújula${c.ui.hz === 'desde' ? ' desde la fecha elegida' : ''}.</p>`;
  } else {
    const live = V.live ? '<span class="live-tag">En vivo</span>' : '';
    body = `${withG ? `<div class="gauge-wrap">${gauge(V.value, `Brújula ${scName}: ${Math.round(V.value)} de 100, ${V.zone}`)}</div>` : ''}
<div class="regime"><strong>${withG ? '' : `<b class="rg-v z${zIdx(V.value)}">${Math.round(V.value)}</b>`}${esc(V.zone)}</strong>${live}<span class="t-${dTone('apetito', V.delta)}">${esc(deltaTxt(V))}</span></div>
${memRow(c)}${hzSeg(c)}
<div class="ichart" data-chart="inst" data-kind="apetito" aria-hidden="true"></div>
<button type="button" class="cm-btn" data-act="pillar" data-v="apetito" aria-label="Ver los componentes de la Brújula"><ul class="cms">${compRows(V, 'apetito')}</ul></button>`;
  }
  return `<section class="card bru" aria-labelledby="h-bru"><div class="card-h"><h2 id="h-bru">Brújula<span class="h-sub">Apetito por riesgo</span><button type="button" class="ib" data-act="bru" aria-label="Cómo se calcula y ponderaciones">${I.info}</button></h2></div>
${body}</section>`;
}
// Hoja de la Brújula («i»): velocímetro en vivo, ponderaciones ajustables y cómo se calcula.
export const BRU_METHOD = `<p><b>Qué mide.</b> ¿Qué tan dispuesto está el mercado a asumir riesgo? Cada componente mide aversión al riesgo: volatilidad, diferencial de crédito o monedas refugio.</p>
<p><b>Cómo se calcula.</b> El nivel de cada componente se ubica como <b>percentil de sus últimos ${YEARS} años</b> (0 = el más bajo del período, 100 = el más alto). La Brújula es <b>100 menos el promedio ponderado</b> de esos percentiles: 100 = calma total, 0 = pánico. Por defecto todos los componentes pesan lo mismo.</p>
<p><b>Zonas.</b> 0–20 aversión extrema · 20–40 aversión · 40–60 neutral · 60–80 apetito · 80–100 euforia.</p>
<p><b>Componentes de acciones (v5.2, Global y EE.UU.).</b> <i>Impulso del S&amp;P 500</i>: distancia del índice a su media de 125 sesiones (alto = apetito). <i>Acciones frente a bonos</i>: retorno del S&amp;P 500 en 20 sesiones menos el retorno total aproximado del Tesoro a 10 años en el mismo lapso (alto = se prefieren acciones; bajo = se buscan bonos como refugio).</p>
<p><b>Horizontes.</b> La Brújula muestra siempre el apetito por riesgo de <b>hoy</b>. El horizonte elige contra cuándo se compara y cuánta trayectoria se ve: Día = frente a la sesión anterior; Semana = frente a hace 5 sesiones; Mes = frente a hace 21; YTD = frente al cierre del año pasado; Desde = frente a la fecha elegida.</p>
<p class="muted">Volatilidades realizadas: 21 sesiones, anualizadas. Monedas: desvío frente a su promedio de 1 año. Barra más larga = más apetito por riesgo.</p>`;
export function bruSheet(c) {
  const V = c.V.apetito, sc = c.ui.scope, scName = scopeName(sc);
  const head = `<h2>Brújula · ${esc(scName)}</h2>`;
  if (!V || V.value == null) return `${head}<p class="muted">Sin datos suficientes todavía.</p><div class="method">${BRU_METHOD}</div>`;
  const custom = !!(c.S.bruW && c.S.bruW[sc]);
  const rows = V.comps.map((x, i) => `<li><span class="bw-h"><label for="bw-${i}">${esc(x.name)}</label><span class="bw-sc" title="Apetito de este componente (0–100)">${x.score == null ? '—' : fmt(x.score, 0)}</span><output id="bwo-${i}">${fmt((x.w || 0) * 100, 0)} %</output></span>
<input type="range" class="bw-sl" id="bw-${i}" data-i="${i}" data-k="${esc(x.key)}" min="0" max="100" step="1" value="${Math.round((x.w || 0) * 100)}"></li>`).join('');
  return `<div class="bru-sh">${head}
<div class="bw-top"><div class="gauge-wrap" id="bw-g">${gauge(V.value, `Brújula ${scName}: ${Math.round(V.value)} de 100, ${V.zone}`, 'bw')}</div><p class="bw-z"><b id="bw-z">${esc(V.zone)}</b><small>${esc(hzName(c.ui.hz))}</small></p></div>
<div class="bw-hd"><h3 class="lec-h">Ponderaciones</h3><span class="bw-cols"><span>Apetito</span><span>Peso</span></span></div>
<ul class="bw">${rows}</ul>
<div class="btn-row"><button type="button" class="btn sm ghost" data-act="bw-eq"${custom ? '' : ' disabled'}>Pesos iguales</button></div>
<p class="note">Al mover una barra, las demás se ajustan en proporción para que todo sume 100 %. Los pesos se guardan en este equipo, para ${esc(scName)}, y cambian la Brújula en toda la app.</p>
<h3 class="lec-h">Cómo se calcula</h3><div class="method">${BRU_METHOD}</div></div>`;
}
const cap = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

// Tendencia y Valoración: valor, zona, barra de zonas, serie y componentes.
const ZLAB = { tendencia: ['Bajista', 'Lateral', 'Alcista'], valoracion: ['Barata', 'Neutral', 'Exigente'] };
export function instCard(c, kind) {
  const V = vOf(c, kind), K = KIND[kind], isVal = kind === 'valoracion';
  const vp = isVal ? valPart(c.S) : 'all';
  const head = `<div class="card-h"><h2 id="h-${kind}" class="h-icon">${KICON[kind]}${K.title}${vp !== 'all' ? `<span class="h-sub">${PART_NAME[vp]}</span>` : ''}</h2><button type="button" class="ib" data-act="pillar" data-v="${kind}" aria-label="Detalle de ${K.title}">${I.info}</button></div>${isVal ? valPartSel(c) : ''}`;
  if (!V || V.value == null) return `<section class="card inst" aria-labelledby="h-${kind}">${head}${isVal ? valEmpty(c, V) : '<p class="muted">Sin datos suficientes todavía.</p>'}</section>`;
  const z = zIdx(V.value);
  return `<section class="card inst" aria-labelledby="h-${kind}">${head}
<div class="in-top"><b class="in-v z${z}">${Math.round(V.value)}</b><span class="in-z"><strong>${esc(V.zone)}</strong><small class="in-hz">${esc(cap(HZ_TXT[c.ui.hz] || 'hoy'))}${isVal ? ` frente a ${valYears(c.S)} años` : ''}</small><small class="t-${dTone(kind, V.delta)}">${esc(deltaTxt(V, true))}</small></span></div>
${zoneBar(V.value, V.prev, `${K.title}: ${Math.round(V.value)} de 100, ${V.zone}`)}<div class="zb-lab" aria-hidden="true">${ZLAB[kind].map((t) => `<span>${t}</span>`).join('')}</div>
${hzSeg(c, kind, true)}<div class="ichart sm" data-chart="inst" data-kind="${chartKind(kind)}" aria-hidden="true"></div>
${isVal ? `<a class="cm-btn" href="#valoracion" aria-label="Ver Valoración por región"><ul class="cms">${compRows(V, kind)}</ul></a><a class="link block" href="#valoracion">Ver Valoración por región${I.chev}</a>` : `<button type="button" class="cm-btn" data-act="pillar" data-v="${kind}" aria-label="Ver los componentes de ${K.title}"><ul class="cms">${compRows(V, kind)}</ul></button>`}
</section>`;
}

// Mapa de riesgos: matriz nivel × cambio (o telaraña del nivel de hoy) y lista de focos.
const FO_ORDER = { alerta: 0, alto: 1, vigilar: 2, alivio: 3, calma: 4, na: 5 };
const sortFocos = (xs) => xs.map((x) => ({ ...x, st: focoState(x) }))
  .sort((a, b) => FO_ORDER[a.st.key] - FO_ORDER[b.st.key] || (b.score || 0) - (a.score || 0));
function focos(V) {
  return sortFocos(V.comps.map((x) => ({ ...x, score: x.v, d: x.v != null && x.prev != null ? x.v - x.prev : null })));
}
const ST_ICON = { alerta: I.oct, alto: I.alert, vigilar: I.alert, alivio: I.alert, calma: I.ok, na: I.info };
const RD_CMP = [['no', 'Ninguna'], ['1s', '1S'], ['1m', '1M'], ['3m', '3M'], ['1a', '1A'], ['fecha', 'Fecha']];
const RD_BACK = { '1s': [7, 'hace 1 semana'], '1m': [30, 'hace 1 mes'], '3m': [91, 'hace 3 meses'], '1a': [365, 'hace 1 año'] };
// Telaraña: nivel de hoy de cada foco frente a la fecha elegida (mismo orden de ejes siempre).
function radarData(c, V) {
  const Ir = c.I.riesgo, d0 = Ir.date;
  const k = RD_CMP.some(([v]) => v === c.S.radarCmp) ? c.S.radarCmp : '1m';
  let dc = null, dcTxt = '';
  if (k === 'fecha') { dc = wkDay(c.S.radarFrom && c.S.radarFrom < d0 ? c.S.radarFrom : addDays(d0, -30)); dcTxt = fmtDate(dc); }
  else if (RD_BACK[k]) { dc = wkDay(addDays(d0, -RD_BACK[k][0])); dcTxt = `${RD_BACK[k][1]} (${fmtDate(dc, k === '1a' ? 'full' : 'short')})`; }
  const now = Ir.daily(d0).vals, then = dc ? Ir.daily(dc).vals : null;
  const items = V.comps.map((x, i) => {
    const a = now[i], b = then && then[i];
    const score = a && a.p != null ? a.p : null, before = b && b.p != null ? b.p : null;
    return { ...x, now: a, score, before, d: score != null && before != null ? score - before : null };
  });
  return { k, d0, dc, dcTxt, items: sortFocos(items), axes: items.map((x) => ({ ...x, st: focoState(x) })) };
}
export function mapaCard(c, full = false) {
  const V = c.V.riesgo;
  if (!V || V.value == null) return `<section class="card mapa"><div class="card-h"><h2>Mapa de riesgos</h2></div><p class="muted">Necesita la clave de FRED (tasas, curva, inflación esperada, estrés, petróleo y dólar).</p></section>`;
  const tone = riskTone(V.value);
  const mv = c.S.mapView === 'arana' ? 'arana' : 'matriz';
  let F, fig, lead, ctl = '', vs = '';
  if (mv === 'arana') {
    // Telaraña: el dato de hoy y, si se elige, la comparación con otra fecha (línea punteada).
    const R = radarData(c, V);
    F = R.items;
    vs = R.dc ? ` vs. ${fmtDate(R.dc, R.k === '1a' || R.k === 'fecha' ? 'full' : 'short')}` : '';
    const rpts = R.axes.map((x) => ({ sn: x.sn, name: x.name, x: x.score, prev: x.before, tone: x.st.tone, state: x.st.label }));
    fig = `${riskRadar(rpts, { label: `Telaraña de riesgos ${scopeName(c.ui.scope)}, hoy${R.dc ? ' frente al ' + fmtDate(R.dc) : ''}` })}
<div class="rd-leg" aria-hidden="true"><span><i></i>Hoy (${esc(fmtDate(R.d0, 'short'))})</span>${R.dc ? `<span><i class="p"></i>${esc(R.k === 'fecha' ? fmtDate(R.dc) : cap(R.dcTxt))}</span>` : ''}</div>`;
    lead = `Nivel de hoy de cada foco: percentil de ${YEARS} años, hacia afuera más riesgo.${R.dc ? ` La línea punteada es el nivel ${R.k === 'fecha' ? 'del ' + fmtDate(R.dc) : R.dcTxt}.` : ''}`;
    const min = addDays(todayStr(), -1826), max = addDays(R.d0, -1);
    ctl = `<div class="rd-cmp"><span class="lab">Comparar con</span>${seg('rdcmp', RD_CMP, R.k, 'Comparar la telaraña con')}</div>
${R.k === 'fecha' ? `<div class="hz-from"><label for="rd-from">Comparar con el</label><input type="date" id="rd-from" value="${esc(R.dc)}" min="${min}" max="${max}"></div>` : ''}`;
  } else {
    F = focos(V);
    const per = `hoy ${perText(c.ui.hz, V).cmp}`;
    const pts = F.filter((x) => x.score != null).map((x) => ({ sn: x.sn, name: x.name, x: x.score, y: x.d == null ? 0 : x.d, tone: x.st.tone, state: x.st.label }));
    fig = `${riskMatrix(pts, { label: `Mapa de riesgos ${scopeName(c.ui.scope)}`, years: YEARS })}
<div class="mq-leg" aria-hidden="true"><span><i class="alt"></i>Riesgo alto</span><span><i class="mod"></i>Moderado</span><span><i class="baj"></i>Bajo</span></div>`;
    lead = `Cada punto es un foco de riesgo: su nivel frente a ${YEARS} años (→) y cuánto cambió (↑), ${per}.`;
  }
  // En el inicio, los 4 focos más relevantes (la figura los muestra todos); en Riesgo, la lista completa.
  const rows = F.slice(0, full ? 99 : 4).map((x) => `<li class="fo t-${x.st.tone}"><span class="al-ic">${ST_ICON[x.st.key]}</span><span class="al-b"><span class="al-h"><b>${esc(x.name)}</b><span>${esc(x.st.label)} · ${x.score == null ? '—' : fmt(x.score, 0)}</span></span>
<span class="al-d">${esc(compSub(x, 'riesgo'))}${x.d == null ? '' : Math.abs(x.d) < 0.5 ? ` · sin cambio${vs}` : ` · ${x.d >= 0 ? '+' : '−'}${fmt(Math.abs(x.d), 0)} pts${vs}`}</span></span></li>`).join('');
  const nt = infoNote('Mapa de riesgos', `<p>${esc(lead)}${V.note ? ' ' + esc(V.note) : ''}</p>${methodPara('Mapa de riesgos')}<p>${esc(EXPL.riesgo)}</p>`);
  return `<section class="card mapa" aria-labelledby="h-ros"><div class="card-h"><h2 id="h-ros" class="h-icon">${I.alert}Mapa de riesgos${nt.btn}</h2><button type="button" class="badge t-${tone}" data-act="pillar" data-v="riesgo" aria-label="Mapa de riesgos: ${esc(zoneFor('riesgo', V.value))}, ${fmt(V.value, 0)}. Ver detalle">${toneIcon(tone)}${esc(zoneFor('riesgo', V.value))} · ${fmt(V.value, 0)}</button></div>
<div class="mq-tg">${seg('mapview', [['matriz', 'Matriz'], ['arana', 'Telaraña']], mv, 'Vista del Mapa de riesgos')}</div>${ctl}
${nt.div}
<div class="mq-b"><div class="mq-fig">${fig}</div>
<ul class="alerts focos">${rows}</ul></div>
${full ? '' : `<a class="link block" href="#riesgo">Ver el detalle en Riesgo${I.chev}</a>`}</section>`;
}

// ---------- El mercado hoy (antes «Lectura del día») ----------
function newsLink(n) {
  const inner = `${I.news}<span class="dn-b"><span class="dn-t">${esc(n.title)}</span><small>${esc([n.source, n.t ? relTime(n.t) : ''].filter(Boolean).join(' · '))}</small></span>`;
  return n.url ? `<a class="drv-n" href="${esc(n.url)}" target="_blank" rel="noopener">${inner}</a>` : `<span class="drv-n">${inner}</span>`;
}
function speakBtn() {
  const on = voiceState.on || audioState.on;
  return `<button type="button" class="pill-btn" data-act="speak" aria-label="${on ? 'Detener la lectura' : 'Escuchar El mercado hoy'}">${on ? `${I.stop}Detener` : `${I.play}Escuchar`}</button>`;
}
// Marca de la síntesis escrita con IA (hora de Bogotá) o, si quedó desactualizada, aviso de que se muestra la
// lectura automática con los datos de este momento.
function aiTag(L) {
  if (L.ai) return `<p class="ai-tag"><span class="ai-star" aria-hidden="true">✦</span>Escrita con IA · ${aiMoment(L.ai) ? `${esc(aiMoment(L.ai))} · ` : ''}${esc(aiTime(L.ai))}</p>`;
  if (L.aiStale) return `<p class="ai-tag stale">${I.info}<span>Lectura automática con datos de ahora: la de IA (${esc(aiTime(L.aiStale))}) ${esc(L.aiStale.why)}. Se renueva cada hora.</span></p>`;
  return '';
}
// Los indicadores de la app, con lo que miden y su horizonte (los mismos de las tarjetas). La síntesis con IA no
// opina sobre ellos: los muestra la app, para que El mercado hoy y las tarjetas digan siempre lo mismo.
export function indRow(c) {
  const V = c.V || {}, hz = HZ_TXT[c.ui.hz] || 'hoy', y = valYears(c.S);
  const items = [['apetito', 'Brújula', `(${hz})`], ['tendencia', 'Tendencia', `(${hz})`], ['valoracion', 'Valoración', `(${hz} frente a ${y} ${y === 1 ? 'año' : 'años'})`]]
    .map(([k, lab, h]) => {
      const X = V[k];
      if (!X || X.value == null) return '';
      const v = Math.round(X.value);
      return `<button type="button" class="ind z${zIdx(v)}" data-act="pillar" data-v="${k}" aria-label="${esc(`${lab} ${h}: ${v} de 100, ${X.zone}`)}"><small>${lab} <span>${esc(h)}</span></small><b>${v}<i>·</i>${esc(X.zone)}</b></button>`;
    }).filter(Boolean);
  return items.length ? `<div class="inds">${items.join('')}</div>` : '';
}
function lecScope(c, L) {
  const co = L.scope === 'colombia';
  const reg = !co && c.ui.scope !== 'global' ? scopeName(c.ui.scope) : '';
  return co ? 'Colombia' : reg || 'Global';
}
// Recuadro de la Lectura del día arriba del inicio (iPhone e iPad): titular, Escuchar y «Ver más» en el sitio.
// «Lo que significa para tu PV» (Robinhood): movimiento estimado del PV del cliente con los movimientos de hoy.
function pvLine(c, compact) {
  try { const M = pvModelFor(c); return M ? hoyLine(c, M, pvState(c.S).cli.nombre, compact) : ''; } catch (e) { return ''; }
}
export function lecturaStrip(c) {
  const L = c.L, open = !!c.ui.lecOpen;
  const watch = (L.watch || []).slice(0, 2).map((w) => `<li>${I.alert}<span>${esc(w)}</span></li>`).join('');
  return `<section class="card lec-strip${open ? ' open' : ''}" aria-labelledby="h-lec"><div class="ls-h"><h2 id="h-lec" class="h-icon">${I.lines}El mercado hoy<span class="lec-scope">${esc(lecScope(c, L))}</span></h2>${speakBtn()}</div>
${roBar(L.ro)}${aiTag(L)}<button type="button" class="ls-lead" data-act="lec-toggle" aria-expanded="${open}" aria-controls="ls-more"><span class="lead">${esc(L.headline || 'Preparando El mercado hoy…')}</span><span class="ls-more-t">${open ? 'Ver menos' : 'Ver más'}${I.chev}</span></button>
${pvLine(c, true)}<div id="ls-more" class="ls-body"${open ? '' : ' hidden'}><p class="body">${esc(L.short || L.body || 'Sin datos suficientes todavía.')}</p>
${watch ? `<h3 class="lec-h">Qué vigilar</h3><ul class="watch">${watch}</ul>` : ''}
<div class="lec-foot"><button type="button" class="link block" data-act="lectura">Leer el análisis completo${I.chev}</button></div></div></section>`;
}
export function lecturaCard(c) {
  const L = c.L;
  const watch = (L.watch || []).slice(0, 2).map((w) => `<li>${I.alert}<span>${esc(w)}</span></li>`).join('');
  return `<section class="card lec" aria-labelledby="h-lec"><div class="card-h"><h2 id="h-lec" class="h-icon">${I.lines}El mercado hoy<span class="lec-scope">${esc(lecScope(c, L))}</span></h2>${speakBtn()}</div>
${roBar(L.ro)}${aiTag(L)}<p class="lead">${esc(L.headline)}</p><p class="body">${esc(L.short || L.body || 'Sin datos suficientes todavía.')}</p>${pvLine(c, true)}
${watch ? `<h3 class="lec-h">Qué vigilar</h3><ul class="watch">${watch}</ul>` : ''}
<div class="lec-foot"><button type="button" class="link block" data-act="lectura">Leer el análisis completo${I.chev}</button></div></section>`;
}
// Qué lo está moviendo: un recuadro por impulsor con su catalizador y la noticia.
export function motoresCard(c) {
  const L = c.L;
  const ds = L.drivers || [];
  if (!ds.length) return '';
  const st = c.D.status && ((c.D.status.gnews && c.D.status.gnews.state === 'ok') ? c.D.status.gnews : c.D.status.news);
  const noNews = !ds.some((d) => d.news) && st && st.state === 'error' ? `<p class="note">No se pudieron cargar las noticias: ${esc(st.msg)}</p>` : '';
  const items = ds.map((d) => {
    const cat = d.catalyst && d.catalyst.para ? `<p class="mo-c"><b>Catalizador:</b> ${esc(cap(d.catalyst.para))}. ${esc(d.catalyst.mech || '')}</p>` : `<p class="mo-c">${esc(d.text)}</p>`;
    return `<li class="mo"><div class="drv-h"><span class="drv-tag t-${d.tone}">${esc(d.tag)}</span><small>${esc(d.when || '')}</small></div><b class="drv-t">${esc(d.title)}</b>${cat}${d.news ? newsLink(d.news) : ''}</li>`;
  }).join('');
  return `<section class="card mot" aria-labelledby="h-mot"><div class="card-h"><h2 id="h-mot" class="h-icon">${I.news}Qué lo está moviendo<span class="lec-scope">${esc(L.scope === 'colombia' ? 'Colombia' : 'Global')}</span></h2></div>
<ul class="mos">${items}</ul>${noNews}<button type="button" class="link block" data-act="lectura">Ver el análisis completo de cada impulsor${I.chev}</button></section>`;
}
// Lectura completa (hoja): resumen, cada impulsor con su análisis, qué vigilar y más titulares.
export function lecturaSheet(c) {
  const L = c.L;
  const co = L.scope === 'colombia';
  const drivers = (L.drivers || []).map((d) => `<li class="drv"><div class="drv-h"><span class="drv-tag t-${d.tone}">${esc(d.tag)}</span><small>${esc(d.when || '')}</small></div>
<b class="drv-t">${esc(d.title)}</b>${d.catalyst && d.catalyst.text ? `<p class="drv-c"><b>Catalizador:</b> ${esc(d.catalyst.text.replace(/^Catalizador:\s*/, ''))}</p>` : ''}<p>${esc(d.text)}</p>${d.news ? newsLink(d.news) : ''}</li>`).join('');
  const watch = (L.watch || []).map((w) => `<li>${I.alert}<span>${esc(w)}</span></li>`).join('');
  const heads = (L.headlines || []).map((n) => {
    const inner = `<span class="lh-t">${esc(n.title)}</span><small>${esc([n.source, n.t ? relTime(n.t) : ''].filter(Boolean).join(' · '))}</small>`;
    return `<li>${n.url ? `<a href="${esc(n.url)}" target="_blank" rel="noopener">${inner}</a>` : inner}</li>`;
  }).join('');
  const reg = !co && c.ui.scope !== 'global' ? scopeName(c.ui.scope) : '';
  if (L.ai) return aiSheet(c, L, drivers, watch, heads, co);
  return `<h2>El mercado hoy · ${esc(lecScope(c, L))}</h2>${roBar(L.ro)}<div class="sh-act">${speakBtn()}</div>
${aiTag(L)}<p class="lead">${esc(L.headline)}</p>${indRow(c)}<p class="body">${esc(L.body || 'Sin datos suficientes todavía.')}</p>
${drivers ? `<h3 class="lec-h">Qué lo está moviendo</h3><ul class="drvs">${drivers}</ul>` : ''}
${watch ? `<h3 class="lec-h">Qué vigilar</h3><ul class="watch">${watch}</ul>` : ''}
${heads ? `<h3 class="lec-h">${co ? 'Más titulares de Colombia' : 'Más titulares'}</h3><ul class="lheads">${heads}</ul>` : ''}
<a class="link block" href="#noticias">Ver todas las noticias${I.chev}</a>
${L.ro ? `<p class="note">${esc(roDetail(L.ro))}</p>` : ''}<p class="note">Lectura automática con reglas sobre los datos de ${co ? 'TRM, Twelve Data, FRED, Yahoo Finance y Google Noticias' : 'FRED, Yahoo Finance, Twelve Data, Finnhub y Google Noticias'}; cada impulsor muestra el titular más relacionado. ${reg ? `Los impulsores son globales; las cifras de la Brújula son las de ${esc(reg)}. ` : ''}${co ? 'Elige «Global» en la Brújula para ver la lectura internacional.' : 'Elige «Colombia» en la Brújula para ver la lectura local.'} No es una recomendación de inversión.</p>`;
}

// Lectura completa con IA: el análisis en párrafos, qué implica para cada mercado, qué vigilar, las fuentes citadas y,
// abajo, los impulsores medidos por la app (indicadores) y más titulares.
function aiSheet(c, L, drivers, watch, heads, co) {
  const ai = L.ai;
  const paras = (L.paras || []).map((t) => `<p class="body ai-p">${esc(t)}</p>`).join('');
  const imp = (ai.implicaciones || []).map((x) => `<li><b>${esc(x.mercado)}</b><span>${esc(x.texto)}</span></li>`).join('');
  const src = (ai.fuentes || []).map((n) => {
    const inner = `<span class="lh-t">${esc(n.titulo)}</span><small>${esc([n.medio, n.hora].filter(Boolean).join(' · '))}</small>`;
    return `<li>${n.url ? `<a href="${esc(n.url)}" target="_blank" rel="noopener">${inner}</a>` : inner}</li>`;
  }).join('');
  const medios = (ai.rss || []).filter((m) => m !== 'Google Noticias').slice(0, 6).join(', ');
  return `<h2>El mercado hoy · ${esc(lecScope(c, L))}</h2>${roBar(L.ro)}${aiTag(L)}<div class="sh-act">${speakBtn()}</div>
<p class="lead">${esc(L.headline)}</p>${indRow(c)}${paras || `<p class="body">${esc(L.body)}</p>`}${pvLine(c, false)}
${imp ? `<h3 class="lec-h">Qué implica para cada mercado</h3><ul class="ai-imp">${imp}</ul>` : ''}
${watch ? `<h3 class="lec-h">Qué vigilar</h3><ul class="watch">${watch}</ul>` : ''}
${src ? `<h3 class="lec-h">Noticias en las que se basa</h3><ul class="lheads">${src}</ul>` : ''}
${drivers ? `<h3 class="lec-h">Indicadores que lo confirman</h3><ul class="drvs">${drivers}</ul>` : ''}
${heads ? `<h3 class="lec-h">${co ? 'Más titulares de Colombia' : 'Más titulares'}</h3><ul class="lheads">${heads}</ul>` : ''}
<a class="link block" href="#noticias">Ver todas las noticias${I.chev}</a>
${L.ro ? `<p class="note">${esc(roDetail(L.ro))}</p>` : ''}<p class="note">Síntesis escrita por un modelo de inteligencia artificial (${esc(String(ai.modelo || '').replace(/^.*\//, ''))}) a partir de titulares públicos${medios ? ` de ${esc(medios)}${co ? ' y medios colombianos' : ''}` : ''} y de los movimientos del mercado, a las ${esc(aiTime(ai))} (hora de Colombia). Se revisa cada hora en días hábiles; si el mercado cambia de dirección, la app vuelve a la lectura automática hasta que haya un texto nuevo. No opina sobre la Brújula, la tendencia ni la valoración: esos los da la app, arriba, con su horizonte. Puede contener imprecisiones: revisa las fuentes. Si prefieres la lectura automática por reglas, cámbialo en Ajustes. No es una recomendación de inversión.</p>`;
}

function mercadosCard(c) {
  return `<section class="card" aria-labelledby="h-mer"><div class="card-h"><h2 id="h-mer">Mercados</h2><a class="link" href="#mercados">Ver todo${I.chev}</a></div>
${chips(c.ui.cls, favs(c).length > 0)}<div class="tiles">${idsFor(c, c.ui.cls).map((id) => tile(c.q(id))).join('')}</div></section>`;
}

function cell(v, vmax) {
  if (v == null || !isFinite(v)) return '<td class="hm-c na">—</td>';
  const a = (0.1 + 0.32 * Math.min(1, Math.abs(v * 100) / vmax)).toFixed(3);
  const cls = v > 0 ? 'hm-up' : v < 0 ? 'hm-dn' : '';
  return `<td class="hm-c ${cls}" style="--a:${a}">${fmtSigned(v * 100, Math.abs(v * 100) >= 10 ? 1 : 2)}%</td>`;
}
export function regionesCard(c) {
  const per = c.ui.per;
  const rows = heatmap(c.D, per);
  const [ve, vf] = VMAX[per];
  const rn = infoNote('Mapa de regiones', `<p>Verde: el activo se valoriza. Acciones en moneda local (índices) o en dólares (ETF); divisa frente al USD (en EE.UU., dólar amplio).${per === '1D' && rows.some((r) => r.src === 'fut' || r.src === 'pre') ? ' Fuera del horario de Nueva York se usan futuros y preapertura.' : ''}</p>`);
  return `<section class="card" aria-labelledby="h-reg"><div class="card-h"><h2 id="h-reg">Mapa de regiones${rn.btn}</h2>${seg('per', PERIODS.map((p) => [p, p]), per, 'Período')}</div>
${rn.div}
<div class="hm-wrap"><table class="hm"><thead><tr><th scope="col">Región</th><th scope="col">Acciones</th><th scope="col">Divisa</th></tr></thead><tbody>
${rows.map((r) => `<tr><th scope="row">${esc(r.name)}<small>${esc(r.ticker || '')}</small></th>${cell(r.eq, ve)}${cell(r.fx, vf)}</tr>`).join('')}
</tbody></table></div><div class="legend"><span>▼ Se desvaloriza</span><span class="sw" aria-hidden="true"><i class="hm-dn" style="--a:.42"></i><i class="hm-dn" style="--a:.2"></i><i></i><i class="hm-up" style="--a:.2"></i><i class="hm-up" style="--a:.42"></i></span><span>Se valoriza ▲</span></div></section>`;
}

// Ícono del medio a la izquierda de cada noticia (idea 11 de la v4). El ícono se pide al servicio público de íconos
// de Google con el dominio del medio; si no carga, queda un círculo con la inicial.
const SRC_DOM = {
  reuters: 'reuters.com', bloomberg: 'bloomberg.com', 'bloomberg línea': 'bloomberglinea.com', 'bloomberg linea': 'bloomberglinea.com', cnbc: 'cnbc.com',
  marketwatch: 'marketwatch.com', yahoo: 'finance.yahoo.com', 'yahoo finance': 'finance.yahoo.com', seekingalpha: 'seekingalpha.com', 'seeking alpha': 'seekingalpha.com',
  benzinga: 'benzinga.com', 'financial times': 'ft.com', ft: 'ft.com', 'the wall street journal': 'wsj.com', wsj: 'wsj.com', "barron's": 'barrons.com',
  forbes: 'forbes.com', 'business insider': 'businessinsider.com', 'investing.com': 'investing.com', 'motley fool': 'fool.com', 'the motley fool': 'fool.com',
  zacks: 'zacks.com', thestreet: 'thestreet.com', fortune: 'fortune.com', 'associated press': 'apnews.com', 'ap news': 'apnews.com', cnn: 'cnn.com', bbc: 'bbc.com',
  'the economist': 'economist.com', axios: 'axios.com', 'fox business': 'foxbusiness.com', 'nasdaq': 'nasdaq.com', 'investopedia': 'investopedia.com',
  portafolio: 'portafolio.co', 'la república': 'larepublica.co', 'la republica': 'larepublica.co', 'el tiempo': 'eltiempo.com', 'valora analitik': 'valoraanalitik.com',
  semana: 'semana.com', 'el espectador': 'elespectador.com', 'el colombiano': 'elcolombiano.com', infobae: 'infobae.com', 'el país': 'elpais.com', 'el pais': 'elpais.com',
  'dinero': 'semana.com', 'forbes colombia': 'forbes.co', 'caracol radio': 'caracol.com.co', 'blu radio': 'bluradio.com', 'rcn radio': 'rcnradio.com', 'noticias rcn': 'noticiasrcn.com'
};
function srcHost(n) {
  const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
  if (n.dom) return n.dom;
  if (n.srcUrl) { const h = host(n.srcUrl); if (h) return h; }
  const k = String(n.source || '').trim().toLowerCase();
  if (SRC_DOM[k]) return SRC_DOM[k];
  const h = n.url ? host(n.url) : '';
  return h && !/finnhub|news\.google|google\.com/.test(h) ? h : '';
}
function srcIcon(n) {
  const h = srcHost(n), ini = (String(n.source || '?').trim().match(/[A-Za-zÁÉÍÓÚÑáéíóúñ0-9]/) || ['?'])[0].toUpperCase();
  const d = encodeURIComponent(h);
  const alt = `https://icons.duckduckgo.com/ip3/${d}.ico`;
  return `<span class="nw-ic" data-i="${esc(ini)}" aria-hidden="true">${h ? `<img src="https://www.google.com/s2/favicons?domain=${d}&amp;sz=128" alt="" loading="lazy" referrerpolicy="no-referrer" data-alt="${alt}" onerror="if(this.dataset.alt){this.src=this.dataset.alt;this.dataset.alt=''}else{this.remove()}">` : ''}</span>`;
}
function newsItem(n) {
  const tags = n.tags || tagNews(n);
  const inner = `${srcIcon(n)}<span class="nw-b"><span class="nw-m"><span>${esc(n.source)}</span><span>${relTime(n.t)}</span></span><span class="nw-t">${esc(n.title)}</span>${tags.length ? `<span class="nw-tags">${tags.map((t) => `<i>${esc(t)}</i>`).join('')}</span>` : ''}</span>`;
  return n.url ? `<a class="nw" href="${esc(n.url)}" target="_blank" rel="noopener">${inner}</a>` : `<div class="nw">${inner}</div>`;
}
// ---------- Pulso del día: cuán inusual es el movimiento de hoy (en desviaciones típicas) ----------
const PULSO = [
  ['spy', 'S&P 500'], ['qqq', 'Nasdaq 100'], ['ezu', 'Euro Stoxx 50'], ['ewj', 'Nikkei 225'], ['emxc', 'EM sin China'],
  ['colo', 'Colombia (COLO)'], ['usdcop', 'Peso (COP)', true], ['dgs10', 'UST 10 años'], ['broad', 'Dólar amplio'],
  ['brent', 'Brent'], ['gold', 'Oro'], ['btc', 'Bitcoin'], ['vix', 'VIX']
];
const TODAY_SRC = new Set(['live', 'fut', 'pre', 'est']);
function dailyVol(s, rate, n = 60) {
  if (!s || s.length < n + 2) return null;
  const r = [];
  for (let i = s.length - n; i < s.length; i++) {
    const a = s[i - 1][1], b = s[i][1];
    if (rate) r.push((b - a) * 100); else if (a > 0 && b > 0) r.push(Math.log(b / a) * 100);
  }
  const m = r.reduce((x, y) => x + y, 0) / r.length;
  const v = Math.sqrt(r.reduce((x, y) => x + (y - m) * (y - m), 0) / (r.length - 1));
  return v > 0 ? v : null;
}
// Movimiento de hoy de un instrumento medido en desviaciones típicas de su volatilidad diaria (60 sesiones).
// inv: se invierte el signo (por ejemplo, el peso frente al dólar). Devuelve null si no hay dato de hoy.
export function todayZ(c, id, inv = false) {
  const Dc = c.D._close || c.D;
  let move, vol, tone, unit = '%', today, href = `#activo-${id}`, how = '';
  if (id === 'vix') {
    const y = c.D.yf && c.D.yf['^VIX'];
    const s = Dc.fred.VIXCLS;
    if (!y || !isFinite(y.pct) || !s) return null;
    today = new Date(y.t).toDateString() === new Date().toDateString();
    move = y.pct; vol = dailyVol(s, false); tone = move > 0 ? 'neg' : move < 0 ? 'pos' : 'neu'; href = ''; how = 'en vivo';
  } else {
    const q = c.q(id);
    if (!q || !isFinite(q.chg)) return null;
    const it = inst(id), rate = it.unit === 'rate';
    today = c.D.demo || TODAY_SRC.has(q.src) || (it.live && it.live.td);
    move = rate ? q.chg * 100 : (inv ? -q.chg : q.chg);
    unit = rate ? ' pb' : '%';
    vol = dailyVol(retSeries(Dc, it), rate);
    tone = inv ? (move > 0 ? 'pos' : move < 0 ? 'neg' : 'neu') : q.tone;
    how = (q.srcLabel || '').toLowerCase();
  }
  return { id, move, vol, unit, tone, today, href, how, z: vol ? move / vol : null };
}
export function pulsoRows(c) {
  const rows = [], stale = [];
  for (const [id, label, inv] of PULSO) {
    const m = todayZ(c, id, inv);
    if (!m) continue;
    if (!m.today) { stale.push(label); continue; }
    if (!m.vol) continue;
    rows.push({ id, label, href: m.href, move: m.move, unit: m.unit, z: m.z, vol: m.vol, tone: m.tone, how: m.how });
  }
  rows.sort((a, b) => b.z - a.z);
  return { rows, stale };
}
function pulsoCard(c) {
  const { rows, stale } = pulsoRows(c);
  if (!rows.length) return '';
  const MAX = 4;
  const up = rows.filter((r) => r.tone === 'pos').length, big = rows.filter((r) => Math.abs(r.z) >= 2).length;
  const fmtMove = (r) => `${fmtSigned(r.move, r.unit === ' pb' ? 0 : 2)}${r.unit}`;
  const bar = (r) => {
    const w = Math.min(Math.abs(r.z), MAX) / MAX * 50;
    const pos = r.z >= 0;
    const style = pos ? `left:50%;width:${w.toFixed(1)}%` : `right:50%;width:${w.toFixed(1)}%`;
    return `<span class="pz-track" aria-hidden="true"><i class="pz-g g2n"></i><i class="pz-g g0"></i><i class="pz-g g2p"></i><b class="pz-bar ${pos ? 'r' : 'l'} t-${r.tone}" style="${style}"></b>${Math.abs(r.z) > MAX ? `<em class="pz-over ${pos ? 'r' : 'l'}">›</em>` : ''}</span>`;
  };
  const row = (r) => {
    const aria = `${r.label}: ${fmtMove(r)} ${r.how}, ${fmtSigned(r.z, 1)} desviaciones típicas (volatilidad diaria habitual ${fmt(r.vol, r.unit === ' pb' ? 1 : 2)}${r.unit})`;
    const inner = `<span class="pz-n">${esc(r.label)}</span>${bar(r)}<span class="pz-v"><b>${esc(fmtMove(r))}</b><small>${fmtSigned(r.z, 1)}σ</small></span>`;
    return `<li>${r.href ? `<a class="pz-row" href="${r.href}" aria-label="${esc(aria)}" title="${esc(aria)}">${inner}</a>` : `<div class="pz-row" aria-label="${esc(aria)}" title="${esc(aria)}">${inner}</div>`}</li>`;
  };
  const pn = infoNote('Pulso del día', `<p>Movimiento de hoy frente a la volatilidad diaria habitual (60 sesiones): la barra mide cuántas desviaciones típicas (σ) se movió. Las líneas tenues marcan ±2σ: más allá, el movimiento es inusual.</p>`);
  return `<section class="card" aria-labelledby="h-pz"><div class="card-h"><h2 id="h-pz">Pulso del día${pn.btn}</h2><span class="badge">${up} de ${rows.length} a favor · ${big} inusuales</span></div>
${pn.div}
<ul class="pz">${rows.map(row).join('')}</ul>
<div class="pz-axis" aria-hidden="true"><span></span><span class="pz-ticks"><i style="left:0">−4σ</i><i style="left:50%">0</i><i style="left:100%">+4σ</i></span><span></span></div>
<div class="legend"><span><i class="sw1 t-pos"></i>A favor del activo (para tasas y VIX, cuando bajan)</span><span><i class="sw1 t-neg"></i>En contra</span></div>
${stale.length ? `<p class="note">Sin movimiento de hoy todavía: ${esc(stale.join(', '))}.</p>` : ''}</section>`;
}

// ---------- Tablero (v5.2): el estado del mercado de un vistazo ----------
// Velocímetro de la Brújula (apetito por riesgo de hoy) y, a su lado, Tendencia, Valoración, Riesgo y VIX: nivel de
// hoy, zona, barra 0–100 con el punto de comparación y el cambio frente al inicio del horizonte elegido.
const EX_K = [['tendencia', 'Tendencia'], ['valoracion', 'Valoración'], ['riesgo', 'Riesgo']];
const dTxt = (d, dec = 0) => (d == null ? '' : Math.abs(d) < (dec ? 0.05 : 0.5) ? '=' : `${d > 0 ? '▲' : '▼'}${fmt(Math.abs(d), dec)}`);
function exRow(c, kind, title) {
  const V = vOf(c, kind), Ik = iOf(c, kind);
  if (!V || V.value == null) return `<li><span class="ex-r na"><span class="ex-n"><b>${title}</b><small>Sin datos</small></span></span></li>`;
  const risk = kind === 'riesgo', v = V.value;
  const zc = risk ? `r-${riskTone(v)}` : `z${zIdx(v)}`, zone = risk ? zoneFor('riesgo', v) : V.zone;
  let path = [];
  try { path = seriesFor(Ik, c.ui.hz, c.S).map((x) => x[1]); } catch (e) { /* sin trayectoria */ }
  const tone = dTone(kind, V.delta);
  return `<li><button type="button" class="ex-r ${zc}${risk ? ' rk' : ''}" data-act="pillar" data-v="${kind}" aria-label="${esc(title)}: ${Math.round(v)} de 100, ${esc(zone)}. ${esc(deltaTxt(V))}. Ver detalle">
<span class="ex-n"><b>${title}</b><small>${esc(zone)}</small></span><span class="ex-v">${Math.round(v)}</span>
${zoneBar(v, V.prev, '')}<span class="ex-f">${spark(path, tone, 64, 18)}<small class="t-${tone}">${esc(dTxt(V.delta))}</small></span></button></li>`;
}
// VIX: volatilidad implícita de las opciones del S&P 500 a 1 mes (la única referencia de volatilidad de la app).
function vixInfo(c) {
  const s = c.D.fred && c.D.fred.VIXCLS;
  if (!s || s.length < 300) return null;
  const v = s[s.length - 1][1], d = s[s.length - 1][0];
  const Ig = (c.G && c.G.I && (c.G.I.tendencia || c.G.I.apetito)) || null;
  const base = Ig && Ig.byH[c.ui.hz] ? Ig.byH[c.ui.hz].w.base : null;
  const ib = base ? U_idx(s, base) : -1;
  const b = ib >= 0 ? s[ib][1] : null;
  const cut = `${+d.slice(0, 4) - 5}${d.slice(4)}`;
  const xs = s.filter((x) => x[0] > cut).map((x) => x[1]);
  const pct = xs.length ? (100 * xs.filter((x) => x <= v).length) / xs.length : null;
  return { v, d, b, delta: b != null ? v - b : null, pct, live: !!s.liveAt, zone: v >= 30 ? 'Alta tensión' : v >= 20 ? 'Para vigilar' : v >= 15 ? 'Normal' : 'Calma' };
}
const U_idx = (s, d) => { let lo = 0, hi = s.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (s[m][0] <= d) { r = m; lo = m + 1; } else hi = m - 1; } return r; };
function vixRow(c) {
  const X = vixInfo(c);
  if (!X) return '';
  const zc = X.v >= 30 ? 'r-critical' : X.v >= 20 ? 'r-serious' : X.v >= 15 ? 'r-warn' : 'r-good';
  const tone = X.delta == null || Math.abs(X.delta) < 0.05 ? 'neu' : X.delta > 0 ? 'neg' : 'pos';
  return `<li><a class="ex-r ${zc} rk" href="#activo-vix" aria-label="VIX ${fmt(X.v, 1)}, ${esc(X.zone)}, percentil ${fmt(X.pct, 0)} de 5 años">
<span class="ex-n"><b>VIX</b><small>${esc(X.zone)}${X.live ? ' · en vivo' : ''}</small></span><span class="ex-v">${fmt(X.v, 1)}</span>
${zoneBar(X.pct, null, '')}<span class="ex-f"><small class="ex-p">pctl. ${fmt(X.pct, 0)} (5 años)</small><small class="t-${tone}">${esc(dTxt(X.delta, 1))}</small></span></a></li>`;
}
export function execPanel(c) {
  const V = c.V.apetito, sc = c.ui.scope;
  const nt = infoNote('Estado del mercado', `<p>El tablero resume en una pantalla los indicadores de la app para la región elegida.</p>
<p><b>Brújula</b> (velocímetro): apetito por riesgo de hoy, de 0 (pánico) a 100 (euforia). <b>Tendencia</b>: qué tan estirados están los precios frente a sus medias de 50 y 200 días. <b>Valoración</b>: qué tan caros están acciones, bonos y moneda frente a su historia. <b>Riesgo</b>: Mapa de riesgos (tasas, curva, inflación esperada, estrés, petróleo y monedas). <b>VIX</b>: volatilidad implícita de las opciones del S&amp;P 500 a 1 mes, con su percentil de 5 años.</p>
<p><b>Horizonte.</b> Los niveles son siempre los de hoy. El horizonte elige contra cuándo se comparan (flechas, punto gris en cada barra y la línea de la trayectoria) y se aplica a toda la app.</p>`);
  const g = V && V.value != null
    ? `<div class="ex-g">${gauge(V.value, `Brújula ${scopeName(sc)}: ${Math.round(V.value)} de 100, ${V.zone}`, 'ex')}
<p class="ex-z"><button type="button" class="ex-zb" data-act="bru" aria-label="Brújula: cómo se calcula y ponderaciones"><strong class="z${zIdx(V.value)}">${esc(V.zone)}</strong></button><small class="t-${dTone('apetito', V.delta)}">${esc(deltaTxt(V, true))}</small>${V.live ? '<span class="live-tag">En vivo</span>' : ''}</p></div>`
    : `<div class="ex-g">${gauge(null, 'Brújula sin datos', 'ex')}<p class="ex-z"><small>Brújula sin datos suficientes</small></p></div>`;
  return `<section class="card exec" aria-labelledby="h-exec"><div class="card-h"><h2 id="h-exec">Estado del mercado${nt.btn}</h2><span class="h-sub">${esc(scopeName(sc))} · ${esc(hzName(c.ui.hz))}</span></div>${nt.div}
<div class="ex-b">${g}<ul class="ex-k">${EX_K.map(([k, t]) => exRow(c, k, t)).join('')}${vixRow(c)}</ul></div>
${hzSeg(c, 'apetito')}${sinceLine(c)}</section>`;
}
function hzFromInput(c) {
  const from = c.S.hzFrom || defaultFrom(), max = addDays(todayStr(), -1), min = addDays(todayStr(), -1826);
  return `<div class="hz-from"><label for="hz-from">Comparar desde</label><input type="date" id="hz-from" value="${esc(from)}" min="${min}" max="${max}"><span>hasta hoy</span></div>`;
}
export function viewHome(c) {
  // Orden pensado para el iPad (filas parejas); en el celular, CSS reordena en una sola columna.
  // El Mapa de riesgos, los impulsores y los mercados viven en sus pestañas (Riesgo, El mercado hoy y Noticias, Mercados).
  return `${banner(c)}${ticker(c)}${regionBar(c)}${execPanel(c)}${lecturaStrip(c)}${watchCard(c)}<div class="home-grid">
<div class="hm-s s-bru">${brujulaCard(c, { gauge: false })}</div>
<div class="hm-s s-ins">${instCard(c, 'tendencia')}${instCard(c, 'valoracion')}</div>
<div class="hm-s s-pul">${pulsoCard(c)}</div>
<div class="hm-s s-reg">${regionesCard(c)}</div></div>
<div class="inrow rep-go"><a class="btn sm ghost" href="#reporte">Reporte en PDF</a></div>
<p class="foot">Información de mercado, no recomendación de inversión. Fuentes y metodología en Ajustes.</p>`;
}

// ---------- Mercados ----------
const MK_TABS = [['activos', 'Activos'], ['calendario', 'Calendario'], ['tasas', 'Tasas esperadas']];
const CAL_REG = { global: 'todas', us: 'us', eu: 'eu', cn: 'cn', em: 'em', latam: 'latam', asia: 'asia', colombia: 'co' };
export function viewMarkets(c) {
  const mk = MK_TABS.some(([v]) => v === c.S.mk) ? c.S.mk : 'activos';
  const tabs = `<div class="seg mk" role="group" aria-label="Sección de Mercados">${MK_TABS.map(([v, t]) => `<button type="button" data-act="mk" data-v="${v}" aria-pressed="${v === mk}">${esc(t)}</button>`).join('')}</div>`;
  const map = regionBar(c), sc = c.ui.scope;
  if (mk === 'calendario') { const n = infoNote('Calendario', calNote(c)); return `<h1 class="page-h">Mercados${n.btn}<small>${esc(scopeName(sc))}</small></h1>${n.div}${map}${tabs}${calendarCard(c, CAL_REG[sc] || 'todas')}`; }
  if (mk === 'tasas') { const n = infoNote('Tasas esperadas', WIRP_NOTE); return `<h1 class="page-h">Mercados${n.btn}<small>${esc(scopeName(sc))}</small></h1>${n.div}${map}${tabs}${wirpCard(c, c.S.wirpH || 'us', sc)}${sc === 'global' || sc === 'colombia' ? tesCurveCard(c) : ''}`; }
  const mn = infoNote('Mercados', '<p>S&amp;P 500 y Nasdaq 100: índice durante la sesión de Nueva York y futuro E-mini fuera de ella. Euro Stoxx 50 y Nikkei 225: índice local. China, Emergentes, Latinoamérica y Colombia: ETF de EE.UU., con precio de preapertura desde las 4:00 de Nueva York.</p><p>Fuentes: Yahoo Finance y Finnhub.</p>');
  const ids = c.ui.cls === 'fav' ? idsFor(c, c.ui.cls) : inScope(c, idsFor(c, c.ui.cls));
  const none = !ids.length ? `<p class="muted">Sin activos de esta clase para ${esc(scopeName(sc))}. Elige otra clase o Global en el mapa.</p>` : '';
  return `<h1 class="page-h">Mercados${mn.btn}<small>${esc(scopeName(sc))}</small></h1>${mn.div}${map}${tabs}${chips(c.ui.cls, favs(c).length > 0)}${none}
<ul class="rows">${ids.map((id) => {
    const q = c.q(id);
    return `<li><a class="row" href="#activo-${id}"><span class="row-n"><b>${esc(q.it.name)}</b><small>${esc(q.it.sub)} · ${esc(asOfText(q))}</small></span>${spark(q.spark, q.tone, 64, 26)}<span class="row-v"><b>${esc(q.valueText)}</b><span class="t-${q.tone}">${esc(q.chgText)}</span></span></a></li>`;
  }).join('')}</ul>`;
}

// ---------- Riesgo ----------
function compCard(c, kind) {
  const V = vOf(c, kind), K = KIND[kind];
  if (!V || V.value == null) return `<section class="card"><div class="card-h"><h2 class="h-icon">${KICON[kind]}${K.title}</h2></div>${kind === 'valoracion' ? valSel(c) + valEmpty(c, V) : '<p class="muted">Sin datos suficientes.</p>'}</section>`;
  return `<section class="card"><div class="card-h"><h2 class="h-icon">${KICON[kind]}${K.title}</h2><button type="button" class="badge" data-act="pillar" data-v="${kind}" aria-label="${esc(K.title)}: ${fmt(V.value, 0)}, ${esc(V.zone)}. Ver detalle">${fmt(V.value, 0)} · ${esc(V.zone)}</button></div>
<p class="note pre">${esc(K.q)} Nivel de hoy; cambio ${esc(perText(V.horizon, V).cmp)}.</p>${kind === 'valoracion' ? valSel(c) : ''}<ul class="cms">${compRows(V, kind)}</ul>${V.note ? `<p class="note">${esc(V.note)}</p>` : ''}</section>`;
}
export function viewRisk(c) {
  return `<h1 class="page-h">Riesgo<small>${esc(scopeName(c.ui.scope))} · ${esc(hzName(c.ui.hz))}</small></h1>${regionBar(c)}${hzSeg(c, 'riesgo')}
${mapaCard(c, true)}${regimeCard(regimeOf(c.D.ret))}`;
}

// ---------- Noticias ----------
export function viewNews(c) {
  const st = c.D.status.gnews && c.D.status.gnews.state === 'ok' ? c.D.status.gnews : c.D.status.news;
  const list = rankedNews(c.D, c.S, 40);
  const nn = infoNote('Noticias', '<p>Ordenadas por relevancia: portada de negocios de Google Noticias, búsqueda de mercados en español y Finnhub; suben las que tocan los temas que más se mueven hoy. Los temas se detectan por palabras clave.</p>');
  return `<h1 class="page-h">Noticias${nn.btn}</h1>${nn.div}${list.length ? `<div class="news big">${list.map(newsItem).join('')}</div>` : `<p class="muted">${st.state === 'error' ? 'No se pudieron cargar: ' + esc(st.msg) : 'Cargando…'}</p>`}
`;
}

// ---------- Detalle de un activo ----------
const RANGES = [['1M', 31], ['3M', 92], ['6M', 183], ['1A', 366], ['3A', 1100], ['10A', 3660]];
export function viewAsset(c, id, range) {
  const it = inst(id);
  if (!it) return `<p class="muted">Activo no encontrado.</p>`;
  const q = c.q(id);
  const s = c.hist(it);
  const rate = it.unit === 'rate' || it.unit === 'spread';
  const k = (x) => (x == null ? '—' : rate ? `${fmtSigned(x * 100, 0)} pb` : `${fmtSigned(x * 100, 2)}%`);
  const ch = (d) => (rate ? diffSince(s, d) : changeSince(s, d));
  const mm = s && s.length >= 200 ? valAt(s) / sma(s, 200) - 1 : null;
  // Percentil sobre 10 años (o la historia disponible, p. ej. 3 años en los spreads ICE).
  const yrs = s && s.length > 1 ? Math.max(1, Math.min(10, Math.round((Date.parse(s[s.length - 1][0]) - Date.parse(s[0][0])) / 3.156e10))) : 10;
  const p3 = s ? percentile(s, 0, yrs) : null;
  const vol = s && !rate ? volPercentile(s, 0, yrs) : null;
  const yr = s ? minMaxSince(s, 365) : null;
  const ytd = s ? ytdChange(s, rate) : null;
  const fv = (v) => (it.unit === 'spread' ? fmt(v * 100, 0) + ' pb' : it.unit === 'rate' ? fmt(v, 2) + '%' : fmt(v, it.dec != null ? it.dec : 2));
  const stats = [
    ['Var. 1 semana', s ? k(ch(7)) : '—'], ['Var. 1 mes', s ? k(ch(30)) : '—'], ['Var. en el año', s ? k(ytd) : '—'], ['Var. 1 año', s ? k(ch(365)) : '—'],
    ['Distancia a MM200', mm == null ? '—' : `${fmtSigned(mm * 100, 1)}%`], [`Percentil ${yrs} años`, p3 == null ? '—' : fmt(p3, 0)],
    ['Volatilidad 21 días', vol ? `${fmt(vol.vol, 1)}% (pctl. ${fmt(vol.pct, 0)})` : '—'], ['Rango 52 semanas', yr ? `${fv(yr.lo)} – ${fv(yr.hi)}` : '—']
  ];
  const yfTxt = it.yf ? (it.yf.fut ? `Yahoo Finance (índice ${it.yf.cash} en sesión; futuro ${it.yf.futName || it.yf.fut} fuera de ella)` : it.yf.etf ? 'Yahoo Finance (preapertura)' : `Yahoo Finance (${it.yf.cash})`) : '';
  const src = it.hist && it.hist.val ? 'Banco de la República (SUAMECA), vía el proceso diario de datos de la app' : [yfTxt, it.live ? (it.live.fh ? 'Finnhub en vivo' : 'Twelve Data en vivo') : '', it.hist ? (it.hist.fred ? `historia FRED (${it.hist.fred})` : it.hist.td ? 'historia Twelve Data' : it.hist.yf ? 'historia Yahoo Finance' : 'TRM datos.gov.co') : ''].filter(Boolean).join(' · ');
  const why = whyFor(c.D, id, q && q.chg), fav = favs(c).includes(id);
  return `<div class="det-h"><a class="back" href="#mercados">${I.back}Mercados</a><button type="button" class="fav-b" data-act="fav" data-v="${id}" aria-pressed="${fav}" aria-label="${fav ? 'Quitar de Mi lista' : 'Agregar a Mi lista'}">${fav ? '★' : '☆'}<span>${fav ? 'En Mi lista' : 'Mi lista'}</span></button></div>
<h1 class="page-h">${esc(it.name)}<small>${esc(it.sub)}</small></h1>
<div class="det-px"><b>${esc(q.valueText)}</b><span class="t-${q.tone}">${esc(q.chgText)}<small>${esc(asOfText(q))}</small></span></div>
${why ? `<div class="why"><p class="why-h"><span class="ai-star" aria-hidden="true">✦</span>¿Por qué se movió?<small>IA · ${esc(aiTime(why.ai))}</small></p><p>${esc(why.texto)}</p></div>` : ''}
${q.src === 'fut' ? `<p class="note pre">Bolsa de Nueva York cerrada: precio del futuro ${esc(it.yf.futName || '')} y su variación frente a la liquidación anterior. El gráfico muestra el índice al cierre.</p>` : q.src === 'pre' ? '<p class="note pre">Preapertura: último precio negociado desde las 4:00 de Nueva York frente al cierre anterior. El gráfico muestra cierres diarios.</p>' : ''}
${it.manual ? '' : `${seg('range', RANGES.map((r) => [r[0], r[0]]), range, 'Rango del gráfico')}
<div class="fig" data-chart="asset" data-id="${id}" data-range="${range}"></div>
<div class="legend left"><span><i class="ln"></i>${esc(it.name)}</span><span><i class="ln ma"></i>Media móvil 200 días</span></div>`}
<dl class="stats">${stats.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>
<p class="foot">Fuente: ${esc(src)}.</p>`;
}
export const RANGE_DAYS = Object.fromEntries(RANGES);

// ---------- Metodología ----------
// Párrafo de methodHTML que empieza con <b>título</b> (para la «i» de cada tarjeta).
function methodPara(title) {
  const m = methodHTML().match(new RegExp(`<p><b>${title}</b>[\\s\\S]*?</p>`));
  return m ? m[0] : '';
}
export function methodHTML() {
  return `<div class="method">
<p><b>Una sola vara para todo.</b> Cada indicador se mide cada día como <b>percentil de sus últimos 5 años</b>: 0 es el nivel más bajo del período y 100 el más alto. Cinco años reflejan mejor el régimen actual de tasas e inflación; en Valoración puedes cambiar la ventana a 1, 3 o 10 años. Los spreads de crédito ICE de FRED solo traen 3 años de historia; en ellos el percentil es sobre esos 3 años y se indica en cada componente.</p>
<p><b>Horizontes.</b> <b>Día</b> = el valor de hoy. <b>Semana</b>, <b>Mes</b>, <b>YTD</b> y <b>Desde</b> = el <b>promedio de los valores diarios</b> del período: 5 sesiones, 21 sesiones, desde el 1 de enero o desde la fecha que elijas. El cambio compara ese promedio con el del período anterior de igual duración (en Día, con la sesión anterior). Así, la semana no depende de un solo día de referencia.</p>
<p><b>Cuatro instrumentos, cuatro preguntas distintas.</b></p>
<p><b>Brújula · Apetito por riesgo</b>: ¿qué tan dispuesto está el mercado a asumir riesgo? Es 100 menos el promedio del percentil de los indicadores de aversión (volatilidad, spreads de crédito y monedas refugio). Zonas: 0–20 aversión extrema, 20–40 aversión, 40–60 neutral, 60–80 apetito, 80–100 euforia.</p>
<p><b>Tendencia</b>: ¿los precios suben o bajan de forma sostenida? Percentil de la distancia de cada índice a sus medias móviles de 50 y 200 días (promedio de ambas). Más de 60, alcista; menos de 40, bajista.</p>
<p><b>Valoración</b>: ¿qué tan caros están los activos? Cada región suma tres tercios, cada uno como percentil de la ventana elegida (5 años por defecto): <b>acciones</b> por P/U adelantado a 12 meses (EE.UU.: S&amp;P 500 con FactSet, semanal; zona euro, China y emergentes sin China: fichas mensuales de MSCI; Colombia: COLCAP con el estimado de analistas de cada empresa para el año fiscal, con historia desde el 27 de noviembre de 2026); entre datos publicados, el P/U se mueve a diario con el precio. <b>Bono soberano a 10 años</b>, invertido (tasa baja = bono caro): Tesoro de EE.UU., Bund alemán, China, promedio encadenado de emergentes sin China y TES cero cupón del Banco de la República. <b>Moneda frente al dólar</b> (fuerte = cara): DXY, EUR/USD, USD/CNY, canasta de emergentes sin China y TRM; en versión nominal o real (ajustada por la inflación relativa frente a EE.UU.). <b>Global</b> promedia las regiones ponderadas por capitalización bursátil (fichas MSCI). Con el selector <b>Agregada · Acciones · Bonos · Moneda</b> puedes ver los tres tercios juntos o cada activo por separado. Los datos los arma cada día un proceso automático propio con fuentes públicas.</p>
<p><b>Mapa de riesgos</b>: ¿dónde se acumulan los riesgos? Tasas largas, curva 2-10 (invertida: más plana = más riesgo), inflación esperada a 10 años, estrés financiero de St. Louis, Brent y dólar frente a emergentes; en Colombia, también el peso. Dos vistas de los mismos focos. <b>Matriz</b>: cada punto muestra su nivel y su cambio; alto y subiendo = <b>alerta</b>; bajo y subiendo = <b>vigilar</b>; alto y cediendo = <b>alivio</b>; bajo y cediendo = <b>calma</b>. Los colores marcan el riesgo: rojo = alto (alerta), ámbar = moderado (vigilar o alivio), verde = bajo (calma). <b>Telaraña</b>: un eje por foco, hacia afuera más riesgo; el área llena es el nivel de hoy y la línea punteada, el de la fecha con la que eliges comparar (hace 1 semana, 1 mes, 3 meses, 1 año u otra fecha). Si el área crece, el riesgo se está extendiendo; si se estira hacia un eje, se está concentrando ahí.</p>
<p><b>Componentes por región</b> (Brújula / Tendencia). <b>Global</b>: VIX, spread corporativo Baa (Moody's, historia desde 1986), HY emergente y dólar amplio / S&amp;P 500, Nasdaq 100, Euro Stoxx 50, Nikkei 225 y EEM. <b>EE.UU.</b>: VIX, Baa y HY de EE.UU. / S&amp;P 500 y Nasdaq 100. <b>Zona euro</b>: volatilidad de EZU, HY en euros, euro frente al dólar y VIX / Euro Stoxx 50 y EZU. <b>China</b>: volatilidad de MCHI, crédito corporativo de Asia y yuan / MCHI y Hang Seng. <b>Emergentes sin China</b>: volatilidad de EMXC, HY emergente y monedas emergentes sin China / EMXC e ILF. <b>Colombia</b>: volatilidad y desvío del peso, HY emergente y volatilidad de COLO / COLO y el peso (invertido).</p>
<p class="muted">Volatilidades realizadas: 21 sesiones, anualizadas. Monedas: desvío frente a su promedio de 1 año (el nivel del dólar o de la TRM cambia con los años; el desvío no). Información de mercado, no recomendación de inversión.</p></div>`;
}

const EXPL = {
  apetito: 'Cada componente mide aversión: su nivel se ubica como percentil de sus últimos 5 años (100 = el más alto). La Brújula es 100 menos el promedio: 100 = calma total, 0 = pánico. Las barras ya están orientadas así: más larga = más apetito.',
  tendencia: 'Para cada índice se mide la distancia a sus medias de 50 y 200 días y se ubica como percentil de 5 años; el puntaje es el promedio. 50 = tendencia habitual; más de 60, alcista; menos de 40, bajista.',
  valoracion: 'Puntaje alto = activos caros frente a su historia. Cada región suma tres tercios: acciones (P/U adelantado; en Colombia, P/U del COLCAP con estimados por empresa), bono soberano a 10 años (tasa baja = bono caro) y moneda frente al dólar (fuerte = cara; en EE.UU., el DXY). Cada uno es el percentil de la ventana elegida; con el selector de activo ves la agregada o cada tercio por separado. Global pondera las regiones por capitalización bursátil.',
  riesgo: 'Cada foco es el percentil de su nivel frente a 5 años (100 = el más alto). La curva entra invertida (más aplanada o invertida = más riesgo); las monedas, como desvío frente a su promedio de 1 año.'
};
export function pillarSheet(c, kind, opt = {}) {
  const V = vOf(c, kind), K = KIND[kind];
  if (!V || V.value == null) return kind === 'valoracion' ? `<h2>${esc(K.title)}</h2>${opt.noSel ? '' : valSel(c)}${valEmpty(c, V)}` : '<p class="muted">Sin datos suficientes.</p>';
  const Ik = iOf(c, kind);
  const cells = HORIZONS.map(([h, t]) => {
    const H = Ik.byH[h];
    const b = H && H.prev != null ? Math.round(H.prev) : null;
    const d = H && H.delta != null ? H.delta : null;
    return `<button type="button" class="sh-c${h === c.ui.hz ? ' on' : ''}" data-act="hz" data-v="${h}" aria-pressed="${h === c.ui.hz}"><span>${esc(t)}</span><b class="t-${dTone(kind, d)}">${d == null ? '—' : Math.abs(d) < 0.5 ? '=' : `${d > 0 ? '+' : '−'}${fmt(Math.abs(d), Math.abs(d) < 10 ? 1 : 0)}`}</b><small>${b == null ? '' : `desde ${b}`}</small></button>`;
  }).join('');
  const vp = kind === 'valoracion' ? valPart(c.S) : 'all';
  return `<h2>${esc(K.title)}${vp !== 'all' ? ` · ${esc(PART_NAME[vp])}` : ''}${K.sub ? ` · ${esc(K.sub)}` : ''} · ${esc(V.scopeName)}</h2>
<p class="muted">${esc(K.q)}</p>
<div class="sh-big"><b class="${kind === 'riesgo' ? 'r-' + riskTone(V.value) : 'z' + zIdx(V.value)}">${Math.round(V.value)}</b><span><strong>${esc(kind === 'riesgo' ? zoneFor('riesgo', V.value) : V.zone)}</strong><small>${esc(cap(perText(V.horizon, V).now))} · ${esc(deltaTxt(V))}</small></span></div>
<div class="sh-hz" role="group" aria-label="Horizonte: cambio frente al inicio de cada período">${cells}</div>${c.ui.hz === 'desde' ? hzFromInput(c) : ''}
${kind === 'valoracion' && !opt.noSel ? valSel(c) : ''}
<div class="fig sm" data-chart="inst" data-kind="${chartKind(kind)}"></div>
<h3 class="lec-h">Componentes hoy · flecha: cambio ${esc(perText(V.horizon, V).cmp)}</h3><ul class="cms">${compRows(V, kind)}</ul>
${kind === 'valoracion' && V.scope !== 'global' && !opt.noHist ? valHist(c, V) : ''}
${opt.noSel ? '' : `<p class="muted sm">${esc(EXPL[kind])}${V.note ? ' ' + esc(V.note) : ''}</p>`}`;
}
// Selectores de Valoración: ventana del percentil y moneda nominal o real.
function valSel(c) {
  const vp = valPart(c.S);
  return `<div class="valsel"><span class="lab">Activo</span>${seg('valpart', VAL_PARTS, vp, 'Valoración por activo')}
<span class="lab">Comparar con</span>${seg('valyears', VAL_YEARS.map((y) => [String(y), y === 1 ? '1 año' : `${y} años`]), String(valYears(c.S)), 'Horizonte de comparación: últimos años')}
${vp === 'all' || vp === 'fx' ? `<span class="lab">Moneda</span>${seg('valfx', [['nominal', 'Nominal'], ['real', 'Real']], valFx(c.S), 'Moneda nominal o real')}` : ''}</div>`;
}
// Historia de cada componente en la ventana elegida (nivel, no percentil).
function valHist(c, V) {
  const y = valYears(c.S);
  return `<h3 class="lec-h">Historia de ${y} ${y === 1 ? 'año' : 'años'}</h3>${V.comps.map((x) => {
    const n = x.now || {};
    const obs = x.obs && x.obs.length ? ` · último dato publicado: ${fmtVal(x, x.obs[x.obs.length - 1][1])} (${fmtDate(x.obs[x.obs.length - 1][0], 'short')})` : '';
    const pct = n.pct != null ? `pctl. ${fmt(n.pct, 0)}` : n.building ? 'en construcción' : '';
    return `<div class="vc"><div class="vc-h"><b>${esc(x.name)}</b><span>${esc(fmtVal(x, n.raw))}${pct ? ' · ' + esc(pct) : ''}</span></div>
<div class="fig sm" data-chart="valcomp" data-key="${esc(x.key)}"></div><p class="note">${esc(((x.src || '') + obs).replace(/\.$/, ''))}.</p></div>`;
  }).join('')}`;
}

// ---------- Ajustes ----------
function voiceCard(S) {
  const list = spanishVoices();
  const cur = pickVoice(S.voice);
  const opts = list.length ? list.map((v) => `<option value="${esc(v.voiceURI)}"${cur && cur.voiceURI === v.voiceURI ? ' selected' : ''}>${esc(voiceLabel(v))}</option>`).join('')
    : `<option value="">${typeof speechSynthesis !== 'undefined' && speechSynthesis.getVoices().length ? 'No hay voces en español instaladas: se usará la del sistema' : 'Voz del sistema (cargando la lista…)'}</option>`;
  const ia = S.ia === 0 ? '0' : '1', vz = S.vozia === 0 ? '0' : '1';
  return `<section class="card"><div class="card-h"><h2>El mercado hoy y «Escuchar»</h2></div>
<div class="toggle"><span><b>Síntesis</b><small>Escrita con IA a partir de noticias, o por reglas sobre los datos</small></span>${seg('ia', [['1', 'Con IA'], ['0', 'Por reglas']], ia, 'Síntesis de El mercado hoy')}</div>
<div class="toggle"><span><b>Voz</b><small>Neuronal (grabada en el servidor) o la del teléfono</small></span>${seg('vozia', [['1', 'Neuronal'], ['0', 'Teléfono']], vz, 'Voz de Escuchar')}</div>
<p class="note pre">La voz neuronal acompaña la síntesis con IA. Si usas la del teléfono y suena robótica, en iPhone o iPad descarga una voz «Mejorada» o «Premium» (por ejemplo, Paulina, de México) en Ajustes del sistema › Accesibilidad › Contenido leído › Voces › Español, y elígela aquí.</p>
<div class="field"><label for="voice-sel">Voz del teléfono</label><div class="inrow"><select id="voice-sel">${opts}</select></div></div>
<div class="inrow"><button type="button" class="btn sm ghost" data-act="test-voice">Probar</button></div>
<div class="toggle"><span><b>Velocidad</b><small>Ritmo de la lectura</small></span>${seg('rate', [['0.92', 'Pausada'], ['1', 'Normal'], ['1.08', 'Ágil']], String(+S.rate || 1), 'Velocidad de la voz')}</div></section>`;
}
function stateText(st) {
  if (!st) return '';
  if (st.state === 'ok') return `<span class="st ok">${I.ok}Conectado${st.partial ? ' (parcial)' : ''}</span>`;
  if (st.state === 'error') return `<span class="st err">${I.oct}${esc(st.msg)}</span>`;
  if (st.state === 'loading') return `<span class="st">Cargando${st.step ? ' ' + esc(st.step) : ''}…</span>`;
  if (st.state === 'missing') return '<span class="st">Sin clave</span>';
  if (st.state === 'demo') return '<span class="st">Demostración</span>';
  return '';
}
function keyField(id, label, help, link, value, st) {
  return `<div class="field"><label for="k-${id}">${label}</label>
<div class="inrow"><input id="k-${id}" name="${id}" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(value)}" placeholder="Pega tu clave">
<button type="button" class="btn sm ghost" data-act="test-key" data-v="${id}">Probar</button></div>
<p class="help">${help} <a href="${link}" target="_blank" rel="noopener">Crear clave gratuita${I.ext}</a></p><p class="help" id="t-${id}">${stateText(st)}</p></div>`;
}
function numField(id, label, value, step = '0.01') {
  return `<div class="field half"><label for="m-${id}">${label}</label><input id="m-${id}" name="${id}" type="number" inputmode="decimal" step="${step}" value="${esc(value)}"></div>`;
}
export function viewSettings(c) {
  const S = c.S, st = c.D.status;
  return `<h1 class="page-h">Ajustes</h1>
<section class="card"><div class="card-h"><h2>Conexiones</h2></div>
<p class="note pre">Las claves se guardan solo en este dispositivo. En iPhone, ingrésalas dentro de la app ya instalada.</p>
<form id="f-keys" class="form">
${keyField('fred', 'FRED (Fed de St. Louis)', 'VIX, spreads, tasas, dólar, petróleo e índices.', KEY_LINKS.fred, S.keys.fred, st.fred)}
${keyField('finnhub', 'Finnhub', 'Cotizaciones en vivo de ETF y noticias.', KEY_LINKS.finnhub, S.keys.finnhub, st.fh)}
${keyField('twelvedata', 'Twelve Data', 'Divisas y cripto en vivo, e historia de ETF (8 consultas/min).', KEY_LINKS.twelvedata, S.keys.twelvedata, st.td)}
<button type="submit" class="btn">Guardar y actualizar</button></form></section>
<section class="card"><div class="card-h"><h2>Datos de Valoración</h2>${stateText(st.val)}</div>
<p class="note pre">Los arma cada día un proceso automático en GitHub con fuentes públicas (FactSet, MSCI, Banco de la República, BCE, Bundesbank, Tesoro de EE.UU., BIS y otras); no necesitan claves ni datos manuales.${c.D.val && c.D.val.generado ? ` Última actualización del proceso: ${esc(fmtDate(c.D.val.generado.slice(0, 10)))}.` : ''}</p></section>
${alertsCard(c)}
<section class="card"><div class="card-h"><h2>Preferencias</h2></div>
<div class="toggle"><span><b>Colores accesibles</b><small>Azul/naranja en lugar de verde/rojo</small></span>${seg('cvd', [['0', 'Verde/Rojo'], ['1', 'Azul/Naranja']], S.cvd ? '1' : '0', 'Paleta de variaciones')}</div>
<div class="toggle"><span><b>Animaciones</b><small>Brújula al abrir, agujas y cifras que se mueven. Funcionan aunque el teléfono tenga «Reducir movimiento»</small></span>${seg('anim', [['1', 'Sí'], ['0', 'No']], S.anim === 0 ? '0' : '1', 'Animaciones')}</div>
<div class="toggle"><span><b>Actualización automática</b><small>Cada minuto, con la app abierta</small></span>${seg('auto', [['1', 'Sí'], ['0', 'No']], S.autoRefresh ? '1' : '0', 'Actualización automática')}</div></section>
${voiceCard(S)}
<section class="card"><div class="card-h"><h2>Llevar la configuración a otro equipo</h2></div>
<p class="note pre">Copia este código y pégalo en la app de tu otro dispositivo (incluye tus claves: no lo compartas).</p>
<div class="inrow"><button type="button" class="btn sm ghost" data-act="export">Copiar configuración</button><button type="button" class="btn sm ghost" data-act="import">Pegar configuración</button></div>
<textarea id="cfg-io" rows="3" aria-label="Código de configuración" placeholder="El código aparece aquí; o pega uno y toca «Pegar configuración»."></textarea><p class="help" id="cfg-msg"></p></section>
<section class="card"><div class="card-h"><h2>Instalar en el celular</h2><button type="button" class="link" data-act="wel-show">Ver la bienvenida</button></div><div class="method">
<p><b>iPhone o iPad:</b> abre la dirección en Safari, toca Compartir y luego «Agregar a inicio». Abre la app desde el ícono y conecta tus claves aquí.</p>
<p><b>Android:</b> abre la dirección en Chrome, menú ⋮ y «Instalar app» o «Agregar a la pantalla principal».</p></div></section>
<section class="card" id="metodologia"><div class="card-h"><h2>Metodología</h2></div>${methodHTML()}
<h3 class="lec-h">Brújula: ponderaciones</h3><div class="method">${BRU_METHOD}</div>
<h3 class="lec-h">Portafolio</h3>${methodPf()}
<h3 class="lec-h">Fuentes</h3><div class="method"><p>FRED, Finnhub, Twelve Data, Yahoo Finance, datos.gov.co, Google Noticias y, en Valoración, FactSet, MSCI, Banco de la República, BCE, Bundesbank, Tesoro de EE.UU. y BIS (proceso diario propio${valAge(c) ? `, actualizado ${esc(valAge(c).txt)}` : ''}). Información de mercado, no recomendación de inversión.</p></div></section>
<div class="inrow"><button type="button" class="btn sm ghost" data-act="clear-cache">Borrar datos en caché</button></div>
<p class="foot">Brújula de Mercado v${VERSION}. Información de mercado, no recomendación de inversión.</p>`;
}

// ---------- Alertas de riesgo (VIX y volatilidad) ----------
// «Para vigilar» (v5.2): lo que puede mover el mercado hoy y mañana, con datos en vivo de la app. Los datos de alto
// impacto del calendario (con el dato observado y su sorpresa si ya salió), el VIX solo si está alto o salta (una sola
// referencia: opciones del S&P 500 a 1 mes, en vivo) y el foco del Mapa de riesgos en alerta.
const WREG = { global: ['us', 'eu', 'cn', 'co'], us: ['us'], eu: ['eu'], cn: ['cn'], em: ['em'], latam: ['em'], asia: ['em'], colombia: ['co', 'us'] };
// v5.3: eventos de emergentes de Latam o de Asia según el país.
const SUBP = { latam: ['BR', 'MX', 'CL', 'PE'], asia: ['IN', 'KR', 'TW', 'ID', 'TH', 'MY', 'PH'] };
const inSub = (sc, e) => !SUBP[sc] || e.region !== 'em' || SUBP[sc].includes(e.pais);
const bogDay = (iso) => new Date(iso).toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });
const bogHour = (iso) => new Date(iso).toLocaleTimeString('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' }).replace(/\s/g, '\u00a0');
const SORP = { positiva: 'positiva', negativa: 'negativa', en_linea: 'en línea', arriba: 'por encima', abajo: 'por debajo' };
export function sorpTxt(so) {
  if (!so) return '';
  return so.sentido === 'en_linea' ? 'en línea con lo esperado' : `sorpresa ${SORP[so.sentido] || so.sentido}${so.magnitud ? ' ' + so.magnitud : ''}`;
}
export function sorpTone(so) { return !so ? 'neu' : so.sentido === 'positiva' ? 'pos' : so.sentido === 'negativa' ? 'neg' : 'neu'; }
function watchItems(c) {
  const out = [];
  const C = c.D.cal, regs = WREG[c.ui.scope] || WREG.global;
  if (C && C.eventos) {
    const hoy = bogDay(new Date().toISOString());
    const man = bogDay(new Date(Date.now() + (new Date().getDay() === 5 ? 3 : 1) * 864e5).toISOString());
    const evs = C.eventos.map((e, i) => ({ ...e, i, k: bogDay(e.fecha) }))
      .filter((e) => regs.includes(e.region) && inSub(c.ui.scope, e) && e.impacto === 'alto' && (e.k === hoy || e.k === man))
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
    // Primero los que ya salieron hoy con sorpresa, luego los que faltan.
    const mw = (e) => (!e.sorpresa || e.sorpresa.sentido === 'en_linea' ? 0 : { fuerte: 3, moderada: 2, leve: 1 }[e.sorpresa.magnitud] || 1);
    const done = evs.filter((e) => e.observado && e.k === hoy).sort((a, b) => mw(b) - mw(a)), next = evs.filter((e) => !e.observado);
    for (const e of [...done.slice(0, 2), ...next].slice(0, 3)) {
      const reg = { us: 'EE.UU.', eu: 'Zona euro', cn: 'China', co: 'Colombia', em: 'EM' }[e.region] || '';
      const when = e.k === hoy ? `Hoy ${bogHour(e.fecha)}` : `Mañana ${bogHour(e.fecha)}`;
      const txt = e.observado ? `${reg} · ${e.titulo}: ${ffN(e.observado)}${e.pronostico ? ` vs. ${ffN(e.pronostico)} esperado` : ''}`
        : `${reg} · ${e.titulo}${e.pronostico ? ` · esperado ${ffN(e.pronostico)}` : ''}${e.anterior ? ` (anterior ${ffN(e.anterior)})` : ''}`;
      out.push({ ic: e.observado ? 'cal' : 'clock', when: e.observado ? `Salió\n${bogHour(e.fecha)}` : when.replace(' ', '\n'), txt, tag: e.observado ? sorpTxt(e.sorpresa) : '', tone: e.observado ? sorpTone(e.sorpresa) : 'neu', href: '#mercados', mk: 'calendario' });
    }
  }
  const X = vixInfo(c);
  if (X) {
    const s = c.D.fred.VIXCLS, prev = s.length > 1 ? s[s.length - 2][1] : null, dd = prev != null ? X.v - prev : null;
    if (X.v >= 20 || (dd != null && dd >= 3)) out.unshift({ ic: 'alert', when: X.live ? 'VIX en vivo' : 'VIX al cierre', txt: `VIX en ${fmt(X.v, 1)}${dd != null ? ` (${dd >= 0 ? '+' : '−'}${fmt(Math.abs(dd), 1)} hoy)` : ''}, percentil ${fmt(X.pct, 0)} de 5 años: ${X.v >= 30 ? 'volatilidad alta' : X.v >= 20 ? 'volatilidad por encima de 20' : 'salto fuerte de la volatilidad'}`, tone: X.v >= 30 ? 'neg' : 'warn', href: '#activo-vix' });
  }
  const R = c.V.riesgo;
  if (R && R.comps) {
    const al = R.comps.map((x) => ({ ...x, score: x.v, d: x.v != null && x.prev != null ? x.v - x.prev : null })).map((x) => ({ ...x, st: focoState(x) }))
      .filter((x) => x.st.key === 'alerta').sort((a, b) => (b.score || 0) - (a.score || 0))[0];
    if (al) out.push({ ic: 'alert', when: 'Mapa de riesgos', txt: `${al.name}: en alerta, nivel ${fmt(al.score, 0)} de 100 y subiendo ${perText(c.ui.hz, R).short}`, tone: 'warn', href: '#riesgo' });
  }
  return out.slice(0, 4);
}
const ffN = (t) => String(t).replace(/(\d)\.(\d)/g, '$1,$2').replace(/%$/, ' %');
// ---------- Publicación especial de los viernes (v5.2, pedido de Leonardo el 23-dic-2026) ----------
// Desde el cierre de Nueva York del viernes (o desde la mañana si ese viernes la bolsa está cerrada) hasta el domingo,
// «Para vigilar» muestra la semana que viene: lo clave en una línea, los datos más importantes día por día, los
// festivos de las bolsas y los resultados de las mayores empresas. Cualquier otro día se ve con «Próxima semana».
const REGN = { us: 'EE.UU.', eu: 'Zona euro', cn: 'China', co: 'Colombia', em: 'EM' };
const PAISN = { BR: 'Brasil', MX: 'México', CL: 'Chile', PE: 'Perú', IN: 'India', KR: 'Corea', TW: 'Taiwán', ID: 'Indonesia', TH: 'Tailandia', MY: 'Malasia', PH: 'Filipinas', ZA: 'Sudáfrica', TR: 'Turquía', PL: 'Polonia', SA: 'Arabia Saudita' };
const CATW = { tasas: 5, inflacion: 4, empleo: 4, pib: 3, discurso: 2, pmi: 2, consumo: 2, confianza: 1, produccion: 1, comercio: 0.5, otros: 0.5 };
const REGW = { global: { us: 2, co: 1.5, eu: 1, cn: 1, em: 0.6 }, colombia: { co: 3, us: 1.5 } };
const nyNow = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { wd: p.weekday, h: +p.hour % 24, k: `${p.year}-${p.month}-${p.day}` };
};
function fridaySpecial(c) {
  const n = nyNow();
  if (n.wd === 'Sat' || n.wd === 'Sun') return true;
  if (n.wd !== 'Fri') return false;
  const C = c.D.cal, cerrado = C && C.festivos && C.festivos.some((f) => f.region === 'us' && f.fecha === n.k);
  return cerrado || n.h >= 16;
}
const kAdd = (k, n) => { const d = new Date(`${k}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const dLab = (k, o = { weekday: 'short', day: 'numeric', month: 'short' }) => new Date(`${k}T12:00:00Z`).toLocaleDateString('es-CO', { ...o, timeZone: 'UTC' }).replace('.', '');
function nextWeek() {
  const hoy = bogDay(new Date().toISOString()), dow = new Date(`${hoy}T12:00:00Z`).getUTCDay();
  const mon = kAdd(hoy, ((8 - dow) % 7) || 7);
  return { mon, fri: kAdd(mon, 4) };
}
function weekPreview(c) {
  const C = c.D.cal, sc = c.ui.scope, regs = WREG[sc] || WREG.global, rw = REGW[sc] || {};
  const { mon, fri } = nextWeek();
  const evs = (C.eventos || []).map((e) => ({ ...e, k: bogDay(e.fecha) })).filter((e) => regs.includes(e.region) && inSub(sc, e) && e.k >= mon && e.k <= fri)
    .map((e) => ({ ...e, sc: (e.impacto === 'alto' ? 3 : 1) + (CATW[e.categoria] || 0.5) + (rw[e.region] || 1) }));
  const top = [...evs].sort((a, b) => b.sc - a.sc || a.fecha.localeCompare(b.fecha)).slice(0, 7);
  const days = [...new Set(top.map((e) => e.k))].sort();
  const fest = (C.festivos || []).filter((f) => regs.includes(f.region) && f.fecha >= mon && f.fecha <= fri);
  const res = (C.resultados || []).filter((r) => regs.includes(r.region) && r.fecha >= mon && r.fecha <= fri).sort((a, b) => (b.cap || 0) - (a.cap || 0)).slice(0, 5)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  const key = [...top].slice(0, 3).map((e) => `${e.titulo}${/·/.test(e.titulo) ? '' : ` de ${REGN[e.region] === 'EM' ? 'emergentes' : REGN[e.region]}`} (${dLab(e.k, { weekday: 'long' })})`);
  const usF = fest.filter((f) => f.region === 'us');
  const corta = usF.length ? `Semana corta en EE.UU.: Nueva York cierra el ${usF.map((f) => `${dLab(f.fecha, { weekday: 'long', day: 'numeric' })} (${f.nombre})`).join(' y el ')}. ` : '';
  const clave = key.length ? `${corta}Lo más importante: ${key.length > 1 ? key.slice(0, -1).join(', ') + ' y ' + key[key.length - 1] : key[0]}.` : `${corta}No hay datos de alto impacto en el calendario de esa semana.`;
  const row = (e) => `<li><span class="wch-w">${esc(bogHour(e.fecha))}</span><span class="wch-t"><i class="cal-r r-${e.region}">${esc(REGN[e.region])}</i> ${esc(e.titulo)}${e.pronostico ? ` · esperado ${esc(ffN(e.pronostico))}` : ''}${e.anterior ? ` (anterior ${esc(ffN(e.anterior))})` : ''}${e.impacto === 'alto' ? ' <b class="wk-hi" title="Impacto alto">●</b>' : ''}</span></li>`;
  const groups = days.map((k) => `<h3 class="wk-d">${esc(dLab(k, { weekday: 'long', day: 'numeric', month: 'short' }))}</h3><ul class="wch-l">${top.filter((e) => e.k === k).sort((a, b) => a.fecha.localeCompare(b.fecha)).map(row).join('')}</ul>`).join('');
  const extra = [
    fest.length ? `<p class="wk-x"><b>Bolsas cerradas</b> ${[...new Set(fest.map((f) => f.fecha))].sort().map((k) => `${esc(dLab(k))}: ${esc([...new Set(fest.filter((f) => f.fecha === k).map((f) => f.mercado.replace(/^Bolsa de /, '').replace(/^Bolsa /, '')))].join(', '))}`).join(' · ')}</p>` : '',
    res.length ? `<p class="wk-x"><b>Resultados</b> ${res.map((r) => `${esc(r.n)} (${esc(dLab(r.fecha, { weekday: 'short' }))})`).join(' · ')}</p>` : '',
  ].join('');
  return `<p class="wk-h"><b>La semana que viene</b><small>${esc(dLab(mon, { day: 'numeric', month: 'short' }))} – ${esc(dLab(fri, { day: 'numeric', month: 'short' }))} · ${esc(scopeName(sc))}</small></p>
<p class="wk-k">${esc(clave)}</p>${groups}${extra}`;
}
export function watchCard(c) {
  const C = c.D.cal, auto = fridaySpecial(c);
  const mode = c.ui.wch || (auto ? 'semana' : 'hoy');
  const W = mode === 'hoy' ? watchItems(c) : [];
  if (mode === 'hoy' && !W.length && !C) return '';
  const seg = C ? `<div class="seg sm wch-sg" role="group" aria-label="Qué vigilar">${[['hoy', 'Hoy y mañana'], ['semana', 'Próxima semana']].map(([v, t]) => `<button type="button" data-act="wch" data-v="${v}" aria-pressed="${v === mode}">${t}</button>`).join('')}</div>` : '';
  const body = mode === 'semana' && C ? weekPreview(c)
    : W.length ? `<ul class="wch-l">${W.map((w) => `<li class="t-${w.tone}"><span class="wch-w">${esc(w.when)}</span><span class="wch-t">${esc(w.txt)}${w.tag ? ` <b class="wch-s t-${w.tone}">${esc(w.tag)}</b>` : ''}</span></li>`).join('')}</ul>`
      : '<p class="muted">Sin datos de alto impacto hoy ni mañana para esta región.</p>';
  return `<section class="card wch${mode === 'semana' ? ' wk' : ''}" aria-labelledby="h-wch"><div class="card-h"><h2 id="h-wch" class="h-icon">${I.alert}Para vigilar${mode === 'semana' && auto ? '<span class="wk-tag">Especial del viernes</span>' : ''}</h2><button type="button" class="link sm" data-act="mk" data-v="calendario" data-go="mercados">Calendario${I.chev}</button></div>
${seg}${body}</section>`;
}
export function alertStrip(c) {
  const A = c.D.alr;
  if (!A || !A.mensajes || !A.mensajes.length) return '';
  const age = (Date.now() - Date.parse(A.generado)) / 36e5;
  if (age > 30) return '';
  return `<a class="alr t-${A.estado}" href="#riesgo"><span class="alr-i" aria-hidden="true">${I.alert}</span><span><b>${A.estado === 'alerta' ? 'Alerta de volatilidad' : 'Para vigilar'}</b> ${esc(A.mensajes.join(' '))}</span></a>`;
}
function alertsCard(c) {
  const A = c.D.alr, U = (A && A.umbral) || { vigilar: 20, alerta: 30, salto: 4 };
  const can = typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const standalone = typeof window !== 'undefined' && (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches || navigator.standalone);
  const perm = can ? Notification.permission : 'unsupported';
  const reg = A && A.registro && A.registro.length ? `<ul class="alr-log">${A.registro.slice(0, 5).map((r) => `<li><small>${esc(new Date(r.fecha).toLocaleString('es-CO', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }))}</small> ${esc(r.mensajes.join(' '))}</li>`).join('')}</ul>` : '<p class="note">Sin alertas recientes.</p>';
  return `<section class="card"><div class="card-h"><h2>Alertas de riesgo</h2>${A ? `<span class="badge t-${A.estado === 'calma' ? 'pos' : 'neg'}">VIX ${fmt(A.vix, 1)}</span>` : ''}</div>
<p class="note pre">Se revisan cada hora de 8 a. m. a 4 p. m. (Bogotá), de lunes a viernes; GitHub puede demorar la revisión hasta una hora. Umbrales: VIX ≥ ${fmt(U.vigilar, 0)} para vigilar y ≥ ${fmt(U.alerta, 0)} alerta; salto del VIX de ${fmt(U.salto, 0)} puntos o más en el día. El VIX (volatilidad implícita de las opciones del S&amp;P 500 a 1 mes) es la única referencia de volatilidad de la app.</p>
${A ? `<p class="note pre">Hoy: ${esc(A.estado === 'calma' ? 'sin alertas' : A.mensajes.join(' '))}${A.pctl_vix != null ? ` VIX (opciones del S&amp;P 500 a 1 mes) en el percentil ${fmt(A.pctl_vix, 0)} de 5 años.` : ''}</p>` : ''}
${reg}
<h3 class="pf-h3">Notificaciones en este teléfono</h3>
${!can ? '<p class="note">Este navegador no admite notificaciones. En iPhone funcionan con la app agregada a la pantalla de inicio (iOS 16.4 o posterior).</p>'
    : !standalone ? '<p class="note">Abre la app desde su ícono en la pantalla de inicio para activar las notificaciones.</p>'
      : `<p class="note pre">${perm === 'granted' ? 'Permiso concedido.' : perm === 'denied' ? 'Las notificaciones están bloqueadas: actívalas en Ajustes del iPhone › Notificaciones › Brújula.' : 'Toca el botón y acepta el permiso.'} Escribe el código de invitación que te dio Leonardo y toca «Activar»: quedas inscrito automáticamente.</p>
<div class="pv-form"><label for="push-inv">Código de invitación</label><input type="text" id="push-inv" autocomplete="off" autocapitalize="characters" spellcheck="false" value="${esc(c.S.inv || '')}" placeholder="Ej.: BRUJULA-2026"></div>
<div class="inrow"><button type="button" class="btn sm" data-act="push-on">Activar alertas</button></div>
<textarea id="push-io" rows="3" readonly hidden aria-label="Código de suscripción"></textarea><p class="help" id="push-msg"></p>`}</section>`;
}

// ---------- Reporte en PDF (idea 2) ----------
// Se arma con las mismas tarjetas de la app y se imprime con el navegador («Guardar como PDF» o Compartir › Guardar en Archivos).
const REP_ENF = [['mercado', 'Mercado'], ['riesgo', 'Riesgo'], ['valoracion', 'Valoración'], ['completo', 'Completo']];
const REP_VER = [['personal', 'Personal'], ['clientes', 'Para clientes']];
export const CMP_REP = '<svg class="rep-cmp" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="14.5" fill="none" stroke="#D9B56C" stroke-width="1.5"/><path d="M16 3.6v2.4M16 26v2.4M3.6 16h2.4M26 16h2.4" stroke="#D9B56C" stroke-width="1.5" stroke-linecap="round"/><polygon points="23,9 17.84,17.84 14.16,14.16" fill="#D9B56C"/><polygon points="9,23 17.84,17.84 14.16,14.16" fill="#56657F"/><circle cx="16" cy="16" r="1.6" fill="#0B1322"/></svg>';
const SPX_MINI = '<svg class="rep-spx" viewBox="41.6 226.1 65.6 65.6" aria-hidden="true">' + (typeof document !== 'undefined' && document.querySelector('.brand .spx') ? document.querySelector('.brand .spx').innerHTML : '') + '</svg>';
export function viewReport(c) {
  const enf = REP_ENF.some(([v]) => v === c.S.repEnf) ? c.S.repEnf : 'completo';
  const ver = c.S.repVer === 'clientes' ? 'clientes' : 'personal';
  const has = (x) => enf === 'completo' || enf === x;
  const now = new Date();
  const fecha = now.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) + ', ' + now.toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
  const title = `Reporte de mercado · ${REP_ENF.find(([v]) => v === enf)[1]}`;
  const parts = [];
  if (has('mercado')) parts.push(`<h2 class="rep-h">Mercado</h2><section class="card rep-lec">${lecturaSheet(c)}</section>${brujulaCard(c)}${instCard(c, 'tendencia')}${mercadosCard(c)}${regionesCard(c)}`);
  if (has('riesgo')) parts.push(`<h2 class="rep-h">Riesgo</h2>${mapaCard(c, true)}${regimeCard(regimeOf(c.D.ret))}${compCard(c, 'apetito')}`);
  if (has('valoracion')) {
    let w = '';
    if (c.D.wirp) {
      // La versión para clientes no incluye las expectativas de la Fed de Atlanta (su licencia es solo para uso no comercial).
      const D2 = ver === 'clientes' ? { ...c.D, wirp: { ...c.D.wirp, regiones: Object.fromEntries(Object.entries(c.D.wirp.regiones).filter(([k]) => k !== 'us')) } } : c.D;
      w = `<h3 class="rep-h3">Tasas que descuenta el mercado</h3>${wirpCard({ ...c, D: D2 }, '')}`;
    }
    parts.push(`<h2 class="rep-h">Valoración</h2>${instCard(c, 'valoracion')}${compCard(c, 'valoracion')}${w}`);
  }
  if (enf === 'completo' && c.D.ret) { const cfg = pfCfg(c.D, c.S); parts.push(`<h2 class="rep-h">Portafolio</h2>${compCardPf(c, cfg)}${retCard(c, cfg)}`); }
  const legal = ver === 'clientes' ? '<p class="rep-legal">Este documento contiene información de mercado con fines informativos. No constituye una recomendación, oferta ni asesoría de inversión. Las cifras provienen de fuentes públicas consideradas confiables, pero pueden contener errores o cambiar sin previo aviso. Rentabilidades pasadas no garantizan rentabilidades futuras.</p>' : '';
  return `<div class="rep-cfg no-print"><h1 class="page-h">Reporte en PDF</h1>
<div class="field"><label>Énfasis</label>${seg('rep-enf', REP_ENF, enf, 'Énfasis del reporte')}</div>
<div class="field"><label>Versión</label>${seg('rep-ver', REP_VER, ver, 'Versión del reporte')}</div>
<p class="note pre">Región y horizonte: los que tienes elegidos (${esc(scopeName(c.ui.scope))} · ${esc(hzName(c.ui.hz))}). En iPhone: toca «Generar PDF», luego el ícono de Compartir del cuadro de impresión y «Guardar en Archivos».</p>
<div class="inrow"><button type="button" class="btn" data-act="rep-print">Generar PDF</button><a class="btn sm ghost" href="#inicio">Volver</a></div></div>
<article class="report rep-${ver}">
<header class="rep-top">${ver === 'clientes' ? `<div class="rep-brand">${SPX_MINI}<span><b>Spectrum</b><small>Gestión patrimonial</small></span></div>` : ''}<div class="rep-tt">${CMP_REP}<div><h1>${esc(title)}</h1><p>${esc(scopeName(c.ui.scope))} · ${esc(hzName(c.ui.hz))} · ${esc(fecha)}</p></div></div></header>
${parts.join('')}
<footer class="rep-foot"><p>Brújula de Mercado. Fuentes: FRED, Yahoo Finance, Finnhub, Twelve Data, FactSet, MSCI, Banco de la República, BCE, BIS, CNBC y otras fuentes públicas${ver === 'personal' && has('valoracion') ? '; expectativas de la Fed: Federal Reserve Bank of Atlanta, Market Probability Tracker' : ''}.</p>${legal}</footer></article>`;
}

// ---------- Bienvenida (idea 12 de la v4): se muestra una vez; se puede volver a ver desde Ajustes ----------
export function welcomeSheet(c, returning = false) {
  const standalone = typeof window !== 'undefined' && ((window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone);
  const step = (n, t, body) => `<li class="wl-s"><span class="wl-n">${n}</span><span class="wl-b"><b>${t}</b>${body}</span></li>`;
  const news = returning ? `<h3 class="lec-h">Novedades de la versión 5.3</h3><ul class="wl-new">
<li><b>Estado del mercado</b> arriba en Inicio: la Brújula con Tendencia, Valoración, Riesgo y VIX, y <b>un solo horizonte</b> (Día, Semana, Mes, YTD o Desde) para toda la app.</li>
<li><b>Mapa de regiones</b> arriba en Inicio, Mercados, Riesgo y Valoración: eliges la región una vez y toda la app la sigue. <b>Latam y Asia sin China</b> son regiones nuevas.</li>
<li><b>Valoración</b> con los activos de cada región: sectores y mayores empresas con P/U, prima frente al índice, crecimiento esperado y PEG.</li>
<li><b>Mis PV</b>: simula cambios en todo tu PV o en un aporte, mira si tu mezcla se vuelve <b>más o menos eficiente</b> frente a la frontera, y elige el supuesto de rentabilidad (Valoración, Histórico o los tuyos).</li>
<li><b>Curva de TES</b> a 1, 5 y 10 años, con pendiente e inflación implícita (Mercados › Tasas).</li>
<li><b>Calendario</b> con el dato observado frente al esperado y la sorpresa calificada.</li>
<li><b>Para vigilar</b>: datos de hoy y mañana, y los viernes, la semana que viene (datos clave, festivos y resultados de empresas).</li>
<li><b>Portafolio</b>: emergentes en Asia sin China, Latam y otros; TES a 1, 5 y 10 años; y un <b>escenario hipotético</b> (TES, dólar y acciones) en Estrés.</li>
<li><b>El mercado hoy</b> más directo: qué se movió y por qué, con empresas y cifras; cada región habla de lo suyo y Global es un resumen corto.</li></ul>` : '';
  return `<div class="wl"><div class="wl-h">${CMP_REP.replace('rep-cmp', 'wl-cmp')}<div><h2>Bienvenido a Brújula de Mercado</h2><p class="muted">El estado de los mercados globales y de Colombia: riesgo, tendencia y valoración.</p></div></div>
${news}<h3 class="lec-h">${returning ? 'Para empezar (por si acaso)' : 'Para empezar'}</h3><ol class="wl-steps">
${step(1, 'Instala la app', standalone ? '<small>Listo: ya la abriste desde su ícono.</small>' : '<small>iPhone o iPad: en Safari toca Compartir y luego «Agregar a inicio», y ábrela desde ese ícono. Android: en Chrome, menú ⋮ › «Instalar app».</small>')}
${step(2, 'Conecta los datos', '<small>En Ajustes (el engranaje arriba a la derecha) › Conexiones escribe tus claves gratuitas de FRED, Finnhub y Twelve Data (cada una tiene su enlace para crearla). Sin claves, la app muestra un modo de demostración.</small>')}
${step(3, 'Activa las alertas (opcional)', '<small>En Ajustes › Alertas de riesgo toca «Activar y copiar código» y envíale el código a Leonardo. Así te llegan los avisos de volatilidad.</small>')}
${step(4, 'Elige tu región y escucha', '<small>En Inicio elige la región en el mapa. Toca «Escuchar» en El mercado hoy para oír el resumen del día.</small>')}
</ol><div class="btn-row"><a class="btn sm ghost" href="#ajustes" data-act="wel-ok">Ir a Ajustes</a><button type="button" class="btn sm" data-act="wel-ok">Empezar</button></div>
<p class="note">Información de mercado y herramienta de análisis; no es una recomendación de inversión.</p></div>`;
}

// ---------- Valoración (pantalla propia) ----------
// Arriba: qué tan cara está cada región frente a su propia historia (horizonte de comparación elegible: 1, 3, 5 o 10 años),
// con sus tres partes. Abajo: el detalle de la región elegida (por horizonte, serie, componentes e historia).
const GRP_SCOPE = { us: 'us', ez: 'eu', cn: 'cn', em: 'em', co: 'colombia' };
// Valoración y Utilidades comparten pestaña: un selector arriba a la derecha cambia de módulo.
export function utHead(title, btn, sub, cur = 'ut') {
  return `<div class="pv-h1row"><h1 class="page-h">${title}${btn}<small>${sub}</small></h1><nav class="seg sm pv-mod" aria-label="Módulo"><a href="#valoracion" aria-current="${cur === 'val' ? 'page' : 'false'}">Valoración</a><a href="#utilidades" aria-current="${cur === 'ut' ? 'page' : 'false'}">Utilidades</a></nav></div>`;
}
export function viewValuation(c) {
  const G = c.G, Gv = G && (G.V.valView || G.V.valoracion), vp = valPart(c.S), y = valYears(c.S), sel = c.ui.scope;
  const nt = infoNote('Valoración', `${methodPara('Valoración')}<p>${esc(EXPL.valoracion)}</p><p><b>Comparar con.</b> Cada parte se ubica como percentil de su propia historia en los últimos 1, 3, 5 o 10 años: 0 = lo más barato del período, 100 = lo más caro. Una ventana corta compara con el régimen reciente; una larga, con el ciclo completo.</p><p><b>Global</b> = promedio de las regiones ponderado por capitalización bursátil (MSCI). Las partes de cada región son las de hoy; el puntaje de la región es el del período elegido.</p>`);
  const head = `${utHead('Valoración', nt.btn, `${esc(scopeName(sel))} · frente a los últimos ${y} ${y === 1 ? 'año' : 'años'} · ${esc(hzName(c.ui.hz))}`, 'val')}${nt.div}${regionBar(c)}${valSel(c)}`;
  if (!Gv || Gv.value == null) return `${head}${valEmpty(c, Gv)}`;
  const zcell = (v) => (v == null ? '<span class="vr-c na">—</span>' : `<span class="vr-c z${zIdx(v)}">${fmt(v, 0)}</span>`);
  const bar = (v) => `<span class="vr-bar" aria-hidden="true"><i class="z${zIdx(v)}" style="width:${v == null ? 0 : Math.max(2, Math.round(v))}%"></i></span>`;
  const row = (scope, name, v, parts) => `<li><button type="button" class="vr-row" data-act="scope" data-v="${scope}" aria-pressed="${scope === sel}">
<span class="vr-n"><b>${esc(name)}</b><small>${esc(zoneFor('valoracion', v))}</small></span>${bar(v)}<span class="vr-v z${zIdx(v)}">${v == null ? '—' : fmt(v, 0)}</span>${vp === 'all' ? `<span class="vr-p">${parts}</span>` : ''}</button></li>`;
  const partsOf = (x) => ['Acciones', 'Bono 10 años', 'Moneda'].map((sn) => { const q = (x.now.parts || []).find((z) => z.sn === sn); return zcell(q && q.p != null ? q.p : null); }).join('');
  // v5.3: debajo de EM sin China, sus subregiones Latam y Asia sin China (no entran en el promedio Global).
  const subRow = (sc) => {
    let W = null;
    try { const X = c.sub(sc); W = X && (X.valView || X.valoracion); } catch (e) { W = null; }
    if (!W) return '';
    const parts = ['Acciones', 'Bono 10 años', 'Moneda'].map((sn) => { const q = (W.comps || []).find((z) => z.sn === sn); return zcell(q && q.v != null ? q.v : null); }).join('');
    return row(sc, `↳ ${scopeName(sc)}`, W.value, parts).replace('class="vr-row"', 'class="vr-row vr-sub"');
  };
  const rows = [row('global', 'Global', Gv.value, `<span class="vr-c na"></span><span class="vr-c na"></span><span class="vr-c na"></span>`)]
    .concat(Gv.comps.flatMap((x) => [row(GRP_SCOPE[x.grp] || 'global', GRP_SCOPE[x.grp] ? scopeName(GRP_SCOPE[x.grp]) : x.sn, x.v, partsOf(x))]
      .concat(x.grp === 'em' ? [subRow('latam'), subRow('asia')] : []))).join('');
  const cols = vp === 'all' ? '<span class="vr-ph"><span>Acc.</span><span>Bonos</span><span>Mon.</span></span>' : '';
  // v5.3 p22 (24-dic): el mapa es el selector de región, como en Inicio, Mercados y Riesgo; debajo, el puntaje de la
  // región y sus activos en filas (en Global, las regiones; en cada región, sus sectores y mayores empresas).
  const regs = `<section class="card val-reg"><div class="card-h"><h2>Por región</h2>${cols}</div>
<ul class="vr">${rows}</ul>
<div class="zb-lab vr-zl" aria-hidden="true"><span>Barata</span><span>Neutral</span><span>Exigente</span></div>
<p class="note">Toca una región para ver su detalle. ${vp === 'all' ? 'Las partes son las de hoy.' : ''}</p></section>`;
  return `${head}
<section class="card val-det">${pillarSheet(c, 'valoracion', { noSel: true, noHist: true })}</section>
${sel === 'global' ? regs : `${assetsCard(c)}<section class="card val-hist">${valHist(c, vOf(c, 'valoracion'))}</section>${regs}`}
${lpCard(c)}`;
}
