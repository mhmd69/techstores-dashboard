// Motion effects (no 3D). Pure decoration: every effect is skipped when the visitor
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

// The header lifts off into a floating rounded bar once the page is scrolled.
// Its box keeps the height it had when attached, so nothing below it moves.
export function floatingHeader(top, at = 24) {
  let raf = 0;
  const measure = () => { if (!top.classList.contains('floating')) top.style.setProperty('--top-h', top.offsetHeight + 'px'); };
  const check = () => {
    raf = 0;
    measure();
    const float = window.scrollY > at;
    top.classList.toggle('floating', float);
  };
  window.addEventListener('scroll', () => { if (!raf) raf = requestAnimationFrame(check); }, { passive: true });
  window.addEventListener('resize', () => { top.classList.remove('floating'); check(); });
  check();
  return check;
}
