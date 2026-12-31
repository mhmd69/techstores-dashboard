// Sample data for the mock API. Shapes follow docs/API-CONTRACT.md.
// This is test data only: the real page shows whatever the shop publishes.

// Sample product photos (`images`) reuse the generic studio photos in public/img; some products have none (placeholder).
// `description` covers each case: both languages, one language, no summary, only a summary. The rest have none (null).
const DESCRIPTIONS = {
  'iPhone 15 128GB': {
    en: { summary: 'A bright 6.1-inch phone with a 48MP camera and USB-C. Unlocked, works with Alfa and touch.', points: ['48MP main camera', 'USB-C charging', 'Two SIM cards'],
      specs: [{ label: 'Display', value: '6.1" OLED 2556 x 1179' }, { label: 'Storage', value: '128 GB' }, { label: 'Protection', value: 'IP68' }], inBox: ['Phone', 'USB-C cable'] },
    ar: { summary: 'هاتف بشاشة 6.1 بوصة ساطعة وكاميرا 48 ميغابكسل ومنفذ USB-C. يعمل مع ألفا وتاتش.', points: ['كاميرا رئيسية 48 ميغابكسل', 'شحن عبر USB-C', 'شريحتان'],
      specs: [{ label: 'الشاشة', value: '6.1" OLED 2556 x 1179' }, { label: 'التخزين', value: '128 جيغا' }, { label: 'الحماية', value: 'IP68' }], inBox: ['الهاتف', 'كابل USB-C'] },
  },
  'Samsung Galaxy A55': { en: { summary: 'A solid everyday phone.', points: ['Metal frame'], specs: [{ label: 'Storage', value: '256 GB' }], inBox: ['Phone'] }, ar: null },
  'Redmi Note 13': { en: null, ar: { summary: 'هاتف عملي بسعر مناسب.', points: ['بطارية كبيرة'], specs: [{ label: 'التخزين', value: '128 GB' }], inBox: ['الهاتف', 'شاحن'] } },
  'USB-C fast charger 25W': { en: { summary: '', points: ['25W fast charging'], specs: [{ label: 'Port', value: 'USB-C' }], inBox: ['Charger'] }, ar: null },
  'Wireless earbuds': { en: { summary: 'Small earbuds with a charging case. <b>Plain text</b>, not HTML.', points: [], specs: [], inBox: [] }, ar: null },
  'Clear case iPhone 15': { en: { summary: '', points: [], specs: [], inBox: [] }, ar: null },
};

export const PRODUCTS = [
  { id: '0f8fad5b-d9cb-469f-a165-70867728950e', name: 'iPhone 15 128GB', nameAr: 'آيفون 15 سعة 128 جيغا', category: 'phones', price: { amount: 79900, currency: 'USD' }, stock: 4, images: ['/uploads/sample-phone.webp', '/uploads/sample-phones.webp'] },
  { id: '1a2b3c4d-0001-4a8e-9f7a-3c1d2e4b5a61', name: 'Samsung Galaxy A55', nameAr: 'سامسونج غالاكسي A55', category: 'phones', price: { amount: 38900, currency: 'USD' }, stock: 6, images: [] },
  { id: '1a2b3c4d-0002-4a8e-9f7a-3c1d2e4b5a62', name: 'Redmi Note 13', nameAr: 'ريدمي نوت 13', category: 'phones', price: { amount: 21900, currency: 'USD' }, stock: 0, images: [] },
  { id: '1a2b3c4d-0003-4a8e-9f7a-3c1d2e4b5a63', name: 'iPhone 12 (used, 87% battery)', nameAr: 'آيفون 12 مستعمل، بطارية 87%', category: 'used', price: { amount: 27500, currency: 'USD' }, stock: 1, images: [] },
  { id: '1a2b3c4d-0004-4a8e-9f7a-3c1d2e4b5a64', name: 'USB-C fast charger 25W', nameAr: 'شاحن سريع USB-C بقوة 25 واط', category: 'chargers', price: { amount: 1250, currency: 'USD' }, stock: 30, images: ['/uploads/sample-charger.webp'] },
  { id: '1a2b3c4d-0005-4a8e-9f7a-3c1d2e4b5a65', name: 'Lightning cable 1m', nameAr: null, category: 'cables', price: { amount: 450, currency: 'USD' }, stock: 40, images: ['/uploads/sample-cable.webp'] },
  { id: '1a2b3c4d-0006-4a8e-9f7a-3c1d2e4b5a66', name: 'Wireless earbuds', nameAr: 'سماعات لاسلكية', category: 'headphones', price: { amount: 2900, currency: 'USD' }, stock: 12, images: ['/uploads/sample-earbuds.webp'] },
  { id: '1a2b3c4d-0007-4a8e-9f7a-3c1d2e4b5a67', name: 'Clear case iPhone 15', nameAr: 'غطاء شفاف لآيفون 15', category: 'cases', price: { amount: 600, currency: 'USD' }, stock: 25, images: ['/uploads/sample-case.webp'] },
  { id: '1a2b3c4d-0008-4a8e-9f7a-3c1d2e4b5a68', name: 'Screen protector (tempered glass)', nameAr: 'لاصقة حماية للشاشة (زجاج)', category: 'accessories', price: { amount: 300, currency: 'USD' }, stock: 80, images: [] },
  { id: '1a2b3c4d-0009-4a8e-9f7a-3c1d2e4b5a69', name: 'Alfa prepaid card $7.58', nameAr: 'بطاقة ألفا مسبقة الدفع 7.58$', category: 'cards', price: { amount: 850000, currency: 'LBP' }, stock: 50, images: ['/uploads/sample-card.webp'] },
  { id: '1a2b3c4d-0010-4a8e-9f7a-3c1d2e4b5a70', name: 'touch prepaid card $7.58', nameAr: 'بطاقة تاتش مسبقة الدفع 7.58$', category: 'cards', price: { amount: 850000, currency: 'LBP' }, stock: 50, images: [] },
  { id: '1a2b3c4d-0011-4a8e-9f7a-3c1d2e4b5a71', name: 'Car phone holder', nameAr: 'حامل هاتف للسيارة', category: 'accessories', price: { amount: 1500000, currency: 'LBP' }, stock: 9, images: [] },
  { id: '1a2b3c4d-0012-4a8e-9f7a-3c1d2e4b5a72', name: 'iPad 10th gen 64GB', nameAr: 'آيباد الجيل العاشر 64 جيغا', category: 'tablets', price: { amount: 34900, currency: 'USD' }, stock: 2, images: ['/uploads/sample-tablet.webp'] },
  { id: '1a2b3c4d-0013-4a8e-9f7a-3c1d2e4b5a73', name: 'Smart watch sport band', nameAr: 'ساعة ذكية بسوار رياضي', category: 'smartwatches', price: { amount: 4500, currency: 'USD' }, stock: 7, images: ['/uploads/sample-watch.webp'] },
  { id: '1a2b3c4d-0014-4a8e-9f7a-3c1d2e4b5a74', name: 'Power bank 10000mAh', nameAr: 'باور بانك 10000 ملي أمبير', category: 'chargers', price: { amount: 1800, currency: 'USD' }, stock: 15, images: [] },
  { id: '1a2b3c4d-0015-4a8e-9f7a-3c1d2e4b5a75', name: 'Memory card 128GB', nameAr: 'بطاقة ذاكرة 128 جيغا', category: 'storage', price: { amount: 1400, currency: 'USD' }, stock: 20, images: ['/uploads/sample-storage.webp'] },
  // Not active / not priced: never listed, but useful to test 422 answers.
  { id: '1a2b3c4d-0099-4a8e-9f7a-3c1d2e4b5a99', name: 'Old model (archived)', nameAr: null, category: 'phones', price: { amount: 100, currency: 'USD' }, stock: 5, active: false, images: [] },
  { id: '1a2b3c4d-0098-4a8e-9f7a-3c1d2e4b5a98', name: 'New arrival, no price yet', nameAr: null, category: 'phones', price: null, stock: 5, images: [] },
].map((p) => ({ ...p, description: DESCRIPTIONS[p.name] || null }));

export const STORE = {
  version: 3,
  profile: {
    name: 'Wallycell',
    logoUrl: '/uploads/logo.svg',
    phone: '+961 3 123 456',
    address: 'Main street, Hamra, Beirut',
    hours: 'Mon–Sat 9:00–19:00\nSunday closed',
    whatsapp: '+9613123456',
    languages: ['en', 'ar'],
  },
};

const b = (page, key, en, ar, type = 'text') => {
  const out = [{ page, key, locale: 'en', type, value: en }];
  if (ar !== undefined && ar !== null) out.push({ page, key, locale: 'ar', type, value: ar });
  return out;
};

export const CONTENT = {
  version: 7,
  blocks: [
    ...b('home', 'hero.title', 'Phones, repairs and everything in between', 'هواتف وصيانة وكل ما بينهما'),
    ...b('home', 'hero.subtitle', 'New and used phones, accessories and prepaid cards in Hamra. Order online and pay when you pick up or on delivery.', 'هواتف جديدة ومستعملة، إكسسوارات وبطاقات تشريج في الحمرا. اطلب أونلاين وادفع عند الاستلام أو التوصيل.'),
    ...b('home', 'why.title', 'Why Wallycell', 'لماذا Wallycell'),
    ...b('home', 'why.points', ['Every phone checked and tested before sale', 'Battery health shown on every used phone', 'Same-day screen and battery repairs', 'Pay in dollars or lira'],
      ['كل هاتف مفحوص قبل البيع', 'صحة البطارية مذكورة لكل هاتف مستعمل', 'تصليح الشاشة والبطارية في اليوم نفسه', 'ادفع بالدولار أو بالليرة'], 'list'),
    ...b('home', 'repairs.title', 'Broken screen?', 'شاشتك مكسورة؟'),
    ...b('home', 'repairs.text', 'Bring it in. Most screen and battery repairs are ready the same day.', 'أحضره إلينا. معظم تصليحات الشاشة والبطارية تجهز في اليوم نفسه.'),
    ...b('home', 'repairs.link', '/p/repairs', '/p/repairs', 'link'),
    ...b('home', 'repairs.link.label', 'About repairs', 'عن الصيانة'),

    ...b('about', 'title', 'About us', 'من نحن'),
    ...b('about', 'intro.text', 'Wallycell is a family phone shop in Hamra. We sell new and used phones, accessories and prepaid cards, and we repair phones in our own workshop.', 'Wallycell محل هواتف عائلي في الحمرا. نبيع الهواتف الجديدة والمستعملة والإكسسوارات وبطاقات التشريج، ونصلّح الهواتف في ورشتنا.'),
    ...b('about', 'visit.title', 'Visit us', 'زورونا'),
    ...b('about', 'visit.text', 'Main street, Hamra, Beirut. Parking nearby.', null), // no Arabic on purpose: shows the English fallback

    ...b('repairs', 'title', 'Repairs', 'الصيانة'),
    ...b('repairs', 'list.title', 'What we fix', 'ماذا نصلّح'),
    ...b('repairs', 'list.items', ['Screens', 'Batteries', 'Charging ports', 'Cameras', 'Software problems'], ['الشاشات', 'البطاريات', 'منافذ الشحن', 'الكاميرات', 'مشاكل البرامج'], 'list'),
    ...b('repairs', 'call.link', 'tel:+9613123456', 'tel:+9613123456', 'link'),
    ...b('repairs', 'call.link.label', 'Call to book a repair', 'اتصل لحجز موعد تصليح'),

    ...b('footer', 'note', 'Prices include VAT where it applies.', 'الأسعار تشمل الضريبة حيث تنطبق.'),
  ],
};

export const LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="18" fill="#13294b"/><path d="M14 20l7 24 7-18 4 10 4-10 7 18 7-24" fill="none" stroke="#ff9a3c" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
