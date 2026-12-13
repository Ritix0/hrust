// Логика калькулятора «Хруст» с тремя бюджетами (Мое, Девушка, Вместе) и памятью в localStorage

(() => {
  const STORAGE_KEY = 'hrust_budget_planner_v3';

  // Удаляем старые ключи с тестовой/вымышленной базой
  try {
    localStorage.removeItem('eda_budget_planner_v1');
    localStorage.removeItem('hrust_budget_planner_v2');
  } catch {}

  const OWNER_META = {
    all: { label: 'Общая сводка', dot: '#1f1b16', hint: 'Итог по всем трем корзинам и доля каждого' },
    me: { label: 'Мое', dot: 'var(--owner-me)', hint: 'Личные покупки и рацион для меня' },
    her: { label: 'Девушка', dot: 'var(--owner-her)', hint: 'Личный бюджет, покупки и рацион девушки' },
    shared: { label: 'Вместе', dot: 'var(--owner-shared)', hint: 'Общие продукты на двоих: салаты, мясо, заправки' }
  };

  const BUCKET_KEYS = ['me', 'her', 'shared'];

  const CATEGORY_COLORS = {
    protein: 'var(--cat-protein)',
    salad: 'var(--cat-salad)',
    carbs: 'var(--cat-carbs)',
    snack: 'var(--cat-snack)',
    dressing: 'var(--cat-dressing)'
  };

  const CATEGORY_LABELS = {
    protein: 'Белок и основа',
    salad: 'Овощи и салаты',
    carbs: 'Гарниры и крупы',
    snack: 'Готовые перекусы',
    dressing: 'Заправки и масла'
  };

  const FALLBACK_SVG =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120" fill="none">
        <rect width="120" height="120" fill="#efe9df"/>
        <circle cx="60" cy="60" r="28" stroke="#70675c" stroke-width="2"/>
        <path d="M46 60h28M60 46v28" stroke="#70675c" stroke-width="2" stroke-linecap="round"/>
      </svg>`
    );

  const DEFAULT_OWNER_LABELS = {
    all: 'Общая сводка',
    me: 'Мое',
    her: 'Девушка',
    shared: 'Вместе'
  };

  const DEFAULT_PANTRY_ITEMS = [
    { id: 'pantry-salt', name: 'Соль', productId: null },
    { id: 'pantry-pepper', name: 'Перец чёрный молотый', productId: null },
    { id: 'pantry-sugar', name: 'Сахар', productId: null },
    { id: 'pantry-bay', name: 'Лавровый лист', productId: null }
  ];

  const MEAL_SLOT_LABELS = {
    breakfast: 'Завтрак',
    lunch: 'Обед',
    dinner: 'Ужин',
    snack: 'Перекус'
  };

  function guessMealSlotFromTitle(title = '', mainCategory = '', subCategory = '') {
    const t = `${title} ${mainCategory} ${subCategory}`.toLowerCase();
    if (/яичниц|омлет|скрэмбл|каша|гренк|тост|сырник|оладь|блин|сэндвич|бутерброд/.test(t)) return 'breakfast';
    if (/салат|спагетти|паста|макарон/.test(t)) return 'dinner';
    if (/перекус|закуск|орех|рулет|ролл/.test(t) && !/бутерброд|сэндвич/.test(t)) return 'snack';
    return 'lunch';
  }

  function migrateMealsV12(
    existingMeals,
    starterMeals = [],
    shouldUpgradeV8 = false,
    shouldUpgradeV9 = false,
    shouldUpgradeV10 = false,
    shouldUpgradeV11 = false,
    shouldUpgradeV12 = false,
    shouldUpgradeV14 = false,
    shouldUpgradeV16 = false,
    shouldUpgradeV17 = false
  ) {
    if (!Array.isArray(existingMeals) || existingMeals.length === 0) {
      return (starterMeals || []).map((m) => ({ ...m, items: (m.items || []).map((i) => ({ ...i })) }));
    }
    const hasDayLayout = existingMeals.some((m) => Number(m.day) > 0);
    const hasMultiSnacks = existingMeals.some((m) => m.id === 'me-d2-snack1');
    const hasBatchPrep = existingMeals.some((m) => Boolean(m.prepLabel));
    const hasHeroMedia = existingMeals.some((m) => Array.isArray(m.quickSteps) && m.quickSteps.length > 0);
    const hasSplitPrep = existingMeals.some((m) => m.id === 'me-d1-prep' || m.id === 'me-d1-prep-gravy');
    if (
      ((shouldUpgradeV8 && !hasDayLayout) ||
        (shouldUpgradeV9 && !hasMultiSnacks) ||
        (shouldUpgradeV10 && !hasBatchPrep) ||
        (shouldUpgradeV11 && !hasHeroMedia) ||
        (shouldUpgradeV12 && !hasSplitPrep)) &&
      Array.isArray(starterMeals) &&
      starterMeals.length > 0
    ) {
      return starterMeals.map((m) => ({ ...m, items: (m.items || []).map((i) => ({ ...i })) }));
    }
    let result = existingMeals;
    if (shouldUpgradeV16 && Array.isArray(starterMeals) && !result.some((m) => m.id === 'me-d1-prep-gravy')) {
      const prepCards = starterMeals
        .filter((m) => m.id === 'me-d1-prep-gravy' || m.id === 'me-d1-prep-cutlets' || m.id === 'me-d1-prep-boil')
        .map((m) => ({ ...m, items: (m.items || []).map((i) => ({ ...i })) }));
      const starterDinner = starterMeals.find((m) => m.id === 'me-d1-dinner');
      const hadOldPrep = result.some((m) => m.id === 'me-d1-prep');
      const next = [];
      if (!hadOldPrep && prepCards.length > 0) {
        next.push(...prepCards);
      }
      result.forEach((m) => {
        if (m.id === 'me-d1-prep') {
          next.push(...prepCards);
        } else if (m.id === 'me-d1-dinner' && starterDinner) {
          next.push({
            ...m,
            stepNum: starterDinner.stepNum,
            prepLabel: starterDinner.prepLabel,
            title: starterDinner.title,
            subtitle: starterDinner.subtitle,
            heroImages: starterDinner.heroImages,
            quickSteps: starterDinner.quickSteps
          });
        } else {
          next.push(m);
        }
      });
      result = next;
    } else if (shouldUpgradeV14 && Array.isArray(starterMeals)) {
      const starterPrep = starterMeals.find((m) => m.id === 'me-d1-prep');
      if (starterPrep) {
        result = result.map((m) =>
          m.id === 'me-d1-prep'
            ? {
                ...m,
                subtitle: starterPrep.subtitle,
                quickSteps: starterPrep.quickSteps,
                prepBanner: starterPrep.prepBanner
              }
            : m
        );
      }
    }
    if (shouldUpgradeV17 && Array.isArray(starterMeals)) {
      const starterBoil = starterMeals.find((m) => m.id === 'me-d1-prep-boil');
      result = result.map((m) => {
        if (m.id === 'me-d1-prep-boil' && starterBoil) {
          return {
            ...m,
            quickSteps: starterBoil.quickSteps,
            prepChips: starterBoil.prepChips,
            prepBanner: starterBoil.prepBanner
          };
        }
        if ((m.id === 'me-d2-lunch' || m.id === 'me-d2-dinner') && Array.isArray(m.items)) {
          return {
            ...m,
            items: m.items.map((it) =>
              it.productId === '5ka-spaghetti-shebek-450' && Number(it.grams) === 80 ? { ...it, grams: 100 } : it
            )
          };
        }
        return m;
      });
    }
    return result;
  }

  function migrateCookPlanNoOven(list, starterList = [], shouldUpgrade = false) {
    if (!Array.isArray(list)) return starterList.map((x) => ({ ...x }));
    if (shouldUpgrade && Array.isArray(starterList) && starterList.length > 0) {
      const customItems = list.filter((item) => !String(item.uid || '').startsWith('starter-cook-'));
      return [
        ...starterList.map((x) => ({ ...x })),
        ...customItems.map((x) => ({
          ...x,
          mealSlot: x.mealSlot || guessMealSlotFromTitle(x.title, x.main_category, x.subcategory),
          cookMethod: x.cookMethod || 'Сковородка'
        }))
      ];
    }
    const starterById = new Map((starterList || []).map((x) => [Number(x.recipeId), x]));
    return list.map((item) => {
      const rid = Number(item.recipeId);
      if (rid === 8634 && starterById.has(8679)) return { ...starterById.get(8679) };
      if (rid === 7050 && starterById.has(2025)) return { ...starterById.get(2025) };
      const st = starterById.get(rid);
      return {
        ...item,
        mealSlot: item.mealSlot || st?.mealSlot || guessMealSlotFromTitle(item.title, item.main_category, item.subcategory),
        cookMethod: item.cookMethod || st?.cookMethod || 'Сковородка'
      };
    });
  }

  function cloneStarter() {
    const base = window.STARTER_DATA;
    return {
      syncRev: 0,
      settings: {
        starterSeedVersion: 19,
        planDays: base.settings.planDays,
        budgets: { ...base.settings.budgets },
        mySharePercent: base.settings.mySharePercent,
        ownerLabels: { ...DEFAULT_OWNER_LABELS },
        targets: {
          me: { ...base.settings.targets.me },
          her: { ...base.settings.targets.her }
        }
      },
      products: base.products.map((p) => ({ ...p })),
      carts: {
        me: { ...base.starterCarts.me },
        her: { ...base.starterCarts.her },
        shared: { ...base.starterCarts.shared }
      },
      bought: {
        me: {},
        her: {},
        shared: {}
      },
      pantryItems: DEFAULT_PANTRY_ITEMS.map((x) => ({ ...x })),
      mealsByOwner: {
        me: base.starterMealsByOwner.me.map((m) => ({ ...m, items: m.items.map((i) => ({ ...i })) })),
        her: base.starterMealsByOwner.her.map((m) => ({ ...m, items: m.items.map((i) => ({ ...i })) })),
        shared: base.starterMealsByOwner.shared.map((m) => ({ ...m, items: m.items.map((i) => ({ ...i })) }))
      },
      cookingPlanByOwner: {
        me: Array.isArray(base.starterCookingPlanByOwner?.me) ? base.starterCookingPlanByOwner.me.map((x) => ({ ...x })) : [],
        her: Array.isArray(base.starterCookingPlanByOwner?.her) ? base.starterCookingPlanByOwner.her.map((x) => ({ ...x })) : [],
        shared: Array.isArray(base.starterCookingPlanByOwner?.shared) ? base.starterCookingPlanByOwner.shared.map((x) => ({ ...x })) : []
      },
      mealPlanHistory: Array.isArray(base.starterMealPlanHistory)
        ? base.starterMealPlanHistory.map((h) => ({ ...h, dishes: [...(h.dishes || [])] }))
        : []
    };
  }

  // Синхронизирует цены и товары из свежего data.js/API с сохраненными пользовательскими данными
  function mergeLiveProducts(existingProducts, freshProducts) {
    if (!Array.isArray(freshProducts) || freshProducts.length === 0) return existingProducts || [];
    const byId = new Map((existingProducts || []).map((p) => [p.id, p]));
    const merged = freshProducts.map((fresh) => {
      const prev = byId.get(fresh.id);
      if (!prev) return { ...fresh };
      const prevHerEdited = Boolean(prev.herStatusEdited);
      const prevMyEdited = Boolean(prev.myStatusEdited);
      const nextHerStatus = prevHerEdited
        ? prev.herStatus || 'ok'
        : fresh.herStatus || 'ok';
      const nextHerNote = prevHerEdited
        ? prev.herNote || ''
        : fresh.herNote || '';
      const nextMyStatus = prevMyEdited
        ? prev.myStatus || 'ok'
        : fresh.myStatus || 'ok';
      const nextMyNote = prevMyEdited
        ? prev.myNote || ''
        : fresh.myNote || '';

      return {
        ...prev,
        price: fresh.price,
        oldPrice: fresh.oldPrice ?? null,
        image: fresh.image || prev.image,
        url: fresh.url || prev.url,
        note: fresh.note ?? prev.note,
        updatedAt: fresh.updatedAt || prev.updatedAt,
        kcal100: fresh.hasNutrition ? fresh.kcal100 : prev.kcal100,
        protein100: fresh.hasNutrition ? fresh.protein100 : prev.protein100,
        fat100: fresh.hasNutrition ? fresh.fat100 : prev.fat100,
        carbs100: fresh.hasNutrition ? fresh.carbs100 : prev.carbs100,
        hasNutrition: fresh.hasNutrition || prev.hasNutrition,
        herStatus: nextHerStatus,
        herNote: nextHerNote,
        myStatus: nextMyStatus,
        myNote: nextMyNote
      };
    });
    const freshIds = new Set(freshProducts.map((p) => p.id));
    for (const prev of existingProducts || []) {
      if (!freshIds.has(prev.id)) {
        merged.unshift(prev);
      }
    }
    return merged;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return cloneStarter();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.products)) return cloneStarter();
      const def = cloneStarter();
      const mergedProducts = mergeLiveProducts(parsed.products, window.STARTER_DATA.products);
      const needsSeedV2 = (parsed.settings?.starterSeedVersion || 0) < 2;
      const needsSeedV3 = (parsed.settings?.starterSeedVersion || 0) < 3;
      const needsSeedV4 = (parsed.settings?.starterSeedVersion || 0) < 4;
      const needsSeedV5 = (parsed.settings?.starterSeedVersion || 0) < 5;
      const needsSeedV6 = (parsed.settings?.starterSeedVersion || 0) < 6;
      const needsSeedV7 = (parsed.settings?.starterSeedVersion || 0) < 7;
      const needsSeedV8 = (parsed.settings?.starterSeedVersion || 0) < 8;
      const needsSeedV9 = (parsed.settings?.starterSeedVersion || 0) < 9;
      const needsSeedV10 = (parsed.settings?.starterSeedVersion || 0) < 10;
      const needsSeedV11 = (parsed.settings?.starterSeedVersion || 0) < 11;
      const needsSeedV12 = (parsed.settings?.starterSeedVersion || 0) < 12;
      const needsSeedV13 = (parsed.settings?.starterSeedVersion || 0) < 13;
      const needsSeedV14 = (parsed.settings?.starterSeedVersion || 0) < 14;
      const needsSeedV15 = (parsed.settings?.starterSeedVersion || 0) < 15;
      const needsSeedV16 = (parsed.settings?.starterSeedVersion || 0) < 16;
      const needsSeedV17 = (parsed.settings?.starterSeedVersion || 0) < 17;
      const needsSeedV18 = (parsed.settings?.starterSeedVersion || 0) < 18;
      const needsSeedV19 = (parsed.settings?.starterSeedVersion || 0) < 19;
      const oldMeCartEmpty = Object.keys((parsed.carts && parsed.carts.me) || {}).length === 0;
      const oldMeCookEmpty = !parsed.cookingPlanByOwner || !Array.isArray(parsed.cookingPlanByOwner.me) || parsed.cookingPlanByOwner.me.length === 0;
      const oldMeMealsEmpty = !parsed.mealsByOwner || !Array.isArray(parsed.mealsByOwner.me) || parsed.mealsByOwner.me.every((m) => !m.items || m.items.length === 0);

      // Миграция v3: заменяем майонез Слобода на обычный майонез «Здрава» (Киров)
      const swapMayoCart = (cartObj) => {
        const next = { ...(cartObj || {}) };
        if (needsSeedV3 && next['magnit-1000016691']) {
          const qty = next['magnit-1000016691'];
          delete next['magnit-1000016691'];
          if (!next['magnit-1000128696']) next['magnit-1000128696'] = qty;
        }
        return next;
      };
      const swapMayoMeals = (mealsArr) => {
        if (!Array.isArray(mealsArr)) return mealsArr;
        if (!needsSeedV3) return mealsArr;
        return mealsArr.map((m) => ({
          ...m,
          items: Array.isArray(m.items)
            ? m.items.map((it) => (it.productId === 'magnit-1000016691' ? { ...it, productId: 'magnit-1000128696' } : it))
            : []
        }));
      };

      const nextTargets = { ...def.settings.targets, ...(parsed.settings && parsed.settings.targets ? parsed.settings.targets : {}) };
      if (needsSeedV2 && nextTargets.me && nextTargets.me.kcal === 2300) {
        nextTargets.me = { ...def.settings.targets.me };
      }

      let migratedPantry = Array.isArray(parsed.pantryItems)
        ? parsed.pantryItems.map((x) => ({ ...x }))
        : DEFAULT_PANTRY_ITEMS.map((x) => ({ ...x }));
      if (needsSeedV6) {
        migratedPantry = migratedPantry.map((x) =>
          x.id === 'pantry-spices' || (x.name || '').toLowerCase() === 'лавровый лист и специи'
            ? { ...x, id: 'pantry-bay', name: 'Лавровый лист' }
            : x
        );
      }

      let meMealsFinal =
        needsSeedV2 && oldMeMealsEmpty
          ? def.mealsByOwner.me
          : swapMayoMeals((parsed.mealsByOwner && parsed.mealsByOwner.me) || def.mealsByOwner.me);
      if (needsSeedV7 && Array.isArray(meMealsFinal)) {
        const defSubById = new Map(def.mealsByOwner.me.map((m) => [m.id, m.subtitle]));
        meMealsFinal = meMealsFinal.map((m) => (defSubById.has(m.id) ? { ...m, subtitle: defSubById.get(m.id) } : m));
      }
      meMealsFinal = migrateMealsV12(meMealsFinal, def.mealsByOwner.me, needsSeedV8, needsSeedV9, needsSeedV10, needsSeedV11, needsSeedV12, needsSeedV14, needsSeedV16, needsSeedV17);

      const migratedBudgets = { ...def.settings.budgets, ...(parsed.settings && parsed.settings.budgets ? parsed.settings.budgets : {}) };
      if (needsSeedV18) {
        migratedBudgets.me = def.settings.budgets.me;
        migratedBudgets.her = def.settings.budgets.her;
        migratedBudgets.shared = def.settings.budgets.shared;
      }

      const nextState = {
        syncRev: Number(parsed.syncRev) || 1,
        settings: {
          ...def.settings,
          ...(parsed.settings || {}),
          starterSeedVersion: 19,
          mySharePercent: needsSeedV18 ? def.settings.mySharePercent : (parsed.settings?.mySharePercent ?? def.settings.mySharePercent),
          budgets: migratedBudgets,
          ownerLabels: { ...DEFAULT_OWNER_LABELS, ...(parsed.settings && parsed.settings.ownerLabels ? parsed.settings.ownerLabels : {}) },
          targets: nextTargets
        },
        products: mergedProducts,
        carts: {
          me: needsSeedV18 ? {} : (needsSeedV2 && oldMeCartEmpty ? def.carts.me : swapMayoCart(parsed.carts && parsed.carts.me)),
          her: (parsed.carts && parsed.carts.her) || {},
          shared: (needsSeedV18 || needsSeedV19) ? { ...def.carts.shared } : swapMayoCart(parsed.carts && parsed.carts.shared)
        },
        bought: {
          me: (parsed.bought && parsed.bought.me) || {},
          her: (parsed.bought && parsed.bought.her) || {},
          shared: (parsed.bought && parsed.bought.shared) || {}
        },
        pantryItems: migratedPantry,
        mealsByOwner: {
          me: meMealsFinal,
          her: (parsed.mealsByOwner && parsed.mealsByOwner.her) || def.mealsByOwner.her,
          shared: (needsSeedV18 || needsSeedV19)
            ? def.mealsByOwner.shared
            : (parsed.mealsByOwner && parsed.mealsByOwner.shared) || def.mealsByOwner.shared
        },
        cookingPlanByOwner: {
          me:
            needsSeedV2 && oldMeCookEmpty
              ? def.cookingPlanByOwner.me
              : migrateCookPlanNoOven((parsed.cookingPlanByOwner && parsed.cookingPlanByOwner.me) || def.cookingPlanByOwner.me, def.cookingPlanByOwner.me, needsSeedV13 || needsSeedV15),
          her: migrateCookPlanNoOven((parsed.cookingPlanByOwner && parsed.cookingPlanByOwner.her) || def.cookingPlanByOwner.her),
          shared: (needsSeedV18 || needsSeedV19)
            ? def.cookingPlanByOwner.shared
            : migrateCookPlanNoOven((parsed.cookingPlanByOwner && parsed.cookingPlanByOwner.shared) || def.cookingPlanByOwner.shared)
        },
        mealPlanHistory: Array.isArray(parsed.mealPlanHistory) ? parsed.mealPlanHistory : def.mealPlanHistory
      };
      if (needsSeedV3 || needsSeedV4 || needsSeedV5 || needsSeedV6 || needsSeedV7 || needsSeedV8 || needsSeedV9 || needsSeedV10 || needsSeedV11 || needsSeedV12 || needsSeedV13 || needsSeedV14 || needsSeedV15 || needsSeedV16 || needsSeedV17 || needsSeedV18 || needsSeedV19) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState)); } catch {}
      }
      return nextState;
    } catch {
      return cloneStarter();
    }
  }

  let state = loadState();
  let ui = {
    view: 'catalog',
    owner: 'all',
    targetBucket: 'shared',
    plannerOwner: 'shared',
    cookingDayFilter: 'all',
    category: 'all',
    store: 'all',
    sort: 'default',
    search: '',
    quickOnly: false,
    herOkOnly: false,
    hideBought: false
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRub(val) {
    return `${Math.round(val).toLocaleString('ru-RU')} ₽`;
  }

  function formatRubDecimal(val) {
    return `${val.toFixed(1).replace('.', ',')} ₽`;
  }

  function formatGrams(val) {
    return `${Math.round(val).toLocaleString('ru-RU')} г`;
  }

  function getOwnerLabel(key) {
    const labels = state.settings.ownerLabels || DEFAULT_OWNER_LABELS;
    return (labels[key] || OWNER_META[key]?.label || key).trim();
  }

  function getProductById(id) {
    return state.products.find((p) => p.id === id);
  }

  function storeDotClass(store) {
    if (store === 'Пятерочка') return 'is-5ka';
    if (store === 'Магнит') return 'is-magnit';
    return 'is-custom';
  }

  function showToast(message, isError = false) {
    const toast = document.getElementById('toastBanner');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.toggle('is-error', isError);
    toast.hidden = false;
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(() => {
      toast.hidden = true;
    }, 3200);
  }

  let serverSyncTimer = null;
  let serverSyncInFlight = false;
  let hasLocalApi = false;
  const PAGES_URL_KEY = 'hrust_pages_url_v1';

  function renderCloudStatus(mode, text) {
    const el = document.getElementById('cloudStatus');
    if (!el) return;
    const dotColor =
      mode === 'ok'
        ? 'var(--accent)'
        : mode === 'syncing'
        ? '#c28538'
        : mode === 'error'
        ? '#dc2626'
        : 'var(--text-muted)';
    el.innerHTML = `<span class="status-dot" style="background-color:${dotColor}"></span><span>${escapeHtml(text)}</span>`;
  }

  async function pushStateToServer(force = false) {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    const rev = Number(state.syncRev) || Date.now();
    if (hasLocalApi) {
      try {
        const resp = await fetch('/api/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rev, force, state })
        });
        const res = await resp.json();
        if (res && res.ok && res.rev) {
          state.syncRev = res.rev;
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
        } else if (res && res.stale && res.current && res.current.state) {
          applyServerState(res.current);
          return;
        }
      } catch {}
    }

    const cloud = window.HrustCloud;
    const pin = cloud ? cloud.getSavedPin() : '';
    if (cloud && pin) {
      try {
        renderCloudStatus('syncing', 'Облако: сохранение...');
        const cRes = await cloud.push(pin, Number(state.syncRev) || rev, state, force);
        if (cRes && cRes.ok) {
          state.syncRev = cRes.rev || state.syncRev;
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
          renderCloudStatus('ok', 'Облако Supabase: ок');
        } else if (cRes && cRes.stale && cRes.state) {
          applyServerState({ rev: cRes.rev, state: cRes.state });
          renderCloudStatus('ok', 'Облако Supabase: ок');
        } else if (cRes && cRes.needs_init) {
          const uRes = await cloud.unlock(pin, state);
          if (uRes && uRes.ok) renderCloudStatus('ok', 'Облако Supabase: ок');
        } else if (cRes && cRes.error) {
          renderCloudStatus('error', 'Облако: неверный PIN');
        }
      } catch {
        renderCloudStatus('error', 'Облако: нет связи');
      }
    }
  }

  function applyServerState(payload) {
    if (!payload || !payload.state) return false;
    const remote = payload.state;
    const def = cloneStarter();
    const mergedProducts = mergeLiveProducts(remote.products || [], window.STARTER_DATA.products);
    const remotePantry = Array.isArray(remote.pantryItems)
      ? remote.pantryItems.map((x) =>
          x.id === 'pantry-spices' || (x.name || '').toLowerCase() === 'лавровый лист и специи'
            ? { ...x, id: 'pantry-bay', name: 'Лавровый лист' }
            : { ...x }
        )
      : DEFAULT_PANTRY_ITEMS.map((x) => ({ ...x }));
    const remoteSeedVer = Number(remote.settings?.starterSeedVersion) || 0;
    let syncedMeals = remote.mealsByOwner || def.mealsByOwner;
    if (remoteSeedVer < 7 && Array.isArray(syncedMeals.me)) {
      const defSubById = new Map(def.mealsByOwner.me.map((m) => [m.id, m.subtitle]));
      syncedMeals = {
        ...syncedMeals,
        me: syncedMeals.me.map((m) => (defSubById.has(m.id) ? { ...m, subtitle: defSubById.get(m.id) } : m))
      };
    }
    syncedMeals = {
      ...syncedMeals,
      me: migrateMealsV12(syncedMeals.me, def.mealsByOwner.me, remoteSeedVer < 8, remoteSeedVer < 9, remoteSeedVer < 10, remoteSeedVer < 11, remoteSeedVer < 12, remoteSeedVer < 14, remoteSeedVer < 16, remoteSeedVer < 17),
      shared: remoteSeedVer < 19 ? def.mealsByOwner.shared : syncedMeals.shared || def.mealsByOwner.shared
    };
    const syncedCookPlan = {
      me: migrateCookPlanNoOven(remote.cookingPlanByOwner?.me || def.cookingPlanByOwner.me, def.cookingPlanByOwner.me, remoteSeedVer < 13 || remoteSeedVer < 15),
      her: migrateCookPlanNoOven(remote.cookingPlanByOwner?.her || def.cookingPlanByOwner.her),
      shared: remoteSeedVer < 19
        ? def.cookingPlanByOwner.shared
        : migrateCookPlanNoOven(remote.cookingPlanByOwner?.shared || def.cookingPlanByOwner.shared)
    };
    const syncedBudgets = { ...def.settings.budgets, ...(remote.settings?.budgets || {}) };
    if (remoteSeedVer < 18) {
      syncedBudgets.me = def.settings.budgets.me;
      syncedBudgets.her = def.settings.budgets.her;
      syncedBudgets.shared = def.settings.budgets.shared;
    }
    state = {
      syncRev: Number(payload.rev) || Number(remote.syncRev) || Date.now(),
      settings: {
        ...def.settings,
        ...(remote.settings || {}),
        starterSeedVersion: 19,
        mySharePercent: remoteSeedVer < 18 ? def.settings.mySharePercent : (remote.settings?.mySharePercent ?? def.settings.mySharePercent),
        budgets: syncedBudgets,
        ownerLabels: { ...DEFAULT_OWNER_LABELS, ...(remote.settings?.ownerLabels || {}) },
        targets: { ...def.settings.targets, ...(remote.settings?.targets || {}) }
      },
      products: mergedProducts,
      carts: {
        me: remoteSeedVer < 18 ? {} : remote.carts?.me || {},
        her: remote.carts?.her || {},
        shared: remoteSeedVer < 19 ? { ...def.carts.shared } : remote.carts?.shared || {}
      },
      bought: {
        me: remote.bought?.me || {},
        her: remote.bought?.her || {},
        shared: remote.bought?.shared || {}
      },
      pantryItems: remotePantry,
      mealsByOwner: syncedMeals,
      cookingPlanByOwner: syncedCookPlan,
      mealPlanHistory: Array.isArray(remote.mealPlanHistory) ? remote.mealPlanHistory : def.mealPlanHistory
    };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
    syncSettingsInputs();
    renderAll();
    updateRecipeSafeLabel();
    if (ui.view === 'recipes') fetchRecipes();
    if (recipeModal && !recipeModal.hidden && recipeState.activeDetail) renderRecipeModalBody();
    return true;
  }

  function saveState(skipServerSync = false) {
    try {
      if (!skipServerSync) {
        state.syncRev = Math.max(Date.now(), (Number(state.syncRev) || 0) + 1);
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      const status = document.getElementById('memoryStatus');
      if (status) {
        const now = new Date();
        const timeStr = now.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
        status.innerHTML = `<span class="status-dot"></span><span>Сохранено в ${timeStr}</span>`;
      }
      if (!skipServerSync) {
        clearTimeout(serverSyncTimer);
        serverSyncTimer = setTimeout(() => pushStateToServer(false), 180);
      }
    } catch (e) {
      console.error('Ошибка сохранения:', e);
    }
  }

  // Управление списком «Уже есть дома»
  function getPantryList() {
    if (!Array.isArray(state.pantryItems)) state.pantryItems = DEFAULT_PANTRY_ITEMS.map((x) => ({ ...x }));
    return state.pantryItems;
  }

  function isProductInPantry(productId) {
    if (!productId) return false;
    return getPantryList().some((item) => item.productId === productId);
  }

  function addProductToPantry(productId, removeFromBucket = null) {
    const p = getProductById(productId);
    if (!p) return;
    const list = getPantryList();
    // Запоминаем корзину, из которой продукт попал в «Уже есть дома»
    const foundInBucket = removeFromBucket || BUCKET_KEYS.find((k) => Number(state.carts?.[k]?.[productId]) > 0) || getTargetBucketForAdd();
    const existing = list.find((x) => x.productId === productId);
    if (!existing) {
      list.push({
        id: `pantry-${productId}`,
        productId: p.id,
        name: p.name,
        bucket: foundInBucket,
        image: p.image || '',
        url: p.url || ''
      });
    } else if (removeFromBucket) {
      existing.bucket = removeFromBucket;
    }
    const buckets = removeFromBucket ? [removeFromBucket] : BUCKET_KEYS;
    buckets.forEach((k) => {
      if (state.carts[k] && state.carts[k][productId]) delete state.carts[k][productId];
      if (state.bought?.[k] && state.bought[k][productId]) delete state.bought[k][productId];
    });
    saveState();
    renderAll();
    if (ui.view === 'recipes') fetchRecipes();
    if (recipeModal && !recipeModal.hidden && recipeState.activeDetail) renderRecipeModalBody();
    showToast(`«${p.name}» уже есть дома — из чека убрано, в рецептах учтено`);
  }

  function addCustomPantryItem(name) {
    const clean = String(name || '').trim();
    if (!clean) return;
    const list = getPantryList();
    const norm = clean.toLowerCase();
    if (list.some((x) => (x.name || '').toLowerCase() === norm)) {
      showToast(`«${clean}» уже есть в списке запасов`);
      return;
    }
    // Если похоже на конкретный товар в каталоге — свяжем id, иначе сохраняем как текстовый запас
    const matched = typeof findBestProductForIngredient === 'function'
      ? findBestProductForIngredient(clean, state.products, ui.owner)
      : null;
    list.push({
      id: `pantry-custom-${Date.now()}`,
      productId: null,
      name: clean,
      bucket: ui.owner !== 'all' ? ui.owner : ui.targetBucket,
      matchedProductId: matched ? matched.id : null
    });
    saveState();
    renderAll();
    if (ui.view === 'recipes') fetchRecipes();
    if (recipeModal && !recipeModal.hidden && recipeState.activeDetail) renderRecipeModalBody();
    showToast(`«${clean}» добавлено в «Уже есть дома»`);
  }

  function resolveReturnBucketForPantryItem(item, targetProd) {
    if (ui.owner !== 'all') return ui.owner;
    if (item && BUCKET_KEYS.includes(item.bucket)) return item.bucket;
    // Для старых записей без сохранённого bucket: проверяем стартовый набор и совместимость
    const pid = targetProd?.id || item?.productId || item?.matchedProductId;
    if (pid) {
      const starterOwner = BUCKET_KEYS.find((k) => Number(window.STARTER_DATA?.starterCarts?.[k]?.[pid]) > 0);
      if (starterOwner) return starterOwner;
    }
    if (targetProd) {
      const cShared = getCompatibility(targetProd, 'shared');
      const cMe = getCompatibility(targetProd, 'me');
      const cHer = getCompatibility(targetProd, 'her');
      if (cShared.status === 'avoid') {
        if (cMe.status !== 'avoid') return 'me';
        if (cHer.status !== 'avoid') return 'her';
      }
    }
    return getTargetBucketForAdd();
  }

  function movePantryItemToCart(pantryId) {
    const list = getPantryList();
    const idx = list.findIndex((x) => x.id === pantryId);
    if (idx === -1) return;
    const [item] = list.splice(idx, 1);

    let targetProd = item.productId ? getProductById(item.productId) : null;
    if (!targetProd && item.matchedProductId) targetProd = getProductById(item.matchedProductId);
    if (!targetProd && typeof findBestProductForIngredient === 'function') {
      targetProd = findBestProductForIngredient(item.name, state.products, ui.owner);
    }

    const targetBucket = resolveReturnBucketForPantryItem(item, targetProd);
    if (!state.carts[targetBucket]) state.carts[targetBucket] = {};

    if (targetProd) {
      state.carts[targetBucket][targetProd.id] = (Number(state.carts[targetBucket][targetProd.id]) || 0) + 1;
      saveState();
      renderAll();
      if (ui.view === 'recipes') fetchRecipes();
      if (recipeModal && !recipeModal.hidden && recipeState.activeDetail) renderRecipeModalBody();
      showToast(`«${targetProd.name}» добавлено в чек «${getOwnerLabel(targetBucket)}»`);
    } else {
      saveState();
      renderAll();
      if (ui.view === 'recipes') fetchRecipes();
      if (recipeModal && !recipeModal.hidden && recipeState.activeDetail) renderRecipeModalBody();
      showToast(`«${item.name}» закончилось и убрано из запасов — при необходимости добавь в базу`);
    }
  }

  function removeFromPantry(pantryId) {
    const list = getPantryList();
    state.pantryItems = list.filter((x) => x.id !== pantryId);
    saveState();
    renderAll();
    if (ui.view === 'recipes') fetchRecipes();
    if (recipeModal && !recipeModal.hidden && recipeState.activeDetail) renderRecipeModalBody();
  }

  function moveCartItemBucket(fromBucket, toBucket, productId) {
    if (!fromBucket || !toBucket || fromBucket === toBucket) return;
    if (!BUCKET_KEYS.includes(fromBucket) || !BUCKET_KEYS.includes(toBucket)) return;
    const qty = Number(state.carts?.[fromBucket]?.[productId]) || 0;
    if (qty <= 0) return;

    if (!state.carts[toBucket]) state.carts[toBucket] = {};
    state.carts[toBucket][productId] = (Number(state.carts[toBucket][productId]) || 0) + qty;
    delete state.carts[fromBucket][productId];

    if (state.bought?.[fromBucket]?.[productId]) {
      if (!state.bought[toBucket]) state.bought[toBucket] = {};
      state.bought[toBucket][productId] = true;
      delete state.bought[fromBucket][productId];
    }

    const p = getProductById(productId);
    const compat = getCompatibility(p || {}, toBucket);
    saveState();
    renderAll();
    if (ui.view === 'recipes') fetchRecipes();
    if (recipeModal && !recipeModal.hidden && recipeState.activeDetail) renderRecipeModalBody();
    if (compat.status === 'avoid') {
      showToast(`Перенесено в «${getOwnerLabel(toBucket)}» (${compat.note || 'не ест'})`, true);
    } else {
      showToast(`«${p ? p.name : 'Товар'}» перенесено в «${getOwnerLabel(toBucket)}»`);
    }
  }

  function toggleBought(bucketKey, productId) {
    if (!state.bought) state.bought = { me: {}, her: {}, shared: {} };
    if (!state.bought[bucketKey]) state.bought[bucketKey] = {};
    if (state.bought[bucketKey][productId]) {
      delete state.bought[bucketKey][productId];
    } else {
      state.bought[bucketKey][productId] = true;
    }
    saveState();
    renderBasket();
  }

  // Расчет одной корзины (me, her или shared)
  function computeBucket(ownerKey) {
    const days = Math.max(1, Number(state.settings.planDays) || 3);
    const dailyLimit = Math.max(0, Number(state.settings.budgets[ownerKey]) || 0);
    const totalLimit = dailyLimit * days;
    const cart = state.carts[ownerKey] || {};

    let totalCost = 0;
    let totalWeight = 0;
    let totalKcal = 0;
    let totalProtein = 0;
    let totalFat = 0;
    let totalCarbs = 0;
    let packCount = 0;
    let quickItemsCount = 0;

    const byCategory = {
      protein: 0,
      salad: 0,
      carbs: 0,
      snack: 0,
      dressing: 0
    };

    const entries = [];

    for (const [productId, qtyRaw] of Object.entries(cart)) {
      const qty = Number(qtyRaw) || 0;
      if (qty <= 0) continue;
      const product = getProductById(productId);
      if (!product) continue;

      const cost = product.price * qty;
      const weight = product.weight * qty;
      const factor = weight / 100;

      totalCost += cost;
      totalWeight += weight;
      totalKcal += (product.kcal100 || 0) * factor;
      totalProtein += (product.protein100 || 0) * factor;
      totalFat += (product.fat100 || 0) * factor;
      totalCarbs += (product.carbs100 || 0) * factor;
      packCount += qty;
      if (product.quickFridge) quickItemsCount += 1;

      const catKey = byCategory[product.category] !== undefined ? product.category : 'snack';
      byCategory[catKey] += cost;

      entries.push({ product, qty, cost, weight, ownerKey });
    }

    return {
      ownerKey,
      days,
      dailyLimit,
      totalLimit,
      totalCost,
      dailyCost: totalCost / days,
      totalWeight,
      dailyWeight: totalWeight / days,
      dailyKcal: totalKcal / days,
      dailyProtein: totalProtein / days,
      dailyFat: totalFat / days,
      dailyCarbs: totalCarbs / days,
      packCount,
      quickItemsCount,
      byCategory,
      entries
    };
  }

  function computeAllSummary() {
    const days = Math.max(1, Number(state.settings.planDays) || 3);
    const me = computeBucket('me');
    const her = computeBucket('her');
    const shared = computeBucket('shared');

    const myShare = Math.min(100, Math.max(0, Number(state.settings.mySharePercent) ?? 50)) / 100;
    const herShare = 1 - myShare;

    const combinedTotalCost = me.totalCost + her.totalCost + shared.totalCost;
    const combinedTotalLimit = me.totalLimit + her.totalLimit + shared.totalLimit;

    const myTotalWithShared = me.totalCost + shared.totalCost * myShare;
    const herTotalWithShared = her.totalCost + shared.totalCost * herShare;

    const myLimitWithShared = me.totalLimit + shared.totalLimit * myShare;
    const herLimitWithShared = her.totalLimit + shared.totalLimit * herShare;

    return {
      days,
      me,
      her,
      shared,
      myShare,
      herShare,
      combinedTotalCost,
      combinedTotalLimit,
      combinedDailyCost: combinedTotalCost / days,
      combinedPackCount: me.packCount + her.packCount + shared.packCount,
      myTotalWithShared,
      herTotalWithShared,
      myDailyWithShared: myTotalWithShared / days,
      herDailyWithShared: herTotalWithShared / days,
      myLimitWithShared,
      herLimitWithShared
    };
  }

  // Определяет статус продукта (ok / exception / avoid) для выбранного контура
  function getCompatibility(product, scopeKey) {
    const myS = product.myStatus || 'ok';
    const herS = product.herStatus || 'ok';

    if (scopeKey === 'me') {
      return { status: myS, note: product.myNote || '' };
    }
    if (scopeKey === 'her') {
      return { status: herS, note: product.herNote || '' };
    }
    if (scopeKey === 'shared') {
      if (myS === 'avoid' && herS === 'avoid') {
        return { status: 'avoid', note: `${product.myNote || 'Не ест 1-й'}; ${product.herNote || 'не ест 2-й'}` };
      }
      if (myS === 'avoid') {
        return { status: 'avoid', note: `${getOwnerLabel('me')}: ${product.myNote || 'не ест'}` };
      }
      if (herS === 'avoid') {
        return { status: 'avoid', note: `${getOwnerLabel('her')}: ${product.herNote || 'не ест'}` };
      }
      if (herS === 'exception') {
        return { status: 'exception', note: `${getOwnerLabel('her')}: ${product.herNote || 'исключение'}` };
      }
      return { status: 'ok', note: '' };
    }
    return { status: 'ok', note: '' };
  }

  function renderOwnerTabs() {
    const tabsEl = document.getElementById('ownerTabs');
    tabsEl.innerHTML = window.STARTER_DATA.owners
      .map((o) => {
        const active = ui.owner === o.id ? 'is-active' : '';
        const dot = OWNER_META[o.id].dot;
        const label = getOwnerLabel(o.id);
        return `
          <button class="owner-tab ${active}" data-owner="${escapeHtml(o.id)}" role="tab" aria-selected="${ui.owner === o.id}" title="Двойной клик для переименования" type="button">
            <span class="owner-dot" style="background:${dot}" aria-hidden="true"></span>
            <span>${escapeHtml(label)}</span>
          </button>
        `;
      })
      .join('');

    const hintMap = {
      all: 'Итог по всем трем корзинам и доля каждого',
      me: `Личные покупки и рацион: ${getOwnerLabel('me')}`,
      her: `Личный бюджет, покупки и рацион: ${getOwnerLabel('her')}`,
      shared: `Общие продукты на двоих: ${getOwnerLabel('shared')}`
    };
    document.getElementById('ownerHint').textContent = hintMap[ui.owner] || OWNER_META[ui.owner].hint;

    const labelMeEl = document.getElementById('labelBudgetMe');
    const labelHerEl = document.getElementById('labelBudgetHer');
    const labelSharedEl = document.getElementById('labelBudgetShared');
    if (labelMeEl) labelMeEl.textContent = getOwnerLabel('me');
    if (labelHerEl) labelHerEl.textContent = getOwnerLabel('her');
    if (labelSharedEl) labelSharedEl.textContent = getOwnerLabel('shared');

    const pillsHtml = BUCKET_KEYS.map((key) => {
      const active = ui.targetBucket === key ? 'is-active' : '';
      return `<button class="bucket-pill ${active}" data-target-bucket="${key}" aria-pressed="${ui.targetBucket === key}" type="button">${escapeHtml(getOwnerLabel(key))}</button>`;
    }).join('');
    document.getElementById('targetBucketPills').innerHTML = pillsHtml;

    const plannerPillsHtml = BUCKET_KEYS.map((key) => {
      const active = ui.plannerOwner === key ? 'is-active' : '';
      return `<button class="bucket-pill ${active}" data-planner-owner="${key}" aria-pressed="${ui.plannerOwner === key}" type="button">${escapeHtml(getOwnerLabel(key))}</button>`;
    }).join('');
    document.getElementById('plannerOwnerPills').innerHTML = plannerPillsHtml;
  }

  function renderSummary() {
    const all = computeAllSummary();
    const strip = document.getElementById('metricsStrip');
    const track = document.getElementById('allocationTrack');
    const legend = document.getElementById('allocationLegend');
    const allocTitle = document.getElementById('allocationTitle');
    const allocNote = document.getElementById('allocationNote');
    const allocNumbers = document.getElementById('allocationNumbers');

    if (ui.owner === 'all') {
      const totalDelta = all.combinedTotalLimit - all.combinedTotalCost;
      const isOverTotal = totalDelta < -0.5;
      const myDelta = all.myLimitWithShared - all.myTotalWithShared;
      const herDelta = all.herLimitWithShared - all.herTotalWithShared;

      strip.innerHTML = `
        <div class="stat-card is-highlight">
          <div class="stat-label">Вся закупка за ${all.days} дн.</div>
          <div class="stat-value mono ${isOverTotal ? 'is-over' : 'is-ok'}">${formatRub(all.combinedTotalCost)}</div>
          <div class="stat-meta ${isOverTotal ? 'is-negative' : 'is-positive'}">${
            isOverTotal
              ? `Превышение ${formatRub(Math.abs(totalDelta))} к лимиту ${formatRub(all.combinedTotalLimit)}`
              : `Запас +${formatRub(totalDelta)} из ${formatRub(all.combinedTotalLimit)}`
          }</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">${escapeHtml(getOwnerLabel('me'))} (+${Math.round(all.myShare * 100)}% общего)</div>
          <div class="stat-value mono">${formatRub(all.myTotalWithShared)}</div>
          <div class="stat-meta ${myDelta < 0 ? 'is-negative' : ''}">${formatRub(all.myDailyWithShared)} / день · лимит ${formatRub(all.myLimitWithShared)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">${escapeHtml(getOwnerLabel('her'))} (+${Math.round(all.herShare * 100)}% общего)</div>
          <div class="stat-value mono">${formatRub(all.herTotalWithShared)}</div>
          <div class="stat-meta ${herDelta < 0 ? 'is-negative' : ''}">${formatRub(all.herDailyWithShared)} / день · лимит ${formatRub(all.herLimitWithShared)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">${escapeHtml(getOwnerLabel('shared'))} (на двоих)</div>
          <div class="stat-value mono">${formatRub(all.shared.totalCost)}</div>
          <div class="stat-meta">${formatRub(all.shared.dailyCost)} / день · ${all.shared.packCount} уп в чеке</div>
        </div>
      `;

      allocTitle.textContent = `Распределение трех бюджетов за ${all.days} дн.`;
      allocNumbers.textContent = `${formatRub(all.combinedTotalCost)} / ${formatRub(all.combinedTotalLimit)}`;
      allocNote.textContent =
        totalDelta >= 0
          ? `Свободный остаток ${formatRub(totalDelta)}`
          : `Перерасход ${formatRub(Math.abs(totalDelta))}`;

      const denom = Math.max(all.combinedTotalLimit, all.combinedTotalCost, 1);
      const segments = [
        { label: getOwnerLabel('me'), val: all.me.totalCost, color: 'var(--owner-me)' },
        { label: getOwnerLabel('her'), val: all.her.totalCost, color: 'var(--owner-her)' },
        { label: getOwnerLabel('shared'), val: all.shared.totalCost, color: 'var(--owner-shared)' }
      ];

      track.innerHTML = segments
        .filter((s) => s.val > 0)
        .map(
          (s) =>
            `<div class="allocation-segment" style="width:${((s.val / denom) * 100).toFixed(2)}%;background:${s.color}" title="${escapeHtml(s.label)}: ${formatRub(s.val)}"></div>`
        )
        .join('');

      legend.innerHTML = segments
        .map(
          (s) =>
            `<span class="legend-item"><span class="legend-dot" style="background:${s.color}"></span><span>${escapeHtml(s.label)}</span><span class="mono">${formatRub(s.val)}</span></span>`
        )
        .join('');
    } else {
      const b = all[ui.owner];
      const deltaDaily = b.dailyLimit - b.dailyCost;
      const isOver = deltaDaily < -0.5;
      const totalDelta = b.totalLimit - b.totalCost;

      strip.innerHTML = `
        <div class="stat-card is-highlight">
          <div class="stat-label">${escapeHtml(getOwnerLabel(ui.owner))}: в день</div>
          <div class="stat-value mono ${isOver ? 'is-over' : b.totalCost > 0 ? 'is-ok' : ''}">${formatRub(b.dailyCost)}</div>
          <div class="stat-meta ${isOver ? 'is-negative' : b.totalCost > 0 ? 'is-positive' : ''}">${
            b.totalCost === 0
              ? `Лимит ${formatRub(b.dailyLimit)} / день`
              : isOver
              ? `Перерасход ${formatRub(Math.abs(deltaDaily))} сверх ${formatRub(b.dailyLimit)}`
              : `Запас +${formatRub(deltaDaily)} при лимите ${formatRub(b.dailyLimit)}`
          }</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Сумма корзины на ${b.days} дн.</div>
          <div class="stat-value mono">${formatRub(b.totalCost)}</div>
          <div class="stat-meta">Лимит ${formatRub(b.totalLimit)} · ${b.packCount} уп</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Калории в день</div>
          <div class="stat-value mono">${Math.round(b.dailyKcal).toLocaleString('ru-RU')} ккал</div>
          <div class="stat-meta">Б ${Math.round(b.dailyProtein)} · Ж ${Math.round(b.dailyFat)} · У ${Math.round(b.dailyCarbs)} г</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Объем еды в день</div>
          <div class="stat-value mono">${formatGrams(b.dailyWeight)}</div>
          <div class="stat-meta">${b.quickItemsCount} позиций без готовки</div>
        </div>
      `;

      allocTitle.textContent = `Корзина «${getOwnerLabel(ui.owner)}» по категориям`;
      allocNumbers.textContent = `${formatRub(b.totalCost)} / ${formatRub(b.totalLimit)}`;
      allocNote.textContent =
        b.totalCost === 0
          ? 'Добавьте продукты, чтобы увидеть раскладку'
          : totalDelta < 0
          ? `Превышение лимита на ${formatRub(Math.abs(totalDelta))}`
          : `Остаток ${formatRub(totalDelta)} на ${b.days} дн.`;

      const denom = Math.max(b.totalLimit, b.totalCost, 1);
      const segHtml = [];
      const legHtml = [];

      for (const [catKey, amount] of Object.entries(b.byCategory)) {
        if (amount <= 0) continue;
        const pct = (amount / denom) * 100;
        segHtml.push(
          `<div class="allocation-segment" style="width:${pct.toFixed(2)}%;background:${CATEGORY_COLORS[catKey]}" title="${escapeHtml(CATEGORY_LABELS[catKey])}: ${formatRub(amount)}"></div>`
        );
        legHtml.push(
          `<span class="legend-item"><span class="legend-dot" style="background:${CATEGORY_COLORS[catKey]}"></span><span>${escapeHtml(CATEGORY_LABELS[catKey])}</span><span class="mono">${formatRub(amount)}</span></span>`
        );
      }

      track.innerHTML = segHtml.join('');
      legend.innerHTML = legHtml.join('');
    }

    const basketBadgeVal = ui.owner === 'all' ? all.combinedPackCount : all[ui.owner].packCount;
    document.getElementById('navCountCatalog').textContent = state.products.length;
    document.getElementById('navCountBasket').textContent = basketBadgeVal;
    const mobBasketEl = document.getElementById('mobCountBasket');
    if (mobBasketEl) mobBasketEl.textContent = basketBadgeVal;
    const cookPlan = state.cookingPlanByOwner || { me: [], her: [], shared: [] };
    const cookCount =
      ui.owner === 'all'
        ? (cookPlan.me?.length || 0) + (cookPlan.her?.length || 0) + (cookPlan.shared?.length || 0)
        : (cookPlan[ui.plannerOwner]?.length || 0);
    document.getElementById('navCountMeals').textContent = cookCount;
    const mobMealsEl = document.getElementById('mobCountMeals');
    if (mobMealsEl) mobMealsEl.textContent = cookCount;
  }

  function renderCategoryTabs() {
    const container = document.getElementById('categoryTabs');
    container.innerHTML = window.STARTER_DATA.categories
      .map((c) => {
        const active = ui.category === c.id ? 'is-active' : '';
        return `<button class="cat-tab ${active}" data-cat="${escapeHtml(c.id)}" role="tab" aria-selected="${ui.category === c.id}" type="button">${escapeHtml(c.label)}</button>`;
      })
      .join('');
  }

  function renderCatalog() {
    const grid = document.getElementById('catalogGrid');
    const q = ui.search.trim().toLowerCase();
    const bucket = ui.targetBucket;

    if (state.products.length === 0) {
      grid.innerHTML = `
        <div class="empty-state-card">
          <div class="empty-state-icon" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/>
              <path d="M3 6h18"/>
              <path d="M12 11v6M9 14h6"/>
            </svg>
          </div>
          <h2 class="empty-state-title">База продуктов пока пуста</h2>
          <p class="empty-state-desc">Вымышленные товары удалены. Добавьте первый продукт вручную или загрузите реальную базу из Пятерочки и Магнита через JSON.</p>
          <div class="empty-state-actions">
            <button class="btn btn-primary" data-action="empty-add" type="button">Добавить первый продукт</button>
            <button class="btn btn-secondary" data-action="empty-import" type="button">Импорт JSON</button>
          </div>
        </div>
      `;
      return;
    }

    const scopeForPrefs = ui.owner === 'all' ? ui.targetBucket : ui.owner;

    const filtered = state.products.filter((p) => {
      if (ui.category !== 'all' && p.category !== ui.category) return false;
      if (ui.store !== 'all' && p.store !== ui.store) return false;
      if (ui.quickOnly && !p.quickFridge) return false;
      if (ui.herOkOnly && getCompatibility(p, scopeForPrefs).status === 'avoid') return false;
      if (q) {
        const hay = `${p.name} ${p.note || ''} ${p.herNote || ''} ${p.myNote || ''} ${p.store}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (ui.sort === 'price-asc') {
      filtered.sort((a, b) => a.price - b.price);
    } else if (ui.sort === 'per100-asc') {
      filtered.sort((a, b) => (a.price / Math.max(1, a.weight)) - (b.price / Math.max(1, b.weight)));
    } else if (ui.sort === 'protein-desc') {
      filtered.sort((a, b) => (b.protein100 || 0) - (a.protein100 || 0));
    }

    if (filtered.length === 0) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">По этим фильтрам ничего не нашлось. Попробуйте сбросить поиск или добавить новый продукт.</div>`;
      return;
    }

    grid.innerHTML = filtered
      .map((p) => {
        const activeQty = Number((state.carts[bucket] && state.carts[bucket][p.id]) || 0);
        const anyQty = BUCKET_KEYS.some((k) => Number((state.carts[k] && state.carts[k][p.id]) || 0) > 0);
        const price100 = p.weight > 0 ? (p.price / p.weight) * 100 : 0;
        const serving = p.servingWeight || 100;
        const priceServing = p.weight > 0 ? (p.price / p.weight) * serving : 0;
        const servingsInPack = serving > 0 ? Math.floor(p.weight / serving) : 1;
        const imgSrc = p.image || FALLBACK_SVG;
        const hasNut = Boolean(p.hasNutrition || p.kcal100 > 0 || p.protein100 > 0 || p.fat100 > 0 || p.carbs100 > 0);
        const discountPct = p.oldPrice && p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
        const portionSub = servingsInPack >= 4
          ? `${hasNut ? `${Math.round(((p.kcal100 || 0) * serving) / 100)} ккал · ` : ''}хватит на ${servingsInPack} раз`
          : hasNut
          ? `${Math.round(((p.kcal100 || 0) * serving) / 100)} ккал`
          : 'нет данных КБЖУ';

        const compat = getCompatibility(p, scopeForPrefs);
        const herTag =
          compat.status === 'avoid'
            ? '<span class="her-tag is-avoid">Не ест</span>'
            : compat.status === 'exception'
            ? '<span class="her-tag is-exception">Исключение</span>'
            : '';

        const herNoteBlock =
          compat.status !== 'ok' && compat.note
            ? `<p class="her-note-line is-${compat.status}">${escapeHtml(compat.note)}</p>`
            : '';

        const otherOwners = BUCKET_KEYS.filter((k) => k !== bucket && (state.carts[k]?.[p.id] || 0) > 0)
          .map((k) => `<span class="owner-mini-tag"><span class="owner-dot" style="width:6px;height:6px;background:${OWNER_META[k].dot}" aria-hidden="true"></span>${escapeHtml(getOwnerLabel(k))}: ${state.carts[k][p.id]}</span>`)
          .join('');

        return `
          <article class="product-card ${anyQty ? 'in-basket' : ''} ${compat.status === 'avoid' ? 'is-her-avoid' : ''}" data-id="${escapeHtml(p.id)}">
            <div class="product-top">
              <div class="product-thumb">
                <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(p.name)}" loading="lazy" decoding="async" onerror="this.onerror=null;this.src='${FALLBACK_SVG}'">
              </div>
              <div class="product-head">
                <div class="product-badges">
                  <span class="store-tag"><span class="store-dot ${storeDotClass(p.store)}"></span>${escapeHtml(p.store)}</span>
                  ${p.quickFridge ? '<span class="fridge-tag">Без готовки</span>' : ''}
                  ${discountPct > 0 ? `<span class="discount-tag">-${discountPct}%</span>` : ''}
                  ${herTag}
                </div>
                <h3 class="product-name">${
                  p.url
                    ? `<a href="${escapeHtml(p.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(p.name)}</a>`
                    : escapeHtml(p.name)
                }</h3>
              </div>
            </div>

            ${p.note ? `<p class="product-note">${escapeHtml(p.note)}</p>` : ''}
            ${herNoteBlock}

            <div class="product-specs">
              <div class="spec-item">
                <span class="spec-label">Упаковка · ${formatGrams(p.weight)}</span>
                <div class="spec-val mono">
                  <span>${formatRubDecimal(p.price)}${p.oldPrice && p.oldPrice > p.price ? `<span class="old-price">${formatRub(p.oldPrice)}</span>` : ''}</span>
                  <span class="spec-sub">${formatRubDecimal(price100)} / 100 г</span>
                </div>
              </div>
              <div class="spec-item">
                <span class="spec-label">Порция · ${formatGrams(serving)}</span>
                <div class="spec-val mono">
                  <span>${formatRubDecimal(priceServing)}</span>
                  <span class="spec-sub">${portionSub}</span>
                </div>
              </div>
            </div>

            <div class="product-macros">
              <span>На 100 г</span>
              <span class="mono">${
                hasNut
                  ? `${Math.round(p.kcal100)} ккал · Б ${p.protein100} · Ж ${p.fat100} · У ${p.carbs100}`
                  : 'КБЖУ не указано на сайте'
              }</span>
            </div>

            ${otherOwners ? `<div class="product-owners-line">${otherOwners}</div>` : ''}

            <div class="product-actions">
              <div class="icon-btn-group">
                <button class="icon-btn" data-action="edit" data-id="${escapeHtml(p.id)}" type="button" title="Редактировать" aria-label="Редактировать ${escapeHtml(p.name)}">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M12 20h9"/>
                    <path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/>
                  </svg>
                </button>
                <button class="icon-btn" data-action="delete" data-id="${escapeHtml(p.id)}" type="button" title="Удалить из базы" aria-label="Удалить ${escapeHtml(p.name)}">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M3 6h18"/>
                    <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/>
                    <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
                  </svg>
                </button>
              </div>

              <div class="product-actions-right">
                <button class="btn-pantry-toggle ${isProductInPantry(p.id) ? 'is-in-pantry' : ''}" data-action="pantry" data-id="${escapeHtml(p.id)}" type="button" title="${isProductInPantry(p.id) ? 'Уже есть дома — убрать из запасов' : 'Отметить что уже есть дома (соль, масло, соус)'}">${isProductInPantry(p.id) ? 'Дома ✓' : 'Есть'}</button>
                ${
                  activeQty === 0
                    ? `<button class="btn btn-secondary btn-sm" data-action="inc" data-bucket="${bucket}" data-id="${escapeHtml(p.id)}" type="button">В «${escapeHtml(getOwnerLabel(bucket))}»</button>`
                    : `<div class="stepper">
                        <button type="button" data-action="dec" data-bucket="${bucket}" data-id="${escapeHtml(p.id)}" aria-label="Уменьшить">−</button>
                        <span class="mono">${activeQty} уп</span>
                        <button type="button" data-action="inc" data-bucket="${bucket}" data-id="${escapeHtml(p.id)}" aria-label="Увеличить">+</button>
                      </div>`
                }
              </div>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function renderPantrySections() {
    const list = getPantryList();
    const badgeEl = document.getElementById('pantryCountBadge');
    if (badgeEl) badgeEl.textContent = `${list.length} поз.`;

    const gridEl = document.getElementById('pantryGrid');
    if (gridEl) {
      if (list.length === 0) {
        gridEl.innerHTML = '<div class="empty-state" style="padding:12px 0;grid-column:1/-1;">Домашних запасов пока нет — нажми «Есть» на масле, соусе или добавь специи выше</div>';
      } else {
        gridEl.innerHTML = list
          .map((item) => {
            const p = item.productId ? getProductById(item.productId) : null;
            const imgSrc = (p && p.image) || item.image || '';
            const titleText = (p && p.name) || item.name;
            const returnBucket = resolveReturnBucketForPantryItem(item, p);
            const bucketDot = item.bucket && OWNER_META[item.bucket]
              ? `<span class="owner-dot" style="width:7px;height:7px;flex-shrink:0;background:${OWNER_META[item.bucket].dot}" title="${escapeHtml(getOwnerLabel(item.bucket))}"></span>`
              : '';
            return `
              <div class="pantry-chip" data-pantry-id="${escapeHtml(item.id)}">
                <div class="pantry-chip-main">
                  ${imgSrc ? `<img class="pantry-chip-thumb" src="${escapeHtml(imgSrc)}" alt="" onerror="this.remove()">` : ''}
                  ${bucketDot}
                  <span class="pantry-chip-name" title="${escapeHtml(titleText)}">${escapeHtml(titleText)}</span>
                </div>
                <div class="pantry-chip-actions">
                  <button class="pantry-out-btn" data-pantry-to-cart="${escapeHtml(item.id)}" type="button" title="Закончилось — вернуть в «${escapeHtml(getOwnerLabel(returnBucket))}»">Закончилось</button>
                  <button class="pantry-del-btn" data-pantry-del="${escapeHtml(item.id)}" type="button" aria-label="Удалить из запасов" title="Убрать">×</button>
                </div>
              </div>
            `;
          })
          .join('');
      }
    }

    const tagsEl = document.getElementById('pantryAlwaysTags');
    if (tagsEl) {
      const alwaysBar = document.getElementById('pantryAlwaysBar');
      if (alwaysBar) alwaysBar.hidden = ui.view === 'basket';
      if (list.length === 0) {
        tagsEl.innerHTML = '<span style="font-size:12px;color:var(--text-muted);">Пока пусто — жми «Есть» на продуктах или добавляй специи в разделе «Чек закупки»</span>';
      } else {
        tagsEl.innerHTML = list
          .map((item) => {
            const p = item.productId ? getProductById(item.productId) : null;
            const titleText = (p && p.name) || item.name;
            return `<span class="pantry-mini-pill"><span class="pantry-mini-pill-dot" aria-hidden="true"></span><span>${escapeHtml(titleText)}</span></span>`;
          })
          .join('');
      }
    }
  }

  function renderBasket() {
    const all = computeAllSummary();
    const listEl = document.getElementById('basketList');
    const fridgeEl = document.getElementById('fridgeQuickList');
    const splitEl = document.getElementById('splitSummary');

    const keysToShow = ui.owner === 'all' ? BUCKET_KEYS : [ui.owner];
    document.getElementById('basketTitle').textContent =
      ui.owner === 'all'
        ? `Полный чек закупки на ${all.days} дн.`
        : `Чек «${getOwnerLabel(ui.owner)}» на ${all.days} дн.`;

    const boughtMap = state.bought || { me: {}, her: {}, shared: {} };
    let totalShopItems = 0;
    let boughtShopItems = 0;
    let boughtCostSum = 0;
    let remainingCostSum = 0;

    keysToShow.forEach((key) => {
      all[key].entries.forEach(({ product, cost }) => {
        totalShopItems += 1;
        if (boughtMap[key] && boughtMap[key][product.id]) {
          boughtShopItems += 1;
          boughtCostSum += cost;
        } else {
          remainingCostSum += cost;
        }
      });
    });

    const statsEl = document.getElementById('shopProgressStats');
    const fillEl = document.getElementById('shopProgressFill');
    const btnResetBought = document.getElementById('btnResetBought');
    const btnMoveBought = document.getElementById('btnMoveBoughtToPantry');
    if (statsEl) {
      if (totalShopItems === 0) {
        statsEl.textContent = 'Список покупок пуст — добавьте продукты в базе или перенесите из «Уже есть дома»';
      } else {
        statsEl.textContent = `Взято ${boughtShopItems} из ${totalShopItems} · в тележке ${formatRub(boughtCostSum)} · осталось ${formatRub(remainingCostSum)}`;
      }
    }
    if (fillEl) {
      const pct = totalShopItems > 0 ? Math.round((boughtShopItems / totalShopItems) * 100) : 0;
      fillEl.style.width = `${pct}%`;
    }
    if (btnResetBought) btnResetBought.hidden = boughtShopItems === 0;
    if (btnMoveBought) btnMoveBought.hidden = boughtShopItems === 0;

    const sectionsHtml = keysToShow
      .map((key) => {
        const b = all[key];
        if (b.entries.length === 0) {
          return `
            <div>
              <h3 class="basket-group-title">
                <span>${escapeHtml(getOwnerLabel(key))}</span>
                <span class="mono">0 ₽</span>
              </h3>
              <div class="empty-state" style="padding:12px 0">В этой корзине пока пусто</div>
            </div>
          `;
        }

        const bucketBought = boughtMap[key] || {};
        // В магазине некупленные показываем сверху, а уже положенные в тележку — ниже
        const sortedEntries = b.entries.slice().sort((x, y) => {
          const bx = bucketBought[x.product.id] ? 1 : 0;
          const by = bucketBought[y.product.id] ? 1 : 0;
          return bx - by;
        });

        const visibleEntries = ui.hideBought
          ? sortedEntries.filter(({ product }) => !bucketBought[product.id])
          : sortedEntries;

        const rows = visibleEntries.length === 0
          ? `<div class="empty-state" style="padding:12px 0">Всё из «${escapeHtml(getOwnerLabel(key))}» уже отмечено как купленное ✓</div>`
          : visibleEntries
          .map(({ product, qty, cost, weight }) => {
            const isBought = Boolean(bucketBought[product.id]);
            const imgSrc = product.image || FALLBACK_SVG;
            const compat = getCompatibility(product, key);
            const warnBadge =
              compat.status === 'avoid'
                ? ' · <span style="color:#b91c1c;font-weight:500">Не ест</span>'
                : compat.status === 'exception'
                ? ' · <span style="color:#9a4406;font-weight:500">Исключение</span>'
                : '';
            const kcalMeta = product.hasNutrition ? ` · ${Math.round(product.kcal100)} ккал/100 г` : '';
            const nameHtml = product.url
              ? `<a class="basket-name-link" href="${escapeHtml(product.url)}" target="_blank" rel="noopener noreferrer" title="Открыть товар в магазине"><span>${escapeHtml(product.name)}</span><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg></a>`
              : `<button class="basket-name-btn" type="button" data-action="edit" data-id="${escapeHtml(product.id)}" title="Открыть карточку товара"><span>${escapeHtml(product.name)}</span></button>`;
            const moveOptions = BUCKET_KEYS.map(
              (bk) => `<option value="${bk}" ${bk === key ? 'selected' : ''}>${bk === key ? `Корзина: ${escapeHtml(getOwnerLabel(bk))}` : `→ ${escapeHtml(getOwnerLabel(bk))}`}</option>`
            ).join('');
            return `
              <div class="basket-row ${isBought ? 'is-bought' : ''}">
                <button class="shop-check-btn ${isBought ? 'is-checked' : ''}" type="button" data-action="toggle-bought" data-bucket="${key}" data-id="${escapeHtml(product.id)}" aria-label="${isBought ? 'Снять отметку купленного' : 'Отметить как купленное'}" title="${isBought ? 'Взято в тележку' : 'Отметить: купил'}">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M20 6 9 17l-5-5"/>
                  </svg>
                </button>
                <button class="basket-thumb-btn" type="button" data-action="edit" data-id="${escapeHtml(product.id)}" title="Карточка и КБЖУ товара">
                  <img class="basket-thumb" src="${escapeHtml(imgSrc)}" alt="${escapeHtml(product.name)}" onerror="this.onerror=null;this.src='${FALLBACK_SVG}'">
                </button>
                <div class="basket-info">
                  <div class="basket-name">${nameHtml}</div>
                  <div class="basket-meta">
                    <span>${escapeHtml(product.store)} · ${formatRub(product.price)} за ${formatGrams(product.weight)}${kcalMeta}${warnBadge}</span>
                    <button class="basket-detail-btn" type="button" data-action="edit" data-id="${escapeHtml(product.id)}">Карточка</button>
                    <button class="basket-detail-btn" type="button" data-action="pantry" data-bucket="${key}" data-id="${escapeHtml(product.id)}" title="Уже есть дома — перенести в запасы и убрать из чека">Уже есть</button>
                    <select class="basket-move-select" data-action="move-bucket" data-bucket="${key}" data-id="${escapeHtml(product.id)}" aria-label="Переместить в другую корзину" title="Переместить товар в другую корзину">${moveOptions}</select>
                  </div>
                </div>
                <div class="stepper">
                  <button type="button" data-action="dec" data-bucket="${key}" data-id="${escapeHtml(product.id)}" aria-label="Уменьшить">−</button>
                  <span class="mono">${qty}</span>
                  <button type="button" data-action="inc" data-bucket="${key}" data-id="${escapeHtml(product.id)}" aria-label="Увеличить">+</button>
                </div>
                <div class="basket-weight mono">${formatGrams(weight)}</div>
                <div class="basket-price mono">${formatRub(cost)}</div>
              </div>
            `;
          })
          .join('');

        return `
          <div>
            <h3 class="basket-group-title">
              <span>${escapeHtml(getOwnerLabel(key))} (${b.packCount} уп)</span>
              <span class="mono">${formatRub(b.totalCost)}</span>
            </h3>
            ${rows}
          </div>
        `;
      })
      .join('');

    listEl.innerHTML = sectionsHtml;
    renderPantrySections();

    // Правая панель: кто сколько скидывается, текущий состав корзины и готовые перекусы
    const railTitle = document.getElementById('railBasketTitle');
    const railTotal = document.getElementById('railBasketTotal');
    const railMiniList = document.getElementById('railMiniList');

    if (ui.owner === 'all') {
      railTitle.textContent = `Вся закупка (${all.combinedPackCount} уп)`;
      railTotal.textContent = formatRub(all.combinedTotalCost);
    } else {
      railTitle.textContent = `Корзина «${getOwnerLabel(ui.owner)}»`;
      railTotal.textContent = formatRub(all[ui.owner].totalCost);
    }

    const railEntries = [];
    keysToShow.forEach((key) => {
      all[key].entries.forEach((entry) => railEntries.push(entry));
    });

    if (railEntries.length === 0) {
      railMiniList.innerHTML = `<div class="empty-state" style="padding:12px 0">Корзина пуста</div>`;
    } else {
      railMiniList.innerHTML = railEntries
        .map(({ product, qty, cost, ownerKey }) => {
          const ownerDot = `<span class="owner-dot" style="width:6px;height:6px;background:${OWNER_META[ownerKey].dot}"></span>`;
          const railName = product.url
            ? `<a class="rail-mini-link" href="${escapeHtml(product.url)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(product.name)} — открыть в магазине">${escapeHtml(product.name)}</a>`
            : `<button class="rail-mini-link" type="button" data-action="edit" data-id="${escapeHtml(product.id)}" title="${escapeHtml(product.name)}">${escapeHtml(product.name)}</button>`;
          return `
            <div class="rail-mini-row">
              ${ui.owner === 'all' ? ownerDot : ''}
              ${railName}
              <span class="rail-mini-meta mono">${qty} уп · ${formatRub(cost)}</span>
            </div>
          `;
        })
        .join('');
    }

    splitEl.innerHTML = `
      <div class="split-row">
        <div>
          <div>${escapeHtml(getOwnerLabel('me'))}</div>
          <div class="split-row-sub">Личное ${formatRub(all.me.totalCost)} + ${Math.round(all.myShare * 100)}% общего (${formatRub(all.shared.totalCost * all.myShare)})</div>
        </div>
        <div class="mono" style="font-weight:500">${formatRub(all.myTotalWithShared)}</div>
      </div>
      <div class="split-row">
        <div>
          <div>${escapeHtml(getOwnerLabel('her'))}</div>
          <div class="split-row-sub">Личное ${formatRub(all.her.totalCost)} + ${Math.round(all.herShare * 100)}% общего (${formatRub(all.shared.totalCost * all.herShare)})</div>
        </div>
        <div class="mono" style="font-weight:500">${formatRub(all.herTotalWithShared)}</div>
      </div>
      <div class="split-row">
        <div>
          <div>Итого на кассе за ${all.days} дн.</div>
          <div class="split-row-sub">В среднем ${formatRub(all.combinedDailyCost)} в день на двоих</div>
        </div>
        <div class="mono" style="font-weight:600;color:var(--accent)">${formatRub(all.combinedTotalCost)}</div>
      </div>
    `;

    // Готовые перекусы в выбранных корзинах
    const quickMap = new Map();
    keysToShow.forEach((key) => {
      all[key].entries.forEach(({ product, weight }) => {
        if (!product.quickFridge) return;
        const prev = quickMap.get(product.id) || { product, weight: 0 };
        prev.weight += weight;
        quickMap.set(product.id, prev);
      });
    });

    if (quickMap.size === 0) {
      fridgeEl.innerHTML = `<div class="empty-state" style="padding:12px 0">Нет продуктов с отметкой «Без готовки». Добавьте творог, кефир, бананы или огурцы.</div>`;
    } else {
      fridgeEl.innerHTML = Array.from(quickMap.values())
        .map(({ product, weight }) => {
          const serving = product.servingWeight || 100;
          const servingsTotal = Math.max(1, Math.floor(weight / serving));
          return `
            <div class="fridge-item">
              <span>${escapeHtml(product.name)}</span>
              <span class="mono" style="color:var(--text-secondary)">${servingsTotal} порц. по ${formatGrams(serving)}</span>
            </div>
          `;
        })
        .join('');
    }
  }

  function getMealSlotFromMealId(mealOrId = '', title = '') {
    if (mealOrId && typeof mealOrId === 'object') {
      if (mealOrId.slot) return mealOrId.slot;
      return getMealSlotFromMealId(mealOrId.id || '', mealOrId.title || '');
    }
    const raw = `${mealOrId} ${title}`.toLowerCase();
    if (raw.includes('breakfast') || raw.includes('завтрак')) return 'breakfast';
    if (raw.includes('lunch') || raw.includes('обед') || raw.includes('main')) return 'lunch';
    if (raw.includes('dinner') || raw.includes('ужин') || raw.includes('salad')) return 'dinner';
    if (raw.includes('snack') || raw.includes('перекус')) return 'snack';
    return 'lunch';
  }

  function isMealProductAvailable(product, owner) {
    if (!product) return { ok: false, label: 'Нет в чеке' };
    if (isProductInPantry(product.id) || findPantryMatchClient(product.name)) {
      return { ok: true, label: 'Есть дома' };
    }
    const inOwnCart = Number(state.carts?.[owner]?.[product.id] || 0) > 0;
    const inSharedCart = owner !== 'shared' && Number(state.carts?.shared?.[product.id] || 0) > 0;
    const ownBought = Boolean(state.bought?.[owner]?.[product.id] || (owner !== 'shared' && state.bought?.shared?.[product.id]));
    if (ownBought) return { ok: true, label: 'Куплено' };
    if (inOwnCart || inSharedCart) return { ok: true, label: 'В чеке' };
    const activeBasket = getActiveBasketProducts(owner);
    const firstWord = String(product.name || '').trim().split(/\s+/)[0] || product.name;
    const basketMatch =
      findBestProductForIngredient(product.name, activeBasket, owner) ||
      (firstWord && firstWord.length >= 3 ? findBestProductForIngredient(firstWord, activeBasket, owner) : null);
    if (basketMatch) {
      const matchBought = Boolean(state.bought?.[owner]?.[basketMatch.id] || state.bought?.shared?.[basketMatch.id]);
      return { ok: true, label: matchBought ? 'Куплено (аналог)' : 'В чеке (аналог)' };
    }
    return { ok: false, label: 'Добавить или проверить дома' };
  }

  function shortProductTitle(name = '') {
    const clean = String(name)
      .replace(/Пятёрочка|Магнит|\(.*?\)/gi, '')
      .replace(/\b\d+[.,]?\d*\s*(г|кг|мл|л|шт)\b/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    const parts = clean.split(' ');
    return parts.slice(0, 2).join(' ');
  }

  function buildIngChipHtml(product, grams, availLabel = '') {
    const thumbSrc = product.image || FALLBACK_SVG;
    const shortName = shortProductTitle(product.name) || product.name;
    return `
      <span class="meal-ing-chip" title="${escapeHtml(product.name)}${availLabel ? ` · ${escapeHtml(availLabel)}` : ''}">
        <img src="${escapeHtml(thumbSrc)}" alt="" onerror="this.onerror=null;this.src='${FALLBACK_SVG}'">
        <span>${escapeHtml(shortName)}</span>
        <span class="meal-ing-chip-grams mono">${grams}г</span>
      </span>
    `;
  }

  function buildMealCardHtml(meal, owner, cookList, calcRef, orderIndex = 0) {
    let mealCost = 0;
    let mealWeight = 0;
    let mealKcal = 0;
    let mealP = 0;
    let mealF = 0;
    let mealC = 0;

    const chips = [];
    const snackPreviews = [];

    const rowsHtml = (meal.items || [])
      .map((item, idx) => {
        const product = getProductById(item.productId);
        if (!product) return '';
        const grams = Number(item.grams) || 0;
        const itemCost = product.weight > 0 ? (product.price / product.weight) * grams : 0;
        const factor = grams / 100;

        mealCost += itemCost;
        mealWeight += grams;
        mealKcal += (product.kcal100 || 0) * factor;
        mealP += (product.protein100 || 0) * factor;
        mealF += (product.fat100 || 0) * factor;
        mealC += (product.carbs100 || 0) * factor;

        const avail = isMealProductAvailable(product, owner);
        const dotCls = avail.ok ? 'meal-item-owned-dot' : 'meal-item-owned-dot is-missing';
        const thumbSrc = product.image || FALLBACK_SVG;
        const shortName = shortProductTitle(product.name) || product.name;

        chips.push(buildIngChipHtml(product, grams, avail.label));

        snackPreviews.push(`
          <span class="snack-gallery-item" title="${escapeHtml(product.name)}">
            <img src="${escapeHtml(thumbSrc)}" alt="" onerror="this.onerror=null;this.src='${FALLBACK_SVG}'">
            <span>${escapeHtml(shortName)} · <strong>${grams}г</strong></span>
          </span>
        `);

        return `
          <div class="meal-item-row">
            <span class="meal-item-name-wrap" title="${escapeHtml(product.name)} · ${escapeHtml(avail.label)}">
              <img class="meal-item-thumb" src="${escapeHtml(thumbSrc)}" alt="" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_SVG}'">
              <span class="${dotCls}" aria-hidden="true"></span>
              <span class="meal-item-name">${escapeHtml(product.name)}</span>
            </span>
            <div class="meal-item-grams">
              <input class="mono" type="number" min="5" max="2000" step="5" value="${grams}" data-meal-id="${escapeHtml(meal.id)}" data-item-idx="${idx}" aria-label="Граммы для ${escapeHtml(product.name)}">
              <span style="font-size:12px;color:var(--text-muted)">г</span>
            </div>
            <span class="meal-item-cost mono">${formatRubDecimal(itemCost)}</span>
            <button class="icon-btn" style="width:28px;height:28px" type="button" data-action="remove-meal-item" data-meal-id="${escapeHtml(meal.id)}" data-item-idx="${idx}" title="Убрать ингредиент" aria-label="Убрать ингредиент">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round">
                <path d="M18 6 6 18M6 6l12 12"/>
              </svg>
            </button>
          </div>
        `;
      })
      .join('');

    if (calcRef) {
      calcRef.cost += mealCost;
      calcRef.weight += mealWeight;
      calcRef.kcal += mealKcal;
      calcRef.protein += mealP;
      calcRef.fat += mealF;
      calcRef.carbs += mealC;
    }

    const slotKey = getMealSlotFromMealId(meal);
    const isSnackCard = slotKey === 'snack';
    const mealDay = Number(meal.day) || 0;
    const linkedRecipes = isSnackCard
      ? []
      : cookList.filter((c) => {
          const cSlot = c.mealSlot || guessMealSlotFromTitle(c.title, c.main_category, c.subcategory);
          if (cSlot !== slotKey) return false;
          if (mealDay > 0) {
            const cDay = Number(c.day) || 0;
            return cDay === mealDay || cDay === 0;
          }
          return true;
        });

    let heroList = Array.isArray(meal.heroImages) ? meal.heroImages : [];
    if (!isSnackCard && heroList.length === 0 && linkedRecipes.length > 0) {
      heroList = linkedRecipes.slice(0, 2).map((r) => ({
        url: r.main_image_url,
        label: r.title,
        recipeId: r.recipeId
      }));
    }

    const heroMediaHtml = !isSnackCard && heroList.length > 0
      ? `<div class="meal-hero-media ${heroList.length > 1 ? 'is-double' : ''}">
          ${heroList
            .map((h) => `
              <button class="meal-hero-photo" type="button" data-open-recipe="${h.recipeId || ''}" title="Открыть пошаговый рецепт">
                <img src="${escapeHtml(fixRecipeImgUrl(h.url))}" alt="${escapeHtml(h.label || meal.title)}" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='${FALLBACK_SVG}'">
                <span class="meal-hero-caption">
                  <span>${escapeHtml(h.label || meal.title)}</span>
                  <span class="meal-hero-caption-action">Шаги рецепта →</span>
                </span>
              </button>
            `)
            .join('')}
        </div>`
      : '';

    const stepsHtml = !isSnackCard && Array.isArray(meal.quickSteps) && meal.quickSteps.length > 0
      ? `<ol class="meal-quick-steps">${meal.quickSteps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol>`
      : '';

    const prepBadge = meal.prepLabel
      ? `<div class="meal-prep-pill is-${escapeHtml(meal.prepTone || 'reheat')}">${escapeHtml(meal.prepLabel)}</div>`
      : '';

    const stepBadge = !isSnackCard && (meal.stepNum || orderIndex > 0)
      ? `<span class="meal-order-num">${escapeHtml(String(meal.stepNum || orderIndex))}</span>`
      : '';

    const itemCount = (meal.items || []).length;
    const editDetailsHtml = `
      <details class="meal-edit-details">
        <summary class="meal-edit-summary">
          <span>Изменить граммы или состав (${itemCount})</span>
          <span>Раскрыть ▾</span>
        </summary>
        <div class="meal-items">
          ${rowsHtml || '<div class="empty-state" style="padding:12px 0">Пока нет ингредиентов</div>'}
        </div>
        <div style="margin-top:10px;display:flex;justify-content:flex-end;">
          <button class="btn btn-secondary btn-sm" type="button" data-action="open-meal-add" data-meal-id="${escapeHtml(meal.id)}">
            + Ингредиент
          </button>
        </div>
      </details>
    `;

    if (isSnackCard) {
      return `
        <article class="meal-card is-snack">
          <div class="meal-header">
            <div>
              ${prepBadge}
              <h3 class="meal-title">${escapeHtml(meal.title)}</h3>
              <p class="meal-subtitle">${escapeHtml(meal.subtitle)}</p>
            </div>
            <div class="meal-cost mono">${formatRub(mealCost)}</div>
          </div>

          <div class="snack-gallery">
            ${snackPreviews.join('') || '<span class="empty-state" style="padding:4px 0">Пусто</span>'}
          </div>

          <div class="meal-macros mono">
            ${formatGrams(mealWeight)} · ${Math.round(mealKcal)} ккал · Б ${Math.round(mealP)} · Ж ${Math.round(mealF)} · У ${Math.round(mealC)}
          </div>

          ${editDetailsHtml}
        </article>
      `;
    }

    if (meal.isHeroWide) {
      return `
        <article class="meal-card is-hero-wide">
          <div class="meal-hero-layout">
            <div>
              ${heroMediaHtml}
              <div class="meal-header" style="margin-top:10px;">
                <div>
                  ${prepBadge}
                  <div class="meal-title-row">
                    ${stepBadge}
                    <h3 class="meal-title">${escapeHtml(meal.title)}</h3>
                  </div>
                  <p class="meal-subtitle">${escapeHtml(meal.subtitle)}</p>
                </div>
                <div class="meal-cost mono">${formatRub(mealCost)}</div>
              </div>
              <div class="meal-macros mono" style="margin-top:8px;">
                ${formatGrams(mealWeight)} · <strong>${Math.round(mealKcal)} ккал</strong> · Б ${Math.round(mealP)} · Ж ${Math.round(mealF)} · У ${Math.round(mealC)}
              </div>
            </div>
            <div style="display:flex;flex-direction:column;gap:12px;">
              ${stepsHtml}
              <div class="meal-ing-chips">${chips.join('')}</div>
              ${editDetailsHtml}
            </div>
          </div>
        </article>
      `;
    }

    if (meal.isPrepGuide) {
      const prepChipsHtml = (meal.prepChips || [])
        .map((pc) => {
          const p = getProductById(pc.productId);
          if (!p) return '';
          const avail = isMealProductAvailable(p, owner);
          return buildIngChipHtml(p, Number(pc.grams) || 0, avail.label);
        })
        .join('');
      return `
        <article class="meal-card">
          ${heroMediaHtml}

          <div class="meal-header">
            <div>
              ${prepBadge}
              <div class="meal-title-row">
                ${stepBadge}
                <h3 class="meal-title">${escapeHtml(meal.title)}</h3>
              </div>
              <p class="meal-subtitle">${escapeHtml(meal.subtitle)}</p>
            </div>
            <div class="meal-cost mono" style="font-size:12px;color:var(--text-secondary);">${escapeHtml(meal.prepCostLabel || 'В контейнеры')}</div>
          </div>

          ${stepsHtml}

          ${prepChipsHtml ? `<div class="meal-ing-chips">${prepChipsHtml}</div>` : ''}

          <div class="recipe-ready-banner is-ok" style="margin-top:auto;">
            ${escapeHtml(meal.prepBanner || 'Продукты учтены в порциях Дней 1, 2 и 3 — всего хватает из закупки')}
          </div>
        </article>
      `;
    }

    return `
      <article class="meal-card">
        ${heroMediaHtml}

        <div class="meal-header">
          <div>
            ${prepBadge}
            <div class="meal-title-row">
              ${stepBadge}
              <h3 class="meal-title">${escapeHtml(meal.title)}</h3>
            </div>
            <p class="meal-subtitle">${escapeHtml(meal.subtitle)}</p>
          </div>
          <div class="meal-cost mono">${formatRub(mealCost)}</div>
        </div>

        ${stepsHtml}

        <div class="meal-ing-chips">${chips.join('')}</div>

        <div class="meal-macros mono">
          ${formatGrams(mealWeight)} · <strong>${Math.round(mealKcal)} ккал</strong> · Б ${Math.round(mealP)} · Ж ${Math.round(mealF)} · У ${Math.round(mealC)}
        </div>

        ${editDetailsHtml}
      </article>
    `;
  }

  function renderPlanner() {
    const grid = document.getElementById('mealsGrid');
    const owner = ui.plannerOwner;
    const meals = state.mealsByOwner[owner] || [];
    const cookList = (state.cookingPlanByOwner && state.cookingPlanByOwner[owner]) || [];
    const dailyBudget = Number(state.settings.budgets?.[owner]) || 600;

    document.getElementById('plannerTitle').textContent = `Что готовить на ${state.settings.planDays} дн.: ${getOwnerLabel(owner)}`;
    renderCookingPlan();

    const hasDayStructure = meals.some((m) => Number(m.day) > 0);
    const totalCalc = { cost: 0, weight: 0, kcal: 0, protein: 0, fat: 0, carbs: 0 };

    if (!hasDayStructure) {
      const cardsHtml = meals.map((meal) => buildMealCardHtml(meal, owner, cookList, totalCalc)).join('');
      grid.innerHTML = `<div class="meals-grid">${cardsHtml}</div>`;
    } else {
      const dayNums = Array.from(new Set(meals.map((m) => Number(m.day) || 0))).sort((a, b) => a - b);
      const selectedFilter = String(ui.cookingDayFilter || 'all');
      const daysToShow =
        selectedFilter === 'all' || selectedFilter === '0'
          ? dayNums
          : dayNums.filter((d) => String(d) === selectedFilter);

      const DAY_DESCRIPTIONS = {
        1: 'Делай по порядку этапы ① → ② → ③ → ④ (каждый рецепт — свой отдельный блок) + 2 перекуса',
        2: 'Готовить не нужно (кроме 5-мин яичницы): достаём контейнеры, греем 3 мин (СВЧ / сковородка / аэрогриль) + 4 перекуса',
        3: 'Сэндвич в аэрогриле, греем оставшиеся котлеты и собираем салат «Нежный» за 4 мин + 4 перекуса'
      };
      const SHARED_DAY_DESCRIPTIONS = {
        1: 'С утра до вечера на двоих: ① сэндвичи за 3 мин → ② заготовка 1 кг филе и Улиток → ③ Цезарь → ④ сливочная паста + 3 перекуса',
        2: 'Без лишней возни: конверты из лаваша за 3 мин, стейк индейки с дольками картофеля и вторая часть пасты + 3 перекуса',
        3: 'Доедаем всё до крошки: рулетики из лаваша, ПП-шаурма, паста Перья с соусом «лисички» и свежим салатом + 3 перекуса'
      };

      grid.innerHTML = (daysToShow.length ? daysToShow : dayNums)
        .map((dayNum) => {
          const dayMeals = meals.filter((m) => (Number(m.day) || 0) === dayNum);
          const mainMeals = dayMeals.filter((m) => getMealSlotFromMealId(m) !== 'snack');
          const snackMeals = dayMeals.filter((m) => getMealSlotFromMealId(m) === 'snack');
          const dayCalc = { cost: 0, weight: 0, kcal: 0, protein: 0, fat: 0, carbs: 0 };
          const mainHtml = mainMeals.map((m, i) => buildMealCardHtml(m, owner, cookList, dayCalc, i + 1)).join('');
          const snacksHtml = snackMeals.map((m, i) => buildMealCardHtml(m, owner, cookList, dayCalc, i + 1)).join('');
          const snacksSection = snackMeals.length
            ? `<div class="day-snacks-section">
                <div class="day-snacks-header">
                  <h4 class="day-snacks-title">Мелкие перекусы дня (${snackMeals.length})</h4>
                  <span class="day-snacks-sub">Достал из холодильника / сделал бутерброд за 0–1 мин · никакого пустого хлеба</span>
                </div>
                <div class="day-snacks-grid">${snacksHtml}</div>
              </div>`
            : '';

          totalCalc.cost += dayCalc.cost;
          totalCalc.weight += dayCalc.weight;
          totalCalc.kcal += dayCalc.kcal;
          totalCalc.protein += dayCalc.protein;

          const dayTitle =
            dayNum === 1 && owner === 'me'
              ? 'Шаг 1 · Сегодня вечером (готовим заготовку 1 раз)'
              : dayNum === 1 && owner === 'shared'
              ? 'Шаг 1 · День 1 (с утра до вечера + дневная заготовка)'
              : dayNum > 0
              ? `Шаг ${dayNum} · День ${dayNum} (разогрев и сборка 2–5 мин)`
              : 'Общие блюда';
          const dayNote = owner === 'me' ? DAY_DESCRIPTIONS[dayNum] || '' : owner === 'shared' ? SHARED_DAY_DESCRIPTIONS[dayNum] || '' : '';
          const overBudget = dayCalc.cost > dailyBudget;
          const badgeText = overBudget
            ? `Выше лимита ${formatRub(dailyBudget)}`
            : `В лимите до ${formatRub(dailyBudget)}`;

          return `
            <section class="planner-day-group" data-planner-day="${dayNum}">
              <div class="planner-day-header">
                <div class="planner-day-header-left">
                  <div class="planner-day-title-row">
                    <h3 class="planner-day-title">${escapeHtml(dayTitle)}</h3>
                    ${dayNum > 0 ? `<span class="planner-day-badge ${overBudget ? 'is-over' : ''}">${escapeHtml(badgeText)}</span>` : ''}
                  </div>
                  ${dayNote ? `<p class="planner-day-note">${escapeHtml(dayNote)}</p>` : ''}
                </div>
                <div class="planner-day-stats mono">
                  <span><strong>${formatRub(dayCalc.cost)}</strong></span>
                  <span>·</span>
                  <span><strong>${Math.round(dayCalc.kcal)} ккал</strong></span>
                  <span>·</span>
                  <span>Б ${Math.round(dayCalc.protein)} · Ж ${Math.round(dayCalc.fat)} · У ${Math.round(dayCalc.carbs)}</span>
                </div>
              </div>
              ${mainMeals.length ? `<div class="meals-grid">${mainHtml}</div>` : ''}
              ${snacksSection}
            </section>
          `;
        })
        .join('');
    }

    const costLabelEl = document.getElementById('plannerTotalCostLabel');
    const macrosLabelEl = document.getElementById('plannerTotalMacrosLabel');
    const isSingleDay = ['1', '2', '3'].includes(String(ui.cookingDayFilter));
    if (costLabelEl) costLabelEl.textContent = isSingleDay ? `День ${ui.cookingDayFilter}: цена` : 'За выбранные дни';
    if (macrosLabelEl) macrosLabelEl.textContent = isSingleDay ? `День ${ui.cookingDayFilter}: КБЖУ` : 'Всего ккал · Б';

    document.getElementById('plannerTotalCost').textContent = formatRub(totalCalc.cost);
    document.getElementById('plannerTotalWeight').textContent = formatGrams(totalCalc.weight);
    document.getElementById('plannerTotalMacros').textContent = `${Math.round(totalCalc.kcal)} ккал · Б ${Math.round(totalCalc.protein)} г`;
    renderMealHistory();
  }

  function renderMealHistory() {
    const listEl = document.getElementById('mealHistoryList');
    const headEl = document.getElementById('mealHistoryHeading');
    const list = Array.isArray(state.mealPlanHistory) ? state.mealPlanHistory : [];
    if (headEl) headEl.textContent = `История 3-дневных меню (${list.length}) — что уже готовили`;
    if (!listEl) return;

    if (list.length === 0) {
      listEl.innerHTML = `<div class="empty-state" style="padding:12px 0;">Пока нет сохранённых циклов. Нажми «Сохранить в историю» наверху перед тем, как соберём следующие 3 дня.</div>`;
      return;
    }

    listEl.innerHTML = list
      .map((h) => {
        const dishesHtml = (h.dishes || [])
          .map((d) => `<span class="history-dish-tag">${escapeHtml(d)}</span>`)
          .join('');
        const hasSnapshot = Array.isArray(h.mealsSnapshot) && h.mealsSnapshot.length > 0;
        return `
          <article class="history-cycle-card">
            <div class="history-cycle-top">
              <div>
                <h4 class="history-cycle-title">${escapeHtml(h.title || '3-дневный цикл')}</h4>
                <div class="history-cycle-meta mono">${escapeHtml(h.dateLabel || '')} · ${h.totalCost ? formatRub(h.totalCost) : '—'}${h.avgKcal ? ` · ~${Math.round(h.avgKcal)} ккал/дн` : ''}</div>
              </div>
            </div>
            <div class="history-cycle-dishes">${dishesHtml}</div>
            <div class="history-cycle-actions">
              ${hasSnapshot ? `<button class="btn btn-secondary btn-sm" type="button" data-history-load="${escapeHtml(h.id)}">Загрузить снова</button>` : ''}
              <button class="btn btn-ghost btn-sm" type="button" data-history-del="${escapeHtml(h.id)}">Удалить</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function saveCurrentCycleToHistory() {
    const owner = ui.plannerOwner || 'me';
    const meals = (state.mealsByOwner && state.mealsByOwner[owner]) || [];
    const cookList = (state.cookingPlanByOwner && state.cookingPlanByOwner[owner]) || [];
    if (meals.length === 0 && cookList.length === 0) {
      showToast('Текущий план пуст — нечего сохранять', true);
      return;
    }
    let totalCost = 0;
    let totalKcal = 0;
    meals.forEach((m) => {
      (m.items || []).forEach((it) => {
        const p = getProductById(it.productId);
        if (!p) return;
        const g = Number(it.grams) || 0;
        if (p.weight > 0) totalCost += (p.price / p.weight) * g;
        totalKcal += ((p.kcal100 || 0) * g) / 100;
      });
    });
    const days = Math.max(1, Number(state.settings.planDays) || 3);
    const dishes = cookList.length
      ? cookList.map((c) => c.title)
      : meals.filter((m) => !m.isPrepGuide).map((m) => m.title);
    const list = Array.isArray(state.mealPlanHistory) ? state.mealPlanHistory : [];
    const nextNum = list.length + 1;
    const todayStr = new Date().toLocaleDateString('ru-RU');
    list.unshift({
      id: `cycle-${Date.now()}`,
      title: `Цикл №${nextNum} · ${getOwnerLabel(owner)}`,
      dateLabel: `сохранён ${todayStr}`,
      owner,
      daysCount: days,
      totalCost: Math.round(totalCost),
      avgKcal: Math.round(totalKcal / days),
      dishes: Array.from(new Set(dishes)).slice(0, 8),
      mealsSnapshot: meals.map((m) => ({ ...m, items: (m.items || []).map((i) => ({ ...i })) })),
      cookSnapshot: cookList.map((c) => ({ ...c }))
    });
    state.mealPlanHistory = list.slice(0, 30);
    saveState();
    renderMealHistory();
    const sec = document.getElementById('mealHistorySection');
    if (sec) sec.open = true;
    showToast(`Цикл №${nextNum} сохранён в историю`);
  }

  function renderPrefsBanner() {
    const banner = document.getElementById('prefsBanner');
    const titleEl = document.getElementById('prefsTitle');
    const subEl = document.getElementById('prefsSub');
    const gridEl = document.getElementById('prefsGrid');
    const filterLabel = document.getElementById('filterOkLabel');
    if (!banner || !gridEl) return;

    const scope = ui.owner === 'all' ? ui.targetBucket : ui.owner;
    if (filterLabel) {
      filterLabel.textContent = `Без нелюбимого (${getOwnerLabel(scope)})`;
    }

    if (ui.owner === 'all' && !ui.herOkOnly) {
      banner.hidden = true;
      return;
    }

    banner.hidden = false;
    if (scope === 'me') {
      titleEl.textContent = `Предпочтения: ${getOwnerLabel('me')}`;
      subEl.textContent = 'Упор на рис, салаты и сытное; майонез — обычный или сырный «Здрава»';
      gridEl.innerHTML = `
        <div class="prefs-col">
          <span class="prefs-badge is-ok">Основа</span>
          <p>Куриное филе, голени, яйца, рис (в приоритете) и гречка, ряженка, сыры, моцарелла, фасоль, картофель, салаты, обычный и сырный майонез «Здрава».</p>
        </div>
        <div class="prefs-col">
          <span class="prefs-badge is-avoid">Не добавлять и не подавать пустым</span>
          <p>Творог (кроме творожного сыра), кефир, тунец в банке, икра трески, кабачки, кускус, булгур, пустой хлеб без начинки (батон — только с маслом, сыром, яйцом, курицей или томатом) и чужой майонез (берём только «Здраву»).</p>
        </div>
        <div class="prefs-col">
          <span class="prefs-badge is-ok">Режим, цель и техника (175 см / 65 кг)</span>
          <p>Готовка в 1 день (дальше только сборка и разогрев: сковородка, микроволновка или аэрогриль, без духовки). 3–5 мелких перекусов в день, ~2 450 ккал и ~120 г белка до 600 ₽/день.</p>
        </div>
      `;
    } else if (scope === 'her') {
      titleEl.textContent = `Предпочтения: ${getOwnerLabel('her')}`;
      subEl.textContent = 'Любит макароны, кускус и булгур; чистое филе и свежие овощи';
      gridEl.innerHTML = `
        <div class="prefs-col">
          <span class="prefs-badge is-ok">Основа</span>
          <p>Чистое филе курицы, индейки и рыбы без костей, макароны, кускус, булгур, свежие овощи, выпечка, сметана и соус «Здрава» лисички со сметаной.</p>
        </div>
        <div class="prefs-col">
          <span class="prefs-badge is-avoid">Не добавлять</span>
          <p>Любой сыр (твёрдый, моцарелла, фета, плавленый, творожный), жареный/тушёный лук и любые жареные овощи (ест только свежими), гречка, грибы, кабачки, говядина, свинина, фарш, куски с кожей или хрящами, печень, морковь, квашеное, подливы, пельмени, плов, супы, сырный соус и обычный майонез.</p>
        </div>
        <div class="prefs-col">
          <span class="prefs-badge is-exception">Исключения</span>
          <p>Из майонезных соусов и грибов нравится «Здрава» лисички со сметаной. Рис редко, яйца — в выпечку или омлет с помидором, кетчуп чуть-чуть в бутербродах, творог редко.</p>
        </div>
      `;
    } else {
      titleEl.textContent = `Предпочтения для общей корзины (${getOwnerLabel('shared')})`;
      subEl.textContent = 'Исключено то, что не ест хотя бы один из вас';
      gridEl.innerHTML = `
        <div class="prefs-col">
          <span class="prefs-badge is-ok">Подходит обоим</span>
          <p>Филе курицы, индейки и рыбы без костей, макароны разных форм, картофель, свежие огурцы, томаты, капуста, зелень, лаваш, хлеб, сметана, масло и соус «Здрава» лисички со сметаной.</p>
        </div>
        <div class="prefs-col">
          <span class="prefs-badge is-avoid">Не добавлять в общее</span>
          <p>Любой сыр, творог, кефир, тунец в банке, икра трески, кускус, булгур, жареный лук и любые жареные/тушёные овощи (девушка ест овощи только свежими), гречка, грибы, кабачки, говядина, свинина, фарш, кости/хрящи, печень, морковь, квашеное, сырный соус и обычный майонез.</p>
        </div>
        <div class="prefs-col">
          <span class="prefs-badge is-exception">Исключения</span>
          <p>Соус «Здрава» лисички со сметаной нравится обоим; рис редко, яйца в выпечку, кетчуп чуть-чуть. Техника: сковородка, кастрюля и аэрогриль (без духовки).</p>
        </div>
      `;
    }
  }

  function renderAll() {
    renderOwnerTabs();
    renderSummary();
    renderPrefsBanner();
    renderCategoryTabs();
    renderCatalog();
    renderBasket();
    renderPlanner();
  }

  function toggleMobileSidebar(forceState) {
    const sidebar = document.getElementById('sidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    const menuBtn = document.getElementById('btnMobileMenu');
    const next = typeof forceState === 'boolean' ? forceState : !sidebar.classList.contains('is-open');
    sidebar.classList.toggle('is-open', next);
    backdrop.hidden = !next;
    menuBtn.setAttribute('aria-expanded', String(next));
  }

  function switchView(viewName) {
    ui.view = viewName;
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.view === viewName);
    });
    document.querySelectorAll('.mob-nav-btn').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.view === viewName);
    });
    document.querySelectorAll('.view-section').forEach((sec) => {
      sec.classList.toggle('is-active', sec.id === `view-${viewName}`);
    });
    const alwaysBar = document.getElementById('pantryAlwaysBar');
    if (alwaysBar) alwaysBar.hidden = viewName === 'basket';

    const titles = {
      catalog: ['База продуктов', 'Цены за упаковку, расчет на 100 г и быстрое добавление своих позиций'],
      basket: ['Чек закупки', 'Раздельные чеки для тебя, девушки и общей корзины на 3 дня'],
      planner: ['Что готовить', 'План блюд из рецептов на 3 дня, порции и продукты к закупке'],
      recipes: ['Рецепты', 'Каталог блюд с фильтрами, подборкой под чек и пошаговыми фото']
    };
    const [title, sub] = titles[viewName] || titles.catalog;
    document.getElementById('pageTitle').textContent = title;
    document.getElementById('pageSubtitle').textContent = sub;

    if (viewName === 'recipes') {
      updateRecipeSafeLabel();
      fetchRecipes();
    }
    if (viewName === 'planner') {
      renderPlanner();
    }

    toggleMobileSidebar(false);
  }

  function updateCart(bucketKey, productId, delta) {
    if (!state.carts[bucketKey]) state.carts[bucketKey] = {};
    const current = Number(state.carts[bucketKey][productId]) || 0;
    const next = Math.max(0, current + delta);
    if (next === 0) {
      delete state.carts[bucketKey][productId];
      if (state.bought && state.bought[bucketKey]) delete state.bought[bucketKey][productId];
    } else {
      state.carts[bucketKey][productId] = next;
    }
    if (delta > 0) {
      const compat = getCompatibility(getProductById(productId) || {}, bucketKey);
      if (compat.status === 'avoid') {
        showToast(`Ограничение: ${compat.note || 'не ест'}`, true);
      } else if (compat.status === 'exception') {
        showToast(`Исключение: ${compat.note || 'можно редко'}`);
      }
    }
    saveState();
    renderAll();
    if (ui.view === 'recipes') fetchRecipes();
    if (!recipeModal?.hidden && recipeState.activeDetail) renderRecipeModalBody();
  }

  // Модальное окно продукта
  const productModal = document.getElementById('productModal');
  const productForm = document.getElementById('productForm');
  let lastTriggerEl = null;

  function openProductModal(product = null) {
    lastTriggerEl = document.activeElement;
    document.getElementById('modalTitle').textContent = product ? 'Редактировать продукт' : 'Добавить продукт в базу';
    document.getElementById('fieldId').value = product ? product.id : '';
    document.getElementById('fieldName').value = product ? product.name : '';
    document.getElementById('fieldStore').value = product ? product.store : 'Пятерочка';
    document.getElementById('fieldCategory').value = product ? product.category : 'salad';
    document.getElementById('fieldPrice').value = product ? product.price : '';
    document.getElementById('fieldWeight').value = product ? product.weight : '';
    document.getElementById('fieldServing').value = product ? product.servingWeight || 150 : 150;
    document.getElementById('fieldKcal').value = product ? product.kcal100 : '';
    document.getElementById('fieldProtein').value = product ? product.protein100 : 0;
    document.getElementById('fieldFat').value = product ? product.fat100 : 0;
    document.getElementById('fieldCarbs').value = product ? product.carbs100 : 0;
    document.getElementById('fieldImage').value = product ? product.image || '' : '';
    document.getElementById('fieldImagePreset').value = '';
    document.getElementById('fieldNote').value = product ? product.note || '' : '';
    document.getElementById('fieldHerStatus').value = product ? product.herStatus || 'ok' : 'ok';
    document.getElementById('fieldHerNote').value = product ? product.herNote || '' : '';
    document.getElementById('fieldQuickFridge').checked = Boolean(product && product.quickFridge);
    productModal.hidden = false;
    document.getElementById('fieldName').focus();
  }

  function closeProductModal() {
    productModal.hidden = true;
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus();
    }
  }

  document.getElementById('fieldImagePreset').addEventListener('change', (e) => {
    if (e.target.value) document.getElementById('fieldImage').value = e.target.value;
  });

  productForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = document.getElementById('fieldId').value.trim();
    const protein = Number(document.getElementById('fieldProtein').value) || 0;
    const fat = Number(document.getElementById('fieldFat').value) || 0;
    const carbs = Number(document.getElementById('fieldCarbs').value) || 0;
    const kcalRaw = document.getElementById('fieldKcal').value;
    const kcal = kcalRaw === '' ? Math.round(protein * 4 + fat * 9 + carbs * 4) : Number(kcalRaw) || 0;

    const item = {
      id: id || `custom-${Date.now()}`,
      name: document.getElementById('fieldName').value.trim(),
      store: document.getElementById('fieldStore').value,
      category: document.getElementById('fieldCategory').value,
      price: Number(document.getElementById('fieldPrice').value) || 0,
      weight: Number(document.getElementById('fieldWeight').value) || 100,
      unit: 'г',
      servingWeight: Number(document.getElementById('fieldServing').value) || 100,
      kcal100: kcal,
      protein100: protein,
      fat100: fat,
      carbs100: carbs,
      image: document.getElementById('fieldImage').value.trim(),
      note: document.getElementById('fieldNote').value.trim(),
      herStatus: document.getElementById('fieldHerStatus').value,
      herNote: document.getElementById('fieldHerNote').value.trim(),
      herStatusEdited: true,
      quickFridge: document.getElementById('fieldQuickFridge').checked,
      isSample: false
    };

    if (id) {
      const idx = state.products.findIndex((p) => p.id === id);
      if (idx !== -1) state.products[idx] = { ...state.products[idx], ...item };
    } else {
      state.products.unshift(item);
    }

    saveState();
    renderAll();
    closeProductModal();
    showToast(id ? 'Продукт обновлен' : 'Продукт добавлен в базу');
  });

  // Модальное окно добавления ингредиента в прием пищи
  const mealModal = document.getElementById('mealItemModal');
  const mealForm = document.getElementById('mealItemForm');

  function openMealModal(mealId) {
    if (state.products.length === 0) {
      showToast('Сначала добавьте хотя бы один продукт в базу');
      return;
    }
    lastTriggerEl = document.activeElement;
    document.getElementById('mealSlotTarget').value = mealId;
    const select = document.getElementById('mealProductSelect');
    select.innerHTML = state.products
      .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${formatRub(p.price)} / ${formatGrams(p.weight)})</option>`)
      .join('');
    const first = state.products[0];
    if (first) document.getElementById('mealGramsInput').value = first.servingWeight || 150;
    mealModal.hidden = false;
    select.focus();
  }

  function closeMealModal() {
    mealModal.hidden = true;
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus();
    }
  }

  document.getElementById('mealProductSelect').addEventListener('change', (e) => {
    const p = getProductById(e.target.value);
    if (p) document.getElementById('mealGramsInput').value = p.servingWeight || 150;
  });

  mealForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const mealId = document.getElementById('mealSlotTarget').value;
    const productId = document.getElementById('mealProductSelect').value;
    const grams = Number(document.getElementById('mealGramsInput').value) || 100;
    const meals = state.mealsByOwner[ui.plannerOwner] || [];
    const meal = meals.find((m) => m.id === mealId);
    if (meal && productId) {
      meal.items.push({ productId, grams });
      saveState();
      renderPlanner();
      showToast('Ингредиент добавлен в прием пищи');
    }
    closeMealModal();
  });

  // Переключатели контура
  document.getElementById('ownerTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.owner-tab');
    if (!btn) return;
    ui.owner = btn.dataset.owner;
    if (ui.owner !== 'all') {
      ui.targetBucket = ui.owner;
      ui.plannerOwner = ui.owner;
    }
    renderAll();
    updateRecipeSafeLabel();
    if (ui.view === 'recipes') {
      recipeState.page = 1;
      fetchRecipes();
    }
  });

  // Модальное окно переименования контуров (по кнопке карандаша или двойному клику на вкладку)
  const renameModal = document.getElementById('renameOwnersModal');
  const renameForm = document.getElementById('renameOwnersForm');

  function openRenameModal(focusKey = 'me') {
    lastTriggerEl = document.activeElement;
    document.getElementById('fieldLabelAll').value = getOwnerLabel('all');
    document.getElementById('fieldLabelMe').value = getOwnerLabel('me');
    document.getElementById('fieldLabelHer').value = getOwnerLabel('her');
    document.getElementById('fieldLabelShared').value = getOwnerLabel('shared');
    renameModal.hidden = false;
    const focusMap = {
      all: 'fieldLabelAll',
      me: 'fieldLabelMe',
      her: 'fieldLabelHer',
      shared: 'fieldLabelShared'
    };
    const targetInput = document.getElementById(focusMap[focusKey] || 'fieldLabelMe');
    if (targetInput) {
      targetInput.focus();
      targetInput.select();
    }
  }

  function closeRenameModal() {
    renameModal.hidden = true;
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus();
    }
  }

  document.getElementById('btnRenameOwners').addEventListener('click', () => openRenameModal('me'));
  document.getElementById('ownerTabs').addEventListener('dblclick', (e) => {
    const btn = e.target.closest('.owner-tab');
    if (btn) openRenameModal(btn.dataset.owner);
  });
  document.getElementById('btnCloseRenameModal').addEventListener('click', closeRenameModal);
  document.getElementById('btnResetOwnerLabels').addEventListener('click', () => {
    state.settings.ownerLabels = { ...DEFAULT_OWNER_LABELS };
    saveState();
    renderAll();
    closeRenameModal();
    showToast('Названия сброшены по умолчанию');
  });
  renameForm.addEventListener('submit', (e) => {
    e.preventDefault();
    state.settings.ownerLabels = {
      all: document.getElementById('fieldLabelAll').value.trim() || DEFAULT_OWNER_LABELS.all,
      me: document.getElementById('fieldLabelMe').value.trim() || DEFAULT_OWNER_LABELS.me,
      her: document.getElementById('fieldLabelHer').value.trim() || DEFAULT_OWNER_LABELS.her,
      shared: document.getElementById('fieldLabelShared').value.trim() || DEFAULT_OWNER_LABELS.shared
    };
    saveState();
    renderAll();
    closeRenameModal();
    showToast('Названия контуров сохранены');
  });

  document.getElementById('targetBucketPills').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-target-bucket]');
    if (!btn) return;
    ui.targetBucket = btn.dataset.targetBucket;
    renderOwnerTabs();
    renderCatalog();
  });

  document.getElementById('plannerOwnerPills').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-planner-owner]');
    if (!btn) return;
    ui.plannerOwner = btn.dataset.plannerOwner;
    renderOwnerTabs();
    renderPlanner();
    renderSummary();
  });

  // Навигация и фильтры
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.getElementById('btnMobileMenu').addEventListener('click', () => {
    toggleMobileSidebar();
  });

  document.getElementById('sidebarBackdrop').addEventListener('click', () => {
    toggleMobileSidebar(false);
  });

  // Закрытие модалок и меню по Escape или клику на фон
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!productModal.hidden) closeProductModal();
    if (!mealModal.hidden) closeMealModal();
    if (!renameModal.hidden) closeRenameModal();
    if (recipeModal && !recipeModal.hidden) closeRecipeModal();
    if (phoneModal && !phoneModal.hidden) closePhoneModal();
    if (pinModal && !pinModal.hidden) closePinModal();
    toggleMobileSidebar(false);
  });

  productModal.addEventListener('click', (e) => {
    if (e.target === productModal) closeProductModal();
  });

  mealModal.addEventListener('click', (e) => {
    if (e.target === mealModal) closeMealModal();
  });

  renameModal.addEventListener('click', (e) => {
    if (e.target === renameModal) closeRenameModal();
  });

  document.getElementById('categoryTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.cat-tab');
    if (!btn) return;
    ui.category = btn.dataset.cat;
    renderCategoryTabs();
    renderCatalog();
  });

  document.getElementById('searchInput').addEventListener('input', (e) => {
    ui.search = e.target.value;
    renderCatalog();
  });

  document.getElementById('storeFilter').addEventListener('change', (e) => {
    ui.store = e.target.value;
    renderCatalog();
  });

  document.getElementById('sortFilter').addEventListener('change', (e) => {
    ui.sort = e.target.value;
    renderCatalog();
  });

  document.getElementById('filterQuickOnly').addEventListener('change', (e) => {
    ui.quickOnly = e.target.checked;
    renderCatalog();
  });

  document.getElementById('filterHerOk').addEventListener('change', (e) => {
    ui.herOkOnly = e.target.checked;
    renderPrefsBanner();
    renderCatalog();
  });

  // Клики по каталогу и корзине
  document.getElementById('catalogGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const id = btn.dataset.id;
    const bucket = btn.dataset.bucket || ui.targetBucket;
    const action = btn.dataset.action;
    if (action === 'empty-add') openProductModal(null);
    if (action === 'empty-import') document.getElementById('fileImportJson').click();
    if (action === 'pantry') {
      if (isProductInPantry(id)) {
        const existing = getPantryList().find((x) => x.productId === id);
        if (existing) removeFromPantry(existing.id);
        showToast('Убрано из «Уже есть дома»');
      } else {
        addProductToPantry(id);
      }
    }
    if (action === 'inc') updateCart(bucket, id, 1);
    if (action === 'dec') updateCart(bucket, id, -1);
    if (action === 'edit') {
      const p = getProductById(id);
      if (p) openProductModal(p);
    }
    if (action === 'delete') {
      state.products = state.products.filter((p) => p.id !== id);
      BUCKET_KEYS.forEach((k) => {
        if (state.carts[k]) delete state.carts[k][id];
        (state.mealsByOwner[k] || []).forEach((m) => {
          m.items = m.items.filter((i) => i.productId !== id);
        });
      });
      saveState();
      renderAll();
    }
  });

  document.getElementById('basketList').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;
    const bucket = btn.dataset.bucket;
    if (btn.dataset.action === 'toggle-bought') toggleBought(bucket, btn.dataset.id);
    if (btn.dataset.action === 'pantry') addProductToPantry(btn.dataset.id, bucket);
    if (btn.dataset.action === 'inc') updateCart(bucket, btn.dataset.id, 1);
    if (btn.dataset.action === 'dec') updateCart(bucket, btn.dataset.id, -1);
    if (btn.dataset.action === 'edit') {
      const p = getProductById(btn.dataset.id);
      if (p) openProductModal(p);
    }
  });

  document.getElementById('basketList').addEventListener('change', (e) => {
    const sel = e.target.closest('select[data-action="move-bucket"]');
    if (!sel) return;
    moveCartItemBucket(sel.dataset.bucket, sel.value, sel.dataset.id);
  });

  document.getElementById('pantryAddForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('pantryQuickInput');
    if (!input) return;
    const val = input.value.trim();
    if (!val) return;
    addCustomPantryItem(val);
    input.value = '';
  });

  document.getElementById('pantryGrid')?.addEventListener('click', (e) => {
    const toCartBtn = e.target.closest('[data-pantry-to-cart]');
    if (toCartBtn) {
      movePantryItemToCart(toCartBtn.dataset.pantryToCart);
      return;
    }
    const delBtn = e.target.closest('[data-pantry-del]');
    if (delBtn) {
      removeFromPantry(delBtn.dataset.pantryDel);
    }
  });

  document.getElementById('btnManagePantry')?.addEventListener('click', () => {
    switchView('basket');
    setTimeout(() => {
      document.getElementById('pantrySection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  });

  document.getElementById('filterHideBought')?.addEventListener('change', (e) => {
    ui.hideBought = e.target.checked;
    renderBasket();
  });

  document.getElementById('btnResetBought')?.addEventListener('click', () => {
    const keys = ui.owner === 'all' ? BUCKET_KEYS : [ui.owner];
    if (!state.bought) state.bought = { me: {}, her: {}, shared: {} };
    keys.forEach((k) => {
      state.bought[k] = {};
    });
    saveState();
    renderBasket();
    showToast('Отметки о покупке сняты');
  });

  document.getElementById('btnMoveBoughtToPantry')?.addEventListener('click', () => {
    const keys = ui.owner === 'all' ? BUCKET_KEYS : [ui.owner];
    let moved = 0;
    const list = getPantryList();
    keys.forEach((k) => {
      const bMap = (state.bought && state.bought[k]) || {};
      Object.keys(bMap).forEach((pid) => {
        if (!bMap[pid]) return;
        const p = getProductById(pid);
        if (p && !list.some((x) => x.productId === pid)) {
          list.push({ id: `pantry-${pid}`, productId: p.id, name: p.name, bucket: k, image: p.image || '', url: p.url || '' });
        }
        if (state.carts[k]) delete state.carts[k][pid];
        delete bMap[pid];
        moved++;
      });
    });
    if (moved > 0) {
      saveState();
      renderAll();
      if (ui.view === 'recipes') fetchRecipes();
      if (recipeModal && !recipeModal.hidden && recipeState.activeDetail) renderRecipeModalBody();
      showToast(`Перенесено в «Уже есть дома»: ${moved} шт.`);
    }
  });

  document.getElementById('mobileBottomNav')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-view]');
    if (btn) switchView(btn.dataset.view);
  });

  // Модалка «Открыть на телефоне» (облачная ссылка GitHub Pages + локальный Wi-Fi + QR-код)
  const phoneModal = document.getElementById('phoneModal');
  function updatePhoneQrForUrl(urlStr) {
    const qrBox = document.getElementById('phoneQrBox');
    if (qrBox && typeof window.renderQrSvg === 'function') {
      qrBox.innerHTML = window.renderQrSvg(urlStr, 188) || '<div style="font-size:12px;color:var(--text-muted)">Скопируйте ссылку ниже</div>';
    }
  }

  async function openPhoneModal() {
    if (!phoneModal) return;
    lastTriggerEl = document.activeElement;
    phoneModal.hidden = false;

    const isRemotePages = location.hostname !== '127.0.0.1' && location.hostname !== 'localhost' && !/^192\.168\.|^10\.|^172\./.test(location.hostname);
    let savedPagesUrl = '';
    try { savedPagesUrl = localStorage.getItem(PAGES_URL_KEY) || ''; } catch {}

    let lanUrl = '';
    if (hasLocalApi || !isRemotePages) {
      try {
        const resp = await fetch('/api/network-info', { cache: 'no-store' });
        if (resp.ok) {
          const info = await resp.json();
          const lan = (info.urls || []).find((u) => !u.address.startsWith('127.')) || (info.urls || [])[0];
          if (lan && lan.url) lanUrl = `${lan.url.replace(/\/$/, '')}/?view=basket`;
        }
      } catch {}
    }

    const lanCode = document.getElementById('phoneLanCode');
    if (lanCode) lanCode.textContent = lanUrl || 'запустите Открыть Хруст.cmd дома';

    let urlToShow = '';
    const defaultPagesUrl = 'https://ritix0.github.io/hrust/?view=basket';
    if (isRemotePages) {
      const cleanPath = `${location.origin}${location.pathname.replace(/index\.html$/, '')}`;
      urlToShow = `${cleanPath}${cleanPath.endsWith('/') ? '' : '/'}?view=basket`;
    } else if (savedPagesUrl) {
      urlToShow = savedPagesUrl;
    } else {
      urlToShow = defaultPagesUrl;
    }

    const urlInput = document.getElementById('phoneUrlInput');
    if (urlInput) urlInput.value = urlToShow;
    updatePhoneQrForUrl(urlToShow);
  }

  function closePhoneModal() {
    if (!phoneModal) return;
    phoneModal.hidden = true;
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') lastTriggerEl.focus();
  }

  document.getElementById('phoneUrlInput')?.addEventListener('input', (e) => {
    const val = e.target.value.trim();
    if (/^https?:\/\//i.test(val)) {
      try { localStorage.setItem(PAGES_URL_KEY, val); } catch {}
      updatePhoneQrForUrl(val);
    }
  });

  // Модалка семейного PIN-кода Supabase
  const pinModal = document.getElementById('pinModal');
  async function openPinModal() {
    if (!pinModal) return;
    lastTriggerEl = document.activeElement;
    pinModal.hidden = false;
    const descEl = document.getElementById('pinModalDesc');
    const discBtn = document.getElementById('btnCloudDisconnect');
    const inp = document.getElementById('fieldCloudPin');
    const saved = window.HrustCloud?.getSavedPin() || '';
    if (discBtn) discBtn.hidden = !saved;
    if (inp) {
      inp.value = saved;
      setTimeout(() => inp.focus(), 40);
    }
    try {
      const st = await window.HrustCloud.getStatus();
      if (descEl) {
        descEl.textContent = st && !st.exists
          ? 'Облако Supabase готово! Задайте новый семейный PIN-код (от 4 символов) — текущий чек сразу сохранится туда, и вы сможете открыть его с телефона по этому же PIN.'
          : 'Введите семейный PIN-код (от 4 символов), чтобы синхронизировать чек, галочки «Куплено» и «Уже есть дома» с облаком Supabase.';
      }
    } catch {}
  }

  function closePinModal() {
    if (!pinModal) return;
    pinModal.hidden = true;
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') lastTriggerEl.focus();
  }

  document.getElementById('btnCloudPin')?.addEventListener('click', openPinModal);
  document.getElementById('btnClosePinModal')?.addEventListener('click', closePinModal);
  document.getElementById('btnCancelPinModal')?.addEventListener('click', closePinModal);
  pinModal?.addEventListener('click', (e) => {
    if (e.target === pinModal) closePinModal();
  });

  document.getElementById('btnCloudDisconnect')?.addEventListener('click', () => {
    window.HrustCloud?.clearPin();
    renderCloudStatus('pin', 'Облако: нужен PIN');
    closePinModal();
    showToast('Вы вышли из облачной синхронизации на этом устройстве');
  });

  document.getElementById('pinForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pin = (document.getElementById('fieldCloudPin')?.value || '').trim();
    if (pin.length < 4) {
      showToast('PIN-код должен быть не короче 4 символов', true);
      return;
    }
    const cloud = window.HrustCloud;
    if (!cloud) return;
    const submitBtn = document.getElementById('btnSubmitPin');
    if (submitBtn) submitBtn.disabled = true;
    try {
      const st = await cloud.getStatus();
      const initial = st && !st.exists ? state : null;
      const res = await cloud.unlock(pin, initial);
      if (!res || !res.ok) {
        showToast(res?.error || 'Неверный PIN-код', true);
        renderCloudStatus('error', 'Облако: неверный PIN');
        return;
      }
      cloud.setSavedPin(pin);
      const remoteRev = Number(res.rev) || 0;
      const localRev = Number(state.syncRev) || 0;
      if (res.created) {
        state.syncRev = remoteRev || Date.now();
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
        showToast('Семейное облако создано и синхронизировано');
      } else if (remoteRev > localRev && res.state && Array.isArray(res.state.products)) {
        applyServerState({ rev: remoteRev, state: res.state });
        if (hasLocalApi) await pushStateToServer(true);
        showToast('Чек и запасы загружены из облака Supabase');
      } else if (localRev > remoteRev) {
        await cloud.push(pin, localRev, state, false);
        showToast('Текущий чек отправлен в облако Supabase');
      } else {
        showToast('Облако Supabase подключено');
      }
      renderCloudStatus('ok', 'Облако Supabase: ок');
      closePinModal();
    } catch (err) {
      showToast('Не удалось связаться с Supabase: ' + (err.message || ''), true);
      renderCloudStatus('error', 'Облако: нет связи');
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });

  document.getElementById('btnOpenPhoneModal')?.addEventListener('click', openPhoneModal);
  document.getElementById('btnShopPhoneLink')?.addEventListener('click', openPhoneModal);
  document.getElementById('btnClosePhoneModal')?.addEventListener('click', closePhoneModal);
  phoneModal?.addEventListener('click', (e) => {
    if (e.target === phoneModal) closePhoneModal();
  });
  document.getElementById('btnCopyPhoneUrl')?.addEventListener('click', async () => {
    const inp = document.getElementById('phoneUrlInput');
    if (!inp) return;
    try {
      await navigator.clipboard.writeText(inp.value);
      showToast('Ссылка скопирована');
    } catch {
      inp.select();
      showToast('Выделите и скопируйте ссылку вручную');
    }
  });

  document.getElementById('railMiniList')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action="edit"]');
    if (!btn) return;
    const p = getProductById(btn.dataset.id);
    if (p) openProductModal(p);
  });

  document.getElementById('mealsGrid').addEventListener('click', (e) => {
    const opener = e.target.closest('[data-open-recipe]');
    if (opener) {
      openRecipeModal(opener.dataset.openRecipe);
      return;
    }
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    if (btn.dataset.action === 'open-meal-add') {
      openMealModal(btn.dataset.mealId);
    }
    if (btn.dataset.action === 'remove-meal-item') {
      const meals = state.mealsByOwner[ui.plannerOwner] || [];
      const meal = meals.find((m) => m.id === btn.dataset.mealId);
      if (meal) {
        meal.items.splice(Number(btn.dataset.itemIdx), 1);
        saveState();
        renderPlanner();
      }
    }
  });

  document.getElementById('mealsGrid').addEventListener('input', (e) => {
    const input = e.target.closest('input[data-meal-id]');
    if (!input) return;
    const meals = state.mealsByOwner[ui.plannerOwner] || [];
    const meal = meals.find((m) => m.id === input.dataset.mealId);
    const idx = Number(input.dataset.itemIdx);
    if (meal && meal.items[idx]) {
      meal.items[idx].grams = Math.max(0, Number(input.value) || 0);
      saveState();
      renderPlanner();
    }
  });

  // Привязка полей бюджета в сайдбаре
  function syncSettingsInputs() {
    document.getElementById('inputBudgetMe').value = state.settings.budgets.me;
    document.getElementById('inputBudgetHer').value = state.settings.budgets.her;
    document.getElementById('inputBudgetShared').value = state.settings.budgets.shared;
    document.getElementById('inputPlanDays').value = state.settings.planDays;
    document.getElementById('inputMyShare').value = state.settings.mySharePercent;
  }

  document.getElementById('inputBudgetMe').addEventListener('input', (e) => {
    state.settings.budgets.me = Math.max(0, Number(e.target.value) || 0);
    saveState();
    renderSummary();
  });
  document.getElementById('inputBudgetHer').addEventListener('input', (e) => {
    state.settings.budgets.her = Math.max(0, Number(e.target.value) || 0);
    saveState();
    renderSummary();
  });
  document.getElementById('inputBudgetShared').addEventListener('input', (e) => {
    state.settings.budgets.shared = Math.max(0, Number(e.target.value) || 0);
    saveState();
    renderSummary();
  });
  document.getElementById('inputPlanDays').addEventListener('input', (e) => {
    state.settings.planDays = Math.max(1, Number(e.target.value) || 3);
    saveState();
    renderAll();
    if (ui.view === 'recipes') fetchRecipes();
    if (!recipeModal?.hidden && recipeState.activeDetail) renderRecipeModalBody();
  });
  document.getElementById('inputMyShare').addEventListener('input', (e) => {
    state.settings.mySharePercent = Math.min(100, Math.max(0, Number(e.target.value) || 0));
    saveState();
    renderAll();
    if (ui.view === 'recipes') fetchRecipes();
    if (!recipeModal?.hidden && recipeState.activeDetail) renderRecipeModalBody();
  });

  // Кнопки управления
  document.getElementById('btnOpenAddModal').addEventListener('click', () => openProductModal(null));
  document.getElementById('btnCloseModal').addEventListener('click', closeProductModal);
  document.getElementById('btnCancelModal').addEventListener('click', closeProductModal);
  document.getElementById('btnCloseMealModal').addEventListener('click', closeMealModal);
  document.getElementById('btnCancelMealModal').addEventListener('click', closeMealModal);

  document.getElementById('btnClearBasket').addEventListener('click', () => {
    if (ui.owner === 'all') {
      state.carts = { me: {}, her: {}, shared: {} };
      state.bought = { me: {}, her: {}, shared: {} };
    } else {
      state.carts[ui.owner] = {};
      if (state.bought) state.bought[ui.owner] = {};
    }
    saveState();
    renderAll();
    showToast('Чек очищен');
  });

  document.getElementById('btnResetStarter').addEventListener('click', () => {
    state = cloneStarter();
    saveState();
    syncSettingsInputs();
    renderAll();
    showToast('База и чеки очищены');
  });

  document.getElementById('btnCopyShoppingList').addEventListener('click', async () => {
    const all = computeAllSummary();
    const feedback = document.getElementById('copyFeedback');
    const keysToCopy = ui.owner === 'all' ? BUCKET_KEYS : [ui.owner];
    const lines = [`Хруст: закупка на ${all.days} дн.`, ''];

    let hasAny = false;
    keysToCopy.forEach((key) => {
      const b = all[key];
      if (b.entries.length === 0) return;
      hasAny = true;
      lines.push(`${getOwnerLabel(key)} (${formatRub(b.totalCost)}):`);
      const byStore = {};
      b.entries.forEach(({ product, qty, cost }) => {
        if (!byStore[product.store]) byStore[product.store] = [];
        byStore[product.store].push(`  - ${product.name}, ${qty} уп (${formatRub(cost)})`);
      });
      for (const [store, items] of Object.entries(byStore)) {
        lines.push(` ${store}:`);
        lines.push(...items);
      }
      lines.push('');
    });

    if (!hasAny) {
      feedback.textContent = 'Чек пуст, нечего копировать';
      return;
    }

    if (ui.owner === 'all') {
      lines.push(`${getOwnerLabel('me')}: ${formatRub(all.myTotalWithShared)}`);
      lines.push(`${getOwnerLabel('her')}: ${formatRub(all.herTotalWithShared)}`);
      lines.push(`Общая сумма: ${formatRub(all.combinedTotalCost)}`);
    }

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      feedback.textContent = 'Список скопирован в буфер обмена';
    } catch {
      feedback.textContent = 'Не удалось скопировать автоматически';
    }
  });

  document.getElementById('btnExportJson').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'hrust-base.json';
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById('btnImportJson').addEventListener('click', () => {
    document.getElementById('fileImportJson').click();
  });

  document.getElementById('fileImportJson').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const imported = JSON.parse(reader.result);
        if (Array.isArray(imported)) {
          state.products = [...imported, ...state.products];
        } else if (imported && Array.isArray(imported.products)) {
          state = {
            settings: { ...state.settings, ...(imported.settings || {}) },
            products: imported.products,
            carts: imported.carts || state.carts,
            mealsByOwner: imported.mealsByOwner || state.mealsByOwner,
            cookingPlanByOwner: imported.cookingPlanByOwner || state.cookingPlanByOwner
          };
        }
        saveState();
        syncSettingsInputs();
        renderAll();
        showToast(`Импортировано продуктов: ${state.products.length}`);
      } catch {
        showToast('Не удалось прочитать JSON-файл', true);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  // Ежедневное автообновление цен через локальный сервер server.mjs
  function renderPriceFreshness(dateStr, updating = false) {
    const el = document.getElementById('priceFreshness');
    if (!el) return;
    if (updating) {
      el.innerHTML = `<span class="status-dot" style="background-color:#c28538"></span><span>Обновляю цены из Магнита...</span>`;
    } else if (dateStr) {
      el.innerHTML = `<span class="status-dot" style="background-color:var(--accent)"></span><span>Цены от ${escapeHtml(dateStr)}</span>`;
    } else {
      el.innerHTML = `<span class="status-dot" style="background-color:var(--text-muted)"></span><span>Локальная база</span>`;
    }
  }

  async function pullFreshProductsFromServer() {
    try {
      const resp = await fetch('/api/products', { cache: 'no-store' });
      if (!resp.ok) return;
      const db = await resp.json();
      if (Array.isArray(db.products) && db.products.length > 0) {
        state.products = mergeLiveProducts(state.products, db.products);
        saveState();
        renderAll();
        renderPriceFreshness(db.updatedDate, false);
        showToast('Цены из Магнита обновлены');
      }
    } catch {}
  }

  async function initAutoPriceSync() {
    renderPriceFreshness(window.STARTER_DATA.updatedDate || null, false);
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;

    const refreshBtn = document.getElementById('btnRefreshPrices');
    try {
      const resp = await fetch('/api/status', { cache: 'no-store' });
      if (!resp.ok) return;
      const status = await resp.json();
      hasLocalApi = true;
      if (refreshBtn) refreshBtn.hidden = false;

      renderPriceFreshness(status.updatedDate, status.isRefreshing);
      if (status.needsUpdate && !status.isRefreshing) {
        await fetch('/api/refresh', { method: 'POST' });
        renderPriceFreshness(status.updatedDate, true);
      }

      if (status.needsUpdate || status.isRefreshing) {
        const pollId = setInterval(async () => {
          try {
            const r = await fetch('/api/status', { cache: 'no-store' });
            const st = await r.json();
            if (!st.isRefreshing) {
              clearInterval(pollId);
              await pullFreshProductsFromServer();
            }
          } catch {
            clearInterval(pollId);
          }
        }, 4000);
      }

      if (refreshBtn) {
        refreshBtn.addEventListener('click', async () => {
          refreshBtn.disabled = true;
          renderPriceFreshness(status.updatedDate, true);
          await fetch('/api/refresh?force=1', { method: 'POST' });
          const pollId = setInterval(async () => {
            try {
              const r = await fetch('/api/status', { cache: 'no-store' });
              const st = await r.json();
              if (!st.isRefreshing) {
                clearInterval(pollId);
                refreshBtn.disabled = false;
                await pullFreshProductsFromServer();
              }
            } catch {
              clearInterval(pollId);
              refreshBtn.disabled = false;
            }
          }, 4000);
        });
      }
    } catch {}
  }

  // ==================== Раздел Рецепты (серверная фильтрация + пошаговые фото) ====================
  const recipeModal = document.getElementById('recipeModal');
  const recipeModalBody = document.getElementById('recipeModalBody');

  const recipeState = {
    meta: null,
    mainCategory: 'all',
    subcategory: 'all',
    q: '',
    sort: 'default',
    maxPortionCost: 0,
    safeOnly: true,
    noOven: true,
    fullBasketOnly: false,
    onlyBasketMatch: false,
    withStepImages: false,
    page: 1,
    limit: 24,
    total: 0,
    totalPages: 1,
    items: [],
    loading: false,
    error: null,
    activeDetail: null,
    detailPortions: 1
  };

  function normIngText(s) {
    return String(s || '')
      .toLowerCase()
      .replace(/ё/g, 'е')
      .replace(/[^а-яa-z0-9\s-]/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function escapeRxClient(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function hasWordPrefixClient(text, prefix) {
    if (!prefix) return false;
    return new RegExp(`(?:^|[^а-яa-z])${escapeRxClient(prefix)}`, 'i').test(text);
  }

  function isWaterOnlyIngredientClient(ingName) {
    const ing = normIngText(ingName);
    if (!ing) return true;
    const isGenericTaste = /^(?:специ[ия]|приправ[аы]?)(?:\s+по\s+вкусу)?$/.test(ing) || ing === 'соль и специи' || ing === 'соль специи' || ing === 'соль перец специи';
    return isGenericTaste || hasWordPrefixClient(ing, 'вода') || hasWordPrefixClient(ing, 'кипяток') || ing.includes('зелень по вкусу');
  }

  function findPantryMatchClient(ingName) {
    const ing = normIngText(ingName);
    if (!ing) return null;
    const list = getPantryList();
    if (list.length === 0) return null;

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

    for (const item of list) {
      const pNorm = normIngText(item.name);
      if (!pNorm) continue;
      if (hasWordPrefixClient(ing, 'соль') && hasWordPrefixClient(pNorm, 'соль')) return item;
      if (!isVegPepper && hasWordPrefixClient(ing, 'перец') && hasWordPrefixClient(pNorm, 'перец') && !pNorm.includes('болгар') && !pNorm.includes('сладк')) return item;
      if (hasWordPrefixClient(ing, 'сахар') && hasWordPrefixClient(pNorm, 'сахар')) return item;
      if (ing.includes('лавровый лист') && pNorm.includes('лавров')) return item;
      if (doesNormIngMatchNormProdClient(ing, pNorm)) return item;
    }
    return null;
  }

  function isPantryIngredientClient(ingName) {
    if (isWaterOnlyIngredientClient(ingName)) return true;
    return Boolean(findPantryMatchClient(ingName));
  }

  const ADJ_NOISE_CLIENT = new Set([
    'свежий', 'свежая', 'свежие', 'свежее', 'свежесть', 'вареный', 'вареная', 'вареные', 'отварной', 'отварная',
    'жареный', 'жареная', 'запеченный', 'копченый', 'копченая', 'сырой', 'сырая', 'консервированный', 'консервированная',
    'маринованный', 'маринованная', 'соленый', 'соленая', 'сухой', 'сухая', 'сушеный', 'молотый', 'молотая',
    'тертый', 'тертая', 'крупный', 'крупная', 'мелкий', 'мелкая', 'средний', 'средняя', 'молодой', 'молодая',
    'белый', 'белая', 'красный', 'красная', 'зеленый', 'зеленая', 'черный', 'черная', 'желтый', 'желтая',
    'пшеничный', 'пшеничная', 'ржаной', 'ржаная', 'сладкий', 'сладкая', 'острый', 'острая', 'жирный', 'нежирный',
    'очищенный', 'очищенная', 'целый', 'кусочек', 'ломтик', 'веточк', 'пучок', 'вкусу', 'любимый', 'домашний',
    'филе', 'мясо', 'лист', 'листья', 'листы'
  ]);

  const STEM_NOISE_CLIENT = [
    'свеж', 'варен', 'отварн', 'жарен', 'копчен', 'консервир', 'маринован', 'солен', 'сушен', 'молот',
    'терт', 'крупн', 'мелк', 'средн', 'молод', 'бел', 'красн', 'зелен', 'черн', 'желт', 'пшеничн',
    'ржан', 'сладк', 'остр', 'нежирн', 'очищен', 'домашн', 'охлажден', 'заморожен', 'репчат', 'тверд', 'мягк'
  ];

  function extractCoreRootsClient(ing) {
    const words = ing
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !ADJ_NOISE_CLIENT.has(w))
      .filter((w) => !STEM_NOISE_CLIENT.some((st) => w.startsWith(st)));
    return words.map((w) => {
      if (w.length >= 8) return w.slice(0, 6);
      if (w.length >= 6) return w.slice(0, 5);
      return w.slice(0, 4);
    });
  }

  function doesIngredientMatchProductClient(ingName, productName) {
    const ing = normIngText(ingName);
    const prod = normIngText(productName);
    if (!ing || !prod || isWaterOnlyIngredientClient(ing)) return false;
    return doesNormIngMatchNormProdClient(ing, prod);
  }

  function doesNormIngMatchNormProdClient(ing, prod) {
    if (!ing || !prod) return false;

    if (hasWordPrefixClient(ing, 'яйц') || hasWordPrefixClient(ing, 'яич') || hasWordPrefixClient(ing, 'желт') || ing.includes('белок яич')) {
      return hasWordPrefixClient(prod, 'яйц') || hasWordPrefixClient(prod, 'яич') || hasWordPrefixClient(prod, 'меланж');
    }
    if (
      hasWordPrefixClient(ing, 'курин') ||
      hasWordPrefixClient(ing, 'куриц') ||
      ((hasWordPrefixClient(ing, 'грудк') || hasWordPrefixClient(ing, 'бедр') || hasWordPrefixClient(ing, 'голен') || hasWordPrefixClient(ing, 'окороч')) &&
        !ing.includes('утин') &&
        !ing.includes('утк') &&
        !ing.includes('гус') &&
        !ing.includes('индей'))
    ) {
      if (ing.includes('бульон')) return prod.includes('бульон');
      return (
        hasWordPrefixClient(prod, 'курин') ||
        hasWordPrefixClient(prod, 'цыплен') ||
        hasWordPrefixClient(prod, 'куриц') ||
        hasWordPrefixClient(prod, 'грудк') ||
        hasWordPrefixClient(prod, 'голен') ||
        hasWordPrefixClient(prod, 'бедр')
      );
    }
    if (/(?:^|[^а-яa-z])рис(?:а|у|ом|е)?(?=$|[^а-яa-z])/i.test(ing)) {
      return /(?:^|[^а-яa-z])рис(?:а|у|ом|е)?(?=$|[^а-яa-z])/i.test(prod) && !prod.includes('хлебц');
    }
    if (/(?:^|[^а-яa-z])мед(?:а|у|ом|е)?(?=$|[^а-яa-z])/i.test(ing)) {
      return /(?:^|[^а-яa-z])мед(?:а|у|ом|е)?(?=$|[^а-яa-z])/i.test(prod);
    }
    if (hasWordPrefixClient(ing, 'индейк')) return hasWordPrefixClient(prod, 'индейк') || hasWordPrefixClient(prod, 'индилайт');
    if (hasWordPrefixClient(ing, 'мук')) return hasWordPrefixClient(prod, 'мук');
    if (hasWordPrefixClient(ing, 'икр')) {
      if (!hasWordPrefixClient(prod, 'икр')) return false;
      if (ing.includes('треск')) return prod.includes('треск');
      if (ing.includes('мойв')) return prod.includes('мойв');
      if (ing.includes('красн') || ing.includes('лосос') || ing.includes('кет') || ing.includes('горбуш')) {
        return prod.includes('лосос') || prod.includes('кет') || prod.includes('горбуш') || prod.includes('красн');
      }
      return false;
    }
    if (hasWordPrefixClient(ing, 'помидор') || hasWordPrefixClient(ing, 'томат')) {
      if (ing.includes('паст')) return prod.includes('томат') && prod.includes('паст');
      return (
        (hasWordPrefixClient(prod, 'томат') || hasWordPrefixClient(prod, 'помидор') || hasWordPrefixClient(prod, 'черри')) &&
        !prod.includes('соус') &&
        !prod.includes('кетчуп') &&
        !prod.includes('сок') &&
        !prod.includes('паст')
      );
    }
    if (hasWordPrefixClient(ing, 'огур')) {
      const ingPickled = ing.includes('маринован') || ing.includes('солен') || ing.includes('корнишон');
      const prodPickled = prod.includes('маринован') || prod.includes('солен') || prod.includes('малосол') || prod.includes('корнишон');
      return (hasWordPrefixClient(prod, 'огур') || hasWordPrefixClient(prod, 'корнишон')) && ingPickled === prodPickled;
    }
    if (hasWordPrefixClient(ing, 'перец')) {
      return hasWordPrefixClient(prod, 'перец') && !prod.includes('молот') && !prod.includes('горош') && !prod.includes('соус');
    }
    if (/(?:^|[^а-яa-z])маслин/i.test(ing) || /(?:^|[^а-яa-z])оливк(?:и|а|у)?(?=$|[^а-яa-z])/i.test(ing) || /(?:^|[^а-яa-z])оливок(?=$|[^а-яa-z])/i.test(ing)) {
      return /(?:^|[^а-яa-z])маслин/i.test(prod) || /(?:^|[^а-яa-z])оливк(?:и|а|у)?(?=$|[^а-яa-z])/i.test(prod) || /(?:^|[^а-яa-z])оливок(?=$|[^а-яa-z])/i.test(prod);
    }
    if (/(?:^|[^а-яa-z])масл(?:о|а|ом|е|у)?(?=$|[^а-яa-z])/i.test(ing)) {
      const isProdOil = /(?:^|[^а-яa-z])масл(?:о|а|ом|е|у)?(?=$|[^а-яa-z])/i.test(prod);
      if (!isProdOil) return false;
      if (ing.includes('сливоч')) return prod.includes('сливоч');
      if (ing.includes('оливк')) return prod.includes('оливк');
      return prod.includes('подсолнеч') || prod.includes('растит') || prod.includes('оливк');
    }
    if (hasWordPrefixClient(ing, 'сыр')) {
      if (prod.includes('соус')) return false;
      if (ing.includes('творож')) return prod.includes('творож') && hasWordPrefixClient(prod, 'сыр');
      if (ing.includes('плавлен')) return prod.includes('плавлен') && hasWordPrefixClient(prod, 'сыр');
      if (ing.includes('фета') || ing.includes('брынз')) return prod.includes('фет') || prod.includes('брынз') || prod.includes('рассольн');
      if (ing.includes('моцарел')) return prod.includes('моцарел');
      return hasWordPrefixClient(prod, 'сыр') && !prod.includes('творож') && !prod.includes('плавлен');
    }
    if (
      hasWordPrefixClient(ing, 'макарон') ||
      hasWordPrefixClient(ing, 'спагет') ||
      hasWordPrefixClient(ing, 'рожк') ||
      hasWordPrefixClient(ing, 'спирал') ||
      hasWordPrefixClient(ing, 'лапш') ||
      (hasWordPrefixClient(ing, 'паст') && !/(томат|карри|арахис|шоколад|кунжут|рыб|кревет|чесноч|переч|мисо|бобов|орех)/i.test(ing))
    ) {
      return (
        hasWordPrefixClient(prod, 'макарон') ||
        hasWordPrefixClient(prod, 'спагет') ||
        hasWordPrefixClient(prod, 'рожк') ||
        hasWordPrefixClient(prod, 'спирал') ||
        hasWordPrefixClient(prod, 'перь') ||
        hasWordPrefixClient(prod, 'ракушк') ||
        hasWordPrefixClient(prod, 'лапш')
      );
    }
    if (hasWordPrefixClient(ing, 'салатн') || ing.includes('листья салата') || ing.includes('салат зеленый') || ing.includes('листовой салат') || ing.includes('салат листовой') || ing.includes('салатный микс') || ing.includes('айсберг') || ing.includes('рукол')) {
      return (hasWordPrefixClient(prod, 'салат') && !prod.includes('продукт')) || hasWordPrefixClient(prod, 'айсберг') || hasWordPrefixClient(prod, 'рукол') || hasWordPrefixClient(prod, 'шпинат');
    }
    if (hasWordPrefixClient(ing, 'зелен') && !ing.includes('лук') && !ing.includes('горош') && !ing.includes('перец') && !ing.includes('яблок') && !ing.includes('чай') && !ing.includes('салат')) {
      return hasWordPrefixClient(prod, 'укроп') || hasWordPrefixClient(prod, 'петруш') || hasWordPrefixClient(prod, 'кинз') || hasWordPrefixClient(prod, 'зелен') || (hasWordPrefixClient(prod, 'лук') && prod.includes('зелен'));
    }
    if (hasWordPrefixClient(ing, 'укроп') || hasWordPrefixClient(ing, 'петруш')) {
      return hasWordPrefixClient(prod, 'укроп') || hasWordPrefixClient(prod, 'петруш') || hasWordPrefixClient(prod, 'зелен');
    }
    if (hasWordPrefixClient(ing, 'лимон') && !ing.includes('трава') && !ing.includes('цедр')) {
      return hasWordPrefixClient(prod, 'лимон');
    }
    if (hasWordPrefixClient(ing, 'лук')) {
      if (ing.includes('зелен')) return hasWordPrefixClient(prod, 'лук') && prod.includes('зелен');
      return hasWordPrefixClient(prod, 'лук') && !prod.includes('соус');
    }

    const roots = extractCoreRootsClient(ing);
    if (roots.length === 0) return false;
    return roots.every((r) => hasWordPrefixClient(prod, r));
  }

  function findBestProductForIngredient(ingName, productList, scopeKey = ui.owner) {
    const candidates = productList.filter((p) => p && doesIngredientMatchProductClient(ingName, p.name));
    if (candidates.length === 0) return null;
    const ingLow = normIngText(ingName);
    candidates.sort((a, b) => {
      const aCompat = getCompatibility(a, scopeKey).status;
      const bCompat = getCompatibility(b, scopeKey).status;
      const rankCompat = (s) => (s === 'ok' ? 0 : s === 'exception' ? 1 : 2);
      const cDiff = rankCompat(aCompat) - rankCompat(bCompat);
      if (cDiff !== 0) return cDiff;
      const aExactCherry = ingLow.includes('черри') && normIngText(a.name).includes('черри') ? 0 : 1;
      const bExactCherry = ingLow.includes('черри') && normIngText(b.name).includes('черри') ? 0 : 1;
      if (aExactCherry !== bExactCherry) return aExactCherry - bExactCherry;
      const aExactBreast = ingLow.includes('грудк') && normIngText(a.name).includes('грудк') ? 0 : 1;
      const bExactBreast = ingLow.includes('грудк') && normIngText(b.name).includes('грудк') ? 0 : 1;
      if (aExactBreast !== bExactBreast) return aExactBreast - bExactBreast;
      return (a.price || 0) - (b.price || 0);
    });
    return candidates[0];
  }

  function getActiveBasketProducts(scopeOverride = ui.owner) {
    const keys = scopeOverride === 'all' ? BUCKET_KEYS : scopeOverride === 'shared' ? ['shared'] : [scopeOverride, 'shared'];
    const prods = [];
    const seen = new Set();
    for (const k of keys) {
      for (const [id, qty] of Object.entries(state.carts[k] || {})) {
        if (qty > 0 && !seen.has(id)) {
          const p = getProductById(id);
          if (p) {
            seen.add(id);
            prods.push(p);
          }
        }
      }
    }
    return prods;
  }

  function getTargetBucketForAdd() {
    if (ui.view === 'planner') return ui.plannerOwner || 'me';
    return ui.owner === 'all' ? ui.targetBucket : ui.owner;
  }

  function evaluateRecipeIngredients(ingredients, scopeKey = ui.owner) {
    const basketProds = getActiveBasketProducts(scopeKey);
    const list = [];
    let nonPantryTotal = 0;
    let inBasketCount = 0;
    let missingCatalogAddable = 0;

    for (const ing of ingredients || []) {
      const name = ing.name || '';
      const isWater = isWaterOnlyIngredientClient(name);
      const inPantryItem = isWater ? null : findPantryMatchClient(name);
      const isPantry = isWater || Boolean(inPantryItem);
      if (!isWater) nonPantryTotal++;
      const inBasket = isWater || inPantryItem ? null : findBestProductForIngredient(name, basketProds, scopeKey);
      const inCatalog = isWater || inPantryItem || inBasket ? null : findBestProductForIngredient(name, state.products, scopeKey);
      const compat = inBasket
        ? getCompatibility(inBasket, scopeKey)
        : inCatalog
        ? getCompatibility(inCatalog, scopeKey)
        : { status: 'ok', note: '' };

      if (!isWater && (inBasket || inPantryItem)) inBasketCount++;
      if (!isWater && !inPantryItem && !inBasket && inCatalog && compat.status !== 'avoid') missingCatalogAddable++;

      list.push({
        ing,
        isPantry,
        isWater,
        inPantryItem,
        inBasket,
        inCatalog,
        compat
      });
    }

    return {
      list,
      nonPantryTotal,
      inBasketCount,
      missingCatalogAddable,
      isFullReady: nonPantryTotal > 0 && inBasketCount === nonPantryTotal
    };
  }

  function addRecipeIngredientsToBasket(ingredients, scopeKey = getTargetBucketForAdd()) {
    const targetBucket = BUCKET_KEYS.includes(scopeKey) ? scopeKey : ui.targetBucket;
    const evaluated = evaluateRecipeIngredients(ingredients, scopeKey);
    let added = 0;
    let skippedAvoid = 0;
    const seenIds = new Set();

    for (const row of evaluated.list) {
      if (row.isPantry || row.inBasket || !row.inCatalog) continue;
      if (row.compat.status === 'avoid') {
        skippedAvoid++;
        continue;
      }
      if (seenIds.has(row.inCatalog.id)) continue;
      seenIds.add(row.inCatalog.id);
      if (!state.carts[targetBucket]) state.carts[targetBucket] = {};
      state.carts[targetBucket][row.inCatalog.id] = (Number(state.carts[targetBucket][row.inCatalog.id]) || 0) + 1;
      added++;
    }

    if (added > 0) {
      saveState();
      renderAll();
      if (ui.view === 'recipes') fetchRecipes();
      if (!recipeModal?.hidden && recipeState.activeDetail) renderRecipeModalBody();
      showToast(`Добавлено продуктов в «${getOwnerLabel(targetBucket)}»: ${added} шт.${skippedAvoid > 0 ? ` (пропущено нелюбимых: ${skippedAvoid})` : ''}`);
    } else if (skippedAvoid > 0) {
      showToast(`Подходящие продукты пропущены из-за ограничений (${skippedAvoid})`, true);
    } else {
      showToast('Все доступные ингредиенты уже в корзине');
    }
  }

  function getCookPlanTargetOwner() {
    if (ui.view === 'planner') return ui.plannerOwner;
    return ui.owner === 'all' ? ui.plannerOwner : ui.owner;
  }

  async function addRecipeToCookingPlan(recipeId, dayNum = 0, portions = 1) {
    let detail = recipeState.activeDetail && Number(recipeState.activeDetail.id) === Number(recipeId) ? recipeState.activeDetail : null;
    if (!detail) {
      try {
        const resp = await fetch(`/api/recipes/${recipeId}`, { cache: 'no-store' });
        if (!resp.ok) throw new Error('Не удалось загрузить рецепт');
        detail = await resp.json();
      } catch (err) {
        showToast(err.message || 'Ошибка добавления рецепта', true);
        return;
      }
    }

    const owner = getCookPlanTargetOwner();
    if (!state.cookingPlanByOwner) state.cookingPlanByOwner = { me: [], her: [], shared: [] };
    if (!Array.isArray(state.cookingPlanByOwner[owner])) state.cookingPlanByOwner[owner] = [];

    const existing = state.cookingPlanByOwner[owner].find((x) => Number(x.recipeId) === Number(detail.id) && Number(x.day) === Number(dayNum));
    if (existing) {
      existing.portions = Math.min(12, (Number(existing.portions) || 1) + portions);
    } else {
      state.cookingPlanByOwner[owner].push({
        uid: `cook-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        recipeId: detail.id,
        title: detail.title,
        main_category: detail.main_category,
        subcategory: detail.subcategory,
        main_image_url: detail.main_image_url,
        cost_per_portion: detail.cost_per_portion || 0,
        portions: Math.max(1, portions),
        day: Number(dayNum) || 0,
        mealSlot: guessMealSlotFromTitle(detail.title, detail.main_category, detail.subcategory),
        cookMethod: detail.cookMethod || 'Сковородка',
        ingredients: detail.ingredients_per_one_portion || [],
        steps_count: (detail.cooking_steps || []).length,
        has_step_images: Boolean(detail.has_step_images),
        step_images_count: detail.step_images_count || 0
      });
    }

    saveState();
    renderAll();
    if (!recipeModal?.hidden && recipeState.activeDetail) renderRecipeModalBody();
    showToast(`«${detail.title}» добавлен в «Что готовить» (${getOwnerLabel(owner)})`);
  }

  function getCookDayLabel(dayVal) {
    const n = Number(dayVal) || 0;
    return n === 0 ? `На все ${state.settings.planDays} дн. (заготовка)` : `День ${n}`;
  }

  function renderCookingPlan() {
    const grid = document.getElementById('cookingPlanGrid');
    const pillsEl = document.getElementById('cookingDayPills');
    const addAllBtn = document.getElementById('btnAddAllMissingToBasket');
    if (!grid || !pillsEl) return;

    const owner = ui.plannerOwner || 'me';
    const items = (state.cookingPlanByOwner && state.cookingPlanByOwner[owner]) || [];
    const days = Math.max(1, Math.min(14, Number(state.settings.planDays) || 3));

    const dayTabs = [{ id: 'all', label: `Все ${days} дня` }];
    const prepCnt = items.filter((x) => Number(x.day) === 0).length;
    for (let d = 1; d <= days; d++) {
      const cnt = items.filter((x) => Number(x.day) === d).length;
      const dayLabel = d === 1 && owner === 'me' ? 'День 1 · Сегодня вечер' : `День ${d}`;
      dayTabs.push({ id: String(d), label: `${dayLabel}${cnt > 0 ? ` (${cnt})` : ''}` });
    }
    if (prepCnt > 0) {
      dayTabs.push({ id: '0', label: `Заготовка (${prepCnt})` });
    }
    pillsEl.innerHTML = dayTabs
      .map(
        (t) =>
          `<button class="subcat-pill ${String(ui.cookingDayFilter) === t.id ? 'is-active' : ''}" data-cook-day="${t.id}" type="button">${escapeHtml(t.label)}</button>`
      )
      .join('');

    const headingEl = document.getElementById('cookingPlanRecipesHeading');
    if (headingEl) {
      headingEl.textContent =
        ui.cookingDayFilter === 'all'
          ? `Выбранные рецепты (${items.length}) — настройка порций и дней`
          : ui.cookingDayFilter === '0'
          ? `Заготовка на несколько дней (${items.length})`
          : `Рецепты на День ${ui.cookingDayFilter}`;
    }

    const visible =
      ui.cookingDayFilter === 'all' ? items : items.filter((x) => String(x.day ?? 0) === String(ui.cookingDayFilter));

    if (addAllBtn) addAllBtn.disabled = items.length === 0;

    if (items.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column:1 / -1;padding:24px 12px;">
          В контуре «${escapeHtml(getOwnerLabel(owner))}» пока не выбраны блюда из рецептов. Нажмите «+ Подобрать рецепт» и добавьте сюда салаты, горячее или перекусы на ${days} дня — тогда здесь будет видно, что и на сколько порций готовить.
        </div>
      `;
      return;
    }

    if (visible.length === 0) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1 / -1;padding:20px 12px;">На этот день пока ничего не запланировано.</div>`;
      return;
    }

    grid.innerHTML = visible
      .map((item) => {
        const evalRes = evaluateRecipeIngredients(item.ingredients || [], owner);
        const missingNames = evalRes.list
          .filter((row) => !row.isPantry && !row.inBasket)
          .map((row) => row.ing.name);
        const readyText =
          evalRes.nonPantryTotal === 0
            ? 'Только базовые специи'
            : evalRes.isFullReady
            ? `Все продукты есть в чеке (${evalRes.inBasketCount}/${evalRes.nonPantryTotal})`
            : `В чеке ${evalRes.inBasketCount} из ${evalRes.nonPantryTotal} · докупить: ${missingNames.slice(0, 4).join(', ')}${missingNames.length > 4 ? '...' : ''}`;

        let dayOptions = `<option value="0" ${Number(item.day) === 0 ? 'selected' : ''}>На все ${days} дн. (заготовка)</option>`;
        for (let d = 1; d <= days; d++) {
          dayOptions += `<option value="${d}" ${Number(item.day) === d ? 'selected' : ''}>День ${d}</option>`;
        }

        const currentSlot = item.mealSlot || guessMealSlotFromTitle(item.title, item.main_category, item.subcategory);
        const slotOptions = Object.entries(MEAL_SLOT_LABELS)
          .map(([sk, sl]) => `<option value="${sk}" ${sk === currentSlot ? 'selected' : ''}>${escapeHtml(sl)}</option>`)
          .join('');
        const methodBadge = item.cookMethod
          ? `<span class="cooking-method-tag">${escapeHtml(item.cookMethod)}</span>`
          : '';

        const totalEst = (item.cost_per_portion || 0) * (item.portions || 1);

        return `
          <article class="cooking-card" data-cook-uid="${escapeHtml(item.uid)}">
            <div class="cooking-card-top">
              <div class="cooking-card-thumb" data-open-recipe="${item.recipeId}" title="Открыть рецепт и шаги с фото">
                <img src="${escapeHtml(fixRecipeImgUrl(item.main_image_url))}" alt="${escapeHtml(item.title)}" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='${FALLBACK_SVG}'">
              </div>
              <div class="cooking-card-head">
                <div class="recipe-card-meta">
                  <span class="recipe-cat-tag">${escapeHtml(MEAL_SLOT_LABELS[currentSlot] || item.main_category || 'Рецепт')}</span>
                  ${methodBadge}
                  ${item.has_step_images ? `<span class="recipe-steps-tag">Фото шагов: ${item.step_images_count || item.steps_count}</span>` : ''}
                </div>
                <h4 class="cooking-card-title" data-open-recipe="${item.recipeId}">${escapeHtml(item.title)}</h4>
                <div class="mono" style="font-size:12px;color:var(--text-secondary);">${totalEst > 0 ? `~${formatRub(totalEst)} за ${item.portions} порц.` : `${item.portions} порц.`}</div>
              </div>
            </div>

            <div class="cooking-card-controls">
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                <select class="cooking-day-select" data-cook-set-slot="${escapeHtml(item.uid)}" aria-label="Прием пищи">
                  ${slotOptions}
                </select>
                <select class="cooking-day-select" data-cook-set-day="${escapeHtml(item.uid)}" aria-label="День приготовления">
                  ${dayOptions}
                </select>
              </div>
              <div class="stepper">
                <button type="button" data-cook-portions="-1" data-cook-uid="${escapeHtml(item.uid)}" aria-label="Уменьшить порции">−</button>
                <span class="mono">${item.portions} порц.</span>
                <button type="button" data-cook-portions="1" data-cook-uid="${escapeHtml(item.uid)}" aria-label="Увеличить порции">+</button>
              </div>
            </div>

            <div class="cooking-readiness ${evalRes.isFullReady ? 'is-ready' : ''}">${escapeHtml(readyText)}</div>

            <div class="cooking-card-actions">
              <button class="btn btn-secondary btn-sm" data-open-recipe="${item.recipeId}" type="button">Шаги с фото</button>
              ${
                evalRes.missingCatalogAddable > 0
                  ? `<button class="btn btn-primary btn-sm" data-cook-add-basket="${escapeHtml(item.uid)}" type="button">+ В чек (${evalRes.missingCatalogAddable})</button>`
                  : ''
              }
              <button class="btn btn-ghost btn-sm" data-cook-remove="${escapeHtml(item.uid)}" type="button">Убрать</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  function updateRecipeSafeLabel() {
    const labelEl = document.getElementById('filterRecipeSafeLabel');
    if (!labelEl) return;
    if (ui.owner === 'all') {
      labelEl.textContent = 'Без ограничений (вся база)';
    } else {
      labelEl.textContent = `Без нелюбимого (${getOwnerLabel(ui.owner)})`;
    }
  }

  function fixRecipeImgUrl(u) {
    if (!u) return FALLBACK_SVG;
    const urlStr = String(u);
    if (/^https?:\/\/img\.povar\.ru\//i.test(urlStr)) {
      if (typeof hasLocalApi !== 'undefined' && hasLocalApi) {
        return `/api/recipe-img?u=${encodeURIComponent(urlStr)}`;
      }
      return `https://btzgkuaudcutqaazcakr.supabase.co/functions/v1/recipe-img?u=${encodeURIComponent(urlStr)}`;
    }
    return urlStr;
  }

  function formatRecipeKbzhu(k) {
    if (!k || !k['Калорийность']) return 'КБЖУ не указано';
    return `${k['Калорийность']} ккал · Б ${k['Белки'] ?? '-'} · Ж ${k['Жиры'] ?? '-'} · У ${k['Углеводы'] ?? '-'}`;
  }

  function formatScaledIngredient(val, rawUnit, factor = 1, exactGrams = false) {
    let unit = String(rawUnit || '').trim();
    const uLowOrig = unit.toLowerCase();
    if (val === null || val === undefined || String(val).trim() === '') {
      return (uLowOrig === 'по вкусу' || uLowOrig.startsWith('част')) ? 'по вкусу' : unit || 'по вкусу';
    }
    const str = String(val).trim();
    let num = parseFloat(str.replace(',', '.'));
    if (Number.isNaN(num)) return [str, unit].filter(Boolean).join(' ').trim();

    num = num * (Number(factor) || 1);
    if (num <= 0) return [str, unit].filter(Boolean).join(' ').trim();

    if (uLowOrig === 'кг' || uLowOrig.startsWith('килограмм')) {
      if (num < 2) {
        num = num * 1000;
        unit = 'г';
      } else {
        unit = 'кг';
      }
    } else if (uLowOrig === 'л' || uLowOrig.startsWith('литр')) {
      if (num < 2) {
        num = num * 1000;
        unit = 'мл';
      } else {
        unit = 'л';
      }
    }

    const uNow = unit.toLowerCase();
    if (uNow === 'г' || uNow.startsWith('грамм')) {
      const rounded = exactGrams
        ? Math.max(1, Math.round(num))
        : (num >= 20 ? Math.round(num / 5) * 5 : Math.max(1, Math.round(num)));
      return `${rounded} г`;
    }
    if (uNow === 'мл' || uNow.startsWith('миллилитр')) {
      const rounded = exactGrams
        ? Math.max(1, Math.round(num))
        : (num >= 20 ? Math.round(num / 5) * 5 : Math.max(1, Math.round(num)));
      return `${rounded} мл`;
    }
    if (
      uNow.startsWith('шт') ||
      uNow.includes('лож') ||
      uNow.includes('л.') ||
      uNow.startsWith('стакан') ||
      uNow.startsWith('ломт') ||
      uNow.startsWith('кусоч') ||
      uNow.startsWith('зубч') ||
      uNow.startsWith('пуч') ||
      uNow.startsWith('щеп') ||
      uNow.startsWith('вето')
    ) {
      if (uNow.startsWith('шт')) unit = 'шт.';
      else if (uNow.includes('ст.') || uNow.includes('столов')) unit = 'ст. л.';
      else if (uNow.includes('ч.') || uNow.includes('чайн')) unit = 'ч. л.';
      else if (uNow.startsWith('ломт')) unit = 'ломт.';
      else if (uNow.startsWith('зубч')) unit = 'зубч.';
      else if (uNow.startsWith('щеп')) unit = 'щеп.';

      let valStr;
      if (num < 0.35) valStr = '¼';
      else if (num < 0.75) valStr = '½';
      else if (num < 1.25) valStr = '1';
      else if (num < 1.75) valStr = '1.5';
      else valStr = String(Math.round(num * 2) / 2);

      return `${valStr} ${unit}`.trim();
    }

    const cleanNum = num >= 10 ? Math.round(num) : Number(num.toFixed(1));
    return [cleanNum, unit].filter(Boolean).join(' ').trim();
  }

  function renderRecipeCategoryTabs() {
    const tabsEl = document.getElementById('recipeCategoryTabs');
    if (!tabsEl || !recipeState.meta) return;
    tabsEl.innerHTML = recipeState.meta.categories
      .map((c) => {
        const active = recipeState.mainCategory === c.id ? 'is-active' : '';
        return `<button class="cat-tab ${active}" data-recipe-cat="${escapeHtml(c.id)}" role="tab" aria-selected="${recipeState.mainCategory === c.id}" type="button">${escapeHtml(c.label)} <span class="mono" style="opacity:0.7;font-size:11px;">(${c.count.toLocaleString('ru-RU')})</span></button>`;
      })
      .join('');
  }

  function renderRecipeSubcategories() {
    const selectEl = document.getElementById('recipeSubcategoryFilter');
    const pillsEl = document.getElementById('recipeSubcatPills');
    if (!selectEl || !pillsEl || !recipeState.meta) return;

    const list = recipeState.meta.subcategoriesByMain[recipeState.mainCategory] || [];
    const optionsHtml = ['<option value="all">Все подкатегории</option>']
      .concat(
        list.map(
          (s) =>
            `<option value="${escapeHtml(s.name)}" ${recipeState.subcategory === s.name ? 'selected' : ''}>${escapeHtml(s.name)} (${s.count})</option>`
        )
      )
      .join('');
    selectEl.innerHTML = optionsHtml;

    const topPills = list.slice(0, 12);
    if (topPills.length === 0) {
      pillsEl.innerHTML = '';
      return;
    }
    pillsEl.innerHTML =
      `<button class="subcat-pill ${recipeState.subcategory === 'all' ? 'is-active' : ''}" data-subcat="all" type="button">Все</button>` +
      topPills
        .map(
          (s) =>
            `<button class="subcat-pill ${recipeState.subcategory === s.name ? 'is-active' : ''}" data-subcat="${escapeHtml(s.name)}" type="button"><span>${escapeHtml(s.name)}</span><span class="mono" style="opacity:0.65;">${s.count}</span></button>`
        )
        .join('');
  }

  function renderRecipesStatusBar(basketCount) {
    const countEl = document.getElementById('recipesCountText');
    const hintEl = document.getElementById('recipesHintText');
    if (!countEl || !hintEl) return;

    if (recipeState.loading) {
      countEl.textContent = 'Подбираю рецепты...';
      return;
    }
    if (recipeState.error) {
      countEl.textContent = recipeState.error;
      return;
    }

    const totalStr = recipeState.total.toLocaleString('ru-RU');
    countEl.textContent = `Найдено рецептов: ${totalStr} · стр. ${recipeState.page} из ${recipeState.totalPages}`;
    hintEl.textContent =
      basketCount > 0
        ? `Совпадение (%) считается только по ${basketCount} товар. в активной корзине (соль/вода/перец — дома)`
        : 'Корзина пока пуста: откройте рецепт, чтобы добавить продукты в чек или в «Что готовить»';
  }

  function renderRecipesGrid() {
    const grid = document.getElementById('recipesGrid');
    const pagEl = document.getElementById('recipesPagination');
    if (!grid || !pagEl) return;

    if (location.protocol !== 'http:' && location.protocol !== 'https:') {
      grid.innerHTML = `
        <div class="empty-state-card">
          <h2 class="empty-state-title">Запустите сайт через «Открыть Хруст.cmd»</h2>
          <p class="empty-state-desc">Файл с 17 153 рецептами весит 84 МБ, поэтому браузер не может читать его напрямую с диска через file://. Запустите «Открыть Хруст.cmd», чтобы работали все фильтры, поиск и пошаговые фото.</p>
        </div>
      `;
      pagEl.innerHTML = '';
      return;
    }

    if (!hasLocalApi && (recipeState.error || !recipeState.meta)) {
      grid.innerHTML = `
        <div class="empty-state-card">
          <h2 class="empty-state-title">База 17 153 рецептов — на домашнем компьютере</h2>
          <p class="empty-state-desc">В онлайн-версии для телефона синхронизируются ваш чек покупок, галочки «Куплено», запасы «Уже есть дома» и готовый план «Что готовить». Полный поиск по 17 153 рецептам и пошаговые фото работают дома при запуске через ПК.</p>
        </div>
      `;
      pagEl.innerHTML = '';
      return;
    }

    if (recipeState.loading && recipeState.items.length === 0) {
      grid.innerHTML = '<div class="empty-state-card"><h2 class="empty-state-title">Загрузка рецептов...</h2></div>';
      pagEl.innerHTML = '';
      return;
    }

    const basketProds = getActiveBasketProducts();
    if (recipeState.items.length === 0) {
      const soupForHerHint =
        (ui.owner === 'her' || ui.owner === 'shared') &&
        recipeState.safeOnly &&
        recipeState.mainCategory === 'Супы';
      const emptyBasketFilter = (recipeState.fullBasketOnly || recipeState.onlyBasketMatch) && basketProds.length === 0;
      const titleText = soupForHerHint
        ? 'Супы скрыты для контура девушки'
        : emptyBasketFilter
        ? 'Активная корзина пока пуста'
        : 'По таким фильтрам рецепты не найдены';
      const descText = soupForHerHint
        ? 'Девушка не любит большинство супов, поэтому при включенном фильтре «Без нелюбимого» они скрыты. Снимите галочку или переключитесь на «Мое».'
        : emptyBasketFilter
        ? 'Сначала добавьте продукты в чек в «Базе продуктов» или снимите галочку «100% из корзины» / «Есть в корзине», чтобы смотреть все рецепты и добавлять их продукты в чек.'
        : 'Попробуйте очистить поиск, снять фильтр «100% из корзины» или выбрать другую подкатегорию.';
      grid.innerHTML = `
        <div class="empty-state-card">
          <h2 class="empty-state-title">${titleText}</h2>
          <p class="empty-state-desc">${descText}</p>
        </div>
      `;
      pagEl.innerHTML = '';
      return;
    }

    const hasBasket = basketProds.length > 0;
    const cookTargetOwner = getCookPlanTargetOwner();
    const plannedIds = new Set(((state.cookingPlanByOwner && state.cookingPlanByOwner[cookTargetOwner]) || []).map((x) => Number(x.recipeId)));

    grid.innerHTML = recipeState.items
      .map((r) => {
        const covPct = Math.round((r.coverageRatio || 0) * 100);
        const covLabel = covPct === 100 ? '100% в корзине' : `В корзине ${covPct}%`;
        const ingText = (r.ingredients_preview || []).join(', ');
        const portionText = r.cost_per_portion > 0 ? `~${formatRub(r.cost_per_portion)}` : '—';
        const setText = r.cost_budget > 0 ? `Набор ~${formatRub(r.cost_budget)} (${r.max_portions} порц.)` : 'Цена не указана';
        const isPlanned = plannedIds.has(Number(r.id));
        return `
          <article class="recipe-card" data-recipe-id="${r.id}">
            <button class="recipe-cover-btn" data-open-recipe="${r.id}" type="button" aria-label="Открыть рецепт ${escapeHtml(r.title)}">
              <img src="${escapeHtml(fixRecipeImgUrl(r.main_image_url))}" alt="${escapeHtml(r.title)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='${FALLBACK_SVG}'">
              <div class="recipe-cover-badges">
                <span class="recipe-badge-glass">${escapeHtml(r.main_category || 'Блюдо')}</span>
                ${hasBasket && covPct > 0 ? `<span class="recipe-badge-accent">${covLabel}</span>` : ''}
              </div>
            </button>
            <div class="recipe-card-body">
              <div class="recipe-card-meta">
                ${r.subcategory ? `<span class="recipe-cat-tag">${escapeHtml(r.subcategory)}</span>` : ''}
                ${r.cookMethod ? `<span class="cooking-method-tag">${escapeHtml(r.cookMethod)}</span>` : ''}
                ${r.has_step_images ? `<span class="recipe-steps-tag">Фото шагов: ${r.step_images_count}</span>` : `<span class="recipe-cat-tag">Шагов: ${r.steps_count}</span>`}
              </div>
              <h3 class="recipe-card-title" data-open-recipe="${r.id}">${escapeHtml(r.title)}</h3>
              <p class="recipe-ing-preview">${escapeHtml(ingText)}${r.ingredients_count > 5 ? ` и еще ${r.ingredients_count - 5}` : ''}</p>
              <div class="recipe-card-stats">
                <div class="spec-item">
                  <span class="spec-label">Порция</span>
                  <div class="spec-val mono">${portionText}</div>
                </div>
                <div class="spec-item">
                  <span class="spec-label">Ккал / 100 г</span>
                  <div class="spec-val mono">${r.kcal > 0 ? `${Math.round(r.kcal)} ккал` : '—'}</div>
                </div>
              </div>
              <div class="recipe-kbzhu-line mono">${escapeHtml(setText)} · ${escapeHtml(formatRecipeKbzhu(r.kbzhu))}</div>
              <div class="recipe-card-footer">
                <button class="btn btn-secondary btn-sm" data-open-recipe="${r.id}" type="button">Шаги и состав</button>
                <button class="btn ${isPlanned ? 'btn-primary' : 'btn-secondary'} btn-sm" data-add-cook="${r.id}" type="button" title="Добавить в «Что готовить»">${isPlanned ? 'В плане ✓' : '+ Готовить'}</button>
              </div>
            </div>
          </article>
        `;
      })
      .join('');

    if (recipeState.totalPages <= 1) {
      pagEl.innerHTML = '';
      return;
    }
    pagEl.innerHTML = `
      <button class="btn btn-secondary btn-sm" data-recipe-page="${recipeState.page - 1}" type="button" ${recipeState.page <= 1 ? 'disabled' : ''}>Назад</button>
      <span class="mono" style="font-size:13px;color:var(--text-secondary);">Страница ${recipeState.page} из ${recipeState.totalPages}</span>
      <button class="btn btn-secondary btn-sm" data-recipe-page="${recipeState.page + 1}" type="button" ${recipeState.page >= recipeState.totalPages ? 'disabled' : ''}>Вперед</button>
    `;
  }

  let recipeFetchSeq = 0;
  async function fetchRecipes() {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') {
      renderRecipesGrid();
      return;
    }
    const seq = ++recipeFetchSeq;
    recipeState.loading = true;
    recipeState.error = null;
    const basketProds = getActiveBasketProducts();
    const pantryProds = getPantryList().map((x) => ({ id: x.productId || x.id, name: x.name }));
    const combinedProductsForRecipeMatch = [...basketProds.map((p) => ({ id: p.id, name: p.name })), ...pantryProds];
    renderRecipesStatusBar(basketProds.length + pantryProds.length);

    try {
      const resp = await fetch('/api/recipes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mainCategory: recipeState.mainCategory,
          subcategory: recipeState.subcategory,
          q: recipeState.q,
          profile: ui.owner,
          safeOnly: recipeState.safeOnly,
          noOven: recipeState.noOven,
          withStepImages: recipeState.withStepImages,
          fullBasketOnly: recipeState.fullBasketOnly,
          onlyBasketMatch: recipeState.onlyBasketMatch,
          maxPortionCost: recipeState.maxPortionCost,
          sort: recipeState.sort,
          page: recipeState.page,
          limit: recipeState.limit,
          basketProducts: combinedProductsForRecipeMatch
        })
      });
      if (!resp.ok) throw new Error('Не удалось загрузить рецепты');
      const data = await resp.json();
      if (seq !== recipeFetchSeq) return;
      recipeState.items = data.items || [];
      recipeState.total = data.total || 0;
      recipeState.page = data.page || 1;
      recipeState.totalPages = data.totalPages || 1;
    } catch (err) {
      if (seq !== recipeFetchSeq) return;
      recipeState.error = err.message || 'Ошибка загрузки рецептов';
    } finally {
      if (seq !== recipeFetchSeq) return;
      recipeState.loading = false;
      renderRecipesStatusBar(basketProds.length + pantryProds.length);
      renderRecipesGrid();
    }
  }

  function renderRecipeModalBody() {
    const r = recipeState.activeDetail;
    if (!r || !recipeModalBody) return;

    const factor = recipeState.detailPortions;
    const k = r.kbzhu_per_100g || {};
    const evalRes = evaluateRecipeIngredients(r.ingredients_per_one_portion || [], ui.owner);
    const budgetTotal = parseFloat(r.shopping_info?.estimated_cost_budget || '0') || 0;
    const maxP = r.max_portions || 1;
    const portionCost = r.cost_per_portion || (budgetTotal ? Math.round(budgetTotal / maxP) : 0);
    const addTargetLabel = getOwnerLabel(getTargetBucketForAdd());
    const cookTargetOwner = getCookPlanTargetOwner();
    const isAlreadyInPlan = ((state.cookingPlanByOwner && state.cookingPlanByOwner[cookTargetOwner]) || []).some(
      (x) => Number(x.recipeId) === Number(r.id)
    );

    const ingsHtml = evalRes.list
      .map(({ ing, isWater, inPantryItem, inBasket, inCatalog, compat }) => {
        const amountStr = formatScaledIngredient(ing.amount_per_one_portion, ing.unit, factor, Boolean(r.scaleNote));
        let badgeHtml = '';
        let addBtnHtml = '';
        let rowClass = '';

        if (isWater) {
          rowClass = 'is-pantry';
          badgeHtml = '<span class="recipe-cat-tag">Дома (база)</span>';
        } else if (inPantryItem) {
          rowClass = 'is-in-basket';
          badgeHtml = `<span class="fridge-tag" title="${escapeHtml(inPantryItem.name)}">Дома есть ✓</span>`;
        } else if (inBasket) {
          rowClass = compat.status === 'avoid' ? 'is-avoid' : 'is-in-basket';
          badgeHtml = `<span class="fridge-tag" title="${escapeHtml(inBasket.name)}">В чеке</span>`;
        } else if (inCatalog) {
          if (compat.status === 'avoid') {
            rowClass = 'is-avoid';
            badgeHtml = `<span class="her-tag is-avoid" title="${escapeHtml(inCatalog.name)}">Не ест (${escapeHtml(inCatalog.name)})</span>`;
          } else {
            badgeHtml = `<span class="recipe-cat-tag" title="${escapeHtml(inCatalog.name)}">Есть в Магните</span>`;
            addBtnHtml = `<button class="recipe-ing-add-btn" data-add-ing="${escapeHtml(inCatalog.id)}" type="button" title="Добавить «${escapeHtml(inCatalog.name)}» в «${escapeHtml(addTargetLabel)}»">+ В чек</button>`;
          }
        } else {
          badgeHtml = '<span class="sample-tag">Нет в каталоге</span>';
        }

        return `
          <div class="recipe-ing-row ${rowClass}">
            <div class="recipe-ing-name">
              <span>${escapeHtml(ing.name)}</span>
              ${badgeHtml}
            </div>
            <div class="recipe-ing-right">
              <span class="recipe-ing-amount mono">${escapeHtml(amountStr || 'по вкусу')}</span>
              ${addBtnHtml}
            </div>
          </div>
        `;
      })
      .join('');

    const stepsHtml = (r.cooking_steps || [])
      .map((st, idx) => {
        const num = st.step_number || idx + 1;
        const cleanText = String(st.text || '').replace(/^\d+\.\s*\t*/, '').trim();
        const hasImg = Boolean(st.image_url);
        return `
          <article class="recipe-step-card ${hasImg ? '' : 'no-photo'}">
            ${
              hasImg
                ? `<div class="recipe-step-photo"><img src="${escapeHtml(fixRecipeImgUrl(st.image_url))}" alt="Шаг ${num}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.closest('.recipe-step-card')?.classList.add('no-photo');this.parentElement?.remove();"></div>`
                : ''
            }
            <div class="recipe-step-content">
              <div class="recipe-step-num mono">Шаг ${num}</div>
              <p class="recipe-step-text">${escapeHtml(cleanText)}</p>
            </div>
          </article>
        `;
      })
      .join('');

    recipeModalBody.innerHTML = `
      <div class="recipe-hero">
        <div class="recipe-hero-image">
          <img src="${escapeHtml(fixRecipeImgUrl(r.main_image_url))}" alt="${escapeHtml(r.title)}" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='${FALLBACK_SVG}'">
        </div>
        <div class="recipe-hero-info">
          <div class="recipe-macro-grid">
            <div class="recipe-macro-box">
              <span class="spec-label">Порция (оценка)</span>
              <div class="spec-val mono">${portionCost > 0 ? `~${formatRub(portionCost)}` : '—'}</div>
            </div>
            <div class="recipe-macro-box">
              <span class="spec-label">Набор в магазине</span>
              <div class="spec-val mono">${budgetTotal > 0 ? `~${formatRub(budgetTotal)} / ${maxP} порц.` : '—'}</div>
            </div>
            <div class="recipe-macro-box">
              <span class="spec-label">Калорийность / 100 г</span>
              <div class="spec-val mono">${k['Калорийность'] ? `${k['Калорийность']} ккал` : 'Не указано'}</div>
            </div>
            <div class="recipe-macro-box">
              <span class="spec-label">Б / Ж / У на 100 г</span>
              <div class="spec-val mono">${k['Калорийность'] ? `${k['Белки'] ?? '-'} / ${k['Жиры'] ?? '-'} / ${k['Углеводы'] ?? '-'}` : '—'}</div>
            </div>
          </div>

          <div class="recipe-portions-bar">
            <div>
              <div style="font-size:13px;font-weight:500;">Расчет граммовок на порции</div>
              <div style="font-size:12px;color:var(--text-muted);">Изменится количество в списке ингредиентов ниже</div>
            </div>
            <div class="stepper" style="flex-shrink:0;">
              <button data-recipe-portions="-1" type="button" aria-label="Уменьшить порции">−</button>
              <span class="mono">${factor} порц.</span>
              <button data-recipe-portions="1" type="button" aria-label="Увеличить порции">+</button>
            </div>
          </div>

          <div class="recipe-modal-actions">
            <button class="btn btn-primary btn-sm" data-action="add-to-cook" type="button">${isAlreadyInPlan ? '✓ Еще раз в «Что готовить»' : '+ В «Что готовить»'}</button>
            ${
              evalRes.missingCatalogAddable > 0
                ? `<button class="btn btn-secondary btn-sm" data-action="add-all-ings" type="button">Добавить в чек «${escapeHtml(addTargetLabel)}» (${evalRes.missingCatalogAddable})</button>`
                : ''
            }
            ${
              r.recipe_url
                ? `<a class="btn btn-ghost btn-sm" href="${escapeHtml(r.recipe_url)}" target="_blank" rel="noopener noreferrer">На povar.ru</a>`
                : ''
            }
          </div>
        </div>
      </div>

      <section>
        <h3 class="recipe-section-title">Ингредиенты на ${factor} порц. (в чеке: ${evalRes.inBasketCount} из ${evalRes.nonPantryTotal})</h3>
        ${r.scaleNote ? `<div class="recipe-ready-banner is-ok" style="margin-bottom:10px;">${escapeHtml(r.scaleNote)}</div>` : ''}
        <div class="recipe-ingredients-list">${ingsHtml}</div>
      </section>

      <section>
        <h3 class="recipe-section-title">Пошаговое приготовление (${(r.cooking_steps || []).length})</h3>
        <div class="recipe-steps-list">${stepsHtml}</div>
      </section>
    `;
  }

  function findPlanItemByRecipeId(id) {
    const rid = Number(id);
    const preferred = getCookPlanTargetOwner();
    const order = [preferred, 'me', 'her', 'shared'];
    for (const key of order) {
      const list = (state.cookingPlanByOwner && state.cookingPlanByOwner[key]) || [];
      const hit = list.find((x) => Number(x.recipeId) === rid);
      if (hit) return hit;
    }
    return null;
  }

  async function openRecipeModal(id) {
    lastTriggerEl = document.activeElement;
    document.getElementById('recipeModalTitle').textContent = 'Загрузка рецепта...';
    document.getElementById('recipeModalBadges').innerHTML = '';
    recipeModalBody.innerHTML = '<div style="padding:24px;text-align:center;color:var(--text-secondary);">Загружаю шаги и фотографии...</div>';
    recipeModal.hidden = false;

    const planItem = findPlanItemByRecipeId(id);
    const applyDetail = (detail) => {
      recipeState.activeDetail = detail;
      recipeState.detailPortions = planItem ? Math.max(1, Number(planItem.portions) || 1) : 1;
      document.getElementById('recipeModalTitle').textContent = detail.title;
      document.getElementById('recipeModalBadges').innerHTML = [
        detail.main_category ? `<span class="recipe-cat-tag">${escapeHtml(detail.main_category)}</span>` : '',
        detail.subcategory ? `<span class="recipe-cat-tag">${escapeHtml(detail.subcategory)}</span>` : '',
        planItem?.customScaled ? `<span class="fridge-tag">Под твою закупку · ${recipeState.detailPortions} порц.</span>` : '',
        detail.has_step_images ? `<span class="recipe-steps-tag">Пошаговые фото: ${detail.step_images_count}</span>` : ''
      ].join('');
      renderRecipeModalBody();
      document.getElementById('btnCloseRecipeModal')?.focus();
    };

    try {
      if (planItem && planItem.customScaled && Array.isArray(planItem.cooking_steps) && planItem.cooking_steps.length > 0) {
        applyDetail({
          id: planItem.recipeId,
          title: planItem.title,
          recipe_url: planItem.recipe_url,
          main_category: planItem.main_category,
          subcategory: planItem.subcategory,
          main_image_url: planItem.main_image_url,
          kbzhu_per_100g: planItem.kbzhu_per_100g || {},
          cost_per_portion: planItem.cost_per_portion,
          max_portions: planItem.portions || 1,
          scaleNote: planItem.scaleNote || '',
          ingredients_per_one_portion: planItem.ingredients || [],
          cooking_steps: planItem.cooking_steps,
          has_step_images: planItem.has_step_images,
          step_images_count: planItem.step_images_count || planItem.cooking_steps.length
        });
        return;
      }

      const resp = await fetch(`/api/recipes/${id}`, { cache: 'no-store' });
      if (!resp.ok) throw new Error('Не удалось загрузить рецепт');
      const detail = await resp.json();
      if (planItem && planItem.customScaled && Array.isArray(planItem.ingredients) && planItem.ingredients.length > 0) {
        detail.ingredients_per_one_portion = planItem.ingredients;
        detail.scaleNote = planItem.scaleNote || '';
      }
      applyDetail(detail);
    } catch (err) {
      document.getElementById('recipeModalTitle').textContent = 'Ошибка загрузки рецепта';
      recipeModalBody.innerHTML = `<div style="padding:24px;color:#b91c1c;">${escapeHtml(err.message || 'Ошибка загрузки')}</div>`;
    }
  }

  function closeRecipeModal() {
    if (!recipeModal) return;
    recipeModal.hidden = true;
    if (lastTriggerEl && typeof lastTriggerEl.focus === 'function') {
      lastTriggerEl.focus();
    }
  }

  document.getElementById('btnCloseRecipeModal')?.addEventListener('click', closeRecipeModal);
  recipeModal?.addEventListener('click', (e) => {
    if (e.target === recipeModal) closeRecipeModal();
  });
  recipeModalBody?.addEventListener('click', (e) => {
    const porBtn = e.target.closest('[data-recipe-portions]');
    if (porBtn) {
      const delta = Number(porBtn.dataset.recipePortions) || 0;
      recipeState.detailPortions = Math.min(12, Math.max(1, recipeState.detailPortions + delta));
      renderRecipeModalBody();
      return;
    }
    const addIngBtn = e.target.closest('[data-add-ing]');
    if (addIngBtn) {
      updateCart(getTargetBucketForAdd(), addIngBtn.dataset.addIng, 1);
      return;
    }
    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn && recipeState.activeDetail) {
      if (actionBtn.dataset.action === 'add-all-ings') {
        addRecipeIngredientsToBasket(recipeState.activeDetail.ingredients_per_one_portion || [], getTargetBucketForAdd());
      } else if (actionBtn.dataset.action === 'add-to-cook') {
        addRecipeToCookingPlan(recipeState.activeDetail.id, 0, recipeState.detailPortions);
      }
    }
  });

  // События вкладки «Что готовить»
  document.getElementById('btnGoToRecipes')?.addEventListener('click', () => {
    switchView('recipes');
  });

  document.getElementById('btnAddAllMissingToBasket')?.addEventListener('click', () => {
    const owner = ui.plannerOwner || 'me';
    const items = (state.cookingPlanByOwner && state.cookingPlanByOwner[owner]) || [];
    const allIngs = items.flatMap((x) => x.ingredients || []);
    addRecipeIngredientsToBasket(allIngs, owner);
  });

  document.getElementById('btnSaveCycleHistory')?.addEventListener('click', saveCurrentCycleToHistory);

  document.getElementById('mealHistoryList')?.addEventListener('click', (e) => {
    const loadBtn = e.target.closest('[data-history-load]');
    if (loadBtn) {
      const entry = (state.mealPlanHistory || []).find((x) => x.id === loadBtn.dataset.historyLoad);
      if (entry && Array.isArray(entry.mealsSnapshot)) {
        const targetOwner = entry.owner || ui.plannerOwner || 'me';
        state.mealsByOwner[targetOwner] = entry.mealsSnapshot.map((m) => ({
          ...m,
          items: (m.items || []).map((i) => ({ ...i }))
        }));
        if (Array.isArray(entry.cookSnapshot)) {
          state.cookingPlanByOwner[targetOwner] = entry.cookSnapshot.map((c) => ({ ...c }));
        }
        saveState();
        renderAll();
        showToast(`Загружен «${entry.title}»`);
      }
      return;
    }
    const delBtn = e.target.closest('[data-history-del]');
    if (delBtn) {
      state.mealPlanHistory = (state.mealPlanHistory || []).filter((x) => x.id !== delBtn.dataset.historyDel);
      saveState();
      renderMealHistory();
    }
  });

  document.getElementById('cookingDayPills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cook-day]');
    if (!btn) return;
    ui.cookingDayFilter = btn.dataset.cookDay;
    renderPlanner();
  });

  document.getElementById('cookingPlanGrid')?.addEventListener('click', (e) => {
    const opener = e.target.closest('[data-open-recipe]');
    if (opener) {
      openRecipeModal(opener.dataset.openRecipe);
      return;
    }
    const owner = ui.plannerOwner || 'me';
    const list = (state.cookingPlanByOwner && state.cookingPlanByOwner[owner]) || [];

    const porBtn = e.target.closest('[data-cook-portions]');
    if (porBtn) {
      const uid = porBtn.dataset.cookUid;
      const item = list.find((x) => x.uid === uid);
      if (item) {
        item.portions = Math.min(20, Math.max(1, (Number(item.portions) || 1) + Number(porBtn.dataset.cookPortions)));
        saveState();
        renderAll();
      }
      return;
    }

    const addBasketBtn = e.target.closest('[data-cook-add-basket]');
    if (addBasketBtn) {
      const item = list.find((x) => x.uid === addBasketBtn.dataset.cookAddBasket);
      if (item) addRecipeIngredientsToBasket(item.ingredients || [], owner);
      return;
    }

    const remBtn = e.target.closest('[data-cook-remove]');
    if (remBtn) {
      const uid = remBtn.dataset.cookRemove;
      state.cookingPlanByOwner[owner] = list.filter((x) => x.uid !== uid);
      saveState();
      renderAll();
    }
  });

  document.getElementById('cookingPlanGrid')?.addEventListener('change', (e) => {
    const owner = ui.plannerOwner || 'me';
    const list = (state.cookingPlanByOwner && state.cookingPlanByOwner[owner]) || [];
    const slotSel = e.target.closest('[data-cook-set-slot]');
    if (slotSel) {
      const item = list.find((x) => x.uid === slotSel.dataset.cookSetSlot);
      if (item) {
        item.mealSlot = slotSel.value;
        saveState();
        renderPlanner();
      }
      return;
    }
    const sel = e.target.closest('[data-cook-set-day]');
    if (!sel) return;
    const item = list.find((x) => x.uid === sel.dataset.cookSetDay);
    if (item) {
      item.day = Number(sel.value) || 0;
      saveState();
      renderAll();
    }
  });

  document.getElementById('recipeCategoryTabs')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-recipe-cat]');
    if (!btn) return;
    recipeState.mainCategory = btn.dataset.recipeCat;
    recipeState.subcategory = 'all';
    recipeState.page = 1;
    renderRecipeCategoryTabs();
    renderRecipeSubcategories();
    fetchRecipes();
  });

  document.getElementById('recipeSubcatPills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-subcat]');
    if (!btn) return;
    recipeState.subcategory = btn.dataset.subcat;
    recipeState.page = 1;
    renderRecipeSubcategories();
    fetchRecipes();
  });

  document.getElementById('recipeSubcategoryFilter')?.addEventListener('change', (e) => {
    recipeState.subcategory = e.target.value;
    recipeState.page = 1;
    renderRecipeSubcategories();
    fetchRecipes();
  });

  document.getElementById('recipeSortFilter')?.addEventListener('change', (e) => {
    recipeState.sort = e.target.value;
    recipeState.page = 1;
    fetchRecipes();
  });

  document.getElementById('recipeCostFilter')?.addEventListener('change', (e) => {
    recipeState.maxPortionCost = Number(e.target.value) || 0;
    recipeState.page = 1;
    fetchRecipes();
  });

  document.getElementById('filterRecipeSafeOnly')?.addEventListener('change', (e) => {
    recipeState.safeOnly = e.target.checked;
    recipeState.page = 1;
    fetchRecipes();
  });

  document.getElementById('filterRecipeFullBasket')?.addEventListener('change', (e) => {
    recipeState.fullBasketOnly = e.target.checked;
    recipeState.page = 1;
    fetchRecipes();
  });

  document.getElementById('filterRecipeBasketOnly')?.addEventListener('change', (e) => {
    recipeState.onlyBasketMatch = e.target.checked;
    recipeState.page = 1;
    fetchRecipes();
  });

  document.getElementById('filterRecipeNoOven')?.addEventListener('change', (e) => {
    recipeState.noOven = e.target.checked;
    recipeState.page = 1;
    fetchRecipes();
  });

  document.getElementById('filterRecipeStepImages')?.addEventListener('change', (e) => {
    recipeState.withStepImages = e.target.checked;
    recipeState.page = 1;
    fetchRecipes();
  });

  let recipeSearchTimer = null;
  document.getElementById('recipeSearchInput')?.addEventListener('input', (e) => {
    recipeState.q = e.target.value;
    recipeState.page = 1;
    clearTimeout(recipeSearchTimer);
    recipeSearchTimer = setTimeout(() => fetchRecipes(), 180);
  });

  document.getElementById('recipesGrid')?.addEventListener('click', (e) => {
    const cookBtn = e.target.closest('[data-add-cook]');
    if (cookBtn) {
      addRecipeToCookingPlan(cookBtn.dataset.addCook, 0, 1);
      return;
    }
    const opener = e.target.closest('[data-open-recipe]');
    if (!opener) return;
    openRecipeModal(opener.dataset.openRecipe);
  });

  document.getElementById('recipesPagination')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-recipe-page]');
    if (!btn || btn.disabled) return;
    recipeState.page = Number(btn.dataset.recipePage) || 1;
    fetchRecipes();
    document.getElementById('view-recipes')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  async function initRecipes() {
    updateRecipeSafeLabel();
    if (location.protocol !== 'http:' && location.protocol !== 'https:') {
      document.getElementById('navCountRecipes').textContent = '17k';
      return;
    }
    try {
      const resp = await fetch('/api/recipes/meta', { cache: 'no-store' });
      if (!resp.ok) {
        document.getElementById('navCountRecipes').textContent = 'ПК';
        return;
      }
      hasLocalApi = true;
      recipeState.meta = await resp.json();
      const countEl = document.getElementById('navCountRecipes');
      if (countEl) countEl.textContent = Number(recipeState.meta.total || 0).toLocaleString('ru-RU');
      renderRecipeCategoryTabs();
      renderRecipeSubcategories();
      if (ui.view === 'recipes') fetchRecipes();
    } catch {
      const countEl = document.getElementById('navCountRecipes');
      if (countEl) countEl.textContent = 'ПК';
    }
  }

  function initThemeToggle() {
    const btn = document.getElementById('themeToggleBtn');
    const label = document.getElementById('themeToggleLabel');
    if (!btn) return;

    const applyUi = (isDark) => {
      document.documentElement.dataset.theme = isDark ? 'dark' : 'light';
      btn.setAttribute('aria-checked', String(isDark));
      btn.title = isDark ? 'Переключить на светлую тему' : 'Переключить на тёмную тему';
      if (label) label.textContent = isDark ? 'Тёмная' : 'Светлая';
    };

    applyUi(document.documentElement.dataset.theme === 'dark');

    btn.addEventListener('click', () => {
      const nextDark = document.documentElement.dataset.theme !== 'dark';
      const saveChoice = () => {
        try {
          localStorage.setItem('hrust_theme', nextDark ? 'dark' : 'light');
        } catch {}
      };

      const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (typeof document.startViewTransition === 'function' && !reduceMotion) {
        const rect = btn.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        const endRadius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y));

        const transition = document.startViewTransition(() => {
          applyUi(nextDark);
          saveChoice();
        });

        transition.ready
          .then(() => {
            document.documentElement.animate(
              {
                clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endRadius}px at ${x}px ${y}px)`]
              },
              {
                duration: 560,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                pseudoElement: '::view-transition-new(root)'
              }
            );
          })
          .catch(() => {});
        return;
      }

      document.documentElement.classList.add('theme-animating');
      applyUi(nextDark);
      saveChoice();
      clearTimeout(initThemeToggle._timer);
      initThemeToggle._timer = setTimeout(() => {
        document.documentElement.classList.remove('theme-animating');
      }, 460);
    });
  }

  async function pullServerStateOnce(initialCheck = false) {
    if (serverSyncInFlight) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    serverSyncInFlight = true;
    try {
      // 1. Локальный сервер (если открыт дома с ПК/LAN)
      if (hasLocalApi) {
        try {
          const resp = await fetch('/api/state', { cache: 'no-store' });
          if (resp.ok) {
            const payload = await resp.json();
            if (!payload || payload.exists === false) {
              state.syncRev = Math.max(Date.now(), Number(state.syncRev) || 1);
              await fetch('/api/state', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ rev: state.syncRev, force: true, state })
              }).catch(() => {});
            } else {
              const remoteRev = Number(payload.rev) || 0;
              const localRev = Number(state.syncRev) || 0;
              if (remoteRev > localRev) applyServerState(payload);
            }
          }
        } catch {}
      }

      // 2. Облачный Supabase (доступен всегда — и дома, и на GitHub Pages по 4G)
      const cloud = window.HrustCloud;
      if (!cloud) return;
      const pin = cloud.getSavedPin();
      if (!pin) {
        renderCloudStatus('pin', 'Облако: нужен PIN');
        if (initialCheck && !hasLocalApi) {
          openPinModal();
        }
        return;
      }

      const st = await cloud.getStatus();
      if (!st || !st.exists) {
        const created = await cloud.unlock(pin, state);
        if (created && created.ok) {
          state.syncRev = created.rev || state.syncRev;
          try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
          renderCloudStatus('ok', 'Облако Supabase: ок');
        }
        return;
      }

      const cloudRev = Number(st.rev) || 0;
      const localRev = Number(state.syncRev) || 0;
      if (cloudRev > localRev) {
        const unlocked = await cloud.unlock(pin, null);
        if (unlocked && unlocked.ok && unlocked.state) {
          applyServerState({ rev: unlocked.rev, state: unlocked.state });
          if (hasLocalApi) {
            await fetch('/api/state', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ rev: state.syncRev, force: true, state })
            }).catch(() => {});
          }
          renderCloudStatus('ok', 'Облако Supabase: ок');
        } else if (unlocked && !unlocked.ok) {
          renderCloudStatus('error', 'Облако: неверный PIN');
        }
      } else if (localRev > cloudRev && !initialCheck) {
        const pushed = await cloud.push(pin, localRev, state, false);
        if (pushed && pushed.ok) {
          renderCloudStatus('ok', 'Облако Supabase: ок');
        }
      } else if (localRev > cloudRev && initialCheck) {
        // На старте если в облаке старее и у нас не пустой стартовый шаблон (syncRev > 1) — пушим
        if (localRev > 1) {
          await cloud.push(pin, localRev, state, false);
        } else {
          const unlocked = await cloud.unlock(pin, null);
          if (unlocked && unlocked.ok && unlocked.state) applyServerState({ rev: unlocked.rev, state: unlocked.state });
        }
        renderCloudStatus('ok', 'Облако Supabase: ок');
      } else {
        renderCloudStatus('ok', 'Облако Supabase: ок');
      }
    } catch {
      renderCloudStatus('error', 'Облако: нет связи');
    } finally {
      serverSyncInFlight = false;
    }
  }

  function initServerSync() {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') {
      renderCloudStatus('pin', 'Локальный файл');
      return;
    }
    setTimeout(() => pullServerStateOnce(true), 220);
    setInterval(() => {
      if (!document.hidden) pullServerStateOnce(false);
    }, 4500);
    window.addEventListener('focus', () => pullServerStateOnce(false));
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) pullServerStateOnce(false);
    });
  }

  // Инициализация
  initThemeToggle();
  syncSettingsInputs();
  renderAll();
  const initialViewParam = new URLSearchParams(location.search).get('view');
  if (initialViewParam && ['catalog', 'basket', 'planner', 'recipes'].includes(initialViewParam)) {
    switchView(initialViewParam);
  }
  initAutoPriceSync();
  initRecipes();
  initServerSync();
})();
