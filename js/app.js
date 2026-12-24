// Arranque, enrutamiento por hash, eventos y ciclo de actualización.
import { settings, cache } from './store.js';
import { viewUtilidades, utSheet } from './utilidades.js';
import { needles, headCompass, splash, countUp } from './anim.js';
import { D, hydrate, refresh, hasAnyKey, lastUpdate, busy, loadUt } from './data.js';
import { quote, retSeries, inst } from './model.js';
import { lecturaGlobal, lecturaColombia, lecturaSpeech } from './lectura.js';
import { withLive } from './vivo.js';
import { speakText, stopSpeaking, voiceState, sentencesFor } from './voz.js';
import { allInstruments, view as iview, seriesFor, normHz, SCOPES, HORIZONS, valYears, fmtVal, zoneFor } from './indices.js';
import { viewHome, viewMarkets, viewRisk, viewNews, viewSettings, viewAsset, viewReport, pillarSheet, lecturaSheet, methodHTML, RANGE_DAYS, relTime, todayZ, welcomeSheet, bruSheet, viewValuation, utHead, CMP_REP } from './views.js';
import { riskTone } from './riskonoff.js';
import { mountLine, disconnectCharts, gauge } from './charts.js';
import { testKey } from './api.js';
import { VAPID_PUBLIC } from './config.js';
import { snapshot, dismissSince } from './visita.js';
import { viewPortfolio, cumSeries, editSheet, viewsSheet, pfCfg, pfState, frontierData, frontSvg, kpis, kpisAll, moveSlider, drag, riskGaugeHtml, statsTable, statsNote, frontH } from './vista-portafolio.js';
import * as PF from './portafolio.js';
import { viewMisPV, viewPvReport, pvState, simTop, effTop, simCalc, effOf, muSheet, histMu, goalTop, goalWhatIf, prodSheet, asesorSheet, asesorText, pvValSeries, money, clientSheet, manualSheet, pvShown, pvModelFor, setHide, PERFIL } from './mispv.js';
import { quizSheet, taxTop } from './mispv-extra.js';
import { PV, parseMine } from './mispv-motor.js';
import { viewTaylor, tmState, tmModel, estTop, tmCumSeries } from './taylor.js';
import { regimeOf } from './regimen.js';
import { aiFor, withAI, audioState, prefetchAudio, playAudio, stopAudio } from './mercado-ia.js';
import { seriesSheet, calSeries, wirpSeries } from './vista-mercados.js';
import { smaSeries, sliceDays, fmt, esc } from './util.js';

const $ = (s, r = document) => r.querySelector(s);
const view = $('#view');
const ui = { route: 'inicio', assetRange: '1A', lecOpen: false }; // la Lectura arranca cerrada en cada apertura

const KINDS = ['apetito', 'tendencia', 'valoracion', 'riesgo'];
// valView: la Valoración que muestran las tarjetas (agregada o del activo elegido); la lectura usa la agregada.
const views = (I, hz) => ({ ...Object.fromEntries(KINDS.map((k) => [k, iview(I[k], hz)])), valView: iview(I.valView, hz) });
// Los instrumentos traen los cinco horizontes: se recalculan solo si cambian los datos (o cada minuto, por el
// dato en vivo), la fecha «Desde» o la ventana y la moneda de Valoración. Cambiar de horizonte no recalcula nada.
const icache = { key: '', m: new Map() };
function instrumentsFor(DL, S, scope) {
  const key = `${D.version}|${Math.floor(Date.now() / 6e4)}|${S.hzFrom}|${S.valYears}|${S.valFx}|${S.valPart}|${JSON.stringify(S.bruW || {})}`;
  if (icache.key !== key) { icache.key = key; icache.m = new Map(); }
  if (!icache.m.has(scope)) icache.m.set(scope, allInstruments(DL, S, scope));
  return icache.m.get(scope);
}
function ctx() {
  const S = settings.get();
  const scope = SCOPES.some(([v]) => v === S.scope) ? S.scope : 'global';
  // Series de cierres + punto de hoy (índices, futuros, VIX, tasas, dólar y crudo en vivo).
  const DL = withLive(D);
  const hz = normHz(S.hz);
  // Los cuatro instrumentos (Brújula, Tendencia, Valoración y Mapa de riesgos) para la región elegida.
  const I = instrumentsFor(DL, S, scope);
  const V = views(I, hz);
  let G = null;
  const globalX = () => G || (G = scope === 'global' ? { I, V } : (() => { const Ig = instrumentsFor(DL, S, 'global'); return { I: Ig, V: views(Ig, hz) }; })());
  const memo = {};
  let L = null;
  return {
    D: DL, S, I, V,
    get G() { return globalX(); },
    // v5.3: vista de otra región (p. ej., las subregiones de EM en la tabla de Valoración), con el mismo horizonte.
    sub: (sc) => { if (sc === scope) return V; const k = 'sub:' + sc; return memo[k] || (memo[k] = views(instrumentsFor(DL, S, sc), hz)); },
    get L() {
      if (L) return L;
      // Tono del día (Risk on / Risk off) con los movimientos de hoy medidos en desviaciones típicas.
      const ro = riskTone(this, scope === 'colombia' ? 'colombia' : 'global', todayZ);
      // Síntesis escrita con IA de la región, si está vigente (de hoy y coherente con el mercado en vivo) y el usuario
      // no eligió la lectura automática; si quedó vieja, se muestra la automática con un aviso.
      const ai = S.ia === 0 ? null : aiFor(DL, scope, (id) => this.q(id));
      if (scope === 'colombia') return (L = withAI({ ...lecturaColombia(DL, S, { I, V, hz, ro }), ro }, ai));
      // Regiones: impulsores globales; la frase de la Brújula es la de la región elegida.
      return (L = withAI({ ...lecturaGlobal(DL, S, { ...globalX(), hz, ro }, scope === 'global' ? null : { I, V, hz, scope }), ro }, ai));
    },
    ui: { scope, hz, cls: S.cls || 'todos', per: S.per || '1D', lecOpen: ui.lecOpen, wch: ui.wch },
    q: (id) => memo[id] || (memo[id] = quote(DL, S, id)),
    hist: (it) => retSeries(DL, it)
  };
}

function setStatus() {
  const el = $('#status');
  const t = lastUpdate();
  const loading = busy() || D.loading > 0;
  $('#btn-refresh').classList.toggle('spin', loading);
  // Dos partes: en celulares se apilan en dos líneas para dejar espacio al nombre completo.
  const two = (a, b, dot) => `<span class="dot ${dot}"></span><span class="st"><span>${a}</span><span><i class="sep">· </i>${b}</span></span>`;
  if (D.demo) { el.innerHTML = '<span class="dot demo"></span><span class="st"><span>Modo</span><span>demostración</span></span>'; return; }
  if (!hasAnyKey()) { el.textContent = 'Sin conexiones'; return; }
  const live = D.status.fh.state === 'ok' || D.status.td.state === 'ok';
  el.innerHTML = two(loading ? 'Actualizando…' : (live ? 'En vivo' : 'Cierres diarios'), t ? 'act. ' + relTime(t) : 'sin datos aún', loading ? 'load' : live ? 'ok' : 'off');
}

let toastTimer = 0;
function toast(text) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.textContent = text; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 3500);
}

let raf = 0;
function render() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(doRender);
}
function doRender() {
  const S = settings.get();
  document.documentElement.dataset.cvd = S.cvd ? '1' : '0';
  const r = ui.route;
  const active = r.startsWith('activo-') ? 'mercados' : r === 'informe-pv' || r === 'taylor' ? 'mispv' : r === 'utilidades' ? 'valoracion' : r;
  document.querySelectorAll('.tabs a, .top-r a[data-tab]').forEach((a) => a.setAttribute('aria-current', a.dataset.tab === active ? 'page' : 'false'));
  // No re-renderizar Ajustes mientras se escribe en un campo.
  if (r === 'ajustes' && view.dataset.route === 'ajustes' && document.activeElement && view.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
    refreshSettingsStatus(); setStatus(); return;
  }
  const c = ctx();
  try { snapshot(c); } catch (e) { /* la foto de la visita nunca debe romper la vista */ }
  disconnectCharts();
  let html;
  if (r === 'mercados') html = viewMarkets(c);
  else if (r === 'riesgo') html = viewRisk(c);
  else if (r === 'valoracion') html = viewValuation(c);
  else if (r === 'utilidades') html = viewUtilidades(c, utHead);
  else if (r === 'mispv') html = viewMisPV(c);
  else if (r === 'taylor') html = viewTaylor(c);
  else if (r === 'informe-pv') html = viewPvReport(c, CMP_REP);
  else if (r === 'noticias') html = viewNews(c);
  else if (r === 'ajustes') html = viewSettings(c);
  else if (r === 'portafolio') html = viewPortfolio(c);
  else if (r === 'reporte') html = viewReport(c);
  else if (r.startsWith('activo-')) html = viewAsset(c, r.slice(7), ui.assetRange);
  else html = viewHome(c);
  view.innerHTML = html;
  view.dataset.route = r;
  mountCharts(c, view);
  if (r === 'portafolio') fitFront();
  // Audio de El mercado hoy: se descarga en segundo plano en el inicio para que «Escuchar» suene al instante.
  if (r === 'inicio' && S.vozia !== 0) { try { const L = c.L; if (L.ai && L.ai.audio) prefetchAudio(L.ai.audio.url); } catch (e) { /* sin audio */ } }
  if (!sheet.hidden && sheetKind) refreshSheet(c);
  pinRegion();
  setStatus();
  sweep();
  enter();
}
// v5.3: píldora de región (aparece cuando el mapa sale de la pantalla).
let pinObs = null;
function pinRegion() {
  if (pinObs) { pinObs.disconnect(); pinObs = null; }
  const bar = view.querySelector('.regbar'), pin = view.querySelector('.regpin');
  if (!bar || !pin || !('IntersectionObserver' in window)) return;
  pinObs = new IntersectionObserver(([e]) => {
    const on = !e.isIntersecting && e.boundingClientRect.top < 0;
    pin.classList.toggle('on', on);
    pin.setAttribute('aria-hidden', String(!on));
    pin.tabIndex = on ? 0 : -1;
  }, { rootMargin: '-64px 0px 0px 0px' });
  pinObs.observe(bar);
}
function refreshSettingsStatus() {
  // Actualiza solo los textos de estado de las conexiones.
  const tmp = document.createElement('div');
  tmp.innerHTML = viewSettings(ctx());
  for (const id of ['fred', 'finnhub', 'twelvedata']) {
    const a = $('#t-' + id), b = tmp.querySelector('#t-' + id);
    if (a && b && !a.dataset.msg) a.innerHTML = b.innerHTML;
  }
}

function mountCharts(c, root) {
  root.querySelectorAll('[data-chart="cal-serie"]').forEach((el) => {
    const s = calSeries(c, el.dataset.key);
    if (s.length < 3) { el.innerHTML = '<p class="empty">Sin historia suficiente.</p>'; return; }
    mountLine(el, { s: s.slice(-120), fmtV: (v) => fmt(v, 2), label: el.getAttribute('aria-label') || '' });
  });
  root.querySelectorAll('[data-chart="wirp-h"]').forEach((el) => {
    const s = wirpSeries(c, el.dataset.v);
    if (s.length < 3) { el.innerHTML = '<p class="empty">La historia se acumula día a día: en unos días aparece el gráfico.</p>'; return; }
    mountLine(el, { s, fmtV: (v) => fmt(v, 0), label: 'Cambio esperado a 12 meses, pb' });
  });
  root.querySelectorAll('[data-chart="regimen"]').forEach((el) => {
    const R = regimeOf(c.D.ret);
    if (!R || R.hist.length < 3) { el.innerHTML = ''; return; }
    mountLine(el, { s: R.hist, fmtV: (v) => fmt(v, 2), label: 'Correlación de 60 días entre acciones y bonos de EE.UU.' });
  });
  root.querySelectorAll('[data-chart="pv-val"]').forEach((el) => {
    const S = pvValSeries(c);
    if (!S) return;
    mountLine(el, { s: S.s, ma: S.a, fmtV: (v) => (S.hide ? fmt(v, 1) : `$ ${fmt(v, 1)} M`), label: S.hide ? 'Valor del PV, base 100' : 'Valor del PV, millones de pesos' });
  });
  root.querySelectorAll('[data-chart="tm-cum"]').forEach((el) => {
    const T = tmCumSeries(c);
    if (T) mountLine(el, { s: T.s, ma: T.b, fmtV: (v) => fmt(v, 1), label: 'Valor de 100 invertidos: portafolio y benchmark' });
  });
  root.querySelectorAll('[data-chart="pf-cum"]').forEach((el) => {
    if (!c.D.ret) return;
    const cs = cumSeries(c);
    const step = Math.max(1, Math.floor(cs.p.length / 400));
    const thin = (s) => s.filter((_, i) => i % step === 0 || i === s.length - 1);
    mountLine(el, { s: thin(cs.p), ma: thin(cs.b), fmtV: (v) => fmt(v, 1), label: 'Valor de 100 invertidos: simulado y benchmark' });
  });
  // Serie diaria de un instrumento (0–100) con la ventana del horizonte resaltada.
  root.querySelectorAll('[data-chart="inst"]').forEach((el) => {
    const k = el.dataset.kind, Ik = c.I[k];
    const s = seriesFor(Ik, c.ui.hz, c.S);
    if (!s || s.length < 3) { el.innerHTML = ''; return; }
    const H = Ik.byH[c.ui.hz];
    mountLine(el, { s, fixed: [0, 100], hl: c.ui.hz === 'dia' || c.ui.hz === 'semana' || c.ui.hz === 'mes' ? [H.from, H.to] : null, fmtV: (v) => fmt(v, 0), label: `${Ik.name}: serie diaria` });
  });
  // Historia de un componente de Valoración en la ventana elegida (1, 3, 5 o 10 años).
  root.querySelectorAll('[data-chart="valcomp"]').forEach((el) => {
    const Iv = c.I.valView || c.I.valoracion;
    const comp = Iv && Iv.comps.find((x) => x.key === el.dataset.key);
    if (!comp || !comp.s || comp.s.length < 3) { el.innerHTML = ''; return; }
    const y = valYears(c.S), end = comp.s[comp.s.length - 1][0];
    const cut = `${+end.slice(0, 4) - y}${end.slice(4)}`;
    const s = comp.s.filter((p) => p[0] >= cut);
    if (s.length < 3) { el.innerHTML = '<p class="empty">Historia en construcción.</p>'; return; }
    const step = Math.max(1, Math.floor(s.length / 400));
    const ss = s.filter((_, i) => i % step === 0 || i === s.length - 1);
    mountLine(el, { s: ss, fmtV: (v) => fmtVal(comp, v), label: `${comp.name}, ${y} años` });
  });
  root.querySelectorAll('[data-chart="asset"]').forEach((el) => {
    const it = inst(el.dataset.id);
    const full = c.hist(it);
    if (!full) { el.innerHTML = '<p class="empty">Sin historia disponible: revisa las claves en Ajustes.</p>'; return; }
    const days = RANGE_DAYS[el.dataset.range] || 366;
    const s = sliceDays(full, days);
    const ma = smaSeries(full, 200).filter((p) => p[0] >= s[0][0]);
    const fv = (v) => (it.unit === 'spread' ? fmt(v * 100, 0) + ' pb' : it.unit === 'rate' ? fmt(v, 2) + '%' : fmt(v, it.dec != null ? it.dec : 2));
    mountLine(el, { s, ma, fmtV: fv, label: `${it.name}, ${el.dataset.range}` });
  });
}

// ---------- Hoja inferior (detalle de pilares y metodología) ----------
const sheet = $('#sheet');
let sheetKind = null; // hoja abierta que se actualiza con los datos: 'lectura' o un instrumento
function sheetHTML(c, kind) { return String(kind).startsWith('ut:') ? utSheet(c, kind) : kind === 'lectura' ? lecturaSheet(c) : kind === 'bru' ? bruSheet(c) : pillarSheet(c, kind); }
function openSheet(html, kind = null, c = null) {
  sheetKind = kind;
  const body = $('#sheet-body');
  body.innerHTML = html;
  if (c) mountCharts(c, body);
  sheet.hidden = false;
  requestAnimationFrame(() => sheet.classList.add('open'));
  needles(sheet, { sweep: true, quiet: settings.get().anim === 0 });
  $('#sheet-close').focus();
}
function refreshSheet(c) {
  const body = $('#sheet-body'), top = sheet.querySelector('.sheet-panel').scrollTop;
  body.innerHTML = sheetHTML(c, sheetKind);
  mountCharts(c, body);
  sheet.querySelector('.sheet-panel').scrollTop = top;
}
function closeSheet() {
  sheetKind = null;
  sheet.classList.remove('open');
  setTimeout(() => { sheet.hidden = true; }, 200);
}

// ---------- Voz ----------
const SPEAK_ON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="2"/></svg>Detener';
function speakButtons(on) {
  document.querySelectorAll('[data-act="speak"]').forEach((b) => {
    if (!b.dataset.html) b.dataset.html = b.innerHTML;
    b.innerHTML = on ? SPEAK_ON : b.dataset.html;
    b.setAttribute('aria-label', on ? 'Detener la lectura' : 'Escuchar El mercado hoy');
  });
}
// Voz del teléfono (la voz neuronal se quitó en la v4: Leonardo no la vio como una mejoría significativa).
function stopAll() { stopSpeaking(); stopAudio(); speakButtons(false); }
function speakWith(text, S, buttons) {
  if (!window.speechSynthesis) { openSheet('<p class="muted">Este navegador no permite lectura en voz alta.</p>'); return; }
  speakText(text, { voiceURI: S.voice, rate: +S.rate || 1, onChange: buttons ? speakButtons : null });
  buttons && speakButtons(true);
}
// «Escuchar»: con la síntesis de IA suena su audio en voz neuronal; si no carga (o el usuario prefiere la voz del
// teléfono), se lee su locución, o la lectura por reglas, con la voz del teléfono.
function speak() {
  if (audioState.on || voiceState.on || (window.speechSynthesis && (window.speechSynthesis.speaking || window.speechSynthesis.pending))) { stopAll(); return; }
  const L = ctx().L, S = settings.get();
  const text = L.ai && L.ai.locucion ? L.ai.locucion : lecturaSpeech(L);
  if (L.ai && L.ai.audio && S.vozia !== 0) {
    speakButtons(true);
    playAudio(L.ai.audio.url, { rate: +S.rate || 1, onChange: speakButtons }).then((ok) => { if (!ok) { speakButtons(false); speakWith(text, S, true); } });
    return;
  }
  speakWith(text, S, true);
}
function testVoice() {
  speakWith('Así suena El mercado hoy en Brújula de Mercado: el S&P 500 sube 1,2%, la tasa del Tesoro a 10 años baja 5 pb y el peso se fortalece frente al dólar.', settings.get(), false);
}
// Libera el espacio de la voz neuronal (unos 80 MB) en los teléfonos que la habían descargado con la v3.
if (window.caches) caches.delete('bm-voz').catch(() => {});
if (window.speechSynthesis) {
  // Las voces llegan de forma asíncrona: al cargarse, se actualiza la lista de Ajustes.
  window.speechSynthesis.addEventListener && window.speechSynthesis.addEventListener('voiceschanged', () => { if (ui.route === 'ajustes') render(); });
  window.speechSynthesis.getVoices();
}

// ---------- Eventos ----------
const update = () => render();
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const act = b.dataset.act, v = b.dataset.v;
  if (act === 'scope') { settings.set({ scope: v }); render(); }
  else if (act === 'regpin') { const bar = view.querySelector('.regbar'); if (bar) window.scrollTo({ top: Math.max(0, bar.getBoundingClientRect().top + window.scrollY - 70), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  else if (act === 'hz') { settings.set({ hz: v }); render(); }
  else if (act === 'cls') { settings.set({ cls: v }); render(); }
  else if (act === 'lp') { settings.set({ lp: v }); render(); }
  else if (act === 'lpa') { settings.set({ lpa: v }); render(); }
  else if (act === 'fav') {
    const S = settings.get(), F = Array.isArray(S.fav) ? S.fav : [], on = F.includes(v);
    settings.set({ fav: on ? F.filter((x) => x !== v) : [...F, v].slice(0, 12) });
    render(); toast(on ? 'Quitado de Mi lista' : 'Agregado a Mi lista: aparece arriba en Inicio');
  }
  else if (act === 'per') { settings.set({ per: v }); render(); }
  else if (act === 'valyears') { settings.set({ valYears: +v }); render(); }
  else if (act === 'valfx') { settings.set({ valFx: v === 'real' ? 'real' : 'nominal' }); render(); }
  else if (act === 'valpart') { settings.set({ valPart: ['rv', 'bono', 'fx'].includes(v) ? v : 'all' }); render(); }
  else if (act === 'mapview') { settings.set({ mapView: v === 'arana' ? 'arana' : 'matriz' }); render(); }
  else if (act === 'rdcmp') { settings.set({ radarCmp: ['no', '1s', '1m', '3m', '1a', 'fecha'].includes(v) ? v : '1m' }); render(); }
  else if (act === 'lec-toggle') {
    // Se abre o se cierra en el sitio, sin redibujar la pantalla.
    ui.lecOpen = !ui.lecOpen;
    const box = b.closest('.lec-strip');
    if (box) {
      box.classList.toggle('open', ui.lecOpen);
      b.setAttribute('aria-expanded', String(ui.lecOpen));
      const more = box.querySelector('.ls-body'); if (more) more.hidden = !ui.lecOpen;
      const t = box.querySelector('.ls-more-t'); if (t && t.firstChild) t.firstChild.textContent = ui.lecOpen ? 'Ver menos' : 'Ver más';
    }
  }
  else if (act === 'range') { ui.assetRange = v; render(); }
  else if (act === 'ut-reg' || act === 'ut-sec' || act === 'ut-co') {
    // Región → sector → acción: la misma hoja cambia de contenido (y vuelve arriba).
    const kind = `ut:${act.slice(3)}:${v}`, c = ctx();
    loadUt(false, update);
    openSheet(utSheet(c, kind), kind, c);
    sheet.querySelector('.sheet-panel').scrollTop = 0;
  }
  else if (act === 'ut-refresh') { loadUt(true, update); render(); }
  else if (act === 'pillar') { const c = ctx(); openSheet(pillarSheet(c, v), v, c); }
  else if (act === 'lectura') { const c = ctx(); openSheet(lecturaSheet(c), 'lectura', c); }
  else if (act === 'method') openSheet(`<h2>Cómo se calculan los indicadores</h2>${methodHTML()}`);
  else if (act === 'meth') { const m = document.getElementById(v); if (m) openSheet(`<h2>${esc(b.dataset.t || 'Cómo se calcula')}</h2><div class="method">${m.innerHTML}</div>`); }
  else if (act === 'pv-tab') { setPv({ tab: v }); pvDraft = null; render(); window.scrollTo(0, 0); }
  else if (act === 'pv-per') { setPv({ per: v }); render(); }
  else if (act === 'pv-prod') { openSheet(prodSheet(ctx(), +v), null); }
  else if (act === 'pv-asesor') { openSheet(asesorSheet(ctx()), null); }
  else if (act === 'pv-share') {
    const text = asesorText(ctx());
    if (navigator.share) { try { await navigator.share({ title: 'Mi PV', text }); } catch (e) { /* cancelado */ } }
    else if (navigator.clipboard) { try { await navigator.clipboard.writeText(text); toast('Resumen copiado.'); } catch (e) { toast('Selecciona y copia el resumen.'); } }
  }
  else if (act === 'pv-mix') {
    const c = ctx(), M = pvModelFor(c);
    if (v === 'igual' && M) { const sh = pvShown(M, pvState(c.S)), a = PV.map((_, i) => (sh.includes(i) ? 100 / sh.length : 0)); setPv({ alloc: a }); } else setPv({ alloc: null });
    pvDraft = null; render();
  }
  else if (act === 'tm-tab') { setTm({ tab: v }); tmDraft = null; render(); window.scrollTo(0, 0); }
  else if (act === 'tm-per') { setTm({ per: v }); render(); }
  else if (act === 'tm-mode') { setTm({ mode: v }); render(); }
  else if (act === 'tm-reset') { setTm({ w: null }); tmDraft = v === 'bench' ? [5, 40, 25, 5, 25] : null; if (tmDraft) setTm({ w: tmDraft.map((x) => x / 100) }); tmDraft = null; render(); }
  else if (act === 'pv-musrc') { setPv({ musrc: v }); pvDraft = null; render(); }
  else if (act === 'pv-musheet') { openSheet(muSheet(ctx()), null); }
  else if (act === 'pv-mucopy') {
    const c = ctx(), st = pvState(c.S), M = pvModelFor(c), M0 = M && (M.muVal || M.mu);
    const vals = PV.map((p, i) => (v === 'val' && M0 ? Math.round(M0[i] * 1000) / 10 : v === 'hist' ? (histMu(p) ? Math.round(histMu(p).v * 1000) / 10 : null) : null));
    setPv({ mymu: vals, musrc: v ? 'mio' : st.musrc === 'mio' ? 'val' : st.musrc }); render(); $('#sheet-body').innerHTML = muSheet(ctx());
  }
  else if (act === 'pv-modo') { setPv({ modo: v, alloc: null }); pvDraft = null; render(); }
  else if (act === 'pv-eff') {
    const c = ctx(), M = pvModelFor(c);
    if (M) {
      const st = pvState(c.S), R = simCalc(M, st), E = effOf(M, R.w1);
      const a = E.wf.map((x) => Math.round(x * 1000) / 10), add = PV.map((_, i) => i).filter((i) => a[i] > 0 && !M.held[i]);
      setPv({ modo: 'pv', alloc: a, add: [...new Set([...st.add, ...add])] }); pvDraft = null; render();
      toast('Mezcla de la frontera con el mismo riesgo. Es una referencia, no una recomendación.');
    }
  }
  else if (act === 'pv-add') { const st = pvState(settings.get()); if (!st.add.includes(+v)) setPv({ add: [...st.add, +v] }); pvDraft = null; render(); }
  else if (act === 'pv-cli') { openSheet(clientSheet(ctx()), null); }
  else if (act === 'pv-pick') { setPv({ cli: v, alloc: null, add: [] }); pvDraft = null; closeSheet(); render(); }
  else if (act === 'pv-hide') { const st = pvState(settings.get()); setPv({ hide: !st.hide }); setHide(!st.hide); render(); if (!sheet.hidden && $('#sheet-body .pv-sw')) $('#sheet-body').innerHTML = clientSheet(ctx()); }
  else if (act === 'pv-demo') { const st = pvState(settings.get()); setPv({ demo: !st.demo }); pvDraft = null; render(); $('#sheet-body').innerHTML = clientSheet(ctx()); }
  else if (act === 'pv-perfil') { const S = settings.get(), mia = (S.pv || {}).mia; if (mia) { setPv({ mia: { ...mia, perfil: +v } }); render(); $('#sheet-body').innerHTML = clientSheet(ctx()); } }
  else if (act === 'pv-manual') { openSheet(manualSheet(ctx()), null); }
  else if (act === 'pv-gsel' || act === 'pv-gadd' || act === 'pv-gdel') {
    setMetas((m, st) => {
      if (act === 'pv-gsel') return { ...m, sel: +v };
      if (act === 'pv-gadd') {
        const used = new Set(m.list.map((g) => g.n));
        const n = ['Educación', 'Vivienda', 'Viaje', 'Colchón', 'Otra meta'].find((x) => !used.has(x)) || 'Meta';
        return { list: [...m.list, { n, goal: 200e6, years: 8, monthly: Math.min(st.monthly, 1e6), mp: -1 }], sel: m.list.length };
      }
      const list = m.list.filter((_, k) => k !== m.sel);
      return { list, sel: 0 };
    });
    render();
  }
  else if (act === 'pv-quiz') { quizAns = []; openSheet(quizSheet(pvState(settings.get()).cli.nombre, quizAns, PERFIL), null); }
  else if (act === 'pv-qa') { const [i, j] = v.split(':').map(Number); quizAns[i] = j; $('#sheet-body').innerHTML = quizSheet(pvState(settings.get()).cli.nombre, quizAns, PERFIL); }
  else if (act === 'pv-qsave') {
    const S = settings.get(), pv = S.pv || {}, cli = pvState(S).cli;
    if (cli.id === 'mia' && pv.mia) setPv({ mia: { ...pv.mia, perfil: +v } });
    else setPv({ perfiles: { ...(pv.perfiles || {}), [cli.id]: +v } });
    closeSheet(); render(); toast(`Perfil: ${PERFIL[+v]}`);
  }
  else if (act === 'pv-save') {
    const saldos = {};
    document.querySelectorAll('.pvm').forEach((x) => { const n = parseFloat(String(x.value).replace(',', '.')); if (n > 0) saldos[x.dataset.id] = n * 1e6; });
    if (!Object.keys(saldos).length) { toast('Escribe al menos un saldo.'); return; }
    const num = (id) => { const n = parseFloat(String(($('#' + id) || {}).value || '').replace(',', '.')); return isFinite(n) ? n : null; };
    const old = (settings.get().pv || {}).mia || {};
    const apo = num('pvm-apo'), ret = num('pvm-ret'), val = num('pvm-val'), ren = num('pvm-ren'), ini = ($('#pvm-ini') || {}).value || null;
    const resumen = apo != null || ren != null ? { inicio: ini, aportes: (apo || 0) * 1e6, retiros: -Math.abs(ret || 0) * 1e6, valorizacion: val != null ? val * 1e6 : null, beneficio: old.resumen ? old.resumen.beneficio : null, rent: ren != null ? ren / 100 : null } : null;
    setPv({ mia: { fecha: ($('#pvm-fecha') || {}).value || null, perfil: old.perfil == null ? null : old.perfil, saldos, resumen }, cli: 'mia', demo: false, alloc: null, add: [] });
    pvDraft = null; closeSheet(); render(); toast('Guardado solo en este teléfono.');
  }
  else if (act === 'pv-del') {
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Toca otra vez para borrar'; return; }
    const S = settings.get(), pv = { ...(S.pv || {}) }; delete pv.mia; if (pv.cli === 'mia') delete pv.cli; settings.set({ pv });
    pvDraft = null; closeSheet(); render(); toast('Tus datos se borraron de este teléfono.');
  }
  else if (act === 'bru') { const c = ctx(); bwDraft = null; openSheet(bruSheet(c), 'bru', c); }
  else if (act === 'bw-eq') { const S = settings.get(), W = { ...(S.bruW || {}) }; delete W[ctx().ui.scope]; settings.set({ bruW: W }); bwDraft = null; render(); }
  else if (act === 'close-sheet') closeSheet();
  else if (act === 'since-x') { dismissSince(); render(); }
  else if (act.startsWith('pf-')) pfAction(act, v);
  else if (act === 'mk') { settings.set({ mk: v }); if (b.dataset.go && ui.route !== b.dataset.go) location.hash = b.dataset.go; else render(); }
  else if (act === 'wel-ok') { settings.set({ bienvenida: 6 }); closeSheet(); }
  else if (act === 'wel-show') openSheet(welcomeSheet(ctx(), hasAnyKey()), null);
  else if (act === 'push-on') pushOn();
  else if (act === 'rep-enf') { settings.set({ repEnf: v }); render(); }
  else if (act === 'rep-ver') { settings.set({ repVer: v }); render(); }
  else if (act === 'rep-print') { document.documentElement.classList.add('printing'); setTimeout(() => { window.print(); }, 300); }
  else if (act === 'cal-reg') { settings.set({ calReg: v }); render(); }
  else if (act === 'cal-vista') { settings.set({ calVista: v }); render(); }
  else if (act === 'wch') { ui.wch = v; render(); }
  else if (act === 'wirp-h') { settings.set({ wirpH: v }); render(); }
  else if (act === 'cal-ev') { const c = ctx(), ev = c.D.cal && c.D.cal.eventos[+v]; if (ev) openSheet(seriesSheet(c, ev.serie, ev), null, c); }
  else if (act === 'cal-ser') { const c = ctx(); openSheet(seriesSheet(c, v, null), null, c); }
  else if (act === 'refresh') { refresh(true, update); render(); }
  else if (act === 'speak') speak();
  else if (act === 'test-voice') testVoice();
  else if (act === 'rate') { settings.set({ rate: +v }); render(); }
  else if (act === 'ia') { settings.set({ ia: +v }); stopAll(); render(); }
  else if (act === 'vozia') { settings.set({ vozia: +v }); stopAll(); render(); }
  else if (act === 'cvd') { settings.set({ cvd: v === '1' }); render(); }
  else if (act === 'anim') { settings.set({ anim: +v }); motionClass(); render(); }
  else if (act === 'auto') { settings.set({ autoRefresh: v === '1' }); render(); }
  else if (act === 'clear-cache') { cache.clear(); hydrate(); refresh(true, update); render(); }
  else if (act === 'test-key') {
    const input = $('#k-' + v), out = $('#t-' + v);
    const key = input.value.trim();
    if (!key) { out.textContent = 'Pega primero la clave.'; return; }
    out.dataset.msg = '1';
    out.innerHTML = '<span class="st">Probando…</span>';
    try { out.innerHTML = `<span class="st ok">${esc(await testKey(v, key))}</span>`; }
    catch (err) { out.innerHTML = `<span class="st err">${esc(err.message)}</span>`; }
    setTimeout(() => { delete out.dataset.msg; }, 15000);
  }
  else if (act === 'export') {
    const io = $('#cfg-io'), msg = $('#cfg-msg');
    io.value = settings.export();
    try { await navigator.clipboard.writeText(io.value); msg.textContent = 'Copiado. Pégalo en la app del otro dispositivo.'; }
    catch { io.select(); msg.textContent = 'Selecciona y copia el código.'; }
  }
  else if (act === 'import') {
    const io = $('#cfg-io'), msg = $('#cfg-msg');
    try { settings.import(io.value); }
    catch { msg.textContent = 'El código no es válido. Revisa que lo pegaste completo.'; return; }
    document.activeElement && document.activeElement.blur();
    hydrate(); refresh(true, update);
    toast('Configuración cargada. Conectando con tus fuentes…');
    location.hash = 'inicio';
  }
});
// Horizonte «Desde»: fecha elegida en el calendario.
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el && el.id === 'voice-sel') { settings.set({ voice: el.value }); testVoice(); return; }
  if (el && el.id === 'rd-from') {
    // Telaraña: fecha con la que se compara el nivel de hoy.
    const v = el.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
    const lo = el.min || '0000', hi = el.max || '9999';
    settings.set({ radarCmp: 'fecha', radarFrom: v < lo ? lo : v > hi ? hi : v });
    render(); return;
  }
  if (!el || el.id !== 'hz-from') return;
  const v = el.value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return;
  const lo = el.min || '0000', hi = el.max || '9999';
  settings.set({ hz: 'desde', hzFrom: v < lo ? lo : v > hi ? hi : v });
  render();
});
document.addEventListener('submit', (e) => {
  const f = e.target;
  e.preventDefault();
  if (f.id === 'f-keys') {
    const keys = {};
    for (const id of ['fred', 'finnhub', 'twelvedata']) keys[id] = (f.elements[id].value || '').trim();
    const before = hasAnyKey();
    settings.set({ keys });
    if (!before && hasAnyKey()) hydrate();
    document.activeElement && document.activeElement.blur();
    refresh(true, update);
    location.hash = 'inicio';
  }
  if (f.id === 'f-manual') {
    const m = {};
    for (const el of f.elements) if (el.name) { const n = parseFloat(String(el.value).replace(',', '.')); if (isFinite(n)) m[el.name] = n; }
    const d = new Date();
    m.updated = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    settings.set({ manual: m });
    document.activeElement && document.activeElement.blur();
    render();
  }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });
sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });

// ---------- Notificaciones de alertas ----------
const b64u = (s) => { const p = '='.repeat((4 - s.length % 4) % 4); const b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, (ch) => ch.charCodeAt(0)); };
async function pushOn() {
  const io = $('#push-io'), msg = $('#push-msg');
  try {
    const p = await Notification.requestPermission();
    if (p !== 'granted') { msg.textContent = 'Sin permiso: actívalo en Ajustes del iPhone › Notificaciones › Brújula.'; return; }
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID_PUBLIC) });
    io.value = JSON.stringify(sub.toJSON());
    // Registro automático (un solo código de invitación para todos): la suscripción va al formulario privado de
    // Netlify del sitio; el proceso de alertas en GitHub solo usa las que traen el código correcto.
    const inv = (($('#push-inv') || {}).value || '').trim().toUpperCase();
    if (inv) settings.set({ inv });
    if (inv) {
      try {
        const body = new URLSearchParams({ 'form-name': 'alertas', codigo: inv, equipo: (navigator.platform || '') + ' · ' + new Date().toISOString().slice(0, 10), suscripcion: io.value });
        const r = await fetch('/', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: body.toString() });
        if (r.ok) { msg.textContent = 'Listo: quedaste inscrito. Las alertas llegan desde la próxima revisión (máximo una hora). Si el código no es el correcto, no recibirás alertas.'; return; }
      } catch (e) { /* sin registro automático: se ofrece el código */ }
    }
    io.hidden = false;
    try { await navigator.clipboard.writeText(io.value); msg.textContent = inv ? 'No pude inscribirte automáticamente. Copié tu código: envíaselo a Leonardo (por ejemplo, por WhatsApp).' : 'Escribe el código de invitación para inscribirte automáticamente; o envíale a Leonardo el código copiado.'; }
    catch { io.select(); msg.textContent = 'Mantén presionado el código, toca «Seleccionar todo» y «Copiar», y envíaselo a Leonardo.'; }
  } catch (e) { msg.textContent = 'No se pudo activar: ' + (e && e.message ? e.message : e); }
}

// Celular: al abrir el mapa de eficiencia, desplaza la página para que la gráfica quede fija arriba y los
// controles completos debajo, en un solo pantallazo (principio de diseño de Leonardo, 2-dic-2026).
function fitEfic() {
  if (innerWidth >= 700) return;
  requestAnimationFrame(() => {
    const vis = document.querySelector('.pf-ef-vis');
    if (!vis) return;
    const stickyTop = parseFloat(getComputedStyle(vis).top) || 0;
    const y = vis.getBoundingClientRect().top + scrollY - stickyTop;
    window.scrollTo(0, Math.max(0, y));
  });
}
// iPad: la frontera ocupa el alto que deja la columna derecha (tabla y controles), para que las dos columnas
// terminen a la misma altura. En el celular el alto es fijo.
function fitFront() {
  const box = document.querySelector('#pf-fchart');
  if (!box) return;
  requestAnimationFrame(() => {
    const svg = box.querySelector('svg'); if (svg) svg.style.display = 'none';
    const w = Math.round(box.clientWidth), hAvail = Math.round(box.clientHeight);
    if (svg) svg.style.display = '';
    if (!w) return;
    // Unidades del dibujo = píxeles reales, para que los textos conserven su tamaño.
    // Celular: la frontera llena el espacio hasta el final de la tabla de la derecha.
    const st = document.querySelector('#pf-st'), rg = document.querySelector('#pf-rg');
    const phoneH = st && rg ? Math.round(st.getBoundingClientRect().bottom - rg.getBoundingClientRect().bottom - 2) : 0;
    const h = innerWidth >= 700 ? Math.max(150, Math.min(800, hAvail > 40 ? hAvail : Math.round(w * 0.55))) : Math.max(Math.round(w * 0.55), Math.min(260, phoneH));
    if (w === frontH.w && h === frontH.h && svg) return;
    frontH.w = w; frontH.h = h;
    const c = ctx(), cfg = pfCfg(c.D, c.S), F = frontierData(c, cfg), act = cfg.st.fr === 'activo';
    const wp = drag.w || cfg.P.w.map((x) => x / (cfg.P.w.reduce((a, b) => a + b, 0) || 1));
    box.innerHTML = frontSvg(F, PF.stats(F.S, F.mu, wp, F.wb), PF.stats(F.S, F.mu, F.wb, F.wb), act, frontH.h, frontH.w);
  });
}
window.addEventListener('resize', () => { if (ui.route === 'portafolio') { frontH.w = 0; fitFront(); } });
// ---------- Portafolio ----------
function setTm(patch) { const S = settings.get(); settings.set({ tm: { ...(S.tm || {}), ...patch } }); }
function setPv(patch) { const S = settings.get(); settings.set({ pv: { ...(S.pv || {}), ...patch } }); }
let quizAns = [];
// Metas del cliente actual: { list, sel } (varias metas, cada una con su fuente).
function setMetas(fn) {
  const S = settings.get(), st = pvState(S), all = (S.pv || {}).metas || {};
  const cur = { list: st.metas.map((g) => ({ ...g })), sel: st.sel };
  setPv({ metas: { ...all, [st.cli.id]: fn(cur, st) } });
}
function setPf(patch) { const S = settings.get(); settings.set({ pf: { ...pfState(S), ...patch } }); }
let pfUndo = null;           // pesos del simulado al empezar a mover los controles («Volver al actual»)
function pfAction(act, v) {
  const S = settings.get(), st = pfState(S);
  if (act === 'pf-tab') { setPf({ tab: v }); render(); window.scrollTo(0, 0); if (v === 'efic') fitEfic(); }
  else if (act === 'pf-vis') {
    setPf({ vis: v });
    const box = document.querySelector('.pf-ef-vis'); if (box) box.dataset.vis = v;
    document.querySelectorAll('[data-act="pf-vis"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  }
  else if (act === 'pf-base') { setPf({ base: v }); render(); }
  else if (act === 'pf-hza') { setPf({ hzA: v }); render(); }
  else if (act === 'pf-range') { setPf({ range: v }); render(); }
  else if (act === 'pf-mu') { setPf({ mu: v }); render(); }
  else if (act === 'pf-fr') { setPf({ fr: v }); render(); }
  else if (act === 'pf-hyp') { setPf({ hyp: v === 'clear' ? { tes: 0, usd: 0, eq: 0 } : { ...PF.HYP_PRESETS[v] } }); render(); }
  else if (act === 'pf-slg') { setPf({ slg: v }); const u = $('.pf-sls'); if (u) u.dataset.g = v; document.querySelectorAll('.pf-slg button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v))); }
  else if (act === 'pf-lock') { const l = new Set(st.locks || []); l.has(v) ? l.delete(v) : l.add(v); setPf({ locks: [...l] }); render(); }
  else if (act === 'pf-fbtn') {
    const c = ctx(), cfg = pfCfg(c.D, c.S);
    if (!pfUndo) pfUndo = cfg.P.w.slice();
    let w;
    if (v === 'bench') w = cfg.B.w.slice();
    else if (v === 'undo') { w = pfUndo; pfUndo = null; }
    else {
      const F = frontierData(c, cfg), wp = cfg.P.w.map((x) => x / (cfg.P.w.reduce((a, b) => a + b, 0) || 1));
      const act = cfg.st.fr === 'activo', sp = PF.stats(F.S, F.mu, wp, F.wb);
      w = PF.toFrontier(F.S, F.mu, F.cap, act ? sp.te : sp.sd, F.wb, act).map((x) => x * 100);
    }
    setPf({ port: Object.fromEntries(PF.BLOCKS.map((k, i) => [k, +(w[i] / (w.reduce((a, b) => a + b, 0) || 1) * 100).toFixed(2)])) });
    render();
  }
  else if (act === 'pf-edit') openSheet(editSheet(ctx(), v), null);
  else if (act === 'pf-ed-reb') {
    document.querySelectorAll('#sheet-body [data-act="pf-ed-reb"]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === v)));
  }
  else if (act === 'pf-copy') {
    const cfg = pfCfg(ctx().D, S), sum = cfg.B.w.reduce((a, b) => a + b, 0) || 1;
    PF.BLOCKS.forEach((k, i) => { const el = $('#ed-' + k); if (el) el.value = (cfg.B.w[i] / sum * 100).toFixed(1); });
    const h = $('#ed-h'); if (h) { h.value = Math.round(cfg.B.h * 100); $('#ed-ho').textContent = h.value; }
    edSum();
  }
  else if (act === 'pf-save') {
    const w = {}; let sum = 0;
    PF.BLOCKS.forEach((k) => { const x = Math.max(0, +($('#ed-' + k) || {}).value || 0); w[k] = x; sum += x; });
    if (sum <= 0) { toast('Los pesos deben sumar más de 0 %.'); return; }
    for (const k of PF.BLOCKS) w[k] = +(w[k] / sum * 100).toFixed(2);
    const h = (+($('#ed-h') || {}).value || 0) / 100;
    const rb = (document.querySelector('#sheet-body [data-act="pf-ed-reb"][aria-pressed="true"]') || {}).dataset;
    const reb = rb && rb.v ? rb.v : 'm';
    if (v === 'b') setPf({ bench: w, hB: h, rebB: reb, tplB: 'libre' }); else setPf({ port: w, hP: h, rebP: reb });
    closeSheet(); render(); toast('Pesos guardados.');
  }
  else if (act === 'pf-views') openSheet(viewsSheet(ctx()), null);
  else if (act === 'pf-nota') { const c = ctx(); openSheet(statsNote(c, pfCfg(c.D, c.S), drag.w), null); }
  else if (act === 'pf-vclear') { document.querySelectorAll('.pf-vw').forEach((el) => { el.value = ''; }); }
  else if (act === 'pf-vval') {
    const c = ctx(), cfg = pfCfg(c.D, c.S);
    const vm = PF.valuationMu(c.D, c.D.ret, cfg.st.base, cfg.P.h);
    PF.BLOCKS.forEach((k, i) => { const el = $('#vw-' + k); if (el && vm[i] != null) el.value = (vm[i] * 100).toFixed(1); });
  }
  else if (act === 'pf-vsave') {
    const views = [];
    document.querySelectorAll('.pf-vw').forEach((el) => {
      const x = el.value.trim().replace(',', '.');
      if (x === '' || !isFinite(+x)) return;
      const sel = document.querySelector(`.pf-vc[data-k="${el.dataset.k}"]`);
      views.push({ k: el.dataset.k, q: +x / 100, c: sel ? sel.value : 'media' });
    });
    setPf({ views, mu: 'bl' }); closeSheet(); render();
  }
}
function edSum() {
  let s = 0; document.querySelectorAll('.pf-ed').forEach((el) => { s += Math.max(0, +el.value || 0); });
  const o = $('#ed-sum'); if (o) o.textContent = `Suma: ${fmt(s, 1)} %${Math.abs(s - 100) > 0.05 ? ' (se ajustará a 100 %)' : ''}`;
}
// Controles de la frontera: el punto y las cifras se actualizan en vivo; al soltar, se guarda y se recalcula todo.
let pfRaf = 0;
// Mis PV: simulador de aporte y metas (se actualizan en vivo; se guardan al soltar).
let pvDraft = null;
// Del borrador de las barras visibles al reparto completo (una posición por portafolio).
function pvFull(sl, d) { const a = PV.map(() => 0); sl.forEach((x, j) => { a[+x.dataset.i] = d[j]; }); return a; }
function pvLive(el) {
  const c = ctx(), M = pvModelFor(c);
  if (!M) return false;
  const st = pvState(c.S);
  if (el.classList.contains('pv-sl')) {
    const sl = [...document.querySelectorAll('.pv-sl')];
    pvDraft = moveWeights(pvDraft || sl.map((x) => +x.value), +el.dataset.j, +el.value);
    sl.forEach((x, j) => { if (x !== el) x.value = String(Math.round(pvDraft[j])); const o = $('#pvo-' + x.dataset.i); if (o) o.textContent = `${Math.round(pvDraft[j])} %`; });
    const amt = +($('#pv-amt') || {}).value || st.amt;
    $('#pv-sim-top').innerHTML = simTop(M, { ...st, amt, alloc: pvFull(sl, pvDraft) });
    const ef = $('#pv-eff-top'); if (ef) ef.innerHTML = effTop(M, { ...st, amt, alloc: pvFull(sl, pvDraft) });
    return true;
  }
  if (el.id === 'pv-amt') {
    $('#pv-amto').textContent = money(+el.value);
    const st2 = { ...st, amt: +el.value, alloc: pvDraft ? pvFull([...document.querySelectorAll('.pv-sl')], pvDraft) : st.alloc };
    $('#pv-sim-top').innerHTML = simTop(M, st2);
    const ef = $('#pv-eff-top'); if (ef) ef.innerHTML = effTop(M, st2);
    return true;
  }
  if (el.classList.contains('pvt')) {
    const tx = { ing: +$('#pvt-ing').value, apo: +$('#pvt-apo').value, otr: +$('#pvt-otr').value };
    ['ing', 'apo', 'otr'].forEach((k) => { $(`#pvt-${k}-o`).textContent = money(tx[k]); });
    $('#pv-tx-top').innerHTML = taxTop(tx, money);
    return true;
  }
  if (el.classList.contains('pvg')) {
    const g = { goal: +$('#pvg-goal').value, years: +$('#pvg-years').value, monthly: +$('#pvg-month').value };
    $('#pvg-goal-o').textContent = money(g.goal); $('#pvg-years-o').textContent = String(g.years); $('#pvg-month-o').textContent = money(g.monthly);
    $('#pv-goal-top').innerHTML = goalTop(M, { ...st, ...g });
    const wi = $('#pv-wi'); if (wi) wi.innerHTML = goalWhatIf(M, { ...st, ...g });
    return true;
  }
  return false;
}
// Mi Taylor Made: simulador táctico (las demás clases se ajustan en proporción; suman 100 %).
let tmDraft = null;
document.addEventListener('input', (e) => {
  const el = e.target;
  if (!(el && el.classList && el.classList.contains('tm-sl'))) return;
  const c = ctx(), M = tmModel(c.D); if (!M) return;
  const sl = [...document.querySelectorAll('.tm-sl')];
  tmDraft = moveWeights(tmDraft || sl.map((x) => +x.value), +el.dataset.i, +el.value);
  sl.forEach((x, j) => { if (x !== el) x.value = String(Math.round(tmDraft[j])); const o = $('#tmo-' + j); if (o) o.textContent = `${Math.round(tmDraft[j])} %`; });
  $('#tm-est-top').innerHTML = estTop(M, tmState(c.S), tmDraft.map((x) => x / 100));
});
document.addEventListener('change', (e) => { const el = e.target; if (el && el.classList && el.classList.contains('tm-sl') && tmDraft) { setTm({ w: tmDraft.map((x) => Math.round(x * 10) / 1000) }); tmDraft = null; render(); } });
document.addEventListener('input', (e) => { const el = e.target; if (el && el.classList && (el.classList.contains('pv-sl') || el.classList.contains('pvg') || el.classList.contains('pvt') || el.id === 'pv-amt')) pvLive(el); });
document.addEventListener('change', (e) => {
  const el = e.target;
  if (!el || !el.classList) return;
  if (el.classList.contains('pv-sl') && pvDraft) setPv({ alloc: pvFull([...document.querySelectorAll('.pv-sl')], pvDraft).map((x) => Math.round(x * 10) / 10) });
  else if (el.id === 'pv-amt') setPv({ amt: +el.value });
  else if (el.classList.contains('pvg')) { setMetas((m) => { m.list[m.sel] = { ...m.list[m.sel], goal: +$('#pvg-goal').value, years: +$('#pvg-years').value, monthly: +$('#pvg-month').value }; return m; }); }
  else if (el.classList.contains('pvt')) setPv({ tx: { ing: +$('#pvt-ing').value, apo: +$('#pvt-apo').value, otr: +$('#pvt-otr').value } });
  else if (el.classList.contains('pv-mu')) {
    const vals = PV.map(() => null);
    document.querySelectorAll('.pv-mu').forEach((x) => { const n = parseFloat(String(x.value).replace(',', '.')); vals[+x.dataset.i] = isFinite(n) && n > -50 && n < 100 ? n : null; });
    setPv({ mymu: vals, musrc: 'mio' }); render();
  }
  else if (el.id === 'pvg-src') { setMetas((m) => { m.list[m.sel] = { ...m.list[m.sel], mp: +el.value }; return m; }); render(); }
  else if (el.id === 'pv-file' && el.files && el.files[0] && /\.pdf$/i.test(el.files[0].name || '') || (el.id === 'pv-file' && el.files && el.files[0] && el.files[0].type === 'application/pdf')) {
    // Extracto en PDF: se lee en este teléfono y se abre el formulario con las cifras para revisarlas antes de guardar.
    const f = el.files[0];
    toast('Leyendo el extracto en este teléfono…');
    import('./pdf-extracto.js').then(async (X) => {
      const r = X.parseExtracto(await X.pdfLines(f));
      if (!r.n) { toast('No reconocí alternativas en el PDF. Ingrésalas a mano o envíame el formato para ajustar el lector.'); openSheet(manualSheet(ctx()), null); return; }
      const old = (settings.get().pv || {}).mia || {};
      openSheet(manualSheet(ctx(), { ...old, fecha: r.fecha || old.fecha, saldos: r.saldos, leido: { n: r.n } }), null);
    }).catch((e) => { console.error(e); toast('No pude leer el PDF en este teléfono.'); });
    el.value = '';
  }
  else if (el.id === 'pv-file' && el.files && el.files[0]) {
    const fr = new FileReader();
    fr.onload = () => {
      const r = parseMine(String(fr.result || ''));
      if (r.error) { toast(r.error); return; }
      const old = (settings.get().pv || {}).mia || {};
      setPv({ mia: { ...r.mia, perfil: r.mia.perfil == null ? (old.perfil == null ? null : old.perfil) : r.mia.perfil }, cli: 'mia', demo: false, alloc: null, add: [] });
      pvDraft = null; closeSheet(); render();
      toast(r.unknown.length ? `Cargado. No reconocí: ${r.unknown.join(', ')}.` : 'Cargado. Tus datos quedan solo en este teléfono.');
    };
    fr.readAsText(el.files[0]);
  }
});
// Ponderaciones de la Brújula: al mover una barra, las demás se ajustan en proporción (suman 100 %).
let bwDraft = null;
function moveWeights(w0, i, val) {
  const others = w0.reduce((a, x, j) => a + (j === i ? 0 : x), 0), rest = 100 - val;
  return w0.map((x, j) => (j === i ? val : others > 1e-9 ? x / others * rest : rest / (w0.length - 1)));
}
document.addEventListener('input', (e) => {
  const el = e.target;
  if (!(el.classList && el.classList.contains('bw-sl'))) return;
  const c = ctx(), V = c.V.apetito;
  if (!V) return;
  const sl = [...document.querySelectorAll('.bw-sl')];
  bwDraft = moveWeights(bwDraft || sl.map((x) => +x.value), +el.dataset.i, +el.value);
  sl.forEach((x, j) => { if (x !== el) x.value = String(Math.round(bwDraft[j])); const o = $('#bwo-' + j); if (o) o.textContent = `${Math.round(bwDraft[j])} %`; });
  let n = 0, d = 0;
  V.comps.forEach((x, j) => { if (x.score != null && bwDraft[j] > 0) { n += bwDraft[j] * x.score; d += bwDraft[j]; } });
  const v = d ? n / d : null, g = $('#bw-g'), z = $('#bw-z');
  if (g) { g.innerHTML = gauge(v, `Brújula con estos pesos: ${v == null ? 'sin dato' : Math.round(v)} de 100`, 'bw'); needles(g, { quiet: settings.get().anim === 0 }); }
  if (z) z.textContent = zoneFor('apetito', v);
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (!(el.classList && el.classList.contains('bw-sl')) || !bwDraft) return;
  const S = settings.get(), sc = ctx().ui.scope, keys = [...document.querySelectorAll('.bw-sl')].map((x) => x.dataset.k);
  settings.set({ bruW: { ...(S.bruW || {}), [sc]: Object.fromEntries(keys.map((k, j) => [k, Math.round(bwDraft[j] * 10) / 10])) } });
  bwDraft = null;
  render();
});
document.addEventListener('input', (e) => {
  const el = e.target;
  if (!el) return;
  if (el.id === 'ed-h') { const o = $('#ed-ho'); if (o) o.textContent = el.value; return; }
  if (el.classList && el.classList.contains('pf-ed')) { edSum(); return; }
  if (!(el.classList && el.classList.contains('pf-sl'))) return;
  const c = ctx(), cfg = pfCfg(c.D, c.S);
  if (!pfUndo) pfUndo = cfg.P.w.slice();
  drag.w = moveSlider(drag.w || cfg.P.w, el.dataset.k, +el.value, cfg.st.locks);
  cancelAnimationFrame(pfRaf);
  pfRaf = requestAnimationFrame(() => {
    PF.BLOCKS.forEach((k, i) => {
      const o = $('#o-' + k), s = $('#sl-' + k);
      if (o) o.textContent = fmt(drag.w[i] * 100, 1);
      if (s && s !== el) s.value = (drag.w[i] * 100).toFixed(1);
    });
    ['rv', 'rf', 'caja'].forEach((g) => { const o = $('#og-' + g); if (o) o.textContent = fmt(PF.BLOCKS.reduce((a, k, i) => a + (PF.classOf(k) === g ? drag.w[i] : 0), 0) * 100, 0) + ' %'; });
    const F = frontierData(c, cfg), act = cfg.st.fr === 'activo';
    const sp = PF.stats(F.S, F.mu, drag.w, F.wb), sb = PF.stats(F.S, F.mu, F.wb, F.wb);
    const R = riskGaugeHtml(c, cfg, drag.w);
    const ch = $('#pf-fchart'); if (ch) ch.innerHTML = frontSvg(F, sp, sb, act, frontH.h, frontH.w);
    const rg = $('#pf-rg'); if (rg) rg.innerHTML = R.svg;
    const stt = $('#pf-st'); if (stt) stt.innerHTML = statsTable(c, cfg, drag.w, F, sp, sb, R);
  });
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (!el) return;
  if (el.classList && el.classList.contains('pf-sl') && drag.w) {
    const w = drag.w; drag.w = null;
    setPf({ port: Object.fromEntries(PF.BLOCKS.map((k, i) => [k, +(w[i] * 100).toFixed(2)])) });
    render();
  } else if (el.id === 'pf-mu-sel') { setPf({ mu: el.value }); render();
  } else if (el.id === 'pf-tpl') {
    if (el.value === 'libre') setPf({ tplB: 'libre' });
    else setPf({ tplB: el.value, bench: null, hB: null });
    render();
  } else if (el.id === 'pf-from' && /^\d{4}-\d{2}-\d{2}$/.test(el.value)) { setPf({ from: el.value }); render(); }
  else if (el.classList && el.classList.contains('hy-in')) {
    const st = pfState(settings.get()), x = parseFloat(String(el.value).replace(',', '.'));
    const lim = { tes: 1000, usd: 60, eq: 60 }[el.dataset.k] || 100;
    setPf({ hyp: { tes: 0, usd: 0, eq: 0, ...(st.hyp || {}), [el.dataset.k]: isFinite(x) ? Math.max(-lim, Math.min(lim, x)) : 0 } }); render();
  }
});

// Animaciones (v5.2): agujas y brújula del encabezado con JavaScript sobre atributos SVG (Safari las dibuja bien),
// pantalla de bienvenida de 3,6 s, tarjetas en cascada, barras que crecen y cifras que cuentan. Se apagan en Ajustes.
const RUMBO = { inicio: 0, mercados: 45, riesgo: 90, valoracion: 135, utilidades: 135, mispv: 180, taylor: 180, 'informe-pv': 180, portafolio: 225, noticias: 270, ajustes: 315, reporte: 0 };
const quiet = () => settings.get().anim === 0;
function motionClass() { document.documentElement.classList.toggle('no-anim', quiet()); }
motionClass();
let lastRoute = null, sweepPending = true, enterPending = false;
const booting = () => document.documentElement.classList.contains('boot');
function animateRoute(r) {
  const deg = RUMBO[r] != null ? RUMBO[r] : r.startsWith('activo-') ? 45 : 0;
  headCompass(deg, quiet() || !lastRoute);
  if (lastRoute !== r) sweepPending = true;
  if (lastRoute && lastRoute !== r) enterPending = true;
  if (lastRoute && lastRoute !== r && !quiet()) {
    view.classList.remove('vfade'); void view.offsetWidth; view.classList.add('vfade');
    const tab = document.querySelector('.tabs a[aria-current="page"]');
    if (tab) { tab.classList.remove('pop'); void tab.offsetWidth; tab.classList.add('pop'); }
  }
  lastRoute = r;
}
// Entrada de una vista: las tarjetas suben en cascada y las barras crecen desde cero (solo al llegar a la vista).
function enter() {
  if (!enterPending || quiet() || booting()) return;
  enterPending = false;
  const cards = [...view.querySelectorAll('.card, .ticker, .exec')].slice(0, 10);
  cards.forEach((el, i) => { el.style.animationDelay = `${i * 75}ms`; el.classList.add('card-in'); });
  view.classList.add('grow');
  setTimeout(() => { cards.forEach((el) => { el.classList.remove('card-in'); el.style.animationDelay = ''; }); view.classList.remove('grow'); }, 2100);
}
// Agujas: barren desde el extremo al entrar a una vista y, después, se mueven solas cuando cambia el valor en vivo.
function sweep() {
  if (booting()) return;
  const first = sweepPending && !quiet();
  const hasG = view.querySelector('svg.gauge[data-gk] .ndl'), ns = [...view.querySelectorAll('.in-v, .ex-v')].filter((b) => /^\d+$/.test(b.textContent.trim()));
  if (first && !hasG && !ns.length) return;
  needles(view, { sweep: first, quiet: quiet() });
  needles(sheet, { quiet: quiet() });
  if (!first) return;
  sweepPending = false;
  ns.forEach((b) => { countUp(b, parseInt(b.textContent, 10), 1400); b.closest('.inst') && b.closest('.inst').classList.add('sweep'); });
}
(function boot() {
  let first = true;
  try { first = !sessionStorage.getItem('bm-boot'); sessionStorage.setItem('bm-boot', '1'); } catch (e) { /* sin almacenamiento de sesión */ }
  if (!first || quiet()) return;
  splash(() => { enterPending = true; sweepPending = true; enter(); sweep(); });
})();
function route() {
  const h = (location.hash || '#inicio').slice(1);
  ui.route = /^(inicio|mispv|taylor|informe-pv|mercados|riesgo|valoracion|utilidades|portafolio|noticias|ajustes|reporte|activo-[a-z0-9]+)$/.test(h) ? h : 'inicio';
  if (!sheet.hidden) closeSheet();
  render();
  animateRoute(ui.route);
  window.scrollTo(0, 0);
  if (ui.route === 'utilidades' || ui.route === 'valoracion') loadUt(false, update);   // sectores y acciones: solo al entrar (Valoración › activos de la región)
  if (ui.route === 'portafolio' && pfState(settings.get()).tab === 'efic') fitEfic();
}
window.addEventListener('hashchange', route);

// ---------- Arranque ----------
if (hasAnyKey()) hydrate();
route();
// Bienvenida: una vez a cada usuario nuevo y una vez a quien viene de la v3 (con las novedades).
if ((settings.get().bienvenida || 0) < 6) { settings.set({ bienvenida: 6 }); openSheet(welcomeSheet(ctx(), hasAnyKey()), null); }
refresh(false, update);
setInterval(() => {
  if (document.visibilityState === 'visible' && settings.get().autoRefresh) refresh(false, update);
  else setStatus();
}, 60000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refresh(false, update);
  else if (voiceState.on) { stopAll(); }
});
window.addEventListener('pagehide', () => stopAll());
window.addEventListener('afterprint', () => document.documentElement.classList.remove('printing'));

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  // Con la app guardada en el teléfono, una versión nueva llega cuando cambia sw.js: al tomar el control,
  // la app se recarga una vez para usarla (solo si ya había una versión anterior funcionando).
  const hadController = !!navigator.serviceWorker.controller;
  let reloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloaded) return;
    reloaded = true;
    location.reload();
  });
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').then((r) => {
    // Al volver a la app después de un rato, revisa si hay versión nueva (una consulta pequeña a sw.js).
    let last = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - last > 6 * 36e5) { last = Date.now(); r.update().catch(() => {}); }
    });
  }).catch(() => {}));
}
