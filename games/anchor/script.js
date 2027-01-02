/* ==========================================================================
   Оператор маяка: Азбука шторма
   Чистый JavaScript ES6+, Canvas 2D и процедурный звук Web Audio API.
   ========================================================================== */
(() => {
  'use strict';

  // -------------------------------------------------------------------------
  // Утилиты
  // -------------------------------------------------------------------------
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const rand = (a, b) => a + Math.random() * (b - a);
  const dist = (x1, y1, x2, y2) => Math.hypot(x2 - x1, y2 - y1);
  const mod = (v, m) => ((v % m) + m) % m;

  function normAngle(a) {
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return a;
  }

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const $ = (id) => document.getElementById(id);

  function setText(el, text) {
    if (el && el.textContent !== text) el.textContent = text;
  }

  function showFatal(message) {
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;inset:0;z-index:999;display:grid;place-items:center;padding:24px;background:#04090f;color:#ffd8cf;font:16px/1.5 Segoe UI,Arial,sans-serif;text-align:center';
    box.textContent = message;
    document.body.appendChild(box);
  }

  // -------------------------------------------------------------------------
  // Константы мира
  // -------------------------------------------------------------------------
  const WORLD = { w: 1600, h: 900 };
  const HOURS = 6;
  const HOUR_SECONDS = 27.5;
  const SHIFT_SECONDS = HOURS * HOUR_SECONDS;
  const WAIT_LIMIT = 42;
  const WIDE = { half: 0.43, range: 860, drain: 0.86 };
  const NARROW = { half: 0.125, range: 1520, drain: 2.8 };
  const LIGHTHOUSE = { x: 1265, y: 270 };
  const PORT = { x: 160, y: 720, dockX: 205, dockY: 720, gateX: 322, gateY: 722 };
  const DOT = 0.115;
  const DASH = DOT * 3;
  const GAP_INTRA = DOT;
  const GAP_LETTER = 0.36;
  const REPEAT_DELAY = 7.5;
  const DOT_MAX = 0.27;
  const INPUT_LETTER_GAP = 0.62;
  const INPUT_CHECK_DELAY = 2.15;

  const LAND = [
    [1015, -80], [1720, -80], [1720, 432], [1560, 440], [1492, 498], [1412, 470],
    [1342, 438], [1272, 452], [1198, 430], [1150, 388], [1092, 368], [1048, 300],
    [1086, 232], [1058, 162], [992, 112], [1002, 22]
  ];

  const SHORE_FOAM = [
    [1060, 250, 0.5], [1092, 360, 1.2], [1152, 408, 0.9], [1222, 438, 1.5],
    [1272, 450, 0.7], [1344, 438, 1.3], [1402, 466, 0.6], [1480, 490, 1.1],
    [1555, 446, 0.8], [1600, 432, 1.4]
  ];

  const BREAKWATER_N = [[55, 632], [235, 630], [300, 660], [332, 684]];
  const BREAKWATER_S = [[55, 808], [215, 812], [282, 790]];

  const REEF_DEFS = [
    { name: 'Гребень', x: 390, y: 245, r: 80, seed: 11 },
    { name: 'Сердце рифа', x: 975, y: 405, r: 115, seed: 23 },
    { name: 'Клык', x: 575, y: 790, r: 72, seed: 37 },
    { name: 'Одинокий камень', x: 935, y: 155, r: 55, seed: 41 },
    { name: 'Чёрная банка', x: 245, y: 480, r: 62, seed: 53 },
    { name: 'Коса', x: 1145, y: 560, r: 82, seed: 67 },
    { name: 'Разбитый нос', x: 1375, y: 565, r: 68, seed: 71 },
    { name: 'Мель у ворот', x: 440, y: 820, r: 55, seed: 83 }
  ];

  const LANE_DEFS = [
    {
      id: 'north', title: 'северный вход',
      spawn: { x: 810, y: 55 },
      route: [[790, 245], [710, 410], [605, 545], [470, 635], [355, 720], [205, 720]],
      trapIndex: 1
    },
    {
      id: 'nw', title: 'северо-западный вход',
      spawn: { x: 75, y: 145 },
      route: [[190, 300], [385, 430], [470, 635], [355, 720], [205, 720]],
      trapIndex: 0
    },
    {
      id: 'se', title: 'юго-восточный вход',
      spawn: { x: 1550, y: 845 },
      route: [[1360, 770], [1160, 750], [960, 720], [820, 640], [605, 545], [470, 635], [355, 720], [205, 720]],
      trapIndex: 5
    }
  ];

  const BUOYS = [
    { x: 356, y: 720, c: '#6ee6d3' }, { x: 470, y: 635, c: '#6ee6d3' },
    { x: 605, y: 545, c: '#6ee6d3' }, { x: 710, y: 410, c: '#6ee6d3' },
    { x: 790, y: 245, c: '#6ee6d3' }, { x: 820, y: 640, c: '#6ee6d3' },
    { x: 960, y: 720, c: '#6ee6d3' }, { x: 1160, y: 750, c: '#6ee6d3' },
    { x: 1360, y: 770, c: '#6ee6d3' }, { x: 385, y: 430, c: '#6ee6d3' },
    { x: 190, y: 300, c: '#6ee6d3' }, { x: 330, y: 680, c: '#6ee6d3' },
    { x: 286, y: 786, c: '#ff7d67' }
  ];

  const CODE_WORDS = ['МАЯК', 'ПОРТ', 'КУРС', 'СВЕТ', 'МОРЕ', 'ЗАРЯ', 'РИФ'];
  const SHIP_NAMES = ['СИРЕНА', 'ПОЛЯРНИК', 'АЛЬБАТРОС', 'ЛАСТОЧКА', 'МЕРИДИАН', 'ФРЕГАТ', 'КОРСАР', 'БРИЗ', 'ШТИЛЬ', 'НЕПТУН', 'ГРЕБЕЦ', 'ЗАРЯ'];

  // -------------------------------------------------------------------------
  // Русская азбука Морзе
  // -------------------------------------------------------------------------
  const MORSE_TABLE = [
    ['А', '·—'], ['Б', '—···'], ['В', '·——'], ['Г', '——·'], ['Д', '—··'], ['Е', '·'],
    ['Ж', '···—'], ['З', '——··'], ['И', '··'], ['Й', '·———'], ['К', '—·—'], ['Л', '·—··'],
    ['М', '——'], ['Н', '—·'], ['О', '———'], ['П', '·——·'], ['Р', '·—·'], ['С', '···'],
    ['Т', '—'], ['У', '··—'], ['Ф', '··—·'], ['Х', '····'], ['Ц', '—·—·'], ['Ч', '———·'],
    ['Ш', '————'], ['Щ', '——·—'], ['Ъ', '——·——'], ['Ы', '—·——'], ['Ь', '—··—'], ['Э', '··—··'],
    ['Ю', '··——'], ['Я', '·—·—'],
    ['1', '·————'], ['2', '··———'], ['3', '···——'], ['4', '····—'], ['5', '·····'],
    ['6', '—····'], ['7', '——···'], ['8', '———··'], ['9', '————·'], ['0', '—————']
  ];
  const MORSE = Object.create(null);
  const MORSE_REVERSE = Object.create(null);
  MORSE_TABLE.forEach(([letter, pattern], index) => {
    MORSE[letter] = pattern;
    MORSE_REVERSE[pattern] = letter;
    MORSE_TABLE[index] = { letter, pattern, digit: index >= 32 };
  });

  function codeToMarks(code) {
    const marks = [];
    for (const ch of code) {
      const pattern = MORSE[ch];
      if (pattern) for (const mark of pattern) marks.push(mark);
    }
    return marks;
  }

  function decodeMarks(marks) {
    return MORSE_REVERSE[marks] || null;
  }

  // Разбор набранной посылки: буквы разделяются паузой, а на зачёт идёт
  // вся последовательность знаков целиком (паузы между буквами не важны).

  // -------------------------------------------------------------------------
  // DOM-ссылки
  // -------------------------------------------------------------------------
  const els = {};
  [
    'gameCanvas', 'topHud', 'bottomPanel', 'clockTime', 'clockFill', 'savedCount', 'repPips', 'repText',
    'pauseBtn', 'toast', 'energyGauge', 'energyValue', 'powerState', 'powerStateText', 'primeBtn',
    'primeLabel', 'primeHint', 'primeProgress', 'spotHold', 'spotState', 'scope', 'radioSender',
    'radioStatus', 'incomingTape', 'tapeWait', 'morseKey', 'inputMarks', 'inputDecoded', 'inputTimer',
    'checkCodeBtn', 'resetCodeBtn', 'morseGrid', 'startScreen', 'startBtn', 'pauseScreen', 'resumeBtn',
    'soundToggleBtn', 'soundToggleText', 'endScreen', 'endCard', 'endEyebrow', 'endTitle', 'endEpigraph',
    'endSaved', 'endWrecks', 'endAccuracy', 'endArrived', 'endDetail', 'restartBtn'
  ].forEach((id) => { els[id] = $(id); });

  const canvas = els.gameCanvas;
  if (!canvas) { showFatal('Не удалось найти игровую сцену. Обновите страницу.'); return; }
  const ctx = canvas.getContext('2d');
  if (!ctx) { showFatal('Ваш браузер не поддерживает Canvas 2D. Игра не может отрисовать сцену.'); return; }

  const lightCanvas = document.createElement('canvas');
  const lctx = lightCanvas.getContext('2d');
  if (!lctx) { showFatal('Ваш браузер не поддерживает необходимые режимы Canvas 2D.'); return; }

  // -------------------------------------------------------------------------
  // Процедурные данные
  // -------------------------------------------------------------------------
  function makeReef(def, index) {
    const rng = mulberry32(def.seed * 7919 + 13);
    const count = 15;
    const poly = [];
    const inner = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * TAU + (rng() - 0.5) * 0.13;
      const rr = def.r * (0.88 + rng() * 0.22);
      poly.push({ x: def.x + Math.cos(a) * rr, y: def.y + Math.sin(a) * rr });
      const ri = def.r * (0.5 + rng() * 0.17);
      inner.push({ x: def.x + Math.cos(a) * ri, y: def.y + Math.sin(a) * ri });
    }
    const foam = [];
    for (let i = 0; i < 9; i++) {
      foam.push({ a: (i / 9) * TAU + rng() * 0.6, len: 0.14 + rng() * 0.24, speed: 0.7 + rng() * 0.9, phase: rng() * TAU, gap: 1.14 + rng() * 0.13 });
    }
    const pebbles = [];
    for (let i = 0; i < 3; i++) {
      const a = rng() * TAU;
      const d = def.r * (0.62 + rng() * 0.5);
      pebbles.push({ x: def.x + Math.cos(a) * d, y: def.y + Math.sin(a) * d, r: 8 + rng() * 14, a });
    }
    return { ...def, index, poly, inner, foam, pebbles, collR: def.r * 0.86, seedVal: def.seed };
  }

  const reefs = REEF_DEFS.map(makeReef);

  function makeLane(def, index) {
    const pts = [{ x: def.spawn.x, y: def.spawn.y }, ...def.route.map(([x, y]) => ({ x, y }))];
    let length = 0;
    const segments = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const len = dist(a.x, a.y, b.x, b.y);
      segments.push({ a, b, len, start: length, angle: Math.atan2(b.y - a.y, b.x - a.x) });
      length += len;
    }
    return { ...def, index, points: pts, segments, length, trap: reefs[def.trapIndex] };
  }
  const lanes = LANE_DEFS.map(makeLane);

  function sampleLaneAt(lane, d) {
    const dd = mod(d, lane.length);
    for (const seg of lane.segments) {
      if (dd <= seg.start + seg.len) {
        const k = (dd - seg.start) / seg.len;
        return { x: lerp(seg.a.x, seg.b.x, k), y: lerp(seg.a.y, seg.b.y, k), heading: seg.angle };
      }
    }
    const last = lane.segments[lane.segments.length - 1];
    return { x: last.b.x, y: last.b.y, heading: last.angle };
  }

  // Вейвлеты и блики на воде
  const waveRng = mulberry32(90210);
  const WAVELETS = [];
  for (let i = 0; i < 230; i++) {
    WAVELETS.push({
      x: waveRng() * (WORLD.w + 180) - 90, y: waveRng() * (WORLD.h + 80) - 40,
      len: 14 + waveRng() * 58, speed: 5 + waveRng() * 17, amp: 1.2 + waveRng() * 3.2,
      phase: waveRng() * TAU, rate: 0.5 + waveRng() * 0.9, alpha: 0.05 + waveRng() * 0.11,
      width: 0.8 + waveRng() * 1.1
    });
  }
  const SWELLS = [];
  for (let i = 0; i < 16; i++) {
    SWELLS.push({ y: waveRng() * WORLD.h, len: 180 + waveRng() * 360, speed: 3 + waveRng() * 7, phase: waveRng() * TAU, alpha: 0.035 + waveRng() * 0.04 });
  }

  // -------------------------------------------------------------------------
  // Звуковой движок (Web Audio API, всё синтезируется процедурно)
  // -------------------------------------------------------------------------
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.ready = false;
      this.failed = false;
      this.muted = false;
      this.sceneMode = 'menu';
      this.whiteBuffer = null;
      this.brownBuffer = null;
    }

    _noiseBuffer(seconds, kind) {
      const c = this.ctx;
      const len = Math.max(1, Math.floor(c.sampleRate * seconds));
      const buf = c.createBuffer(1, len, c.sampleRate);
      const data = buf.getChannelData(0);
      if (kind === 'brown') {
        let last = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          last = (last + 0.02 * white) / 1.02;
          data[i] = last * 3.4;
        }
      } else {
        for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      }
      return buf;
    }

    init() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
        return this.ctx;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { this.failed = true; return null; }
      try {
        const c = new AC();
        this.ctx = c;

        const master = c.createGain();
        master.gain.value = this.muted ? 0 : 0.85;
        const scene = c.createGain();
        scene.gain.value = 0.75;
        master.connect(scene);
        scene.connect(c.destination);
        this.master = master;
        this.scene = scene;

        this.whiteBuffer = this._noiseBuffer(2.4, 'white');
        this.brownBuffer = this._noiseBuffer(2.8, 'brown');

        // Ветер: полосовой шум с медленной модуляцией
        const windSrc = c.createBufferSource();
        windSrc.buffer = this.whiteBuffer; windSrc.loop = true;
        const windFilter = c.createBiquadFilter();
        windFilter.type = 'bandpass'; windFilter.frequency.value = 430; windFilter.Q.value = 0.55;
        const windGain = c.createGain(); windGain.gain.value = 0.1;
        windSrc.connect(windFilter); windFilter.connect(windGain); windGain.connect(this.master);
        windSrc.start();
        const lfoWind = c.createOscillator(); lfoWind.frequency.value = 0.075;
        const lfoWindGain = c.createGain(); lfoWindGain.gain.value = 0.045;
        lfoWind.connect(lfoWindGain); lfoWindGain.connect(windGain.gain); lfoWind.start();
        const lfoWind2 = c.createOscillator(); lfoWind2.frequency.value = 0.12;
        const lfoWind2Gain = c.createGain(); lfoWind2Gain.gain.value = 170;
        lfoWind2.connect(lfoWind2Gain); lfoWind2Gain.connect(windFilter.frequency); lfoWind2.start();

        // Волны: низкочастотный рокот с приливом
        const waveSrc = c.createBufferSource();
        waveSrc.buffer = this.brownBuffer; waveSrc.loop = true;
        const waveFilter = c.createBiquadFilter();
        waveFilter.type = 'lowpass'; waveFilter.frequency.value = 520; waveFilter.Q.value = 0.3;
        const waveGain = c.createGain(); waveGain.gain.value = 0.11;
        waveSrc.connect(waveFilter); waveFilter.connect(waveGain); waveGain.connect(this.master);
        waveSrc.start();
        const lfoWave = c.createOscillator(); lfoWave.frequency.value = 0.085;
        const lfoWaveGain = c.createGain(); lfoWaveGain.gain.value = 0.06;
        lfoWave.connect(lfoWaveGain); lfoWaveGain.connect(waveGain.gain); lfoWave.start();
        const lfoWave2 = c.createOscillator(); lfoWave2.frequency.value = 0.055;
        const lfoWave2Gain = c.createGain(); lfoWave2Gain.gain.value = 210;
        lfoWave2.connect(lfoWave2Gain); lfoWave2Gain.connect(waveFilter.frequency); lfoWave2.start();

        // Генератор: низкий гул и обертоны
        const genGain = c.createGain(); genGain.gain.value = 0;
        genGain.connect(this.master);
        const genLow = c.createBiquadFilter(); genLow.type = 'lowpass'; genLow.frequency.value = 180; genLow.Q.value = 0.7;
        genLow.connect(genGain);
        const genOsc = c.createOscillator(); genOsc.type = 'sawtooth'; genOsc.frequency.value = 48;
        genOsc.connect(genLow); genOsc.start();
        const genOsc2 = c.createOscillator(); genOsc2.type = 'triangle'; genOsc2.frequency.value = 96.4;
        const genOsc2Gain = c.createGain(); genOsc2Gain.gain.value = 0.22;
        genOsc2.connect(genOsc2Gain); genOsc2Gain.connect(genGain); genOsc2.start();
        const throb = c.createOscillator(); throb.frequency.value = 2.7;
        const throbGain = c.createGain(); throbGain.gain.value = 30;
        throb.connect(throbGain); throbGain.connect(genLow.frequency); throb.start();
        this.genGain = genGain;

        // Тон радиоприёмника
        const radioOsc = c.createOscillator(); radioOsc.type = 'sine'; radioOsc.frequency.value = 740;
        const radioGain = c.createGain(); radioGain.gain.value = 0;
        radioOsc.connect(radioGain); radioGain.connect(this.master); radioOsc.start();
        this.radioGain = radioGain;

        // Тон телеграфного ключа (сайд-тон)
        const keyOsc = c.createOscillator(); keyOsc.type = 'triangle'; keyOsc.frequency.value = 560;
        const keyGain = c.createGain(); keyGain.gain.value = 0;
        keyOsc.connect(keyGain); keyGain.connect(this.master); keyOsc.start();
        this.keyGain = keyGain;

        this.ready = true;
        this.scene.gain.value = this.sceneMode === 'paused' ? 0.3 : this.sceneMode === 'menu' ? 0.72 : this.sceneMode === 'ended' ? 0.62 : 1;
        if (c.state === 'suspended') c.resume().catch(() => {});
        return c;
      } catch (err) {
        console.warn('Web Audio недоступен:', err);
        this.ctx = null; this.ready = false; this.failed = true;
        return null;
      }
    }

    _ramp(param, value, tc = 0.12) {
      if (!this.ready) return;
      const t = this.ctx.currentTime;
      try { param.cancelScheduledValues(t); param.setTargetAtTime(value, t, tc); } catch (err) { /* безопасно игнорируем */ }
    }

    setScene(mode) {
      this.sceneMode = mode;
      if (!this.ready) return;
      const value = mode === 'paused' ? 0.3 : mode === 'menu' ? 0.72 : mode === 'ended' ? 0.62 : 1;
      try { this.scene.gain.setTargetAtTime(value, this.ctx.currentTime, 0.2); } catch (err) { /* ... */ }
    }

    setMuted(muted) {
      this.muted = !!muted;
      if (!this.ready) return;
      try { this.master.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.08); } catch (err) { /* ... */ }
    }

    setGenerator(on) { if (this.ready) this._ramp(this.genGain.gain, on ? 0.058 : 0, 0.22); }
    setRadioTone(on) { if (this.ready) this._ramp(this.radioGain.gain, on ? 0.1 : 0, 0.008); }
    setKeyTone(on) { if (this.ready) this._ramp(this.keyGain.gain, on ? 0.075 : 0, 0.008); }

    _click(vol = 0.06, freq = 1500) {
      if (!this.ready) return;
      try {
        const c = this.ctx, t = c.currentTime;
        const src = c.createBufferSource(); src.buffer = this.whiteBuffer;
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.2;
        const g = c.createGain();
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.035);
        src.connect(f); f.connect(g); g.connect(this.master);
        src.start(t, Math.random() * 1.5, 0.06);
      } catch (err) { /* ... */ }
    }

    _beep(freq, dur, type = 'sine', vol = 0.09, when = 0, slideTo = null) {
      if (!this.ready) return;
      try {
        const c = this.ctx, t = c.currentTime + Math.max(0, when);
        const osc = c.createOscillator(), g = c.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(20, freq), t);
        if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
        const attack = Math.min(0.025, dur * 0.2);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g); g.connect(this.master);
        osc.start(t); osc.stop(t + dur + 0.05);
      } catch (err) { /* ... */ }
    }

    keyDown(active) {
      this._click(0.075, 1450);
      if (active) this.setKeyTone(true);
    }

    keyUp(active) {
      this._click(0.055, 1050);
      this.setKeyTone(false);
    }

    horn(dur = 1.15, base = 92, vol = 0.15) {
      if (!this.ready) return;
      try {
        const c = this.ctx, t = c.currentTime;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.16);
        g.gain.setValueAtTime(vol, t + dur * 0.62);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 620; lp.Q.value = 0.8;
        lp.connect(g); g.connect(this.master);
        [[base, 5, 0.55, 'sawtooth'], [base * 1.498, -4, 0.28, 'sawtooth'], [base * 2.005, 3, 0.12, 'triangle']].forEach(([f, det, lvl, type]) => {
          const o = c.createOscillator(), og = c.createGain();
          o.type = type; o.frequency.value = f; o.detune.value = det; og.gain.value = lvl;
          o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 0.1);
        });
      } catch (err) { /* ... */ }
    }

    accept() {
      [659.25, 880, 1318.5].forEach((f, i) => this._beep(f, 0.32, 'sine', 0.085, i * 0.1));
      this._click(0.04, 2200);
    }

    arrival() {
      [523.25, 659.25].forEach((f, i) => this._beep(f, 0.48, 'sine', 0.06, i * 0.14));
    }

    error() { this._beep(155, 0.26, 'square', 0.055, 0, 112); this._click(0.06, 320); }
    lowBeep() { this._beep(880, 0.11, 'sine', 0.042); }
    blackoutAlarm() { this._beep(330, 0.3, 'sawtooth', 0.055, 0, 250); this._beep(250, 0.32, 'sawtooth', 0.05, 0.35, 188); }
    pump() { this._click(0.05, 220); this._beep(92, 0.13, 'sine', 0.075, 0, 68); }

    powerUp() {
      this._click(0.08, 1200);
      this._beep(80, 0.52, 'sawtooth', 0.075, 0, 165);
      [392, 523.25].forEach((f, i) => this._beep(f, 0.34, 'sine', 0.05, 0.46 + i * 0.12));
    }

    thunder(delay = 0.8) {
      if (!this.ready) return;
      try {
        const c = this.ctx, t = c.currentTime + Math.max(0, delay);
        const src = c.createBufferSource(); src.buffer = this.brownBuffer; src.loop = true;
        const lp = c.createBiquadFilter(); lp.type = 'lowpass';
        lp.frequency.setValueAtTime(260, t);
        lp.frequency.exponentialRampToValueAtTime(70, t + 1.7);
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.5, t + 0.08);
        g.gain.exponentialRampToValueAtTime(0.17, t + 0.55);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.5);
        src.connect(lp); lp.connect(g); g.connect(this.master);
        src.start(t, Math.random() * 1.2, 2.7);
      } catch (err) { /* ... */ }
    }

    wreck() {
      this._beep(74, 1.25, 'sine', 0.3, 0, 32);
      this._beep(190, 0.6, 'sawtooth', 0.06, 0, 58);
      this._beep(520, 0.5, 'triangle', 0.06, 0.04, 240);
      if (!this.ready) return;
      try {
        const c = this.ctx, t = c.currentTime;
        const src = c.createBufferSource(); src.buffer = this.brownBuffer;
        const bp = c.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.value = 520;
        const g = c.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.42, t + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
        src.connect(bp); bp.connect(g); g.connect(this.master);
        src.start(t, Math.random(), 1.1);
      } catch (err) { /* ... */ }
    }

    victory() {
      [392, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => this._beep(f, 1.0, 'sine', 0.085, i * 0.16));
      this._beep(196, 1.9, 'triangle', 0.065, 0);
      this.horn(1.8, 98, 0.09);
    }

    defeat() {
      [220, 185, 146.83, 110].forEach((f, i) => this._beep(f, 1.1, 'sine', 0.095, i * 0.22));
      this._beep(55, 2.3, 'sawtooth', 0.075, 0, 40);
    }
  }

  const audio = new AudioEngine();

  // -------------------------------------------------------------------------
  // Состояние игры и представления
  // -------------------------------------------------------------------------
  const game = {
    state: 'menu',
    shiftTime: 0,
    energy: 86,
    displayEnergy: 86,
    blackout: false,
    startup: 0,
    stats: { escorted: 0, arrived: 0, wrecks: 0, attempts: 0, correct: 0 },
    ships: [], wrecks: [], particles: [], impacts: [],
    spawnTimer: 4.2, shipSeq: 0, lastLane: -1,
    pendingEnd: null,
    visTime: 0, dawn: 0, shake: 0, damageFlash: 0, acceptFlash: 0,
    lowEnergyBeep: 0, alarmTimer: 0,
    pumpHeld: false, pumpHoldTick: 0, pumpCooldown: 0,
    beam: { angle: 2.3, target: 2.3, flags: { pointer: false, key: false, button: false } },
    pointer: { active: false, x: 0, y: 0, sx: 0, sy: 0 },
    lightning: { t: 999, next: 3.2, bolt: [], branches: [] },
    pointerHeld: false
  };

  const radio = {
    ship: null, events: [], total: 0, time: 0, tokenIdx: 0,
    playing: false, completed: false, toneActive: false, lastTone: false,
    repeatIn: 0, received: [], inputLock: 0, mode: 'idle', clearInputOnReplay: false
  };

  const input = {
    marks: [], letters: [], keyDown: false, active: false, downTime: 0, lastUp: 0, timer: 0
  };

  const keys = { left: false, right: false };

  const scopeState = { phase: 0, samples: new Array(140).fill(0) };

  const view = {
    W: window.innerWidth, H: window.innerHeight, dpr: 1,
    stage: { x: 0, y: 0, w: window.innerWidth, h: window.innerHeight, scale: 1, ox: 0, oy: 0 }
  };

  const inst = {
    gauge: { canvas: els.energyGauge, ctx: els.energyGauge ? els.energyGauge.getContext('2d') : null, w: 152, h: 142 },
    scope: { canvas: els.scope, ctx: els.scope ? els.scope.getContext('2d') : null, w: 400, h: 68 }
  };

  let fogTiles = [];
  let fogPatterns = [];
  let rain = [];
  let ripples = [];
  let rippleTimer = 0;
  let toastTimeout = 0;

  const uiCache = Object.create(null);

  // GEOMETRY_HELPERS

  // -------------------------------------------------------------------------
  // Геометрия сцены и адаптивная раскладка
  // -------------------------------------------------------------------------
  const LAND_POLY = LAND.map(([x, y]) => ({ x, y }));
  const LAND_C = { x: 1335, y: 185 };
  const LAND_INNER_1 = LAND_POLY.map((p) => ({ x: LAND_C.x + (p.x - LAND_C.x) * 0.84, y: LAND_C.y + (p.y - LAND_C.y) * 0.84 }));
  const LAND_INNER_2 = LAND_POLY.map((p) => ({ x: LAND_C.x + (p.x - LAND_C.x) * 0.66, y: LAND_C.y + (p.y - LAND_C.y) * 0.66 }));
  const LAND_INNER_3 = LAND_POLY.map((p) => ({ x: LAND_C.x + (p.x - LAND_C.x) * 0.46, y: LAND_C.y + (p.y - LAND_C.y) * 0.46 }));

  function pointInPoly(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x, yi = poly[i].y, xj = poly[j].x, yj = poly[j].y;
      const hit = ((yi > y) !== (yj > y)) && (x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-9) + xi);
      if (hit) inside = !inside;
    }
    return inside;
  }

  const TREES = [];
  (() => {
    const rng = mulberry32(4242);
    let guard = 0;
    while (TREES.length < 64 && guard++ < 800) {
      const x = 1070 + rng() * 560;
      const y = -20 + rng() * 430;
      if (!pointInPoly(x, y, LAND_INNER_1)) continue;
      if (dist(x, y, LIGHTHOUSE.x, LIGHTHOUSE.y) < 96) continue;
      if (dist(x, y, 1350, 214) < 62) continue;
      if (Math.abs(x - 1290) < 36 && y > 250 && y < 360) continue;
      TREES.push({ x, y, r: 5 + rng() * 6, tone: rng() });
    }
  })();

  function computeStage() {
    const W = view.W, H = view.H;
    let top = 0, bottom = H;
    if (game.state !== 'menu') {
      top = els.topHud ? els.topHud.offsetHeight : 0;
      const panelH = els.bottomPanel ? els.bottomPanel.offsetHeight : 0;
      bottom = H - panelH;
      if (bottom - top < 140) bottom = Math.min(H, top + 180);
    }
    // Высота видимой панели нужна CSS, чтобы всплывающие сообщения
    // располагались над приборами, а не поверх кораблей в верхней части сцены.
    const panelVisible = game.state === 'menu' ? 0 : Math.max(0, H - bottom);
    document.documentElement.style.setProperty('--panel-visible-h', Math.round(panelVisible) + 'px');
    const w = W, h = Math.max(1, bottom - top);
    // Вписываем всю акваторию целиком: порт, маяк, все рифы и подходы судов
    // должны оставаться в кадре при любом соотношении сторон окна.
    // Свободные поля по краям заполняет процедурное море.
    const scale = Math.min(w / WORLD.w, h / WORLD.h);
    view.stage = {
      x: 0, y: top, w, h, scale,
      ox: (w - WORLD.w * scale) / 2,
      oy: top + (h - WORLD.h * scale) / 2
    };
  }

  function w2s(x, y) {
    const s = view.stage;
    return { x: s.ox + x * s.scale, y: s.oy + y * s.scale };
  }

  function s2w(x, y) {
    const s = view.stage;
    return { x: (x - s.ox) / s.scale, y: (y - s.oy) / s.scale };
  }

  function resizeInstruments() {
    [[inst.gauge], [inst.scope]].forEach(([item]) => {
      if (!item.canvas) return;
      const rect = item.canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      const pw = Math.round(w * view.dpr), ph = Math.round(h * view.dpr);
      if (item.canvas.width !== pw) item.canvas.width = pw;
      if (item.canvas.height !== ph) item.canvas.height = ph;
      item.w = w; item.h = h;
    });
  }

  function buildRain() {
    const count = clamp(Math.round((view.W * view.H) / 8200), 85, 250);
    rain = [];
    for (let i = 0; i < count; i++) {
      rain.push({
        x: Math.random() * (view.W + 120), y: Math.random() * view.H,
        len: 9 + Math.random() * 16, speed: 820 + Math.random() * 680,
        alpha: 0.07 + Math.random() * 0.2, width: Math.random() < 0.2 ? 1.4 : 1
      });
    }
  }

  function makeFogTile(size, seed) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const x = c.getContext('2d');
    if (!x) return c;
    const rng = mulberry32(seed);
    for (let i = 0; i < 36; i++) {
      const px = rng() * size, py = rng() * size;
      const r = size * (0.1 + rng() * 0.2);
      const a = 0.09 + rng() * 0.1;
      for (const [dx, dy] of [[0, 0], [size, 0], [-size, 0], [0, size], [0, -size]]) {
        const g = x.createRadialGradient(px + dx, py + dy, 0, px + dx, py + dy, r);
        g.addColorStop(0, 'rgba(166,194,216,' + a.toFixed(3) + ')');
        g.addColorStop(0.55, 'rgba(142,172,198,' + (a * 0.45).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(126,156,182,0)');
        x.fillStyle = g;
        x.fillRect(px + dx - r, py + dy - r, r * 2, r * 2);
      }
    }
    return c;
  }

  function resizeAll() {
    view.W = Math.max(320, window.innerWidth);
    view.H = Math.max(360, window.innerHeight);
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(view.W * view.dpr), ph = Math.round(view.H * view.dpr);
    if (canvas.width !== pw || canvas.height !== ph) {
      canvas.width = pw; canvas.height = ph;
      lightCanvas.width = pw; lightCanvas.height = ph;
    }
    computeStage();
    buildRain();
    resizeInstruments();
  }

  // -------------------------------------------------------------------------
  // Общие помощники рисования
  // -------------------------------------------------------------------------
  function tracePoly(c, pts) {
    c.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) c.moveTo(pts[i].x, pts[i].y); else c.lineTo(pts[i].x, pts[i].y);
    }
    c.closePath();
  }

  function polyline(c, pts) {
    c.beginPath();
    pts.forEach((p, i) => { if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); });
  }

  function roundRectPath(c, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + rr, y);
    c.arcTo(x + w, y, x + w, y + h, rr);
    c.arcTo(x + w, y + h, x, y + h, rr);
    c.arcTo(x, y + h, x, y, rr);
    c.arcTo(x, y, x + w, y, rr);
    c.closePath();
  }

  function currentBeam() {
    return (game.beam.flags.pointer || game.beam.flags.key || game.beam.flags.button) ? NARROW : WIDE;
  }

  function beamLitFactor() {
    if (game.blackout) return 0;
    if (game.state === 'menu') return 1;
    const low = clamp(game.energy / 20, 0, 1);
    const flicker = game.energy < 14 ? 0.72 + 0.28 * Math.sin(game.visTime * 23) * Math.sin(game.visTime * 7.3) : 1;
    return (0.6 + 0.4 * low) * flicker;
  }

  function beamFactorAt(wx, wy) {
    const lit = beamLitFactor();
    if (lit <= 0) return 0;
    const b = currentBeam();
    const dx = wx - LIGHTHOUSE.x, dy = wy - LIGHTHOUSE.y;
    const d = Math.hypot(dx, dy);
    if (d > b.range * 1.04) return 0;
    const da = Math.abs(normAngle(Math.atan2(dy, dx) - game.beam.angle));
    if (da > b.half + 0.03) return 0;
    const edge = clamp((b.half + 0.03 - da) / 0.07, 0, 1);
    const far = d > b.range * 0.86 ? clamp((b.range * 1.04 - d) / (b.range * 0.18), 0, 1) : 1;
    const near = clamp(d / 45, 0, 1);
    return edge * far * near * lit;
  }

  // -------------------------------------------------------------------------
  // Отрисовка мира: море, фарватер, порт, рифы, мыс и маяк
  // -------------------------------------------------------------------------
  function drawSea(c, t) {
    const g = c.createLinearGradient(-200, -150, WORLD.w + 200, WORLD.h + 150);
    g.addColorStop(0, '#0a2233');
    g.addColorStop(0.45, '#0b2637');
    g.addColorStop(1, '#051522');
    c.fillStyle = g;
    c.fillRect(-500, -400, WORLD.w + 1000, WORLD.h + 800);

    const halo = c.createRadialGradient(690, 470, 60, 690, 470, 660);
    halo.addColorStop(0, 'rgba(42,96,112,0.14)');
    halo.addColorStop(1, 'rgba(8,24,36,0)');
    c.fillStyle = halo;
    c.fillRect(-200, -200, WORLD.w + 400, WORLD.h + 400);

    // Длинные валы
    c.lineCap = 'round';
    for (const s of SWELLS) {
      const x = mod(t * s.speed + s.phase * 90, WORLD.w + s.len + 300) - s.len - 150;
      const y = s.y + Math.sin(t * 0.16 + s.phase) * 6;
      c.beginPath();
      c.moveTo(x, y);
      c.bezierCurveTo(x + s.len * 0.3, y - 9, x + s.len * 0.62, y + 8, x + s.len, y - 1);
      c.strokeStyle = 'rgba(116,165,190,' + s.alpha.toFixed(3) + ')';
      c.lineWidth = 1.8;
      c.stroke();
    }

    // Короткие вейвлеты
    for (const w of WAVELETS) {
      const x = mod(w.x + w.speed * t, WORLD.w + 180) - 90;
      const y = w.y + Math.sin(t * 0.35 + w.phase) * 3;
      const a = w.alpha * (0.55 + 0.45 * Math.sin(t * w.rate + w.phase));
      if (a <= 0.006) continue;
      c.beginPath();
      c.moveTo(x - w.len / 2, y);
      c.quadraticCurveTo(x, y - w.amp, x + w.len / 2, y + w.amp * 0.2);
      c.strokeStyle = 'rgba(160,204,224,' + a.toFixed(3) + ')';
      c.lineWidth = w.width;
      c.stroke();
    }
  }

  function drawFairway(c, t) {
    c.save();
    c.lineJoin = 'round';
    c.lineCap = 'round';

    for (const lane of lanes) {
      polyline(c, lane.points);
      c.strokeStyle = 'rgba(76,190,170,0.06)';
      c.lineWidth = 46;
      c.setLineDash([]);
      c.stroke();

      polyline(c, lane.points);
      c.strokeStyle = 'rgba(126,226,204,0.2)';
      c.lineWidth = 1.5;
      c.setLineDash([4, 15]);
      c.lineDashOffset = -t * 20;
      c.stroke();
    }
    c.setLineDash([]);

    c.save();
    c.translate(652, 476);
    c.rotate(-0.92);
    c.font = '700 11px Consolas, "Courier New", monospace';
    c.textAlign = 'center';
    c.fillStyle = 'rgba(130,222,202,0.34)';
    c.fillText('Б Е З О П А С Н Ы Й   Ф А Р В А Т Е Р', 0, 0);
    c.restore();

    // Буи ограждения
    BUOYS.forEach((b, i) => {
      c.save();
      c.translate(b.x, b.y);
      const pulse = 0.5 + 0.5 * Math.sin(t * 1.8 + i * 1.3);
      c.beginPath(); c.arc(0, 0, 8 + pulse * 3, 0, TAU);
      c.strokeStyle = b.c === '#6ee6d3' ? 'rgba(110,230,211,0.14)' : 'rgba(255,125,103,0.14)';
      c.lineWidth = 1.2; c.stroke();
      c.beginPath(); c.arc(0, 0, 5.2, 0, TAU);
      c.fillStyle = '#0b1a22'; c.fill();
      c.strokeStyle = b.c; c.lineWidth = 1.6; c.stroke();
      c.beginPath(); c.arc(0, -2.2, 2.3, 0, TAU);
      c.fillStyle = b.c; c.fill();
      c.restore();
    });
    c.restore();
  }

  function drawStonePier(c, pts, width) {
    c.save();
    c.lineJoin = 'round'; c.lineCap = 'round';
    polyline(c, pts);
    c.strokeStyle = '#111a21'; c.lineWidth = width + 7; c.stroke();
    polyline(c, pts);
    c.strokeStyle = '#2b3943'; c.lineWidth = width; c.stroke();
    polyline(c, pts);
    c.strokeStyle = 'rgba(96,118,130,0.55)'; c.lineWidth = Math.max(2, width * 0.22); c.stroke();

    // Каменные швы
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const len = dist(a.x, a.y, b.x, b.y);
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const n = Math.max(2, Math.floor(len / 26));
      c.strokeStyle = 'rgba(8,14,19,0.5)';
      c.lineWidth = 1.2;
      for (let k = 1; k < n; k++) {
        const kk = k / n;
        const px = lerp(a.x, b.x, kk), py = lerp(a.y, b.y, kk);
        const nx = Math.cos(ang + Math.PI / 2) * width * 0.46;
        const ny = Math.sin(ang + Math.PI / 2) * width * 0.46;
        c.beginPath(); c.moveTo(px - nx, py - ny); c.lineTo(px + nx, py + ny); c.stroke();
      }
    }
    c.restore();
  }

  function drawPort(c, t) {
    // Бассейн гавани
    const bg = c.createRadialGradient(PORT.x, PORT.y, 8, PORT.x, PORT.y, 104);
    bg.addColorStop(0, '#0d3542');
    bg.addColorStop(0.72, '#082533');
    bg.addColorStop(1, 'rgba(5,20,29,0.35)');
    c.beginPath(); c.ellipse(PORT.x, PORT.y, 98, 82, 0, 0, TAU);
    c.fillStyle = bg; c.fill();
    c.strokeStyle = 'rgba(120,210,198,0.24)'; c.lineWidth = 1.6; c.stroke();

    c.save();
    c.setLineDash([6, 10]);
    c.lineDashOffset = t * 8;
    c.beginPath(); c.ellipse(PORT.x, PORT.y, 86, 70, 0, 0, TAU);
    c.strokeStyle = 'rgba(120,220,205,0.16)'; c.lineWidth = 1; c.stroke();
    c.restore();

    // Зелёное свечение ворот
    const gate = c.createRadialGradient(PORT.gateX, PORT.gateY, 0, PORT.gateX, PORT.gateY, 155);
    gate.addColorStop(0, 'rgba(94,226,198,0.17)');
    gate.addColorStop(0.5, 'rgba(68,180,166,0.07)');
    gate.addColorStop(1, 'rgba(60,160,150,0)');
    c.fillStyle = gate;
    c.beginPath(); c.arc(PORT.gateX, PORT.gateY, 155, 0, TAU); c.fill();

    // Волноломы
    drawStonePier(c, BREAKWATER_N.map(([x, y]) => ({ x, y })), 15);
    drawStonePier(c, BREAKWATER_S.map(([x, y]) => ({ x, y })), 15);

    // Маячные огни на концах волноломов
    const lamps = [{ x: 332, y: 684, col: '#6ee6d3' }, { x: 286, y: 786, col: '#ff7d67' }];
    lamps.forEach((l, i) => {
      const p = 0.5 + 0.5 * Math.sin(t * 2.2 + i * Math.PI);
      c.beginPath(); c.arc(l.x, l.y, 3.6, 0, TAU);
      c.fillStyle = l.col; c.fill();
      c.beginPath(); c.arc(l.x, l.y, 9 + p * 4, 0, TAU);
      c.strokeStyle = (i === 0 ? 'rgba(110,230,211,' : 'rgba(255,125,103,') + (0.32 - p * 0.16).toFixed(2) + ')';
      c.lineWidth = 1.4; c.stroke();
      c.fillStyle = '#1b2a33';
      c.fillRect(l.x - 6, l.y - 12, 12, 6);
      c.strokeStyle = 'rgba(184,205,214,0.35)'; c.lineWidth = 1; c.strokeRect(l.x - 6, l.y - 12, 12, 6);
    });

    // Тёплые окна портовых построек
    c.fillStyle = 'rgba(255,205,130,0.75)';
    [[88, 682, 10, 7], [114, 734, 9, 6], [96, 754, 12, 7], [196, 654, 8, 6]].forEach(([x, y, w, h]) => {
      c.fillRect(x, y, w, h);
      c.fillStyle = 'rgba(255,205,130,0.75)';
    });

    c.save();
    c.font = '700 13px "Palatino Linotype", Georgia, serif';
    c.textAlign = 'center';
    c.fillStyle = 'rgba(176,228,216,0.58)';
    c.fillText('ПОРТ «СЕВЕРНЫЙ»', PORT.x - 2, 612);
    c.font = '600 9.5px Consolas, monospace';
    c.fillStyle = 'rgba(135,190,185,0.44)';
    c.fillText('БЕЗОПАСНАЯ ГАВАНЬ', PORT.x - 2, 627);
    c.restore();
  }

  function drawReefs(c, t) {
    for (const r of reefs) {
      const hit = game.ships.some((s) => s.state === 'awaiting' && s.trapReef === r);

      // Тень и основание
      c.save();
      c.translate(7, 9);
      tracePoly(c, r.poly);
      c.fillStyle = 'rgba(1,5,9,0.7)';
      c.fill();
      c.restore();

      const grad = c.createLinearGradient(r.x - r.r, r.y - r.r, r.x + r.r, r.y + r.r);
      grad.addColorStop(0, '#2a4549');
      grad.addColorStop(0.45, '#192e34');
      grad.addColorStop(1, '#0a171e');
      tracePoly(c, r.poly);
      c.fillStyle = grad; c.fill();
      c.strokeStyle = 'rgba(156,190,190,0.3)'; c.lineWidth = 1.5; c.stroke();

      // Внутренние уступы
      tracePoly(c, r.inner);
      c.fillStyle = 'rgba(45,68,68,0.58)'; c.fill();
      c.strokeStyle = 'rgba(186,210,200,0.16)'; c.lineWidth = 1.1; c.stroke();

      // Трещины
      c.strokeStyle = 'rgba(6,15,19,0.42)';
      c.lineWidth = 1.4;
      for (let i = 0; i < r.poly.length; i += 3) {
        const p = r.poly[i];
        c.beginPath(); c.moveTo(r.x, r.y);
        c.lineTo(lerp(r.x, p.x, 0.72), lerp(r.y, p.y, 0.72));
        c.stroke();
      }

      // Отдельные камни рядом
      for (const p of r.pebbles) {
        c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU);
        c.fillStyle = '#132328'; c.fill();
        c.strokeStyle = 'rgba(140,175,175,0.16)'; c.lineWidth = 1; c.stroke();
        c.beginPath(); c.arc(p.x - p.r * 0.2, p.y - p.r * 0.22, p.r * 0.45, 0, TAU);
        c.fillStyle = 'rgba(72,100,98,0.24)'; c.fill();
      }

      // Прибойная пена
      c.lineCap = 'round';
      for (const f of r.foam) {
        const ph = 0.5 + 0.5 * Math.sin(t * f.speed + f.phase);
        const rad = r.r * f.gap + 4 * Math.sin(t * 0.9 + f.phase);
        c.beginPath();
        c.arc(r.x, r.y, rad, f.a - f.len * 0.5, f.a + f.len * 0.5);
        c.strokeStyle = 'rgba(190,226,236,' + (0.07 + ph * 0.17).toFixed(3) + ')';
        c.lineWidth = 1.8;
        c.stroke();
      }

      const lit = beamFactorAt(r.x, r.y);
      if (lit > 0.12) {
        c.save();
        c.font = '700 10.5px Consolas, "Courier New", monospace';
        c.textAlign = 'center';
        c.fillStyle = 'rgba(242,222,184,' + (0.72 * lit).toFixed(3) + ')';
        c.fillText('РИФ «' + r.name.toUpperCase() + '»', r.x, r.y - r.r * 0.34);
        c.restore();
      }
      if (hit) {
        c.save();
        c.strokeStyle = 'rgba(255,118,96,0.34)';
        c.lineWidth = 1.3; c.setLineDash([3, 8]);
        c.beginPath(); c.arc(r.x, r.y, r.r + 13, 0, TAU); c.stroke();
        c.restore();
      }
    }
  }

  function drawShed(c, x, y, w, h, rot, t) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.fillStyle = 'rgba(0,0,0,0.35)';
    c.fillRect(-w / 2 + 5, -h / 2 + 6, w, h);
    const g = c.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, '#44565b'); g.addColorStop(0.5, '#2a3a40'); g.addColorStop(1, '#16242b');
    c.fillStyle = g; c.fillRect(-w / 2, -h / 2, w, h);
    c.strokeStyle = 'rgba(177,199,203,0.34)'; c.lineWidth = 1.2; c.strokeRect(-w / 2, -h / 2, w, h);
    c.beginPath(); c.moveTo(-w / 2, 0); c.lineTo(w / 2, 0); c.strokeStyle = 'rgba(8,15,19,0.45)'; c.lineWidth = 2; c.stroke();
    const glow = 0.65 + 0.25 * Math.sin(t * 2 + x);
    c.fillStyle = 'rgba(255,205,128,' + glow.toFixed(2) + ')';
    c.fillRect(-w * 0.18, h * 0.14, 7, 5);
    c.restore();
  }

  function drawLand(c, t) {
    // Тень берега
    c.save();
    c.translate(0, 12);
    tracePoly(c, LAND_POLY);
    c.fillStyle = 'rgba(1,5,9,0.42)';
    c.fill();
    c.restore();

    const g = c.createLinearGradient(1040, 0, 1680, 480);
    g.addColorStop(0, '#1c2e35'); g.addColorStop(0.48, '#14242b'); g.addColorStop(1, '#0a161d');
    tracePoly(c, LAND_POLY); c.fillStyle = g; c.fill();

    const layers = [
      [LAND_INNER_1, 'rgba(34,53,57,0.58)', 'rgba(140,174,178,0.2)'],
      [LAND_INNER_2, 'rgba(42,62,63,0.5)', 'rgba(152,183,182,0.15)'],
      [LAND_INNER_3, 'rgba(49,70,67,0.42)', 'rgba(165,192,185,0.12)']
    ];
    layers.forEach(([poly, fill, stroke], i) => {
      c.save();
      c.translate(i * 2, i * 1.5);
      tracePoly(c, poly); c.fillStyle = fill; c.fill();
      c.strokeStyle = stroke; c.lineWidth = 1.2 + i * 0.2; c.stroke();
      c.restore();
    });

    // Пятна мха и лишайника
    const moss = [[1120, 180, 38, 16], [1185, 90, 46, 20], [1430, 120, 58, 24], [1505, 300, 44, 19], [1210, 382, 28, 12], [1368, 340, 30, 14]];
    for (const [x, y, rx, ry] of moss) {
      c.beginPath(); c.ellipse(x, y, rx, ry, -0.3, 0, TAU);
      c.fillStyle = 'rgba(76,104,82,0.15)'; c.fill();
    }

    // Деревья (вид сверху)
    for (const tr of TREES) {
      const baseCol = tr.tone > 0.5 ? '18,40,38' : '14,32,32';
      c.fillStyle = 'rgba(' + baseCol + ',0.62)';
      c.beginPath(); c.arc(tr.x + 2.5, tr.y + 3, tr.r, 0, TAU); c.fill();
      c.fillStyle = 'rgba(31,58,52,0.82)';
      c.beginPath(); c.arc(tr.x, tr.y, tr.r * 0.9, 0, TAU); c.fill();
      c.fillStyle = 'rgba(52,84,72,0.48)';
      c.beginPath(); c.arc(tr.x - tr.r * 0.22, tr.y - tr.r * 0.24, tr.r * 0.58, 0, TAU); c.fill();
      c.fillStyle = 'rgba(11,24,25,0.6)';
      c.beginPath(); c.arc(tr.x + 1.5, tr.y + 1.5, tr.r * 0.22, 0, TAU); c.fill();
    }

    // Скальная дорожка к маяку
    c.save();
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(LIGHTHOUSE.x + 4, LIGHTHOUSE.y + 6);
    c.quadraticCurveTo(1296, 248, 1342, 218);
    c.strokeStyle = 'rgba(9,16,20,0.55)'; c.lineWidth = 12; c.stroke();
    c.beginPath();
    c.moveTo(LIGHTHOUSE.x + 4, LIGHTHOUSE.y + 6);
    c.quadraticCurveTo(1296, 248, 1342, 218);
    c.strokeStyle = 'rgba(92,94,86,0.75)'; c.lineWidth = 6.5; c.stroke();
    c.setLineDash([2, 9]);
    c.strokeStyle = 'rgba(203,195,170,0.35)'; c.lineWidth = 1.3; c.stroke();
    c.restore();

    drawShed(c, 1350, 204, 58, 34, 0.48, t);
    drawShed(c, 1404, 236, 34, 24, 0.3, t);

    // Пена у берега
    c.lineCap = 'round';
    for (const [x, y, ph] of SHORE_FOAM) {
      const p = 0.5 + 0.5 * Math.sin(t * 1.15 + ph * 2.1);
      c.beginPath();
      c.arc(x, y + 12, 26 + p * 7, 0.18 * Math.PI, 0.86 * Math.PI);
      c.strokeStyle = 'rgba(187,224,236,' + (0.08 + p * 0.18).toFixed(3) + ')';
      c.lineWidth = 2.1;
      c.stroke();
      c.beginPath();
      c.arc(x + 10, y + 17, 16, 0.25 * Math.PI, 0.8 * Math.PI);
      c.strokeStyle = 'rgba(187,224,236,' + (0.05 + p * 0.1).toFixed(3) + ')';
      c.lineWidth = 1.3;
      c.stroke();
    }

    tracePoly(c, LAND_POLY);
    c.strokeStyle = 'rgba(160,190,196,0.42)'; c.lineWidth = 2.2; c.stroke();
  }

  function drawLighthouse(c, t) {
    const x = LIGHTHOUSE.x, y = LIGHTHOUSE.y;
    const lit = beamLitFactor();

    // Тень башни
    c.beginPath(); c.ellipse(x + 14, y + 18, 70, 52, 0.2, 0, TAU);
    c.fillStyle = 'rgba(0,0,0,0.4)'; c.fill();

    // Каменный цоколь
    const stone = c.createRadialGradient(x - 22, y - 26, 6, x, y, 64);
    stone.addColorStop(0, '#4a5b61'); stone.addColorStop(0.55, '#2c3b42'); stone.addColorStop(1, '#16232b');
    c.beginPath(); c.arc(x, y, 60, 0, TAU); c.fillStyle = stone; c.fill();
    c.strokeStyle = 'rgba(190,207,208,0.36)'; c.lineWidth = 2; c.stroke();

    // Кладка
    c.strokeStyle = 'rgba(9,17,22,0.45)'; c.lineWidth = 1.2;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU + 0.06;
      c.beginPath();
      c.moveTo(x + Math.cos(a) * 45, y + Math.sin(a) * 45);
      c.lineTo(x + Math.cos(a) * 59, y + Math.sin(a) * 59);
      c.stroke();
    }
    c.beginPath(); c.arc(x, y, 45, 0, TAU); c.strokeStyle = 'rgba(10,18,24,0.5)'; c.lineWidth = 2; c.stroke();

    // Галерея
    c.beginPath(); c.arc(x, y, 37, 0, TAU);
    c.fillStyle = '#0d171e'; c.fill();
    c.strokeStyle = 'rgba(190,147,86,0.85)'; c.lineWidth = 2.4; c.stroke();
    c.strokeStyle = 'rgba(221,188,130,0.42)'; c.lineWidth = 1.2;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      c.beginPath();
      c.moveTo(x + Math.cos(a) * 34, y + Math.sin(a) * 34);
      c.lineTo(x + Math.cos(a) * 41, y + Math.sin(a) * 41);
      c.stroke();
    }

    // Фонарная камера
    const glass = c.createRadialGradient(x - 5, y - 6, 1, x, y, 26);
    if (lit > 0) {
      glass.addColorStop(0, 'rgba(255,251,230,' + (0.98 * lit).toFixed(2) + ')');
      glass.addColorStop(0.36, 'rgba(255,217,148,' + (0.92 * lit).toFixed(2) + ')');
      glass.addColorStop(0.8, 'rgba(224,139,62,' + (0.7 * lit).toFixed(2) + ')');
      glass.addColorStop(1, 'rgba(92,50,22,' + (0.7 * lit).toFixed(2) + ')');
    } else {
      glass.addColorStop(0, '#222c33'); glass.addColorStop(1, '#0b1218');
    }
    c.beginPath(); c.arc(x, y, 24, 0, TAU); c.fillStyle = glass; c.fill();
    c.strokeStyle = 'rgba(255,226,178,0.6)'; c.lineWidth = 1.8; c.stroke();

    // Линза Френеля, повёрнутая по лучу
    c.save();
    c.translate(x, y);
    c.rotate(game.beam.angle);
    c.strokeStyle = lit > 0 ? 'rgba(255,238,202,0.5)' : 'rgba(120,140,150,0.25)';
    c.lineWidth = 1.2;
    for (let i = -2; i <= 2; i++) {
      c.beginPath(); c.ellipse(-i * 3, 0, 10 - Math.abs(i) * 2.5, 18 - Math.abs(i) * 2, 0, -Math.PI / 2, Math.PI / 2); c.stroke();
    }
    if (lit > 0) {
      const lens = c.createLinearGradient(0, 0, 22, 0);
      lens.addColorStop(0, 'rgba(255,245,215,0)');
      lens.addColorStop(0.7, 'rgba(255,246,218,' + (0.8 * lit).toFixed(2) + ')');
      lens.addColorStop(1, 'rgba(255,224,165,0)');
      c.fillStyle = lens;
      c.beginPath(); c.ellipse(8, 0, 12, 16, 0, 0, TAU); c.fill();
    }
    c.restore();

    // Тёплый ореол башни
    if (lit > 0) {
      const halo = c.createRadialGradient(x, y, 8, x, y, 110);
      halo.addColorStop(0, 'rgba(255,211,140,' + (0.3 * lit).toFixed(3) + ')');
      halo.addColorStop(0.45, 'rgba(255,186,100,' + (0.11 * lit).toFixed(3) + ')');
      halo.addColorStop(1, 'rgba(255,170,80,0)');
      c.fillStyle = halo;
      c.beginPath(); c.arc(x, y, 110, 0, TAU); c.fill();
    }

    // Подпись
    c.save();
    c.font = '700 12px "Palatino Linotype", Georgia, serif';
    c.textAlign = 'center';
    c.fillStyle = 'rgba(238,218,188,0.68)';
    c.fillText('МАЯК «СЕВЕРНЫЙ»', x, y + 86);
    c.restore();
  }

  // -------------------------------------------------------------------------
  // Отрисовка судов, обломков и частиц
  // -------------------------------------------------------------------------
  function shipLampPos(ship) {
    return { x: ship.x + Math.cos(ship.heading) * 3, y: ship.y + Math.sin(ship.heading) * 3 };
  }

  function isLampOn(ship, t) {
    if (ship.state === 'guided') return true;
    if (ship.state !== 'awaiting') return false;
    if (radio.ship === ship && radio.playing) return radio.toneActive;
    if (radio.ship === ship && radio.completed) return mod(t, 1.5) < 0.24;
    return mod(t * 1.1 + (ship.seed || 0), 1) < 0.44;
  }

  function drawShipBase(c, ship, t) {
    const awaiting = ship.state === 'awaiting';
    const lamp = isLampOn(ship, t);

    // Пунктир дрейфа к опасному рифу
    if (awaiting && ship.trapReef) {
      c.save();
      c.strokeStyle = 'rgba(255,120,98,0.26)';
      c.lineWidth = 1.4;
      c.setLineDash([3, 9]);
      c.lineDashOffset = -t * 12;
      c.beginPath();
      c.moveTo(ship.x, ship.y);
      c.lineTo(ship.trapReef.x, ship.trapReef.y);
      c.stroke();
      c.restore();
    }

    c.save();
    c.translate(ship.x, ship.y);
    const roll = awaiting ? Math.sin(t * 1.25 + (ship.seed || 0) * 5) * 0.055 : Math.sin(t * 1.6 + (ship.seed || 0) * 4) * 0.02;
    c.rotate(ship.heading + roll);

    // Кильватерный след
    c.lineCap = 'round';
    const wake = awaiting ? 0.55 : 1;
    for (let i = 0; i < 3; i++) {
      const off = 25 + i * 13;
      const spread = 3 + i * 3.2;
      c.beginPath();
      c.moveTo(-off, -spread);
      c.quadraticCurveTo(-off - 10, -spread - 1.5, -off - 22, -spread - 5);
      c.strokeStyle = 'rgba(180,220,232,' + ((0.22 - i * 0.05) * wake).toFixed(3) + ')';
      c.lineWidth = 1.7 - i * 0.3;
      c.stroke();
      c.beginPath();
      c.moveTo(-off, spread);
      c.quadraticCurveTo(-off - 10, spread + 1.5, -off - 22, spread + 5);
      c.stroke();
    }

    // Корпус
    c.beginPath();
    c.moveTo(23, 0);
    c.quadraticCurveTo(15, -9, -9, -8);
    c.lineTo(-21, -6.5);
    c.quadraticCurveTo(-25, 0, -21, 6.5);
    c.lineTo(-9, 8);
    c.quadraticCurveTo(15, 9, 23, 0);
    c.closePath();
    const hull = c.createLinearGradient(-22, 0, 23, 0);
    hull.addColorStop(0, '#18262f');
    hull.addColorStop(0.6, '#2c3f4a');
    hull.addColorStop(1, '#3b515d');
    c.fillStyle = hull; c.fill();
    c.strokeStyle = 'rgba(186,208,218,0.62)'; c.lineWidth = 1.35; c.stroke();

    // Палуба
    c.beginPath();
    c.moveTo(16, 0); c.quadraticCurveTo(9, -5.4, -6, -5); c.lineTo(-16, -4);
    c.quadraticCurveTo(-18, 0, -16, 4); c.lineTo(-6, 5); c.quadraticCurveTo(9, 5.4, 16, 0); c.closePath();
    c.fillStyle = 'rgba(18,31,39,0.65)'; c.fill();
    c.strokeStyle = 'rgba(170,195,205,0.2)'; c.lineWidth = 0.8; c.stroke();

    // Рубка и надстройка
    roundRectPath(c, -8, -5.2, 15, 10.4, 2);
    c.fillStyle = awaiting ? '#3c3b39' : '#3e4d55'; c.fill();
    c.strokeStyle = 'rgba(200,218,224,0.38)'; c.lineWidth = 1; c.stroke();
    c.fillStyle = 'rgba(255,211,136,0.9)';
    c.fillRect(-3.5, -3, 2.6, 2.2);
    c.fillRect(-3.5, 1, 2.6, 2.2);

    // Мачта и сигнальный фонарь
    c.beginPath(); c.arc(3, 0, 4.4, 0, TAU);
    c.fillStyle = '#0c171e'; c.fill();
    c.strokeStyle = 'rgba(190,160,110,0.5)'; c.lineWidth = 1; c.stroke();
    c.beginPath(); c.arc(3, 0, 2.1, 0, TAU);
    if (awaiting) c.fillStyle = lamp ? '#ffe0a8' : '#7b4a2b';
    else c.fillStyle = lamp ? '#c6fff2' : '#31564f';
    c.fill();

    // Бортовой огонь на баке
    c.beginPath(); c.arc(19, 0, 1.5, 0, TAU);
    c.fillStyle = awaiting ? 'rgba(255,220,170,0.8)' : 'rgba(160,246,226,0.85)';
    c.fill();

    c.restore();
  }

  function shipStatusText(ship) {
    if (ship.state === 'awaiting') return 'ЖДЁТ КОД · ' + Math.max(0, Math.ceil(WAIT_LIMIT - ship.waitTime)) + ' с';
    if (ship.offCourse) return 'ВНЕ КУРСА · СВЕТ ПОГАС';
    return 'ВЕДЁТ К ПОРТУ';
  }

  function drawShipLabel(c, ship) {
    if (!ship.name) return;
    const lit = Math.min(1, beamFactorAt(ship.x, ship.y) * 1.25);
    if (lit <= 0.08) return;
    const status = shipStatusText(ship);
    c.save();
    c.font = '700 11px Consolas, "Courier New", monospace';
    const w1 = c.measureText(ship.name).width;
    c.font = '600 9.5px Consolas, "Courier New", monospace';
    const w2 = c.measureText(status).width;
    const w = Math.max(w1, w2) + 22;
    const x = ship.x, y = ship.y - 40;
    roundRectPath(c, x - w / 2, y - 15, w, 34, 3);
    c.fillStyle = 'rgba(4,11,17,' + (0.74 * lit).toFixed(3) + ')';
    c.fill();
    c.strokeStyle = (ship.offCourse ? 'rgba(255,120,98,' : ship.state === 'awaiting' ? 'rgba(255,196,107,' : 'rgba(110,230,211,') + (0.46 * lit).toFixed(3) + ')';
    c.lineWidth = 1; c.stroke();
    c.textAlign = 'left';
    c.fillStyle = 'rgba(243,231,211,' + lit.toFixed(3) + ')';
    c.font = '700 11px Consolas, "Courier New", monospace';
    c.fillText(ship.name, x - w / 2 + 11, y - 2);
    c.fillStyle = (ship.offCourse ? 'rgba(255,152,136,' : ship.state === 'awaiting' ? 'rgba(255,208,140,' : 'rgba(130,235,216,') + (0.9 * lit).toFixed(3) + ')';
    c.font = '600 9.5px Consolas, "Courier New", monospace';
    c.fillText(status, x - w / 2 + 11, y + 12);
    c.restore();
  }

  function drawWrecks(c, t) {
    for (const w of game.wrecks) {
      c.save();
      c.translate(w.x, w.y);
      c.rotate(w.heading + 0.4);
      // Кормовые обломки
      c.fillStyle = '#151f24';
      c.strokeStyle = 'rgba(135,155,158,0.32)'; c.lineWidth = 1.1;
      c.beginPath(); c.moveTo(-22, -8); c.lineTo(-2, -7); c.lineTo(2, -1); c.lineTo(-8, 7); c.lineTo(-25, 5); c.closePath(); c.fill(); c.stroke();
      c.save(); c.translate(11, 9); c.rotate(0.55);
      c.beginPath(); c.moveTo(0, -6); c.lineTo(21, -2); c.lineTo(16, 6); c.lineTo(2, 5); c.closePath(); c.fill(); c.stroke();
      c.restore();
      const p = 0.5 + 0.5 * Math.sin(t * 4.2 + w.t);
      c.beginPath(); c.arc(0, 0, 10 + p * 3, 0, TAU);
      c.strokeStyle = 'rgba(255,112,90,' + (0.12 + p * 0.16).toFixed(3) + ')'; c.lineWidth = 1.5; c.stroke();
      c.beginPath(); c.arc(0, 0, 2.6, 0, TAU);
      c.fillStyle = 'rgba(255,132,104,' + (0.55 + p * 0.4).toFixed(2) + ')'; c.fill();
      c.restore();
    }
  }

  function drawShips(c, t) {
    const list = game.state === 'menu' ? (game.attractShips || []) : game.ships;
    for (const ship of list) drawShipBase(c, ship, t);
    for (const ship of list) drawShipLabel(c, ship);
  }

  function spawnWreckFx(x, y) {
    for (let i = 0; i < 30; i++) {
      const a = Math.random() * TAU, sp = rand(30, 170);
      game.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: rand(0.45, 1.2), size: rand(1.2, 3), kind: 'spark', drag: 1.4, col: Math.random() < 0.5 ? '255,186,96' : '255,116,74' });
    }
    for (let i = 0; i < 16; i++) {
      const a = Math.random() * TAU, sp = rand(14, 82);
      game.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: rand(1.4, 3.2), size: rand(2, 5), kind: 'debris', drag: 1.9, rot: Math.random() * TAU, vr: rand(-4, 4) });
    }
    for (let i = 0; i < 10; i++) {
      game.particles.push({ x: x + rand(-12, 12), y: y + rand(-12, 12), vx: rand(-9, 9), vy: rand(-20, -5), age: 0, life: rand(1.2, 2.6), size: rand(8, 17), kind: 'smoke', drag: 0.35 });
    }
    spawnRipple(x, y, 74, 1.8);
    spawnRipple(x, y, 44, 1.2);
  }

  function updateParticles(dt) {
    for (let i = game.particles.length - 1; i >= 0; i--) {
      const p = game.particles[i];
      p.age += dt;
      if (p.age >= p.life) { game.particles.splice(i, 1); continue; }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp; p.vy *= damp;
      if (p.kind === 'smoke') p.vy -= 4 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.kind === 'debris') p.rot += p.vr * dt;
    }
    for (let i = game.impacts.length - 1; i >= 0; i--) {
      game.impacts[i].age += dt;
      if (game.impacts[i].age >= game.impacts[i].dur) game.impacts.splice(i, 1);
    }
  }

  function drawParticles(c) {
    for (const p of game.particles) {
      const k = 1 - p.age / p.life;
      c.save();
      c.globalAlpha = clamp(k, 0, 1);
      if (p.kind === 'spark') {
        c.globalCompositeOperation = 'lighter';
        c.strokeStyle = 'rgba(' + p.col + ',0.9)';
        c.lineWidth = p.size * 0.7;
        c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); c.stroke();
      } else if (p.kind === 'debris') {
        c.translate(p.x, p.y); c.rotate(p.rot || 0);
        c.fillStyle = '#2c2a25';
        c.fillRect(-p.size, -p.size * 0.4, p.size * 2, p.size * 0.8);
        c.strokeStyle = 'rgba(190,170,140,0.35)'; c.lineWidth = 0.7; c.strokeRect(-p.size, -p.size * 0.4, p.size * 2, p.size * 0.8);
      } else {
        c.globalAlpha = clamp(k * 0.26, 0, 1);
        const r = p.size * (1 + p.age * 0.9);
        const g = c.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        g.addColorStop(0, 'rgba(120,134,146,0.85)');
        g.addColorStop(1, 'rgba(70,84,96,0)');
        c.fillStyle = g;
        c.beginPath(); c.arc(p.x, p.y, r, 0, TAU); c.fill();
      }
      c.restore();
    }
  }

  function spawnRipple(x, y, maxR, dur) {
    ripples.push({ x, y, age: 0, dur: dur || rand(1.1, 2.2), maxR: maxR || rand(10, 22) });
    if (ripples.length > 60) ripples.shift();
  }

  function updateRipples(dt) {
    rippleTimer -= dt;
    if (rippleTimer <= 0) {
      rippleTimer = rand(0.08, 0.22);
      spawnRipple(rand(40, WORLD.w - 40), rand(30, WORLD.h - 30), rand(8, 20), rand(1, 2.2));
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      ripples[i].age += dt;
      if (ripples[i].age >= ripples[i].dur) ripples.splice(i, 1);
    }
  }

  function drawRipples(c) {
    for (const r of ripples) {
      const k = r.age / r.dur;
      c.beginPath();
      c.arc(r.x, r.y, 2 + r.maxR * k, 0, TAU);
      c.strokeStyle = 'rgba(165,205,224,' + ((1 - k) * 0.22).toFixed(3) + ')';
      c.lineWidth = 1.1;
      c.stroke();
    }
  }

  // -------------------------------------------------------------------------
  // Погода: молнии, туман, дождь, прицел
  // -------------------------------------------------------------------------
  function flashAmount() {
    const t = game.lightning.t;
    if (t < 0) return 0;
    if (t < 0.05) return 1;
    if (t < 0.11) return 0.28;
    if (t < 0.18) return 0.88;
    if (t < 0.5) return 0.88 * (1 - (t - 0.18) / 0.32);
    return 0;
  }

  function triggerLightning() {
    const L = game.lightning;
    L.t = 0;
    L.next = rand(5.5, 12.5);
    const W = view.W, H = view.H, top = view.stage.y;
    let x = rand(W * 0.08, W * 0.78), y = top - 12;
    const endY = top + Math.max(120, view.stage.h * rand(0.42, 0.68));
    const pts = [{ x, y }];
    const steps = 8;
    for (let i = 1; i <= steps; i++) {
      x += rand(-42, 54); y += (endY - top) / steps + rand(-8, 8);
      pts.push({ x, y });
    }
    L.bolt = pts;
    L.branches = [];
    for (let b = 0; b < 2; b++) {
      const from = pts[2 + b * 2];
      let bx = from.x, by = from.y;
      const br = [{ x: bx, y: by }];
      for (let i = 0; i < 3; i++) {
        bx += rand(18, 62) * (b === 0 ? 1 : -0.8); by += rand(18, 44);
        br.push({ x: bx, y: by });
      }
      L.branches.push(br);
    }
    audio.thunder(rand(0.55, 1.4));
  }

  function updateWeather(dt) {
    const L = game.lightning;
    L.t += dt;
    L.next -= dt;
    if (L.next <= 0) triggerLightning();

    // Капли дождя
    const windX = 320;
    for (const d of rain) {
      d.x += (d.speed * 0.34 + windX * 0.1) * dt;
      d.y += d.speed * dt;
      if (d.y > view.H + 30) { d.y = -30; d.x = Math.random() * (view.W + 160) - 80; }
      if (d.x > view.W + 50) d.x = -70;
    }
    updateRipples(dt);
  }

  function drawFogLayer(c, index, t) {
    const pattern = fogPatterns[index];
    if (!pattern) return;
    const tile = 512;
    const W = view.W, H = view.H;
    c.save();
    if (index === 0) {
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 0.58 + 0.05 * Math.sin(t * 0.07);
      var ox = mod(t * 11, tile), oy = mod(t * 4.5, tile), rot = -0.05;
    } else {
      c.globalCompositeOperation = 'screen';
      c.globalAlpha = 0.4 + 0.05 * Math.sin(t * 0.09 + 1);
      ox = mod(-t * 16, tile); oy = mod(t * 6.5, tile); rot = 0.07;
    }
    c.fillStyle = pattern;
    c.translate(W / 2, H / 2);
    c.rotate(rot);
    c.translate(-W / 2 + ox, -H / 2 + oy);
    c.fillRect(-W / 2 - tile * 2, -H / 2 - tile * 2, W + tile * 4, H + tile * 4);
    c.restore();
  }

  function drawLightningOverlay(c, flash) {
    if (flash <= 0.01) return;
    const L = game.lightning;
    const dpr = view.dpr;
    c.save();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalCompositeOperation = 'screen';
    c.fillStyle = 'rgba(142,182,232,' + (flash * 0.15).toFixed(3) + ')';
    c.fillRect(0, 0, view.W, view.H);

    if (L.t < 0.2 && L.bolt.length > 1) {
      c.globalCompositeOperation = 'lighter';
      c.lineCap = 'round'; c.lineJoin = 'round';
      c.shadowColor = 'rgba(170,205,255,0.9)';
      c.shadowBlur = 18;
      c.strokeStyle = 'rgba(222,236,255,' + (0.9 * flash).toFixed(3) + ')';
      c.lineWidth = 2.4;
      c.beginPath();
      L.bolt.forEach((p, i) => { if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); });
      c.stroke();
      c.lineWidth = 1.3;
      L.branches.forEach((br) => {
        c.beginPath();
        br.forEach((p, i) => { if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); });
        c.stroke();
      });
    }
    c.restore();
  }

  function drawRain(c) {
    c.save();
    c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    c.lineCap = 'round';
    const s = view.stage;
    for (const d of rain) {
      let warm = 0;
      if (s.scale) {
        const wx = (d.x - s.ox) / s.scale, wy = (d.y - s.oy) / s.scale;
        warm = beamFactorAt(wx, wy);
      }
      const a = d.alpha * (0.62 + warm * 1.05);
      c.strokeStyle = warm > 0.15
        ? 'rgba(255,225,178,' + Math.min(0.55, a).toFixed(3) + ')'
        : 'rgba(166,198,224,' + a.toFixed(3) + ')';
      c.lineWidth = d.width;
      c.beginPath();
      c.moveTo(d.x, d.y);
      c.lineTo(d.x - d.len * 0.34, d.y - d.len);
      c.stroke();
    }
    c.restore();
  }

  // -------------------------------------------------------------------------
  // Свет и тьма
  // -------------------------------------------------------------------------
  function wedgePath(c, ox, oy, angle, half, radius) {
    c.beginPath();
    c.moveTo(ox, oy);
    c.arc(ox, oy, radius, angle - half, angle + half);
    c.closePath();
  }

  function eraseRadial(lc, x, y, r, strength) {
    if (r <= 1 || strength <= 0.001) return;
    const g = lc.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,' + clamp(strength, 0, 1).toFixed(3) + ')');
    g.addColorStop(0.5, 'rgba(255,255,255,' + (clamp(strength, 0, 1) * 0.56).toFixed(3) + ')');
    g.addColorStop(0.82, 'rgba(255,255,255,' + (clamp(strength, 0, 1) * 0.17).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    lc.fillStyle = g;
    lc.beginPath(); lc.arc(x, y, r, 0, TAU); lc.fill();
  }

  function eraseWedge(lc, ox, oy, angle, half, radius, strength, layers) {
    if (radius <= 2 || strength <= 0.002) return;
    for (let i = 0; i < layers; i++) {
      const k = layers === 1 ? 1 : i / (layers - 1);
      const w = half * (0.34 + 0.66 * k);
      const a = strength * (0.56 + 0.05 * k);
      const g = lc.createRadialGradient(ox, oy, 0, ox, oy, radius);
      g.addColorStop(0, 'rgba(255,255,255,' + a.toFixed(3) + ')');
      g.addColorStop(0.52, 'rgba(255,255,255,' + (a * 0.86).toFixed(3) + ')');
      g.addColorStop(0.84, 'rgba(255,255,255,' + (a * 0.3).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      wedgePath(lc, ox, oy, angle, w, radius);
      lc.fillStyle = g;
      lc.fill();
    }
  }

  function buildDarkness(flash) {
    const s = view.stage, dpr = view.dpr, lc = lctx;
    const t = game.visTime;
    let dark = 0.9;
    if (game.state === 'menu') dark = 0.89;
    if (game.dawn > 0) dark = 0.9 - game.dawn * 0.24;
    if (game.state === 'victory') dark = Math.min(dark, 0.68);

    lc.setTransform(dpr, 0, 0, dpr, 0, 0);
    lc.globalAlpha = 1;
    lc.globalCompositeOperation = 'source-over';
    lc.fillStyle = 'rgba(2,7,13,' + dark.toFixed(3) + ')';
    lc.fillRect(0, 0, view.W, view.H);
    lc.globalCompositeOperation = 'destination-out';

    // Вспышка молнии слегка проявляет весь пейзаж
    if (flash > 0.02) {
      lc.fillStyle = 'rgba(255,255,255,' + Math.min(0.42, flash * 0.4).toFixed(3) + ')';
      lc.fillRect(0, 0, view.W, view.H);
    }

    const lit = beamLitFactor();
    const lh = w2s(LIGHTHOUSE.x, LIGHTHOUSE.y);

    // Луч маяка
    if (lit > 0) {
      const b = currentBeam();
      const layers = b === NARROW ? 6 : 5;
      eraseWedge(lc, lh.x, lh.y, game.beam.angle, b.half, b.range * s.scale, 0.98 * (0.72 + 0.28 * lit), layers);
      eraseRadial(lc, lh.x, lh.y, 148 * s.scale, 0.62 * lit);
    } else if (game.state !== 'menu') {
      // Красный аварийный огонёк при погасшем маяке
      eraseRadial(lc, lh.x, lh.y, 42 * s.scale, 0.25 + 0.2 * Math.sin(t * 5));
    }

    // Порт и фарватер тускло видны всегда
    const gate = w2s(PORT.gateX, PORT.gateY);
    const basin = w2s(PORT.x, PORT.y);
    eraseRadial(lc, gate.x, gate.y, 235 * s.scale, 0.6);
    eraseRadial(lc, basin.x, basin.y, 132 * s.scale, 0.48);

    // Огни буёв
    BUOYS.forEach((b, i) => {
      const p = w2s(b.x, b.y);
      const pulse = 0.5 + 0.5 * Math.sin(t * 1.8 + i * 1.3);
      eraseRadial(lc, p.x, p.y, (24 + pulse * 7) * s.scale, 0.34 + pulse * 0.16);
    });

    // Сигнальные огни судов
    const list = game.state === 'menu' ? (game.attractShips || []) : game.ships;
    for (const ship of list) {
      if (!ship || ship.state === 'arrived' || ship.state === 'wrecked') continue;
      const lp = shipLampPos(ship);
      const p = w2s(lp.x, lp.y);
      if (ship.state === 'awaiting') {
        const on = isLampOn(ship, t);
        eraseRadial(lc, p.x, p.y, (on ? 78 : 32) * s.scale, on ? 0.62 : 0.22);
      } else {
        eraseRadial(lc, p.x, p.y, 40 * s.scale, 0.42);
      }
    }

    // Аварийные огни на обломках
    for (const w of game.wrecks) {
      const p = w2s(w.x, w.y);
      eraseRadial(lc, p.x, p.y, (28 + 18 * (0.5 + 0.5 * Math.sin(t * 4.2 + w.t))) * s.scale, 0.3);
    }

    lc.globalCompositeOperation = 'source-over';
  }

  function addGlow(c, x, y, r, r0, g0, b0, alpha) {
    if (alpha <= 0.004 || r <= 0.5) return;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + r0 + ',' + g0 + ',' + b0 + ',' + clamp(alpha, 0, 1).toFixed(3) + ')');
    g.addColorStop(0.32, 'rgba(' + r0 + ',' + g0 + ',' + b0 + ',' + (clamp(alpha, 0, 1) * 0.42).toFixed(3) + ')');
    g.addColorStop(1, 'rgba(' + r0 + ',' + g0 + ',' + b0 + ',0)');
    c.fillStyle = g;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }

  function drawBeamGlow(c, shX, shY) {
    const lit = beamLitFactor();
    if (lit <= 0.01) return;
    const s = view.stage, dpr = view.dpr, b = currentBeam(), t = game.visTime;
    const lh = LIGHTHOUSE;
    c.save();
    c.setTransform(dpr * s.scale, 0, 0, dpr * s.scale, dpr * (s.ox + shX), dpr * (s.oy + shY));
    c.globalCompositeOperation = 'lighter';

    const narrow = b === NARROW;
    const grad = c.createRadialGradient(lh.x, lh.y, 0, lh.x, lh.y, b.range);
    const peak = (narrow ? 0.36 : 0.26) * lit;
    grad.addColorStop(0, 'rgba(255,218,158,' + peak.toFixed(3) + ')');
    grad.addColorStop(0.3, 'rgba(255,198,122,' + (peak * 0.64).toFixed(3) + ')');
    grad.addColorStop(0.72, 'rgba(255,176,92,' + (peak * 0.28).toFixed(3) + ')');
    grad.addColorStop(1, 'rgba(255,164,80,0)');
    wedgePath(c, lh.x, lh.y, game.beam.angle, b.half, b.range);
    c.fillStyle = grad;
    c.fill();

    const core = c.createRadialGradient(lh.x, lh.y, 0, lh.x, lh.y, b.range * 0.95);
    const corePeak = (narrow ? 0.2 : 0.07) * lit;
    core.addColorStop(0, 'rgba(255,242,215,' + corePeak.toFixed(3) + ')');
    core.addColorStop(0.6, 'rgba(255,224,170,' + (corePeak * 0.45).toFixed(3) + ')');
    core.addColorStop(1, 'rgba(255,210,150,0)');
    wedgePath(c, lh.x, lh.y, game.beam.angle, b.half * 0.5, b.range * 0.95);
    c.fillStyle = core;
    c.fill();

    // Ореол линзы
    const hl = c.createRadialGradient(lh.x, lh.y, 0, lh.x, lh.y, 88);
    hl.addColorStop(0, 'rgba(255,246,222,' + (0.72 * lit).toFixed(3) + ')');
    hl.addColorStop(0.28, 'rgba(255,209,136,' + (0.34 * lit).toFixed(3) + ')');
    hl.addColorStop(1, 'rgba(255,180,90,0)');
    c.fillStyle = hl;
    c.beginPath(); c.arc(lh.x, lh.y, 88, 0, TAU); c.fill();
    c.restore();
  }

  function drawScreenBlips(c, flash) {
    const s = view.stage, dpr = view.dpr, t = game.visTime;
    const scale = s.scale;
    c.save();
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalCompositeOperation = 'lighter';

    // Огни порта
    [PORT.gateX + 10, 332, 286].forEach((x, i) => {
      const wx = x === PORT.gateX + 10 ? x : x;
      const wy = x === 332 ? 684 : x === 286 ? 786 : PORT.gateY;
      const p = w2s(wx, wy);
      const pulse = 0.72 + 0.28 * Math.sin(t * 2.2 + i * 1.9);
      if (i === 0) addGlow(c, p.x, p.y, 34 * scale, 96, 228, 200, 0.28 * pulse);
      else if (i === 1) addGlow(c, p.x, p.y, 26 * scale, 110, 230, 211, 0.55 * pulse);
      else addGlow(c, p.x, p.y, 24 * scale, 255, 125, 103, 0.5 * pulse);
    });

    // Буи
    BUOYS.forEach((b, i) => {
      const p = w2s(b.x, b.y);
      const pulse = 0.55 + 0.45 * Math.sin(t * 1.8 + i * 1.3);
      const green = b.c === '#6ee6d3';
      addGlow(c, p.x, p.y, 12 * scale + pulse * 3, green ? 110 : 255, green ? 230 : 125, green ? 211 : 103, (green ? 0.34 : 0.3) + pulse * 0.2);
    });

    // Суда
    const list = game.state === 'menu' ? (game.attractShips || []) : game.ships;
    for (const ship of list) {
      if (!ship || ship.state === 'arrived' || ship.state === 'wrecked') continue;
      const lp = shipLampPos(ship);
      const p = w2s(lp.x, lp.y);
      if (ship.state === 'awaiting') {
        const on = isLampOn(ship, t);
        if (on) {
          addGlow(c, p.x, p.y, 32 * scale, 255, 188, 108, 0.86);
          addGlow(c, p.x, p.y, 11 * scale, 255, 238, 206, 0.9);
          // Лучики сигнального фонаря
          c.strokeStyle = 'rgba(255,220,166,0.4)';
          c.lineWidth = 1.1;
          const r1 = 12 * scale, r2 = 22 * scale;
          c.beginPath(); c.moveTo(p.x - r2, p.y); c.lineTo(p.x - r1, p.y); c.moveTo(p.x + r1, p.y); c.lineTo(p.x + r2, p.y);
          c.moveTo(p.x, p.y - r2); c.lineTo(p.x, p.y - r1); c.moveTo(p.x, p.y + r1); c.lineTo(p.x, p.y + r2); c.stroke();
        }
      } else {
        const pulse = 0.75 + 0.25 * Math.sin(t * 2.6 + (ship.seed || 0));
        const col = ship.offCourse ? [255, 125, 103] : [110, 230, 211];
        addGlow(c, p.x, p.y, 18 * scale, col[0], col[1], col[2], 0.55 * pulse);
        addGlow(c, p.x, p.y, 6 * scale, 232, 255, 248, 0.7);
      }
    }

    // Обломки
    for (const w of game.wrecks) {
      const p = w2s(w.x, w.y);
      const pulse = 0.5 + 0.5 * Math.sin(t * 4.2 + w.t);
      addGlow(c, p.x, p.y, (22 + pulse * 16) * scale, 255, 108, 86, 0.42 + pulse * 0.3);
    }

    // Вспышки крушений
    for (const im of game.impacts) {
      const k = im.age / im.dur, inv = 1 - k;
      const p = w2s(im.x, im.y);
      addGlow(c, p.x, p.y, (50 + 125 * k) * scale, 255, 146, 80, inv * inv * 0.75);
      addGlow(c, p.x, p.y, (20 + 46 * k) * scale, 255, 238, 206, inv * 0.85);
    }

    // Аварийный маячок при погасшем свете
    if (game.blackout) {
      const p = w2s(LIGHTHOUSE.x, LIGHTHOUSE.y - 4);
      const pulse = 0.5 + 0.5 * Math.sin(t * 6);
      addGlow(c, p.x, p.y, 24 * scale, 255, 100, 84, 0.38 + pulse * 0.36);
    }

    // Тёплый блик вспышки молнии
    if (flash > 0.03) {
      c.globalCompositeOperation = 'screen';
      c.fillStyle = 'rgba(150,190,235,' + (flash * 0.1).toFixed(3) + ')';
      c.fillRect(0, 0, view.W, view.H);
    }
    c.restore();
  }

  function drawPointerReticle(c) {
    if (game.state !== 'playing' || !game.pointer.active) return;
    const s = view.stage;
    const x = game.pointer.sx, y = game.pointer.sy;
    if (x < 0 || y < s.y || y > s.y + s.h || x > view.W) return;
    c.save();
    c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    c.globalCompositeOperation = 'lighter';
    c.strokeStyle = 'rgba(255,205,140,0.5)';
    c.lineWidth = 1;
    c.beginPath(); c.arc(x, y, 9, 0, TAU); c.stroke();
    c.beginPath();
    c.moveTo(x - 15, y); c.lineTo(x - 5, y);
    c.moveTo(x + 5, y); c.lineTo(x + 15, y);
    c.moveTo(x, y - 15); c.lineTo(x, y - 5);
    c.moveTo(x, y + 5); c.lineTo(x, y + 15);
    c.stroke();
    c.restore();
  }

  // -------------------------------------------------------------------------
  // Главный кадр
  // -------------------------------------------------------------------------
  function drawFrame() {
    const c = ctx, dpr = view.dpr, s = view.stage, t = game.visTime;
    const flash = flashAmount();

    // Мир (с лёгкой тряской при крушении)
    let shX = 0, shY = 0;
    if (game.shake > 0.01) {
      const mag = game.shake * 7.5;
      shX = Math.sin(t * 57) * mag + (Math.random() - 0.5) * mag * 0.8;
      shY = Math.cos(t * 49) * mag * 0.7 + (Math.random() - 0.5) * mag * 0.8;
    }
    c.setTransform(dpr * s.scale, 0, 0, dpr * s.scale, dpr * (s.ox + shX), dpr * (s.oy + shY));
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';

    drawSea(c, t);
    drawFairway(c, t);
    drawPort(c, t);
    drawReefs(c, t);
    drawLand(c, t);
    drawLighthouse(c, t);
    drawRipples(c);
    drawWrecks(c, t);
    drawShips(c, t);
    drawParticles(c);

    // Первый слой тумана поверх базовой сцены (до тьмы)
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawFogLayer(c, 0, t);

    // Тьма с прорезями света
    buildDarkness(flash);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    c.drawImage(lightCanvas, 0, 0, view.W, view.H);

    drawLightningOverlay(c, flash);
    drawBeamGlow(c, shX, shY);
    drawScreenBlips(c, flash);

    // Второй слой тумана — уже поверх тьмы
    drawFogLayer(c, 1, t);

    // Рассветное высветление в победном финале
    if (game.dawn > 0) {
      c.save();
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.globalCompositeOperation = 'screen';
      const g = c.createLinearGradient(0, s.y, 0, s.y + s.h);
      g.addColorStop(0, 'rgba(150,184,214,' + (0.2 * game.dawn).toFixed(3) + ')');
      g.addColorStop(0.55, 'rgba(182,188,196,' + (0.1 * game.dawn).toFixed(3) + ')');
      g.addColorStop(1, 'rgba(240,176,126,' + (0.12 * game.dawn).toFixed(3) + ')');
      c.fillStyle = g;
      c.fillRect(0, s.y, view.W, s.h);
      c.restore();
    }

    drawRain(c);
    drawPointerReticle(c);

    // Красная/тёплая вспышка урона
    if (game.damageFlash > 0.01) {
      c.save();
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const g = c.createRadialGradient(view.W / 2, view.H * 0.45, view.W * 0.2, view.W / 2, view.H * 0.45, view.W * 0.72);
      g.addColorStop(0, 'rgba(255,82,58,0)');
      g.addColorStop(1, 'rgba(255,82,58,' + (game.damageFlash * 0.42).toFixed(3) + ')');
      c.fillStyle = g;
      c.fillRect(0, 0, view.W, view.H);
      c.restore();
    }
    if (game.acceptFlash > 0.01) {
      c.save();
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      c.globalCompositeOperation = 'screen';
      c.fillStyle = 'rgba(90,214,190,' + (game.acceptFlash * 0.06).toFixed(3) + ')';
      c.fillRect(0, s.y, view.W, s.h);
      c.restore();
    }

    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
  }

  // -------------------------------------------------------------------------
  // Приборы: стрелочный датчик заряда и осциллограф
  // -------------------------------------------------------------------------
  function drawGauge() {
    const cctx = inst.gauge.ctx;
    if (!cctx) return;
    const w = inst.gauge.w, h = inst.gauge.h, dpr = view.dpr;
    cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cctx.clearRect(0, 0, w, h);

    const cx = w / 2, cy = h * 0.445, R = Math.min(w * 0.31, h * 0.335);
    const start = (150 * Math.PI) / 180;
    const sweep = (240 * Math.PI) / 180;
    const p = clamp(game.displayEnergy / 100, 0, 1);
    const t = game.visTime;

    // Внешняя латунная дуга
    cctx.beginPath();
    cctx.arc(cx, cy, R + 3, start - 0.1, start + sweep + 0.1);
    cctx.strokeStyle = 'rgba(189,138,77,0.34)'; cctx.lineWidth = 1.2; cctx.stroke();

    // Дорожка шкалы
    cctx.beginPath();
    cctx.arc(cx, cy, R, start, start + sweep);
    cctx.strokeStyle = 'rgba(150,180,195,0.18)'; cctx.lineWidth = 7; cctx.lineCap = 'round'; cctx.stroke();

    // Красная зона 0–20 %
    cctx.beginPath();
    cctx.arc(cx, cy, R, start, start + sweep * 0.2);
    cctx.strokeStyle = 'rgba(255,113,93,0.36)'; cctx.lineWidth = 3; cctx.stroke();

    // Заполненная дуга
    if (p > 0.004) {
      const g = cctx.createLinearGradient(cx - R, 0, cx + R, 0);
      g.addColorStop(0, '#ff715d');
      g.addColorStop(0.28, '#ffb25e');
      g.addColorStop(0.62, '#ffd27d');
      g.addColorStop(1, '#6ee6d3');
      cctx.beginPath();
      cctx.arc(cx, cy, R, start, start + sweep * p);
      cctx.strokeStyle = g; cctx.lineWidth = 5.2; cctx.lineCap = 'round';
      cctx.shadowColor = p < 0.2 ? 'rgba(255,113,93,0.6)' : 'rgba(255,196,107,0.4)';
      cctx.shadowBlur = 8;
      cctx.stroke();
      cctx.shadowBlur = 0;
    }

    // Деления
    for (let i = 0; i <= 20; i++) {
      const a = start + (sweep * i) / 20;
      const major = i % 4 === 0;
      const r1 = R + 8, r2 = R + (major ? 14 : 11.5);
      cctx.beginPath();
      cctx.moveTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1);
      cctx.lineTo(cx + Math.cos(a) * r2, cy + Math.sin(a) * r2);
      cctx.strokeStyle = major ? 'rgba(224,236,242,0.6)' : 'rgba(164,190,205,0.3)';
      cctx.lineWidth = major ? 1.5 : 1;
      cctx.stroke();
    }

    // Подписи краёв шкалы
    cctx.font = '700 8px Consolas, monospace';
    cctx.fillStyle = 'rgba(176,198,210,0.6)';
    cctx.textAlign = 'center'; cctx.textBaseline = 'middle';
    const a0 = start + 0.12, a1 = start + sweep - 0.12;
    cctx.fillText('0', cx + Math.cos(a0) * (R - 9), cy + Math.sin(a0) * (R - 9));
    cctx.fillText('100', cx + Math.cos(a1) * (R - 10), cy + Math.sin(a1) * (R - 10));

    // Стрелка (с лёгким дрожанием)
    const needleAngle = start + sweep * p + Math.sin(t * 31) * 0.012 * (game.energy < 22 ? 3.5 : 1);
    const dx = Math.cos(needleAngle), dy = Math.sin(needleAngle);
    cctx.lineCap = 'round';
    cctx.beginPath();
    cctx.moveTo(cx - dx * 8 + 1.2, cy - dy * 8 + 1.6);
    cctx.lineTo(cx + dx * (R - 6) + 1.2, cy + dy * (R - 6) + 1.6);
    cctx.strokeStyle = 'rgba(0,0,0,0.45)'; cctx.lineWidth = 3; cctx.stroke();
    cctx.beginPath();
    cctx.moveTo(cx - dx * 8, cy - dy * 8);
    cctx.lineTo(cx + dx * (R - 6), cy + dy * (R - 6));
    cctx.strokeStyle = game.energy < 20 && !game.blackout ? '#ff9c8d' : '#ffe2b5';
    cctx.lineWidth = 2.2; cctx.stroke();

    // Ступица
    cctx.beginPath(); cctx.arc(cx, cy, 6.4, 0, TAU);
    cctx.fillStyle = '#1a242c'; cctx.fill();
    cctx.strokeStyle = 'rgba(200,154,94,0.75)'; cctx.lineWidth = 1.4; cctx.stroke();
    cctx.beginPath(); cctx.arc(cx, cy, 2, 0, TAU);
    cctx.fillStyle = '#f0c27e'; cctx.fill();
  }

  function drawScope() {
    const cctx = inst.scope.ctx;
    if (!cctx) return;
    const w = inst.scope.w, h = inst.scope.h, dpr = view.dpr;
    cctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cctx.clearRect(0, 0, w, h);

    const g = cctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#061a16'); g.addColorStop(0.5, '#04120f'); g.addColorStop(1, '#030d0b');
    cctx.fillStyle = g; cctx.fillRect(0, 0, w, h);

    // Сетка
    cctx.strokeStyle = 'rgba(110,230,211,0.075)'; cctx.lineWidth = 1;
    const step = 28;
    for (let x = step; x < w; x += step) {
      cctx.beginPath(); cctx.moveTo(Math.round(x) + 0.5, 0); cctx.lineTo(Math.round(x) + 0.5, h); cctx.stroke();
    }
    for (let y = step; y < h; y += step) {
      cctx.beginPath(); cctx.moveTo(0, Math.round(y) + 0.5); cctx.lineTo(w, Math.round(y) + 0.5); cctx.stroke();
    }
    cctx.strokeStyle = 'rgba(110,230,211,0.16)';
    cctx.beginPath(); cctx.moveTo(0, Math.round(h * 0.56) + 0.5); cctx.lineTo(w, Math.round(h * 0.56) + 0.5); cctx.stroke();

    // Луч
    const samples = scopeState.samples, N = samples.length;
    const xStep = w / (N - 1), yMid = h * 0.58, amp = h * 0.29;
    cctx.beginPath();
    for (let i = 0; i < N; i++) {
      const x = i * xStep, y = yMid - clamp(samples[i], -1, 1) * amp;
      if (i === 0) cctx.moveTo(x, y); else cctx.lineTo(x, y);
    }
    cctx.lineJoin = 'round'; cctx.lineCap = 'round';
    cctx.shadowColor = 'rgba(110,230,211,0.85)'; cctx.shadowBlur = 9;
    cctx.strokeStyle = radio.toneActive ? '#b6fff3' : '#6fdccd';
    cctx.lineWidth = radio.toneActive ? 1.9 : 1.4;
    cctx.stroke();
    cctx.shadowBlur = 0;

    // Светящаяся точка на конце развёртки
    const last = clamp(samples[N - 1], -1, 1);
    const lx = (N - 1) * xStep, ly = yMid - last * amp;
    cctx.beginPath(); cctx.arc(lx, ly, 2.4, 0, TAU);
    cctx.fillStyle = '#d6fff8'; cctx.fill();
  }

  function updateScope(dt) {
    if (game.state === 'paused') return;
    const tone = radio.toneActive && game.state === 'playing';
    scopeState.phase += dt * TAU * 8.2;
    for (let k = 0; k < 2; k++) {
      let v;
      if (tone) {
        v = Math.sin(scopeState.phase + k * 0.95) * (0.72 + 0.1 * Math.sin(game.visTime * 33 + k))
          + Math.sin(scopeState.phase * 2.01 + k) * 0.07;
      } else {
        v = (Math.random() - 0.5) * 0.05 + Math.sin(game.visTime * 2.1 + k) * 0.012;
        if (game.blackout) v = (Math.random() - 0.5) * 0.022;
      }
      scopeState.samples.shift();
      scopeState.samples.push(clamp(v, -1, 1));
    }
  }

  // -------------------------------------------------------------------------
  // Интерфейс: сообщения, шпаргалка, звук
  // -------------------------------------------------------------------------
  const flashTimers = new WeakMap();
  function flashClass(el, cls, ms) {
    if (!el) return;
    const prev = flashTimers.get(el);
    if (prev) clearTimeout(prev);
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
    const id = window.setTimeout(() => {
      el.classList.remove(cls);
      if (flashTimers.get(el) === id) flashTimers.delete(el);
    }, ms);
    flashTimers.set(el, id);
  }

  function showToast(message, tone = 'warn', duration = 3200) {
    const el = els.toast;
    if (!el) return;
    window.clearTimeout(toastTimeout);
    el.textContent = message;
    el.dataset.tone = tone;
    el.classList.add('is-visible');
    toastTimeout = window.setTimeout(() => { el.classList.remove('is-visible'); }, duration);
  }

  function hideToast() {
    window.clearTimeout(toastTimeout);
    if (els.toast) els.toast.classList.remove('is-visible');
  }

  function buildMorseSheet() {
    const grid = els.morseGrid;
    if (!grid) return;
    const frag = document.createDocumentFragment();
    MORSE_TABLE.forEach((item) => {
      const cell = document.createElement('div');
      cell.className = 'morse-item' + (item.digit ? ' is-digit' : '');
      cell.dataset.letter = item.letter;
      const b = document.createElement('b'); b.textContent = item.letter;
      const s = document.createElement('span'); s.textContent = item.pattern;
      cell.appendChild(b); cell.appendChild(s);
      frag.appendChild(cell);
    });
    grid.appendChild(frag);
  }

  function setSheetHighlight(code) {
    if (!els.morseGrid) return;
    const letters = code ? Array.from(new Set(Array.from(code))) : [];
    els.morseGrid.querySelectorAll('.morse-item').forEach((cell) => {
      cell.classList.toggle('is-used', letters.includes(cell.dataset.letter));
    });
  }

  function syncSoundUI() {
    const btn = els.soundToggleBtn, txt = els.soundToggleText;
    if (!btn || !txt) return;
    if (audio.failed) {
      btn.disabled = true;
      btn.setAttribute('aria-pressed', 'false');
      txt.textContent = 'Звук недоступен';
      return;
    }
    btn.disabled = false;
    const on = !game.muted;
    btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    txt.textContent = on ? 'Звук включён' : 'Звук выключен';
  }

  function unlockAudio() {
    audio.init();
    if (audio.ready) {
      audio.setScene(game.state === 'victory' || game.state === 'defeat' ? 'ended' : game.state);
      audio.setMuted(game.muted);
      audio.setGenerator(game.state === 'playing' && !game.blackout);
    }
    syncSoundUI();
  }

  function toggleSound() {
    if (!audio.ctx) unlockAudio();
    if (!audio.ctx) { syncSoundUI(); return; }
    if (audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {});
    game.muted = !game.muted;
    audio.setMuted(game.muted);
    syncSoundUI();
  }

  // -------------------------------------------------------------------------
  // Радиосвязь: приём и лента
  // -------------------------------------------------------------------------
  function buildSignal(code) {
    const tokens = [];
    let t = 0;
    const letters = Array.from(code);
    letters.forEach((ch, li) => {
      const marks = Array.from(MORSE[ch] || '');
      marks.forEach((mark, mi) => {
        const dur = mark === '·' ? DOT : DASH;
        tokens.push({ type: 'mark', mark, letter: li, start: t, end: t + dur });
        t += dur;
        if (mi < marks.length - 1) {
          tokens.push({ type: 'gap', gap: 'intra', start: t, end: t + GAP_INTRA });
          t += GAP_INTRA;
        } else if (li < letters.length - 1) {
          tokens.push({ type: 'gap', gap: 'letter', start: t, end: t + GAP_LETTER });
          t += GAP_LETTER;
        }
      });
    });
    return { tokens, total: t };
  }

  function fillReceivedForCode(ship) {
    radio.received = [];
    const letters = Array.from(ship.code);
    letters.forEach((ch, li) => {
      Array.from(MORSE[ch] || '').forEach((mark) => radio.received.push({ mark, letter: li }));
    });
  }

  function renderIncomingTape() {
    const el = els.incomingTape;
    if (!el) return;
    el.textContent = '';
    el.className = 'incoming-tape';
    if (radio.tapeClass) radio.tapeClass.split(' ').forEach((cls) => { if (cls) el.classList.add(cls); });
    if (!radio.received.length) {
      const span = document.createElement('span');
      span.className = 'tape-idle';
      span.textContent = radio.ship ? '· · ·' : '— · —';
      el.appendChild(span);
      return;
    }
    let lastLetter = -1;
    radio.received.forEach((item) => {
      if (lastLetter !== -1 && item.letter !== lastLetter) {
        const gap = document.createElement('span');
        gap.className = 'tape-gap';
        gap.setAttribute('aria-hidden', 'true');
        el.appendChild(gap);
      }
      const mark = document.createElement('span');
      mark.className = 'tape-mark';
      mark.textContent = item.mark;
      el.appendChild(mark);
      lastLetter = item.letter;
    });
  }

  function setSender(text) { setText(els.radioSender, text); }

  function setRadioStatus(tone, text) {
    if (els.radioStatus) {
      els.radioStatus.dataset.tone = tone;
      setText(els.radioStatus, text);
    }
  }

  function stopRadioTone() {
    radio.toneActive = false;
    if (radio.lastTone) {
      audio.setRadioTone(false);
      radio.lastTone = false;
    }
  }

  function clearRadio(resetUI = true) {
    stopRadioTone();
    radio.ship = null; radio.events = []; radio.total = 0; radio.time = 0; radio.tokenIdx = 0;
    radio.playing = false; radio.completed = false; radio.repeatIn = 0; radio.received = [];
    radio.inputLock = 0; radio.tapeClass = ''; radio.clearInputOnReplay = false;
    if (resetUI) {
      setSheetHighlight(null);
      setSender('ЭФИР МОЛЧИТ');
      setRadioStatus('idle', 'НЕТ ВЫЗОВА');
      renderIncomingTape();
      setText(els.tapeWait, '');
    }
  }

  function startReception(ship, isReplay = false) {
    stopRadioTone();
    radio.ship = ship;
    radio.events = (buildSignal(ship.code)).tokens;
    radio.total = radio.events.reduce((mx, tk) => Math.max(mx, tk.end), 0);
    radio.time = 0; radio.tokenIdx = 0; radio.received = [];
    radio.playing = true; radio.completed = false; radio.repeatIn = 0; radio.inputLock = 0; radio.tapeClass = ''; radio.clearInputOnReplay = false;
    renderIncomingTape();
    setSender('«' + ship.name + '» · 2182 кГц');
    setRadioStatus('rx', isReplay ? 'ПОВТОР ПЕРЕДАЧИ' : 'ПРИЁМ КОДА…');
    setSheetHighlight(ship.code);
    if (!isReplay) audio.horn(1.0, 86, 0.12);
  }

  function replayReception(ship, statusText) {
    // Плановый повтор сигнала не трогает уже набранную оператором посылку.
    // Очистка происходит только после ошибочного ответа.
    if (radio.clearInputOnReplay) {
      radio.clearInputOnReplay = false;
      clearInputMarks();
    }
    stopRadioTone();
    radio.events = (buildSignal(ship.code)).tokens;
    radio.time = 0; radio.tokenIdx = 0; radio.received = [];
    radio.playing = true; radio.completed = false; radio.repeatIn = 0; radio.inputLock = 0; radio.tapeClass = '';
    renderIncomingTape();
    setSender('«' + ship.name + '» · 2182 кГц');
    setRadioStatus('rx', statusText || 'ПОВТОР ПЕРЕДАЧИ');
    setSheetHighlight(ship.code);
  }

  function updateRadio(dt) {
    if (radio.inputLock > 0) radio.inputLock = Math.max(0, radio.inputLock - dt);
    if (!radio.ship || radio.ship.state !== 'awaiting') {
      if (radio.toneActive || radio.lastTone) stopRadioTone();
      return;
    }
    const ship = radio.ship;

    if (radio.playing) {
      radio.time += dt;
      while (radio.tokenIdx < radio.events.length && radio.time >= radio.events[radio.tokenIdx].end) {
        const tok = radio.events[radio.tokenIdx];
        if (tok.type === 'mark') {
          radio.received.push({ mark: tok.mark, letter: tok.letter });
          renderIncomingTape();
        }
        radio.tokenIdx++;
      }
      let active = false;
      if (radio.tokenIdx < radio.events.length) {
        const tok = radio.events[radio.tokenIdx];
        active = tok.type === 'mark' && radio.time >= tok.start && radio.time < tok.end;
      }
      radio.toneActive = active;
      if (active !== radio.lastTone) {
        audio.setRadioTone(active);
        radio.lastTone = active;
      }
      if (radio.time >= radio.total) {
        radio.playing = false; radio.completed = true; radio.repeatIn = REPEAT_DELAY;
        radio.tapeClass = 'has-signal is-ready';
        stopRadioTone();
        setRadioStatus('ready', 'ПОВТОРИТЕ НА КЛЮЧЕ');
        renderIncomingTape();
      }
    } else {
      if (radio.toneActive || radio.lastTone) stopRadioTone();
      if (radio.completed && radio.repeatIn > 0 && !game.blackout && !game.pendingEnd) {
        radio.repeatIn -= dt;
        if (radio.repeatIn <= 0) replayReception(ship, 'ПОВТОР ПЕРЕДАЧИ');
      }
    }
  }

  // -------------------------------------------------------------------------
  // Телеграфный ключ и ввод кода
  // -------------------------------------------------------------------------
  els.inputBox = document.querySelector('.input-box');

  function getAwaitingShip() {
    for (const ship of game.ships) if (ship.state === 'awaiting') return ship;
    return null;
  }

  function canTelegraph() {
    return game.state === 'playing' && !game.pendingEnd && !game.blackout &&
      radio.inputLock <= 0 && audio !== null && getAwaitingShip() !== null;
  }

  function updateInputTimerUI() {
    if (!els.inputTimer) return;
    let text = '';
    if (input.keyDown) text = 'КЛЮЧ НАЖАТ';
    else if (input.marks.length && input.timer > 0) text = 'сверка через ' + Math.max(1, Math.ceil(input.timer)) + ' с';
    setText(els.inputTimer, text);
  }

  function renderInput() {
    if (!els.inputMarks || !els.inputDecoded) return;
    const groups = input.letters.map((letter) => letter.join(' '));
    setText(els.inputMarks, groups.length ? groups.join('   ') : '—');
    const decoded = input.letters.map((letter) => decodeMarks(letter.join('')) || '…');
    setText(els.inputDecoded, 'Разбор: ' + (decoded.length ? decoded.join(' ') : '—'));
  }

  function clearInputMarks(render = true) {
    input.marks = []; input.letters = []; input.timer = 0; input.lastUp = 0;
    if (render) { renderInput(); updateInputTimerUI(); }
  }

  function flashInputBox(cls, ms) {
    flashClass(els.inputBox, cls, ms);
  }

  function startKeyPress() {
    if (game.state !== 'playing' || game.pendingEnd) return;
    if (input.keyDown) return;
    input.keyDown = true;
    input.active = canTelegraph();
    input.downTime = performance.now() / 1000;
    els.morseKey.classList.add('is-down');
    audio.keyDown(input.active);
    if (input.active) {
      input.timer = 0;
      updateInputTimerUI();
    }
  }

  function endKeyPress() {
    if (!input.keyDown) return;
    input.keyDown = false;
    els.morseKey.classList.remove('is-down');
    const wasActive = input.active;
    input.active = false;
    audio.keyUp(wasActive);
    if (!wasActive) {
      if (game.state === 'playing' && !game.blackout && !getAwaitingShip()) {
        const now = performance.now();
        if (now - (game.lastNoCallHint || 0) > 1800) {
          game.lastNoCallHint = now;
          flashInputBox('is-error', 300);
          showToast('Эфир молчит. Ключ сработает, когда корабль запросит код.', 'warn', 2200);
        }
      }
      return;
    }
    if (game.state !== 'playing' || game.pendingEnd || game.blackout || !getAwaitingShip()) return;
    if (radio.inputLock > 0) return;
    const now = performance.now() / 1000;
    const dur = Math.max(0.01, now - input.downTime);
    const mark = dur < DOT_MAX ? '·' : '—';
    if (input.marks.length > 0 && now - input.lastUp > INPUT_LETTER_GAP) input.letters.push([]);
    if (input.letters.length === 0) input.letters.push([]);
    input.letters[input.letters.length - 1].push(mark);
    input.marks.push(mark);
    input.lastUp = now;
    input.timer = INPUT_CHECK_DELAY;
    if (els.inputBox) els.inputBox.classList.remove('is-ok', 'is-error');
    renderInput();
    updateInputTimerUI();
  }

  function cancelKeyPress() {
    if (!input.keyDown) return;
    input.keyDown = false;
    input.active = false;
    els.morseKey.classList.remove('is-down');
    audio.setKeyTone(false);
    updateInputTimerUI();
  }

  function updateInput(dt) {
    if (game.state !== 'playing') return;
    if (input.marks.length === 0) {
      if (input.timer !== 0) { input.timer = 0; updateInputTimerUI(); }
      return;
    }
    if (input.keyDown) return;
    if (input.timer > 0) {
      input.timer -= dt;
      if (input.timer <= 0) {
        input.timer = 0;
        updateInputTimerUI();
        submitCode(false);
      } else updateInputTimerUI();
    }
  }

  function submitCode(manual) {
    if (game.state !== 'playing' || game.pendingEnd || game.blackout || radio.inputLock > 0) return;
    if (input.keyDown) { input.timer = 0; updateInputTimerUI(); return; }
    const ship = getAwaitingShip();
    if (!ship || radio.ship !== ship) {
      if (manual) flashInputBox('is-error', 320);
      return;
    }
    if (input.marks.length === 0) {
      if (manual) flashInputBox('is-error', 320);
      return;
    }
    input.timer = 0;
    updateInputTimerUI();
    const typed = input.marks.join('');
    game.stats.attempts++;
    if (typed === ship.expected) {
      game.stats.correct++;
      acceptCode(ship);
    } else {
      rejectCode(ship);
    }
  }

  // -------------------------------------------------------------------------
  // Корабли, курс и столкновения
  // -------------------------------------------------------------------------
  function distPointSeg(px, py, x1, y1, x2, y2) {
    const vx = x2 - x1, vy = y2 - y1;
    const len2 = vx * vx + vy * vy;
    if (len2 < 1e-6) return dist(px, py, x1, y1);
    const t = clamp(((px - x1) * vx + (py - y1) * vy) / len2, 0, 1);
    return dist(px, py, x1 + vx * t, y1 + vy * t);
  }

  function segmentClearOfReefs(x1, y1, x2, y2, clearance) {
    for (const r of reefs) {
      if (distPointSeg(r.x, r.y, x1, y1, x2, y2) < r.collR + clearance) return false;
    }
    return true;
  }

  function turnToward(cur, target, rate, dt) {
    const diff = normAngle(target - cur);
    const lim = rate * dt;
    return cur + clamp(diff, -lim, lim);
  }

  function assignGuidedPath(ship, forcedRouteIndex) {
    const pts = ship.lane.points;
    let targetIdx = null;
    if (forcedRouteIndex !== null && forcedRouteIndex !== undefined) {
      const fi = 1 + forcedRouteIndex;
      if (fi >= 1 && fi < pts.length) {
        const tp = pts[fi];
        if (segmentClearOfReefs(ship.x, ship.y, tp.x, tp.y, 3)) targetIdx = fi;
      }
    }
    if (targetIdx === null) {
      const cand = [];
      for (let i = 1; i < pts.length; i++) cand.push({ i, d: dist(ship.x, ship.y, pts[i].x, pts[i].y) });
      cand.sort((a, b) => a.d - b.d);
      let chosen = cand[0];
      for (const c of cand) {
        if (segmentClearOfReefs(ship.x, ship.y, pts[c.i].x, pts[c.i].y, 3)) { chosen = c; break; }
      }
      targetIdx = chosen.i;
    }
    const path = [{ x: ship.x, y: ship.y }];
    for (let i = targetIdx; i < pts.length; i++) path.push({ x: pts[i].x, y: pts[i].y });
    ship.path = path;
    ship.pathIndex = 1;
    ship.offCourse = false;
    ship.darkTime = 0;
  }

  function spawnShip() {
    const pool = lanes.filter((l) => l.index !== game.lastLane);
    const lane = pool.length ? pool[Math.floor(Math.random() * pool.length)] : lanes[Math.floor(Math.random() * lanes.length)];
    const usedNames = new Set(game.ships.map((s) => s.name));
    const name = SHIP_NAMES.find((n) => !usedNames.has(n)) || SHIP_NAMES[game.shipSeq % SHIP_NAMES.length];
    const code = CODE_WORDS[Math.floor(Math.random() * CODE_WORDS.length)];
    game.shipSeq++;
    const trap = lane.trap;
    const d = dist(lane.spawn.x, lane.spawn.y, trap.x, trap.y);
    const gap = Math.max(40, d - trap.collR - 3);
    const ship = {
      id: game.shipSeq, name, code, expected: codeToMarks(code).join(''), lane, trapReef: trap,
      x: lane.spawn.x, y: lane.spawn.y, heading: Math.atan2(trap.y - lane.spawn.y, trap.x - lane.spawn.x),
      waitTime: 0, driftSpeed: gap / WAIT_LIMIT, seed: (game.shipSeq * 0.377) % 1,
      state: 'awaiting', path: [], pathIndex: 1, offCourse: false, darkTime: 0,
      nextRoutePoint: null, dangerReef: null, guidedSpeed: 66 + Math.random() * 7
    };
    game.ships.push(ship);
    game.lastLane = lane.index;
    startReception(ship);
    showToast('В тумане — «' + name + '». Сигнал на 2182 кГц: примите код и ответьте ключом.', 'warn', 4300);
  }

  function canSpawn() {
    if (game.blackout || game.pendingEnd) return false;
    if (game.shiftTime > SHIFT_SECONDS - 23) return false;
    if (getAwaitingShip()) return false;
    let guided = 0;
    for (const s of game.ships) if (s.state === 'guided') guided++;
    return guided < 2;
  }

  function acceptCode(ship) {
    ship.state = 'guided';
    ship.offCourse = false;
    ship.darkTime = 0;
    ship.guidedAt = game.shiftTime;
    game.stats.escorted++;
    assignGuidedPath(ship, null);
    input.timer = 0;
    clearInputMarks();
    flashInputBox('is-ok', 1200);
    stopRadioTone();
    radio.playing = false; radio.completed = true; radio.repeatIn = 0; radio.clearInputOnReplay = false; radio.tapeClass = 'is-ok has-signal';
    fillReceivedForCode(ship);
    renderIncomingTape();
    setSender('«' + ship.name + '» · КУРС ПРИНЯТ');
    setRadioStatus('ok', 'КУРС ПОДТВЕРЖДЁН');
    setSheetHighlight(null);
    setText(els.tapeWait, '');
    audio.accept();
    audio.horn(0.7, 112, 0.075);
    game.acceptFlash = 0.85;
    game.spawnTimer = rand(5.2, 9.2);
    spawnRipple(ship.x, ship.y, 32, 0.9);
    showToast('«' + ship.name + '» принял код «' + ship.code + '» и лёг на безопасный курс.', 'good', 3600);
  }

  function rejectCode(ship) {
    stopRadioTone();
    radio.playing = false; radio.completed = true; radio.repeatIn = 0.92; radio.inputLock = 0.98;
    radio.clearInputOnReplay = true;
    radio.tapeClass = 'is-error has-signal';
    renderIncomingTape();
    setRadioStatus('error', 'НЕВЕРНЫЙ КОД · ПОВТОР');
    flashInputBox('is-error', 650);
    input.timer = 0;
    updateInputTimerUI();
    audio.error();
    showToast('Код не совпал. Сверьтесь со шпаргалкой — корабль повторит сигнал.', 'bad', 2700);
  }

  function arriveShip(ship) {
    ship.state = 'arrived';
    game.stats.arrived++;
    spawnRipple(PORT.dockX, PORT.dockY, 46, 1.3);
    spawnRipple(ship.x, ship.y, 30, 0.9);
    audio.arrival();
    showToast('«' + ship.name + '» ошвартовался в порту. Курс отработан.', 'good', 2700);
    if (radio.ship === ship) clearRadio(true);
  }

  function wreckShip(ship, reason) {
    if (ship.state === 'wrecked' || ship.state === 'arrived') return;
    const wasGuided = ship.state === 'guided';
    if (wasGuided) game.stats.escorted = Math.max(0, game.stats.escorted - 1);
    ship.state = 'wrecked';
    game.stats.wrecks++;
    game.wrecks.push({ x: ship.x, y: ship.y, heading: ship.heading, name: ship.name, t: game.visTime });
    if (game.wrecks.length > 6) game.wrecks.shift();
    game.impacts.push({ x: ship.x, y: ship.y, age: 0, dur: 1.15 });
    spawnWreckFx(ship.x, ship.y);
    game.shake = 1;
    game.damageFlash = 0.62;
    audio.wreck();

    let msg;
    if (reason === 'blackout') msg = '«' + ship.name + '» потерял курс в темноте и налетел на риф. Крушение ' + game.stats.wrecks + ' из 3.';
    else if (reason === 'timeout') msg = '«' + ship.name + '» не дождался ответа и разбился о риф. Крушение ' + game.stats.wrecks + ' из 3.';
    else msg = '«' + ship.name + '» разбился о риф. Крушение ' + game.stats.wrecks + ' из 3.';
    showToast(msg, 'bad', 4300);

    if (radio.ship === ship) {
      stopRadioTone();
      radio.ship = null; radio.events = []; radio.playing = false; radio.completed = false; radio.repeatIn = 0;
      radio.received = []; radio.tapeClass = ''; radio.inputLock = 0; radio.clearInputOnReplay = false;
      setSheetHighlight(null);
      setSender('«' + ship.name + '» · СИГНАЛ ПОТЕРЯН');
      setRadioStatus('error', 'КРУШЕНИЕ');
      renderIncomingTape();
      setText(els.tapeWait, '');
    }
    clearInputMarks();
    game.spawnTimer = Math.max(game.spawnTimer, 5.5);

    if (game.stats.wrecks >= 3 && !game.pendingEnd) {
      game.pendingEnd = { type: 'defeat', timer: 1.15 };
      cancelKeyPress();
      game.beam.flags.pointer = false; game.beam.flags.key = false; game.beam.flags.button = false;
      game.pumpHeld = false;
      els.primeBtn.classList.remove('is-pressed');
      stopRadioTone();
    }
  }

  function advanceGuided(ship, dt, speedMul) {
    if (ship.pathIndex >= ship.path.length) { arriveShip(ship); return false; }
    const target = ship.path[ship.pathIndex];
    const dx = target.x - ship.x, dy = target.y - ship.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.001) {
      ship.pathIndex++;
      if (ship.pathIndex >= ship.path.length) { arriveShip(ship); return false; }
      return true;
    }
    ship.heading = turnToward(ship.heading, Math.atan2(dy, dx), 2.4, dt);
    const step = ship.guidedSpeed * speedMul * dt;
    if (d <= step) {
      ship.x = target.x; ship.y = target.y; ship.pathIndex++;
      if (ship.pathIndex >= ship.path.length) { arriveShip(ship); return false; }
    } else {
      ship.x += (dx / d) * step; ship.y += (dy / d) * step;
    }
    return true;
  }

  function updateShips(dt) {
    let changed = false;
    for (let i = game.ships.length - 1; i >= 0; i--) {
      const ship = game.ships[i];
      if (ship.state === 'awaiting') {
        ship.waitTime += dt;
        const trap = ship.trapReef;
        const dx = trap.x - ship.x, dy = trap.y - ship.y;
        const d = Math.hypot(dx, dy);
        ship.heading = turnToward(ship.heading, Math.atan2(dy, dx), 0.75, dt);
        const step = ship.driftSpeed * dt;
        ship.x += Math.cos(ship.heading) * step;
        ship.y += Math.sin(ship.heading) * step;
        if (ship.waitTime >= WAIT_LIMIT || d <= trap.collR + 1.5) {
          wreckShip(ship, ship.waitTime >= WAIT_LIMIT ? 'timeout' : 'reef');
          changed = true;
        }
      } else if (ship.state === 'guided') {
        if (game.blackout) {
          ship.darkTime += dt;
          if (ship.darkTime > 2.2) {
            if (!ship.offCourse) {
              ship.offCourse = true;
              ship.nextRoutePoint = ship.path[ship.pathIndex] || null;
              let best = reefs[0], bestGap = Infinity;
              for (const r of reefs) {
                const gap = dist(ship.x, ship.y, r.x, r.y) - r.collR;
                if (gap > 0 && gap < bestGap) { bestGap = gap; best = r; }
              }
              ship.dangerReef = best;
            }
            const r = ship.dangerReef || reefs[0];
            const dx = r.x - ship.x, dy = r.y - ship.y;
            const d = Math.hypot(dx, dy);
            ship.heading = turnToward(ship.heading, Math.atan2(dy, dx), 1.6, dt);
            const step = 43 * dt;
            ship.x += Math.cos(ship.heading) * step;
            ship.y += Math.sin(ship.heading) * step;
            if (d <= r.collR + 2) {
              wreckShip(ship, 'blackout');
              changed = true;
            }
          } else if (!advanceGuided(ship, dt, 0.72)) {
            changed = true;
          }
        } else {
          if (ship.offCourse) {
            const idx = ship.nextRoutePoint ? ship.lane.points.indexOf(ship.nextRoutePoint) : -1;
            assignGuidedPath(ship, idx >= 1 ? idx - 1 : null);
            ship.dangerReef = null;
            ship.nextRoutePoint = null;
            spawnRipple(ship.x, ship.y, 26, 0.8);
          } else {
            ship.darkTime = 0;
          }
          if (!advanceGuided(ship, dt, 1)) changed = true;
        }
      }
    }
    if (changed) game.ships = game.ships.filter((s) => s.state !== 'wrecked' && s.state !== 'arrived');
  }

  // -------------------------------------------------------------------------
  // Генератор, энергия и чёрный выход
  // -------------------------------------------------------------------------
  function enterBlackout() {
    if (game.blackout) return;
    game.blackout = true;
    game.energy = 0;
    game.startup = 0;
    game.alarmTimer = 0.45;
    game.pumpCooldown = 0;
    stopRadioTone();
    audio.setGenerator(false);
    audio.blackoutAlarm();
    clearInputMarks();
    cancelKeyPress();
    game.damageFlash = Math.max(game.damageFlash, 0.3);
    if (radio.ship && radio.ship.state === 'awaiting') {
      radio.playing = false; radio.completed = true; radio.repeatIn = 0;
      radio.tapeClass = 'is-error has-signal';
      renderIncomingTape();
      setRadioStatus('error', 'НЕТ ПИТАНИЯ · ПЕРЕДАЧА СБИТА');
    }
    showToast('Энергия на нуле! Свет погас. Быстро запустите генератор — E или удерживайте кнопку.', 'bad', 4800);
  }

  function restorePower() {
    if (!game.blackout) return;
    game.blackout = false;
    game.startup = 0;
    game.energy = 48;
    game.alarmTimer = 0;
    game.pumpHoldTick = 0.35;
    audio.setGenerator(true);
    audio.powerUp();
    flashInputBox('is-ok', 900);
    showToast('Генератор запущен. Свет возвращается на воду.', 'good', 3200);
    const awaiting = getAwaitingShip();
    if (awaiting) {
      if (radio.ship !== awaiting) radio.ship = awaiting;
      replayReception(awaiting, 'ПОВТОР ПОСЛЕ СБОЯ ПИТАНИЯ');
    }
  }

  function activatePump(fromHold) {
    if (game.state !== 'playing' || game.pendingEnd) return;
    if (game.blackout) {
      if (fromHold) return;
      game.startup = Math.min(1, game.startup + 0.2);
      audio.pump();
      if (game.startup >= 0.999) { game.startup = 1; restorePower(); }
      return;
    }
    if (!fromHold && game.pumpCooldown > 0) return;
    if (game.energy >= 99.5) {
      if (!fromHold) flashClass(els.primeBtn, 'is-denied', 280);
      return;
    }
    const add = fromHold ? 3.2 : 5;
    game.energy = Math.min(100, game.energy + add);
    game.pumpHoldTick = 0.3;
    if (!fromHold) game.pumpCooldown = 0.28;
    audio.pump();
  }

  function updateGenerator(dt) {
    if (game.pumpCooldown > 0) game.pumpCooldown = Math.max(0, game.pumpCooldown - dt);
    if (game.blackout) {
      if (game.pumpHeld) {
        game.startup = Math.min(1, game.startup + 0.5 * dt);
        if (game.startup >= 1) { restorePower(); return; }
      }
      game.alarmTimer -= dt;
      if (game.alarmTimer <= 0) { audio.blackoutAlarm(); game.alarmTimer = 1.8; }
      return;
    }
    const b = currentBeam();
    const storm = 1 + 0.1 * (game.shiftTime / SHIFT_SECONDS);
    game.energy = Math.max(0, game.energy - b.drain * storm * dt);
    if (game.energy <= 0) { enterBlackout(); return; }
    if (game.energy < 22) {
      game.lowEnergyBeep -= dt;
      if (game.lowEnergyBeep <= 0) { audio.lowBeep(); game.lowEnergyBeep = 1.15; }
    } else {
      game.lowEnergyBeep = 0;
    }
    if (game.pumpHeld) {
      game.pumpHoldTick -= dt;
      if (game.pumpHoldTick <= 0) activatePump(true);
    }
  }

  // -------------------------------------------------------------------------
  // Ход смены, притягательный режим и финальная анимация
  // -------------------------------------------------------------------------
  function decayEffects(dt) {
    game.shake = Math.max(0, game.shake - dt * 2.7);
    game.damageFlash = Math.max(0, game.damageFlash - dt * 1.7);
    game.acceptFlash = Math.max(0, game.acceptFlash - dt * 1.9);
  }

  function beamNarrow() {
    const f = game.beam.flags;
    return !!(f.pointer || f.key || f.button);
  }

  function syncSpotUI() {
    const narrow = beamNarrow();
    const key = narrow ? 'n' : 'w';
    if (uiCache.spot === key) return;
    uiCache.spot = key;
    if (els.spotHold) {
      els.spotHold.classList.toggle('is-active', narrow);
      els.spotHold.setAttribute('aria-pressed', narrow ? 'true' : 'false');
    }
    setText(els.spotState, narrow ? 'УЗКИЙ' : 'ШИРОКИЙ');
  }

  function setNarrow(source, on) {
    game.beam.flags[source] = !!on;
    syncSpotUI();
  }

  function updateBeam(dt) {
    const b = game.beam;
    if (game.state === 'menu') {
      b.target = normAngle(2.28 + Math.sin(game.visTime * 0.33) * 1.05 + Math.sin(game.visTime * 0.12 + 1) * 0.26);
      b.angle = normAngle(b.angle + normAngle(b.target - b.angle) * Math.min(1, dt * 2.4));
    } else if (game.state === 'playing') {
      b.angle = normAngle(b.angle + normAngle(b.target - b.angle) * Math.min(1, dt * 7.6));
    } else if (game.state === 'victory' || game.state === 'defeat') {
      b.target = normAngle(2.3 + Math.sin(game.visTime * 0.25) * 0.5);
      b.angle = normAngle(b.angle + normAngle(b.target - b.angle) * Math.min(1, dt * 2.2));
    }
  }

  function updateAttractShips(dt) {
    if (!game.attractShips) return;
    for (const s of game.attractShips) {
      s.dist += s.speed * dt;
      if (s.dist > s.lane.length - 40) s.dist = 100 + s.id * 37;
      const p = sampleLaneAt(s.lane, s.dist);
      s.x = p.x; s.y = p.y; s.heading = p.heading;
    }
  }

  function updateMenu(dt) {
    game.visTime += dt;
    game.energy = 100;
    game.displayEnergy = lerp(game.displayEnergy, 100, Math.min(1, dt * 4));
    game.blackout = false;
    game.dawn = 0;
    updateBeam(dt);
    updateAttractShips(dt);
    updateWeather(dt);
    updateParticles(dt);
    decayEffects(dt);
  }

  function updateEnded(dt) {
    game.visTime += dt;
    updateBeam(dt);
    updateWeather(dt);
    updateParticles(dt);
    decayEffects(dt);
    if (game.state === 'victory') {
      game.dawn = Math.min(1, game.dawn + dt * 0.3);
      game.displayEnergy = lerp(game.displayEnergy, 72, Math.min(1, dt * 1.2));
    } else {
      game.dawn = Math.min(0.28, game.dawn + dt * 0.06);
      game.displayEnergy = lerp(game.displayEnergy, game.energy, Math.min(1, dt * 3));
    }
  }

  function updatePlaying(dt) {
    game.visTime += dt;
    decayEffects(dt);

    if (game.pendingEnd) {
      updateBeam(dt);
      updateWeather(dt);
      updateParticles(dt);
      game.displayEnergy = lerp(game.displayEnergy, game.energy, Math.min(1, dt * 5));
      game.pendingEnd.timer -= dt;
      if (game.pendingEnd.timer <= 0) {
        const type = game.pendingEnd.type;
        endGame(type);
      }
      return;
    }

    const b = game.beam;
    const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (dir !== 0) b.target = normAngle(b.target + dir * 2.05 * dt);

    game.shiftTime += dt;
    if (game.shiftTime >= SHIFT_SECONDS) {
      game.shiftTime = SHIFT_SECONDS;
      endGame('victory');
      return;
    }

    updateGenerator(dt);
    if (game.state !== 'playing' || game.pendingEnd) { updateWeather(dt); updateParticles(dt); updateBeam(dt); return; }

    updateInput(dt);
    updateRadio(dt);
    if (game.state !== 'playing') return;
    updateShips(dt);
    if (game.state !== 'playing') return;

    if (!game.pendingEnd) {
      game.spawnTimer -= dt;
      if (game.spawnTimer <= 0 && canSpawn()) {
        spawnShip();
        game.spawnTimer = rand(4.8, 8.4);
      }
    }

    updateBeam(dt);
    updateWeather(dt);
    updateParticles(dt);
    game.displayEnergy = lerp(game.displayEnergy, game.energy, Math.min(1, dt * 5));
    syncSpotUI();
  }

  // -------------------------------------------------------------------------
  // HUD и синхронизация интерфейса
  // -------------------------------------------------------------------------
  function plural(n, forms) {
    const n10 = n % 10, n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return forms[0];
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return forms[1];
    return forms[2];
  }

  function shiftRemainingText() {
    const totalMin = Math.floor((clamp(game.shiftTime, 0, SHIFT_SECONDS) / SHIFT_SECONDS) * 360);
    const leftMin = Math.max(0, 360 - totalMin);
    if (leftMin <= 0) return 'меньше минуты';
    const hours = Math.floor(leftMin / 60), mins = leftMin % 60;
    if (hours > 0 && mins > 0) return hours + ' ч ' + mins + ' мин';
    if (hours > 0) return hours + ' ч';
    return mins + ' мин';
  }

  function syncHUD() {
    const totalMin = Math.floor((clamp(game.shiftTime, 0, SHIFT_SECONDS) / SHIFT_SECONDS) * 360);
    const hh = String(Math.floor(totalMin / 60)).padStart(2, '0');
    const mm = String(totalMin % 60).padStart(2, '0');
    setText(els.clockTime, hh + ':' + mm);

    const pct = Math.round((clamp(game.shiftTime, 0, SHIFT_SECONDS) / SHIFT_SECONDS) * 1000) / 10;
    if (uiCache.pct !== pct) {
      uiCache.pct = pct;
      if (els.clockFill) els.clockFill.style.width = pct + '%';
    }

    setText(els.savedCount, String(game.stats.escorted));

    const wrecks = game.stats.wrecks;
    if (uiCache.wrecks !== wrecks) {
      uiCache.wrecks = wrecks;
      if (els.repPips) {
        Array.from(els.repPips.children).forEach((pip, i) => pip.classList.toggle('lost', i < wrecks));
      }
      setText(els.repText, (3 - Math.min(3, wrecks)) + ' из 3');
    }

    setText(els.energyValue, String(Math.round(game.energy)));

    let level = 'ok', ptext = 'СЕТЬ В НОРМЕ';
    if (game.blackout) { level = 'off'; ptext = 'НЕТ ПИТАНИЯ · ЗАПУСТИТЕ ГЕНЕРАТОР'; }
    else if (game.energy < 22) { level = 'low'; ptext = 'ЗАРЯД НА ИСХОДЕ'; }
    if (uiCache.powerLevel !== level || uiCache.powerText !== ptext) {
      uiCache.powerLevel = level; uiCache.powerText = ptext;
      if (els.powerState) els.powerState.dataset.level = level;
      setText(els.powerStateText, ptext);
    }

    const mode = game.blackout ? 'start' : 'normal';
    if (uiCache.primeMode !== mode) {
      uiCache.primeMode = mode;
      if (els.primeBtn) els.primeBtn.dataset.mode = mode;
    }
    if (game.blackout) {
      const remaining = Math.max(1, Math.ceil((1 - game.startup) / 0.2 - 1e-6));
      setText(els.primeLabel, 'Запустить генератор');
      setText(els.primeHint, 'E или удерживайте · ещё ' + remaining + ' ' + plural(remaining, ['нажатие', 'нажатия', 'нажатий']));
      const prog = Math.round(game.startup * 100);
      if (uiCache.primeProg !== prog) {
        uiCache.primeProg = prog;
        if (els.primeProgress) els.primeProgress.style.width = prog + '%';
      }
    } else {
      setText(els.primeLabel, 'Подкачать генератор');
      setText(els.primeHint, 'E или клик · +5% за подкачку');
      if (uiCache.primeProg !== 0) {
        uiCache.primeProg = 0;
        if (els.primeProgress) els.primeProgress.style.width = '0%';
      }
    }

    syncSpotUI();

    const awaiting = getAwaitingShip();
    let waitKey = '';
    if (awaiting) waitKey = Math.max(0, Math.ceil(WAIT_LIMIT - awaiting.waitTime)) + '|' + (WAIT_LIMIT - awaiting.waitTime <= 10 ? 'u' : 'n');
    if (uiCache.waitKey !== waitKey) {
      uiCache.waitKey = waitKey;
      if (awaiting) {
        const rem = Math.max(0, Math.ceil(WAIT_LIMIT - awaiting.waitTime));
        setText(els.tapeWait, rem + ' с');
        if (els.tapeWait) els.tapeWait.classList.toggle('is-urgent', rem <= 10);
      } else {
        setText(els.tapeWait, '');
        if (els.tapeWait) els.tapeWait.classList.remove('is-urgent');
      }
    }
  }

  // -------------------------------------------------------------------------
  // Сброс, старт, пауза и финал
  // -------------------------------------------------------------------------
  function focusCanvas() {
    try {
      if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur();
      canvas.focus({ preventScroll: true });
    } catch (err) { /* фокус не критичен для игры */ }
  }

  function releaseHeldInputs() {
    cancelKeyPress();
    input.active = false;
    keys.left = false; keys.right = false;
    game.pumpHeld = false;
    if (els.primeBtn) els.primeBtn.classList.remove('is-pressed');
    game.pointerHeld = false;
    game.beam.flags.pointer = false;
    game.beam.flags.key = false;
    game.beam.flags.button = false;
    syncSpotUI();
  }

  function resetGame() {
    releaseHeldInputs();
    stopRadioTone();
    clearInputMarks();

    radio.ship = null; radio.events = []; radio.total = 0; radio.time = 0; radio.tokenIdx = 0;
    radio.playing = false; radio.completed = false; radio.repeatIn = 0; radio.received = [];
    radio.inputLock = 0; radio.tapeClass = ''; radio.clearInputOnReplay = false; radio.lastTone = false; radio.toneActive = false;
    setSheetHighlight(null);
    setSender('ЭФИР МОЛЧИТ');
    setRadioStatus('idle', 'НЕТ ВЫЗОВА');
    renderIncomingTape();
    setText(els.tapeWait, '');
    if (els.tapeWait) els.tapeWait.classList.remove('is-urgent');
    renderInput();
    setText(els.inputTimer, '');
    if (els.inputBox) els.inputBox.classList.remove('is-ok', 'is-error');
    if (els.primeBtn) els.primeBtn.classList.remove('is-pressed', 'is-denied');
    if (els.toast) els.toast.classList.remove('is-visible');

    game.shiftTime = 0;
    game.energy = 86;
    game.displayEnergy = 86;
    game.blackout = false;
    game.startup = 0;
    game.stats = { escorted: 0, arrived: 0, wrecks: 0, attempts: 0, correct: 0 };
    game.ships = [];
    game.wrecks = [];
    game.particles = [];
    game.impacts = [];
    game.spawnTimer = 4.3;
    game.shipSeq = 0;
    game.lastLane = -1;
    game.pendingEnd = null;
    game.dawn = 0;
    game.shake = 0;
    game.damageFlash = 0;
    game.acceptFlash = 0;
    game.lowEnergyBeep = 0;
    game.alarmTimer = 0;
    game.pumpHeld = false;
    game.pumpHoldTick = 0;
    game.pumpCooldown = 0;
    game.lastNoCallHint = 0;
    game.beam.angle = 2.3;
    game.beam.target = 2.3;
    game.beam.flags = { pointer: false, key: false, button: false };
    game.pointer.active = false;
    game.pointerHeld = false;
    game.lightning.t = 999;
    game.lightning.next = rand(3.8, 6.8);
    game.lightning.bolt = [];
    game.lightning.branches = [];
    ripples = [];
    rippleTimer = 0;
    scopeState.phase = 0;
    scopeState.samples.fill(0);

    for (const k in uiCache) delete uiCache[k];
    syncSpotUI();
    syncHUD();
  }

  function startGame() {
    unlockAudio();
    resetGame();
    game.state = 'playing';
    document.body.dataset.state = 'playing';
    els.startScreen.hidden = true;
    els.pauseScreen.hidden = true;
    els.endScreen.hidden = true;
    if (els.endCard) els.endCard.classList.remove('is-victory', 'is-defeat');
    computeStage();
    resizeInstruments();
    if (audio.ready) {
      audio.setScene('playing');
      audio.setMuted(game.muted);
      audio.setGenerator(true);
    }
    syncHUD();
    syncSoundUI();
    hideToast();
    showToast('Смена принята. Слушайте эфир: первый корабль появится в тумане.', 'warn', 4200);
    focusCanvas();
  }

  function pauseGame() {
    if (game.state !== 'playing' || game.pendingEnd) return;
    releaseHeldInputs();
    stopRadioTone();
    game.state = 'paused';
    document.body.dataset.state = 'paused';
    if (els.pauseScreen) els.pauseScreen.hidden = false;
    if (audio.ready) {
      audio.setKeyTone(false);
      audio.setScene('paused');
    }
    syncSoundUI();
    window.setTimeout(() => {
      if (game.state === 'paused' && els.resumeBtn) {
        try { els.resumeBtn.focus({ preventScroll: true }); } catch (err) { /* ... */ }
      }
    }, 40);
  }

  function resumeGame() {
    if (game.state !== 'paused') return;
    game.state = 'playing';
    document.body.dataset.state = 'playing';
    if (els.pauseScreen) els.pauseScreen.hidden = true;
    if (audio.ready) {
      audio.setScene('playing');
      audio.setMuted(game.muted);
      audio.setGenerator(!game.blackout);
    }
    syncSoundUI();
    focusCanvas();
  }

  function endGame(type) {
    if (game.state === 'victory' || game.state === 'defeat') return;
    const isWin = type === 'victory';
    if (isWin) game.shiftTime = SHIFT_SECONDS;
    game.state = isWin ? 'victory' : 'defeat';
    game.pendingEnd = null;
    document.body.dataset.state = 'ended';
    releaseHeldInputs();
    stopRadioTone();
    hideToast();
    if (audio.ready) {
      audio.setRadioTone(false);
      audio.setKeyTone(false);
      audio.setGenerator(false);
      audio.setScene('ended');
    }

    const guidedActive = game.ships.filter((s) => s.state === 'guided').length;
    const attempts = game.stats.attempts, correct = game.stats.correct;
    const accuracy = attempts > 0 ? Math.round((correct / attempts) * 100) + '%' : '—';
    const saved = game.stats.escorted;
    const arrived = game.stats.arrived + (isWin ? guidedActive : 0);

    if (els.endCard) {
      els.endCard.classList.toggle('is-victory', isWin);
      els.endCard.classList.toggle('is-defeat', !isWin);
    }
    if (els.endEyebrow) els.endEyebrow.innerHTML = '<span></span>' + (isWin ? 'Смена принята · 06:00' : 'Третий корабль потерян');
    setText(els.endTitle, isWin ? 'Рассвет на мысе' : 'Смена провалена');
    setText(els.endEpigraph, isWin
      ? 'Туман отступает. Над северным мысом занимается серый рассвет, и порт встречает последние суда.'
      : 'Море забрало своё. Ещё до рассвета мыс получил третье судно — вахта окончена.');
    setText(els.endSaved, String(saved));
    setText(els.endWrecks, String(game.stats.wrecks));
    setText(els.endAccuracy, accuracy);
    setText(els.endArrived, String(arrived));

    let detail;
    if (attempts > 0) {
      const words = isWin ? 'Вы продержались до рассвета.' : 'До рассвета оставалось ' + shiftRemainingText() + '.';
      detail = words + ' Радиопередачи: верно ' + correct + ' из ' + attempts + ' (' + accuracy + ').';
    } else {
      detail = (isWin ? 'Вы продержались до рассвета. ' : 'До рассвета оставалось ' + shiftRemainingText() + '. ') +
        'Ни одной радиопередачи — эфир остался холодным.';
    }
    if (!isWin && game.stats.wrecks < 3) detail += ' Смена прервана.';
    setText(els.endDetail, detail);

    if (isWin) game.dawn = Math.max(game.dawn, 0.03);
    else game.dawn = Math.min(game.dawn, 0.06);

    if (els.pauseScreen) els.pauseScreen.hidden = true;
    if (els.startScreen) els.startScreen.hidden = true;
    if (els.endScreen) els.endScreen.hidden = false;
    window.setTimeout(() => {
      if ((game.state === 'victory' || game.state === 'defeat') && els.restartBtn) {
        try { els.restartBtn.focus({ preventScroll: true }); } catch (err) { /* ... */ }
      }
    }, 90);

    if (isWin) audio.victory(); else audio.defeat();
    syncHUD();
  }

  // -------------------------------------------------------------------------
  // События: мышь, касания, клавиатура, кнопки
  // -------------------------------------------------------------------------
  const HANDLED_KEYS = ['Space', 'KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'KeyF', 'KeyE'];
  const GAME_KEY_SET = new Set(HANDLED_KEYS);

  function aimFromEvent(e) {
    if (game.state !== 'playing') return;
    const w = s2w(e.clientX, e.clientY);
    const dx = w.x - LIGHTHOUSE.x, dy = w.y - LIGHTHOUSE.y;
    if (dx * dx + dy * dy > 400) game.beam.target = Math.atan2(dy, dx);
  }

  function onKeyDown(e) {
    const code = e.code;
    if (code === 'Escape') {
      if (game.state === 'playing') { pauseGame(); e.preventDefault(); }
      else if (game.state === 'paused') { resumeGame(); e.preventDefault(); }
      return;
    }
    if (game.state === 'paused') {
      if (code === 'KeyM') { toggleSound(); e.preventDefault(); }
      return;
    }
    if (game.state !== 'playing') return;
    if (!GAME_KEY_SET.has(code)) return;
    e.preventDefault();
    if (e.repeat) return;

    switch (code) {
      case 'KeyA': case 'ArrowLeft':
        keys.left = true; break;
      case 'KeyD': case 'ArrowRight':
        keys.right = true; break;
      case 'Space':
        if (!game.pendingEnd) setNarrow('key', true);
        break;
      case 'KeyF':
        startKeyPress(); break;
      case 'KeyE':
        if (!game.pendingEnd && !game.pumpHeld) {
          game.pumpHeld = true;
          if (els.primeBtn) els.primeBtn.classList.add('is-pressed');
          activatePump(false);
        }
        break;
      default: break;
    }
  }

  function onKeyUp(e) {
    const code = e.code;
    if (!GAME_KEY_SET.has(code)) return;
    if (game.state === 'playing') e.preventDefault();
    switch (code) {
      case 'KeyA': case 'ArrowLeft': keys.left = false; break;
      case 'KeyD': case 'ArrowRight': keys.right = false; break;
      case 'Space': setNarrow('key', false); break;
      case 'KeyF': endKeyPress(); break;
      case 'KeyE':
        if (game.pumpHeld) {
          game.pumpHeld = false;
          if (els.primeBtn) els.primeBtn.classList.remove('is-pressed');
        }
        break;
      default: break;
    }
  }

  function bindEvents() {
    // Первый пользовательский жест инициализирует AudioContext
    window.addEventListener('pointerdown', unlockAudio, { capture: true, once: true });
    window.addEventListener('keydown', unlockAudio, { capture: true, once: true });

    els.startBtn.addEventListener('click', startGame);
    els.restartBtn.addEventListener('click', startGame);
    els.pauseBtn.addEventListener('click', pauseGame);
    els.resumeBtn.addEventListener('click', resumeGame);
    els.soundToggleBtn.addEventListener('click', toggleSound);

    // Генератор: удержание / быстрое нажатие
    let stopPrime = () => {
      game.pumpHeld = false;
      if (els.primeBtn) els.primeBtn.classList.remove('is-pressed');
    };
    els.primeBtn.addEventListener('pointerdown', (e) => {
      if (game.state !== 'playing' || game.pendingEnd) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      game.pumpHeld = true;
      try { els.primeBtn.setPointerCapture(e.pointerId); } catch (err) { /* ... */ }
      activatePump(false);
    });
    els.primeBtn.addEventListener('pointerup', stopPrime);
    els.primeBtn.addEventListener('pointercancel', stopPrime);
    els.primeBtn.addEventListener('lostpointercapture', stopPrime);
    els.primeBtn.addEventListener('click', (e) => {
      // Активация с клавиатуры (Enter) приходит как click с detail === 0
      if (e.detail === 0 && game.state === 'playing' && !game.pendingEnd) activatePump(false);
    });

    // Удержание узкого луча кнопкой на панели (удобно для касаний)
    els.spotHold.addEventListener('pointerdown', (e) => {
      if (game.state !== 'playing' || game.pendingEnd) return;
      e.preventDefault();
      try { els.spotHold.setPointerCapture(e.pointerId); } catch (err) { /* ... */ }
      setNarrow('button', true);
    });
    const stopSpot = () => setNarrow('button', false);
    els.spotHold.addEventListener('pointerup', stopSpot);
    els.spotHold.addEventListener('pointercancel', stopSpot);
    els.spotHold.addEventListener('lostpointercapture', stopSpot);
    els.spotHold.addEventListener('click', (e) => {
      if (e.detail === 0 && game.state === 'playing' && !game.pendingEnd) {
        setNarrow('button', !game.beam.flags.button);
      }
    });

    // Телеграфный ключ
    els.morseKey.addEventListener('pointerdown', (e) => {
      if (game.state !== 'playing' || game.pendingEnd) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      try { els.morseKey.setPointerCapture(e.pointerId); } catch (err) { /* ... */ }
      startKeyPress();
    });
    const releaseTelegram = () => endKeyPress();
    els.morseKey.addEventListener('pointerup', releaseTelegram);
    els.morseKey.addEventListener('pointercancel', releaseTelegram);
    els.morseKey.addEventListener('lostpointercapture', releaseTelegram);

    els.resetCodeBtn.addEventListener('click', () => {
      cancelKeyPress();
      clearInputMarks();
      if (els.inputBox) els.inputBox.classList.remove('is-error');
      if (els.inputTimer) els.inputTimer.textContent = '';
      els.resetCodeBtn.blur();
    });
    els.checkCodeBtn.addEventListener('click', () => {
      submitCode(true);
      els.checkCodeBtn.blur();
    });

    // Наведение и удержание луча на сцене
    canvas.addEventListener('pointermove', (e) => {
      if (game.state !== 'playing') return;
      game.pointer.active = true;
      game.pointer.sx = e.clientX; game.pointer.sy = e.clientY;
      aimFromEvent(e);
    });
    canvas.addEventListener('pointerdown', (e) => {
      if (game.state !== 'playing' || game.pendingEnd) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      game.pointer.active = true;
      game.pointer.sx = e.clientX; game.pointer.sy = e.clientY;
      aimFromEvent(e);
      game.pointerHeld = true;
      setNarrow('pointer', true);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ... */ }
    });
    canvas.addEventListener('pointerleave', () => {
      if (!game.pointerHeld) game.pointer.active = false;
    });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    const releasePointer = () => {
      game.pointerHeld = false;
      setNarrow('pointer', false);
    };
    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    window.addEventListener('blur', () => {
      releaseHeldInputs();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && game.state === 'playing') pauseGame();
    });

    let resizeRaf = 0;
    const queueResize = () => {
      if (resizeRaf) return;
      resizeRaf = window.requestAnimationFrame(() => {
        resizeRaf = 0;
        resizeAll();
      });
    };
    window.addEventListener('resize', queueResize);
    window.addEventListener('orientationchange', () => window.setTimeout(queueResize, 160));

    if ('ResizeObserver' in window) {
      let roRaf = 0;
      const ro = new ResizeObserver(() => {
        if (roRaf) return;
        roRaf = window.requestAnimationFrame(() => {
          roRaf = 0;
          if (game.state === 'menu') return;
          computeStage();
          resizeInstruments();
        });
      });
      if (els.topHud) ro.observe(els.topHud);
      if (els.bottomPanel) ro.observe(els.bottomPanel);
    }
  }

  // -------------------------------------------------------------------------
  // Инициализация и главный цикл
  // -------------------------------------------------------------------------
  let lastFrame = 0;
  let lastErrorLog = 0;

  function tick(now) {
    window.requestAnimationFrame(tick);
    const rawDt = clamp((now - lastFrame) / 1000, 0, 0.05);
    lastFrame = now;
    try {
      if (game.state === 'playing') updatePlaying(rawDt);
      else if (game.state === 'menu') updateMenu(rawDt);
      else if (game.state === 'victory' || game.state === 'defeat') updateEnded(rawDt);
      // На паузе симуляция и анимации замирают

      if (game.state !== 'paused') updateScope(rawDt);
      syncHUD();
      drawFrame();
      drawGauge();
      drawScope();
    } catch (err) {
      const nowMs = Date.now();
      if (nowMs - lastErrorLog > 3000) {
        lastErrorLog = nowMs;
        console.error('Ошибка игрового кадра:', err);
      }
    }
  }

  function init() {
    try {
      buildMorseSheet();
      try {
        fogTiles = [makeFogTile(512, 9173), makeFogTile(512, 4421)];
        fogPatterns = fogTiles.map((tile) => ctx.createPattern(tile, 'repeat'));
      } catch (err) {
        console.warn('Не удалось подготовить текстуры тумана:', err);
        fogPatterns = [];
      }

      game.attractShips = [
        { lane: lanes[0], dist: 290, speed: 20, id: 2, name: '', state: 'guided', seed: 0.3, x: 0, y: 0, heading: 0 },
        { lane: lanes[2], dist: 430, speed: 18, id: 5, name: '', state: 'guided', seed: 0.7, x: 0, y: 0, heading: 0 }
      ];
      updateAttractShips(0);

      resizeAll();
      resetGame();
      bindEvents();
      syncSoundUI();

      window.setTimeout(() => {
        if (game.state === 'menu' && els.startBtn) {
          try { els.startBtn.focus({ preventScroll: true }); } catch (err) { /* ... */ }
        }
      }, 350);

      window.requestAnimationFrame((now) => {
        lastFrame = now;
        window.requestAnimationFrame(tick);
      });
    } catch (err) {
      console.error('Ошибка запуска игры:', err);
      showFatal('Не удалось запустить игру. Обновите страницу или откройте её в современном браузере.');
    }
  }

  init();
})();
