// Catalizadores: clasifica un titular (en inglés o en español) por tipo de evento, dirección y protagonista,
// y redacta en español la conexión causal entre esa noticia y el impulsor de mercado al que se asocia.
// Son reglas explícitas (sin modelos de lenguaje): si el titular no encaja en ningún tipo, no se inventa nada.

const UP = /\b(soar|soars|soared|surge|surges|surged|jump|jumps|jumped|rall(?:y|ies|ied)|gain|gains|gained|climb|climbs|climbed|rise|rises|rose|rebound|rebounds|rebounded|lift|lifts|lifted|boost|boosts|record high|beat|beats|tops|upbeat|advance|advances|advanced|recover|recovers|recovered|sube|suben|subi[oó]|salta|saltan|repunta|repuntan|avanza|avanzan|dispara|disparan|se dispara|r[eé]cord|rebota|rebotan|gana|ganan|escala|escalan)\b/i;
const DOWN = /\b(fall|falls|fell|tumble|tumbles|tumbled|slide|slides|slid|slip|slips|slipped|drop|drops|dropped|plunge|plunges|plunged|sink|sinks|sank|slump|slumps|decline|declines|declined|ease|eases|eased|dip|dips|dipped|retreat|retreats|retreated|weigh|weighs|weighing|miss|misses|missed|disappoint\w*|sell-?off|rout|cae|caen|cay[oó]|baja|bajan|retrocede|retroceden|desploma|desploman|se hunde|pierde|pierden|decepciona\w*|desplome)\b/i;

const MEGA = ['Nvidia', 'Apple', 'Microsoft', 'Alphabet', 'Google', 'Amazon', 'Meta', 'Tesla', 'Broadcom'];
const AI_MEGA = new Set(['Nvidia', 'Microsoft', 'Alphabet', 'Google', 'Amazon', 'Meta', 'Broadcom']);
const COMPANIES = [...MEGA, 'OpenAI', 'Anthropic', 'AMD', 'Intel', 'TSMC', 'Netflix', 'Oracle', 'Salesforce', 'Palantir', 'SpaceX', 'JPMorgan',
  'Goldman Sachs', 'Morgan Stanley', 'Berkshire', 'Walmart', 'Boeing', 'Exxon', 'Chevron', 'Aramco', 'Shell', 'Alibaba', 'Tencent', 'BYD',
  'Ecopetrol', 'Bancolombia', 'Grupo Aval', 'Davivienda', 'Grupo Argos', 'Grupo Sura', 'ISA', 'Celsia', 'Nutresa', 'Canacol'];
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const COMP_RE = COMPANIES.map((c) => [c, new RegExp(`\\b${reEsc(c)}\\b`, 'i')]);

// Dirección del titular: el primer verbo de movimiento que aparece (suele ser el del sujeto principal).
function direction(t) {
  const u = t.search(UP), d = t.search(DOWN);
  if (u < 0 && d < 0) return 0;
  if (u < 0) return -1;
  if (d < 0) return 1;
  return u < d ? 1 : -1;
}
// Dirección de un sujeto concreto (petróleo, oro, cripto, inflación, empleo, dólar): se lee el verbo de la cláusula donde aparece el sujeto,
// no el primero del titular. «Stocks rise as oil falls» → el petróleo cae. También «lower oil», «crudo más barato».
const SUBJ = {
  oil: /\b(oil|crude|brent|wti|petr[oó]leo|crudo)\b/i,
  gold: /\b(gold|oro)\b/i,
  crypto: /\b(bitcoin|crypto\w*|cripto\w*|ether)\b/i,
  inflation: /\b(inflation|cpi|pce|ppi|prices|inflaci[oó]n|ipc|precios)\b/i,
  jobs: /\b(payrolls?|jobs?|employment|hiring|gdp|growth|economy|retail sales|pmi|empleo|pib|crecimiento|econom[ií]a|unemployment|jobless|claims|desempleo|recession|recesi[oó]n|layoffs|despidos)\b/i,
  dollar: /\b(dollar|greenback|dxy|d[oó]lar)\b/i
};
// Verbos propios de cada tema: [sube / más fuerte, baja / más débil].
const XV = {
  inflation: [/\b(hotter|hot|heats? up|accelerat\w*|sticky|stubborn|firmer|above (forecasts|expectations)|se acelera|aceler\w*|por encima)\b/i,
    /\b(cool|cools|cooled|cooling|slow|slows|slowed|slowing|moderat\w*|softer|tame|tamer|below (forecasts|expectations)|se modera|desaceler\w*|por debajo)\b/i],
  jobs: [/\b(beats?|tops|strong|stronger|robust|solid|blowout|resilient|fuerte|s[oó]lid[oa]|supera)\b/i,
    /\b(miss|misses|missed|weak|weaker|slow|slows|slowed|slowing|contract\w*|shrink\w*|disappoint\w*|cool|cools|cooling|d[eé]bil|se contrae|decepcion\w*)\b/i],
  dollar: [/\b(strengthens|strengthened|firms|firmed|se fortalece|se aprecia)\b/i, /\b(weakens|weakened|softens|softened|se debilita|se deprecia)\b/i]
};
// En empleo y actividad, que suban el desempleo, los despidos o la recesión es una mala señal: se invierte.
const JOBS_INV = /^(unemployment|jobless|claims|desempleo|recession|recesi[oó]n|layoffs|despidos)$/i;
// «El peso se fortalece frente al dólar»: el verbo es de la otra moneda; el dólar va al revés.
const VS_DOLLAR = /(frente al|contra el|ante el|against the|versus the|vs\.?)\s+(d[oó]lar|dollar|greenback)/i;
const UP_X = /\b(higher|edges? up|firm|firms|firmed|grow|grows|grew|growing|mount|mounts|mounting|intensif\w*|al alza|en alza|crece|crecen|aumenta|aumentan)\b/i;
const DOWN_X = /\b(lower|edges? down|softer|weaker|a la baja|en baja|cede|ceden|cedi[oó])\b/i;
const ADJ_UP = /\b(higher|rising|pricier|surging|soaring)\s+(oil|crude|brent|gold|bitcoin)\b|\b(petr[oó]leo|crudo|oro)\s+m[aá]s\s+caro\b/i;
const ADJ_DOWN = /\b(lower|falling|cheaper|sliding|slumping|weaker)\s+(oil|crude|brent|gold|bitcoin)\b|\b(petr[oó]leo|crudo|oro)\s+m[aá]s\s+barato\b/i;
const CLAUSE = /\s(?:as|after|while|but|amid|despite|though|although|whereas|tras|mientras|pese a|aunque|en medio de)\s|[,;:]\s|\s[-–—]\s/i;
function clauseDir(t, xv) {
  const u = Math.min(...[t.search(UP), t.search(UP_X), xv ? t.search(xv[0]) : -1].filter((i) => i >= 0), Infinity);
  const d = Math.min(...[t.search(DOWN), t.search(DOWN_X), xv ? t.search(xv[1]) : -1].filter((i) => i >= 0), Infinity);
  if (u === Infinity && d === Infinity) return 0;
  return u < d ? 1 : -1;
}
export function subjectDir(t, type) {
  const re = SUBJ[type];
  if (!re || !re.test(t)) return null;
  if (type === 'oil' || type === 'gold' || type === 'crypto') {
    if (ADJ_DOWN.test(t)) return -1;
    if (ADJ_UP.test(t)) return 1;
  }
  const parts = t.split(CLAUSE).filter(Boolean);
  const cl = parts.find((p) => re.test(p)) || t;
  let d = clauseDir(cl, XV[type]);
  if (type === 'jobs') { const m = cl.match(re); if (m && JOBS_INV.test(m[1])) d = -d; }
  if (type === 'dollar' && VS_DOLLAR.test(cl)) d = -d;
  return d;
}
function person(t) {
  const m = t.match(/(?:reinstat\w*|restituye a|restituy[oó] a|names?|named|appoints?|appointed|nombra a|nombr[oó] a|designa a)\s+([A-ZÁÉÍÓÚ][\wáéíóúñ'-]+(?:\s+[A-ZÁÉÍÓÚ][\wáéíóúñ'-]+){0,2})/);
  if (!m) return null;
  const p = m[1].replace(/\s+(as|como)$/i, '');
  return /^(CEO|Chief|Director)/i.test(p) ? null : p;
}

// Tipos de evento y sus palabras clave (inglés y español).
const RX = {
  ceo: /\b(ceo|chief executive|director ejecutivo|consejero delegado|presidente ejecutivo)\b|reinstat\w*|restitu\w*/i,
  banrep: /Banco de la Rep|BanRep|\bEmisor\b|Junta Directiva/i,
  fiscal: /\bfiscal|d[eé]ficit|\bdeuda\b|\bTES\b|Hacienda|presupuesto|calificaci|regla fiscal|subasta|canje/i,
  ecopetrol: /Ecopetrol/i,
  politica: /\b(Gobierno|Congreso|elecci\w*|reforma|ministr\w*|Petro)\b/,
  earnings: /\b(earnings|results|quarterly|profit|revenue|guidance|beats?|resultados|utilidades|ganancias|ingresos trimestrales)\b/i,
  fed: /\b(fed|fomc|powell|federal reserve|reserva federal|rate[- ]cuts?|rate[- ]hikes?|recortes? de tasas|alzas? de tasas)\b/i,
  inflation: /\b(inflation|cpi|pce|inflaci[oó]n|ipc|dane)\b/i,
  jobs: /\b(jobs|payrolls|employment|unemployment|jobless|gdp|recession|empleo|desempleo|pib|recesi[oó]n)\b/i,
  oil: /\b(oil|crude|opec\+?|brent|wti|petr[oó]leo|crudo|opep)\b/i,
  geo: /\b(tariffs?|trade talks|trade deal|trade war|aranceles?|guerra comercial|war|guerra|ceasefire|alto el fuego|sanctions?|sanciones|diplomat\w*|diplom[aá]tic\w*|peace|paz|iran|israel|russia|rusia|ukraine|ucrania|middle east|medio oriente)\b/i,
  ai: /\b(ai|a\.i\.|ia|artificial intelligence|inteligencia artificial|chips?|semiconductor\w*|nvidia|tech stocks|tecnol[oó]gicas)\b/i,
  china: /\b(china|chinese|beijing|pboc|yuan|chin[oa]s?)\b/i,
  deal: /\b(merger|acquisition|acquires?|acquired|to buy|takeover|combine|fusi[oó]n|adquisici[oó]n|adquiere)\b/i,
  dollar: /\b(dollar|d[oó]lar)\b/i,
  gold: /\b(gold|oro)\b/i,
  crypto: /\b(bitcoin|crypto\w*|cripto\w*|ether)\b/i
};
const LOCAL = new Set(['banrep', 'fiscal', 'ecopetrol', 'politica']);
// Tipo preferido según el impulsor al que se asocia la noticia (si el titular toca varios temas).
const PREF = {
  tasas: ['fed', 'inflation', 'jobs'], dolar: ['dollar', 'fed', 'geo'], petroleo: ['oil', 'geo'], credito: ['earnings', 'fed', 'jobs', 'deal'],
  vol: ['geo', 'ai', 'fed', 'china', 'earnings'], acciones: ['ceo', 'earnings', 'ai', 'deal', 'geo', 'china', 'fed'],
  peso: ['dollar', 'fiscal', 'politica', 'banrep', 'oil'], riesgo: ['fiscal', 'politica', 'jobs'], tasasco: ['banrep', 'inflation', 'fiscal'], accco: ['ecopetrol', 'earnings', 'oil', 'politica']
};

export function classify(n, key = '') {
  const t = String((n && n.title) || '');
  if (!t) return null;
  const local = n.feed === 'co' || (n.lang === 'es' && /colombia|bogot|peso colombiano|\bTRM\b|BanRep|Banco de la Rep|Hacienda|\bTES\b|Ecopetrol|DANE/i.test(t));
  const hits = Object.entries(RX).map(([k, re]) => [k, t.search(re)]).filter(([k, i]) => i >= 0 && (local || !LOCAL.has(k) || k === 'ecopetrol'));
  const entity = (COMP_RE.find(([, re]) => re.test(t)) || [])[0] || null;
  const c = { t, dir: direction(t), entity, mega: MEGA.includes(entity), aiMega: AI_MEGA.has(entity), src: n.source || '', lang: n.lang || (/[áéíóúñ¿¡]/.test(t) ? 'es' : 'en'), local, type: null };
  if (!hits.length) return c;
  const has = (k) => hits.some(([h]) => h === k);
  // Un cambio de CEO es el hecho más específico; luego el tema preferido del impulsor; si no, el que aparece primero.
  let type = has('ceo') ? 'ceo' : null;
  if (!type) type = (PREF[key] || []).find(has) || null;
  if (!type) type = hits.slice().sort((a, b) => a[1] - b[1])[0][0];
  if (type === 'earnings' && !entity && !/\b(earnings|results|resultados)\b/i.test(t)) type = hits.filter(([h]) => h !== 'earnings').sort((a, b) => a[1] - b[1]).map(([h]) => h)[0] || null;
  c.type = type;
  switch (type) {
    case 'ceo':
      c.sub = /reinstat|returns? (as|to)|back as|regres|restitu|vuelve/i.test(t) ? 'return' : /resign|steps? down|ousted|fired|depart|exit|renunci|dimit|destitu|salida/i.test(t) ? 'exit' : /names?\b|named|appoint|nombra|designa|new ceo|nuevo/i.test(t) ? 'new' : '';
      c.person = person(t);
      break;
    case 'fed': {
      const dovS = /(pare|pares|trim|trims|reduc\w*|scale back|recort\w*|bajan?)\b.{0,40}\b(hike|hikes|alza|alzas|subidas?)\b/i.test(t);
      const hawS = /(pare|trim|reduc\w*|scale back|fade|fades|recort\w*|se diluy\w*)\b.{0,40}\b(cut|cuts|recortes?)\b/i.test(t);
      const dovW = /\b(dovish|easing|cut hopes|bets on cuts|apuestas de recorte|more (rate )?cuts|deeper cuts|faster cuts)\b/i.test(t);
      const hawW = /\b(hawkish|higher for longer|patience|paciencia|no rush|sin prisa|rate hikes?|alzas? de tasas|fewer (rate )?cuts|push(es|ed)? back)\b/i.test(t);
      // Hechos: la Fed recorta o sube (no «no tiene prisa por recortar»); apuestas de recorte que suben o se diluyen.
      const cutAct = /(?<!to )\b(cuts|cut|lowers|lowered|slashes|slashed)\s+(interest\s+)?rates\b|\brecort(a|[oó])\s+(las\s+)?tasas\b|\bbaj(a|[oó])\s+(las\s+)?tasas\b/i.test(t);
      const hikeAct = /(?<!to )\b(hikes|hiked|raises|raised)\s+(interest\s+)?rates\b|\bsub(e|i[oó])\s+(las\s+)?tasas\b/i.test(t);
      const bets = t.match(/\b(rate[- ]cut (bets|odds|hopes|expectations)|bets on (a )?(rate )?cuts?|odds of (a )?(rate )?cuts?|apuestas de recortes?)\b.{0,30}\b(rise|rises|rose|jump|jumps|jumped|grow|grows|increase|increases|surge|surges|build|builds|suben|aumentan|fade|fades|faded|dim|dims|recede|recedes|pared|cool|cools|fall|falls|drop|drops|se diluyen|caen|bajan)\b/i);
      const betDir = bets ? (/(rise|rose|jump|grow|increase|surge|build|suben|aumentan)/i.test(bets[0].split(/\s+/).slice(-1)[0]) ? -1 : 1) : 0;
      c.fedAct = cutAct && !hikeAct ? 'cut' : hikeAct && !cutAct ? 'hike' : '';
      c.cutTalk = /\bcuts?\b|recort/i.test(t);
      c.stance = cutAct && !hikeAct ? -1 : hikeAct && !cutAct ? 1 : betDir ? betDir
        : dovS && !hawS ? -1 : hawS && !dovS ? 1 : dovW && !hawW ? -1 : hawW && !dovW ? 1 : 0;
      break;
    }
    case 'inflation': { c.local = local; const sd = subjectDir(t, 'inflation'); if (sd != null) c.dir = sd; break; }
    case 'jobs': { const sd = subjectDir(t, 'jobs'); if (sd != null) c.dir = sd; break; }
    case 'oil':
      { const sd = subjectDir(t, 'oil'); if (sd != null) c.dir = sd; }
      c.sub = /diplomat|diplom|ceasefire|alto el fuego|peace|\bpaz\b|truce|tregua|acuerdo/i.test(t) ? 'diplo'
        : /supply|oferta|middle east|medio oriente|iran|strait|hormuz|ormuz|sanction|sanci[oó]n|attack|ataque/i.test(t) ? 'supply'
          : /opec|opep/i.test(t) ? 'opec' : /demand|demanda/i.test(t) ? 'demand' : '';
      c.me = /middle east|medio oriente|iran|israel|hormuz|ormuz/i.test(t);
      if (c.sub === 'demand') c.demand = /weak|soft|slow|sluggish|fears?|worr\w*|d[eé]bil|floja|dudas|temor\w*|menor/i.test(t) ? -1 : /strong|robust|firm|fuerte|s[oó]lida|mayor/i.test(t) ? 1 : 0;
      break;
    case 'gold': case 'crypto':
      { const sd = subjectDir(t, type); if (sd != null) c.dir = sd; }
      break;
    case 'geo':
      c.sub = /tariff|arancel|trade/i.test(t) ? (/talks|resume|deal|agreement|negociaci|acuerdo|tregua|truce|pause/i.test(t) ? 'tradeTalks' : 'tariffs')
        : /ceasefire|alto el fuego|peace|\bpaz\b|diplomat|diplom|truce|tregua/i.test(t) ? 'diplo' : 'war';
      break;
    case 'ai': c.sub = /bubble|burbuja|fears?|temor|doubts?|dudas/i.test(t) ? 'bubble' : /chips?|semiconductor/i.test(t) ? 'chips' : /tech stocks|tecnol[oó]gicas/i.test(t) ? 'tech' : ''; break;
    case 'china': c.sub = /stimulus|est[ií]mulo/i.test(t) ? 'stimulus' : /property|inmobiliari|housing|vivienda/i.test(t) ? 'property' : ''; break;
    case 'fiscal': c.sub = /subasta|\bTES\b|canje/i.test(t) ? 'tes' : /calificaci/i.test(t) ? 'rating' : 'deficit'; break;
    case 'dollar': { c.local = local; const sd = subjectDir(t, 'dollar'); if (sd != null) c.dir = sd; break; }
    default: break;
  }
  return c;
}

// Paráfrasis en español del evento (sirve igual para titulares en inglés).
export function paraphrase(c) {
  if (!c || !c.type) return null;
  const E = c.entity, P = c.person, d = c.dir;
  switch (c.type) {
    case 'ceo': {
      const base = c.sub === 'return' ? (P ? `el regreso de ${P} como CEO de ${E || 'la compañía'}` : `el regreso del CEO de ${E || 'una gran compañía'}`)
        : c.sub === 'exit' ? (P ? `la salida de ${P} de la dirección de ${E || 'la compañía'}` : `la salida del CEO de ${E || 'una gran compañía'}`)
          : c.sub === 'new' ? (P ? `el nombramiento de ${P} como CEO de ${E || 'la compañía'}` : `el cambio de CEO en ${E || 'una gran compañía'}`)
            : `los cambios en la dirección de ${E || 'una gran compañía'}`;
      return base + (d > 0 ? ', recibido con fuertes alzas' : d < 0 ? ', recibido con ventas' : '');
    }
    case 'earnings': return `los resultados de ${E || 'las empresas'}${d > 0 ? ', bien recibidos por el mercado' : d < 0 ? ', que decepcionan al mercado' : ''}`;
    case 'fed': return c.fedAct === 'cut' ? 'el recorte de tasas de la Fed' : c.fedAct === 'hike' ? 'el alza de tasas de la Fed'
      : c.stance < 0 ? (c.cutTalk ? 'las mayores expectativas de recortes de tasas de la Fed' : 'la menor probabilidad de nuevas alzas de tasas de la Fed')
        : c.stance > 0 ? 'las señales de que la Fed no tiene prisa por recortar las tasas' : 'las señales de la Reserva Federal';
    case 'inflation': return c.local ? 'el dato de inflación en Colombia' : d > 0 ? 'presiones inflacionarias en los datos recientes' : d < 0 ? 'señales de una inflación más moderada' : 'los datos de inflación';
    case 'jobs': return d > 0 ? 'datos de empleo y actividad más fuertes' : d < 0 ? 'datos de empleo y actividad más débiles' : 'los datos de empleo y actividad';
    case 'oil': {
      const od = oilDir(c);
      return c.sub === 'diplo' ? `avances diplomáticos${c.me ? ' en Medio Oriente' : ''} que reducen la prima de riesgo del crudo`
        : c.sub === 'supply' ? `los riesgos de oferta de crudo${c.me ? ' en Medio Oriente' : ''}`
          : c.sub === 'opec' ? 'las decisiones de producción de la OPEP+'
            : c.sub === 'demand' ? ((c.demand || od) < 0 ? 'las dudas sobre la demanda de crudo' : (c.demand || od) > 0 ? 'una demanda de crudo más firme' : 'las perspectivas de demanda de crudo')
              : od > 0 ? 'el alza del petróleo' : od < 0 ? 'la caída del petróleo' : 'las noticias del mercado petrolero';
    }
    case 'geo': return c.sub === 'tradeTalks' ? 'la reanudación de las negociaciones comerciales y de aranceles'
      : c.sub === 'tariffs' ? 'las tensiones comerciales por aranceles'
        : c.sub === 'diplo' ? 'los avances diplomáticos en los focos de conflicto' : 'la escalada geopolítica';
    case 'ai': return c.sub === 'bubble' ? 'los temores sobre una burbuja en inteligencia artificial'
      : c.sub === 'chips' ? (d < 0 ? 'la presión sobre los fabricantes de chips' : 'el impulso de los fabricantes de chips')
        : c.sub === 'tech' ? (d > 0 ? 'el rebote de las acciones tecnológicas' : d < 0 ? 'la corrección de las acciones tecnológicas' : 'el comportamiento de las tecnológicas')
          : c.aiMega ? `las noticias de ${E} en inteligencia artificial` : null;
    case 'deal': return `una gran operación corporativa${E ? ` que involucra a ${E}` : ''}`;
    case 'china': return c.sub === 'stimulus' ? 'las expectativas de estímulos en China' : c.sub === 'property' ? 'la debilidad del sector inmobiliario chino'
      : d < 0 ? 'datos débiles en China' : d > 0 ? 'noticias favorables desde China' : 'las noticias desde China';
    case 'dollar': return c.local ? 'la dinámica del dólar en el mercado local' : d > 0 ? 'el fortalecimiento del dólar' : d < 0 ? 'el debilitamiento del dólar' : 'el comportamiento del dólar';
    case 'gold': return 'la demanda de oro como refugio';
    case 'crypto': return 'el mercado de criptomonedas';
    case 'banrep': return 'las decisiones y el tono del Banco de la República';
    case 'fiscal': return c.sub === 'tes' ? 'la financiación del Gobierno (subastas y canjes de TES)' : c.sub === 'rating' ? 'las calificaciones de riesgo de Colombia' : 'el frente fiscal (déficit y deuda)';
    case 'ecopetrol': return 'Ecopetrol y el precio del crudo';
    case 'politica': return 'la coyuntura política';
    default: return null;
  }
}

// Dirección efectiva del petróleo: la del mercado (Brent) si se conoce; si no, la que implica el titular.
function oilDir(c) {
  if (c.mktOil) return c.mktOil;
  if (c.sub === 'diplo') return -1;
  if (c.sub === 'supply') return 1;
  if (c.sub === 'demand' && c.demand) return c.demand;
  return c.dir || 0;
}
// Dirección "de riesgo" del titular: +1 favorece activos de riesgo, −1 los castiga, 0 neutral o desconocido.
function riskSign(c) {
  switch (c.type) {
    case 'fed': return -c.stance;
    case 'geo': return c.sub === 'tradeTalks' || c.sub === 'diplo' ? 1 : -1;
    case 'ai': return c.sub === 'bubble' ? -1 : c.dir;
    case 'china': return c.sub === 'stimulus' ? 1 : c.sub === 'property' ? -1 : c.dir;
    case 'ceo': case 'earnings': case 'deal': case 'jobs': return c.dir;
    case 'inflation': return -c.dir;
    default: return c.dir;
  }
}

// Mecanismo: por qué ese tipo de noticia mueve al impulsor (tasas, dólar, acciones, crédito...).
function mechanism(c, key, move = 0) {
  const E = c.entity, rs = riskSign(c);
  switch (c.type) {
    case 'ceo': return c.mega
      ? `Por el peso de ${E} en los índices${c.aiMega ? ' y su papel central en la inteligencia artificial' : ''}, ${rs >= 0 ? 'despejar la incertidumbre sobre su liderazgo arrastra a toda la tecnología y al índice amplio' : 'la incertidumbre sobre su liderazgo se contagia a la tecnología y al índice amplio'}.`
      : 'Un cambio en la cúpula de una empresa grande mueve su acción y la de su sector, sobre todo si despeja o crea incertidumbre sobre su estrategia.';
    case 'earnings': return `Las utilidades son el ancla de las valoraciones: ${rs >= 0 ? 'cuando sorprenden, validan múltiplos exigentes' : 'cuando decepcionan, los comprimen'}${c.mega ? `, y por el peso de ${E} en el índice el efecto llega al mercado entero` : ''}.`;
    case 'fed': return key === 'tasas'
      ? `Las expectativas sobre la Fed fijan el tramo corto de la curva y, a través de él, el costo de capital: ${c.stance < 0 ? 'una Fed más dispuesta a recortar alivia los rendimientos y sostiene las valoraciones' : c.stance > 0 ? 'una Fed sin prisa por recortar mantiene altos los rendimientos y presiona las valoraciones' : 'cualquier cambio en la senda esperada se transmite a bonos, dólar y acciones'}.`
      : `La senda esperada de la Fed define el costo de capital: ${c.stance < 0 ? 'una Fed más dispuesta a recortar abarata el descuento de las utilidades futuras y favorece al riesgo' : c.stance > 0 ? 'tasas altas por más tiempo encarecen el descuento de las utilidades y fortalecen el dólar' : 'por eso cada señal de sus miembros mueve a todos los activos'}.`;
    case 'inflation': {
      const d = c.dir || 0;
      if (c.local) return d > 0 ? 'Una inflación más alta reduce el espacio del Banco de la República para recortar tasas, y presiona la curva de TES.'
        : d < 0 ? 'Una inflación más moderada abre espacio para que el Banco de la República recorte tasas, y alivia la curva de TES.'
          : 'La inflación local define el espacio del Banco de la República para recortar tasas, y con ello el carry y la curva de TES.';
      if (!d) return 'La inflación define cuánto puede recortar la Fed: datos altos empujan los rendimientos y el dólar; datos bajos los alivian.';
      const base = d > 0 ? 'Una inflación más alta aleja los recortes de la Fed' : 'Una inflación más moderada abre espacio para que la Fed recorte';
      if (key === 'acciones' || key === 'vol' || key === 'credito') return `${base}${d > 0 ? ', y eso presiona las valoraciones' : ', y eso sostiene las valoraciones'}.`;
      return `${base}: ${d > 0 ? 'empuja' : 'alivia'} los rendimientos y el dólar.`;
    }
    case 'jobs': {
      // Datos fuertes o débiles pueden leerse de dos maneras; se usa la que coincide con la reacción del mercado.
      const d = c.dir || 0;
      if (!d) return 'Un mercado laboral fuerte sostiene las utilidades pero aleja los recortes de tasas; uno débil acerca los recortes pero alimenta los temores de recesión.';
      if (key === 'tasas') return d > 0 ? 'Datos fuertes alejan los recortes de tasas de la Fed y empujan los rendimientos.' : 'Datos débiles acercan los recortes de tasas de la Fed y alivian los rendimientos.';
      if ((key === 'acciones' || key === 'vol' || key === 'credito') && move) {
        const riskOn = key === 'acciones' ? move > 0 : move < 0;
        return d > 0
          ? (riskOn ? 'Datos fuertes sostienen las expectativas de utilidades.' : 'Datos fuertes alejan los recortes de tasas, y eso pesa sobre las valoraciones.')
          : (riskOn ? 'Datos débiles acercan los recortes de tasas, y el mercado lo toma como alivio.' : 'Datos débiles alimentan los temores de recesión.');
      }
      return d > 0 ? 'Un mercado laboral fuerte sostiene las utilidades, aunque aleja los recortes de tasas.' : 'Un mercado laboral débil acerca los recortes de tasas, aunque alimenta los temores de recesión.';
    }
    case 'oil': {
      // El texto sigue la dirección efectiva del crudo (la del Brent si se conoce) y se adapta al impulsor que explica.
      const d = oilDir(c);
      if (!d) return c.sub === 'opec' && key === 'petroleo' ? 'La OPEP+ administra la oferta marginal: sus decisiones fijan el piso o el techo del precio a corto plazo.' : '';
      const why = c.sub === 'diplo' ? 'Menos riesgo de interrupciones recorta la prima geopolítica del crudo'
        : c.sub === 'supply' ? 'Los riesgos de oferta agregan una prima geopolítica al crudo'
          : c.sub === 'opec' ? (d > 0 ? 'Los recortes o la disciplina de la OPEP+ encarecen el crudo' : 'Más oferta de la OPEP+ abarata el crudo')
            : c.sub === 'demand' ? (d > 0 ? 'Una demanda más firme encarece el crudo' : 'Las dudas sobre la demanda abaratan el crudo')
              : d > 0 ? 'Un crudo más caro' : 'Un crudo más barato';
      const v = /crudo$/.test(why) ? ', lo que' : '';
      switch (key) {
        case 'vol': case 'acciones': case 'credito':
          return d < 0
            ? `${why}${v ? `${v} alivia` : ' alivia'} la inflación esperada y la presión sobre las tasas, y con ello la tensión del mercado.`
            : `${why}${v ? `${v} eleva` : ' eleva'} la inflación esperada y la presión sobre las tasas, y resta apoyo al mercado.`;
        case 'tasas': case 'tasasco':
          return `${why}${v ? `${v} ${d > 0 ? 'empuja' : 'alivia'}` : d > 0 ? ' empuja' : ' alivia'} la inflación esperada, que se traslada a los rendimientos de los bonos.`;
        case 'peso': case 'accco':
          return `${why}${v ? `${v} significa` : ' significa'} ${d > 0 ? 'más' : 'menos'} divisas e ingresos fiscales para Colombia: ${d > 0 ? 'apoya' : 'pesa sobre'} el peso y Ecopetrol.`;
        default: {
          const co = c.local ? ` Para Colombia, eso significa ${d > 0 ? 'más' : 'menos'} divisas e ingresos fiscales.` : '';
          return (d > 0
            ? `${why}${v ? `${v} se traslada` : ' se traslada'} a la inflación esperada y a las tasas, y mejora los ingresos de los países productores.`
            : `${why}${v ? `${v} alivia` : ' alivia'} la inflación esperada${c.sub === 'demand' ? ', pero anticipa menor crecimiento' : c.sub ? '' : '; si refleja demanda débil, también anticipa menor crecimiento'}.`) + co;
        }
      }
    }
    case 'geo': return c.sub === 'tradeTalks' ? 'Avances en lo comercial reducen la incertidumbre sobre costos y cadenas de suministro, lo que baja la demanda de cobertura.'
      : c.sub === 'tariffs' ? 'Los aranceles elevan costos y precios y amenazan el comercio y las utilidades: el mercado exige más prima de riesgo.'
        : c.sub === 'diplo' ? 'Los avances diplomáticos reducen la prima de riesgo: baja la demanda de refugio (dólar, bonos y oro).'
          : 'La escalada eleva la aversión al riesgo: sube la demanda de refugio (dólar, bonos y oro) y la volatilidad.';
    case 'ai': return c.sub === 'bubble'
      ? 'La IA concentra buena parte de las utilidades esperadas y del peso de los índices: las dudas sobre su rentabilidad se trasladan a todo el mercado.'
      : c.sub === 'tech' ? `La tecnología es una porción muy grande del S&P 500 y del Nasdaq: ${c.dir >= 0 ? 'cuando rebota, arrastra al índice amplio' : 'cuando corrige, arrastra al índice amplio'}.`
        : 'La inversión en IA es hoy el principal motor de utilidades de la tecnología, que a su vez pesa mucho en los índices.';
    case 'deal': return 'Las grandes fusiones reflejan confianza de las empresas y apetito por riesgo, y suelen revalorizar a su sector.';
    case 'china': return 'China es el mayor comprador de materias primas y el motor de Asia: su debilidad golpea a emergentes y exportadores de commodities, y sus estímulos los impulsan.';
    case 'dollar': return c.local ? 'El precio del dólar en Colombia combina el dólar global con los flujos locales (portafolio, petróleo y remesas).'
      : 'El dólar es el precio que fija las condiciones financieras globales: fuerte, las endurece para emergentes y materias primas; débil, las alivia.';
    case 'gold': return 'El oro gana como refugio cuando caen las tasas reales esperadas o sube la incertidumbre.';
    case 'crypto': return 'Las criptomonedas funcionan como termómetro del apetito especulativo.';
    case 'banrep': return 'La tasa de BanRep define el carry frente a la Fed, que atrae flujos al peso y a los TES, y el costo del crédito interno.';
    case 'fiscal': return 'El frente fiscal define la prima de riesgo de Colombia: más déficit o necesidades de financiación presionan los TES y el peso; una buena demanda por la deuda los alivia.';
    case 'ecopetrol': return 'Ecopetrol pesa en el COLCAP y en las cuentas fiscales: el precio del crudo se transmite a ambos.';
    case 'politica': return 'La incertidumbre política se traslada a la prima de riesgo, a los TES y al peso.';
    default: return '';
  }
}

// Sentido esperado del impulsor según la noticia (+1 sube, −1 baja), para revisar coherencia con el dato.
function expectedMove(c, key) {
  const rs = riskSign(c);
  if (c.type === 'jobs') return key === 'tasas' ? c.dir || 0 : 0; // en acciones y volatilidad, ambas lecturas son posibles
  if (c.type === 'inflation') {
    const d = c.dir || 0;
    if (c.local) return key === 'tasasco' ? d : 0;
    return key === 'tasas' ? d : key === 'acciones' ? -d : key === 'vol' ? d : 0;
  }
  if (c.type === 'oil') {
    const d = oilDir(c);
    switch (key) {
      case 'petroleo': case 'vol': case 'credito': case 'tasas': case 'tasasco': case 'accco': return d;
      case 'acciones': return -d;
      case 'peso': return -d; // USD/COP: crudo más caro → peso más fuerte → USD/COP baja
      default: return 0;
    }
  }
  switch (key) {
    case 'acciones': case 'accco': return ['ceo', 'earnings', 'ai', 'deal', 'geo', 'china', 'fed', 'jobs'].includes(c.type) ? rs : 0;
    case 'tasas': return c.type === 'fed' ? c.stance : c.type === 'inflation' && !c.local ? c.dir : 0;
    case 'petroleo': return c.type === 'oil' ? (c.sub === 'diplo' ? -1 : c.sub === 'supply' ? 1 : c.dir) : 0;
    case 'dolar': return c.type === 'dollar' && !c.local ? c.dir : 0;
    case 'vol': return rs ? -rs : 0;
    case 'credito': return rs ? -rs : 0;
    case 'peso': return c.type === 'dollar' && c.local ? c.dir : 0;
    default: return 0;
  }
}

// Texto del catalizador para un impulsor: escrito (pantalla) y hablado (con el titular si está en español).
// mkt: movimientos observados del mercado ({ oil: +1/−1/0 } = Brent del período que se está leyendo).
export function catalyst(n, key, move, mkt = {}) {
  const c = classify(n, key);
  if (!c) return null;
  if (c.type === 'oil' && mkt.oil) {
    // Si el titular cuenta lo contrario de lo que hizo el Brent (p. ej., una noticia de ayer), no se usa para explicar.
    const hd = oilDir(c);
    if (hd && hd !== mkt.oil) c.oilContra = true; else c.mktOil = mkt.oil;
  }
  const para = paraphrase(c);
  const exp = expectedMove(c, key);
  const contra = !!c.oilContra || !!(exp && move && exp * move < 0);
  if (!para) {
    if (c.lang !== 'es') return null;
    return { text: '', speech: `La noticia más relacionada, de ${c.src}: ${c.t}.`, lead: null };
  }
  // Si la explicación contradice lo que hizo el mercado, no se muestra: solo se advierte que pesan otros factores.
  const mech = contra ? '' : mechanism(c, key, move);
  const cap = para.charAt(0).toUpperCase() + para.slice(1);
  const tail = contra ? 'Sin embargo, el mercado se mueve en sentido contrario a lo que sugiere el titular: hoy pesan más otros factores.' : '';
  const body = [mech, tail].filter(Boolean).join(' ');
  const text = `Catalizador: ${para}.${body ? ' ' + body : ''}`;
  const speech = `Lo que está detrás${c.src ? `, según ${c.src}` : ''}: ${para}.${body ? ' ' + body : ''}`;
  return { text, speech, lead: cap, para, mech, type: c.type, contra };
}
