(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.ShelfProducts = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  const GRID_MODES = {
    '8x4': { id: '8x4', cols: 8, rows: 4, perCategory: 8, total: 32, label: '8열 × 4행 (총 32개 · 종류당 8개)' },
    '8x3': { id: '8x3', cols: 8, rows: 3, perCategory: 6, total: 24, label: '8열 × 3행 (총 24개 · 종류당 6개)' }
  };

  // 가로축(열) 기준: 세로 2줄씩 같은 상품 종류 (1~2열 과자, 3~4열 음료, 5~6열 라면, 7~8열 아이스크림)
  const CATEGORIES = [
    {
      id: 'snack',
      label: '과자류',
      shortLabel: '과자',
      emoji: '🍪',
      desc: '위아래 톱니 봉지 과자',
      badgeColor: '#F47B20',
      bgTint: '#FFF4E6',
      cols: [0, 1]
    },
    {
      id: 'drink',
      label: '음료류',
      shortLabel: '음료',
      emoji: '🥤',
      desc: '병·캔·빨대컵 음료',
      badgeColor: '#008061',
      bgTint: '#E8F7F2',
      cols: [2, 3]
    },
    {
      id: 'ramen',
      label: '라면류',
      shortLabel: '라면',
      emoji: '🍜',
      desc: '김이 모락모락 컵라면',
      badgeColor: '#E61E2A',
      bgTint: '#FDECEC',
      cols: [4, 5]
    },
    {
      id: 'icecream',
      label: '아이스크림류',
      shortLabel: '아이스크림',
      emoji: '🍦',
      desc: '막대바·콘·쭈쭈바',
      badgeColor: '#3B82F6',
      bgTint: '#EDF5FF',
      cols: [6, 7]
    }
  ];

  // 전체 32종 (8x4 모드는 8개 전부, 8x3 모드는 각 종류의 index 0..5 = 6개씩 24종 사용)
  const BASE_PRODUCTS = [
    // 1) 과자류 8종 (전부 지그재그 톱니 봉지 실루엣 통일!)
    { id: 'snack-1', category: 'snack', categoryLabel: '과자류', name: '포카 감자칩', price: 1100, visual: 'bag-potato', c1: '#2F80ED', c2: '#DBEAFE', c3: '#FACC15' },
    { id: 'snack-2', category: 'snack', categoryLabel: '과자류', name: '네겹 꼬북칩', price: 1500, visual: 'bag-turtle', c1: '#16A34A', c2: '#DCFCE7', c3: '#FACC15' },
    { id: 'snack-3', category: 'snack', categoryLabel: '과자류', name: '바삭 새우깡', price: 2100, visual: 'bag-shrimp', c1: '#EA580C', c2: '#FFEDD5', c3: '#EF4444' },
    { id: 'snack-4', category: 'snack', categoryLabel: '과자류', name: '고소 콘칩', price: 2600, visual: 'bag-corn', c1: '#EAB308', c2: '#FEF9C3', c3: '#F97316' },
    { id: 'snack-5', category: 'snack', categoryLabel: '과자류', name: '바삭 양파링', price: 3200, visual: 'bag-onion', c1: '#9333EA', c2: '#F3E8FF', c3: '#FDE68A' },
    { id: 'snack-6', category: 'snack', categoryLabel: '과자류', name: '달콤 초코별', price: 4200, visual: 'bag-chocostar', c1: '#78350F', c2: '#FEF3C7', c3: '#F59E0B' },
    { id: 'snack-7', category: 'snack', categoryLabel: '과자류', name: '허니 버터칩', price: 3600, visual: 'bag-honey', c1: '#F59E0B', c2: '#FEF08A', c3: '#FFFBEB' },
    { id: 'snack-8', category: 'snack', categoryLabel: '과자류', name: '통통 치즈볼', price: 4600, visual: 'bag-cheese', c1: '#C2410C', c2: '#FDBA74', c3: '#FDE047' },

    // 2) 음료류 8종 (병·캔·빨대컵 실루엣)
    { id: 'drink-1', category: 'drink', categoryLabel: '음료류', name: '단지 바나나우유', price: 1200, visual: 'jar-banana', c1: '#FDE047', c2: '#FEF9C3', c3: '#16A34A' },
    { id: 'drink-2', category: 'drink', categoryLabel: '음료류', name: '복숭아 아이스티', price: 1600, visual: 'bottle-peach', c1: '#FB7185', c2: '#FFE4E6', c3: '#22C55E' },
    { id: 'drink-3', category: 'drink', categoryLabel: '음료류', name: '톡톡 레몬사이다', price: 2200, visual: 'can-cider', c1: '#059669', c2: '#A7F3D0', c3: '#FDE047' },
    { id: 'drink-4', category: 'drink', categoryLabel: '음료류', name: '스파클 콜라', price: 2700, visual: 'can-cola', c1: '#DC2626', c2: '#27272A', c3: '#FFFFFF' },
    { id: 'drink-5', category: 'drink', categoryLabel: '음료류', name: '청포도 에이드', price: 3300, visual: 'bottle-grape', c1: '#84CC16', c2: '#ECFCCB', c3: '#4D7C0F' },
    { id: 'drink-6', category: 'drink', categoryLabel: '음료류', name: '달콤 초코라떼', price: 4300, visual: 'cup-choco', c1: '#78350F', c2: '#D97706', c3: '#FEF3C7' },
    { id: 'drink-7', category: 'drink', categoryLabel: '음료류', name: '망고 비타민주스', price: 3700, visual: 'bottle-mango', c1: '#F97316', c2: '#FFEDD5', c3: '#FACC15' },
    { id: 'drink-8', category: 'drink', categoryLabel: '음료류', name: '딸기 요거트컵', price: 4700, visual: 'cup-berry', c1: '#F472B6', c2: '#FCE7F3', c3: '#E11D48' },

    // 3) 라면류 8종 (전부 컵라면 용기 실루엣)
    { id: 'ramen-1', category: 'ramen', categoryLabel: '라면류', name: '얼큰 신컵라면', price: 1300, visual: 'cup-shin', c1: '#DC2626', c2: '#1F2937', c3: '#FDE047' },
    { id: 'ramen-2', category: 'ramen', categoryLabel: '라면류', name: '짜장 범벅컵', price: 1700, visual: 'cup-jjajang', c1: '#65A30D', c2: '#713F12', c3: '#FEF08A' },
    { id: 'ramen-3', category: 'ramen', categoryLabel: '라면류', name: '화끈 불닭컵', price: 2300, visual: 'cup-buldak', c1: '#18181B', c2: '#EF4444', c3: '#F97316' },
    { id: 'ramen-4', category: 'ramen', categoryLabel: '라면류', name: '순한 진국컵', price: 2800, visual: 'cup-mild', c1: '#2563EB', c2: '#FACC15', c3: '#EFF6FF' },
    { id: 'ramen-5', category: 'ramen', categoryLabel: '라면류', name: '꾸덕 치즈라면', price: 3400, visual: 'cup-cheese', c1: '#F59E0B', c2: '#FEF3C7', c3: '#EA580C' },
    { id: 'ramen-6', category: 'ramen', categoryLabel: '라면류', name: '새우 튀김우동', price: 4400, visual: 'cup-udon', c1: '#C2410C', c2: '#FED7AA', c3: '#F59E0B' },
    { id: 'ramen-7', category: 'ramen', categoryLabel: '라면류', name: '햄듬뿍 부대컵', price: 3800, visual: 'cup-budae', c1: '#B91C1C', c2: '#FCA5A5', c3: '#FDE047' },
    { id: 'ramen-8', category: 'ramen', categoryLabel: '라면류', name: '크림 로제떡컵', price: 4800, visual: 'cup-rose', c1: '#FB7185', c2: '#FFE4E6', c3: '#F97316' },

    // 4) 아이스크림류 8종 (전부 막대바 / 콘 / 쭈쭈바 튜브 실루엣 통일!)
    { id: 'ice-1', category: 'icecream', categoryLabel: '아이스크림류', name: '달콤 메론바', price: 1400, visual: 'bar-melon', c1: '#86EFAC', c2: '#22C55E', c3: '#D4A373' },
    { id: 'ice-2', category: 'icecream', categoryLabel: '아이스크림류', name: '시원 수박바', price: 1800, visual: 'bar-watermelon', c1: '#EF4444', c2: '#16A34A', c3: '#1F2937' },
    { id: 'ice-3', category: 'icecream', categoryLabel: '아이스크림류', name: '초코 크런치바', price: 2400, visual: 'bar-choco', c1: '#5D4037', c2: '#FDE047', c3: '#D4A373' },
    { id: 'ice-4', category: 'icecream', categoryLabel: '아이스크림류', name: '바삭 월드콘', price: 2900, visual: 'cone-world', c1: '#EF4444', c2: '#3B82F6', c3: '#D97706' },
    { id: 'ice-5', category: 'icecream', categoryLabel: '아이스크림류', name: '딸기 소프트콘', price: 3500, visual: 'cone-softberry', c1: '#F472B6', c2: '#FBCFE8', c3: '#D97706' },
    { id: 'ice-6', category: 'icecream', categoryLabel: '아이스크림류', name: '시원 탱크쭈쭈바', price: 4500, visual: 'tube-jjujju', c1: '#38BDF8', c2: '#BAE6FD', c3: '#0284C7' },
    { id: 'ice-7', category: 'icecream', categoryLabel: '아이스크림류', name: '회오리 스크류바', price: 3900, visual: 'bar-screw', c1: '#F43F5E', c2: '#FFF1F2', c3: '#D4A373' },
    { id: 'ice-8', category: 'icecream', categoryLabel: '아이스크림류', name: '포도 팡팡쭈쭈바', price: 4900, visual: 'tube-grape', c1: '#A855F7', c2: '#F3E8FF', c3: '#6B21A8' }
  ];

  const PRODUCTS = BASE_PRODUCTS.map((p) => ({ ...p }));

  function getGridSpec(gridMode) {
    return GRID_MODES[gridMode] || GRID_MODES['8x3'];
  }

  function getActiveProducts(gridMode) {
    const spec = getGridSpec(gridMode);
    const active = [];
    CATEGORIES.forEach((cat) => {
      const catItems = PRODUCTS.filter((p) => p.category === cat.id).slice(0, spec.perCategory);
      active.push(...catItems);
    });
    return active;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  /**
   * 선택한 규격(8x4=32개 또는 8x3=24개)에 맞춰 매 게임마다 무작위 가격 생성:
   * - 1,000원대(1,000~1,900), 2,000원대(2,000~2,900), 3,000원대(3,000~3,900), 4,000원대(4,100~4,900)
   * - 모든 활성 상품 가격이 서로 겹치지 않음 (종류 간 가격 중복 0)
   * - 각 종류 내부에 위 4개 구간이 최소 1개 이상 반드시 포함됨
   */
  function generateRandomPriceMap(gridMode = '8x3') {
    const spec = getGridSpec(gridMode);
    const bands = [
      shuffle([1000, 1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900]),
      shuffle([2000, 2100, 2200, 2300, 2400, 2500, 2600, 2700, 2800, 2900]),
      shuffle([3000, 3100, 3200, 3300, 3400, 3500, 3600, 3700, 3800, 3900]),
      shuffle([4100, 4200, 4300, 4400, 4500, 4600, 4700, 4800, 4900])
    ];

    const catPools = {};
    CATEGORIES.forEach((cat) => {
      catPools[cat.id] = [];
      // 1차: 4개 가격대 각각에서 1개씩 의무 배정 (종류별 4개)
      bands.forEach((b) => {
        catPools[cat.id].push(b.pop());
      });
    });

    // 2차: 남은 고유 가격 중 셔플해 부족분(8x3: 2개, 8x4: 4개) 추가 배정
    const extraPerCat = spec.perCategory - 4;
    const remaining = shuffle(bands.flat());
    CATEGORIES.forEach((cat) => {
      for (let i = 0; i < extraPerCat; i++) {
        catPools[cat.id].push(remaining.pop());
      }
      catPools[cat.id] = shuffle(catPools[cat.id]);
    });

    const priceMap = {};
    CATEGORIES.forEach((cat) => {
      const items = PRODUCTS.filter((p) => p.category === cat.id).slice(0, spec.perCategory);
      const assigned = catPools[cat.id];
      items.forEach((item, idx) => {
        priceMap[item.id] = assigned[idx];
      });
    });

    return priceMap;
  }

  function applyPriceMap(priceMap) {
    if (!priceMap || typeof priceMap !== 'object') return;
    PRODUCTS.forEach((p) => {
      if (typeof priceMap[p.id] === 'number') {
        p.price = priceMap[p.id];
      }
    });
  }

  function formatPrice(price) {
    return price.toLocaleString('ko-KR') + '원';
  }

  function getPriceBandText(price) {
    if (price < 1000) return '1,000원 미만';
    const thousand = Math.floor(price / 1000) * 1000;
    return thousand.toLocaleString('ko-KR') + '원대';
  }

  function createMissionText(product) {
    const band = getPriceBandText(product.price);
    return `${band} ${product.categoryLabel} 중 ${formatPrice(product.price)}짜리 상품`;
  }

  // Stage 1: 선택된 규격의 상품(32개 또는 24개) 완전 랜덤 배치
  function generateRandomLayout(gridMode = '8x3') {
    const active = getActiveProducts(gridMode);
    return shuffle(active.map((p) => p.id));
  }

  // Stage 2: 가로축 = 상품 종류(세로 2줄씩), 세로축 = 가격(위쪽 최저가 -> 아래쪽 최고가 오름차순)
  function generateOrganizedLayout(priceMap, gridMode = '8x3') {
    const spec = getGridSpec(gridMode);
    const getPrice = (p) => (priceMap && typeof priceMap[p.id] === 'number' ? priceMap[p.id] : p.price);
    const grid = new Array(spec.total).fill(null);

    CATEGORIES.forEach((cat) => {
      const items = PRODUCTS.filter((p) => p.category === cat.id)
        .slice(0, spec.perCategory)
        .sort((a, b) => getPrice(a) - getPrice(b));

      items.forEach((item, idx) => {
        const row = Math.floor(idx / 2); // 8x4: 0..3 / 8x3: 0..2
        const col = cat.cols[idx % 2];   // 0~1, 2~3, 4~5, 6~7
        grid[row * spec.cols + col] = item.id;
      });
    });

    return grid;
  }

  // 스테이지별 8라운드 미션 생성 (각 카테고리별 2개씩 고르게 출제, 중복 없음)
  function generateStageMissions(priceMap, gridMode = '8x3') {
    const spec = getGridSpec(gridMode);
    const getPrice = (p) => (priceMap && typeof priceMap[p.id] === 'number' ? priceMap[p.id] : p.price);
    const selected = [];
    CATEGORIES.forEach((cat) => {
      const items = shuffle(PRODUCTS.filter((p) => p.category === cat.id).slice(0, spec.perCategory));
      selected.push(items[0], items[1]);
    });
    return shuffle(selected).map((product, index) => {
      const price = getPrice(product);
      const pricedProd = { ...product, price };
      return {
        round: index + 1,
        productId: product.id,
        category: product.category,
        categoryLabel: product.categoryLabel,
        price,
        name: product.name,
        priceBand: getPriceBandText(price),
        missionText: createMissionText(pricedProd)
      };
    });
  }

  function getProductById(id, priceMap) {
    const found = PRODUCTS.find((p) => p.id === id);
    if (!found) return null;
    if (priceMap && typeof priceMap[id] === 'number') {
      return { ...found, price: priceMap[id] };
    }
    return found;
  }

  function getCategorySamples(countPerCategory = 3, gridMode = '8x3') {
    const spec = getGridSpec(gridMode);
    return CATEGORIES.map((cat) => ({
      ...cat,
      samples: PRODUCTS.filter((p) => p.category === cat.id).slice(0, Math.min(countPerCategory, spec.perCategory))
    }));
  }

  return {
    GRID_MODES,
    CATEGORIES,
    PRODUCTS,
    getGridSpec,
    getActiveProducts,
    generateRandomPriceMap,
    applyPriceMap,
    formatPrice,
    getPriceBandText,
    createMissionText,
    generateRandomLayout,
    generateOrganizedLayout,
    generateStageMissions,
    getProductById,
    getCategorySamples
  };
});
