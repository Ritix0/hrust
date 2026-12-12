// Парсер реальных товаров из Магнита через Microsoft Edge Stealth
// Режимы:
//   node scraper.mjs --collect   (сбор полной базы товаров по категориям)
//   node scraper.mjs --refresh   (обновление цен для уже собранной базы)

import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, 'products-db.json');
const DATA_JS_PATH = path.join(__dirname, 'data.js');
const EDGE_PROFILE = path.join(__dirname, '.edge-profile');

const require = createRequire('C:/Users/dragl/.gemini/config/mcp-puppeteer-stealth/package.json');
const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
puppeteer.use(StealthPlugin());

function findEdge() {
  const candidates = [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    path.join(process.env.LOCALAPPDATA || '', 'Microsoft\\Edge\\Application\\msedge.exe')
  ];
  for (const c of candidates) {
    if (c && fs.existsSync(c)) return c;
  }
  return candidates[0];
}

function cleanStaleLocks(dir) {
  if (!fs.existsSync(dir)) return;
  for (const f of ['SingletonLock', 'SingletonSocket', 'SingletonCookie', 'DevToolsActivePort', 'LOCK']) {
    const p = path.join(dir, f);
    try { if (fs.existsSync(p)) fs.unlinkSync(p); } catch {}
  }
}

// Задания на сбор базы из Магнита по 5 категориям
const SEARCH_TASKS = [
  // Белок и основа
  { term: 'филе грудки куриной', category: 'protein', servingWeight: 180, quickFridge: false, limit: 3, minWeight: 200 },
  { term: 'филе цыпленка-бройлера', category: 'protein', servingWeight: 180, quickFridge: false, limit: 2, minWeight: 200 },
  { term: 'филе бедра куриного', category: 'protein', servingWeight: 170, quickFridge: false, limit: 2, minWeight: 200 },
  { term: 'филе индейки', category: 'protein', servingWeight: 170, quickFridge: false, limit: 2, minWeight: 200 },
  { term: 'фарш говяжий', category: 'protein', servingWeight: 160, quickFridge: false, limit: 2, minWeight: 200 },
  { term: 'яйцо куриное с1', category: 'protein', servingWeight: 110, quickFridge: true, limit: 2, minWeight: 300 },
  { term: 'филе минтая', category: 'protein', servingWeight: 180, quickFridge: false, limit: 2, minWeight: 200 },
  { term: 'тунец в собственном соку', category: 'protein', servingWeight: 95, quickFridge: true, limit: 2, minWeight: 100 },
  { term: 'горбуша филе', category: 'protein', servingWeight: 160, quickFridge: false, limit: 1, minWeight: 200 },

  // Овощи и салаты
  { term: 'капуста белокочанная', category: 'salad', servingWeight: 160, quickFridge: false, limit: 2, minWeight: 300 },
  { term: 'капуста пекинская', category: 'salad', servingWeight: 150, quickFridge: false, limit: 2, minWeight: 200 },
  { term: 'огурцы свежие', category: 'salad', servingWeight: 150, quickFridge: true, limit: 2, minWeight: 150 },
  { term: 'томаты свежие', category: 'salad', servingWeight: 150, quickFridge: true, limit: 2, minWeight: 150 },
  { term: 'помидоры черри', category: 'salad', servingWeight: 120, quickFridge: true, limit: 2, minWeight: 150 },
  { term: 'перец сладкий', category: 'salad', servingWeight: 120, quickFridge: true, limit: 2, minWeight: 150 },
  { term: 'морковь мытая', category: 'salad', servingWeight: 100, quickFridge: true, limit: 2, minWeight: 200 },
  { term: 'салат айсберг', category: 'salad', servingWeight: 120, quickFridge: true, limit: 2, minWeight: 80 },
  { term: 'укроп свежий', category: 'salad', servingWeight: 20, quickFridge: false, limit: 2, minWeight: 25 },
  { term: 'шампиньоны свежие', category: 'salad', servingWeight: 150, quickFridge: false, limit: 2, minWeight: 150 },
  { term: 'кукуруза консервированная', category: 'salad', servingWeight: 80, quickFridge: true, limit: 2, minWeight: 150 },
  { term: 'фасоль красная консервированная', category: 'salad', servingWeight: 100, quickFridge: true, limit: 2, minWeight: 150 },

  // Гарниры и крупы
  { term: 'гречневая крупа', category: 'carbs', servingWeight: 80, quickFridge: false, limit: 2, minWeight: 300 },
  { term: 'рис круглозерный', category: 'carbs', servingWeight: 80, quickFridge: false, limit: 2, minWeight: 300 },
  { term: 'хлопья овсяные', category: 'carbs', servingWeight: 70, quickFridge: false, limit: 2, minWeight: 250 },
  { term: 'булгур', category: 'carbs', servingWeight: 80, quickFridge: false, limit: 1, minWeight: 250 },
  { term: 'чечевица красная', category: 'carbs', servingWeight: 80, quickFridge: false, limit: 1, minWeight: 250 },
  { term: 'картофель', category: 'carbs', servingWeight: 250, quickFridge: false, limit: 2, minWeight: 500 },
  { term: 'спагетти макароны', category: 'carbs', servingWeight: 90, quickFridge: false, limit: 2, minWeight: 300 },
  { term: 'хлеб зерновой', category: 'carbs', servingWeight: 60, quickFridge: true, limit: 2, minWeight: 150 },
  { term: 'лаваш армянский', category: 'carbs', servingWeight: 70, quickFridge: true, limit: 1, minWeight: 120 },

  // Готовые перекусы
  { term: 'творог 5%', category: 'snack', servingWeight: 150, quickFridge: true, limit: 3, minWeight: 140 },
  { term: 'йогурт греческий', category: 'snack', servingWeight: 140, quickFridge: true, limit: 2, minWeight: 100 },
  { term: 'кефир 2.5%', category: 'snack', servingWeight: 250, quickFridge: true, limit: 2, minWeight: 400 },
  { term: 'ряженка', category: 'snack', servingWeight: 250, quickFridge: true, limit: 1, minWeight: 400 },
  { term: 'сыр российский', category: 'snack', servingWeight: 40, quickFridge: true, limit: 2, minWeight: 100 },
  { term: 'сыр моцарелла', category: 'snack', servingWeight: 60, quickFridge: true, limit: 2, minWeight: 100 },
  { term: 'бананы', category: 'snack', servingWeight: 130, quickFridge: true, limit: 2, minWeight: 400 },
  { term: 'яблоки', category: 'snack', servingWeight: 160, quickFridge: true, limit: 2, minWeight: 400 },
  { term: 'мандарины', category: 'snack', servingWeight: 150, quickFridge: true, limit: 1, minWeight: 400 },
  { term: 'арахис жареный', category: 'snack', servingWeight: 30, quickFridge: true, limit: 2, minWeight: 70 },

  // Заправки и масла
  { term: 'сметана 15%', category: 'dressing', servingWeight: 35, quickFridge: true, limit: 2, minWeight: 150 },
  { term: 'масло подсолнечное', category: 'dressing', servingWeight: 10, quickFridge: false, limit: 2, minWeight: 400 },
  { term: 'масло оливковое', category: 'dressing', servingWeight: 10, quickFridge: false, limit: 1, minWeight: 200 },
  { term: 'соус соевый', category: 'dressing', servingWeight: 15, quickFridge: true, limit: 1, minWeight: 150 },
  { term: 'хумус', category: 'dressing', servingWeight: 50, quickFridge: true, limit: 1, minWeight: 100 }
];

const NOISE_WORDS = [
  'приправа',
  'смесь на бумаге',
  'maggi',
  'knorr',
  'маринад',
  'сухарики',
  'чипсы',
  'пюре детское',
  'лапша быстрого',
  'конфеты',
  'печенье',
  'шоколад',
  'пирожное',
  'корм '
];

function isRelevantProduct(name, category, weight, minWeight = 0) {
  const lower = (name || '').toLowerCase();
  for (const w of NOISE_WORDS) {
    if (lower.includes(w)) return false;
  }
  if (category !== 'dressing' && (lower.includes('соус ') || lower.includes('заправка '))) {
    return false;
  }
  if (minWeight && weight < minWeight) return false;
  return true;
}

function parseNumber(str) {
  if (!str) return null;
  const cleaned = String(str).replace(/\s+/g, '').replace(',', '.');
  const m = cleaned.match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : null;
}

function parseWeightGrams(title, price, perKgLine) {
  // Если в карточке есть цена за 1 кг и итоговая цена упаковки, вычисляем точный вес
  if (price && perKgLine) {
    const perKg = parseNumber(perKgLine);
    if (perKg && perKg > 10) {
      const calc = Math.round((price / perKg) * 1000);
      if (calc >= 30 && calc <= 10000) return calc;
    }
  }
  const t = (title || '').toLowerCase();
  // Используем проверку конца слова для кириллицы (так как \b в JS не работает с кириллицей)
  const unitMatch = t.match(/(\d+(?:[.,]\d+)?)\s*(кг|л|гр|г|мл)(?=$|[^а-яёa-z])/i);
  if (unitMatch) {
    const num = parseFloat(unitMatch[1].replace(',', '.'));
    const unit = unitMatch[2].toLowerCase();
    if (unit === 'кг' || unit === 'л') return Math.round(num * 1000);
    return Math.round(num);
  }
  const pcsMatch = t.match(/(\d+)\s*шт(?=$|[^а-яёa-z])/i);
  if (pcsMatch) {
    const pcs = parseInt(pcsMatch[1], 10);
    if (t.includes('яйц')) return pcs * 55;
    return pcs * 100;
  }
  return 500;
}

async function extractProductFromPage(page, urlPath) {
  const fullUrl = urlPath.startsWith('http') ? urlPath : `https://magnit.ru${urlPath}`;
  await page.goto(fullUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page.waitForSelector('h1', { timeout: 10000 }).catch(() => {});
  await new Promise((r) => setTimeout(r, 900));

  const raw = await page.evaluate(() => {
    const h1 = document.querySelector('h1')?.innerText?.trim() || '';
    const lines = (document.body?.innerText || '')
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const h1Idx = lines.indexOf(h1);
    const priceScope = h1Idx !== -1 ? lines.slice(h1Idx, h1Idx + 8) : lines.slice(0, 30);

    // Ищем КБЖУ блок «На 100 г» (ровно до «Подробнее о товаре» или «Добавить в корзину»)
    const nutIdx = lines.findIndex((l) => l === 'На 100 г' || l === 'Пищевая ценность на 100 г');
    const nutLines = [];
    let desc = '';
    if (nutIdx !== -1) {
      for (let i = nutIdx + 1; i < Math.min(lines.length, nutIdx + 14); i++) {
        const line = lines[i];
        if (line === 'Подробнее о товаре' || line === 'Добавить в корзину' || line === 'Похожие') break;
        if (nutLines.length < 8) {
          nutLines.push(line);
        } else if (!line.includes('₽') && !line.includes('%') && line.length > 12 && !desc) {
          desc = line.slice(0, 160);
        }
      }
    }

    // Берем оригинальный URL картинки товара без изменения параметров подписи imgproxy
    const imgs = Array.from(document.querySelectorAll('img'))
      .map((i) => i.src || i.getAttribute('data-src') || '')
      .filter((s) => s.includes('images-foodtech.magnit.ru') || s.includes('img-dostavka'));

    return {
      h1,
      priceScope,
      nutLines,
      img: imgs[0] || '',
      desc,
      href: location.href
    };
  });

  if (!raw.h1) return null;

  // Извлекаем цены: текущая, старая (если есть скидка), цена за 1 кг
  const rubLines = raw.priceScope.filter((l) => l.includes('₽') && !l.includes('/1кг') && !l.includes('·'));
  const price = parseNumber(rubLines[0]);
  if (!price || price <= 0) return null;

  let oldPrice = null;
  if (rubLines.length > 1) {
    const candidate = parseNumber(rubLines[1]);
    if (candidate && candidate > price) oldPrice = candidate;
  }

  const perKgLine = raw.priceScope.find((l) => l.includes('/1кг') || l.includes('/1л'));
  const weight = parseWeightGrams(raw.h1, price, perKgLine);

  // Точное сопоставление КБЖУ по строгим меткам, чтобы слова вроде «нежирное» не перебивали жиры
  let kcal100 = 0;
  let protein100 = 0;
  let fat100 = 0;
  let carbs100 = 0;
  let hasNutrition = false;

  for (let i = 0; i < raw.nutLines.length - 1; i++) {
    const label = raw.nutLines[i].toLowerCase().trim();
    const val = parseNumber(raw.nutLines[i + 1]);
    if (val === null) continue;
    if (label === 'ккал') {
      kcal100 = val;
      hasNutrition = true;
    } else if (label === 'белки') {
      protein100 = val;
      hasNutrition = true;
    } else if (label === 'жиры') {
      fat100 = val;
      hasNutrition = true;
    } else if (label === 'углеводы') {
      carbs100 = val;
      hasNutrition = true;
    }
  }

  if (hasNutrition && kcal100 === 0 && (protein100 || fat100 || carbs100)) {
    kcal100 = Math.round(protein100 * 4 + fat100 * 9 + carbs100 * 4);
  }

  const idMatch = raw.href.match(/\/product\/(\d+)/);
  const prodId = idMatch ? `magnit-${idMatch[1]}` : `magnit-${Date.now()}-${Math.floor(Math.random() * 1000)}`;

  return {
    id: prodId,
    name: raw.h1,
    store: 'Магнит',
    price,
    oldPrice,
    weight,
    unit: 'г',
    kcal100,
    protein100,
    fat100,
    carbs100,
    hasNutrition,
    image: raw.img || '',
    url: raw.href,
    note: raw.desc,
    updatedAt: new Date().toISOString()
  };
}

// Проверяет и при необходимости выставляет на magnit.ru регион Киров (режим «В магазине», Магнит у дома)
async function ensureKirovInStore(page) {
  try {
    await page.setViewport({ width: 1440, height: 900 });
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'ru-RU,ru;q=0.9' });
    await page.goto('https://magnit.ru/', { waitUntil: 'domcontentloaded', timeout: 30000 });
    await new Promise((r) => setTimeout(r, 1500));

    const currentBar = await page.evaluate(() =>
      document.querySelector('button.pl-shop-select-bar')?.innerText?.replace(/\s+/g, ' ').trim() || ''
    );
    if (currentBar.includes('Киров') && !currentBar.includes('Моя цена')) {
      console.log(`[Регион] Подтвержден магазин: ${currentBar}`);
      return currentBar;
    }

    await page.click('button.pl-shop-select-bar');
    await new Promise((r) => setTimeout(r, 1000));

    const inStoreBox = await page.evaluate(() => {
      const el = Array.from(document.querySelectorAll('label, button, span, div')).find(
        (x) => x.innerText?.trim() === 'В магазине' && x.getBoundingClientRect().width > 20
      );
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    if (inStoreBox) {
      await page.mouse.click(inStoreBox.x, inStoreBox.y);
      await new Promise((r) => setTimeout(r, 700));
    }

    const pickBtnBox = await page.evaluate(() => {
      const b = Array.from(document.querySelectorAll('button')).find((x) => x.innerText?.trim() === 'Выберите магазин');
      if (!b) return null;
      const r = b.getBoundingClientRect();
      return r.width > 20 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    });
    if (pickBtnBox) {
      await page.mouse.click(pickBtnBox.x, pickBtnBox.y);
      await new Promise((r) => setTimeout(r, 800));
    }

    const addrBox = await page.evaluate(() => {
      const inp = document.querySelector('input[placeholder="Адрес магазина"]');
      if (!inp) return null;
      const r = inp.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
    });
    if (addrBox && addrBox.w > 20) {
      await page.mouse.click(addrBox.x, addrBox.y);
      await page.keyboard.type('Киров Воровского 137', { delay: 35 });
      await new Promise((r) => setTimeout(r, 2000));
    }

    const shopBtn = await page.evaluate(() => {
      const items = Array.from(document.querySelectorAll('.pl-shop-select-shop-list-item'));
      const target = items.find((i) => i.innerText?.includes('Магнит у дома')) || items[0];
      if (!target) return null;
      const btn = target.querySelector('button') || target;
      const r = btn.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    if (shopBtn) {
      await page.mouse.click(shopBtn.x, shopBtn.y);
      await new Promise((r) => setTimeout(r, 2200));
    }

    const updatedBar = await page.evaluate(() =>
      document.querySelector('button.pl-shop-select-bar')?.innerText?.replace(/\s+/g, ' ').trim() || ''
    );
    console.log(`[Регион] Выбран магазин: ${updatedBar}`);
    return updatedBar;
  } catch (err) {
    console.log('[Регион] Не удалось проверить магазин:', err.message);
    return '';
  }
}

function writeOutputs(products) {
  const today = new Date().toISOString().slice(0, 10);
  const db = {
    updatedAt: new Date().toISOString(),
    updatedDate: today,
    source: 'Магнит (magnit.ru)',
    region: 'Киров (В магазине, ул. Воровского, д. 137)',
    count: products.length,
    products
  };
  fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');

  if (fs.existsSync(DATA_JS_PATH)) {
    const existingJs = fs.readFileSync(DATA_JS_PATH, 'utf8');
    const prodIdx = existingJs.indexOf('products: [');
    const tailIdx = existingJs.indexOf('  starterCarts:');
    if (prodIdx !== -1 && tailIdx > prodIdx) {
      const head = existingJs
        .slice(0, prodIdx)
        .replace(/updatedAt:\s*"[^"]*"/, `updatedAt: ${JSON.stringify(db.updatedAt)}`)
        .replace(/updatedDate:\s*"[^"]*"/, `updatedDate: ${JSON.stringify(today)}`);
      const tail = existingJs.slice(tailIdx);
      fs.writeFileSync(DATA_JS_PATH, head + `products: ${JSON.stringify(products, null, 2)},\n\n` + tail, 'utf8');
      console.log(`[Сохранено] ${products.length} товаров -> products-db.json и data.js (Киров)`);
      return;
    }
  }

  const dataJs = `// Автоматически обновленная база реальных товаров из Магнита (${today})
// Источник: magnit.ru · Позиций: ${products.length}

window.STARTER_DATA = {
  updatedAt: ${JSON.stringify(db.updatedAt)},
  updatedDate: ${JSON.stringify(today)},
  settings: {
    planDays: 3,
    budgets: {
      me: 600,
      her: 500,
      shared: 600
    },
    mySharePercent: 50,
    targets: {
      me: { kcal: 2450, protein: 120 },
      her: { kcal: 1750, protein: 95 }
    }
  },

  owners: [
    { id: 'all', label: 'Общая сводка' },
    { id: 'me', label: 'Мое' },
    { id: 'her', label: 'Девушка' },
    { id: 'shared', label: 'Вместе' }
  ],

  categories: [
    { id: 'all', label: 'Все продукты' },
    { id: 'protein', label: 'Белок и основа' },
    { id: 'salad', label: 'Овощи и салаты' },
    { id: 'carbs', label: 'Гарниры и крупы' },
    { id: 'snack', label: 'Готовые перекусы' },
    { id: 'dressing', label: 'Заправки и масла' }
  ],

  products: ${JSON.stringify(products, null, 2)},

  starterCarts: {
    me: {},
    her: {},
    shared: {}
  },

  starterMealsByOwner: {
    me: [
      { id: 'me-breakfast', title: 'Завтрак', subtitle: 'Быстрый старт дня', items: [] },
      { id: 'me-lunch', title: 'Обед', subtitle: 'Сытная основа и салат', items: [] },
      { id: 'me-dinner', title: 'Ужин', subtitle: 'Большой салат или горячее', items: [] },
      { id: 'me-snack', title: 'Перекус', subtitle: 'Готовые продукты из холодильника', items: [] }
    ],
    her: [
      { id: 'her-breakfast', title: 'Завтрак', subtitle: 'Легкое начало дня', items: [] },
      { id: 'her-lunch', title: 'Обед', subtitle: 'Основной прием пищи', items: [] },
      { id: 'her-dinner', title: 'Ужин', subtitle: 'Салат или легкое блюдо', items: [] },
      { id: 'her-snack', title: 'Перекус', subtitle: 'Продукты без готовки', items: [] }
    ],
    shared: [
      { id: 'shared-salad', title: 'Общий салат на двоих', subtitle: 'На ужин или к обеду', items: [] },
      { id: 'shared-main', title: 'Общее горячее на двоих', subtitle: 'Основное блюдо на 1–2 дня', items: [] }
    ]
  }
};
`;
  fs.writeFileSync(DATA_JS_PATH, dataJs, 'utf8');
  console.log(`[Сохранено] ${products.length} товаров -> products-db.json и data.js`);
}

export async function runCollect() {
  cleanStaleLocks(EDGE_PROFILE);
  const browser = await puppeteer.launch({
    executablePath: findEdge(),
    headless: 'new',
    userDataDir: EDGE_PROFILE,
    ignoreDefaultArgs: ['--enable-automation'],
    args: ['--no-sandbox', '--disable-blink-features=AutomationControlled', '--lang=ru-RU,ru', '--window-size=1440,900']
  });

  const collected = [];
  const seenIds = new Set();

  try {
    const searchPage = await browser.newPage();
    await ensureKirovInStore(searchPage);
    await searchPage.setExtraHTTPHeaders({ 'Accept-Language': 'ru-RU,ru;q=0.9' });

    const detailPages = await Promise.all([browser.newPage(), browser.newPage(), browser.newPage()]);

    for (const task of SEARCH_TASKS) {
      const searchUrl = `https://magnit.ru/search?term=${encodeURIComponent(task.term)}`;
      console.log(`[Поиск] ${task.term} (${task.category})`);

      try {
        await searchPage.goto(searchUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });
        await searchPage.waitForSelector('article.unit-catalog-product-preview a[href*="/product/"]', { timeout: 9000 }).catch(() => {});
        await new Promise((r) => setTimeout(r, 700));

        const hrefs = await searchPage.evaluate(() => {
          const cards = Array.from(document.querySelectorAll('article.unit-catalog-product-preview'));
          const out = [];
          for (const card of cards) {
            const href = card.querySelector('a[href*="/product/"]')?.getAttribute('href');
            if (href && !out.includes(href)) out.push(href);
          }
          return out;
        });

        const picks = [];
        for (const href of hrefs) {
          const idMatch = href.match(/\/product\/(\d+)/);
          const pid = idMatch ? `magnit-${idMatch[1]}` : href;
          if (seenIds.has(pid)) continue;
          picks.push({ href, pid });
          if (picks.length >= task.limit + 3) break;
        }

        let addedForTask = 0;
        // Параллельно открываем карточки на 3 вкладках для сбора веса, цены и КБЖУ
        for (let i = 0; i < picks.length && addedForTask < task.limit; i += detailPages.length) {
          const batch = picks.slice(i, i + detailPages.length);
          const results = await Promise.all(
            batch.map(async (pick, idx) => {
              try {
                const item = await extractProductFromPage(detailPages[idx], pick.href);
                if (!item) return null;
                if (!isRelevantProduct(item.name, task.category, item.weight, task.minWeight)) {
                  console.log(`  - Отфильтровано: ${item.name} (${item.weight} г)`);
                  return null;
                }
                return {
                  ...item,
                  category: task.category,
                  servingWeight: task.servingWeight,
                  quickFridge: task.quickFridge,
                  isSample: false
                };
              } catch (err) {
                console.log(`  [Пропуск] ${pick.href}: ${err.message}`);
                return null;
              }
            })
          );
          for (const r of results) {
            if (r && addedForTask < task.limit && !seenIds.has(r.id)) {
              seenIds.add(r.id);
              collected.push(r);
              addedForTask += 1;
              console.log(`  + ${r.name} | ${r.price} ₽ | ${r.weight} г | ${r.kcal100} ккал`);
            }
          }
        }
      } catch (err) {
        console.log(`[Ошибка поиска "${task.term}"] ${err.message}`);
      }
    }
  } finally {
    await browser.close();
  }

  writeOutputs(collected);
  return collected;
}

export async function runRefresh() {
  if (!fs.existsSync(DB_PATH)) {
    return runCollect();
  }
  const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
  const products = db.products || [];
  if (products.length === 0) {
    return runCollect();
  }

  cleanStaleLocks(EDGE_PROFILE);
  const browser = await puppeteer.launch({
    executablePath: findEdge(),
    headless: 'new',
    userDataDir: EDGE_PROFILE,
    ignoreDefaultArgs: ['--enable-automation'],
    args: ['--no-sandbox', '--disable-blink-features=AutomationControlled', '--lang=ru-RU,ru']
  });

  try {
    const pages = await Promise.all([browser.newPage(), browser.newPage(), browser.newPage()]);
    await ensureKirovInStore(pages[0]);
    for (let i = 0; i < products.length; i += pages.length) {
      const batch = products.slice(i, i + pages.length);
      await Promise.all(
        batch.map(async (prod, idx) => {
          if (!prod.url) return;
          try {
            const fresh = await extractProductFromPage(pages[idx], prod.url);
            if (fresh) {
              prod.price = fresh.price;
              prod.oldPrice = fresh.oldPrice;
              prod.updatedAt = fresh.updatedAt;
              prod.note = fresh.note || '';
              if (fresh.image) prod.image = fresh.image;
              prod.kcal100 = fresh.kcal100;
              prod.protein100 = fresh.protein100;
              prod.fat100 = fresh.fat100;
              prod.carbs100 = fresh.carbs100;
              prod.hasNutrition = fresh.hasNutrition;
            }
          } catch {}
        })
      );
    }
  } finally {
    await browser.close();
  }

  writeOutputs(products);
  return products;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const mode = process.argv.includes('--refresh') ? 'refresh' : 'collect';
  console.log(`[Хруст Парсер] Режим: ${mode}`);
  const fn = mode === 'refresh' ? runRefresh : runCollect;
  fn()
    .then((items) => {
      console.log(`[Готово] Собрано/обновлено позиций: ${items.length}`);
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Ошибка]', err);
      process.exit(1);
    });
}
