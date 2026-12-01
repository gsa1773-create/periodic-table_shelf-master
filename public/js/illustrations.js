(function (root) {
  const OUTLINE = '#4A2E1B';

  function baseSvg(inner) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" class="product-svg" aria-hidden="true">
      <ellipse cx="60" cy="109" rx="34" ry="6.5" fill="rgba(74,46,27,0.14)"/>
      ${inner}
    </svg>`;
  }

  // 1) 과자류 공통 템플릿: 위아래 지그재그 톱니 봉지 과자 실루엣
  function snackBag(c1, c2, badgeInner) {
    return baseSvg(`
      <path d="M24 20 L30 13 L36 20 L42 13 L48 20 L54 13 L60 20 L66 13 L72 20 L78 13 L84 20 L90 13 L96 20 L92 98 L96 104 L90 99 L84 105 L78 99 L72 105 L66 99 L60 105 L54 99 L48 105 L42 99 L36 105 L30 99 L24 104 L28 98 Z"
            fill="${c1}" stroke="${OUTLINE}" stroke-width="3.6" stroke-linejoin="round"/>
      <line x1="28" y1="25" x2="92" y2="25" stroke="${OUTLINE}" stroke-width="2.2" opacity="0.45"/>
      <line x1="28" y1="93" x2="92" y2="93" stroke="${OUTLINE}" stroke-width="2.2" opacity="0.45"/>
      <rect x="33" y="31" width="54" height="56" rx="11" fill="${c2}" stroke="${OUTLINE}" stroke-width="2.6"/>
      <path d="M35 30 Q40 50 36 82" fill="none" stroke="rgba(255,255,255,0.55)" stroke-width="3.8" stroke-linecap="round"/>
      ${badgeInner}
    `);
  }

  // 2) 음료류 템플릿: 페트병 / 캔 / 빨대 컵
  function drinkBottle(c1, c2, labelInner) {
    return baseSvg(`
      <rect x="49" y="12" width="22" height="12" rx="4" fill="${c1}" stroke="${OUTLINE}" stroke-width="3.2"/>
      <path d="M46 24 L74 24 L82 42 L82 96 Q82 104 74 104 L46 104 Q38 104 38 96 L38 42 Z"
            fill="${c2}" stroke="${OUTLINE}" stroke-width="3.5" stroke-linejoin="round"/>
      <rect x="39" y="48" width="42" height="36" fill="${c1}" stroke="${OUTLINE}" stroke-width="2.5"/>
      <path d="M45 36 L45 94" stroke="rgba(255,255,255,0.65)" stroke-width="4" stroke-linecap="round"/>
      ${labelInner}
    `);
  }

  function drinkCan(c1, c2, labelInner) {
    return baseSvg(`
      <rect x="35" y="22" width="50" height="80" rx="11" fill="${c1}" stroke="${OUTLINE}" stroke-width="3.5"/>
      <ellipse cx="60" cy="24" rx="22" ry="6" fill="#E5E7EB" stroke="${OUTLINE}" stroke-width="3"/>
      <ellipse cx="60" cy="24" rx="8" ry="2.4" fill="#9CA3AF" stroke="${OUTLINE}" stroke-width="1.8"/>
      <path d="M43 34 L43 92" stroke="rgba(255,255,255,0.48)" stroke-width="4.5" stroke-linecap="round"/>
      ${labelInner}
    `);
  }

  function drinkStrawCup(c1, c2, c3, strawColor, badgeInner) {
    return baseSvg(`
      <path d="M64 12 L70 36" stroke="${strawColor}" stroke-width="5" stroke-linecap="round"/>
      <path d="M64 12 L70 36" stroke="${OUTLINE}" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M36 38 Q60 16 84 38 Z" fill="rgba(255,255,255,0.88)" stroke="${OUTLINE}" stroke-width="3.2"/>
      <path d="M34 38 L86 38 L78 102 Q77 105 71 105 L49 105 Q43 105 42 102 Z"
            fill="${c1}" stroke="${OUTLINE}" stroke-width="3.5" stroke-linejoin="round"/>
      <rect x="40" y="52" width="40" height="32" rx="7" fill="${c2}" stroke="${OUTLINE}" stroke-width="2.4"/>
      ${badgeInner}
    `);
  }

  // 3) 라면류 공통 템플릿: 컵라면 용기
  function ramenCup(c1, c2, emblemInner) {
    return baseSvg(`
      <path d="M24 34 L96 34 L86 101 Q85 105 79 105 L41 105 Q35 105 34 101 Z"
            fill="${c1}" stroke="${OUTLINE}" stroke-width="3.5" stroke-linejoin="round"/>
      <ellipse cx="60" cy="34" rx="37" ry="10" fill="#FFFBEB" stroke="${OUTLINE}" stroke-width="3.5"/>
      <path d="M31 46 L89 46 L85 88 L35 88 Z" fill="${c2}" stroke="${OUTLINE}" stroke-width="2.3"/>
      <path d="M46 18 Q43 13 48 9 M60 16 Q57 11 62 7 M74 18 Q71 13 76 9"
            fill="none" stroke="#D97706" stroke-width="3" stroke-linecap="round" opacity="0.75"/>
      ${emblemInner}
    `);
  }

  // 4) 쭈쭈바 튜브 공통 템플릿
  function jjujjuTube(c1, c2, c3, emblemInner) {
    return baseSvg(`
      <path d="M53 12 L67 12 L65 24 L55 24 Z" fill="#FFFFFF" stroke="${OUTLINE}" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="60" cy="11" r="5" fill="${c3}" stroke="${OUTLINE}" stroke-width="2.8"/>
      <path d="M49 24 L71 24 L75 94 Q75 104 60 104 Q45 104 45 94 Z"
            fill="${c1}" stroke="${OUTLINE}" stroke-width="3.6" stroke-linejoin="round"/>
      <path d="M48 44 Q60 39 72 44 L73 72 Q60 67 47 72 Z" fill="${c2}" stroke="${OUTLINE}" stroke-width="2.2"/>
      ${emblemInner}
      <path d="M51 32 L50 88" stroke="rgba(255,255,255,0.65)" stroke-width="3.5" stroke-linecap="round"/>
    `);
  }

  function renderProductSVG(product) {
    if (!product) return '';
    const { visual, c1, c2, c3 } = product;

    switch (visual) {
      // ===== 과자류 8종 (모두 지그재그 톱니 봉지!) =====
      case 'bag-potato':
        return snackBag(c1, c2, `
          <ellipse cx="54" cy="54" rx="16" ry="11" transform="rotate(-16 54 54)" fill="#FDE047" stroke="${OUTLINE}" stroke-width="2.8"/>
          <ellipse cx="68" cy="66" rx="14" ry="10" transform="rotate(18 68 66)" fill="#FACC15" stroke="${OUTLINE}" stroke-width="2.8"/>
          <circle cx="51" cy="52" r="2" fill="#B45309"/>
          <circle cx="62" cy="56" r="1.8" fill="#B45309"/>
          <circle cx="71" cy="67" r="2" fill="#B45309"/>
        `);

      case 'bag-turtle':
        return snackBag(c1, c2, `
          <rect x="42" y="45" width="36" height="28" rx="9" fill="#FDE047" stroke="${OUTLINE}" stroke-width="2.8"/>
          <path d="M44 52 H76 M44 59 H76 M44 66 H76 M52 47 V71 M60 47 V71 M68 47 V71" stroke="#D97706" stroke-width="2.2"/>
          <circle cx="60" cy="40" r="6" fill="#22C55E" stroke="${OUTLINE}" stroke-width="2.2"/>
        `);

      case 'bag-shrimp':
        return snackBag(c1, c2, `
          <rect x="43" y="42" width="10" height="35" rx="5" transform="rotate(-12 48 59)" fill="#FDE68A" stroke="${OUTLINE}" stroke-width="2.6"/>
          <rect x="56" y="40" width="10" height="37" rx="5" transform="rotate(7 61 58)" fill="#FCD34D" stroke="${OUTLINE}" stroke-width="2.6"/>
          <rect x="69" y="45" width="9.5" height="31" rx="5" transform="rotate(20 74 60)" fill="#FDE68A" stroke="${OUTLINE}" stroke-width="2.6"/>
          <path d="M45 50 L53 48 M46 58 L54 56 M47 66 L55 64" stroke="${c3}" stroke-width="2.2"/>
          <circle cx="72" cy="41" r="5" fill="${c3}" stroke="${OUTLINE}" stroke-width="2"/>
        `);

      case 'bag-corn':
        return snackBag(c1, c2, `
          <polygon points="60,39 78,73 42,73" fill="#FACC15" stroke="${OUTLINE}" stroke-width="2.8" stroke-linejoin="round"/>
          <path d="M51 64 Q60 56 69 64" fill="none" stroke="${c3}" stroke-width="2.5" stroke-linecap="round"/>
          <circle cx="60" cy="52" r="2.2" fill="#B45309"/>
          <circle cx="54" cy="66" r="2.2" fill="#B45309"/>
          <circle cx="66" cy="66" r="2.2" fill="#B45309"/>
        `);

      case 'bag-onion':
        return snackBag(c1, c2, `
          <circle cx="53" cy="55" r="13" fill="none" stroke="#F59E0B" stroke-width="6.5"/>
          <circle cx="53" cy="55" r="16" fill="none" stroke="${OUTLINE}" stroke-width="2.2"/>
          <circle cx="53" cy="55" r="9.5" fill="none" stroke="${OUTLINE}" stroke-width="2"/>
          <circle cx="67" cy="66" r="12" fill="none" stroke="#FBBF24" stroke-width="6"/>
          <circle cx="67" cy="66" r="15" fill="none" stroke="${OUTLINE}" stroke-width="2.2"/>
          <circle cx="67" cy="66" r="8.5" fill="none" stroke="${OUTLINE}" stroke-width="2"/>
        `);

      case 'bag-chocostar':
        return snackBag(c1, c2, `
          <polygon points="60,38 66,52 81,53 69,62 73,77 60,68 47,77 51,62 39,53 54,52"
                   fill="#5D4037" stroke="${OUTLINE}" stroke-width="2.8" stroke-linejoin="round"/>
          <circle cx="56" cy="56" r="2" fill="#FFF"/>
          <circle cx="64" cy="56" r="2" fill="#FFF"/>
          <path d="M57 62 Q60 65 63 62" fill="none" stroke="#FFF" stroke-width="2" stroke-linecap="round"/>
        `);

      case 'bag-honey':
        return snackBag(c1, c2, `
          <ellipse cx="60" cy="65" rx="19" ry="13" fill="#FDE047" stroke="${OUTLINE}" stroke-width="2.8"/>
          <ellipse cx="60" cy="46" rx="10" ry="7.5" fill="#FACC15" stroke="${OUTLINE}" stroke-width="2.4"/>
          <path d="M55 39 V53 M65 39 V53" stroke="${OUTLINE}" stroke-width="2.4"/>
          <ellipse cx="52" cy="39" rx="5.5" ry="3.5" fill="#FFFFFF" stroke="${OUTLINE}" stroke-width="2"/>
          <ellipse cx="68" cy="39" rx="5.5" ry="3.5" fill="#FFFFFF" stroke="${OUTLINE}" stroke-width="2"/>
        `);

      case 'bag-cheese':
        return snackBag(c1, c2, `
          <circle cx="51" cy="53" r="10.5" fill="#FACC15" stroke="${OUTLINE}" stroke-width="2.8"/>
          <circle cx="69" cy="55" r="9.5" fill="#FB923C" stroke="${OUTLINE}" stroke-width="2.8"/>
          <circle cx="60" cy="69" r="10.5" fill="#FDE047" stroke="${OUTLINE}" stroke-width="2.8"/>
          <circle cx="48" cy="50" r="2.2" fill="#FEF9C3"/>
          <circle cx="67" cy="52" r="2" fill="#FED7AA"/>
          <circle cx="57" cy="66" r="2.2" fill="#FEF9C3"/>
        `);

      // ===== 음료류 8종 (병 · 캔 · 빨대컵) =====
      case 'jar-banana':
        return baseSvg(`
          <path d="M62 12 L72 6 L75 10 L65 18 Z" fill="#EF4444" stroke="${OUTLINE}" stroke-width="2.2"/>
          <rect x="44" y="20" width="32" height="10" rx="4" fill="${c3}" stroke="${OUTLINE}" stroke-width="3"/>
          <path d="M45 30 C30 42 28 78 38 96 Q42 104 60 104 Q78 104 82 96 C92 78 90 42 75 30 Z"
                fill="${c1}" stroke="${OUTLINE}" stroke-width="3.5"/>
          <ellipse cx="60" cy="68" rx="19" ry="15" fill="${c2}" stroke="${OUTLINE}" stroke-width="2.4"/>
          <path d="M51 70 Q60 80 71 63 Q64 70 51 70 Z" fill="#EAB308" stroke="${OUTLINE}" stroke-width="2.2"/>
          <path d="M42 44 C38 56 38 72 42 84" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="4" stroke-linecap="round"/>
        `);

      case 'bottle-peach':
        return drinkBottle(c1, c2, `
          <circle cx="56" cy="66" r="10" fill="#FDA4AF" stroke="${OUTLINE}" stroke-width="2.4"/>
          <circle cx="65" cy="66" r="10" fill="#FB7185" stroke="${OUTLINE}" stroke-width="2.4"/>
          <path d="M60 56 Q65 49 71 54 Q66 59 60 56 Z" fill="${c3}" stroke="${OUTLINE}" stroke-width="2"/>
        `);

      case 'can-cider':
        return drinkCan(c1, c2, `
          <polygon points="60,42 64,54 76,54 66,62 70,74 60,66 50,74 54,62 44,54 56,54"
                   fill="${c3}" stroke="${OUTLINE}" stroke-width="2.5" stroke-linejoin="round"/>
          <circle cx="48" cy="82" r="3" fill="#FFFFFF"/>
          <circle cx="71" cy="79" r="4" fill="#FFFFFF"/>
          <circle cx="58" cy="87" r="2.5" fill="#FFFFFF"/>
        `);

      case 'can-cola':
        return drinkCan(c1, c2, `
          <rect x="36" y="48" width="48" height="28" fill="${c2}" stroke="${OUTLINE}" stroke-width="2.2"/>
          <path d="M38 62 Q49 52 60 62 T82 62" fill="none" stroke="${c3}" stroke-width="4.5" stroke-linecap="round"/>
          <circle cx="51" cy="40" r="2.5" fill="#FCA5A5"/>
          <circle cx="69" cy="86" r="3" fill="#FCA5A5"/>
        `);

      case 'bottle-grape':
        return drinkBottle(c1, c2, `
          <circle cx="54" cy="60" r="5.5" fill="#BEF264" stroke="${OUTLINE}" stroke-width="2"/>
          <circle cx="66" cy="60" r="5.5" fill="#BEF264" stroke="${OUTLINE}" stroke-width="2"/>
          <circle cx="60" cy="66" r="5.5" fill="#A3E635" stroke="${OUTLINE}" stroke-width="2"/>
          <circle cx="54" cy="72" r="5.5" fill="#A3E635" stroke="${OUTLINE}" stroke-width="2"/>
          <circle cx="66" cy="72" r="5.5" fill="#A3E635" stroke="${OUTLINE}" stroke-width="2"/>
          <circle cx="60" cy="78" r="5.5" fill="#84CC16" stroke="${OUTLINE}" stroke-width="2"/>
        `);

      case 'cup-choco':
        return drinkStrawCup(c1, c3, c2, '#F47B20', `
          <circle cx="60" cy="68" r="9" fill="${c2}" stroke="${OUTLINE}" stroke-width="2.4"/>
          <circle cx="57" cy="65" r="2.5" fill="#FEF3C7"/>
        `);

      case 'bottle-mango':
        return drinkBottle(c1, c2, `
          <ellipse cx="60" cy="66" rx="13" ry="10" transform="rotate(-25 60 66)" fill="${c3}" stroke="${OUTLINE}" stroke-width="2.6"/>
          <path d="M52 66 Q60 60 68 66" fill="none" stroke="#EA580C" stroke-width="2.2" stroke-linecap="round"/>
          <path d="M66 56 Q72 52 74 58" fill="#22C55E" stroke="${OUTLINE}" stroke-width="2"/>
        `);

      case 'cup-berry':
        return drinkStrawCup(c1, c2, c3, '#22C55E', `
          <path d="M60 58 C52 58 50 70 60 80 C70 70 68 58 60 58 Z" fill="${c3}" stroke="${OUTLINE}" stroke-width="2.4"/>
          <path d="M55 58 L60 54 L65 58" fill="#22C55E" stroke="${OUTLINE}" stroke-width="1.8"/>
          <circle cx="57" cy="66" r="1.4" fill="#FEF08A"/>
          <circle cx="63" cy="67" r="1.4" fill="#FEF08A"/>
          <circle cx="60" cy="73" r="1.4" fill="#FEF08A"/>
        `);

      // ===== 라면류 8종 (모두 컵라면 용기!) =====
      case 'cup-shin':
        return ramenCup(c1, c2, `
          <path d="M60 51 C69 59 71 71 60 80 C49 71 51 59 60 51 Z" fill="#EF4444" stroke="${OUTLINE}" stroke-width="2.5"/>
          <path d="M60 60 C65 65 65 73 60 77 C55 73 55 65 60 60 Z" fill="${c3}"/>
        `);

      case 'cup-jjajang':
        return ramenCup(c1, c2, `
          <circle cx="60" cy="67" r="15" fill="#451A03" stroke="${OUTLINE}" stroke-width="2.6"/>
          <path d="M49 65 Q55 58 61 65 T71 65 M50 71 Q56 66 62 71 T70 71" fill="none" stroke="${c3}" stroke-width="2.5" stroke-linecap="round"/>
          <circle cx="56" cy="61" r="2.6" fill="#22C55E"/>
          <circle cx="65" cy="62" r="2.6" fill="#22C55E"/>
        `);

      case 'cup-buldak':
        return ramenCup(c1, c2, `
          <circle cx="60" cy="67" r="14" fill="#FFFFFF" stroke="${OUTLINE}" stroke-width="2.6"/>
          <path d="M54 53 L58 47 L62 53 L66 48 L67 55" fill="#EF4444" stroke="${OUTLINE}" stroke-width="2"/>
          <path d="M52 63 L57 65 M68 63 L63 65" stroke="${OUTLINE}" stroke-width="2.6" stroke-linecap="round"/>
          <polygon points="55,70 65,70 60,76" fill="${c3}" stroke="${OUTLINE}" stroke-width="2"/>
        `);

      case 'cup-mild':
        return ramenCup(c1, c2, `
          <circle cx="60" cy="67" r="15" fill="${c3}" stroke="${OUTLINE}" stroke-width="2.5"/>
          <path d="M50 65 Q55 60 60 65 T70 65" fill="none" stroke="#2563EB" stroke-width="3" stroke-linecap="round"/>
          <circle cx="55" cy="73" r="2.4" fill="#F97316"/>
          <circle cx="65" cy="73" r="2.4" fill="#22C55E"/>
        `);

      case 'cup-cheese':
        return ramenCup(c1, c2, `
          <polygon points="44,76 76,76 70,54 47,62" fill="#FACC15" stroke="${OUTLINE}" stroke-width="2.6" stroke-linejoin="round"/>
          <circle cx="56" cy="67" r="3" fill="${c3}"/>
          <circle cx="66" cy="69" r="2.4" fill="${c3}"/>
          <circle cx="62" cy="60" r="2" fill="${c3}"/>
        `);

      case 'cup-udon':
        return ramenCup(c1, c2, `
          <path d="M46 72 C46 58 62 54 71 62 C76 66 72 75 64 74" fill="#F59E0B" stroke="${OUTLINE}" stroke-width="2.8" stroke-linecap="round"/>
          <polygon points="71,62 79,57 78,66" fill="#EF4444" stroke="${OUTLINE}" stroke-width="2"/>
          <path d="M52 63 L55 70 M59 60 L61 68" stroke="#92400E" stroke-width="2.2"/>
        `);

      case 'cup-budae':
        return ramenCup(c1, c2, `
          <rect x="44" y="57" width="16" height="20" rx="4" fill="#FB7185" stroke="${OUTLINE}" stroke-width="2.5"/>
          <rect x="62" y="59" width="14" height="16" rx="7" fill="#EA580C" stroke="${OUTLINE}" stroke-width="2.5"/>
          <path d="M65 64 L73 64 M65 70 L73 70" stroke="#FEF08A" stroke-width="2"/>
        `);

      case 'cup-rose':
        return ramenCup(c1, c2, `
          <rect x="45" y="58" width="10" height="20" rx="5" transform="rotate(-15 50 68)" fill="#FFFBEB" stroke="${OUTLINE}" stroke-width="2.5"/>
          <rect x="57" y="55" width="10" height="22" rx="5" transform="rotate(10 62 66)" fill="#FFFBEB" stroke="${OUTLINE}" stroke-width="2.5"/>
          <rect x="67" y="60" width="10" height="18" rx="5" transform="rotate(24 72 69)" fill="#FFFBEB" stroke="${OUTLINE}" stroke-width="2.5"/>
          <circle cx="60" cy="54" r="3" fill="#22C55E"/>
        `);

      // ===== 아이스크림류 8종 (막대바 4 + 콘 2 + 쭈쭈바 튜브 2) =====
      case 'bar-melon':
        return baseSvg(`
          <rect x="54" y="76" width="12" height="30" rx="5" fill="${c3}" stroke="${OUTLINE}" stroke-width="3.2"/>
          <rect x="37" y="16" width="46" height="65" rx="11" fill="${c1}" stroke="${OUTLINE}" stroke-width="3.6"/>
          <rect x="45" y="25" width="10" height="46" rx="5" fill="rgba(255,255,255,0.48)"/>
          <circle cx="68" cy="44" r="7" fill="${c2}" stroke="${OUTLINE}" stroke-width="2.2"/>
        `);

      case 'bar-watermelon':
        return baseSvg(`
          <rect x="54" y="78" width="12" height="28" rx="5" fill="#D4A373" stroke="${OUTLINE}" stroke-width="3.2"/>
          <polygon points="60,15 86,74 34,74" fill="${c1}" stroke="${OUTLINE}" stroke-width="3.6" stroke-linejoin="round"/>
          <rect x="34" y="70" width="52" height="12" rx="4" fill="${c2}" stroke="${OUTLINE}" stroke-width="3.2"/>
          <circle cx="56" cy="45" r="2.8" fill="${c3}"/>
          <circle cx="65" cy="51" r="2.8" fill="${c3}"/>
          <circle cx="52" cy="60" r="2.8" fill="${c3}"/>
          <circle cx="67" cy="62" r="2.8" fill="${c3}"/>
        `);

      case 'bar-choco':
        return baseSvg(`
          <rect x="54" y="77" width="12" height="29" rx="5" fill="${c3}" stroke="${OUTLINE}" stroke-width="3.2"/>
          <path d="M36 44 Q36 16 60 16 Q84 16 84 44 L82 76 Q82 82 74 82 L46 82 Q38 82 38 76 Z"
                fill="${c1}" stroke="${OUTLINE}" stroke-width="3.6" stroke-linejoin="round"/>
          <path d="M40 58 Q50 64 60 56 T80 60 L79 76 Q79 80 73 80 L47 80 Q41 80 41 76 Z"
                fill="#FFFBEB" stroke="${OUTLINE}" stroke-width="2.2"/>
          <circle cx="49" cy="34" r="3" fill="${c2}"/>
          <circle cx="66" cy="30" r="3.2" fill="${c2}"/>
          <circle cx="58" cy="44" r="2.8" fill="${c2}"/>
          <circle cx="71" cy="46" r="2.8" fill="${c2}"/>
          <circle cx="46" cy="48" r="2.5" fill="${c2}"/>
        `);

      case 'bar-screw':
        return baseSvg(`
          <rect x="54" y="77" width="12" height="29" rx="5" fill="${c3}" stroke="${OUTLINE}" stroke-width="3.2"/>
          <path d="M60 14 C74 18 79 34 79 52 L77 77 Q77 82 69 82 L51 82 Q43 82 43 77 L41 52 C41 34 46 18 60 14 Z"
                fill="${c1}" stroke="${OUTLINE}" stroke-width="3.6" stroke-linejoin="round"/>
          <path d="M45 35 Q60 28 76 38 M42 52 Q60 44 78 55 M43 68 Q60 60 77 70"
                fill="none" stroke="${c2}" stroke-width="6.5" stroke-linecap="round"/>
          <path d="M45 35 Q60 28 76 38 M42 52 Q60 44 78 55 M43 68 Q60 60 77 70"
                fill="none" stroke="${OUTLINE}" stroke-width="1.8" stroke-linecap="round"/>
        `);

      case 'cone-world':
        return baseSvg(`
          <polygon points="38,50 82,50 60,106" fill="${c3}" stroke="${OUTLINE}" stroke-width="3.5" stroke-linejoin="round"/>
          <path d="M44 62 L74 62 M49 74 L70 74 M54 86 L65 86" stroke="#92400E" stroke-width="2"/>
          <path d="M42 54 L78 54 L72 72 L48 72 Z" fill="${c1}" stroke="${OUTLINE}" stroke-width="2.2"/>
          <path d="M48 72 L72 72 L68 84 L52 84 Z" fill="${c2}" stroke="${OUTLINE}" stroke-width="2"/>
          <path d="M35 50 Q35 24 60 22 Q85 24 85 50 Z" fill="#FFFBEB" stroke="${OUTLINE}" stroke-width="3.5"/>
          <path d="M40 36 Q60 44 80 34 Q72 23 60 22 Q48 23 40 36 Z" fill="#5D4037" stroke="${OUTLINE}" stroke-width="2.5"/>
          <circle cx="52" cy="30" r="2.5" fill="#FDE047"/>
          <circle cx="64" cy="28" r="2.5" fill="#FDE047"/>
          <circle cx="70" cy="35" r="2.5" fill="#FDE047"/>
        `);

      case 'cone-softberry':
        return baseSvg(`
          <polygon points="39,58 81,58 60,106" fill="${c3}" stroke="${OUTLINE}" stroke-width="3.5" stroke-linejoin="round"/>
          <path d="M44 68 L76 68 M49 79 L71 79 M54 90 L66 90" stroke="#92400E" stroke-width="2"/>
          <ellipse cx="60" cy="54" rx="24" ry="10" fill="${c1}" stroke="${OUTLINE}" stroke-width="3.2"/>
          <ellipse cx="60" cy="41" rx="19" ry="9" fill="${c2}" stroke="${OUTLINE}" stroke-width="3.2"/>
          <path d="M46 34 Q54 14 64 14 Q60 22 72 34 Z" fill="${c1}" stroke="${OUTLINE}" stroke-width="3.2" stroke-linejoin="round"/>
          <circle cx="50" cy="52" r="2.2" fill="#FFF"/>
          <circle cx="68" cy="53" r="2.2" fill="#FFF"/>
        `);

      case 'tube-jjujju':
        return jjujjuTube(c1, c2, c3, `
          <path d="M60 48 V64 M52 56 H68 M54 50 L66 62 M66 50 L54 62" stroke="${c3}" stroke-width="2.6" stroke-linecap="round"/>
        `);

      case 'tube-grape':
        return jjujjuTube(c1, c2, c3, `
          <circle cx="56" cy="52" r="4.2" fill="${c3}" stroke="${OUTLINE}" stroke-width="1.6"/>
          <circle cx="64" cy="52" r="4.2" fill="${c3}" stroke="${OUTLINE}" stroke-width="1.6"/>
          <circle cx="60" cy="58" r="4.2" fill="${c1}" stroke="${OUTLINE}" stroke-width="1.6"/>
          <circle cx="60" cy="64" r="4.2" fill="${c3}" stroke="${OUTLINE}" stroke-width="1.6"/>
        `);

      default:
        return baseSvg(`<circle cx="60" cy="60" r="30" fill="${c1 || '#F47B20'}" stroke="${OUTLINE}" stroke-width="3.5"/>`);
    }
  }

  root.ShelfIllustrations = { renderProductSVG };
})(typeof self !== 'undefined' ? self : this);
