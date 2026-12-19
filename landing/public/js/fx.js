// Motion and 3D effects. Pure decoration: every effect is skipped when the visitor
// asks for reduced motion, and pointer effects only run with a fine pointer (mouse/pen).

const mq = (q) => (typeof matchMedia === 'function' ? matchMedia(q) : { matches: false, addEventListener() {} });
const reduced = mq('(prefers-reduced-motion: reduce)');
const finePointer = mq('(hover: hover) and (pointer: fine)');

export const motionOk = () => !reduced.matches;
const hoverOk = () => motionOk() && finePointer.matches;

// ---- reveal on scroll: elements with [data-reveal] get .in when they enter the screen ----
let io = null;
export function reveal(root) {
  const els = root.querySelectorAll('[data-reveal]:not(.in)');
  if (!motionOk() || typeof IntersectionObserver !== 'function') { els.forEach((e) => e.classList.add('in')); return; }
  if (!io) {
    io = new IntersectionObserver((entries) => {
      for (const en of entries) if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  }
  els.forEach((e) => io.observe(e));
}

// ---- 3D tilt with a moving light glare ----
export function tilt(el, max = 10) {
  if (!hoverOk()) return el;
  let raf = 0;
  let px = 0.5;
  let py = 0.5;
  const draw = () => {
    raf = 0;
    const flip = document.documentElement.dir === 'rtl' ? -1 : 1;
    el.style.setProperty('--ry', ((px - 0.5) * 2 * max * flip).toFixed(2) + 'deg');
    el.style.setProperty('--rx', ((0.5 - py) * 2 * max).toFixed(2) + 'deg');
    el.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
    el.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
  };
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    px = (e.clientX - r.left) / r.width;
    py = (e.clientY - r.top) / r.height;
    el.classList.add('tilting');
    if (!raf) raf = requestAnimationFrame(draw);
  });
  el.addEventListener('pointerleave', () => {
    px = 0.5; py = 0.5;
    el.classList.remove('tilting');
    if (!raf) raf = requestAnimationFrame(draw);
  });
  return el;
}

// ---- the hero device follows the pointer and the scroll ----
export function followPointer(stage, target, { x = 18, y = 12 } = {}) {
  if (!motionOk()) return;
  let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
  const loop = () => {
    cx += (tx - cx) * 0.08;
    cy += (ty - cy) * 0.08;
    const s = Math.min(1, window.scrollY / 600);
    target.style.setProperty('--py', (cx * x - 18 + s * 40).toFixed(2) + 'deg');
    target.style.setProperty('--px', (cy * -y + 6 - s * 10).toFixed(2) + 'deg');
    raf = Math.abs(tx - cx) + Math.abs(ty - cy) > 0.001 ? requestAnimationFrame(loop) : 0;
  };
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  const onMove = (e) => {
    if (!stage.isConnected) { window.removeEventListener('pointermove', onMove); window.removeEventListener('scroll', kick); return; }
    tx = e.clientX / window.innerWidth - 0.5;
    ty = e.clientY / window.innerHeight - 0.5;
    if (document.documentElement.dir === 'rtl') tx = -tx;
    kick();
  };
  if (finePointer.matches) window.addEventListener('pointermove', onMove, { passive: true });
  window.addEventListener('scroll', kick, { passive: true });
  kick();
}

// ---- drag to spin (product page stage) ----
export function dragSpin(stage, target) {
  if (!motionOk()) return;
  let down = false, startX = 0, base = 0, angle = -20;
  const set = () => target.style.setProperty('--spin', angle.toFixed(1) + 'deg');
  set();
  stage.addEventListener('pointerdown', (e) => { down = true; startX = e.clientX; base = angle; stage.setPointerCapture(e.pointerId); stage.classList.add('grabbing'); });
  stage.addEventListener('pointermove', (e) => { if (!down) return; angle = base + (e.clientX - startX) * 0.6; set(); });
  const up = () => { down = false; stage.classList.remove('grabbing'); };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);
}

// ---- magnetic buttons: they lean a little toward the pointer ----
export function magnetic(el, strength = 0.25) {
  if (!hoverOk()) return el;
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty('--mx', ((e.clientX - r.left - r.width / 2) * strength).toFixed(1) + 'px');
    el.style.setProperty('--my', ((e.clientY - r.top - r.height / 2) * strength).toFixed(1) + 'px');
  });
  el.addEventListener('pointerleave', () => { el.style.setProperty('--mx', '0px'); el.style.setProperty('--my', '0px'); });
  return el;
}

// ---- fly a copy of the product picture into the cart button ----
export function flyToCart(fromEl) {
  const to = document.querySelector('.cart-btn');
  if (!fromEl || !to || !motionOk() || typeof fromEl.animate !== 'function') return Promise.resolve();
  const a = fromEl.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  if (!a.width || !b.width) return Promise.resolve();
  const ghost = fromEl.cloneNode(true);
  ghost.removeAttribute('id');
  ghost.setAttribute('aria-hidden', 'true');
  ghost.classList.add('fly-ghost');
  Object.assign(ghost.style, { position: 'fixed', left: a.left + 'px', top: a.top + 'px', width: a.width + 'px', height: a.height + 'px', margin: '0', zIndex: '90', pointerEvents: 'none' });
  document.body.append(ghost);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const anim = ghost.animate([
    { transform: 'translate(0,0) scale(1) rotate(0deg)', opacity: 1, borderRadius: '18px' },
    { transform: `translate(${dx * 0.55}px, ${dy * 0.35 - 80}px) scale(.55) rotate(-8deg)`, opacity: 0.95, offset: 0.55 },
    { transform: `translate(${dx}px, ${dy}px) scale(.08) rotate(10deg)`, opacity: 0.2, borderRadius: '50%' },
  ], { duration: 720, easing: 'cubic-bezier(.5,0,.2,1)' });
  return anim.finished.catch(() => {}).then(() => {
    ghost.remove();
    const btn = document.querySelector('.cart-btn') || to; // the header may have been redrawn meanwhile
    btn.classList.remove('bump');
    void btn.offsetWidth;
    btn.classList.add('bump');
  });
}

// ---- auto-advancing carousel with pause on hover/focus/hidden tab ----
export function cycle(count, onShow, { every = 5200, root } = {}) {
  let i = 0;
  let timer = 0;
  let paused = false;
  const show = (n) => { i = (n + count) % count; onShow(i); };
  const tick = () => {
    clearTimeout(timer);
    if (!motionOk() || count < 2) return;
    timer = setTimeout(() => {
      if (root && !root.isConnected) return;
      if (!paused && !document.hidden) show(i + 1);
      tick();
    }, every);
  };
  if (root) {
    root.addEventListener('pointerenter', () => { paused = true; });
    root.addEventListener('pointerleave', () => { paused = false; });
    root.addEventListener('focusin', () => { paused = true; });
    root.addEventListener('focusout', () => { paused = false; });
  }
  show(0);
  tick();
  return { go: (n) => { show(n); tick(); }, next: () => { show(i + 1); tick(); }, prev: () => { show(i - 1); tick(); } };
}

// ---- thin progress line under the header while scrolling ----
export function scrollProgress(bar) {
  let raf = 0;
  const draw = () => {
    raf = 0;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? Math.min(1, window.scrollY / max) : 0})`;
  };
  window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(draw); }, { passive: true });
  window.addEventListener('resize', draw);
  draw();
  return draw;
}
