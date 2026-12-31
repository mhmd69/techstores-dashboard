// Product descriptions from the API: { en: Text | null, ar: Text | null } | null, where
// Text is { summary, points[], specs[{ label, value }], inBox[] }. All values are plain text.
// Most products have none. Any part can be empty, and empty parts are not shown.

const str = (v) => (typeof v === 'string' ? v.trim() : '');
const list = (v) => (Array.isArray(v) ? v.map(str).filter(Boolean) : []);

// One language, cleaned up, or null when it has nothing to show.
function clean(text) {
  if (!text || typeof text !== 'object') return null;
  const out = {
    summary: str(text.summary),
    points: list(text.points),
    specs: (Array.isArray(text.specs) ? text.specs : [])
      .map((s) => ({ label: str(s && s.label), value: str(s && s.value) }))
      .filter((s) => s.label && s.value),
    inBox: list(text.inBox),
  };
  return out.summary || out.points.length || out.specs.length || out.inBox.length ? out : null;
}

// The description to show in `lang`: that language, else the other one, else null.
// `lang` and `dir` in the result are those of the text, which differ from the page's on a fallback.
export function pickDescription(description, lang) {
  if (!description || typeof description !== 'object') return null;
  for (const l of lang === 'ar' ? ['ar', 'en'] : ['en', 'ar']) {
    const text = clean(description[l]);
    if (text) return { ...text, lang: l, dir: l === 'ar' ? 'rtl' : 'ltr' };
  }
  return null;
}

// Inside Arabic text, a value with no Arabic letters (6.78" LCD 720 x 1576) reads left to right.
export function valueDir(value, dir) {
  return dir === 'rtl' && !/[\u0600-\u06FF]/.test(value) ? 'ltr' : dir;
}
