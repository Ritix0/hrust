// Поиск реальных рецептов из povar_recipes_with_shopping_list_FINAL.json под корзину из Магнита и ограничения
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const RECIPES_PATH = path.join(__dirname, 'povar_recipes_with_shopping_list_FINAL.json');
const DB_PATH = path.join(__dirname, 'products-db.json');

const BASE_PANTRY = ['соль', 'перец', 'вода', 'сахар', 'специи', 'лавровый лист', 'кипяток'];

function normText(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[^а-яa-z0-9\s-]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRx(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const RX_CACHE = new Map();

function hasWordPrefix(text, prefix) {
  if (!prefix) return false;
  let rx = RX_CACHE.get(prefix);
  if (!rx) {
    rx = new RegExp(`(?:^|[^а-яa-z])${escapeRx(prefix)}`, 'i');
    RX_CACHE.set(prefix, rx);
  }
  return rx.test(text);
}

export function isPantryIngredient(ingName) {
  const ing = normText(ingName);
  if (!ing) return true;
  if (
    hasWordPrefix(ing, 'соль') ||
    hasWordPrefix(ing, 'вода') ||
    hasWordPrefix(ing, 'кипяток') ||
    hasWordPrefix(ing, 'сахар') ||
    hasWordPrefix(ing, 'спец') ||
    hasWordPrefix(ing, 'приправ') ||
    ing.includes('лавровый лист') ||
    ing.includes('зелень по вкусу')
  ) {
    return true;
  }
  const isVegPepper =
    ing.includes('болгарск') ||
    ing.includes('сладк') ||
    ing.includes('остр') ||
    ing.includes('чили') ||
    ing.includes('халапень') ||
    ing.includes('красн') ||
    ing.includes('желт') ||
    ing.includes('оранж') ||
    ing.includes('зелен') ||
    ing.includes('паприк');
  if (!isVegPepper && hasWordPrefix(ing, 'перец')) return true;
  return false;
}

const ADJECTIVE_NOISE = new Set([
  'свежий', 'свежая', 'свежие', 'свежее', 'свежесть', 'вареный', 'вареная', 'вареные', 'отварной', 'отварная',
  'жареный', 'жареная', 'запеченный', 'копченый', 'копченая', 'сырой', 'сырая', 'консервированный', 'консервированная',
  'маринованный', 'маринованная', 'соленый', 'соленая', 'сухой', 'сухая', 'сушеный', 'молотый', 'молотая',
  'тертый', 'тертая', 'крупный', 'крупная', 'мелкий', 'мелкая', 'средний', 'средняя', 'молодой', 'молодая',
  'белый', 'белая', 'красный', 'красная', 'зеленый', 'зеленая', 'черный', 'черная', 'желтый', 'желтая',
  'пшеничный', 'пшеничная', 'ржаной', 'ржаная', 'сладкий', 'сладкая', 'острый', 'острая', 'жирный', 'нежирный',
  'очищенный', 'очищенная', 'целый', 'кусочек', 'ломтик', 'веточк', 'пучок', 'вкусу', 'любимый', 'домашний',
  'филе', 'мясо', 'лист', 'листья', 'листы'
]);

const INGREDIENT_STEM_NOISE = [
  'свеж', 'варен', 'отварн', 'жарен', 'копчен', 'консервир', 'маринован', 'солен', 'сушен', 'молот',
  'терт', 'крупн', 'мелк', 'средн', 'молод', 'бел', 'красн', 'зелен', 'черн', 'желт', 'пшеничн',
  'ржан', 'сладк', 'остр', 'нежирн', 'очищен', 'домашн', 'охлажден', 'заморожен', 'репчат', 'тверд', 'мягк'
];

function extractCoreRoots(ing) {
  const words = ing
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !ADJECTIVE_NOISE.has(w))
    .filter((w) => !INGREDIENT_STEM_NOISE.some((st) => w.startsWith(st)));
  return words.map((w) => {
    if (w.length >= 8) return w.slice(0, 6);
    if (w.length >= 6) return w.slice(0, 5);
    return w.slice(0, 4);
  });
}

export function doesIngredientMatchProduct(ingName, productName) {
  const ing = normText(ingName);
  const prod = normText(productName);
  if (!ing || !prod) return false;
  if (isPantryIngredient(ing)) return false;
  return doesNormIngMatchNormProd(ing, prod);
}

function doesNormIngMatchNormProd(ing, prod) {
  if (!ing || !prod) return false;

  // Специфичные проверки по видам продуктов, чтобы исключить ложные совпадения
  if (hasWordPrefix(ing, 'яйц') || hasWordPrefix(ing, 'яич') || hasWordPrefix(ing, 'желт') || ing.includes('белок яич')) {
    return hasWordPrefix(prod, 'яйц') || hasWordPrefix(prod, 'яич') || hasWordPrefix(prod, 'меланж');
  }
  if (
    hasWordPrefix(ing, 'курин') ||
    hasWordPrefix(ing, 'куриц') ||
    ((hasWordPrefix(ing, 'грудк') || hasWordPrefix(ing, 'бедр') || hasWordPrefix(ing, 'голен') || hasWordPrefix(ing, 'окороч')) &&
      !ing.includes('утин') &&
      !ing.includes('утк') &&
      !ing.includes('гус') &&
      !ing.includes('индей'))
  ) {
    if (ing.includes('бульон')) return prod.includes('бульон');
    return (
      hasWordPrefix(prod, 'курин') ||
      hasWordPrefix(prod, 'цыплен') ||
      hasWordPrefix(prod, 'куриц') ||
      hasWordPrefix(prod, 'грудк') ||
      hasWordPrefix(prod, 'голен') ||
      hasWordPrefix(prod, 'бедр')
    );
  }
  if (/(?:^|[^а-яa-z])рис(?:а|у|ом|е)?(?=$|[^а-яa-z])/i.test(ing)) {
    return /(?:^|[^а-яa-z])рис(?:а|у|ом|е)?(?=$|[^а-яa-z])/i.test(prod) && !prod.includes('хлебц');
  }
  if (/(?:^|[^а-яa-z])мед(?:а|у|ом|е)?(?=$|[^а-яa-z])/i.test(ing)) {
    return /(?:^|[^а-яa-z])мед(?:а|у|ом|е)?(?=$|[^а-яa-z])/i.test(prod);
  }
  if (hasWordPrefix(ing, 'индейк')) return hasWordPrefix(prod, 'индейк') || hasWordPrefix(prod, 'индилайт');
  if (hasWordPrefix(ing, 'мук')) return hasWordPrefix(prod, 'мук');
  if (hasWordPrefix(ing, 'икр')) {
    if (!hasWordPrefix(prod, 'икр')) return false;
    if (ing.includes('треск')) return prod.includes('треск');
    if (ing.includes('мойв')) return prod.includes('мойв');
    if (ing.includes('красн') || ing.includes('лосос') || ing.includes('кет') || ing.includes('горбуш')) {
      return prod.includes('лосос') || prod.includes('кет') || prod.includes('горбуш') || prod.includes('красн');
    }
    return false;
  }
  if (hasWordPrefix(ing, 'помидор') || hasWordPrefix(ing, 'томат')) {
    if (ing.includes('паст')) return prod.includes('томат') && prod.includes('паст');
    return (
      (hasWordPrefix(prod, 'томат') || hasWordPrefix(prod, 'помидор') || hasWordPrefix(prod, 'черри')) &&
      !prod.includes('соус') &&
      !prod.includes('кетчуп') &&
      !prod.includes('сок') &&
      !prod.includes('паст')
    );
  }
  if (hasWordPrefix(ing, 'огур')) {
    const ingPickled = ing.includes('маринован') || ing.includes('солен') || ing.includes('корнишон');
    const prodPickled = prod.includes('маринован') || prod.includes('солен') || prod.includes('малосол') || prod.includes('корнишон');
    return (hasWordPrefix(prod, 'огур') || hasWordPrefix(prod, 'корнишон')) && ingPickled === prodPickled;
  }
  if (hasWordPrefix(ing, 'перец')) {
    return hasWordPrefix(prod, 'перец') && !prod.includes('молот') && !prod.includes('горош') && !prod.includes('соус');
  }
  if (/(?:^|[^а-яa-z])маслин/i.test(ing) || /(?:^|[^а-яa-z])оливк(?:и|а|у)?(?=$|[^а-яa-z])/i.test(ing) || /(?:^|[^а-яa-z])оливок(?=$|[^а-яa-z])/i.test(ing)) {
    return (/(?:^|[^а-яa-z])маслин/i.test(prod) || /(?:^|[^а-яa-z])оливк(?:и|а|у)?(?=$|[^а-яa-z])/i.test(prod) || /(?:^|[^а-яa-z])оливок(?=$|[^а-яa-z])/i.test(prod));
  }
  if (/(?:^|[^а-яa-z])масл(?:о|а|ом|е|у)?(?=$|[^а-яa-z])/i.test(ing)) {
    const isProdOil = /(?:^|[^а-яa-z])масл(?:о|а|ом|е|у)?(?=$|[^а-яa-z])/i.test(prod);
    if (!isProdOil) return false;
    if (ing.includes('сливоч')) return prod.includes('сливоч');
    if (ing.includes('оливк')) return prod.includes('оливк');
    return prod.includes('подсолнеч') || prod.includes('растит') || prod.includes('оливк');
  }
  if (hasWordPrefix(ing, 'сыр')) {
    if (prod.includes('соус')) return false;
    if (ing.includes('творож')) return prod.includes('творож') && hasWordPrefix(prod, 'сыр');
    if (ing.includes('плавлен')) return prod.includes('плавлен') && hasWordPrefix(prod, 'сыр');
    if (ing.includes('фета') || ing.includes('брынз')) return prod.includes('фет') || prod.includes('брынз') || prod.includes('рассольн');
    if (ing.includes('моцарел')) return prod.includes('моцарел');
    return hasWordPrefix(prod, 'сыр') && !prod.includes('творож') && !prod.includes('плавлен');
  }
  if (
    hasWordPrefix(ing, 'макарон') ||
    hasWordPrefix(ing, 'спагет') ||
    hasWordPrefix(ing, 'рожк') ||
    hasWordPrefix(ing, 'спирал') ||
    hasWordPrefix(ing, 'лапш') ||
    (hasWordPrefix(ing, 'паст') && !/(томат|карри|арахис|шоколад|кунжут|рыб|кревет|чесноч|переч|мисо|бобов|орех)/i.test(ing))
  ) {
    return (
      hasWordPrefix(prod, 'макарон') ||
      hasWordPrefix(prod, 'спагет') ||
      hasWordPrefix(prod, 'рожк') ||
      hasWordPrefix(prod, 'спирал') ||
      hasWordPrefix(prod, 'перь') ||
      hasWordPrefix(prod, 'ракушк') ||
      hasWordPrefix(prod, 'лапш')
    );
  }
  if (hasWordPrefix(ing, 'салатн') || ing.includes('листья салата') || ing.includes('салат зеленый') || ing.includes('листовой салат') || ing.includes('салат листовой') || ing.includes('салатный микс') || ing.includes('айсберг') || ing.includes('рукол')) {
    return (hasWordPrefix(prod, 'салат') && !prod.includes('продукт')) || hasWordPrefix(prod, 'айсберг') || hasWordPrefix(prod, 'рукол') || hasWordPrefix(prod, 'шпинат');
  }
  if (hasWordPrefix(ing, 'зелен') && !ing.includes('лук') && !ing.includes('горош') && !ing.includes('перец') && !ing.includes('яблок') && !ing.includes('чай') && !ing.includes('салат')) {
    return hasWordPrefix(prod, 'укроп') || hasWordPrefix(prod, 'петруш') || hasWordPrefix(prod, 'кинз') || (hasWordPrefix(prod, 'лук') && prod.includes('зелен'));
  }
  if (hasWordPrefix(ing, 'лимон') && !ing.includes('трава') && !ing.includes('цедр')) {
    return hasWordPrefix(prod, 'лимон');
  }
  if (hasWordPrefix(ing, 'лук')) {
    if (ing.includes('зелен')) return hasWordPrefix(prod, 'лук') && prod.includes('зелен');
    return hasWordPrefix(prod, 'лук') && !prod.includes('соус');
  }

  const roots = extractCoreRoots(ing);
  if (roots.length === 0) return false;
  return roots.every((r) => hasWordPrefix(prod, r));
}

export const PROFILE_EXCLUDES = {
  me: ['творог', 'кефир', 'тунец', 'икра трески', 'кабач', 'кускус', 'кус-кус', 'булгур'],
  her: [
    'гриб', 'шампиньон', 'вешенк', 'опята', 'лисичк', 'белые гриб', 'грузд', 'маслят', 'подосинов', 'подберез',
    'греч', 'говяд', 'свин', 'фарш', 'печен', 'морков', 'майонез', 'сырный соус', 'сырном соусе', 'подлив',
    'квашен', 'маринован', 'скумбр', 'сельд', 'пельмен', 'плов', 'кабач',
    'сыр', 'сыра', 'сыру', 'сыром', 'сыры', 'моцарелл', 'пармезан', 'чеддер', 'сулугуни', 'брынз', 'фета', 'фетакса', 'маскарпоне', 'рикотт', 'филадельфи',
    'жареный лук', 'жареного лука', 'жареным луком', 'жареные овощ', 'жареных овощ', 'овощи гриль', 'зажарк', 'овощное рагу'
  ],
  shared: [
    'творог', 'кефир', 'тунец', 'икра трески', 'кабач', 'кускус', 'кус-кус', 'булгур',
    'гриб', 'шампиньон', 'вешенк', 'опята', 'лисичк', 'белые гриб', 'грузд', 'маслят', 'подосинов', 'подберез',
    'греч', 'говяд', 'свин', 'фарш', 'печен', 'морков', 'майонез', 'сырный соус', 'сырном соусе', 'подлив',
    'квашен', 'маринован', 'скумбр', 'сельд', 'пельмен', 'плов',
    'сыр', 'сыра', 'сыру', 'сыром', 'сыры', 'моцарелл', 'пармезан', 'чеддер', 'сулугуни', 'брынз', 'фета', 'фетакса', 'маскарпоне', 'рикотт', 'филадельфи',
    'жареный лук', 'жареного лука', 'жареным луком', 'жареные овощ', 'жареных овощ', 'овощи гриль', 'зажарк', 'овощное рагу'
  ]
};

const DEFAULT_EXCLUDE_SUBCATEGORIES = ['Каши', 'Гренки', 'Попкорн', 'Лимонады', 'Напитки', 'Соусы', 'Заправки'];
const DEFAULT_EXCLUDE_TITLE_WORDS = ['заправка для', 'сухар', 'попкорн', 'домашний майонез', 'маринад', 'для детей', 'гренки'];

export function loadRecipes() {
  return JSON.parse(fs.readFileSync(RECIPES_PATH, 'utf8'));
}

let cachedIndex = null;

export function ensureRecipeIndex() {
  if (cachedIndex) return cachedIndex;
  const raw = loadRecipes();
  const catCounts = new Map();
  const subByMain = new Map();

  const items = raw.map((r, idx) => {
    const ings = r.ingredients_per_one_portion || [];
    const steps = r.cooking_steps || [];
    const titleLower = (r.title || '').toLowerCase();
    const ingNames = ings.map((i) => (i.name || '').toLowerCase());
    const fullText = `${titleLower} ${ingNames.join(' ')}`;
    const nonPantryIngs = ingNames.filter((name) => !isPantryIngredient(name));
    const nonPantryIngsNorm = nonPantryIngs.map((name) => normText(name));
    const estCost = parseFloat(r.shopping_info?.estimated_cost_budget || '0') || 0;
    const maxPortions = Math.max(1, parseFloat(r.shopping_info?.max_cookable_portions_from_budget_set || '1') || 1);
    const costPerPortion = estCost > 0 ? Math.round(estCost / maxPortions) : 0;
    const stepImagesCount = steps.filter((s) => Boolean(s.image_url)).length;

    const stepsText = steps.map((s) => (s.text || '').toLowerCase()).join(' ');
    // Девушка не ест обработанный (жареный/тушёный) лук и жареные овощи в принципе
    const hasCookedVegOrOnion =
      /(?:обжар|пожар|поджар|пережар|прижар|жарьте|жарим|жар[яи]|пассер|припус|зажар|карамелиз)\S*[^.!?]{0,45}(?:лук|овощ|помидор|томат|перец|перц|капуст|баклаж|броккол|цветн\S*\s+капуст|фасол\S*\s+струч)/i.test(
        `${titleLower} ${stepsText}`
      ) ||
      /(?:лук|овощ|помидор|томат|болгарск\S*\s+пер|капуст|баклаж)\S*[^.!?]{0,40}(?:обжар|пожар|поджар|пережар|жарьте|жарим|пассер|припус|до\s+мягкост|до\s+золотист|до\s+прозрачн)/i.test(
        `${titleLower} ${stepsText}`
      ) ||
      /(?:жарен\S*|тушен\S*|тушён\S*|печен\S*|запечен\S*|запечён\S*)\s+(?:лук|овощ|помидор|томат|капуст|перец|баклаж)/i.test(
        `${titleLower} ${stepsText}`
      );
    const excludeMe = PROFILE_EXCLUDES.me.some((ex) => fullText.includes(ex));
    const excludeHer = r.main_category === 'Супы' || PROFILE_EXCLUDES.her.some((ex) => fullText.includes(ex)) || hasCookedVegOrOnion;
    const usesOven = /(?:в\s+духовк|духовом\s+шкаф|разогрейте\s+духовк|включите\s+духовк|на\s+противн|в\s+духовке)/i.test(
      `${titleLower} ${stepsText}`
    ) && !/аэрогриль|без\s+духовки/i.test(`${titleLower} ${stepsText}`);
    let cookMethod = 'Сковородка';
    if (usesOven) cookMethod = 'Духовка';
    else if (/аэрогриль/i.test(`${titleLower} ${stepsText}`)) cookMethod = 'Аэрогриль';
    else if (r.main_category === 'Салаты' && !/обжар|сковород|отвар|кипящ/i.test(stepsText)) cookMethod = 'Без плиты';
    else if (/кастрюл|сотейник|отвар|вскипят|кипящ/i.test(stepsText) && !/сковород/i.test(stepsText)) cookMethod = 'Кастрюля';
    else if (!/сковород|плит|обжар|пожар|отвар|кипящ|туш/i.test(stepsText) && r.main_category === 'Закуски') cookMethod = 'Без плиты';

    if (r.main_category) {
      catCounts.set(r.main_category, (catCounts.get(r.main_category) || 0) + 1);
      if (!subByMain.has(r.main_category)) subByMain.set(r.main_category, new Map());
      if (r.subcategory) {
        const m = subByMain.get(r.main_category);
        m.set(r.subcategory, (m.get(r.subcategory) || 0) + 1);
      }
    }
    if (!subByMain.has('all')) subByMain.set('all', new Map());
    if (r.subcategory) {
      const allMap = subByMain.get('all');
      allMap.set(r.subcategory, (allMap.get(r.subcategory) || 0) + 1);
    }

    return {
      id: idx,
      raw: r,
      titleLower,
      ingNames,
      nonPantryIngs,
      nonPantryIngsNorm,
      fullText,
      costBudget: estCost,
      maxPortions,
      costPerPortion,
      kcal: parseFloat(r.kbzhu_per_100g?.['Калорийность'] || '0') || 0,
      protein: parseFloat(r.kbzhu_per_100g?.['Белки'] || '0') || 0,
      stepsCount: steps.length,
      stepImagesCount,
      hasStepImages: stepImagesCount > 0,
      excludeMe,
      excludeHer,
      excludeShared: excludeMe || excludeHer,
      usesOven,
      cookMethod
    };
  });

  const orderedMain = ['Салаты', 'Горячие блюда', 'Закуски', 'Супы'];
  const categories = [{ id: 'all', label: 'Все рецепты', count: items.length }];
  for (const name of orderedMain) {
    if (catCounts.has(name)) categories.push({ id: name, label: name, count: catCounts.get(name) });
  }
  for (const [name, count] of catCounts.entries()) {
    if (!orderedMain.includes(name)) categories.push({ id: name, label: name, count });
  }

  const subcategoriesByMain = {};
  for (const [mainKey, m] of subByMain.entries()) {
    subcategoriesByMain[mainKey] = Array.from(m.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);
  }

  cachedIndex = {
    items,
    meta: {
      total: items.length,
      categories,
      subcategoriesByMain
    }
  };
  return cachedIndex;
}

export function getRecipesMeta() {
  return ensureRecipeIndex().meta;
}

export function normalizeRecipeIngredient(ing) {
  if (!ing || typeof ing !== 'object') return ing;
  let num = parseFloat(String(ing.amount_per_one_portion ?? '').replace(',', '.'));
  let unit = String(ing.unit || '').trim();
  const unitLow = unit.toLowerCase();

  if (!Number.isNaN(num) && num > 0) {
    // Переводим доли килограммов и литров в граммы/мл
    if (unitLow === 'кг' || unitLow.startsWith('килограмм')) {
      if (num < 2) {
        num = num * 1000;
        unit = 'г';
      }
    } else if (unitLow === 'л' || unitLow.startsWith('литр')) {
      if (num < 2) {
        num = num * 1000;
        unit = 'мл';
      }
    }

    const uNow = unit.toLowerCase();
    if (uNow === 'г' || uNow.startsWith('грамм')) {
      num = num >= 20 ? Math.round(num / 5) * 5 : Math.max(1, Math.round(num));
      unit = 'г';
    } else if (uNow === 'мл' || uNow.startsWith('миллилитр')) {
      num = num >= 20 ? Math.round(num / 5) * 5 : Math.max(1, Math.round(num));
      unit = 'мл';
    } else if (
      uNow.startsWith('шт') ||
      uNow.includes('лож') ||
      uNow.startsWith('ст.') ||
      uNow.startsWith('ч.') ||
      uNow.startsWith('стакан') ||
      uNow.startsWith('ломт') ||
      uNow.startsWith('кусоч') ||
      uNow.startsWith('зубч') ||
      uNow.startsWith('пуч') ||
      uNow.startsWith('щеп') ||
      uNow.startsWith('вето')
    ) {
      // Отсекаем явные опечатки кратности (напр. 16.13 огурца на порцию)
      if (uNow.startsWith('шт') && num > 6) {
        num = Math.max(1, Math.min(3, Math.round(num / 8)));
      }
      if (num < 0.35) num = 0.25;
      else if (num < 0.75) num = 0.5;
      else if (num < 1.25) num = 1;
      else if (num < 1.75) num = 1.5;
      else num = Math.round(num * 2) / 2;

      if (uNow.startsWith('шт')) unit = 'шт.';
      else if (uNow.includes('ст.') || uNow.includes('столов')) unit = 'ст. л.';
      else if (uNow.includes('ч.') || uNow.includes('чайн')) unit = 'ч. л.';
      else if (uNow.startsWith('ломт')) unit = 'ломт.';
      else if (uNow.startsWith('зубч')) unit = 'зубч.';
      else if (uNow.startsWith('щеп')) unit = 'щеп.';
    } else {
      num = Math.round(num * 10) / 10;
    }

    return { ...ing, amount_per_one_portion: num, unit };
  }

  return {
    ...ing,
    unit: (unitLow === 'по вкусу' || unitLow.startsWith('част')) ? 'по вкусу' : unit
  };
}

export function getRecipeDetailById(id) {
  const num = Number(id);
  const { items } = ensureRecipeIndex();
  if (!Number.isInteger(num) || num < 0 || num >= items.length) return null;
  const item = items[num];
  const raw = item.raw || {};
  const cleanIngs = Array.isArray(raw.ingredients_per_one_portion)
    ? raw.ingredients_per_one_portion.map(normalizeRecipeIngredient)
    : [];
  return {
    id: item.id,
    ...raw,
    ingredients_per_one_portion: cleanIngs,
    cost_budget: item.costBudget,
    max_portions: item.maxPortions,
    cost_per_portion: item.costPerPortion,
    has_step_images: item.hasStepImages,
    step_images_count: item.stepImagesCount,
    excludeMe: item.excludeMe,
    excludeHer: item.excludeHer,
    excludeShared: item.excludeShared,
    usesOven: item.usesOven,
    cookMethod: item.cookMethod
  };
}

export function queryRecipesForWeb(params = {}) {
  const { items } = ensureRecipeIndex();
  const mainCategory = params.mainCategory || 'all';
  const subcategory = params.subcategory || 'all';
  const q = String(params.q || '').trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  const profile = params.profile || 'me';
  const safeOnly = params.safeOnly !== false && params.safeOnly !== '0' && params.safeOnly !== 'false';
  const noOven = params.noOven === true || params.noOven === '1' || params.noOven === 'true';
  const withStepImages = params.withStepImages === true || params.withStepImages === '1' || params.withStepImages === 'true';
  const onlyBasketMatch = params.onlyBasketMatch === true || params.onlyBasketMatch === '1' || params.onlyBasketMatch === 'true';
  const fullBasketOnly = params.fullBasketOnly === true || params.fullBasketOnly === '1' || params.fullBasketOnly === 'true';
  const maxPortionCost = Number(params.maxPortionCost) || 0;
  const sort = params.sort || 'default';
  const page = Math.max(1, Number(params.page) || 1);
  const limit = Math.min(60, Math.max(1, Number(params.limit) || 24));
  const basketProducts = Array.isArray(params.basketProducts)
    ? params.basketProducts
        .map((p) => {
          const name = typeof p === 'string' ? p : p?.name;
          return name ? { name, norm: normText(name) } : null;
        })
        .filter(Boolean)
    : [];
  const basketTerms = Array.isArray(params.basketTerms)
    ? params.basketTerms.map((s) => normText(s)).filter((s) => s.length >= 3)
    : String(params.basketTerms || '')
        .split(',')
        .map((s) => normText(s))
        .filter((s) => s.length >= 3);
  const hasBasketSignal = basketProducts.length > 0 || basketTerms.length > 0;
  if ((fullBasketOnly || onlyBasketMatch) && !hasBasketSignal) {
    return { total: 0, page: 1, limit, totalPages: 1, items: [] };
  }

  const seenUrls = new Set();
  const filtered = [];

  for (const item of items) {
    const r = item.raw;
    if (mainCategory !== 'all' && r.main_category !== mainCategory) continue;
    if (subcategory !== 'all' && r.subcategory !== subcategory) continue;
    if (noOven && item.usesOven) continue;
    if (withStepImages && !item.hasStepImages) continue;
    if (maxPortionCost > 0 && (item.costPerPortion <= 0 || item.costPerPortion > maxPortionCost)) continue;

    if (safeOnly) {
      if (profile === 'me' && item.excludeMe) continue;
      if (profile === 'her' && item.excludeHer) continue;
      if (profile === 'shared' && item.excludeShared) continue;
    }

    if (tokens.length > 0 && !tokens.every((t) => item.fullText.includes(t))) continue;

    let covered = 0;
    const missing = [];
    if (hasBasketSignal) {
      const nTotal = item.nonPantryIngsNorm.length;
      if (fullBasketOnly && nTotal === 0) continue;
      let abortedEarly = false;
      for (let idxIng = 0; idxIng < nTotal; idxIng++) {
        const ing = item.nonPantryIngsNorm[idxIng];
        const hit =
          basketProducts.length > 0
            ? basketProducts.some((p) => doesNormIngMatchNormProd(ing, p.norm))
            : basketTerms.some((kw) => hasWordPrefix(ing, kw));
        if (hit) {
          covered++;
        } else {
          if (fullBasketOnly) {
            abortedEarly = true;
            break;
          }
          missing.push(item.nonPantryIngs[idxIng]);
        }
      }
      if (abortedEarly) continue;
    }
    const coverageRatio =
      hasBasketSignal && item.nonPantryIngs.length > 0
        ? Number((covered / item.nonPantryIngs.length).toFixed(2))
        : 0;

    if (fullBasketOnly && (!hasBasketSignal || item.nonPantryIngs.length === 0 || covered < item.nonPantryIngs.length)) {
      continue;
    }
    if (onlyBasketMatch && (!hasBasketSignal || (coverageRatio < 0.35 && covered < 2))) continue;

    if (r.recipe_url) {
      if (seenUrls.has(r.recipe_url)) continue;
      seenUrls.add(r.recipe_url);
    }

    filtered.push({
      id: item.id,
      title: r.title,
      main_category: r.main_category,
      subcategory: r.subcategory,
      main_image_url: r.main_image_url,
      kbzhu: r.kbzhu_per_100g || {},
      kcal: item.kcal,
      protein: item.protein,
      cost_budget: item.costBudget,
      max_portions: item.maxPortions,
      cost_per_portion: item.costPerPortion,
      ingredients_count: (r.ingredients_per_one_portion || []).length,
      ingredients_preview: (r.ingredients_per_one_portion || []).slice(0, 5).map((i) => i.name),
      steps_count: item.stepsCount,
      step_images_count: item.stepImagesCount,
      has_step_images: item.hasStepImages,
      coverageRatio,
      matchedCount: covered,
      missing,
      excludeMe: item.excludeMe,
      excludeHer: item.excludeHer,
      excludeShared: item.excludeShared,
      usesOven: item.usesOven,
      cookMethod: item.cookMethod
    });
  }

  if (sort === 'basket' && hasBasketSignal) {
    filtered.sort(
      (a, b) =>
        b.coverageRatio - a.coverageRatio ||
        b.matchedCount - a.matchedCount ||
        (b.has_step_images ? 1 : 0) - (a.has_step_images ? 1 : 0) ||
        (a.cost_per_portion || 9999) - (b.cost_per_portion || 9999)
    );
  } else if (sort === 'portion-asc') {
    filtered.sort((a, b) => (a.cost_per_portion || 99999) - (b.cost_per_portion || 99999));
  } else if (sort === 'protein-desc') {
    filtered.sort((a, b) => b.protein - a.protein || b.step_images_count - a.step_images_count);
  } else if (sort === 'steps-asc') {
    filtered.sort((a, b) => (a.steps_count || 99) - (b.steps_count || 99) || b.step_images_count - a.step_images_count);
  } else {
    // По умолчанию поднимаем рецепты с фото шагов и более высоким совпадением с корзиной
    filtered.sort(
      (a, b) =>
        (hasBasketSignal ? b.coverageRatio - a.coverageRatio : 0) ||
        (b.has_step_images ? 1 : 0) - (a.has_step_images ? 1 : 0) ||
        b.step_images_count - a.step_images_count
    );
  }

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * limit;

  return {
    total,
    page: safePage,
    limit,
    totalPages,
    items: filtered.slice(start, start + limit)
  };
}

function formatKbzhu(kbzhu) {
  if (!kbzhu || !kbzhu['Калорийность']) return 'КБЖУ не указано';
  return `${kbzhu['Калорийность']} | Б:${kbzhu['Белки'] || '-'} Ж:${kbzhu['Жиры'] || '-'} У:${kbzhu['Углеводы'] || '-'}`;
}

export function searchRecipes(options = {}) {
  const {
    recipes = loadRecipes(),
    mainCategory = null,
    subcategories = null,
    excludeSubcategories = DEFAULT_EXCLUDE_SUBCATEGORIES,
    excludeTitleWords = DEFAULT_EXCLUDE_TITLE_WORDS,
    includeSoupsForHer = false,
    profile = 'me',
    extraExclude = [],
    mustHave = [],
    mustHaveAny = [],
    preferKeywords = [],
    minNonPantry = 3,
    maxIngredients = 9,
    minBudgetCost = 20,
    maxBudgetCost = 350,
    availableKeywords = [],
    limit = 15
  } = options;

  const excludes = [...(PROFILE_EXCLUDES[profile] || []), ...extraExclude].map((s) => s.toLowerCase());
  const mustList = mustHave.map((s) => s.toLowerCase());
  const mustAnyList = mustHaveAny.map((s) => s.toLowerCase());
  const preferList = preferKeywords.map((s) => s.toLowerCase());
  const availList = availableKeywords.map((s) => s.toLowerCase());
  const skipSoups = !includeSoupsForHer && (profile === 'her' || profile === 'shared');

  const matches = [];
  const seenUrls = new Set();

  for (const r of recipes) {
    if (r.recipe_url && seenUrls.has(r.recipe_url)) continue;
    if (mainCategory && r.main_category !== mainCategory) continue;
    if (skipSoups && r.main_category === 'Супы') continue;
    if (subcategories && !subcategories.includes(r.subcategory)) continue;
    if (excludeSubcategories.includes(r.subcategory)) continue;

    const ings = r.ingredients_per_one_portion || [];
    const steps = r.cooking_steps || [];
    if (ings.length === 0 || ings.length > maxIngredients || steps.length === 0) continue;

    const estCost = parseFloat(r.shopping_info?.estimated_cost_budget || '9999');
    const maxPortions = parseFloat(r.shopping_info?.max_cookable_portions_from_budget_set || '1') || 1;
    const costPerPortion = Number((estCost / Math.max(1, maxPortions)).toFixed(0));
    if (estCost < minBudgetCost || (maxBudgetCost && estCost > maxBudgetCost)) continue;

    // Отсекаем явные опечатки парсера с 9+ штуками или 9+ зубчиками на 1 порцию
    const hasGlitchAmount = ings.some((i) => {
      const amt = parseFloat(String(i.amount_per_one_portion || '0').replace(',', '.'));
      const unitLower = String(i.unit || '').toLowerCase();
      return !Number.isNaN(amt) && amt > 8 && (unitLower.startsWith('штук') || unitLower.startsWith('зубчик'));
    });
    if (hasGlitchAmount) continue;

    const titleLower = (r.title || '').toLowerCase();
    if (excludeTitleWords.some((w) => titleLower.includes(w))) continue;

    const ingNames = ings.map((i) => (i.name || '').toLowerCase());
    const fullText = titleLower + ' ' + ingNames.join(' ');

    // Проверка запрещённых продуктов
    if (excludes.some((ex) => fullText.includes(ex))) continue;

    // Проверка обязательных ингредиентов
    if (mustList.length > 0 && !mustList.every((m) => fullText.includes(m))) continue;
    if (mustAnyList.length > 0 && !mustAnyList.some((m) => fullText.includes(m))) continue;

    // Считаем покрытие по доступной базе/корзине (без базовых специй)
    const nonPantryIngs = ingNames.filter((name) => !BASE_PANTRY.some((b) => name.includes(b)));
    if (nonPantryIngs.length < minNonPantry) continue;

    let covered = 0;
    const missing = [];
    for (const ing of nonPantryIngs) {
      if (availList.length === 0 || availList.some((kw) => ing.includes(kw) || kw.includes(ing))) {
        covered++;
      } else {
        missing.push(ing);
      }
    }

    const preferHits = preferList.filter((kw) => fullText.includes(kw)).length;
    const ratio = nonPantryIngs.length > 0 ? covered / nonPantryIngs.length : 1;
    if (r.recipe_url) seenUrls.add(r.recipe_url);
    matches.push({
      title: r.title,
      main_category: r.main_category,
      subcategory: r.subcategory,
      recipe_url: r.recipe_url,
      main_image_url: r.main_image_url,
      kbzhu: r.kbzhu_per_100g,
      kbzhuText: formatKbzhu(r.kbzhu_per_100g),
      cost_budget: estCost,
      maxPortions,
      costPerPortion,
      ingredients: ings,
      nonPantryCount: nonPantryIngs.length,
      matchedCount: covered,
      preferHits,
      steps_count: steps.length,
      coverageRatio: Number(ratio.toFixed(2)),
      missing
    });
  }

  matches.sort(
    (a, b) =>
      b.coverageRatio - a.coverageRatio ||
      b.preferHits - a.preferHits ||
      b.matchedCount - a.matchedCount ||
      a.cost_budget - b.cost_budget
  );
  return matches.slice(0, limit);
}

function printResults(items, showMainCat = false) {
  items.forEach((r, i) => {
    const catLabel = showMainCat ? `${r.main_category} / ${r.subcategory}` : r.subcategory;
    console.log(
      `${i + 1}. ${r.title} [${catLabel}] | набор ~${r.cost_budget} ₽ (на ${r.maxPortions} порц., ~${r.costPerPortion} ₽/порц.) | шагов: ${r.steps_count} | покрытие ${(r.coverageRatio * 100).toFixed(0)}% | не хватает: ${r.missing.join(', ') || 'всё есть'}`
    );
    console.log(`   КБЖУ на 100 г: ${r.kbzhuText}`);
    console.log(
      `   На 1 порцию: ${r.ingredients.map((x) => `${x.name} (${x.amount_per_one_portion} ${x.unit})`).join(', ')}`
    );
    console.log(`   URL: ${r.recipe_url}`);
  });
}

// Если запущено напрямую из терминала
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const recipes = loadRecipes();
  const db = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));

  // Ключевые слова из нашей базы Магнита
  const magnitKeywords = [
    'курин', 'филе', 'грудк', 'голен', 'бедр', 'индейк', 'яйц', 'ветчин', 'фарш', 'минтай', 'треск', 'семг',
    'капуст', 'пекинск', 'огур', 'помидор', 'томат', 'перец', 'морков', 'салат', 'айсберг', 'рукол', 'шпинат',
    'укроп', 'петруш', 'зелен', 'лук', 'чеснок', 'редис', 'авокадо', 'свекл', 'брокколи', 'фасол', 'горошек', 'кукуруз', 'оливк',
    'рис', 'гречк', 'овсян', 'булгур', 'чечевиц', 'картоф', 'макарон', 'спагетт', 'рожк', 'перья', 'спирал', 'хлеб', 'лаваш', 'тортиль',
    'сыр', 'моцарелл', 'фета', 'брынз', 'сметан', 'йогурт', 'ряженк', 'молок', 'масл', 'майонез', 'кетчуп', 'горчиц', 'соев', 'терияки', 'банан', 'яблок', 'арахис', 'мед'
  ];

  console.log(`Всего рецептов в базе: ${recipes.length} | Товаров в Магните: ${db.products.length}\n`);

  console.log('=== 1. ТОП САЛАТЫ ДЛЯ ТЕБЯ (сытные и свежие, без творога/кефира/тунца/икры) ===');
  printResults(
    searchRecipes({
      recipes,
      mainCategory: 'Салаты',
      profile: 'me',
      availableKeywords: magnitKeywords,
      mustHaveAny: ['курин', 'грудк', 'филе', 'ветчин', 'яйц', 'капуст', 'огур', 'помидор', 'фасол', 'сыр'],
      preferKeywords: ['курин', 'грудк', 'пекинск', 'капуст', 'огур', 'помидор', 'яйц', 'сметан', 'сыр', 'кукуруз'],
      minNonPantry: 3,
      maxBudgetCost: 650,
      maxIngredients: 8,
      limit: 10
    })
  );

  console.log('\n=== 2. ТОП ГОРЯЧИЕ БЛЮДА ДЛЯ ТЕБЯ (курица/индейка/паста/картофель/рис) ===');
  printResults(
    searchRecipes({
      recipes,
      mainCategory: 'Горячие блюда',
      profile: 'me',
      availableKeywords: magnitKeywords,
      mustHaveAny: ['курин', 'грудк', 'филе', 'индейк', 'спагетт', 'макарон', 'рис', 'картоф', 'греч'],
      preferKeywords: ['курин', 'грудк', 'филе', 'спагетт', 'макарон', 'рис', 'картоф', 'сметан', 'сыр'],
      minNonPantry: 3,
      minBudgetCost: 45,
      maxBudgetCost: 450,
      maxIngredients: 8,
      limit: 8
    })
  );

  console.log('\n=== 3. БЫСТРЫЕ ПЕРЕКУСЫ (Бутерброды / Рулеты / Роллы) ===');
  printResults(
    searchRecipes({
      recipes,
      subcategories: ['Бутерброды', 'Рулеты', 'Роллы', 'Закуски из лаваша', 'Сэндвичи'],
      profile: 'me',
      availableKeywords: magnitKeywords,
      preferKeywords: ['лаваш', 'курин', 'яйц', 'сыр', 'ветчин', 'огур', 'помидор', 'хлеб'],
      minNonPantry: 3,
      minBudgetCost: 30,
      maxBudgetCost: 450,
      maxIngredients: 7,
      limit: 8
    })
  );

  console.log('\n=== 4. СОВМЕСТНЫЕ БЛЮДА (подходят и тебе, и девушке — без грибов, гречки, моркови, говядины, свинины, майонеза и простых яиц) ===');
  printResults(
    searchRecipes({
      recipes,
      profile: 'shared',
      extraExclude: ['яйц'],
      availableKeywords: magnitKeywords,
      mustHaveAny: ['курин', 'грудк', 'филе', 'индейк', 'макарон', 'спагетт', 'булгур', 'кускус', 'картоф', 'помидор', 'огур'],
      preferKeywords: ['курин', 'филе', 'макарон', 'спагетт', 'сметан', 'сыр', 'помидор'],
      minNonPantry: 3,
      minBudgetCost: 45,
      maxBudgetCost: 500,
      maxIngredients: 8,
      limit: 8
    }),
    true
  );
}
