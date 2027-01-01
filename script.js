/* ============================================================
   CodeQuarry Club — script.js
   Чистый ES6+, без сборщиков; единственная внешняя зависимость — Supabase JS (CDN).
   Разделы: хранилище → данные и обложки → Supabase → canvas-hero → шапка →
            каталог → плеер и демо-игра → формы и заявки → панель администратора.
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

  /* Хранилище: localStorage с безопасным откатом в память.
     Здесь лежит только рекорд встроенной демо-игры; игры и заявки хранятся в Supabase. */
  const KEYS = {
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
    { key: 'excavator', name: 'Экскаватор', accent: '#fbbf24' }
  ];

  /* Обложка игры — авторский геометрический SVG. u — уникальный префикс id градиентов. */
  const ART = {
    excavator: (u) => `
<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${u}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b1a1e"/><stop offset=".55" stop-color="#081013"/><stop offset="1" stop-color="#050809"/></linearGradient>
    <linearGradient id="${u}beam" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fef3c7" stop-opacity=".42"/><stop offset=".6" stop-color="#fbbf24" stop-opacity=".12"/><stop offset="1" stop-color="#fbbf24" stop-opacity="0"/></linearGradient>
    <radialGradient id="${u}fog" cx=".5" cy="1" r=".9"><stop offset="0" stop-color="#34d399" stop-opacity=".2"/><stop offset="1" stop-color="#34d399" stop-opacity="0"/></radialGradient>
    <radialGradient id="${u}glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fbbf24" stop-opacity=".7"/><stop offset="1" stop-color="#fbbf24" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="320" height="200" fill="url(#${u}bg)"/>
  <circle cx="262" cy="38" r="20" fill="#e2e8f0" opacity=".06"/>
  <circle cx="262" cy="38" r="9" fill="#e2e8f0" opacity=".5"/>
  <g fill="#e2e8f0" opacity=".55"><circle cx="36" cy="26" r="1.2"/><circle cx="84" cy="44" r="1"/><circle cx="130" cy="22" r="1.3"/><circle cx="196" cy="34" r="1"/><circle cx="308" cy="66" r="1.1"/><circle cx="60" cy="66" r=".9"/><circle cx="224" cy="18" r="1"/></g>
  <path d="M0 120 38 106 82 114 122 98 168 110 214 100 262 112 300 104 320 110V200H0Z" fill="#0a1417"/>
  <g fill="none" stroke="#173138" stroke-width="2" stroke-linejoin="miter">
    <path d="M0 152H64V140H118V152H198V142H258V154H320"/>
    <path d="M0 174H48V164H156V176H228V166H320"/>
  </g>
  <rect x="0" y="118" width="320" height="82" fill="url(#${u}fog)"/>
  <g fill="#d1fae5" opacity=".08"><ellipse cx="90" cy="150" rx="86" ry="7"/><ellipse cx="236" cy="162" rx="70" ry="6"/></g>
  <path d="M214 140 74 196 150 200Z" fill="url(#${u}beam)"/>
  <g>
    <circle cx="226" cy="128" r="14" fill="url(#${u}glow)"/>
    <rect x="196" y="164" width="70" height="11" rx="5" fill="#0d181b" stroke="#1f3c43" stroke-width="1.5"/>
    <circle cx="208" cy="175" r="4" fill="#0a1214" stroke="#1f3c43"/><circle cx="254" cy="175" r="4" fill="#0a1214" stroke="#1f3c43"/>
    <rect x="206" y="138" width="46" height="28" rx="4" fill="#12262b" stroke="#2a5158" stroke-width="1.6"/>
    <rect x="212" y="144" width="17" height="10" rx="2" fill="#0a1518" stroke="#2f5c64" stroke-width="1.2"/>
    <path d="M214 140 180 112 158 148" fill="none" stroke="#2c555d" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M150 146l17-7 5 11-13 9z" fill="#1b363d" stroke="#33666f" stroke-width="1.5" stroke-linejoin="round"/>
    <rect x="223" y="132" width="7" height="6" rx="1.5" fill="#fbbf24"/>
  </g>
  <circle cx="70" cy="162" r="2.2" fill="#fbbf24" opacity=".8"/>
  <g fill="#f8fafc" opacity=".6"><circle cx="112" cy="128" r="1"/><circle cx="160" cy="118" r="1.1"/><circle cx="288" cy="140" r="1"/><circle cx="48" cy="140" r=".9"/><circle cx="176" cy="76" r="1"/><circle cx="140" cy="60" r=".9"/><circle cx="298" cy="108" r="1.1"/></g>
</svg>`,

    joe: (u) => `
<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${u}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#12224a"/><stop offset=".55" stop-color="#0b1428"/><stop offset="1" stop-color="#070b14"/></linearGradient>
    <radialGradient id="${u}moon" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#e0f2fe" stop-opacity=".5"/><stop offset="1" stop-color="#e0f2fe" stop-opacity="0"/></radialGradient>
    <radialGradient id="${u}star" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fde68a" stop-opacity=".8"/><stop offset="1" stop-color="#fbbf24" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="320" height="200" fill="url(#${u}bg)"/>
  <circle cx="258" cy="44" r="46" fill="url(#${u}moon)"/>
  <circle cx="258" cy="44" r="16" fill="#e2e8f0" opacity=".85"/>
  <path d="M0 172Q60 138 122 168T250 160T320 170V200H0Z" fill="#16294f"/>
  <path d="M0 188Q80 164 170 186T320 186V200H0Z" fill="#1e3a6b"/>
  <ellipse cx="244" cy="108" rx="36" ry="9" fill="#16294f"/>
  <circle cx="244" cy="58" r="26" fill="url(#${u}star)"/>
  <path d="M244 62l9 14h-18z" fill="#10b981"/>
  <path d="M244 72l14 20h-28z" fill="#0ea472"/>
  <path d="M244 88l20 26h-40z" fill="#0c8f63"/>
  <rect x="240" y="114" width="8" height="10" fill="#7c4a1e"/>
  <path d="M244 38l3.2 6.4 7 1-5.1 4.9 1.2 6.9-6.3-3.3-6.3 3.3 1.2-6.9-5.1-4.9 7-1z" fill="#fde047"/>
  <g fill="#fde68a"><circle cx="236" cy="80" r="2"/><circle cx="252" cy="98" r="2.2"/><circle cx="232" cy="104" r="1.8"/><circle cx="256" cy="84" r="1.6"/></g>
  <g>
    <rect x="26" y="134" width="86" height="10" rx="4" fill="#60a5fa"/><rect x="26" y="134" width="86" height="4" rx="2" fill="#dbeafe"/>
    <rect x="128" y="104" width="70" height="10" rx="4" fill="#60a5fa"/><rect x="128" y="104" width="70" height="4" rx="2" fill="#dbeafe"/>
    <rect x="180" y="150" width="76" height="10" rx="4" fill="#60a5fa"/><rect x="180" y="150" width="76" height="4" rx="2" fill="#dbeafe"/>
  </g>
  <g>
    <circle cx="70" cy="100" r="10" fill="#fcd9b6"/>
    <path d="M60 98a10 10 0 0 1 20 0z" fill="#ef4444"/><circle cx="70" cy="86" r="3.2" fill="#fff"/>
    <rect x="60" y="110" width="20" height="20" rx="5" fill="#ef4444"/>
    <rect x="63" y="130" width="6" height="8" rx="2" fill="#1e293b"/><rect x="71" y="130" width="6" height="8" rx="2" fill="#1e293b"/>
    <circle cx="65.5" cy="104" r="1.4" fill="#1e293b"/><circle cx="74.5" cy="104" r="1.4" fill="#1e293b"/>
  </g>
  <g fill="#f8fafc" opacity=".8"><circle cx="30" cy="34" r="1.6"/><circle cx="94" cy="58" r="1.2"/><circle cx="146" cy="30" r="1.5"/><circle cx="186" cy="70" r="1.1"/><circle cx="112" cy="86" r="1"/><circle cx="296" cy="112" r="1.3"/><circle cx="40" cy="84" r="1.1"/><circle cx="206" cy="24" r="1.2"/><circle cx="70" cy="158" r="1"/><circle cx="304" cy="152" r="1.1"/><circle cx="160" cy="128" r=".9"/></g>
</svg>`,

    clean: (u) => `
<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${u}bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0c2145"/><stop offset=".55" stop-color="#081428"/><stop offset="1" stop-color="#050b16"/></linearGradient>
    <linearGradient id="${u}snow" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8fbff"/><stop offset="1" stop-color="#9cc0ee"/></linearGradient>
    <linearGradient id="${u}blade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fde68a"/><stop offset="1" stop-color="#f59e0b"/></linearGradient>
    <radialGradient id="${u}glow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fbbf24" stop-opacity=".45"/><stop offset="1" stop-color="#fbbf24" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="320" height="200" fill="url(#${u}bg)"/>
  <path d="M0 118Q50 88 110 112T230 104T320 118V200H0Z" fill="#122c55"/>
  <path d="M0 150Q70 128 150 148T320 142V200H0Z" fill="url(#${u}snow)" opacity=".92"/>
  <path d="M0 178Q90 160 200 172T320 168V200H0Z" fill="#0a1a33" opacity=".85"/>
  <g><circle cx="52" cy="62" r="12" fill="url(#${u}glow)"/><circle cx="52" cy="62" r="7" fill="#fbbf24" stroke="#fde68a" stroke-width="2"/><circle cx="52" cy="62" r="2.4" fill="#b45309"/></g>
  <g><circle cx="84" cy="40" r="9" fill="url(#${u}glow)"/><circle cx="84" cy="40" r="5" fill="#fbbf24" stroke="#fde68a" stroke-width="1.6"/><circle cx="84" cy="40" r="1.8" fill="#b45309"/></g>
  <g><circle cx="112" cy="66" r="8" fill="url(#${u}glow)"/><circle cx="112" cy="66" r="4.6" fill="#fbbf24" stroke="#fde68a" stroke-width="1.6"/><circle cx="112" cy="66" r="1.6" fill="#b45309"/></g>
  <g>
    <rect x="150" y="118" width="58" height="30" rx="7" fill="#f59e0b"/>
    <rect x="150" y="118" width="58" height="12" rx="6" fill="#fbbf24"/>
    <rect x="168" y="100" width="30" height="22" rx="5" fill="#1e293b" stroke="#f59e0b" stroke-width="1.5"/>
    <rect x="173" y="105" width="12" height="9" rx="2" fill="#67e8f9"/>
    <rect x="192" y="106" width="8" height="4" rx="2" fill="#fbbf24"/>
    <path d="M150 112 120 132 126 150 150 144Z" fill="url(#${u}blade)"/>
    <circle cx="166" cy="150" r="10" fill="#0b1420" stroke="#f59e0b" stroke-width="2.5"/><circle cx="208" cy="150" r="10" fill="#0b1420" stroke="#f59e0b" stroke-width="2.5"/>
    <circle cx="166" cy="150" r="3" fill="#fbbf24"/><circle cx="208" cy="150" r="3" fill="#fbbf24"/>
  </g>
  <g fill="#f8fbff" opacity=".85"><circle cx="108" cy="124" r="3"/><circle cx="96" cy="136" r="2.2"/><circle cx="118" cy="114" r="1.8"/><circle cx="86" cy="150" r="2.6"/><circle cx="100" cy="156" r="1.6"/></g>
  <g fill="#e2e8f0" opacity=".75"><circle cx="30" cy="26" r="1.4"/><circle cx="140" cy="22" r="1.2"/><circle cx="206" cy="44" r="1.5"/><circle cx="262" cy="28" r="1.1"/><circle cx="292" cy="70" r="1.4"/><circle cx="236" cy="84" r="1.1"/><circle cx="24" cy="96" r="1"/><circle cx="128" cy="92" r="1.1"/><circle cx="300" cy="122" r="1.2"/><circle cx="282" cy="186" r="1.3"/></g>
</svg>`,

    tanks: (u) => `
<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${u}bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#12201a"/><stop offset=".55" stop-color="#0b1310"/><stop offset="1" stop-color="#070a08"/></linearGradient>
    <linearGradient id="${u}hull" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset=".5" stop-color="#f59e0b"/><stop offset="1" stop-color="#b45309"/></linearGradient>
    <radialGradient id="${u}boom" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fef3c7" stop-opacity=".9"/><stop offset=".45" stop-color="#fbbf24" stop-opacity=".45"/><stop offset="1" stop-color="#f97316" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="320" height="200" fill="url(#${u}bg)"/>
  <g stroke="#1b2c22" stroke-width="1"><path d="M0 40H320M0 80H320M0 120H320M0 160H320M40 0V200M80 0V200M120 0V200M160 0V200M200 0V200M240 0V200M280 0V200"/></g>
  <rect x="10" y="10" width="300" height="180" rx="6" fill="none" stroke="#22c55e" stroke-opacity=".25" stroke-dasharray="6 6"/>
  <g transform="translate(238 56) rotate(28)" opacity=".9">
    <rect x="-7" y="-24" width="14" height="48" rx="4" fill="#334155"/>
    <rect x="-20" y="-20" width="8" height="40" rx="3" fill="#1e293b"/><rect x="12" y="-20" width="8" height="40" rx="3" fill="#1e293b"/>
    <circle cx="0" cy="0" r="11" fill="#475569" stroke="#94a3b8" stroke-width="2"/>
    <rect x="-3" y="-36" width="6" height="24" rx="2" fill="#64748b"/>
  </g>
  <circle cx="196" cy="94" r="30" fill="url(#${u}boom)"/>
  <path d="M196 72l7 14 15-4-8 13 10 11-16 1-3 16-9-13-15 5 6-15-11-11 16-2z" fill="#fde68a" opacity=".95"/>
  <g transform="translate(104 128) rotate(-22)">
    <rect x="-11" y="-32" width="22" height="64" rx="6" fill="url(#${u}hull)"/>
    <rect x="-24" y="-30" width="10" height="60" rx="4" fill="#3b2a0c"/><rect x="14" y="-30" width="10" height="60" rx="4" fill="#3b2a0c"/>
    <g fill="#1f1708"><rect x="-24" y="-24" width="10" height="3"/><rect x="-24" y="-12" width="10" height="3"/><rect x="-24" y="0" width="10" height="3"/><rect x="-24" y="12" width="10" height="3"/><rect x="-24" y="22" width="10" height="3"/><rect x="14" y="-24" width="10" height="3"/><rect x="14" y="-12" width="10" height="3"/><rect x="14" y="0" width="10" height="3"/><rect x="14" y="12" width="10" height="3"/><rect x="14" y="22" width="10" height="3"/></g>
    <circle cx="0" cy="-2" r="13" fill="#fbbf24" stroke="#7c3f06" stroke-width="2"/>
    <circle cx="0" cy="-2" r="5" fill="#7c3f06"/>
    <rect x="-3.5" y="-38" width="7" height="26" rx="3" fill="#e2e8f0"/>
  </g>
  <g fill="#fde68a"><circle cx="150" cy="106" r="3"/><circle cx="164" cy="100" r="2.4"/><circle cx="176" cy="96" r="2"/></g>
  <g fill="#67e8f9"><circle cx="46" cy="44" r="2"/><circle cx="270" cy="160" r="2.2"/><circle cx="286" cy="140" r="1.6"/><circle cx="36" cy="168" r="1.8"/></g>
</svg>`
  };

  const coverArt = (key, uid) => {
    const fn = ART[key] || ART.excavator;
    return fn('cq' + uid + '-');
  };

  const DEMO_GAMES = [
    {
      id: 'smena-ekskavatora', title: 'Смена на карьерном экскаваторе', genre: 'Симуляторы', cover: 'excavator', accent: '#fbbf24',
      url: 'games/smena-ekskavatora/index.html',
      desc: 'Ночной survival-триллер в тумане разреза: веди стрелу мышью, черпай ковшом и закрой план погрузки до рассвета.'
    },
    {
      id: 'dzho-novyy-god-2027', title: 'Джо: Спасение Нового года 2027', genre: 'Аркады', cover: 'joe', accent: '#67e8f9',
      url: 'games/dzho-novyy-god-2027/index.html',
      desc: 'Зимний платформер: прыгай по движущимся платформам и конвейерам, обходи шипы и помоги Джо спасти праздник.'
    },
    {
      id: 'novogodnyaya-chistka', title: 'Новогодняя чистка', genre: 'Аркады', cover: 'clean', accent: '#60a5fa',
      url: 'games/novogodnyaya-chistka/index.html',
      desc: 'Снежная аркада: расчищай дворы, площадь и вокзал от завалов, собирай монеты и прокачай технику до новогоднего бульдозера.'
    },
    {
      id: 'tanki-plus', title: 'Танчики+', genre: 'Аркады', cover: 'tanks', accent: '#fbbf24',
      url: 'games/tanki-plus/index.html',
      desc: 'Волновая аркада про танки: отбивай волны врагов, между боями выбирай модификации и прокачивай машину.'
    }
  ];

  /* ============================================================
     3.1. ОБЛАЧНЫЙ БЭКЕНД (SUPABASE)
     Каталог игр хранится в таблице public.games, заявки — в public.submissions.
     Ключ ниже — публикуемый (publishable, аналог anon public): он безопасен для браузера,
     доступ к данным ограничен политиками RLS на стороне Supabase.
     ============================================================ */
  const SUPABASE_URL = 'https://ebpcdryhblpjrvykeyet.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_Na5Ptb6HwrlAKOlMuA7kBw_ACSDPEIN';

  const sb = (window.supabase && typeof window.supabase.createClient === 'function')
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)
    : null;

  /* Игры из базы (таблица games). Встроенные демо-игры используются только как
     аварийный запас: пока каталог грузится или если связь с Supabase недоступна.
     После успешной загрузки показываем строго то, что лежит в таблице games. */
  let serverGames = [];
  let catalogSynced = false;
  let catalogFallback = false;
  let currentUser = null;

  const allGames = () => ((catalogSynced && !catalogFallback) ? serverGames : DEMO_GAMES.concat(serverGames));
  const findGame = (id) => allGames().find((g) => g.id === id) || null;

  const GENRE_STYLE = {
    '3D / WebGL': { cover: 'excavator', accent: '#67e8f9' },
    'Хоррор': { cover: 'excavator', accent: '#f87171' },
    'Симуляторы': { cover: 'excavator', accent: '#fbbf24' },
    'Аркады': { cover: 'excavator', accent: '#60a5fa' }
  };

  /* Строка таблицы games → объект игры, с которым работает интерфейс сайта. */
  const fromDbGame = (row) => {
    const style = GENRE_STYLE[row.genre] || { cover: 'excavator', accent: '#fbbf24' };
    const url = row.iframe_url || '';
    // Если запись соответствует одной из встроенных игр — сохраняем её родную обложку и акцент.
    const demo = DEMO_GAMES.find((d) => d.url === url.replace(/^\.?\//, ''));
    return {
      id: row.id,
      title: row.title,
      genre: row.genre,
      desc: row.description,
      url: url,
      coverUrl: row.cover_url || '',
      cover: demo ? demo.cover : style.cover,
      accent: demo ? demo.accent : style.accent,
      source: 'db',
      createdAt: row.created_at
    };
  };

  /* Загружаем игры из Supabase при открытии страницы. Демо-игры видны сразу. */
  async function loadServerGames() {
    if (!sb) {
      catalogSynced = true;
      Catalog.refresh();
      return;
    }
    try {
      const { data, error } = await sb
        .from('games')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      serverGames = (data || []).map(fromDbGame);
      catalogFallback = false;
    } catch (err) {
      console.error('[Supabase] Не удалось загрузить игры:', err);
      catalogFallback = true;
      toast('Каталог не обновился', 'Показаны только встроенные игры. Проверь соединение и обнови страницу.', 'error', 6000);
    }
    catalogSynced = true;
    Catalog.refresh();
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
      if (!isHttpUrl(url)) return '';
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
        const host = hostOf(game.url);
        elHint.textContent = host
          ? 'Игра открыта во встроенном плеере · источник: ' + host
          : 'Игра открыта во встроенном плеере · билд CodeQuarry Club';
        elOrigin.textContent = host || 'CodeQuarry Club';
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
     9. КАТАЛОГ: ФИЛЬТРЫ, ПОИСК, КАРТОЧКИ
     ============================================================ */
  const Catalog = (() => {
    const grid = $('#games-grid');
    const filtersBox = $('#genre-filters');
    const searchInput = $('#game-search');
    const searchClear = $('#search-clear');
    const countEl = $('#catalog-count');
    const emptyEl = $('#catalog-empty');
    const resetBtn = $('#reset-filters-btn');
    const randomBtn = $('#random-game-btn');

    const st = { filter: 'all', query: '' };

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

      const items = [{ key: 'all', label: 'Все' }].concat(
        GENRES.filter((g) => counts[g] > 0).map((g) => ({ key: g, label: g }))
      );
      filtersBox.innerHTML = items.map((it) => {
        const on = st.filter === it.key;
        return '<button type="button" class="chip' + (on ? ' is-active' : '') + '" data-genre="' + esc(it.key) +
          '" aria-pressed="' + (on ? 'true' : 'false') + '">' + esc(it.label) +
          ' <span class="chip-count">' + (counts[it.key] || 0) + '</span></button>';
      }).join('');
    }

    function cardHTML(g, index) {
      const uid = String(g.id).replace(/[^a-z0-9]/gi, '').slice(0, 14) + index;
      const art = g.coverUrl
        ? '<img class="card-cover-img" src="' + esc(g.coverUrl) + '" alt="" loading="lazy" referrerpolicy="no-referrer">'
        : coverArt(g.cover, uid);
      const canDelete = g.source === 'db' && !!currentUser;
      return (
        '<article class="game-card" data-id="' + esc(g.id) + '" data-genre="' + esc(g.genre) + '" style="--i:' + Math.min(index, 8) + '">' +
          '<div class="card-cover">' +
            art +
            '<span class="card-sheen" aria-hidden="true"></span>' +
            '<span class="card-tag">' + esc(g.genre) + '</span>' +
          '</div>' +
          '<div class="card-body">' +
            '<h3 class="card-title">' + esc(g.title) + '</h3>' +
            '<p class="card-desc">' + esc(g.desc) + '</p>' +
            '<div class="card-foot">' +
              '<span class="card-mode">' + (g.url ? (isHttpUrl(g.url) ? 'внешний билд' : 'игра в плеере') : 'демо в плеере') + '</span>' +
              '<span class="card-actions">' +
                (canDelete
                  ? '<button type="button" class="btn btn-ghost btn-sm card-edit" data-edit-game="' + esc(g.id) + '" aria-label="Редактировать игру «' + esc(g.title) + '»" title="Изменить название, описание и обложку">Изменить</button>' +
                    '<button type="button" class="btn btn-danger btn-sm card-delete" data-delete-game="' + esc(g.id) + '" aria-label="Удалить игру «' + esc(g.title) + '» из каталога" title="Удалить игру из каталога">Удалить</button>'
                  : '') +
                '<button type="button" class="btn btn-play" data-play="' + esc(g.id) + '" aria-label="Играть в «' + esc(g.title) + '»">' +
                  '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>Играть</button>' +
              '</span>' +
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
        toast('Игра не найдена', 'Обнови страницу — каталог изменился.', 'error');
        refresh();
        return;
      }
      Player.open(game, trigger || document.activeElement);
    }

    /* Удаление игры из облачной таблицы games (доступно только вошедшему админу). */
    async function deleteGameById(id) {
      const game = findGame(id);
      if (!game || game.source !== 'db') return;
      if (!currentUser) {
        toast('Нужен вход администратора', 'Открой «+ Добавить игру» и войди, чтобы удалять игры.', 'error', 5200);
        return;
      }
      if (!sb) return;
      if (!window.confirm('Удалить игру «' + game.title + '» из каталога? Это действие нельзя отменить.')) return;

      try {
        const { error } = await sb.from('games').delete().eq('id', id);
        if (error) throw error;
        serverGames = serverGames.filter((g) => g.id !== id);
        refresh();
        toast('Игра удалена', '«' + game.title + '» больше не показывается в каталоге.');
      } catch (err) {
        console.error('[Supabase] Не удалось удалить игру:', err);
        toast('Не удалось удалить игру', 'Проверь права администратора и соединение с интернетом.', 'error', 6000);
      }
    }

    function onGridClick(e) {
      const edit = e.target.closest('[data-edit-game]');
      if (edit) {
        e.preventDefault();
        e.stopPropagation();
        Admin.openEdit(edit.dataset.editGame);
        return;
      }

      const del = e.target.closest('[data-delete-game]');
      if (del) {
        e.preventDefault();
        e.stopPropagation();
        deleteGameById(del.dataset.deleteGame);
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
      loadServerGames();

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

    return { init, refresh, visibleGames, allGames, openGameById, deleteGameById };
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
     12. ФОРМЫ ОБРАТНОЙ СВЯЗИ (ВКЛАДКИ + ОТПРАВКА В SUPABASE)
     Заявки сохраняются в таблицу public.submissions и видны админам.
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

    /* Отправка заявки в облачную таблицу public.submissions (Supabase).
       Доступ на вставку открыт всем посетителям, чтение и удаление — только админам (RLS). */
    async function submitEntry(form, entry) {
      if (!sb) {
        toast('Сервис недоступен', 'Не удалось подключиться к базе заявок. Попробуй позже или напиши на codequarryteams@gmail.com.', 'error', 6000);
        return;
      }
      const btn = $('button[type="submit"]', form);
      if (btn) {
        btn.disabled = true;
        btn.setAttribute('aria-busy', 'true');
      }
      try {
        const { error } = await sb.from('submissions').insert({
          type: entry.type,
          author: entry.nick,
          title_or_category: entry.category,
          link: entry.link || null,
          description: entry.message
        });
        if (error) throw error;
        form.reset();
        clearFormErrors(form);
        toast('Заявка отправлена!', 'Спасибо, ' + entry.nick + '! Она уже у администрации CodeQuarry Club.');
      } catch (err) {
        console.error('[Supabase] Не удалось отправить заявку:', err);
        toast('Не удалось отправить заявку', 'Попробуй ещё раз чуть позже или напиши на codequarryteams@gmail.com.', 'error', 6000);
      } finally {
        if (btn) {
          btn.disabled = false;
          btn.removeAttribute('aria-busy');
        }
      }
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
          type: 'game',
          nick: nick.value.trim().slice(0, 40),
          category: title.value.trim().slice(0, 100),
          link: link.value.trim().slice(0, 300),
          message: desc.value.trim().slice(0, 600)
        };
        submitEntry(form, entry);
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
          type: 'feedback',
          nick: nick.value.trim().slice(0, 40),
          category: cat.value.slice(0, 80),
          link: '',
          message: msg.value.trim().slice(0, 1000)
        };
        submitEntry(form, entry);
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
     12.1. ПАНЕЛЬ АДМИНИСТРАТОРА: ВХОД, ДОБАВЛЕНИЕ ИГР, ЗАЯВКИ
     Авторизация — Supabase Auth (email + пароль). Аккаунты создаются
     в дашборде Supabase → Authentication → Users.
     ============================================================ */
  const Admin = (() => {
    const modal = $('#admin-modal');
    const openBtn = $('#admin-open-btn');
    const loginView = $('#admin-login-view');
    const panelView = $('#admin-panel-view');
    const loginForm = $('#admin-login-form');
    const emailInput = $('#admin-email');
    const passInput = $('#admin-password');
    const loginError = $('#admin-login-error');
    const loginBtn = $('#admin-login-submit');
    const logoutBtn = $('#admin-logout-btn');
    const userEmail = $('#admin-user-email');
    const tabsBox = $('#admin-tabs');
    const tabGame = $('#admin-tab-game');
    const tabInbox = $('#admin-tab-inbox');
    const gameForm = $('#admin-game-panel');
    const inboxPanel = $('#admin-inbox-panel');
    const inboxList = $('#admin-submissions-list');
    const inboxEmpty = $('#admin-inbox-empty');
    const inboxCount = $('#admin-inbox-count');
    const inboxRefresh = $('#admin-inbox-refresh');

    const agTitle = $('#ag-title');
    const agGenre = $('#ag-genre');
    const agDesc = $('#ag-desc');
    const agIframe = $('#ag-iframe');
    const agCover = $('#ag-cover');
    const agCoverFile = $('#ag-cover-file');
    const agCoverClear = $('#ag-cover-clear');
    const coverPreview = $('#ag-cover-preview');
    const coverPreviewImg = $('#ag-cover-preview-img');
    const coverPreviewHint = $('#ag-cover-preview-hint');
    const editNote = $('#ag-edit-note');
    const editGameTitle = $('#ag-edit-game-title');
    const cancelEditBtn = $('#admin-cancel-edit');
    const saveBtn = $('#admin-save-game');

    const COVERS_BUCKET = 'covers';
    const COVER_MAX_FILE = 12 * 1024 * 1024;

    let submissions = [];
    let inboxLoading = false;
    let activeTab = 'game';
    let gameValidate = null;

    /* ---------- Режим редактирования и обложки ---------- */
    let editingId = null;
    let pendingEditId = null;
    let coverFile = null;
    let coverObjectUrl = '';

    /* ---------- Экраны входа и кабинета ---------- */
    function showLoginView() {
      if (loginView) loginView.hidden = false;
      if (panelView) panelView.hidden = true;
    }

    function showPanelView() {
      if (loginView) loginView.hidden = true;
      if (panelView) panelView.hidden = false;
      if (userEmail) userEmail.textContent = (currentUser && currentUser.email) ? currentUser.email : 'администратор';
      selectTab(activeTab);
      if (modal && !modal.hidden) loadSubmissions();
    }

    function hideLoginError() {
      if (loginError) {
        loginError.hidden = true;
        loginError.textContent = '';
      }
    }

    function applySession(session) {
      currentUser = (session && session.user) ? session.user : null;
      if (currentUser) {
        showPanelView();
        if (pendingEditId) {
          const game = findGame(pendingEditId);
          if (game) startEdit(game);
          else pendingEditId = null;
        }
      } else {
        submissions = [];
        inboxLoading = false;
        renderSubmissions();
        exitEditMode();
        showLoginView();
      }
      // Кнопки «Изменить»/«Удалить» на карточках каталога видны только администратору
      Catalog.refresh();
    }

    function openModal() {
      if (!modal) return;
      if (!sb) {
        toast('Supabase не загрузился', 'Проверь интернет-соединение и обнови страницу.', 'error', 6000);
        return;
      }
      hideLoginError();
      if (currentUser) showPanelView();
      else showLoginView();
      Modals.open(modal, openBtn || document.activeElement);
    }

    /* ---------- Обложка: проверка, предпросмотр, загрузка ---------- */
    function isValidCoverUrl(value) {
      const v = String(value || '').trim();
      if (!v) return true;
      if (isHttpUrl(v)) return true;
      // Путь к картинке внутри репозитория сайта, например games/moya-igra/cover.png
      return /^(?!\/)[^\s"'<>]+\.(png|jpe?g|webp|gif|svg|avif)(\?[^\s]*)?$/i.test(v);
    }

    function releaseCoverObjectUrl() {
      if (coverObjectUrl) {
        try { URL.revokeObjectURL(coverObjectUrl); } catch (err) {}
        coverObjectUrl = '';
      }
    }

    function hideCoverPreview() {
      releaseCoverObjectUrl();
      if (coverPreview) coverPreview.hidden = true;
      if (coverPreviewImg) coverPreviewImg.removeAttribute('src');
      if (coverPreviewHint) coverPreviewHint.textContent = '';
    }

    function showCoverPreview(src, hint) {
      if (!coverPreview || !coverPreviewImg) return;
      coverPreviewImg.src = src;
      if (coverPreviewHint) coverPreviewHint.textContent = hint || '';
      coverPreview.hidden = false;
    }

    function refreshCoverPreview() {
      if (coverFile) {
        releaseCoverObjectUrl();
        coverObjectUrl = URL.createObjectURL(coverFile);
        showCoverPreview(coverObjectUrl, 'Новый файл: ' + coverFile.name + ' — загрузится при сохранении');
        return;
      }
      const v = agCover ? agCover.value.trim() : '';
      if (v) showCoverPreview(v, isHttpUrl(v) ? 'Обложка по ссылке' : 'Обложка из репозитория');
      else hideCoverPreview();
    }

    // Сжимает большую картинку до разумного размера (до 1200 px по большей стороне) в webp,
    // чтобы обложки быстро грузились в каталоге. GIF и SVG загружаем как есть.
    function prepareCoverBlob(file) {
      return new Promise((resolve, reject) => {
        if (!file || !/^image\//i.test(file.type)) { reject(new Error('not_image')); return; }
        if (file.type === 'image/gif' || file.type === 'image/svg+xml') { resolve(file); return; }
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          try {
            const maxSide = 1200;
            const w0 = img.naturalWidth || 1;
            const h0 = img.naturalHeight || 1;
            const scale = Math.min(1, maxSide / Math.max(w0, h0));
            const w = Math.max(1, Math.round(w0 * scale));
            const h = Math.max(1, Math.round(h0 * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, w, h);
            URL.revokeObjectURL(url);
            canvas.toBlob((blob) => {
              if (blob && blob.size < file.size) resolve(blob);
              else resolve(file);
            }, 'image/webp', 0.86);
          } catch (err) {
            URL.revokeObjectURL(url);
            resolve(file);
          }
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad_image')); };
        img.src = url;
      });
    }

    async function uploadCover(file, gameKey) {
      const blob = await prepareCoverBlob(file);
      const type = blob.type || 'image/jpeg';
      const ext = type === 'image/png' ? 'png'
        : type === 'image/webp' ? 'webp'
        : type === 'image/gif' ? 'gif'
        : type === 'image/svg+xml' ? 'svg'
        : 'jpg';
      const idPart = String(gameKey || 'new').replace(/[^a-z0-9_-]/gi, '').slice(0, 24) || 'new';
      const path = idPart + '/' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
      const { error } = await sb.storage.from(COVERS_BUCKET).upload(path, blob, {
        contentType: type,
        cacheControl: '31536000',
        upsert: false
      });
      if (error) throw error;
      const { data } = sb.storage.from(COVERS_BUCKET).getPublicUrl(path);
      return (data && data.publicUrl) ? data.publicUrl : '';
    }

    /* ---------- Редактирование существующей игры ---------- */
    function exitEditMode() {
      editingId = null;
      pendingEditId = null;
      coverFile = null;
      if (agCoverFile) agCoverFile.value = '';
      if (agCoverClear) agCoverClear.hidden = true;
      if (gameForm) {
        gameForm.reset();
        clearFormErrors(gameForm);
      }
      if (editNote) editNote.hidden = true;
      if (saveBtn) saveBtn.textContent = 'Сохранить игру';
      hideCoverPreview();
    }

    function startEdit(game) {
      if (!game || game.source !== 'db' || !gameForm) return;
      selectTab('game');
      editingId = game.id;
      pendingEditId = null;
      coverFile = null;
      if (agCoverFile) agCoverFile.value = '';
      agTitle.value = game.title || '';
      agGenre.value = game.genre || '';
      agDesc.value = game.desc || '';
      agIframe.value = game.url || '';
      agCover.value = game.coverUrl || '';
      clearFormErrors(gameForm);
      if (editNote) editNote.hidden = false;
      if (editGameTitle) editGameTitle.textContent = game.title || '—';
      if (saveBtn) saveBtn.textContent = 'Сохранить изменения';
      if (agCoverClear) agCoverClear.hidden = !game.coverUrl;
      refreshCoverPreview();
    }

    function openEdit(id) {
      const game = findGame(id);
      if (!game || game.source !== 'db') {
        toast('Эту игру нельзя редактировать', 'Менять можно только игры из таблицы games.', 'error');
        return;
      }
      if (!modal) return;
      if (!sb) {
        toast('Supabase не загрузился', 'Проверь интернет-соединение и обнови страницу.', 'error', 6000);
        return;
      }
      hideLoginError();
      if (currentUser) {
        showPanelView();
        startEdit(game);
      } else {
        pendingEditId = id;
        showLoginView();
      }
      Modals.open(modal, openBtn || document.activeElement);
    }

    /* ---------- Вход и выход ---------- */
    async function handleLogin(e) {
      e.preventDefault();
      hideLoginError();
      setFieldError(emailInput, '');
      setFieldError(passInput, '');

      let bad = false;
      const email = emailInput.value.trim();
      const password = passInput.value;
      if (!/^\S+@\S+\.\S+$/.test(email)) {
        setFieldError(emailInput, 'Укажи email администратора.');
        bad = true;
      }
      if (!password) {
        setFieldError(passInput, 'Введи пароль.');
        bad = true;
      }
      if (bad) return;
      if (!sb) {
        toast('Supabase не загрузился', 'Проверь интернет-соединение и обнови страницу.', 'error', 6000);
        return;
      }

      loginBtn.disabled = true;
      loginBtn.setAttribute('aria-busy', 'true');
      try {
        const { data, error } = await sb.auth.signInWithPassword({ email: email, password: password });
        if (error) throw error;
        loginForm.reset();
        clearFormErrors(loginForm);
        applySession(data.session);
        toast('Вход выполнен', 'Добро пожаловать, ' + (email || 'администратор') + '!');
      } catch (err) {
        console.error('[Supabase] Ошибка входа:', err);
        const raw = String((err && err.message) || '');
        let text = 'Не удалось войти. Проверь email и пароль.';
        if (/invalid login credentials/i.test(raw)) text = 'Неверный email или пароль.';
        else if (/email not confirmed/i.test(raw)) text = 'Email не подтверждён. Отключи Confirm email в Supabase → Authentication → Providers → Email.';
        else if (/failed to fetch|network/i.test(raw)) text = 'Нет связи с Supabase. Проверь интернет-соединение.';
        if (loginError) {
          loginError.textContent = text;
          loginError.hidden = false;
        }
      } finally {
        loginBtn.disabled = false;
        loginBtn.removeAttribute('aria-busy');
      }
    }

    async function handleLogout() {
      // Сначала сразу возвращаем интерфейс в состояние «не авторизован»,
      // затем очищаем локальную сессию Supabase (без ожидания ответа сервера).
      applySession(null);
      toast('Вы вышли', 'Сессия администратора завершена.');
      if (sb) {
        try {
          await sb.auth.signOut({ scope: 'local' });
        } catch (err) {
          console.error('[Supabase] Ошибка выхода:', err);
        }
      }
    }

    /* ---------- Вкладки кабинета ---------- */
    function selectTab(name) {
      activeTab = name === 'inbox' ? 'inbox' : 'game';
      if (tabsBox) tabsBox.dataset.active = activeTab;
      [[tabGame, 'game'], [tabInbox, 'inbox']].forEach(([tab, key]) => {
        if (!tab) return;
        const on = key === activeTab;
        tab.classList.toggle('is-active', on);
        tab.setAttribute('aria-selected', on ? 'true' : 'false');
        tab.tabIndex = on ? 0 : -1;
      });
      if (gameForm) gameForm.hidden = activeTab !== 'game';
      if (inboxPanel) inboxPanel.hidden = activeTab !== 'inbox';
      if (activeTab === 'inbox' && currentUser) loadSubmissions();
    }

    /* ---------- Входящие заявки ---------- */
    async function loadSubmissions() {
      if (!sb || !currentUser || inboxLoading) return;
      inboxLoading = true;
      renderSubmissions();
      try {
        const { data, error } = await sb
          .from('submissions')
          .select('*')
          .order('created_at', { ascending: false });
        if (error) throw error;
        submissions = Array.isArray(data) ? data : [];
      } catch (err) {
        console.error('[Supabase] Не удалось загрузить заявки:', err);
        toast('Не удалось загрузить заявки', 'Проверь права администратора и соединение с Supabase.', 'error', 6000);
      }
      inboxLoading = false;
      renderSubmissions();
    }

    function submissionHTML(s) {
      const isGame = s.type === 'game';
      const rawLink = String(s.link || '').trim();
      let linkHTML = '';
      if (rawLink) {
        linkHTML = isHttpUrl(rawLink)
          ? '<a class="submission-link" href="' + esc(rawLink) + '" target="_blank" rel="noopener noreferrer">' + esc(rawLink) + '</a>'
          : '<span class="submission-link">' + esc(rawLink) + '</span>';
      }
      return (
        '<article class="submission-card" data-submission-id="' + esc(s.id) + '">' +
          '<header class="submission-head">' +
            '<span class="tag ' + (isGame ? 'tag-cyan' : 'tag-amber') + '">' + (isGame ? 'Игра' : 'Совет') + '</span>' +
            '<h4 class="submission-title">' + esc(s.title_or_category || 'Без названия') + '</h4>' +
            '<time class="submission-date" datetime="' + esc(s.created_at || '') + '">' + esc(formatDate(s.created_at)) + '</time>' +
          '</header>' +
          '<p class="submission-meta">От: <strong>' + esc(s.author || '—') + '</strong>' + (linkHTML ? ' · ' + linkHTML : '') + '</p>' +
          '<p class="submission-text">' + esc(s.description || '') + '</p>' +
          '<div class="submission-actions">' +
            '<button type="button" class="btn btn-danger btn-sm" data-delete-submission="' + esc(s.id) + '">Удалить заявку</button>' +
          '</div>' +
        '</article>'
      );
    }

    function renderSubmissions() {
      if (inboxCount) inboxCount.textContent = String(submissions.length);
      if (!inboxList) return;
      if (inboxLoading) {
        inboxList.innerHTML = '<p class="admin-note">Загружаем заявки…</p>';
        if (inboxEmpty) inboxEmpty.hidden = true;
        return;
      }
      if (!submissions.length) {
        inboxList.innerHTML = '';
        if (inboxEmpty) inboxEmpty.hidden = false;
        return;
      }
      if (inboxEmpty) inboxEmpty.hidden = true;
      inboxList.innerHTML = submissions.map(submissionHTML).join('');
    }

    async function deleteSubmission(id, btn) {
      if (!sb || !currentUser) return;
      const item = submissions.find((s) => s.id === id);
      const who = item && item.author ? ' от ' + item.author : '';
      if (!window.confirm('Удалить заявку' + who + '? Это действие нельзя отменить.')) return;
      if (btn) btn.disabled = true;
      try {
        const { error } = await sb.from('submissions').delete().eq('id', id);
        if (error) throw error;
        submissions = submissions.filter((s) => s.id !== id);
        renderSubmissions();
        toast('Заявка удалена', 'Запись удалена из входящих заявок.');
      } catch (err) {
        console.error('[Supabase] Не удалось удалить заявку:', err);
        if (btn) btn.disabled = false;
        toast('Не удалось удалить заявку', 'Проверь права администратора и соединение с Supabase.', 'error', 6000);
      }
    }

    /* ---------- Добавление игры ---------- */
    function isValidGameUrl(value) {
      const v = String(value || '').trim();
      if (!v) return true;
      if (isHttpUrl(v)) return true;
      // относительный путь к игре внутри проекта, например games/moya-igra/index.html
      return /^[\w./-]+\.html?(\?[^\s]*)?$/i.test(v) && !v.startsWith('/') ? true : /^\/[\w./-]+\.html?(\?[^\s]*)?$/i.test(v);
    }

    async function handleSaveGame(e) {
      e.preventDefault();
      if (!currentUser || !sb) {
        toast('Нужен вход администратора', 'Сессия не найдена — войди в панель заново.', 'error', 5200);
        applySession(null);
        return;
      }
      if (gameValidate && !gameValidate()) return;

      const payload = {
        title: agTitle.value.trim().slice(0, 120),
        genre: agGenre.value,
        description: agDesc.value.trim().slice(0, 600),
        iframe_url: agIframe.value.trim() ? agIframe.value.trim().slice(0, 500) : null,
        cover_url: agCover.value.trim() ? agCover.value.trim().slice(0, 500) : null
      };

      saveBtn.disabled = true;
      saveBtn.setAttribute('aria-busy', 'true');
      try {
        if (coverFile) {
          let uploaded = '';
          try {
            uploaded = await uploadCover(coverFile, editingId || 'new');
          } catch (upErr) {
            console.error('[Supabase] Не удалось загрузить обложку:', upErr);
            toast('Не удалось загрузить обложку', 'Проверь соединение с Supabase и попробуй ещё раз.', 'error', 6000);
            return;
          }
          if (uploaded) payload.cover_url = uploaded.slice(0, 500);
        }

        if (editingId) {
          const { data, error } = await sb.from('games').update(payload).eq('id', editingId).select().single();
          if (error) throw error;
          const game = fromDbGame(data);
          serverGames = serverGames.map((g) => (g.id === game.id ? game : g));
          exitEditMode();
          Catalog.refresh();
          toast('Игра обновлена', '«' + game.title + '» — изменения уже видны в каталоге.');
        } else {
          const { data, error } = await sb.from('games').insert(payload).select().single();
          if (error) throw error;
          const game = fromDbGame(data);
          serverGames = [game].concat(serverGames.filter((g) => g.id !== game.id));
          Catalog.refresh();
          gameForm.reset();
          clearFormErrors(gameForm);
          hideCoverPreview();
          toast('Игра сохранена', '«' + game.title + '» уже в каталоге и видна всем посетителям.');
        }
      } catch (err) {
        console.error('[Supabase] Не удалось сохранить игру:', err);
        toast('Не удалось сохранить игру', 'Проверь права администратора и соединение с Supabase.', 'error', 6000);
      } finally {
        saveBtn.disabled = false;
        saveBtn.removeAttribute('aria-busy');
      }
    }

    function init() {
      if (!modal) return;

      if (openBtn) openBtn.addEventListener('click', openModal);
      if (loginForm) loginForm.addEventListener('submit', handleLogin);
      if (logoutBtn) logoutBtn.addEventListener('click', handleLogout);

      if (tabGame) tabGame.addEventListener('click', () => selectTab('game'));
      if (tabInbox) tabInbox.addEventListener('click', () => selectTab('inbox'));
      if (inboxRefresh) inboxRefresh.addEventListener('click', () => loadSubmissions());

      if (inboxList) {
        inboxList.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-delete-submission]');
          if (btn) deleteSubmission(btn.dataset.deleteSubmission, btn);
        });
      }

      if (gameForm) {
        gameValidate = makeValidator(gameForm, [
          { el: agTitle, test: (v) => v.trim().length >= 2, msg: 'Напиши название игры — хотя бы 2 символа.' },
          { el: agGenre, test: (v) => v !== '', msg: 'Выбери жанр.' },
          { el: agDesc, test: (v) => v.trim().length >= 10, msg: 'Добавь описание — хотя бы 10 символов.' },
          { el: agIframe, test: isValidGameUrl, msg: 'Укажи ссылку https://… или путь вида games/моя-игра/index.html.' },
          { el: agCover, test: isValidCoverUrl, msg: 'Укажи ссылку https://… или путь к картинке в репозитории, например games/моя-игра/cover.png (либо загрузи файл кнопкой «Загрузить картинку»).' }
        ]);
        gameForm.addEventListener('submit', handleSaveGame);

        if (agCover) {
          agCover.addEventListener('input', () => {
            if (coverFile) {
              coverFile = null;
              if (agCoverFile) agCoverFile.value = '';
            }
            refreshCoverPreview();
          });
        }

        if (agCoverFile) {
          agCoverFile.addEventListener('change', () => {
            const f = (agCoverFile.files && agCoverFile.files[0]) || null;
            if (!f) {
              coverFile = null;
              refreshCoverPreview();
              return;
            }
            if (!/^image\//i.test(f.type)) {
              toast('Это не картинка', 'Выбери файл PNG, JPG, WEBP, GIF или SVG.', 'error');
              agCoverFile.value = '';
              coverFile = null;
              return;
            }
            if (f.size > COVER_MAX_FILE) {
              toast('Слишком большой файл', 'Максимальный размер картинки — 12 МБ.', 'error');
              agCoverFile.value = '';
              coverFile = null;
              return;
            }
            coverFile = f;
            if (agCover) agCover.value = '';
            refreshCoverPreview();
          });
        }

        if (agCoverClear) {
          agCoverClear.addEventListener('click', () => {
            coverFile = null;
            if (agCoverFile) agCoverFile.value = '';
            if (agCover) agCover.value = '';
            if (agCoverClear) agCoverClear.hidden = true;
            refreshCoverPreview();
          });
        }

        if (cancelEditBtn) cancelEditBtn.addEventListener('click', () => exitEditMode());
      }

      if (!sb) {
        if (loginError) {
          loginError.textContent = 'Библиотека Supabase не загрузилась. Проверь интернет-соединение и обнови страницу.';
          loginError.hidden = false;
        }
        return;
      }

      // Восстанавливаем сессию администратора после перезагрузки страницы
      sb.auth.getSession()
        .then(({ data }) => { applySession(data && data.session ? data.session : null); })
        .catch((err) => console.error('[Supabase] getSession:', err));

      sb.auth.onAuthStateChange((_event, session) => {
        const nextUser = (session && session.user) ? session.user : null;
        const changed = (nextUser && nextUser.id) !== (currentUser && currentUser.id);
        if (changed) applySession(session);
        else currentUser = nextUser;
      });
    }

    return { init, openModal, openEdit, loadSubmissions };
  })();

  /* ============================================================
     13. СТАРТ
     ============================================================ */
  function boot() {
    const yearEl = $('#year');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());

    Modals.init();
    Nav.init();
    HeroCanvas.init();
    Player.init();
    Catalog.init();
    Feedback.init();
    Admin.init();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
