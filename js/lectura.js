// Lectura del día: explica con reglas qué está moviendo el mercado (global y Colombia).
// Cada impulsor combina el dato (nivel y variación) con el mecanismo económico que suele estar detrás.
// No usa modelos de lenguaje: todo sale de los datos descargados y de umbrales explícitos.
import { regimeOf, regimeWatch } from './regimen.js';
import * as U from './util.js';
import { quote, tagNews, retSeries, inst } from './model.js';
import { fmtDate } from './charts.js';
import { catalyst } from './catalizador.js';
import { valYears } from './indices.js';

const { fmt, fmtSigned } = U;
const bp = (x) => (x == null || !isFinite(x) ? null : x * 100);
const pc = (x) => (x == null || !isFinite(x) ? null : x * 100);
const ok = (x) => x != null && isFinite(x);
const abs = Math.abs;
const sub = (s) => (s ? fmtDate(U.dateAt(s), 'short') : '');
// Signo de un movimiento (con un umbral mínimo para no leer ruido).
const sg = (x, eps = 0) => (x == null || !isFinite(x) || abs(x) <= eps ? 0 : x > 0 ? 1 : -1);

// Movimiento de un activo: hoy (índice en sesión, futuro, preapertura o último cierre) y en la semana (cierres).
function eqMove(D, S, id) {
  const q = quote(D, S, id);
  const w = pc(U.changeSince(retSeries(D, inst(id)), 7));
  return { d: q && ok(q.chg) ? q.chg : null, w, live: !!(q && q.live), src: q ? q.src : null, when: q ? q.srcLabel : '' };
}
// Cómo nombrar el dato del día según su origen.
function dayPhrase(name, m) {
  if (!ok(m.d)) return `el ${name} sin dato del día`;
  if (m.src === 'fut') return `los futuros del ${name} marcan ${fmtSigned(m.d, 2)}%`;
  if (m.src === 'pre') return `el ${name} ${fmtSigned(m.d, 2)}% en preapertura`;
  if (m.src === 'close') return `el ${name} ${fmtSigned(m.d, 2)}% en el último cierre`;
  return `hoy el ${name} va ${fmtSigned(m.d, 2)}%`;
}
function fxDay(D, td, fred) {
  const q = D.tdq[td];
  if (q && ok(q.chg)) return q.chg;
  return pc(U.dayChange(D.fred[fred]));
}
const verbUp = (x, up = 'sube', down = 'baja') => (x >= 0 ? up : down);
// Titulares por impulsor: a cada uno se le asigna el titular mejor ubicado que toque sus temas (sin repetir).
const DRIVER_TAGS = {
  tasas: ['Tasas', 'Inflación'], dolar: ['Dólar'], petroleo: ['Petróleo', 'Geopolítica'], credito: ['Resultados', 'Tasas'],
  vol: ['Geopolítica', 'Acciones', 'Tecnología'], acciones: ['Tecnología', 'Acciones', 'Resultados', 'China'],
  peso: ['Dólar', 'Fiscal', 'Política'], riesgo: ['Fiscal', 'Política', 'Crecimiento'], tasasco: ['BanRep', 'Inflación', 'Fiscal'], accco: ['Acciones', 'Crecimiento']
};
const slim = (n) => ({ title: n.title, url: n.url, source: n.source, t: n.t });
// mkt: movimientos observados (p. ej., { oil: +1/−1/0 } del Brent) para que las explicaciones no contradigan los datos.
function attachNews(drivers, list, tagsOf, more = 3, mkt = {}) {
  const used = new Set();
  for (const d of drivers) {
    const want = DRIVER_TAGS[d.key] || [];
    // Primero el tema principal del impulsor; si no hay, cualquiera de los secundarios.
    let pick = null;
    for (const tag of want) {
      pick = list.find((n, i) => !used.has(i) && tagsOf(n).includes(tag));
      if (pick) break;
    }
    if (pick) {
      used.add(list.indexOf(pick));
      d.news = slim(pick);
      d.catalyst = catalyst(pick, d.key, d.move || 0, mkt);
      d.newsScore = isFinite(pick.score) ? pick.score : -list.indexOf(pick);
    }
  }
  return list.filter((n, i) => !used.has(i)).slice(0, more).map((n) => ({ ...slim(n), tags: tagsOf(n) }));
}
function rank(list, min = 3, max = 4) {
  const v = list.filter(Boolean).sort((a, b) => b.score - a.score);
  const strong = v.filter((x) => x.score >= 0.6);
  return (strong.length >= min ? strong : v.slice(0, Math.max(min, strong.length))).slice(0, max);
}
function recent(items, hours) {
  const lim = Date.now() - hours * 3600e3;
  const r = (items || []).filter((n) => n.t >= lim);
  return r.length >= 3 ? r : (items || []).slice(0, 12);
}
function themes(items, tagger) {
  const count = {};
  for (const n of items) for (const t of tagger(n)) count[t] = (count[t] || 0) + 1;
  return Object.entries(count).sort((a, b) => b[1] - a[1]);
}
function themeSentence(top, where) {
  if (!top.length) return '';
  const parts = top.slice(0, 2).map(([t, n]) => `${t.toLowerCase()} (${n})`);
  return ` En los titulares ${where} ${parts.length > 1 ? 'dominan' : 'domina'} ${parts.join(' y ')}.`;
}

// Noticias globales ordenadas por relevancia: Google Noticias (portada de negocios en inglés, por importancia,
// y búsqueda de mercados en español) más Finnhub. Suben las que tocan temas de mercado y, sobre todo,
// los temas que más se mueven hoy (tecnología si el Nasdaq se mueve fuerte, petróleo si el crudo, etc.).
export function rankedNews(D, S, limit = 30) {
  const now = Date.now();
  const q = (id) => quote(D, S, id);
  const qqq = q('qqq'), spx = q('spy'), brent = q('brent'), ust = q('dgs10'), btc = q('btc'), gold = q('gold');
  const hot = new Set();
  if (qqq && ok(qqq.chg) && abs(qqq.chg) >= 1.5) hot.add('Tecnología');
  if (spx && ok(spx.chg) && abs(spx.chg) >= 1) hot.add('Acciones');
  if (brent && ok(brent.chg) && abs(brent.chg) >= 2) hot.add('Petróleo');
  if (ust && ok(ust.chg) && abs(ust.chg * 100) >= 7) hot.add('Tasas');
  if (btc && ok(btc.chg) && abs(btc.chg) >= 4) hot.add('Cripto');
  if (gold && ok(gold.chg) && abs(gold.chg) >= 2) hot.add('Oro');
  const all = [...(D.gNews || []), ...(D.news || []).map((n) => ({ ...n, feed: 'fh', lang: 'en' }))];
  const seen = new Set();
  const out = [];
  for (const n of all) {
    if (!n.t || !n.title) continue;
    const ageH = Math.max(0, (now - n.t) / 3600e3);
    if (ageH > 36) continue;
    const key = n.title.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]/g, '').split(' ').filter((w) => w.length > 3).slice(0, 6).join(' ');
    if (seen.has(key)) continue;
    seen.add(key);
    const tags = tagNews(n);
    // Tecnología sola (p. ej. una demanda a una empresa de IA) cuenta menos que un tema de mercado.
    const mk = tags.filter((t) => t !== 'Colombia').reduce((a, t) => a + (t === 'Tecnología' ? 0.5 : 1), 0);
    let sc = n.feed === 'top' ? 3 + Math.max(0, (8 - (n.pos || 0)) / 3) : n.feed === 'es' ? 3.6 : 1.2;
    sc += Math.min(2, mk) * 0.7;
    if (tags.some((t) => hot.has(t)) && (mk >= 1.5 || tags.includes('Acciones'))) sc += 1.2;
    if (!mk) sc -= 1.5;
    sc -= ageH * 0.18;
    out.push({ ...n, tags, score: sc });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit);
}

// ---------- Mercados «de arriba hacia abajo» (pedido de Leonardo, 23-dic-2026) ----------
// Primero acciones, luego renta fija y luego monedas. En Global: S&P 500 y Nasdaq 100 (el Dow solo si se separa),
// Tesoro a 10 años, dólar amplio, euro y otra moneda solo si se movió fuerte; al final Colombia: TES, dólar y acciones.
// Cada región aplica la misma lógica con sus propios mercados.
function topDown(D, S, scope) {
  const q = (id) => { try { const x = quote(D, S, id); return x && ok(x.value) ? x : null; } catch (e) { return null; } };
  const pctTxt = (x, name) => (x && ok(x.chg) ? `${name} ${fmtSigned(x.chg, 2)} %` : null);
  const rateTxt = (x, name) => (x ? `${name} ${fmt(x.value, 2)} %${ok(x.chg) ? ` (${fmtSigned(x.chg * 100, 0)} pb)` : ''}` : null);
  const lvlTxt = (x, name, dec) => (x ? `${name} ${fmt(x.value, dec)}${ok(x.chg) ? ` (${fmtSigned(x.chg, 2)} %)` : ''}` : null);
  const join = (xs) => { const v = xs.filter(Boolean); return v.length > 1 ? v.slice(0, -1).join(', ') + ' y ' + v[v.length - 1] : v[0] || ''; };
  const parts = [];
  const spy = q('spy'), qqq = q('qqq'), dji = q('dji');
  const dow = dji && spy && ok(dji.chg) && ok(spy.chg) && (abs(dji.chg - spy.chg) >= 0.5 || Math.sign(dji.chg) !== Math.sign(spy.chg) && abs(dji.chg) >= 0.3) ? pctTxt(dji, 'Dow Jones') : null;
  const fxOthers = () => [['usdjpy', 'USD/JPY'], ['usdmxn', 'USD/MXN'], ['usdbrl', 'USD/BRL']].map(([id, n]) => { const x = q(id); return x && ok(x.chg) && abs(x.chg) >= 0.7 ? pctTxt(x, n) : null; }).filter(Boolean)[0];
  if (scope === 'global' || scope === 'us') {
    const a = join([pctTxt(spy, 'S&P 500'), pctTxt(qqq, 'Nasdaq 100'), dow]);
    if (a) parts.push(`acciones: ${a}`);
    const r = rateTxt(q('dgs10'), 'Tesoro a 10 años');
    if (r) parts.push(`renta fija: ${r}`);
    const m = join([pctTxt(q('broad'), 'dólar amplio'), lvlTxt(q('eurusd'), 'euro', 4), fxOthers()]);
    if (m) parts.push(`monedas: ${m}`);
  } else if (scope === 'eu') {
    const a = pctTxt(q('ezu'), 'Euro Stoxx 50'); if (a) parts.push(`acciones: ${a}`);
    const m = lvlTxt(q('eurusd'), 'euro', 4); if (m) parts.push(`moneda: ${m}`);
  } else if (scope === 'cn') {
    const a = pctTxt(q('mchi'), 'MCHI'); if (a) parts.push(`acciones: ${a}`);
  } else if (scope === 'latam') {
    const a = pctTxt(q('ilf'), 'Latinoamérica (ILF)'); if (a) parts.push(`acciones: ${a}`);
    const m = join([pctTxt(q('usdbrl'), 'USD/BRL'), pctTxt(q('usdmxn'), 'USD/MXN')]); if (m) parts.push(`monedas: ${m}`);
  } else if (scope === 'asia') {
    const a = join([pctTxt(q('ewt'), 'Taiwán'), pctTxt(q('ewy'), 'Corea'), pctTxt(q('inda'), 'India')]); if (a) parts.push(`acciones: ${a}`);
  } else if (scope === 'em') {
    const a = join([pctTxt(q('emxc'), 'EMXC'), pctTxt(q('ilf'), 'Latinoamérica (ILF)')]); if (a) parts.push(`acciones: ${a}`);
    const r = q('emhy'); if (r) parts.push(`crédito: spread HY emergente ${fmt(r.value * 100, 0)} pb${ok(r.chg) ? ` (${fmtSigned(r.chg * 100, 0)} pb)` : ''}`);
    const m = join([pctTxt(q('usdmxn'), 'USD/MXN'), pctTxt(q('usdbrl'), 'USD/BRL')]); if (m) parts.push(`monedas: ${m}`);
  }
  if (scope === 'global' || scope === 'colombia') {
    const co = join([rateTxt(q('tes10'), 'TES 10 años'), lvlTxt(q('usdcop'), 'dólar', 0), pctTxt(q('colo'), 'acciones (COLO)')]);
    if (co) parts.push(scope === 'global' ? `Colombia: ${co}` : co);
  }
  if (!parts.length) return '';
  return scope === 'colombia' ? `Hoy en Colombia, de la deuda a las acciones: ${parts[0]}.` : `De arriba hacia abajo: ${parts.join('; ')}.`;
}

// =====================================================================
// GLOBAL
// =====================================================================
export function lecturaGlobal(D, S, X, RX = null) {
  const f = D.fred;
  const s10 = f.DGS10, s2 = f.DGS2, sR = f.DFII10, sBroad = f.DTWEXBGS, sEM = f.DTWEXEMEGS;
  const sBrent = f.DCOILBRENTEU, sHY = f.BAMLH0A0HYM2, sVIX = f.VIXCLS, sSTL = f.STLFSI4;

  const spy = eqMove(D, S, 'spy'), qqq = eqMove(D, S, 'qqq');
  const eem = eqMove(D, S, 'eem'), ezu = eqMove(D, S, 'ezu'), ewj = eqMove(D, S, 'ewj');
  const mchi = eqMove(D, S, 'mchi'), gld = eqMove(D, S, 'gold');

  // Tasas: la descomposición (real/inflación y curva) usa cierres; el nivel de hoy, si hay dato en vivo.
  const fc = (D._close || D).fred, s10c = fc.DGS10;
  const d10w = bp(U.diffSince(s10c, 7)), d10d = bp(U.dayChange(s10, true)), l10 = U.valAt(s10c), p10 = U.percentile(s10, 0, 5);
  const l10live = s10 && s10.liveAt ? U.valAt(s10) : null;
  const d2w = bp(U.diffSince(fc.DGS2, 7));
  const dRw = bp(U.diffSince(fc.DFII10, 7));
  const dBEw = ok(d10w) && ok(dRw) ? d10w - dRw : null;
  const bw = pc(U.changeSince(sBroad, 7)), bd = pc(U.dayChange(sBroad)), emw = pc(U.changeSince(sEM, 7));
  const ow = pc(U.changeSince(sBrent, 7)), od = pc(U.dayChange(sBrent)), lBrent = U.valAt(sBrent);
  const hw = bp(U.diffSince(sHY, 7)), hd = bp(U.dayChange(sHY, true)), lHY = bp(U.valAt(sHY)), pHY = U.percentile(sHY);
  const vix = U.valAt(sVIX), vd = U.dayChange(sVIX, true), pVix = U.percentile(sVIX, 0, 5);
  const jpyD = fxDay(D, 'USD/JPY', 'DEXJPUS');

  const drivers = [];

  // --- Tasas de EE.UU.: nivel, descomposición real/inflación y forma de la curva ---
  if (ok(l10) && (ok(d10w) || ok(d10d))) {
    const w = ok(d10w) ? d10w : d10d;
    const t = [];
    if (ok(dRw) && ok(dBEw) && abs(w) >= 3) {
      if (abs(dRw) >= abs(dBEw)) {
        t.push(`La tasa real explica la mayor parte (${fmtSigned(dRw, 0)} pb, frente a ${fmtSigned(dBEw, 0)} pb de inflación esperada): ` +
          (w > 0 ? 'el mercado exige más rendimiento real, algo típico cuando ajusta al alza la senda de la Fed o pide más prima por plazo.'
            : 'el mercado descuenta una Fed menos restrictiva o busca refugio en los bonos.'));
      } else {
        t.push(`El movimiento viene sobre todo de la inflación esperada (${fmtSigned(dBEw, 0)} pb; tasa real ${fmtSigned(dRw, 0)} pb): ` +
          (w > 0 ? 'el mercado incorpora más inflación futura.' : 'ceden las expectativas de inflación.'));
      }
    }
    if (ok(d2w) && ok(d10w) && Math.max(abs(d2w), abs(d10w)) >= 5) {
      const slope = d10w - d2w; // > 0 se empina, < 0 se aplana
      const curveTxt = `(2 años ${fmtSigned(d2w, 0)} pb, 10 años ${fmtSigned(d10w, 0)} pb)`;
      if (abs(slope) > 3) {
        if (d2w >= 0 && d10w >= 0) t.push(slope > 0
          ? `La curva se empina con alzas en el tramo largo ${curveTxt}: es un bear steepening, que suele reflejar más prima por plazo o preocupación fiscal más que una Fed más dura.`
          : `El tramo corto sube más que el largo ${curveTxt}: es un bear flattening, típico cuando el mercado anticipa una Fed más restrictiva.`);
        else if (d2w <= 0 && d10w <= 0) t.push(slope > 0
          ? `El tramo corto cae más que el largo ${curveTxt}: es un bull steepening, señal de que el mercado adelanta recortes de tasas.`
          : `El tramo largo cae más que el corto ${curveTxt}: es un bull flattening, asociado a menores expectativas de crecimiento o a demanda de refugio.`);
        else if (d2w > 0 && d10w < 0) t.push(`Sube el tramo corto y baja el largo ${curveTxt}: el mercado ve una Fed más dura hoy y menos crecimiento e inflación a futuro.`);
        else t.push(`Baja el tramo corto y sube el largo ${curveTxt}: el mercado espera recortes, pero exige más prima por plazo.`);
      }
    }
    if (ok(p10) && p10 >= 85) t.push(`En el percentil ${fmt(p10, 0)} de 5 años, el costo de capital sigue alto: presiona las valoraciones, en especial las de tecnología, y los activos emergentes.`);
    else if (ok(p10) && p10 <= 15) t.push(`En el percentil ${fmt(p10, 0)} de 5 años, las tasas bajas dan soporte a las valoraciones.`);
    if (ok(qqq.w) && ok(spy.w) && ok(d10w) && d10w > 5 && qqq.w - spy.w < -0.8) t.push('Coherente con eso, la tecnología (Nasdaq 100) rezaga al S&P 500.');
    if (ok(l10live)) t.push(`Hoy cotiza en ${fmt(l10live, 2)}% (${fmtSigned(bp(l10live - l10), 0)} pb frente al cierre).`);
    const title = ok(d10w) && abs(d10w) >= 1
      ? `UST 10 años ${verbUp(d10w)} ${fmt(abs(d10w), 0)} pb en la semana, a ${fmt(l10, 2)}%`
      : `UST 10 años estable en ${fmt(l10, 2)}%`;
    drivers.push({
      key: 'tasas', move: sg(ok(d10d) && abs(d10d) >= 1 ? d10d : w, 0.5), tag: 'Tasas',
      fig: ok(d10d) && abs(d10d) >= 1 ? `UST 10 años ${fmtSigned(d10d, 0)} pb, a ${fmt(U.valAt(s10), 2)}%` : `UST 10 años ${fmtSigned(w, 0)} pb en la semana`, tone: w > 2 ? 'neg' : w < -2 ? 'pos' : 'neu', when: ok(l10live) ? `semana al ${sub(s10c)} y hoy` : `al ${sub(s10c)}`,
      score: Math.max(ok(d10w) ? abs(d10w) / 10 : 0, ok(d10d) ? abs(d10d) / 5 : 0, ok(p10) && p10 >= 90 ? 0.7 : 0),
      title, text: t.join(' ') || 'Sin cambios relevantes en la semana.'
    });
  }

  // --- Dólar ---
  if (ok(bw) || ok(bd)) {
    const w = ok(bw) ? bw : bd;
    const t = [w >= 0
      ? 'Un dólar más fuerte endurece las condiciones financieras globales: encarece la deuda en dólares de los emergentes, resta atractivo a las materias primas y suele presionar a monedas como el peso.'
      : 'Un dólar más débil alivia las condiciones financieras globales y suele favorecer a emergentes y materias primas.'];
    if (ok(emw) && abs(emw) >= 0.3) t.push(`Frente a monedas emergentes, el dólar ${verbUp(emw, 'gana', 'pierde')} ${fmt(abs(emw), 1)}%.`);
    if (ok(jpyD) && jpyD <= -0.5 && ok(spy.d) && spy.d < 0) t.push('El yen se aprecia mientras caen las acciones: señal de búsqueda de refugio.');
    drivers.push({
      key: 'dolar', move: sg(ok(bd) ? bd : w, 0.05), tag: 'Dólar', fig: ok(bd) && abs(bd) >= 0.05 ? `dólar amplio ${fmtSigned(bd, 1)}%` : `dólar amplio ${fmtSigned(w, 1)}% en la semana`, tone: w > 0.2 ? 'neg' : w < -0.2 ? 'pos' : 'neu', when: `al ${sub(sBroad)}`,
      score: Math.max(ok(bw) ? abs(bw) / 0.8 : 0, ok(bd) ? abs(bd) / 0.4 : 0),
      title: `Dólar ${w >= 0 ? 'se fortalece' : 'se debilita'} ${fmt(abs(w), 1)}% en la semana (índice amplio)`,
      text: t.join(' ')
    });
  }

  // --- Petróleo ---
  if (ok(lBrent) && (ok(ow) || ok(od))) {
    const w = ok(ow) ? ow : od;
    // El texto usa el mismo período que la cifra (el día si hay dato; si no, la semana).
    const m = ok(od) && abs(od) >= 0.1 ? od : w;
    const t = [m >= 0
      ? 'Un crudo más caro presiona la inflación (y con ella la expectativa de tasas altas por más tiempo), favorece a productores como Colombia y a las acciones de energía, y pesa sobre importadores y consumidores.'
      : 'Un crudo más barato alivia la inflación; si refleja demanda débil, también anticipa menor crecimiento. Para exportadores como Colombia significa menos divisas e ingresos fiscales.'];
    if (m === od && ok(ow) && abs(ow) >= 0.5 && Math.sign(ow) !== Math.sign(od)) {
      t.push(`En la semana, en cambio, ${ow > 0 ? 'sube' : 'cae'} ${fmt(abs(ow), 1)}%: el movimiento de hoy ${od < 0 ? 'devuelve parte del alza' : 'recorta parte de la caída'}.`);
    }
    if (ok(dBEw) && w > 2 && m > 0 && dBEw >= 3) t.push(`La inflación esperada a 10 años sube en paralelo (${fmtSigned(dBEw, 0)} pb): el mercado traslada el choque a precios.`);
    drivers.push({
      key: 'petroleo', move: sg(ok(od) ? od : w, 0.1), tag: 'Petróleo', tone: 'neu', fig: ok(od) && abs(od) >= 0.1 ? `Brent ${fmtSigned(od, 1)}%` : `Brent ${fmtSigned(w, 1)}% en la semana`, when: `al ${sub(sBrent)}`,
      score: Math.max(ok(ow) ? abs(ow) / 4 : 0, ok(od) ? abs(od) / 2 : 0),
      title: m === od && m !== w
        ? `Brent ${verbUp(od, 'sube', 'cae')} ${fmt(abs(od), 1)}% en el día, a US$${fmt(lBrent, 2)}${ok(ow) ? ` (${fmtSigned(ow, 1)}% en la semana)` : ''}`
        : `Brent ${verbUp(w, 'sube', 'cae')} ${fmt(abs(w), 1)}% en la semana, a US$${fmt(lBrent, 2)}`,
      text: t.join(' ')
    });
  }

  // --- Crédito ---
  if (ok(lHY) && (ok(hw) || ok(hd))) {
    const w = ok(hw) ? hw : hd;
    const t = [];
    if (w > 2) {
      t.push('Los inversionistas piden más prima por riesgo de impago, algo que suele anticipar o acompañar correcciones de fondo en acciones.');
      if (ok(spy.w) && spy.w < -1) t.push('Acciones y crédito caen juntos, lo que da más peso a la corrección.');
    } else if (w < -2) {
      t.push('El crédito corporativo refleja apetito por riesgo y confianza en las utilidades.');
    } else {
      t.push('El crédito corporativo se mantiene estable.');
      if (ok(spy.w) && spy.w < -1.5) t.push('Pese a la caída de las acciones, no hay señales de contagio al crédito.');
    }
    if (ok(pHY) && pHY <= 15) t.push(`En el percentil ${fmt(pHY, 0)} de 3 años (toda su historia en FRED), la compensación por riesgo es escasa: queda poco colchón ante sorpresas.`);
    if (ok(pHY) && pHY >= 80) t.push(`En el percentil ${fmt(pHY, 0)} de 3 años, el mercado ya descuenta un entorno de crédito exigente.`);
    drivers.push({
      key: 'credito', move: sg(w, 1), tag: 'Crédito', fig: `spread high yield ${fmtSigned(w, 0)} pb`, tone: w > 3 ? 'neg' : w < -3 ? 'pos' : 'neu', when: `al ${sub(sHY)}`,
      score: Math.max(ok(hw) ? abs(hw) / 20 : 0, ok(hd) ? abs(hd) / 8 : 0, ok(pHY) && (pHY <= 10 || pHY >= 85) ? 0.6 : 0),
      title: abs(w) >= 1 ? `Spread high yield ${w > 0 ? 'se amplía' : 'se comprime'} ${fmt(abs(w), 0)} pb, a ${fmt(lHY, 0)} pb` : `Spread high yield estable en ${fmt(lHY, 0)} pb`,
      text: t.join(' ')
    });
  }

  // --- Volatilidad ---
  if (ok(vix)) {
    const regime = vix < 13 ? 'Nivel de calma, con riesgo de complacencia' : vix < 20 ? 'Nivel normal' : vix < 30 ? 'Nivel de tensión' : 'Nivel de estrés';
    const t = [`${regime}${ok(pVix) ? ` (percentil ${fmt(pVix, 0)} de 5 años)` : ''}.`];
    if (ok(vd) && vd >= 1.5 && ok(spy.d) && spy.d < 0) t.push('La cobertura se encarece mientras caen las acciones: los inversionistas pagan por protegerse.');
    else if (ok(vd) && vd >= 1 && ok(spy.d) && spy.d > 0) t.push('Sube junto con las acciones: hay demanda de cobertura ante algún evento próximo.');
    else if (ok(vd) && vd <= -1.5) t.push('Cae la demanda de protección, señal de alivio.');
    drivers.push({
      key: 'vol', move: sg(vd, 0.2), tag: 'Volatilidad', fig: `VIX en ${fmt(vix, 1)}${ok(vd) && abs(vd) >= 0.1 ? ` (${fmtSigned(vd, 1)})` : ''}`, tone: vix >= 20 || (ok(vd) && vd > 1) ? 'neg' : 'neu', when: `al ${sub(sVIX)}`,
      score: Math.max(ok(vd) ? abs(vd) / 1.5 : 0, vix >= 20 ? (vix - 15) / 6 : 0, vix < 13 ? 0.7 : 0),
      title: `VIX en ${fmt(vix, 1)}${ok(vd) ? ` (${fmtSigned(vd, 1)} pts)` : ''}`,
      text: t.join(' ')
    });
  }

  // --- Acciones: liderazgo por región y estilo ---
  const regs = [['S&P 500', spy], ['Nasdaq 100', qqq], ['Euro Stoxx 50', ezu], ['Nikkei', ewj], ['China', mchi], ['Emergentes', eem]]
    .filter(([, m]) => ok(m.w));
  if (regs.length >= 3) {
    const sorted = regs.slice().sort((a, b) => b[1].w - a[1].w);
    const [lead, lag] = [sorted[0], sorted[sorted.length - 1]];
    const t = [`${lead[0]} ${fmtSigned(lead[1].w, 1)}% y ${lag[0]} ${fmtSigned(lag[1].w, 1)}% en la semana (cierres); ${dayPhrase('S&P 500', spy)}.`];
    if (ok(qqq.w) && ok(spy.w)) {
      if (qqq.w - spy.w > 1) t.push('La tecnología (Nasdaq 100) lidera: el mercado sigue premiando a las compañías de crecimiento.');
      else if (qqq.w - spy.w < -1 && !(ok(d10w) && d10w > 5)) t.push('La tecnología (Nasdaq 100) rezaga al índice amplio: rotación hacia sectores menos sensibles a las tasas.');
    }
    if (ok(qqq.d) && ok(spy.d) && abs(qqq.d - spy.d) >= 1) t.push(`Hoy el Nasdaq 100 ${qqq.d > spy.d ? 'supera' : 'rezaga'} al S&P 500 (${fmtSigned(qqq.d, 2)}% frente a ${fmtSigned(spy.d, 2)}%).`);
    if (ok(eem.w) && ok(spy.w) && ok(bw)) {
      if (eem.w - spy.w > 1 && bw < 0) t.push('Los emergentes superan a EE.UU. con ayuda del dólar débil.');
      else if (eem.w - spy.w < -1 && bw > 0) t.push('Los emergentes rezagan, en línea con el dólar fuerte.');
    }
    if (ok(gld.w) && abs(gld.w) >= 2) {
      t.push(gld.w > 0
        ? (ok(dRw) && dRw > 3 ? `El oro sube ${fmt(gld.w, 1)}% pese a tasas reales más altas: hay demanda de cobertura que va más allá de las tasas.` : `El oro sube ${fmt(gld.w, 1)}%, apoyado en la demanda de refugio.`)
        : `El oro cae ${fmt(abs(gld.w), 1)}%${ok(dRw) && dRw > 3 ? ', presionado por tasas reales más altas' : ''}.`);
    }
    drivers.push({
      key: 'acciones', move: sg(ok(spy.d) ? spy.d : spy.w, 0.1), tag: 'Acciones',
      fig: ok(spy.d) ? `${spy.src === 'fut' ? 'futuros del S&P 500' : 'S&P 500'} ${fmtSigned(spy.d, 1)}%` : `S&P 500 ${fmtSigned(spy.w, 1)}% en la semana`,
      figTech: ok(qqq.d) ? `${qqq.src === 'fut' ? 'futuros del Nasdaq 100' : 'Nasdaq 100'} ${fmtSigned(qqq.d, 1)}%` : null, tone: ok(spy.d) ? (spy.d > 0.3 ? 'pos' : spy.d < -0.3 ? 'neg' : 'neu') : ok(spy.w) ? (spy.w > 0.5 ? 'pos' : spy.w < -0.5 ? 'neg' : 'neu') : 'neu', when: spy.src === 'fut' ? 'futuros y semana' : spy.live ? 'hoy y semana' : 'semana',
      score: Math.max(ok(spy.w) ? abs(spy.w) / 2 : 0, ok(spy.d) ? abs(spy.d) / 0.8 : 0, (lead[1].w - lag[1].w) / 4),
      title: `Acciones: ${lead[0]} lidera y ${lag[0]} rezaga`,
      text: t.join(' ')
    });
  }

  // --- Titulares ---
  const ranked = rankedNews(D, S);
  const items = ranked.slice(0, 20);
  const top = themes(items, (n) => n.tags.filter((t) => t !== 'Colombia' && t !== 'Acciones'));
  // Impulsores ordenados y su titular (con el catalizador: qué noticia hay detrás y por qué mueve al mercado).
  const drv = rank(drivers);
  const oilM = ok(od) && abs(od) >= 0.1 ? od : ow;
  const headlines = attachNews(drv, ranked.slice(0, 25), (n) => n.tags || tagNews(n), 3, { oil: sg(oilM, 0.1) });

  // --- Titular de la lectura: tono de la sesión + la causa (catalizador) + su efecto + el dato clave ---
  const A = X && X.V && X.V.apetito;
  const e = ok(spy.d) ? spy.d : null;
  // El hilo conductor es la noticia más relevante del día que, además, va en el sentido del movimiento.
  const lead = drv.filter((d) => d.catalyst && d.catalyst.para && !d.catalyst.contra).sort((a, b) => b.newsScore - a.newsScore)[0];
  let headline;
  if (!A || A.value == null) headline = 'Conecta las fuentes para generar El mercado hoy';
  else {
    // Tono del día: Risk on / Risk off con su intensidad (idea 7, v4). Si faltan datos de hoy, se usa el S&P 500.
    const ro = X && X.ro;
    const tone = ro && ro.ok ? ro.label : e != null && e >= 0.5 ? 'Risk on' : e != null && e <= -0.5 ? 'Risk off' : 'Neutral';
    const sp = e != null ? ` (S&P 500 ${fmtSigned(e, 1)}%)` : '';
    let desc;
    if (e != null && spy.src === 'fut' && abs(e) >= 0.5) desc = e > 0 ? `los futuros anticipan una apertura al alza en Nueva York${sp}` : `los futuros anticipan una apertura a la baja en Nueva York${sp}`;
    else if (e != null && e <= -0.5) desc = ok(d10d) && d10d >= 3 ? `las acciones ceden mientras suben los rendimientos${sp}` : ok(d10d) && d10d <= -3 ? `caen las acciones y se busca refugio en los bonos${sp}` : `las acciones retroceden${sp}`;
    else if (e != null && e >= 0.5) desc = ok(d10d) && d10d <= -3 ? `las acciones suben apoyadas en tasas más bajas${sp}` : ok(d10d) && d10d >= 3 && ok(od) && od > 1 ? 'señales de reflación: suben acciones, tasas y petróleo' : `las acciones avanzan${sp}`;
    else {
      const main = rank(drivers, 1, 1)[0];
      desc = main && main.score >= 1 ? `sin dirección clara en las acciones; el foco está en ${main.tag.toLowerCase()}${main.fig ? ` (${main.fig})` : ''}` : 'sesión tranquila, sin una dirección clara en las acciones';
    }
    headline = storyHeadline(tone, lead, cap1(desc));
  }

  // --- Resumen ---
  const body = [];
  if (spy.src === 'fut' && ok(spy.d)) {
    const extra = [ok(qqq.d) && qqq.src === 'fut' ? `los del Nasdaq 100 ${fmtSigned(qqq.d, 2)}%` : null,
      ok(ezu.d) && ezu.src === 'live' ? `el Euro Stoxx 50 ${fmtSigned(ezu.d, 2)}% en sesión` : null,
      ok(eem.d) && eem.src === 'pre' ? `Emergentes (EEM) ${fmtSigned(eem.d, 2)}% en preapertura` : null].filter(Boolean);
    body.push(`Antes de la apertura de Nueva York, los futuros del S&P 500 marcan ${fmtSigned(spy.d, 2)}%${extra.length ? ', ' + extra.slice(0, -1).join(', ') + (extra.length > 1 ? ' y ' : '') + extra[extra.length - 1] : ''}.`);
  }
  // Hilo conductor: la noticia detrás del impulsor principal, su mecanismo y la lectura de fondo entre activos.
  const mid = [];
  if (lead) mid.push(`El hilo conductor del día: ${lead.catalyst.para}. ${lead.catalyst.mech || ''}`.trim());
  const fondo = regimeSentence({ eq: ok(spy.d) ? spy.d : spy.w, y: ok(d10d) && abs(d10d) >= 1 ? d10d : d10w, v: vd, dol: ok(bd) ? bd : bw, day: ok(spy.d) });
  if (fondo) mid.push(fondo);
  const WHO = { us: 'de EE.UU.', eu: 'de la zona euro', cn: 'de China', em: 'de emergentes', latam: 'de Latinoamérica', asia: 'de Asia sin China' };
  const IX = RX || X, who = RX ? WHO[RX.scope] || '' : 'global';
  const insLine = instSentence(IX, who, false, valYears(S));
  if (insLine) mid.push(insLine);
  body.push(...mid);
  let insIdx = insLine ? body.length - 1 : -1;
  // Resumen corto para la tarjeta: la causa con su mecanismo, la lectura entre activos y la Brújula (una frase de cada uno).
  const short = [lead ? `El hilo conductor del día: ${shortPara(lead.catalyst.para)}. ${lead.catalyst.mech || ''}`.trim() : null, firstSentence(fondo), firstSentence(insLine)].filter(Boolean);
  // v5.2: los mercados en orden «de arriba hacia abajo» (acciones, renta fija, monedas; Colombia al final).
  const td = topDown(D, S, RX ? RX.scope : 'global');
  if (td) {
    if (spy.src === 'fut' && body.length && /^Antes de la apertura/.test(body[0])) body[0] = td.replace('De arriba hacia abajo:', 'Antes de la apertura de Nueva York, de arriba hacia abajo:');
    else { body.unshift(td); if (insIdx >= 0) insIdx++; }
  }
  if (ok(lBrent) || ok(lHY)) {
    const isLive = (s) => !!(s && s.liveAt);
    const p = [];
    if (ok(lBrent)) p.push(`Brent en US$${fmt(lBrent, 2)}${isLive(sBrent) ? '' : ` (cierre ${sub(sBrent)})`}`);
    if (ok(lHY)) p.push(`spread high yield en ${fmt(lHY, 0)} pb (cierre ${sub(sHY)})`);
    body.push(`Además: ${p.join(' y ')}.`);
  }
  const foco = focoSentence(X && X.V.riesgo);
  if (foco) body.push(foco);
  // Versión hablada: la frase de los instrumentos se acorta y se omite el conteo de temas.
  const spokenBody = body.slice();
  if (insIdx >= 0) spokenBody[insIdx] = instSentence(IX, who, true, valYears(S));
  const bodyText = body.join(' ') + themeSentence(top, 'de las últimas horas');

  // --- Qué vigilar ---
  const watch = [];
  if (ok(p10) && p10 >= 90) watch.push(`Tasas en la parte alta de 5 años (UST 10A ${fmt(l10, 2)}%): los datos de inflación y empleo de EE.UU. y el tono de la Fed son el principal riesgo para acciones y emergentes.`);
  if (ok(vix) && vix < 14 && ok(pHY) && pHY < 20) watch.push('Volatilidad y spreads muy bajos: el mercado descuenta poco riesgo y queda expuesto a sorpresas.');
  if (ok(vix) && vix >= 25) watch.push('Volatilidad alta: los movimientos amplios pueden seguir hasta que el VIX ceda.');
  const stl = U.valAt(sSTL);
  if (ok(stl) && stl > 0) watch.push(`El índice de estrés financiero de la Fed de St. Louis está en ${fmt(stl, 2)}, por encima de su promedio histórico (0).`);
  const curve = U.valAt(f.T10Y2Y);
  if (ok(curve) && curve < 0) watch.push(`La curva 2s10s sigue invertida (${fmt(curve * 100, 0)} pb): históricamente antecede desaceleraciones, aunque con rezagos largos.`);
  if (ok(bw) && bw >= 1.5) watch.push('Dólar fuerte: vigila la presión sobre monedas emergentes y materias primas.');
  if (ok(ow) && abs(ow) >= 8) watch.push('Petróleo muy volátil: puede mover la inflación esperada y las cuentas de los países productores.');
  const peS = D.val && D.val.R.us && D.val.R.us.rv, pe = U.valAt(peS), pPe = peS ? U.percentile(peS, 0, 5) : null;
  if (ok(pe) && ok(pPe) && pPe >= 90) watch.push(`P/U adelantado del S&P 500 en ${fmt(pe, 1)}x, percentil ${fmt(pPe, 0)} de 5 años: poco margen ante decepciones en utilidades.`);
  const ad = X && X.I.apetito && X.I.apetito.byH.dia.delta;
  const rgw = regimeWatch(regimeOf(D.ret)); if (rgw) watch.unshift(rgw);
  if (ok(ad) && ad <= -8) watch.push(`El apetito por riesgo cayó ${fmt(abs(ad), 0)} puntos frente a ayer: deterioro rápido del sentimiento.`);

  return { scope: 'global', headline, body: bodyText, short: short.join(' '), spoken: spokenBody.filter(Boolean).join(' '), drivers: drv, watch: watch.slice(0, 3), headlines, asOf: U.dateAt(s10) };
}

// =====================================================================
// COLOMBIA
// =====================================================================
const CO_TOPICS = [
  ['Fiscal', /fiscal|d[eé]ficit|deuda|\bTES\b|Hacienda|presupuesto|calificaci|tributari|regla fiscal|subasta|canje/i],
  ['BanRep', /Banco de la Rep|BanRep|Emisor|tasas? de inter|Junta Directiva/i],
  ['Inflación', /inflaci|\bIPC\b|DANE|precios/i],
  ['Dólar', /d[oó]lar|peso colombiano|tasa de cambio|\bTRM\b|divisa/i],
  ['Petróleo', /petr[oó]leo|crudo|Ecopetrol|hidrocarbur|miner|gas natural/i],
  ['Política', /Gobierno|Congreso|president|elecci|reforma|ministr|Petro|De la Espriella/i],
  ['Crecimiento', /\bPIB\b|crecimiento|desempleo|recesi|actividad econ/i],
  ['Acciones', /acci[oó]n|bolsa|MSCI|COLCAP|BVC|Bancolombia|dividend/i]
];
export const tagCoNews = (n) => CO_TOPICS.filter(([, re]) => re.test(n.title || '')).map(([t]) => t).slice(0, 3);

export function lecturaColombia(D, S, X) {
  const f = D.fred;
  const cop = quote(D, S, 'usdcop');
  const trm = D.trm, lTrm = U.valAt(trm);
  const copD = cop && ok(cop.chg) ? cop.chg : null;
  const copW = pc(U.changeSince(trm, 7));
  const mxnD = fxDay(D, 'USD/MXN', 'DEXMXUS'), brlD = fxDay(D, 'USD/BRL', 'DEXBZUS');
  const peersD = U.avg([mxnD, brlD]);
  const mxnW = pc(U.changeSince(f.DEXMXUS, 7)), brlW = pc(U.changeSince(f.DEXBZUS, 7));
  const peersW = U.avg([mxnW, brlW]);
  const gap = ok(copD) && ok(peersD) ? copD - peersD : null;
  const sma200 = U.sma(trm, 200);
  const vsTrend = ok(lTrm) && sma200 ? (lTrm / sma200 - 1) * 100 : null;
  const copVol = U.volPercentile(trm, 0, 5);

  const sBrent = f.DCOILBRENTEU, ow = pc(U.changeSince(sBrent, 7)), lBrent = U.valAt(sBrent);
  const sEMHY = f.BAMLEMHBHYCRPIOAS, ew = bp(U.diffSince(sEMHY, 7)), lEM = bp(U.valAt(sEMHY)), pEM = U.percentile(sEMHY);
  const emFx = pc(U.changeSince(f.DTWEXEMEGS, 7));
  const fed = U.valAt(f.DFEDTARU), ust = U.valAt(f.DGS10);
  const V = D.val, sTes = V && V.R.co && V.R.co.bono, sTpm = V && V.extra && V.extra.tpm;
  const br = U.valAt(sTpm), tes = U.valAt(sTes), tesD = sTes ? U.dateAt(sTes) : null;
  const colo = eqMove(D, S, 'colo'), eem = eqMove(D, S, 'eem'), ilf = eqMove(D, S, 'ilf');

  const items = recent(D.coNews, 36);
  const top = themes(items, tagCoNews);
  const topSet = new Set(top.slice(0, 2).map((x) => x[0]));

  const drivers = [];

  // --- Peso: ¿factor local o global? ---
  if (ok(cop && cop.value)) {
    const t = [];
    if (!ok(copD) || abs(copD) < 0.15) t.push('El peso se mantiene prácticamente estable en el día.');
    if (ok(gap) && ok(copD) && abs(copD) >= 0.15) {
      const peers = `MXN y BRL ${fmtSigned(peersD, 2)}% en promedio`;
      if (gap >= 0.4) {
        t.push(`Se deprecia más que sus pares (${peers}): el movimiento es sobre todo local y suele reflejar la prima de riesgo propia (fiscal, política, flujos de portafolio).`);
        const why = [topSet.has('Fiscal') ? 'fiscales' : null, topSet.has('Política') ? 'políticos' : null].filter(Boolean);
        if (why.length) t.push(`Los titulares locales giran en torno a temas ${why.join(' y ')}, coherente con esa lectura.`);
      } else if (gap <= -0.4) {
        t.push(`Le va mejor que a sus pares (${peers}): pesan factores locales a favor, como el diferencial de tasas (carry) o flujos hacia activos colombianos.`);
      } else {
        t.push(`Se mueve en línea con sus pares (${peers}): domina el factor global, es decir, el dólar y el apetito por riesgo.`);
      }
    }
    if (ok(copW)) t.push(`En la semana, la TRM ${verbUp(copW)} ${fmt(abs(copW), 1)}%${ok(peersW) ? ` (pares ${fmtSigned(peersW, 1)}%)` : ''}.`);
    if (ok(vsTrend)) t.push(`Está ${fmt(abs(vsTrend), 1)}% ${vsTrend >= 0 ? 'por encima' : 'por debajo'} de su promedio de 200 días: el peso ${vsTrend >= 0 ? 'está más débil' : 'está más fuerte'} que su tendencia.`);
    const d = ok(copD) ? copD : 0;
    drivers.push({
      key: 'peso', move: sg(ok(copD) ? copD : copW, 0.05), tag: 'Peso', fig: ok(copD) ? `USD/COP ${fmtSigned(copD, 1)}%, a ${fmt(cop.value, 0)}` : `USD/COP en ${fmt(cop.value, 0)}`, tone: d > 0.15 ? 'neg' : d < -0.15 ? 'pos' : 'neu', when: cop.live ? 'hoy' : `al ${fmtDate(cop.asOf, 'short')}`,
      score: Math.max(ok(copD) ? abs(copD) / 0.6 : 0, ok(copW) ? abs(copW) / 1.5 : 0, ok(gap) ? abs(gap) / 0.5 : 0, 0.7),
      title: ok(copD) ? `USD/COP ${verbUp(copD)} ${fmt(abs(copD), 2)}%, a ${fmt(cop.value, 2)}` : `USD/COP en ${fmt(cop.value, 2)}`,
      text: t.join(' ')
    });
  }

  // --- Petróleo ---
  if (ok(lBrent) && ok(ow)) {
    const t = ['El crudo es la principal exportación de Colombia y una fuente clave de ingresos fiscales (vía Ecopetrol y regalías).'];
    if (ok(copW)) {
      if (ow > 1 && copW < -0.3) t.push('Su alza acompaña la apreciación del peso.');
      else if (ow < -1 && copW > 0.3) t.push('Su caída coincide con la debilidad del peso.');
      else if (ow > 1 && copW > 0.3) t.push('Aun así, el peso no se beneficia: dominan otros factores.');
      else if (ow < -1 && copW < -0.3) t.push('El peso se aprecia pese al crudo más barato: pesan más el dólar global y el carry.');
    }
    drivers.push({
      key: 'petroleo', move: sg(ow, 0.1), tag: 'Petróleo', tone: ow > 1 ? 'pos' : ow < -1 ? 'neg' : 'neu', fig: `Brent ${fmtSigned(ow, 1)}% en la semana`, when: `al ${sub(sBrent)}`,
      score: abs(ow) / 4 + 0.2,
      title: `Brent ${verbUp(ow, 'sube', 'cae')} ${fmt(abs(ow), 1)}% en la semana, a US$${fmt(lBrent, 2)}`,
      text: t.join(' ')
    });
  }

  // --- Prima de riesgo emergente ---
  if (ok(lEM) && ok(ew)) {
    const t = ['Es la mejor aproximación diaria gratuita a la prima de riesgo que paga Colombia (no hay CDS ni EMBI en las fuentes conectadas).'];
    t.push(ew > 3 ? 'Su ampliación encarece la financiación externa y suele restar demanda por TES y por el peso.'
      : ew < -3 ? 'Su compresión favorece la entrada de flujos a la deuda y a la moneda locales.' : 'Se mantiene estable.');
    if (ok(emFx) && abs(emFx) >= 0.3) t.push(`El dólar frente a emergentes ${verbUp(emFx, 'gana', 'pierde')} ${fmt(abs(emFx), 1)}% en la semana.`);
    if (ok(pEM)) t.push(`Nivel en el percentil ${fmt(pEM, 0)} de 3 años.`);
    drivers.push({
      key: 'riesgo', move: sg(ew, 1), tag: 'Riesgo EM', fig: `spread HY emergente ${fmtSigned(ew, 0)} pb`, tone: ew > 3 ? 'neg' : ew < -3 ? 'pos' : 'neu', when: `al ${sub(sEMHY)}`,
      score: Math.max(abs(ew) / 20, ok(pEM) && pEM >= 80 ? 0.7 : 0),
      title: abs(ew) >= 1 ? `Spread HY emergentes ${ew > 0 ? 'se amplía' : 'se comprime'} ${fmt(abs(ew), 0)} pb, a ${fmt(lEM, 0)} pb` : `Spread HY emergentes estable en ${fmt(lEM, 0)} pb`,
      text: t.join(' ')
    });
  }

  // --- Tasas locales y carry ---
  if (ok(br) && ok(tes)) {
    const t = [];
    if (ok(fed)) t.push(`El diferencial de política frente a la Fed (${fmt(br - fed, 2)} pp) sostiene el carry: atrae inversión de portafolio al peso, aunque encarece el crédito interno.`);
    if (ok(ust)) t.push(`El diferencial TES 10A – UST 10A es de ${fmt((tes - ust) * 100, 0)} pb: la compensación que exige el mercado por la inflación y el riesgo fiscal de Colombia frente a EE.UU.`);
    t.push(`TES: tasa cero cupón a 10 años del Banco de la República${tesD ? ` (dato del ${fmtDate(tesD, 'short')})` : ''}.`);
    drivers.push({
      key: 'tasasco', tag: 'Tasas', tone: 'neu', when: tesD ? `TES al ${fmtDate(tesD, 'short')}` : '',
      score: 0.65,
      title: `BanRep ${fmt(br, 2)}%${ok(fed) ? ` vs. Fed ${fmt(fed, 2)}%` : ''}; TES 10A ${fmt(tes, 2)}%`,
      text: t.join(' ')
    });
  }

  // --- Acciones colombianas ---
  if (ok(colo.d) || ok(colo.w)) {
    const t = [];
    if (ok(colo.w)) {
      const cmp = [ok(eem.w) ? `emergentes ${fmtSigned(eem.w, 1)}%` : null, ok(ilf.w) ? `Latinoamérica ${fmtSigned(ilf.w, 1)}%` : null].filter(Boolean);
      t.push(`En la semana ${fmtSigned(colo.w, 1)}%${cmp.length ? `, frente a ${cmp.join(' y ')}` : ''}.`);
      if (ok(ilf.w)) {
        if (colo.w - ilf.w > 1.5) t.push('Colombia supera a la región: señal de flujos o noticias locales favorables.');
        else if (colo.w - ilf.w < -1.5) t.push('Colombia rezaga a la región: pesa el ruido local.');
      }
    }
    t.push('El ETF COLO (MSCI Colombia) cotiza en dólares y concentra bancos y energía: su retorno incluye el efecto del peso.');
    drivers.push({
      key: 'accco', move: sg(ok(colo.d) ? colo.d : colo.w, 0.1), tag: 'Acciones', fig: ok(colo.d) ? `COLO ${fmtSigned(colo.d, 1)}%` : `COLO ${fmtSigned(colo.w, 1)}% en la semana`, tone: ok(colo.d) ? (colo.d > 0.3 ? 'pos' : colo.d < -0.3 ? 'neg' : 'neu') : 'neu', when: colo.src === 'pre' ? 'preapertura y semana' : colo.src === 'live' ? 'hoy y semana' : 'cierre y semana',
      score: Math.max(ok(colo.d) ? abs(colo.d) / 1 : 0, ok(colo.w) ? abs(colo.w) / 2.5 : 0, ok(colo.w) && ok(ilf.w) ? abs(colo.w - ilf.w) / 1.5 : 0),
      title: ok(colo.d) ? `COLO ${verbUp(colo.d, 'sube', 'cae')} ${fmt(abs(colo.d), 2)}% ${colo.src === 'pre' ? 'en preapertura' : colo.src === 'live' ? 'hoy' : 'en el último cierre'}` : `COLO ${fmtSigned(colo.w, 1)}% en la semana`,
      text: t.join(' ')
    });
  }

  // --- Titular ---
  let headline;
  const cd = ok(copD) ? copD : 0, ed = ok(colo.d) ? colo.d : 0;
  const A = X && X.V && X.V.apetito;
  if (!ok(cop && cop.value) && !(A && A.value != null)) headline = 'Conecta las fuentes para generar la lectura de Colombia';
  else if (cd >= 0.4 && ed <= -0.4) headline = 'Presión sobre los activos colombianos: el peso se debilita y las acciones caen';
  else if (cd <= -0.4 && ed >= 0.4) headline = 'Buen momento para los activos colombianos: el peso se fortalece y las acciones suben';
  else if (cd >= 0.4) headline = ok(gap) && gap >= 0.4 ? 'El peso se debilita por factores locales' : 'El peso se debilita en línea con la región';
  else if (cd <= -0.4) headline = ok(gap) && gap <= -0.4 ? 'El peso se fortalece más que sus pares' : 'El peso se fortalece junto con la región';
  else if (abs(ed) >= 0.8) headline = ed > 0 ? 'Acciones colombianas al alza con el peso estable' : 'Acciones colombianas a la baja con el peso estable';
  else headline = 'Jornada tranquila para los activos colombianos';

  // El peso va siempre primero; luego los demás por relevancia (hasta 5 en total).
  const peso = drivers.find((d) => d.key === 'peso');
  const rest = rank(drivers.filter((d) => d !== peso), 3, peso ? 4 : 5);
  const drv = peso ? [peso, ...rest] : rest;
  // Titulares locales (más recientes primero): uno por impulsor, con su catalizador, y hasta 3 más con algún tema.
  const pool = (items.length ? items : []).slice(0, 20).filter((n) => tagCoNews(n).length).map((n) => ({ ...n, lang: 'es', feed: 'co' }));
  const headlines = attachNews(drv, pool, tagCoNews, 3, { oil: sg(ow, 0.3) });

  // Titular con la causa: la noticia local más relevante que va en el sentido del movimiento.
  const lead = drv.find((d) => d.catalyst && d.catalyst.para && !d.catalyst.contra);
  // Tono del día para Colombia: Risk on / Risk off (acciones, peso y TES), idea 7 de la v4.
  const ro = X && X.ro;
  if (lead && ok(cop && cop.value)) {
    const tone = ro && ro.ok ? ro.label : cd >= 0.4 ? 'Peso débil' : cd <= -0.4 ? 'Peso firme' : abs(ed) >= 0.8 ? (ed > 0 ? 'Acciones colombianas al alza' : 'Acciones colombianas a la baja') : 'Jornada tranquila';
    headline = storyHeadline(tone, lead, headline);
  }

  // --- Resumen ---
  const body = [];
  const tdc = topDown(D, S, 'colombia');
  if (tdc) body.push(tdc);
  if (lead) body.push(`En lo local, el foco está en ${lead.catalyst.para}. ${lead.catalyst.mech || ''}`.trim());
  const hzLine = instSentence(X, 'de Colombia', false, valYears(S));
  const hzIdx = body.length;
  if (hzLine) body.push(hzLine);
  const short = [lead ? `En lo local, el foco está en ${shortPara(lead.catalyst.para)}. ${lead.catalyst.mech || ''}`.trim() : null, firstSentence(hzLine)].filter(Boolean);
  if (ok(lTrm) && cop && cop.live) body.push(`La TRM vigente está en ${fmt(lTrm, 2)}.`);
  const coFoco = focoSentence(X && X.V.riesgo);
  if (coFoco) body.push(coFoco);
  const bodyText = body.join(' ') + (top.length ? themeSentence(top, 'locales') : (D.coNews && D.coNews.length ? '' : ' Sin titulares locales disponibles por ahora.'));

  // --- Qué vigilar ---
  const watch = [];
  if (copVol && copVol.pct >= 80) watch.push(`La volatilidad del peso está en el percentil ${fmt(copVol.pct, 0)} de 5 años (${fmt(copVol.vol, 1)}% anualizada): pueden seguir los movimientos amplios.`);
  if (ok(tes) && ok(ust) && (tes - ust) * 100 >= 800) watch.push(`Diferencial TES–UST de ${fmt((tes - ust) * 100, 0)} pb: el mercado exige una prima alta, y los anuncios fiscales y de financiación (subastas, canjes) mueven la curva.`);
  if (ok(pEM) && pEM >= 70) watch.push('Prima de riesgo emergente elevada: Colombia es sensible a cualquier deterioro del apetito global.');
  if (ok(ow) && ow <= -5) watch.push('Caída fuerte del crudo: vigila el impacto en la TRM y en las cuentas fiscales.');
  const peC = U.valAt(V && V.R.co && V.R.co.rv);
  if (ok(peC) && peC <= 8) watch.push(`P/U del COLCAP en ${fmt(peC, 1)}x sobre las utilidades esperadas del año: el mercado local ya descuenta bastante riesgo.`);

  const spokenBody = body.slice();
  if (hzLine) spokenBody[hzIdx] = instSentence(X, 'de Colombia', true, valYears(S));
  return { scope: 'colombia', headline, body: bodyText, short: short.join(' '), spoken: spokenBody.filter(Boolean).join(' '), drivers: drv, watch: watch.slice(0, 3), headlines, asOf: U.dateAt(trm) };
}

// ---------- Titular-historia ----------
// Efecto del catalizador sobre el impulsor, según el sentido del movimiento (singular y plural).
const VERB = {
  acciones: [['impulsa a las acciones', 'impulsan a las acciones'], ['pesa sobre las acciones', 'pesan sobre las acciones']],
  tasas: [['empuja al alza las tasas', 'empujan al alza las tasas'], ['baja las tasas', 'bajan las tasas']],
  petroleo: [['encarece el petróleo', 'encarecen el petróleo'], ['abarata el petróleo', 'abaratan el petróleo']],
  dolar: [['fortalece al dólar', 'fortalecen al dólar'], ['debilita al dólar', 'debilitan al dólar']],
  vol: [['dispara la volatilidad', 'disparan la volatilidad'], ['calma la volatilidad', 'calman la volatilidad']],
  credito: [['amplía los spreads de crédito', 'amplían los spreads de crédito'], ['comprime los spreads de crédito', 'comprimen los spreads de crédito']],
  peso: [['debilita al peso', 'debilitan al peso'], ['fortalece al peso', 'fortalecen al peso']],
  accco: [['impulsa a las acciones colombianas', 'impulsan a las acciones colombianas'], ['pesa sobre las acciones colombianas', 'pesan sobre las acciones colombianas']],
  riesgo: [['eleva la prima de riesgo emergente', 'elevan la prima de riesgo emergente'], ['reduce la prima de riesgo emergente', 'reducen la prima de riesgo emergente']]
};
// La paráfrasis sin la coletilla de reacción («, recibido con…»): el verbo ya dice el efecto.
const firstSentence = (t) => (t ? (String(t).match(/^.*?(?<!\bEE\.UU|\bEE)[.!?](?=\s|$)/) || [t])[0] : '');
const shortPara = (p) => String(p || '').replace(/,\s*(recibid|bien recibid|que decepcion).*$/i, '');
const isPlural = (p) => /^(los|las|unos|unas|datos|presiones|señales|avances|dudas|tensiones|temores|expectativas|decisiones|noticias|riesgos)\b/i.test(p);
function storyHeadline(tone, lead, fallback) {
  if (!lead || !lead.catalyst || !lead.catalyst.para) return fallback;
  const para = shortPara(lead.catalyst.para);
  const v = VERB[lead.key];
  const fig = lead.key === 'acciones' && lead.catalyst.type === 'ai' && lead.figTech ? lead.figTech : lead.fig;
  if (!v || !lead.move) return `El foco está en ${para}${fig ? `; ${fig}` : ''}`;
  let verb = v[lead.move > 0 ? 0 : 1][isPlural(para) ? 1 : 0];
  if (lead.key === 'acciones' && lead.catalyst.type === 'ai') verb = verb.replace('las acciones', 'la tecnología');
  return `${cap1(para)} ${verb}${fig ? `; ${fig}` : ''}`;
}
const cap1 = (t) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

// ---------- Frases de los instrumentos ----------
const PER = { dia: 'hoy', semana: 'hoy', mes: 'hoy', ytd: 'hoy', desde: 'hoy' };
const CMP = { dia: 'frente a ayer', semana: 'frente a hace una semana', mes: 'frente a hace un mes', ytd: 'frente al cierre del año pasado', desde: 'frente a la fecha elegida' };
const THAN = { dia: 'que ayer', semana: 'que hace una semana', mes: 'que hace un mes', ytd: 'que al cierre del año pasado', desde: 'que en la fecha elegida' };
const APZ = { 'Aversión extrema': 'aversión extrema', 'Aversión al riesgo': 'aversión al riesgo', Neutral: 'zona neutral', 'Apetito por riesgo': 'apetito por riesgo', Euforia: 'euforia' };
function insight(A, T, Va) {
  const a = A && A.value, t = T && T.value, v = Va && Va.value;
  if (!ok(a)) return '';
  if (a >= 80) return 'En euforia, el mercado descuenta muy poco riesgo: es cuando más pesan las sorpresas negativas.';
  if (a < 20) return 'En aversión extrema, el estrés está entre los niveles más altos de 5 años; históricamente, esos extremos tienden a revertirse, aunque el momento es incierto.';
  if (a >= 60 && ok(v) && v >= 65) return 'Apetito alto con valoraciones exigentes: queda poco margen ante sorpresas.';
  if (a < 40 && ok(v) && v < 40) return 'Aversión con activos baratos: combinaciones así han ofrecido puntos de entrada de largo plazo, aunque el momento exacto es incierto.';
  if (a < 40 && ok(t) && t >= 60) return 'La aversión llega dentro de una tendencia todavía alcista: por ahora luce como una corrección.';
  if (a >= 60 && ok(t) && t < 40) return 'El apetito llega con la tendencia aún bajista: es un rebote que falta confirmar.';
  return '';
}
// Horizonte de cada indicador en palabras (el mismo que muestran las tarjetas).
export const HZ_TXT = { dia: 'hoy', semana: 'hoy', mes: 'hoy', ytd: 'hoy', desde: 'hoy' };
function instSentence(X, who, spoken = false, years = 5) {
  const A = X && X.V && X.V.apetito;
  if (!A || !ok(A.value)) return '';
  const h = A.horizon, hz = HZ_TXT[h] || 'hoy';
  const dl = ok(A.delta) && abs(A.delta) >= 1 ? `, ${fmt(abs(A.delta), 0)} ${abs(A.delta) >= 1.5 ? 'puntos' : 'punto'} ${A.delta > 0 ? 'más' : 'menos'} ${THAN[h]}` : `, estable ${CMP[h]}`;
  let s = `La Brújula ${who} (${hz}) marca ${fmt(A.value, 0)} de 100, ${APZ[A.zone] || A.zone.toLowerCase()}${dl}.`;
  const T = X.V.tendencia, Va = X.V.valoracion;
  const p = [];
  if (T && ok(T.value)) p.push(spoken ? `la tendencia de ${hz} es ${T.zone.toLowerCase()}` : `la tendencia (${hz}) es ${T.zone.toLowerCase()}, ${fmt(T.value, 0)} de 100`);
  if (Va && ok(Va.value)) p.push(spoken ? `la valoración de ${hz} frente a los últimos ${years} años es ${Va.zone.toLowerCase()}` : `la valoración (${hz} frente a los últimos ${years} años) es ${Va.zone.toLowerCase()}, ${fmt(Va.value, 0)} de 100`);
  if (p.length) s += ` ${p[0].charAt(0).toUpperCase()}${p[0].slice(1)}${p[1] ? `; ${p[1]}` : ''}.`;
  const ins = insight(A, T, Va);
  return ins ? `${s} ${ins}` : s;
}
// El foco de riesgo más alto del Mapa de riesgos (si supera 70).
function focoSentence(R) {
  if (!R || !R.comps) return '';
  const f = R.comps.filter((c) => ok(c.v)).sort((a, b) => b.v - a.v)[0];
  if (!f || f.v < 70) return '';
  const d = ok(f.prev) ? f.v - f.prev : null;
  return `En el Mapa de riesgos, el foco más alto es ${f.name.charAt(0).toLowerCase()}${f.name.slice(1)} (percentil ${fmt(f.v, 0)}${ok(d) && d >= 2 ? ', y subiendo' : ok(d) && d <= -2 ? ', aunque cediendo' : ''}).`;
}

// Lectura de fondo: qué dice la combinación de acciones, tasas, volatilidad y dólar (más allá de cada activo).
function regimeSentence({ eq, y, v, dol, day }) {
  if (!ok(eq) || abs(eq) < (day ? 0.4 : 0.8)) return '';
  const up = eq > 0, yUp = ok(y) && y >= 3, yDn = ok(y) && y <= -3;
  let s;
  if (up && yUp) s = 'Suben a la vez las acciones y los rendimientos: el mercado apuesta por crecimiento más que por recortes de tasas, una lectura de reflación.';
  else if (up && yDn) s = 'Las acciones suben con rendimientos a la baja: el alivio en el costo de capital es el motor, porque abarata el descuento de las utilidades futuras.';
  else if (!up && yDn) s = 'Caen las acciones y bajan los rendimientos: es una huida hacia la calidad, con los bonos como refugio.';
  else if (!up && yUp) s = 'Caen a la vez acciones y bonos: el golpe viene de las tasas o de la inflación, el escenario más difícil para los portafolios balanceados.';
  else s = up ? 'Las acciones suben sin presión de las tasas: el apetito por riesgo se apoya en factores propios de las empresas.'
    : 'Las acciones caen sin un movimiento claro de las tasas: el ajuste se concentra en el riesgo de las empresas.';
  if (ok(v) && v <= -1.5 && up) s += ' La caída del VIX confirma que los inversionistas desmontan coberturas.';
  else if (ok(v) && v >= 1.5 && !up) s += ' El alza del VIX confirma la demanda de protección.';
  if (ok(dol) && dol <= -0.3) s += ' El dólar débil amplifica el movimiento hacia emergentes y materias primas.';
  else if (ok(dol) && dol >= 0.3) s += up ? ' El dólar fuerte, en cambio, le resta oxígeno a los emergentes.' : ' El dólar fuerte agrava la presión sobre los emergentes.';
  return s;
}

// Guion para la lectura en voz alta: titular, hilo conductor, impulsores con su noticia y qué vigilar,
// enlazados con conectores para que suene como un comentario y no como una lista.
export function lecturaSpeech(L) {
  const tono = L.ro && L.ro.ok ? `Tono de hoy: ${L.ro.label.replace(/^Risk/, 'risk')}.` : '';
  const parts = [L.scope === 'colombia' ? 'El mercado hoy en Colombia.' : 'El mercado hoy.', tono, L.headline + '.', L.spoken || L.body];
  const ds = L.drivers || [];
  const CON = ['Primero', 'En segundo lugar', 'En tercer lugar', 'Además', 'También'];
  if (ds.length) parts.push('Veamos qué lo está moviendo.');
  ds.forEach((d, i) => {
    const con = ds.length > 1 && i === ds.length - 1 ? 'Por último' : CON[i] || 'Además';
    const title = d.title.toLowerCase().startsWith(d.tag.toLowerCase()) ? d.title.slice(d.tag.length).replace(/^[:\s]+/, '') : d.title;
    parts.push(`${con}, ${d.tag.toLowerCase()}: ${title}.`);
    if (d.catalyst && d.catalyst.speech) parts.push(d.catalyst.speech);
    parts.push(d.text);
  });
  if (L.watch && L.watch.length) parts.push('Para vigilar. ' + L.watch.join(' '));
  return parts.filter(Boolean).join(' ');
}

