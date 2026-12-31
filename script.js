/* ============================================================
   CodeQuarry Club — script.js
   Чистый ES6+, без фреймворков и внешних зависимостей.
   Разделы: хранилище → данные и обложки → canvas-hero → шапка →
            каталог → плеер и демо-игра → формы и заявки → модалки.
   ============================================================ */
(() => {
  'use strict';

  /* ============================================================
     1. УТИЛИТЫ И ХРАНИЛИЩЕ
     ============================================================ */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  const esc = (value = '') => String(value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));

  const URL_RE = /^https?:\/\/[\w-]+(\.[\w-]+)+(:\d+)?([/?#][^\s]*)?$/i;
  const isHttpUrl = (value) => URL_RE.test(String(value || '').trim());

  const plural = (n, one, few, many) => {
    const n10 = n % 10;
    const n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
    return many;
  };

  const formatDate = (iso) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  };

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Хранилище: localStorage с безопасным откатом в память (для песочниц и приватного режима) */
  const KEYS = {
    games: 'cq_games_v1',
    inbox: 'cq_inbox_v1',
    best: 'cq_best_v1'
  };
  const memoryStore = new Map();
  let storageWarned = false;

  const storage = {
    read(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (err) {
        return memoryStore.has(key) ? memoryStore.get(key) : fallback;
      }
    },
    write(key, value) {
      memoryStore.set(key, value);
      try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (err) {
        if (!storageWarned) {
          storageWarned = true;
          window.setTimeout(() => {
            toast('localStorage недоступен', 'Данные сохранятся только до перезагрузки страницы.', 'error', 6000);
          }, 700);
        }
        return false;
      }
    }
  };

  /* ============================================================
     2. УВЕДОМЛЕНИЯ (TOAST)
     ============================================================ */
  function toast(title, text, type = 'success', duration = 4400) {
    const box = $('#toasts');
    if (!box) return null;
    const el = document.createElement('div');
    el.className = 'toast' + (type === 'error' ? ' is-error' : '');
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
    el.innerHTML =
      '<span class="toast-ic" aria-hidden="true">' + (type === 'error' ? '!' : '✓') + '</span>' +
      '<div class="toast-body"><p class="toast-title"></p><p class="toast-text"></p></div>' +
      '<button type="button" class="toast-close" aria-label="Закрыть уведомление">×</button>';
    el.querySelector('.toast-title').textContent = title;
    el.querySelector('.toast-text').textContent = text;
    let removed = false;
    const remove = () => {
      if (removed) return;
      removed = true;
      el.classList.add('is-leaving');
      window.setTimeout(() => el.remove(), 300);
    };
    el.querySelector('.toast-close').addEventListener('click', remove);
    box.appendChild(el);
    // Не копим больше 4 уведомлений на экране
    while (box.children.length > 4) box.firstElementChild.remove();
    window.setTimeout(remove, duration);
    return el;
  }

  /* ============================================================
     3. ДАННЫЕ: ЖАНРЫ, ОБЛОЖКИ (SVG-АРТ), ДЕМО-ИГРЫ
     ============================================================ */
  const GENRES = ['3D / WebGL', 'Хоррор', 'Симуляторы', 'Аркады'];

  const COVERS = [
    { key: 'deep', name: 'Глубина', accent: '#f59e0b' },
    { key: 'horror', name: 'Уступ', accent: '#10b981' },
    { key: 'conveyor', name: 'Конвейер', accent: '#06b6d4' },
    { key: 'spark', name: 'Искра', accent: '#67e8f9' },
    { key: 'quartz', name: 'Кристалл', accent: '#22d3ee' },
    { key: 'hammer', name: 'Молот', accent: '#fbbf24' }
  ];

  /* Каждая обложка — авторский геометрический SVG. u — уникальный префикс id градиентов. */
  const ART = {
    deep: (u) => `
<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${u}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#241706"/><stop offset=".5" stop-color="#0f1217"/><stop offset="1" stop-color="#090b0f"/></linearGradient>
    <radialGradient id="${u}gl" cx=".5" cy=".66" r=".55"><stop offset="0" stop-color="#fbbf24" stop-opacity=".55"/><stop offset=".5" stop-color="#f59e0b" stop-opacity=".14"/><stop offset="1" stop-color="#f59e0b" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="320" height="200" fill="url(#${u}bg)"/>
  <rect width="320" height="200" fill="url(#${u}gl)"/>
  <g fill="none" stroke="#f59e0b" stroke-linejoin="miter">
    <path d="M8 40H62L96 72H224L258 40H312" stroke-opacity=".3" stroke-width="2"/>
    <path d="M26 68H73L103 96H217L247 68H294" stroke-opacity=".45" stroke-width="2"/>
    <path d="M48 96H86L111 118H209L234 96H272" stroke-opacity=".62" stroke-width="2"/>
    <path d="M74 122H100L119 140H201L220 122H246" stroke-opacity=".8" stroke-width="2.2"/>
    <path d="M102 146H123L136 158H184L197 146H218" stroke-opacity=".95" stroke-width="2.4"/>
  </g>
  <path d="M160 165 174 178 160 191 146 178Z" fill="#67e8f9"/>
  <path d="M160 165 174 178 160 173Z" fill="#e0fbff" opacity=".9"/>
  <g fill="#fbbf24" opacity=".7">
    <circle cx="52" cy="28" r="1.6"/><circle cx="272" cy="24" r="1.3"/><circle cx="240" cy="170" r="1.4"/><circle cx="84" cy="168" r="1.2"/>
  </g>
</svg>`,

    horror: (u) => `
<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${u}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1a1c"/><stop offset=".55" stop-color="#070d0f"/><stop offset="1" stop-color="#040708"/></linearGradient>
    <linearGradient id="${u}cone" x1="1" y1="0" x2=".15" y2="1"><stop offset="0" stop-color="#fde68a" stop-opacity=".5"/><stop offset=".55" stop-color="#fbbf24" stop-opacity=".14"/><stop offset="1" stop-color="#fbbf24" stop-opacity="0"/></linearGradient>
    <radialGradient id="${u}mist" cx=".5" cy="1" r=".8"><stop offset="0" stop-color="#10b981" stop-opacity=".18"/><stop offset="1" stop-color="#10b981" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="320" height="200" fill="url(#${u}bg)"/>
  <path d="M86 200 100 122 138 100 172 104 200 128 214 200Z" fill="#0a1416"/>
  <path d="M0 200V42L36 58 60 98 76 200Z" fill="#0d181b"/>
  <path d="M0 42 36 58 28 200 0 200Z" fill="#122226" opacity=".9"/>
  <path d="M320 200V74L286 84 262 124 250 200Z" fill="#0d181b"/>
  <path d="M320 74 286 84 286 200 320 200Z" fill="#122226" opacity=".9"/>
  <path d="M262 108 92 200 240 200Z" fill="url(#${u}cone)"/>
  <rect x="0" y="120" width="320" height="80" fill="url(#${u}mist)"/>
  <circle cx="171" cy="150" r="11" fill="#fbbf24" opacity=".16"/>
  <g fill="#fde68a"><circle cx="166" cy="150" r="2.2"/><circle cx="176" cy="150" r="2.2"/></g>
  <g stroke="#1c3438" stroke-width="1.4" stroke-linecap="round" opacity=".8">
    <path d="M28 166H82"/><path d="M238 170H296"/><path d="M44 184H120"/>
  </g>
</svg>`,

    conveyor: (u) => `
<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${u}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0e1a22"/><stop offset=".55" stop-color="#0c1116"/><stop offset="1" stop-color="#080b0e"/></linearGradient>
    <linearGradient id="${u}ore" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset=".5" stop-color="#f59e0b"/><stop offset="1" stop-color="#b45309"/></linearGradient>
    <linearGradient id="${u}belt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#243140"/><stop offset="1" stop-color="#131b24"/></linearGradient>
  </defs>
  <rect width="320" height="200" fill="url(#${u}bg)"/>
  <g opacity=".45" stroke="#1d2c3a" stroke-width="1">
    <path d="M0 34H320M0 66H320M0 98H320M0 130H320M0 162H320"/>
  </g>
  <path d="M232 22h58l-8 30h-42z" fill="#1a2530" stroke="#06b6d4" stroke-opacity=".55" stroke-width="1.5"/>
  <path d="M244 52h34l-4 16h-26z" fill="#131c25" stroke="#f59e0b" stroke-opacity=".5" stroke-width="1.5"/>
  <g transform="rotate(-13 160 130)">
    <rect x="-40" y="118" width="400" height="30" rx="7" fill="url(#${u}belt)" stroke="#33465a" stroke-width="1.5"/>
    <g stroke="#3c5268" stroke-width="2.4" opacity=".8">
      <path d="M-20 121V145M14 121V145M48 121V145M82 121V145M116 121V145M150 121V145M184 121V145M218 121V145M252 121V145M286 121V145M320 121V145M354 121V145"/>
    </g>
    <g fill="#0c1218" stroke="#3c5268" stroke-width="1.6">
      <circle cx="4" cy="148" r="5"/><circle cx="64" cy="148" r="5"/><circle cx="124" cy="148" r="5"/><circle cx="184" cy="148" r="5"/><circle cx="244" cy="148" r="5"/><circle cx="304" cy="148" r="5"/>
    </g>
    <g fill="url(#${u}ore)" stroke="#7c3f06" stroke-width="1">
      <path d="M22 118l8-12h16l8 12-6 13H28z"/>
      <path d="M118 118l7-10h14l7 10-5 13h-16z"/>
      <path d="M206 118l9-13h16l9 13-7 13h-20z"/>
      <path d="M290 118l7-11h15l7 11-5 13h-17z"/>
    </g>
    <g fill="#fff" opacity=".28">
      <path d="M30 106h8l-3 8-7-3z"/><path d="M125 108h7l-3 7-6-2z"/><path d="M215 105h9l-3 8-8-3z"/><path d="M297 107h7l-3 7-6-2z"/>
    </g>
  </g>
  <g fill="#06b6d4" opacity=".7"><circle cx="30" cy="30" r="1.6"/><circle cx="70" cy="54" r="1.2"/><circle cx="300" cy="150" r="1.5"/></g>
</svg>`,

    spark: (u) => `
<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${u}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#15122e"/><stop offset=".6" stop-color="#0a0b16"/><stop offset="1" stop-color="#07080e"/></linearGradient>
    <linearGradient id="${u}bolt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e0fbff"/><stop offset=".45" stop-color="#67e8f9"/><stop offset="1" stop-color="#06b6d4"/></linearGradient>
    <filter id="${u}blur" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="5"/></filter>
  </defs>
  <rect width="320" height="200" fill="url(#${u}bg)"/>
  <circle cx="160" cy="170" r="80" fill="#06b6d4" opacity=".12"/>
  <rect x="104" y="160" width="112" height="14" rx="7" fill="#1a2433" stroke="#06b6d4" stroke-opacity=".6" stroke-width="1.5"/>
  <rect x="128" y="178" width="64" height="8" rx="4" fill="#131a26"/>
  <path d="M176 22 140 98 162 98 132 160 196 82 170 82 196 22Z" fill="#22d3ee" opacity=".55" filter="url(#${u}blur)"/>
  <path d="M176 22 140 98 162 98 132 160 196 82 170 82 196 22Z" fill="url(#${u}bolt)"/>
  <g fill="#fbbf24"><circle cx="130" cy="164" r="3"/><circle cx="196" cy="70" r="2.2"/></g>
  <g fill="#a78bfa" opacity=".85"><circle cx="60" cy="60" r="2"/><circle cx="262" cy="120" r="2.4"/><circle cx="86" cy="130" r="1.6"/><circle cx="242" cy="46" r="1.6"/><circle cx="276" cy="170" r="1.8"/></g>
  <g fill="none" stroke="#8b5cf6" stroke-opacity=".45" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M40 156l10-10 8 6 12-14"/><path d="M240 160l12-8-6-10 12-8"/>
  </g>
</svg>`,

    quartz: (u) => `
<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${u}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#141a33"/><stop offset=".55" stop-color="#0c0e1a"/><stop offset="1" stop-color="#07080d"/></linearGradient>
    <radialGradient id="${u}glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#22d3ee" stop-opacity=".4"/><stop offset="1" stop-color="#22d3ee" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="320" height="200" fill="url(#${u}bg)"/>
  <ellipse cx="160" cy="108" rx="124" ry="92" fill="url(#${u}glow)"/>
  <ellipse cx="160" cy="184" rx="64" ry="9" fill="#06b6d4" opacity=".22"/>
  <g stroke="#ffffff" stroke-opacity=".22" stroke-width="1" stroke-linejoin="round">
    <path d="M160 16 204 62 160 104Z" fill="#67e8f9"/>
    <path d="M204 62 220 112 160 104Z" fill="#22d3ee"/>
    <path d="M220 112 188 164 160 104Z" fill="#0e7490"/>
    <path d="M188 164 160 186 160 104Z" fill="#155e75"/>
    <path d="M160 186 132 164 160 104Z" fill="#1e3a8a"/>
    <path d="M132 164 100 112 160 104Z" fill="#4c1d95"/>
    <path d="M100 112 116 62 160 104Z" fill="#6d28d9"/>
    <path d="M116 62 160 16 160 104Z" fill="#a78bfa"/>
  </g>
  <path d="M160 16V186" stroke="#ffffff" stroke-opacity=".35" stroke-width="1.4"/>
  <g fill="#a5f3fc" opacity=".8">
    <path d="M56 70l6-10 6 10-6 10z"/><path d="M262 132l5-8 5 8-5 8z"/><path d="M76 148l4-7 4 7-4 7z"/>
  </g>
  <g fill="#c4b5fd" opacity=".7"><circle cx="248" cy="54" r="1.8"/><circle cx="40" cy="118" r="1.6"/><circle cx="282" cy="86" r="1.4"/></g>
</svg>`,

    hammer: (u) => `
<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${u}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1c1508"/><stop offset=".5" stop-color="#0f1115"/><stop offset="1" stop-color="#08090c"/></linearGradient>
    <linearGradient id="${u}metal" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#64748b"/><stop offset=".5" stop-color="#cbd5e1"/><stop offset="1" stop-color="#475569"/></linearGradient>
    <radialGradient id="${u}glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fbbf24" stop-opacity=".55"/><stop offset="1" stop-color="#fbbf24" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="320" height="200" fill="url(#${u}bg)"/>
  <circle cx="174" cy="164" r="78" fill="url(#${u}glow)"/>
  <g transform="rotate(-10 160 80)">
    <rect x="146" y="14" width="30" height="66" rx="7" fill="#232c38" stroke="#f59e0b" stroke-opacity=".65" stroke-width="1.6"/>
    <rect x="132" y="26" width="58" height="10" rx="5" fill="#1a222c" stroke="#f59e0b" stroke-opacity=".45" stroke-width="1.4"/>
    <rect x="150" y="80" width="22" height="56" rx="3" fill="url(#${u}metal)"/>
    <path d="M150 136h22l-5 22h-12z" fill="#94a3b8"/>
    <path d="M158 158h6l-3 10z" fill="#e2e8f0"/>
  </g>
  <g fill="none" stroke="#fbbf24" stroke-linecap="round">
    <path d="M128 148Q114 166 128 184" stroke-opacity=".85" stroke-width="2.6"/>
    <path d="M110 140Q88 166 110 192" stroke-opacity=".55" stroke-width="2.2"/>
    <path d="M220 148Q234 166 220 184" stroke-opacity=".85" stroke-width="2.6"/>
    <path d="M238 140Q260 166 238 192" stroke-opacity=".55" stroke-width="2.2"/>
  </g>
  <g fill="#f59e0b">
    <path d="M70 120l10-4-2 11z"/><path d="M250 112l10 4-9 7z"/><path d="M84 172l9 5-10 6z"/><path d="M238 174l10-5-2 11z"/>
  </g>
  <line x1="24" y1="192" x2="296" y2="192" stroke="#2c3745" stroke-width="2"/>
</svg>`
  };

  const coverArt = (key, uid) => {
    const fn = ART[key] || ART.deep;
    return fn('cq' + uid + '-');
  };

  const coverMeta = (key) => COVERS.find((c) => c.key === key) || COVERS[0];

  const DEMO_GAMES = [
    {
      id: 'deep-404', title: 'Глубина 404', genre: '3D / WebGL', cover: 'deep', accent: '#f59e0b', url: '',
      desc: 'Спуск по уступам рудника: собирай рудные жилы, пока горит фонарь и хватает воздуха.'
    },
    {
      id: 'tihiy-ustup', title: 'Тихий уступ', genre: 'Хоррор', cover: 'horror', accent: '#10b981', url: '',
      desc: 'Ночная смена в затопленном карьере. Света хватит на семь минут — если не оглядываться.'
    },
    {
      id: 'conveyor-12', title: 'Конвейер 12', genre: 'Симуляторы', cover: 'conveyor', accent: '#06b6d4', url: '',
      desc: 'Расставь подъёмники и дробилки так, чтобы руда не ждала самосвал.'
    },
    {
      id: 'iskra', title: 'Искра', genre: 'Аркады', cover: 'spark', accent: '#67e8f9', url: '',
      desc: 'Один клик — один разряд. Держи цепь, пока платформы меняют цвет.'
    },
    {
      id: 'kvarcit', title: 'Кварцит', genre: '3D / WebGL', cover: 'quartz', accent: '#22d3ee', url: '',
      desc: 'Кристаллический пазл: вращай гранёный монолит и собирай грани по цвету.'
    },
    {
      id: 'otboynyy-molot', title: 'Отбойный молот', genre: 'Аркады', cover: 'hammer', accent: '#fbbf24', url: '',
      desc: 'Разбивай породу в такт ударной волне и не задень газовый карман.'
    }
  ];

  /* ---------- Пользовательские игры из localStorage ---------- */
  function loadCustomGames() {
    const raw = storage.read(KEYS.games, []);
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((g) => g && typeof g === 'object' && typeof g.id === 'string' && typeof g.title === 'string')
      .map((g) => ({
        id: g.id,
        title: String(g.title).slice(0, 60),
        genre: GENRES.includes(g.genre) ? g.genre : GENRES[0],
        desc: String(g.desc || '').slice(0, 180),
        cover: ART[g.cover] ? g.cover : 'deep',
        accent: typeof g.accent === 'string' ? g.accent : coverMeta(g.cover).accent,
        url: typeof g.url === 'string' && isHttpUrl(g.url) ? g.url : '',
        custom: true
      }));
  }

  let customGames = loadCustomGames();

  const allGames = () => [...customGames, ...DEMO_GAMES];
  const findGame = (id) => allGames().find((g) => g.id === id) || null;

  function saveCustomGames() {
    storage.write(KEYS.games, customGames);
  }

  /* ============================================================
     4. HERO: АНИМИРОВАННАЯ ТОПОГРАФИЧЕСКАЯ СЕТКА КАРЬЕРА
     ============================================================ */
  const HeroCanvas = (() => {
    const hero = $('#home');
    const canvas = $('#hero-canvas');
    if (!hero || !canvas) return { init() {} };
    const ctx = canvas.getContext('2d');

    let W = 0, H = 0, dpr = 1, cell = 26, cols = 0, rows = 0, field = null;
    let raf = 0, running = false, inView = true, t = 0, last = 0, resizeRaf = 0;

    const pit = { x: 0.64, y: 0.52, tx: 0.64, ty: 0.52, r: 0.33 };
    const mouse = { x: 0.64, y: 0.52, active: false };

    const NEG_LEVELS = [];
    for (let l = -0.92; l < -0.02; l += 0.08) NEG_LEVELS.push(l);
    const POS_LEVELS = [0.04, 0.10];

    function resize() {
      const rect = hero.getBoundingClientRect();
      W = Math.max(320, Math.round(rect.width));
      H = Math.max(360, Math.round(rect.height));
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cell = W < 700 ? 34 : 26;
      cols = Math.ceil(W / cell) + 2;
      rows = Math.ceil(H / cell) + 2;
      field = new Float32Array(cols * rows);
      computeField();
      draw();
    }

    function computeField() {
      const pulse = 1 + 0.045 * Math.sin(t * 0.55);
      const pr = pit.r * Math.min(W, H * 1.25) * pulse;
      const cx = pit.x * W;
      const cy = pit.y * H;
      let idx = 0;
      for (let j = 0; j < rows; j++) {
        const y = (j - 0.5) * cell;
        for (let i = 0; i < cols; i++, idx++) {
          const x = (i - 0.5) * cell;
          const dx = x - cx;
          const dy = (y - cy) * 1.18;
          const d = Math.sqrt(dx * dx + dy * dy);
          const a = Math.atan2(dy, dx);
          const wob = 1
            + 0.16 * Math.sin(a * 3 + t * 0.22 + d * 0.006)
            + 0.08 * Math.sin(a * 5 - t * 0.16)
            + 0.05 * Math.sin(a * 8 + t * 0.1);
          const z = d / (pr * wob);
          const bowl = -Math.exp(-z * z * 1.35);
          const strata =
            0.05 * Math.sin(x * 0.0075 + y * 0.004 + t * 0.14) +
            0.04 * Math.cos(y * 0.009 - x * 0.003 - t * 0.11);
          field[idx] = bowl * 0.92 + strata + 0.025 * Math.sin((x + y) * 0.013 + t * 0.28);
        }
      }
    }

    /* Линии уровня методом marching squares */
    function strokeLevel(level, stroke) {
      const f = field;
      ctx.beginPath();
      for (let j = 0; j < rows - 1; j++) {
        const y0 = (j - 0.5) * cell;
        const y1 = y0 + cell;
        const row = j * cols;
        const next = row + cols;
        for (let i = 0; i < cols - 1; i++) {
          const v0 = f[row + i];
          const v1 = f[row + i + 1];
          const v2 = f[next + i + 1];
          const v3 = f[next + i];
          let m = 0;
          if (v0 > level) m |= 1;
          if (v1 > level) m |= 2;
          if (v2 > level) m |= 4;
          if (v3 > level) m |= 8;
          if (m === 0 || m === 15) continue;

          const x0 = (i - 0.5) * cell;
          const x1 = x0 + cell;
          const topX = x0 + (x1 - x0) * ((level - v0) / (v1 - v0));
          const botX = x0 + (x1 - x0) * ((level - v3) / (v2 - v3));
          const leftY = y0 + (y1 - y0) * ((level - v0) / (v3 - v0));
          const rightY = y0 + (y1 - y0) * ((level - v1) / (v2 - v1));

          switch (m) {
            case 1: case 14: // left — top
              ctx.moveTo(x0, leftY); ctx.lineTo(topX, y0); break;
            case 2: case 13: // top — right
              ctx.moveTo(topX, y0); ctx.lineTo(x1, rightY); break;
            case 3: case 12: // left — right
              ctx.moveTo(x0, leftY); ctx.lineTo(x1, rightY); break;
            case 4: case 11: // right — bottom
              ctx.moveTo(x1, rightY); ctx.lineTo(botX, y1); break;
            case 6: case 9: // top — bottom
              ctx.moveTo(topX, y0); ctx.lineTo(botX, y1); break;
            case 7: case 8: // left — bottom
              ctx.moveTo(x0, leftY); ctx.lineTo(botX, y1); break;
            case 5: // left — top и right — bottom
              ctx.moveTo(x0, leftY); ctx.lineTo(topX, y0);
              ctx.moveTo(x1, rightY); ctx.lineTo(botX, y1); break;
            case 10: // top — right и bottom — left
              ctx.moveTo(topX, y0); ctx.lineTo(x1, rightY);
              ctx.moveTo(botX, y1); ctx.lineTo(x0, leftY); break;
            default: break;
          }
        }
      }
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.15;
      ctx.stroke();
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);

      // тёплое свечение над карьером
      const cx = pit.x * W;
      const cy = pit.y * H;
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(W, H) * 0.62);
      glow.addColorStop(0, 'rgba(245, 158, 11, .10)');
      glow.addColorStop(0.45, 'rgba(245, 158, 11, .035)');
      glow.addColorStop(1, 'rgba(13, 15, 18, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, W, H);

      // уступы карьера (отрицательные уровни — янтарные, глубже = ярче)
      for (let k = 0; k < NEG_LEVELS.length; k++) {
        const lv = NEG_LEVELS[k];
        const depth = Math.min(1, -lv);
        const index = k % 3 === 0;
        const alpha = clamp((0.055 + depth * 0.5) * (index ? 1.35 : 1), 0.05, 0.72);
        strokeLevel(lv, 'rgba(245, 158, 11, ' + alpha.toFixed(3) + ')');
      }
      // внешний контур рельефа — циановый
      POS_LEVELS.forEach((lv, k) => {
        const alpha = 0.12 - k * 0.05;
        strokeLevel(lv, 'rgba(6, 182, 212, ' + Math.max(0.04, alpha).toFixed(3) + ')');
      });

      // мягкий блик под курсором
      if (mouse.active && !prefersReducedMotion) {
        const mx = mouse.x * W;
        const my = mouse.y * H;
        const mg = ctx.createRadialGradient(mx, my, 0, mx, my, 170);
        mg.addColorStop(0, 'rgba(103, 232, 249, .13)');
        mg.addColorStop(1, 'rgba(103, 232, 249, 0)');
        ctx.fillStyle = mg;
        ctx.fillRect(mx - 170, my - 170, 340, 340);
      }
    }

    function frame(ts) {
      if (!running) return;
      if (!last) last = ts;
      let dt = (ts - last) / 1000;
      last = ts;
      if (dt > 0.05) dt = 0.05;
      t += dt;

      pit.x = lerp(pit.x, pit.tx, Math.min(1, dt * 2.2));
      pit.y = lerp(pit.y, pit.ty, Math.min(1, dt * 2.2));

      computeField();
      draw();
      raf = requestAnimationFrame(frame);
    }

    function start() {
      if (prefersReducedMotion) {
        computeField();
        draw();
        return;
      }
      if (running || document.hidden) return;
      running = true;
      last = 0;
      raf = requestAnimationFrame(frame);
    }

    function stop() {
      running = false;
      cancelAnimationFrame(raf);
    }

    function onPointerMove(e) {
      const rect = hero.getBoundingClientRect();
      const mx = (e.clientX - rect.left) / rect.width;
      const my = (e.clientY - rect.top) / rect.height;
      if (mx < 0 || mx > 1 || my < 0 || my > 1) return;
      mouse.x = clamp(mx, 0, 1);
      mouse.y = clamp(my, 0, 1);
      mouse.active = e.pointerType === 'mouse';
      pit.tx = 0.64 + (mouse.x - 0.5) * 0.42;
      pit.ty = 0.52 + (mouse.y - 0.5) * 0.34;
      if (prefersReducedMotion) {
        computeField();
        draw();
      }
    }

    function init() {
      resize();

      hero.addEventListener('pointermove', onPointerMove, { passive: true });
      hero.addEventListener('pointerleave', () => {
        mouse.active = false;
        pit.tx = 0.64;
        pit.ty = 0.52;
      });

      window.addEventListener('resize', () => {
        cancelAnimationFrame(resizeRaf);
        resizeRaf = requestAnimationFrame(resize);
      });

      if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver((entries) => {
          entries.forEach((en) => {
            inView = en.isIntersecting;
            if (inView) start(); else stop();
          });
        }, { threshold: 0.02 });
        io.observe(hero);
      } else {
        start();
      }

      document.addEventListener('visibilitychange', () => {
        if (document.hidden) stop();
        else if (inView) start();
      });
    }

    return { init, refresh: resize };
  })();

  /* ============================================================
     5. ШАПКА: МЕНЮ, СКРОЛЛ, SCROLL-SPY
     ============================================================ */
  const Nav = (() => {
    function init() {
      const nav = $('#site-nav');
      const burger = $('#nav-burger');
      const links = $('#nav-links');
      const linkEls = $$('.nav-link', links);

      const closeMenu = () => {
        links.classList.remove('is-open');
        burger.setAttribute('aria-expanded', 'false');
        burger.setAttribute('aria-label', 'Открыть меню');
      };

      burger.addEventListener('click', () => {
        const open = !links.classList.contains('is-open');
        links.classList.toggle('is-open', open);
        burger.setAttribute('aria-expanded', String(open));
        burger.setAttribute('aria-label', open ? 'Закрыть меню' : 'Открыть меню');
      });

      links.addEventListener('click', (e) => {
        if (e.target.closest('a, button')) closeMenu();
      });

      document.addEventListener('click', (e) => {
        if (!links.classList.contains('is-open')) return;
        if (!e.target.closest('#nav-links') && !e.target.closest('#nav-burger')) closeMenu();
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && links.classList.contains('is-open')) {
          closeMenu();
          burger.focus();
        }
      });

      window.addEventListener('resize', () => {
        if (window.innerWidth > 960) closeMenu();
      });

      const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 10);
      onScroll();
      window.addEventListener('scroll', onScroll, { passive: true });

      // Scroll-spy: подсветка активного раздела
      if ('IntersectionObserver' in window) {
        const spy = new IntersectionObserver((entries) => {
          entries.forEach((en) => {
            if (!en.isIntersecting) return;
            const id = en.target.id;
            linkEls.forEach((a) => a.classList.toggle('is-active', a.dataset.nav === id));
          });
        }, { rootMargin: '-42% 0px -52% 0px', threshold: 0 });
        ['home', 'games', 'suggest'].forEach((id) => {
          const el = document.getElementById(id);
          if (el) spy.observe(el);
        });
      }
    }
    return { init };
  })();

  /* ============================================================
     6. МОДАЛЬНЫЕ ОКНА: ОТКРЫТИЕ, ЗАКРЫТИЕ, ФОКУС, ESC
     ============================================================ */
  const Modals = (() => {
    let active = null;
    let lastFocus = null;
    const onCloseHooks = {};

    const focusable = (modal) => $$(
      'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])',
      modal
    ).filter((el) => el.offsetParent !== null || el === document.activeElement);

    function open(modal, trigger) {
      if (!modal) return;
      if (active && active !== modal) close(active);
      lastFocus = trigger || document.activeElement;
      modal.hidden = false;
      document.body.classList.add('is-locked');
      active = modal;
      const panel = $('.modal-panel', modal);
      if (panel) window.requestAnimationFrame(() => panel.focus({ preventScroll: true }));
    }

    function close(modal) {
      if (!modal || modal.hidden) return;
      modal.hidden = true;
      if (active === modal) {
        active = null;
        document.body.classList.remove('is-locked');
      }
      if (onCloseHooks[modal.id]) {
        try { onCloseHooks[modal.id](); } catch (err) { /* no-op */ }
      }
      if (lastFocus && typeof lastFocus.focus === 'function' && document.contains(lastFocus)) {
        lastFocus.focus({ preventScroll: true });
      }
    }

    function init() {
      document.addEventListener('click', (e) => {
        const closer = e.target.closest('[data-close-modal]');
        if (!closer) return;
        const modal = closer.closest('.modal');
        if (modal) close(modal);
      });

      document.addEventListener('keydown', (e) => {
        if (!active) return;
        if (e.key === 'Escape') {
          e.preventDefault();
          close(active);
          return;
        }
        if (e.key === 'Tab') {
          const items = focusable(active);
          if (!items.length) return;
          const first = items[0];
          const lastItem = items[items.length - 1];
          const current = document.activeElement;
          if (e.shiftKey && (current === first || !active.contains(current))) {
            e.preventDefault();
            lastItem.focus();
          } else if (!e.shiftKey && (current === lastItem || !active.contains(current))) {
            e.preventDefault();
            first.focus();
          }
        }
      });
    }

    return { init, open, close, onClose: (id, fn) => { onCloseHooks[id] = fn; } };
  })();

  /* ============================================================
     7. ДЕМО-ИГРА ПЛЕЕРА: «РУДНЫЙ ЛОВЕЦ» НА CANVAS
     ============================================================ */
  const MinerDemo = (() => {
    const canvas = $('#demo-canvas');
    const ctx = canvas ? canvas.getContext('2d') : null;

    const el = {
      score: $('#demo-score'),
      best: $('#demo-best'),
      lives: $('#demo-lives'),
      overlay: $('#demo-overlay'),
      ovTitle: $('#demo-overlay-title'),
      ovText: $('#demo-overlay-text'),
      startBtn: $('#demo-start')
    };

    const G = {
      state: 'idle',            // idle | playing | over
      accent: '#f59e0b',
      bestKey: 'demo',
      w: 960, h: 540, dpr: 1,
      score: 0, best: 0, lives: 3,
      elapsed: 0, spawnIn: 0.7,
      items: [], parts: [],
      cart: { x: 480, target: 480 },
      keys: { left: false, right: false },
      pointer: null,
      flash: 0,
      running: false, raf: 0, last: 0
    };

    let bound = false;
    let ro = null;

    const k = () => clamp(G.w / 900, 0.62, 1.2);
    const groundY = () => G.h - 18 * k();

    function loadBest() {
      const all = storage.read(KEYS.best, {});
      const v = all && typeof all === 'object' ? Number(all[G.bestKey]) : 0;
      return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
    }
    function saveBest(value) {
      const all = storage.read(KEYS.best, {});
      const next = all && typeof all === 'object' ? all : {};
      next[G.bestKey] = value;
      storage.write(KEYS.best, next);
    }

    function fit() {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) return;
      G.w = Math.round(rect.width);
      G.h = Math.round(rect.height);
      G.dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(G.w * G.dpr);
      canvas.height = Math.round(G.h * G.dpr);
    }

    function syncHud() {
      if (!el.score) return;
      el.score.textContent = String(G.score);
      el.best.textContent = String(G.best);
      el.lives.textContent = '♥'.repeat(clamp(G.lives, 0, 3)) + '♡'.repeat(clamp(3 - G.lives, 0, 3));
    }

    function showOverlay(title, text, btnLabel) {
      if (!el.overlay) return;
      el.ovTitle.textContent = title;
      el.ovText.textContent = text;
      el.startBtn.textContent = btnLabel;
      el.overlay.classList.remove('is-hidden');
    }
    function hideOverlay() {
      if (el.overlay) el.overlay.classList.add('is-hidden');
    }

    function resetGame() {
      G.score = 0;
      G.lives = 3;
      G.elapsed = 0;
      G.spawnIn = 0.7;
      G.items = [];
      G.parts = [];
      G.flash = 0;
      G.cart.x = G.w / 2;
      G.cart.target = G.w / 2;
      G.pointer = null;
      G.keys.left = false;
      G.keys.right = false;
      syncHud();
    }

    function spawnItem() {
      const kk = k();
      const r = Math.random();
      const type = r < 0.15 ? 'gem' : r < 0.58 ? 'ore' : 'rock';
      const radius = (type === 'gem' ? 11 : type === 'rock' ? 15 : 13) * kk;
      const speedFactor = 0.85 + Math.random() * 0.35 + Math.min(0.9, G.elapsed * 0.035);
      G.items.push({
        type,
        x: radius + 10 + Math.random() * Math.max(10, G.w - 2 * radius - 20),
        y: -radius - 6,
        vx: (Math.random() - 0.5) * 34 * kk,
        vy: (G.h / 3.1) * speedFactor,
        r: radius,
        rot: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 3
      });
    }

    function burst(x, y, color, count) {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = (60 + Math.random() * 190) * k();
        G.parts.push({
          x, y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp - 90 * k(),
          life: 0.35 + Math.random() * 0.3,
          max: 0.65,
          size: (1.6 + Math.random() * 2.6) * k(),
          color
        });
      }
    }

    function loseLife() {
      G.lives -= 1;
      G.flash = 0.4;
      syncHud();
      if (G.lives <= 0) gameOver();
    }

    function gameOver() {
      G.state = 'over';
      const prevBest = G.best;
      let record = false;
      if (G.score > G.best) {
        G.best = G.score;
        saveBest(G.best);
        record = G.score > 0;
      }
      G.best = Math.max(G.best, prevBest);
      syncHud();
      showOverlay(
        'Смена окончена',
        'Счёт: ' + G.score + (record ? ' — новый рекорд!' : ' · рекорд: ' + G.best),
        'Ещё раз'
      );
    }

    function update(dt) {
      const kk = k();
      const half = 50 * kk;
      G.elapsed += dt;
      G.flash = Math.max(0, G.flash - dt);

      const dir = (G.keys.right ? 1 : 0) - (G.keys.left ? 1 : 0);
      if (dir !== 0) {
        G.pointer = null;
        G.cart.target = clamp(G.cart.target + dir * G.w * 1.05 * dt, half, G.w - half);
      } else if (G.pointer !== null) {
        G.cart.target = clamp(G.pointer, half, G.w - half);
      }
      G.cart.x += (G.cart.target - G.cart.x) * Math.min(1, dt * 15);
      G.cart.x = clamp(G.cart.x, half, G.w - half);

      G.spawnIn -= dt;
      if (G.spawnIn <= 0) {
        spawnItem();
        G.spawnIn = Math.max(0.44, 0.95 - Math.min(0.42, G.elapsed * 0.02)) * (0.8 + Math.random() * 0.4);
      }

      const gy = groundY();
      const cartTop = gy - 30 * kk;
      const left = G.cart.x - 48 * kk;
      const right = G.cart.x + 48 * kk;

      for (let i = G.items.length - 1; i >= 0; i--) {
        const it = G.items[i];
        it.y += it.vy * dt;
        it.x += it.vx * dt;
        it.rot += it.vr * dt;
        if (it.x < it.r) { it.x = it.r; it.vx = Math.abs(it.vx); }
        if (it.x > G.w - it.r) { it.x = G.w - it.r; it.vx = -Math.abs(it.vx); }

        const caught = it.y + it.r * 0.65 >= cartTop && it.y - it.r * 0.65 <= gy &&
          it.x >= left - it.r * 0.3 && it.x <= right + it.r * 0.3;

        if (caught) {
          if (it.type === 'rock') {
            burst(it.x, cartTop, '#94a3b8', 10);
            G.items.splice(i, 1);
            loseLife();
            if (G.state !== 'playing') return;
          } else {
            if (it.type === 'gem') {
              G.score += 3;
              burst(it.x, cartTop, '#67e8f9', 14);
            } else {
              G.score += 1;
              burst(it.x, cartTop, '#fbbf24', 10);
            }
            G.items.splice(i, 1);
            syncHud();
          }
          continue;
        }

        if (it.y - it.r > G.h) {
          G.items.splice(i, 1);
          if (it.type !== 'rock') {
            loseLife();
            if (G.state !== 'playing') return;
          }
        }
      }

      for (let i = G.parts.length - 1; i >= 0; i--) {
        const p = G.parts[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 640 * dt;
        p.life -= dt;
        if (p.life <= 0) G.parts.splice(i, 1);
      }
    }

    function drawCart(x, gy, kk) {
      const cw = 96 * kk;
      const ch = 30 * kk;
      const flash = G.flash > 0;

      ctx.fillStyle = 'rgba(0, 0, 0, .45)';
      ctx.beginPath();
      ctx.ellipse(x, gy + 6 * kk, cw * 0.54, 6.5 * kk, 0, 0, Math.PI * 2);
      ctx.fill();

      const g = ctx.createLinearGradient(0, gy - ch, 0, gy);
      g.addColorStop(0, flash ? '#fecdd3' : '#fde68a');
      g.addColorStop(0.45, flash ? '#fb7185' : '#f59e0b');
      g.addColorStop(1, flash ? '#9f1239' : '#b45309');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(x - cw / 2, gy - ch);
      ctx.lineTo(x + cw / 2, gy - ch);
      ctx.lineTo(x + cw * 0.39, gy - 6 * kk);
      ctx.lineTo(x - cw * 0.39, gy - 6 * kk);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255, 255, 255, .55)';
      ctx.lineWidth = 2 * kk;
      ctx.beginPath();
      ctx.moveTo(x - cw / 2, gy - ch);
      ctx.lineTo(x + cw / 2, gy - ch);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(26, 18, 5, .35)';
      ctx.lineWidth = 1.5 * kk;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(x + i * cw * 0.25, gy - ch + 3 * kk);
        ctx.lineTo(x + i * cw * 0.2, gy - 8 * kk);
        ctx.stroke();
      }

      ctx.fillStyle = '#0b0f14';
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 2 * kk;
      [-1, 1].forEach((s) => {
        ctx.beginPath();
        ctx.arc(x + s * cw * 0.27, gy - 2 * kk, 7.5 * kk, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
    }

    function drawItem(it) {
      const r = it.r;
      ctx.save();
      ctx.translate(it.x, it.y);
      ctx.rotate(it.rot);

      if (it.type === 'gem') {
        ctx.shadowColor = '#22d3ee';
        ctx.shadowBlur = 16;
        const g = ctx.createLinearGradient(-r, -r, r, r);
        g.addColorStop(0, '#e0fbff');
        g.addColorStop(0.5, '#22d3ee');
        g.addColorStop(1, '#0891b2');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.82, 0);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.82, 0);
        ctx.closePath();
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255, 255, 255, .55)';
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.82, 0);
        ctx.lineTo(0, -r * 0.1);
        ctx.closePath();
        ctx.fill();
      } else if (it.type === 'rock') {
        const g = ctx.createLinearGradient(-r, -r, r, r);
        g.addColorStop(0, '#94a3b8');
        g.addColorStop(1, '#334155');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-r, -r * 0.2);
        ctx.lineTo(-r * 0.45, -r);
        ctx.lineTo(r * 0.5, -r * 0.9);
        ctx.lineTo(r, 0);
        ctx.lineTo(r * 0.55, r * 0.85);
        ctx.lineTo(-r * 0.5, r * 0.9);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(244, 63, 94, .6)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = 'rgba(15, 23, 42, .45)';
        ctx.beginPath();
        ctx.moveTo(-r * 0.1, -r * 0.75);
        ctx.lineTo(r * 0.5, -r * 0.9);
        ctx.lineTo(r * 0.2, 0);
        ctx.closePath();
        ctx.fill();
      } else {
        const g = ctx.createLinearGradient(-r, -r, r, r);
        g.addColorStop(0, '#fde68a');
        g.addColorStop(0.5, '#f59e0b');
        g.addColorStop(1, '#b45309');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(-r, 0);
        ctx.lineTo(-r * 0.5, -r * 0.85);
        ctx.lineTo(r * 0.45, -r * 0.8);
        ctx.lineTo(r, -r * 0.05);
        ctx.lineTo(r * 0.5, r * 0.85);
        ctx.lineTo(-r * 0.6, r * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, .3)';
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, -r * 0.85);
        ctx.lineTo(r * 0.45, -r * 0.8);
        ctx.lineTo(0, -r * 0.25);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    function draw() {
      if (!ctx) return;
      const kk = k();
      const w = G.w;
      const h = G.h;
      const gy = groundY();

      ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // фон шахты
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#0a0f16');
      bg.addColorStop(0.6, '#0d141c');
      bg.addColorStop(1, '#090c11');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // горизонтальные уступы
      const step = Math.max(46, h / 7);
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255, 255, 255, .04)';
      for (let y = step; y < h; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      // ступенчатые линии породы
      ctx.strokeStyle = 'rgba(245, 158, 11, .09)';
      ctx.lineWidth = 1.4;
      for (let n = 1; n <= 3; n++) {
        const baseY = gy - n * step * 0.7;
        if (baseY < 0) continue;
        ctx.beginPath();
        ctx.moveTo(0, baseY);
        for (let x = 0; x <= w + step; x += step) {
          const yy = baseY + ((Math.floor(x / step) + n) % 2 === 0 ? 0 : step * 0.42);
          ctx.lineTo(x, yy);
        }
        ctx.stroke();
      }
      // тёплый свет снизу
      const glow = ctx.createRadialGradient(w / 2, h * 1.08, 0, w / 2, h * 1.08, h * 0.9);
      glow.addColorStop(0, 'rgba(245, 158, 11, .14)');
      glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // частицы
      for (const p of G.parts) {
        ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
      ctx.globalAlpha = 1;

      // предметы
      for (const it of G.items) drawItem(it);

      // земля
      ctx.fillStyle = 'rgba(8, 11, 15, .9)';
      ctx.fillRect(0, gy + 4 * kk, w, h - gy);
      ctx.strokeStyle = 'rgba(245, 158, 11, .35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, gy + 4 * kk);
      ctx.lineTo(w, gy + 4 * kk);
      ctx.stroke();

      // тележка
      drawCart(G.cart.x, gy, kk);

      // красная вспышка при потере жизни
      if (G.flash > 0) {
        ctx.fillStyle = 'rgba(244, 63, 94, ' + (G.flash * 0.55).toFixed(3) + ')';
        ctx.fillRect(0, 0, w, h);
      }
    }

    function loop(ts) {
      if (!G.running) return;
      if (!G.last) G.last = ts;
      let dt = (ts - G.last) / 1000;
      G.last = ts;
      if (dt > 0.05) dt = 0.05;
      if (G.state === 'playing') update(dt);
      draw();
      G.raf = requestAnimationFrame(loop);
    }

    function startGame() {
      if (G.state === 'playing') return;
      resetGame();
      G.state = 'playing';
      hideOverlay();
      G.last = 0;
    }

    function open(opts) {
      if (!canvas || !ctx) return;
      G.accent = opts && opts.accent ? opts.accent : '#f59e0b';
      G.bestKey = opts && opts.bestKey ? opts.bestKey : 'demo';
      G.best = loadBest();
      G.state = 'idle';
      fit();
      resetGame();
      showOverlay(
        'Демо-версия',
        'Лови руду тележкой: ← → или A / D, мышь или свайп. Камни не трогай — минус жизнь.',
        'Начать'
      );
      if (!G.running) {
        G.running = true;
        G.last = 0;
        G.raf = requestAnimationFrame(loop);
      }
    }

    function stop() {
      G.running = false;
      G.state = 'idle';
      cancelAnimationFrame(G.raf);
    }

    function refresh() {
      if (!G.running) return;
      fit();
      const half = 50 * k();
      G.cart.target = clamp(G.cart.target, half, G.w - half);
      G.cart.x = clamp(G.cart.x, half, G.w - half);
      draw();
    }

    function bindOnce() {
      if (bound || !canvas) return;
      bound = true;

      el.startBtn.addEventListener('click', startGame);

      document.addEventListener('keydown', (e) => {
        if (!G.running || G.state !== 'playing') return;
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') { G.keys.left = true; e.preventDefault(); }
        if (e.code === 'ArrowRight' || e.code === 'KeyD') { G.keys.right = true; e.preventDefault(); }
      });
      document.addEventListener('keyup', (e) => {
        if (e.code === 'ArrowLeft' || e.code === 'KeyA') G.keys.left = false;
        if (e.code === 'ArrowRight' || e.code === 'KeyD') G.keys.right = false;
      });

      const setPointer = (e) => {
        const rect = canvas.getBoundingClientRect();
        G.pointer = e.clientX - rect.left;
      };
      canvas.addEventListener('pointerdown', (e) => {
        if (G.state !== 'playing') return;
        setPointer(e);
        if (canvas.setPointerCapture) {
          try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* no-op */ }
        }
      });
      canvas.addEventListener('pointermove', (e) => {
        if (G.state !== 'playing') return;
        if (e.pointerType === 'mouse' || e.buttons > 0 || e.pressure > 0) setPointer(e);
      });
      canvas.addEventListener('pointerleave', () => { G.pointer = null; });

      if ('ResizeObserver' in window) {
        ro = new ResizeObserver(() => { if (G.running) refresh(); });
        ro.observe(canvas);
      }
    }

    return { open, stop, refresh, bindOnce };
  })();

  /* ============================================================
     8. ПЛЕЕР: МОДАЛЬНОЕ ОКНО, IFRAME ИЛИ ДЕМО, ПОЛНЫЙ ЭКРАН
     ============================================================ */
  const Player = (() => {
    const modal = $('#player-modal');
    const panel = modal ? $('.player-panel', modal) : null;
    const frame = $('#player-frame');
    const demoBox = $('#player-demo');
    const elTitle = $('#player-title');
    const elGenre = $('#player-genre');
    const elHint = $('#player-hint');
    const elOrigin = $('#player-origin');
    const btnClose = $('#player-close');
    const btnFs = $('#player-fullscreen');

    const ICON_EXPAND = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/></svg>';
    const ICON_COLLAPSE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8h5V3M21 8h-5V3M3 16h5v5M21 16h-5v5"/></svg>';

    const hostOf = (url) => {
      try { return new URL(url).hostname.replace(/^www\./, ''); } catch (err) { return 'внешний источник'; }
    };

    let currentId = null;

    function syncFsButton() {
      const fs = !!(document.fullscreenElement || document.webkitFullscreenElement);
      btnFs.innerHTML = fs ? ICON_COLLAPSE : ICON_EXPAND;
      btnFs.setAttribute('aria-label', fs ? 'Выйти из полноэкранного режима' : 'Развернуть на весь экран');
      btnFs.title = fs ? 'Свернуть (Esc)' : 'На весь экран';
    }

    async function toggleFullscreen() {
      try {
        if (!document.fullscreenElement && !document.webkitFullscreenElement) {
          if (panel.requestFullscreen) await panel.requestFullscreen();
          else if (panel.webkitRequestFullscreen) panel.webkitRequestFullscreen();
          else toast('Полный экран недоступен', 'Этот браузер не поддерживает Fullscreen API для элемента.', 'error');
        } else if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if (document.webkitExitFullscreen) {
          document.webkitExitFullscreen();
        }
      } catch (err) {
        toast('Не удалось развернуть', 'Браузер запретил полноэкранный режим для этого окна.', 'error');
      }
    }

    function open(game, trigger) {
      if (!modal || !game) return;
      currentId = game.id;

      elTitle.textContent = game.title;
      elGenre.textContent = game.genre;

      if (game.url) {
        if (frame) {
          frame.src = game.url;
          frame.hidden = false;
          frame.title = 'Плеер: ' + game.title;
        }
        if (demoBox) demoBox.hidden = true;
        MinerDemo.stop();
        elHint.textContent = 'Игра открыта во встроенном плеере · источник: ' + hostOf(game.url);
        elOrigin.textContent = hostOf(game.url);
      } else {
        if (frame) {
          frame.hidden = true;
          frame.src = 'about:blank';
        }
        if (demoBox) demoBox.hidden = false;
        elHint.textContent = 'Демо встроено в сайт · управление: ← → / A D · мышь · свайп';
        elOrigin.textContent = 'CodeQuarry Club';
        MinerDemo.bindOnce();
        MinerDemo.open({ accent: game.accent, bestKey: game.id });
      }

      syncFsButton();
      Modals.open(modal, trigger);
    }

    function onClosed() {
      currentId = null;
      MinerDemo.stop();
      if (frame) {
        frame.src = 'about:blank';
        frame.hidden = true;
      }
      if (document.fullscreenElement && document.exitFullscreen) {
        document.exitFullscreen().catch(() => {});
      }
      syncFsButton();
    }

    function init() {
      if (!modal) return;
      btnClose.addEventListener('click', () => Modals.close(modal));
      btnFs.addEventListener('click', toggleFullscreen);

      document.addEventListener('fullscreenchange', () => {
        syncFsButton();
        window.setTimeout(() => MinerDemo.refresh(), 60);
      });
      document.addEventListener('webkitfullscreenchange', () => {
        syncFsButton();
        window.setTimeout(() => MinerDemo.refresh(), 60);
      });

      Modals.onClose('player-modal', onClosed);
      syncFsButton();
    }

    return { init, open, currentId: () => currentId };
  })();

  /* ============================================================
     9. КАТАЛОГ: ФИЛЬТРЫ, ПОИСК, КАРТОЧКИ, АДМИН-ДОБАВЛЕНИЕ
     ============================================================ */
  const Catalog = (() => {
    const grid = $('#games-grid');
    const filtersBox = $('#genre-filters');
    const searchInput = $('#game-search');
    const searchClear = $('#search-clear');
    const countEl = $('#catalog-count');
    const emptyEl = $('#catalog-empty');
    const resetBtn = $('#reset-filters-btn');
    const adminBtn = $('#admin-add-btn');
    const randomBtn = $('#random-game-btn');

    const st = { filter: 'all', query: '' };

    let removeConfirmId = null;
    let removeTimer = 0;
    let openerEl = null;

    function visibleGames() {
      const q = st.query.trim().toLowerCase();
      return allGames().filter((g) => {
        const byGenre = st.filter === 'all' || g.genre === st.filter;
        const byQuery = !q || g.title.toLowerCase().includes(q);
        return byGenre && byQuery;
      });
    }

    function updateHeroStats() {
      const games = allGames();
      const usedGenres = new Set(games.map((g) => g.genre));
      const gEl = $('#stat-games');
      const gLabel = $('#stat-games-label');
      const cEl = $('#stat-genres');
      const cLabel = $('#stat-genres-label');
      if (gEl) gEl.textContent = String(games.length);
      if (gLabel) gLabel.textContent = plural(games.length, 'игра в каталоге', 'игры в каталоге', 'игр в каталоге');
      if (cEl) cEl.textContent = String(usedGenres.size);
      if (cLabel) cLabel.textContent = plural(usedGenres.size, 'жанр', 'жанра', 'жанров');
    }

    function renderFilters() {
      if (!filtersBox) return;
      const games = allGames();
      const counts = { all: games.length };
      GENRES.forEach((g) => { counts[g] = 0; });
      games.forEach((g) => { counts[g.genre] = (counts[g.genre] || 0) + 1; });

      const items = [{ key: 'all', label: 'Все' }].concat(GENRES.map((g) => ({ key: g, label: g })));
      filtersBox.innerHTML = items.map((it) => {
        const on = st.filter === it.key;
        return '<button type="button" class="chip' + (on ? ' is-active' : '') + '" data-genre="' + esc(it.key) +
          '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(it.label) +
          ' <span class="chip-count">' + (counts[it.key] || 0) + '</span></button>';
      }).join('');
    }

    function cardHTML(g, index) {
      const uid = g.id.replace(/[^a-z0-9]/gi, '').slice(0, 14) + index;
      const art = coverArt(g.cover, uid);
      const custom = !!g.custom;
      return (
        '<article class="game-card" data-id="' + esc(g.id) + '" data-genre="' + esc(g.genre) + '" style="--i:' + Math.min(index, 8) + '">' +
          '<div class="card-cover">' +
            art +
            '<span class="card-sheen" aria-hidden="true"></span>' +
            '<span class="card-tag">' + esc(g.genre) + '</span>' +
            (custom
              ? '<span class="card-custom-badge">моя</span>' +
                '<button type="button" class="card-remove" data-remove="' + esc(g.id) + '" aria-label="Удалить игру «' + esc(g.title) + '» из каталога" title="Удалить из каталога">×</button>'
              : '') +
          '</div>' +
          '<div class="card-body">' +
            '<h3 class="card-title">' + esc(g.title) + '</h3>' +
            '<p class="card-desc">' + esc(g.desc) + '</p>' +
            '<div class="card-foot">' +
              '<span class="card-mode">' + (g.url ? 'внешний билд' : 'демо в плеере') + '</span>' +
              '<button type="button" class="btn btn-play" data-play="' + esc(g.id) + '" aria-label="Играть в «' + esc(g.title) + '»">' +
                '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>Играть</button>' +
            '</div>' +
          '</div>' +
        '</article>'
      );
    }

    function render() {
      if (!grid) return;
      const vis = visibleGames();
      const total = allGames().length;
      grid.innerHTML = vis.map((g, i) => cardHTML(g, i)).join('');
      if (countEl) countEl.textContent = 'Показано ' + vis.length + ' из ' + total;
      const isEmpty = vis.length === 0;
      if (emptyEl) emptyEl.hidden = !isEmpty;
      grid.hidden = isEmpty;
    }

    function refresh() {
      renderFilters();
      render();
      updateHeroStats();
    }

    function resetFilters() {
      st.filter = 'all';
      st.query = '';
      if (searchInput) searchInput.value = '';
      if (searchClear) searchClear.hidden = true;
      refresh();
    }

    function openGameById(id, trigger) {
      const game = findGame(id);
      if (!game) {
        toast('Игра не найдена', 'Возможно, карточку удалили из каталога.', 'error');
        refresh();
        return;
      }
      Player.open(game, trigger || openerEl || document.activeElement);
    }

    function removeCustomGame(id) {
      const game = customGames.find((g) => g.id === id);
      if (!game) return;
      customGames = customGames.filter((g) => g.id !== id);
      saveCustomGames();
      refresh();
      toast('Игра удалена', '«' + game.title + '» убрана из каталога.', 'success');
    }

    function resetRemoveButton() {
      const b = grid ? grid.querySelector('.card-remove.is-confirming') : null;
      if (b) {
        b.classList.remove('is-confirming');
        b.textContent = '×';
        b.setAttribute('aria-label', 'Удалить игру из каталога');
        b.setAttribute('title', 'Удалить из каталога');
      }
    }

    function onGridClick(e) {
      const rm = e.target.closest('[data-remove]');
      if (rm) {
        e.stopPropagation();
        const id = rm.dataset.remove;
        if (removeConfirmId === id) {
          window.clearTimeout(removeTimer);
          removeConfirmId = null;
          removeCustomGame(id);
          return;
        }
        if (removeConfirmId) resetRemoveButton();
        removeConfirmId = id;
        rm.classList.add('is-confirming');
        rm.textContent = 'Удалить?';
        rm.setAttribute('aria-label', 'Нажми ещё раз, чтобы удалить игру');
        rm.removeAttribute('title');
        window.clearTimeout(removeTimer);
        removeTimer = window.setTimeout(() => {
          if (removeConfirmId === id) {
            removeConfirmId = null;
            resetRemoveButton();
          }
        }, 3200);
        return;
      }

      const play = e.target.closest('[data-play]');
      if (play) {
        openGameById(play.dataset.play, play);
        return;
      }

      if (e.target.closest('a, input, select, textarea, label')) return;
      const card = e.target.closest('.game-card');
      if (card) openGameById(card.dataset.id, $('.btn-play', card) || card);
    }

    function init() {
      if (!grid) return;

      refresh();

      filtersBox.addEventListener('click', (e) => {
        const chip = e.target.closest('.chip');
        if (!chip || !chip.dataset.genre) return;
        st.filter = chip.dataset.genre;
        renderFilters();
        render();
      });

      searchInput.addEventListener('input', () => {
        st.query = searchInput.value;
        if (searchClear) searchClear.hidden = searchInput.value.length === 0;
        render();
      });

      searchClear.addEventListener('click', () => {
        searchInput.value = '';
        st.query = '';
        searchClear.hidden = true;
        render();
        searchInput.focus();
      });

      resetBtn.addEventListener('click', () => {
        resetFilters();
        if (searchInput) searchInput.focus();
      });

      grid.addEventListener('click', onGridClick);

      // градиентный блик, следующий за курсором по карточке
      grid.addEventListener('pointermove', (e) => {
        const card = e.target.closest('.game-card');
        if (!card) return;
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', (((e.clientX - r.left) / r.width) * 100).toFixed(1) + '%');
        card.style.setProperty('--my', (((e.clientY - r.top) / r.height) * 100).toFixed(1) + '%');
      }, { passive: true });

      adminBtn.addEventListener('click', () => Admin.open(adminBtn));

      randomBtn.addEventListener('click', () => {
        const pool = visibleGames();
        const src = pool.length ? pool : allGames();
        if (!src.length) return;
        const pick = src[Math.floor(Math.random() * src.length)];
        if (randomBtn.animate && !prefersReducedMotion) {
          randomBtn.animate(
            [{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }],
            { duration: 450, easing: 'cubic-bezier(.2,.8,.2,1)' }
          );
        }
        openGameById(pick.id, randomBtn);
      });
    }

    return { init, refresh, visibleGames, allGames, openGameById };
  })();

  /* ============================================================
     10. ВАЛИДАЦИЯ ФОРМ
     ============================================================ */
  function setFieldError(input, message) {
    const field = input.closest('.field');
    if (!field) return;
    const err = $('.field-error', field);
    field.classList.toggle('has-error', !!message);
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
    if (err) {
      err.textContent = message || '';
      err.hidden = !message;
      if (message && err.id) input.setAttribute('aria-describedby', err.id);
      else input.removeAttribute('aria-describedby');
    }
  }

  function clearFormErrors(form) {
    $$('.field', form).forEach((f) => {
      f.classList.remove('has-error');
      const err = $('.field-error', f);
      if (err) { err.hidden = true; err.textContent = ''; }
      const input = $('input, select, textarea', f);
      if (input) {
        input.removeAttribute('aria-invalid');
        input.removeAttribute('aria-describedby');
      }
    });
  }

  /* Возвращает функцию validate(); поля с ошибкой перепроверяются на лету */
  function makeValidator(form, rules) {
    const validate = (onlyField) => {
      let firstBad = null;
      rules.forEach((rule) => {
        if (onlyField && rule.el !== onlyField) return;
        const bad = !rule.test(rule.el.value);
        setFieldError(rule.el, bad ? rule.msg : '');
        if (bad && !firstBad) firstBad = rule.el;
      });
      if (onlyField) return !firstBad;
      if (firstBad) {
        firstBad.focus();
        return false;
      }
      return true;
    };

    rules.forEach((rule) => {
      const handler = () => {
        const field = rule.el.closest('.field');
        if (field && field.classList.contains('has-error')) validate(rule.el);
      };
      rule.el.addEventListener('input', handler);
      rule.el.addEventListener('change', handler);
      rule.el.addEventListener('blur', () => {
        if (rule.el.value.trim() !== '') {
          const field = rule.el.closest('.field');
          if (field && field.classList.contains('has-error')) validate(rule.el);
        }
      });
    });

    return validate;
  }

  /* ============================================================
     11. ВХОДЯЩИЕ ЗАЯВКИ
     ============================================================ */
  const Inbox = (() => {
    const modal = $('#inbox-modal');
    const listEl = $('#inbox-list');
    const countEl = $('#inbox-count');
    const summaryEl = $('#inbox-summary');
    const exportBtn = $('#inbox-export');
    const clearBtn = $('#inbox-clear');
    const openBtn = $('#inbox-open-btn');

    let items = [];
    let clearArmed = false;
    let clearTimer = 0;

    function load() {
      const raw = storage.read(KEYS.inbox, []);
      items = Array.isArray(raw)
        ? raw.filter((x) => x && typeof x === 'object' && typeof x.id === 'string')
        : [];
    }

    function persist() {
      storage.write(KEYS.inbox, items);
    }

    function safeUrl(url) {
      return isHttpUrl(url) ? url : '#';
    }

    function updateBadge() {
      if (countEl) countEl.textContent = String(items.length);
      if (summaryEl) summaryEl.textContent = 'Всего заявок: ' + items.length;
      if (exportBtn) exportBtn.disabled = items.length === 0;
      if (clearBtn) {
        clearBtn.disabled = items.length === 0;
        if (items.length === 0) disarmClear();
      }
    }

    function itemHTML(it, index) {
      const date = formatDate(it.createdAt);
      const delBtn = '<button type="button" class="inbox-item-del" data-inbox-del="' + esc(it.id) + '">Удалить</button>';
      if (it.type === 'game') {
        return (
          '<article class="inbox-item" style="--i:' + Math.min(index, 8) + '">' +
            '<div class="inbox-item-head">' +
              '<span class="tag tag-amber">Игра</span>' +
              '<span class="inbox-item-name">' + esc(it.nick || 'Без имени') + '</span>' +
              '<span class="inbox-item-date">' + esc(date) + '</span>' +
            '</div>' +
            '<p class="inbox-item-field"><b>Название</b>' + esc(it.title || '—') + '</p>' +
            '<p class="inbox-item-field"><b>Ссылка</b><a class="inbox-item-link" href="' + esc(safeUrl(it.link)) +
              '" target="_blank" rel="noopener noreferrer">' + esc(it.link || '—') + '</a></p>' +
            '<p class="inbox-item-field"><b>Описание</b>' + esc(it.desc || '—') + '</p>' +
            '<div class="inbox-item-foot">' + delBtn + '</div>' +
          '</article>'
        );
      }
      return (
        '<article class="inbox-item" style="--i:' + Math.min(index, 8) + '">' +
          '<div class="inbox-item-head">' +
            '<span class="tag">Совет</span>' +
            '<span class="inbox-item-name">' + esc(it.nick || 'Без имени') + '</span>' +
            '<span class="inbox-item-date">' + esc(date) + '</span>' +
          '</div>' +
          '<p class="inbox-item-field"><b>Категория</b>' + esc(it.category || '—') + '</p>' +
          '<p class="inbox-item-field"><b>Сообщение</b>' + esc(it.message || '—') + '</p>' +
          '<div class="inbox-item-foot">' + delBtn + '</div>' +
        '</article>'
      );
    }

    function render() {
      if (!listEl) return;
      updateBadge();
      if (!items.length) {
        listEl.innerHTML =
          '<div class="inbox-empty">' +
            '<svg viewBox="0 0 24 24" width="36" height="36" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 13h5l2 3h4l2-3h5"/><path d="M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/></svg>' +
            '<strong>Пока пусто</strong>' +
            '<span>Отправь первую заявку через форму — она появится здесь.</span>' +
          '</div>';
        return;
      }
      listEl.innerHTML = items.map((it, i) => itemHTML(it, i)).join('');
    }

    function add(entry) {
      items.unshift(entry);
      persist();
      updateBadge();
      if (modal && !modal.hidden) render();
    }

    function disarmClear() {
      clearArmed = false;
      window.clearTimeout(clearTimer);
      if (clearBtn) {
        clearBtn.classList.remove('is-confirming');
        clearBtn.textContent = 'Очистить все';
      }
    }

    function open() {
      load();
      render();
      Modals.open(modal, openBtn);
    }

    function init() {
      load();
      updateBadge();

      if (openBtn) openBtn.addEventListener('click', open);
      if (!modal) return;

      listEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-inbox-del]');
        if (!btn) return;
        const id = btn.dataset.inboxDel;
        items = items.filter((it) => it.id !== id);
        persist();
        render();
      });

      exportBtn.addEventListener('click', () => {
        if (!items.length) {
          toast('Нечего экспортировать', 'Сначала отправь хотя бы одну заявку через форму.', 'error');
          return;
        }
        try {
          const blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'codequarry-zayavki.json';
          document.body.appendChild(a);
          a.click();
          a.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 1500);
          toast('Экспорт готов', 'Файл codequarry-zayavki.json · заявок: ' + items.length + '.');
        } catch (err) {
          toast('Экспорт не удался', 'Браузер заблокировал скачивание файла.', 'error');
        }
      });

      clearBtn.addEventListener('click', () => {
        if (!items.length) return;
        if (!clearArmed) {
          clearArmed = true;
          clearBtn.classList.add('is-confirming');
          clearBtn.textContent = 'Точно очистить?';
          clearTimer = window.setTimeout(disarmClear, 4000);
          return;
        }
        disarmClear();
        items = [];
        persist();
        render();
        toast('Заявки очищены', 'Список входящих заявок пуст.', 'success');
      });

      Modals.onClose('inbox-modal', disarmClear);
    }

    return { init, add, open };
  })();

  /* ============================================================
     12. ФОРМЫ ОБРАТНОЙ СВЯЗИ (ВКЛАДКИ + ОТПРАВКА)
     ============================================================ */
  const Feedback = (() => {
    function initTabs() {
      const box = $('#tabs');
      if (!box) return;
      const tabs = $$('.tab', box);
      const panels = { game: $('#panel-game'), idea: $('#panel-idea') };

      const select = (name, focus) => {
        box.dataset.active = name;
        tabs.forEach((t) => {
          const on = t.id === 'tab-' + name;
          t.classList.toggle('is-active', on);
          t.setAttribute('aria-selected', on ? 'true' : 'false');
          t.tabIndex = on ? 0 : -1;
          if (on && focus) t.focus();
        });
        Object.keys(panels).forEach((key) => {
          if (panels[key]) panels[key].hidden = key !== name;
        });
      };

      tabs.forEach((tab, idx) => {
        tab.addEventListener('click', () => select(tab.id.replace('tab-', ''), false));
        tab.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            e.preventDefault();
            const delta = e.key === 'ArrowRight' ? 1 : tabs.length - 1;
            const next = tabs[(idx + delta) % tabs.length];
            select(next.id.replace('tab-', ''), true);
          } else if (e.key === 'Home') {
            e.preventDefault();
            select(tabs[0].id.replace('tab-', ''), true);
          } else if (e.key === 'End') {
            e.preventDefault();
            select(tabs[tabs.length - 1].id.replace('tab-', ''), true);
          }
        });
      });
    }

    function newId(prefix) {
      return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    }

    function initGameForm() {
      const form = $('#panel-game');
      if (!form) return;
      const nick = $('#sg-nick');
      const title = $('#sg-title');
      const link = $('#sg-link');
      const desc = $('#sg-desc');

      const validate = makeValidator(form, [
        { el: nick, test: (v) => v.trim().length >= 2, msg: 'Укажи никнейм — хотя бы 2 символа.' },
        { el: title, test: (v) => v.trim().length >= 2, msg: 'Напиши название игры — хотя бы 2 символа.' },
        { el: link, test: (v) => isHttpUrl(v), msg: 'Нужна полная ссылка с https:// — например, на GitHub, Яндекс Диск или itch.io.' },
        { el: desc, test: (v) => v.trim().length >= 10, msg: 'Добавь описание — хотя бы 10 символов, чтобы было понятно, что за игра.' }
      ]);

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!validate()) return;
        const entry = {
          id: newId('req'),
          type: 'game',
          createdAt: new Date().toISOString(),
          nick: nick.value.trim().slice(0, 40),
          title: title.value.trim().slice(0, 60),
          link: link.value.trim().slice(0, 300),
          desc: desc.value.trim().slice(0, 600)
        };
        Inbox.add(entry);
        form.reset();
        clearFormErrors(form);
        toast(
          'Заявка отправлена!',
          '«' + entry.title + '» уже во «Входящих заявках» (сохранено в этом браузере). Спасибо, ' + entry.nick + '!'
        );
      });
    }

    function initIdeaForm() {
      const form = $('#panel-idea');
      if (!form) return;
      const nick = $('#si-nick');
      const cat = $('#si-cat');
      const msg = $('#si-msg');

      const validate = makeValidator(form, [
        { el: nick, test: (v) => v.trim().length >= 2, msg: 'Укажи никнейм — хотя бы 2 символа.' },
        { el: cat, test: (v) => v !== '', msg: 'Выбери категорию обращения.' },
        { el: msg, test: (v) => v.trim().length >= 10, msg: 'Опиши идею или проблему — хотя бы 10 символов.' }
      ]);

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!validate()) return;
        const entry = {
          id: newId('req'),
          type: 'idea',
          createdAt: new Date().toISOString(),
          nick: nick.value.trim().slice(0, 40),
          category: cat.value.slice(0, 60),
          message: msg.value.trim().slice(0, 1000)
        };
        Inbox.add(entry);
        form.reset();
        clearFormErrors(form);
        toast(
          'Спасибо, ' + entry.nick + '!',
          'Совет «' + entry.category + '» сохранён во «Входящих заявках» (в этом браузере).'
        );
      });
    }

    function init() {
      initTabs();
      initGameForm();
      initIdeaForm();
    }

    return { init };
  })();

  /* ============================================================
     13. АДМИН: ДОБАВЛЕНИЕ ИГРЫ В КАТАЛОГ
     ============================================================ */
  const Admin = (() => {
    const modal = $('#add-modal');
    const form = $('#add-game-form');
    const coverOptions = $('#cover-options');
    const btnOpen = $('#admin-add-btn');

    let validate = null;
    let opened = false;

    function buildCoverPicker() {
      if (!coverOptions || coverOptions.children.length) return;
      coverOptions.innerHTML = COVERS.map((c, i) => (
        '<label class="cover-opt">' +
          '<input type="radio" name="cover" value="' + c.key + '"' + (i === 0 ? ' checked' : '') + '>' +
          '<span class="cover-thumb">' + coverArt(c.key, 'pick' + c.key) + '</span>' +
          '<span class="cover-name">' + esc(c.name) + '</span>' +
        '</label>'
      )).join('');
    }

    function init() {
      if (!modal || !form) return;
      buildCoverPicker();

      const title = $('#ag-title');
      const genre = $('#ag-genre');
      const desc = $('#ag-desc');
      const url = $('#ag-url');

      validate = makeValidator(form, [
        { el: title, test: (v) => v.trim().length >= 2, msg: 'Укажи название — хотя бы 2 символа.' },
        { el: genre, test: (v) => GENRES.includes(v), msg: 'Выбери жанр из списка.' },
        { el: desc, test: (v) => v.trim().length >= 8, msg: 'Добавь короткое описание — хотя бы 8 символов.' },
        { el: url, test: (v) => v.trim() === '' || isHttpUrl(v), msg: 'Ссылка должна начинаться с https:// и быть полным адресом.' }
      ]);

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        if (!validate()) return;
        const checked = form.querySelector('input[name="cover"]:checked');
        const coverKey = checked ? checked.value : 'deep';
        const game = {
          id: 'custom-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
          title: title.value.trim().slice(0, 60),
          genre: genre.value,
          desc: desc.value.trim().slice(0, 180),
          cover: ART[coverKey] ? coverKey : 'deep',
          accent: coverMeta(coverKey).accent,
          url: url.value.trim() && isHttpUrl(url.value) ? url.value.trim().slice(0, 400) : '',
          custom: true
        };
        customGames.unshift(game);
        saveCustomGames();
        form.reset();
        clearFormErrors(form);
        Modals.close(modal);
        Catalog.refresh();
        toast(
          'Игра добавлена',
          '«' + game.title + '» — первая карточка в каталоге. Запуск: кнопка «Играть».'
        );
      });
    }

    function open(trigger) {
      if (!modal) return;
      if (!opened) {
        opened = true;
        form.reset();
        clearFormErrors(form);
      } else {
        form.reset();
        clearFormErrors(form);
      }
      Modals.open(modal, trigger || btnOpen);
    }

    return { init, open };
  })();

  /* ============================================================
     14. СТАРТ
     ============================================================ */
  function boot() {
    const yearEl = $('#year');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());

    Modals.init();
    Nav.init();
    HeroCanvas.init();
    Player.init();
    Catalog.init();
    Inbox.init();
    Feedback.init();
    Admin.init();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
