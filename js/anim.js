// Animaciones con JavaScript sobre atributos SVG (v5.2). Safari (iPhone/iPad) aplica mal las transformaciones CSS a
// grupos dentro de un SVG: la aguja del velocímetro quedaba quieta o desplazada. Aquí se gira con el atributo
// «transform», que todos los navegadores dibujan igual, cuadro a cuadro.

// Curvas de movimiento
export const ease = {
  out: (t) => 1 - Math.pow(1 - t, 3),
  // Resorte amortiguado: se pasa un poco y vuelve, como una aguja real.
  spring: (t) => (t >= 1 ? 1 : 1 - Math.exp(-5.2 * t) * Math.cos(9.2 * t)),
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
};

const running = new WeakMap();
// Gira un elemento SVG (atributo transform) de «from» a «to» grados alrededor de (cx, cy).
export function rotateAttr(el, from, to, cx, cy, ms = 1400, fn = ease.spring, done) {
  if (!el) return;
  const prev = running.get(el);
  if (prev) cancelAnimationFrame(prev);
  const t0 = performance.now();
  const set = (a) => el.setAttribute('transform', `rotate(${a.toFixed(2)} ${cx} ${cy})`);
  const step = (t) => {
    if (!el.isConnected) return;
    const k = Math.min(1, (t - t0) / ms);
    set(from + (to - from) * fn(k));
    if (k < 1) running.set(el, requestAnimationFrame(step));
    else { set(to); running.delete(el); if (done) done(); }
  };
  set(from);
  running.set(el, requestAnimationFrame(step));
}

// Cuenta un número hasta su valor (con el mismo formato entero).
export function countUp(el, to, ms = 1400, from = 0) {
  if (!el) return;
  const t0 = performance.now();
  const step = (t) => {
    if (!el.isConnected) return;
    const k = Math.min(1, (t - t0) / ms), e = 1 - Math.pow(1 - k, 4);
    el.textContent = String(Math.round(from + (to - from) * e));
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Agujas de los velocímetros: cada uno tiene una clave (data-gk) y se recuerda su último ángulo, así la aguja
// se mueve suavemente cuando el valor cambia con los datos en vivo, y barre desde el extremo al entrar a la vista.
const lastAngle = new Map();
export function needles(root, { sweep = false, quiet = false } = {}) {
  root.querySelectorAll('svg.gauge[data-gk]').forEach((g) => {
    const n = g.querySelector('.ndl');
    if (!n) return;
    const key = g.dataset.gk, to = +g.dataset.r;
    const sc = g.querySelector('.g-score'), v = parseInt(sc && sc.textContent, 10);
    const had = lastAngle.has(key), from = sweep || !had ? -90 : lastAngle.get(key);
    lastAngle.set(key, to);
    if (quiet) { n.setAttribute('transform', `rotate(${to} 150 146)`); return; }
    if (Math.abs(from - to) < 0.2) return;
    rotateAttr(n, from, to, 150, 146, sweep || !had ? 1900 : 1200, ease.spring);
    if ((sweep || !had) && isFinite(v)) countUp(sc, v, 1500);
  });
}

// Brújula del encabezado: gira hacia el rumbo de cada módulo por el camino más corto, con efecto de resorte.
let headAngle = 0;
export function headCompass(deg, quiet = false) {
  const n = document.querySelector('.brand .cmp-n');
  if (!n) return;
  let d = ((deg - headAngle) % 360 + 540) % 360 - 180;
  const to = headAngle + d;
  if (quiet) { n.setAttribute('transform', `rotate(${to} 16 16)`); headAngle = to; return; }
  rotateAttr(n, headAngle, to, 16, 16, 1100, ease.spring);
  headAngle = to;
}

// Pantalla de bienvenida al abrir la app (una vez por sesión), unos 3,6 s:
// la brújula aparece, la aguja da casi tres vueltas y se asienta oscilando, un pulso de luz marca el final y la
// brújula vuela al encabezado. La aguja es una capa HTML aparte (Safari la gira con la tarjeta gráfica, sin saltos).
export function splash(onEnd) {
  const root = document.documentElement, src = document.querySelector('.brand .cmp');
  root.classList.add('boot');
  const sp = document.createElement('div');
  sp.className = 'splash'; sp.setAttribute('aria-hidden', 'true');
  sp.innerHTML = `<div class="sp-c"><span class="sp-w">
<svg class="sp-face" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14.5" fill="none" stroke="#D9B56C" stroke-width="1.3"/><path d="M16 3.6v2.4M16 26v2.4M3.6 16h2.4M26 16h2.4" stroke="#D9B56C" stroke-width="1.3" stroke-linecap="round"/><path d="M8.2 8.2l1.2 1.2M22.6 22.6l1.2 1.2M8.2 23.8l1.2-1.2M22.6 9.4l1.2-1.2" stroke="#D9B56C" stroke-opacity=".45" stroke-width="1" stroke-linecap="round"/></svg>
<span class="sp-n"><svg viewBox="0 0 32 32"><polygon points="16,4.2 18.3,16 13.7,16" fill="#D9B56C"/><polygon points="16,27.8 18.3,16 13.7,16" fill="#56657F"/><circle cx="16" cy="16" r="1.7" fill="#0B1322" stroke="#D9B56C" stroke-width=".6"/></svg></span>
<i class="sp-ping"></i></span><p class="sp-t">Brújula <span>de Mercado</span></p></div>`;
  document.body.appendChild(sp);
  setTimeout(() => {
    const w = sp.querySelector('.sp-w'), dst = src && src.getBoundingClientRect();
    if (w && dst && dst.width) {
      const b = w.getBoundingClientRect();
      w.style.transform = `translate(${dst.left + dst.width / 2 - (b.left + b.width / 2)}px, ${dst.top + dst.height / 2 - (b.top + b.height / 2)}px) scale(${dst.width / b.width})`;
    }
    sp.classList.add('out');
  }, 2850);
  setTimeout(() => { sp.remove(); root.classList.remove('boot'); if (onEnd) onEnd(); }, 3700);
}
