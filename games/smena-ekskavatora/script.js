/* ==========================================================================
   «Смена на карьерном экскаваторе: туман в разрезе»
   script.js — логика смены, процедурная графика Canvas и звук Web Audio API
   ========================================================================== */
(() => {
  'use strict';

  /* ======================================================================
     1. УТИЛИТЫ
     ====================================================================== */

  const $ = (id) => document.getElementById(id);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
  const easeInCubic = (t) => Math.pow(clamp(t, 0, 1), 3);
  const pad2 = (n) => String(Math.floor(n)).padStart(2, '0');
  const fmtInt = (n) => Math.round(n).toLocaleString('ru-RU');
  const fmtSigned = (v) => `${v >= 0 ? '+' : '−'}${Math.abs(Math.round(v))}`;
  const REDUCED_MOTION = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /** Детерминированный генератор случайных чисел (mulberry32). */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /** Смешивает два hex-цвета и возвращает rgb-строку. */
  function mixHex(a, b, t, alpha = 1) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t));
    const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
    const bl = Math.round(lerp(pa & 255, pb & 255, t));
    return `rgba(${r},${g},${bl},${alpha})`;
  }

  /* ======================================================================
     2. КОНФИГУРАЦИЯ СМЕНЫ
     ====================================================================== */

  const CFG = {
    secondsPerHour: 37,          // 1 игровой час = 37 реальных секунд
    shiftHours: 6,               // смена 00:00—06:00
    totalTime: 37 * 6,           // 222 секунды
    plan: 5,                     // загрузить минимум 5 самосвалов
    arrivalTimes: [14, 48, 82, 116, 150, 184], // реальные секунды прихода шести бортов
    truckIds: ['117', '204', '315', '402', '511', '603'],
    truckWait: 28,               // сколько секунд борт ждёт в секторе
    truckArrive: 3,
    truckLeave: 2.8,
    scoopTime: 1.35,
    dumpTime: 1.25,
    loadPerScoop: 34,            // три ковша = 102 % → кузов полон

    batteryStart: 86,
    batteryDrain: 3.0,           // %/с при включённом прожекторе
    batteryFocusExtra: 3.6,      // дополнительный расход при удержании луча на объекте
    batteryCharge: 4.2,          // %/с только при двигателе и выключенном свете
    batteryMinOn: 6,
    batteryUnlock: 10,

    engineTempStart: 68,
    engineIdleTarget: 70,
    engineWorkHeat: 6.5,         // °C/с при работе ковшом
    engineIdleCool: 2.6,         // °C/с на холостых
    engineOffCool: 4.6,          // °C/с при заглушенном двигателе
    overheatWarn: 108,
    overheat: 112,
    overheatFailTemp: 124,
    overheatGrace: 4.2,

    cabinStart: 16,
    cabinMax: 18,
    cabinWarm: 2.2,
    cabinCool: 1.55,
    freezeWarn: 2,
    freeze: -2,
    freezeFail: -10,
    freezeGrace: 3.0,

    noiseBase: 4,
    noiseEngine: 26,
    noiseScoop: 89,
    noiseDump: 85,
    noiseUp: 6.5,
    noiseDown: 0.8,

    attentionScoop: 13,
    attentionDump: 15,
    attentionLight: 1.5,
    attentionEngine: 0.2,
    threatThreshold: 100,
    threatCooldown: 12,
    threatCooldownStart: 8,
    threatFocusTime: 2.5,        // удержание луча на сущности
    threatSilenceTime: 2.6,      // сколько тишина «сбивает след»
    threatApproach: 14.5,        // секунд от появления до кабины

    pressureIdle: 122,
    pressureWork: 182,
    pressureOff: 4
  };

  // Зоны наведения (нормированные координаты стекла)
  const ZONE_ROCK = { x: 0.235, y: 0.775, rx: 0.205, ry: 0.17 };
  const ZONE_TRUCK = { x: 0.73, y: 0.79, rx: 0.165, ry: 0.115 };

  /* ======================================================================
     3. DOM-ССЫЛКИ
     ====================================================================== */

  const dom = {
    app: $('app'), windshield: $('windshield'), canvas: $('scene'), interference: $('interference'),
    shiftClock: $('shiftClock'), shiftLeft: $('shiftLeft'), planCount: $('planCount'), planGoal: $('planGoal'),
    planPips: $('planPips'), hudBattery: $('hudBattery'), barBattery: $('barBattery'),
    hudTemp: $('hudTemp'), barTemp: $('barTemp'), hudNoise: $('hudNoise'), barNoise: $('barNoise'),
    hudCabin: $('hudCabin'), barCabin: $('barCabin'), threatBadge: $('threatBadge'), threatText: $('threatText'),
    threatPanel: $('threatPanel'), focusBar: $('focusBar'), focusText: $('focusText'),
    radioTicker: $('radioTicker'), radioText: $('radioText'), contextHint: $('contextHint'),
    hintKey: $('hintKey'), hintText: $('hintText'), dashboard: $('dashboard'),
    engineStateTag: $('engineStateTag'), gaugePressure: $('gaugePressure'), pressureValue: $('pressureValue'),
    gaugeTemp: $('gaugeTemp'), tempValue: $('tempValue'), gaugeBattery: $('gaugeBattery'), batteryValue: $('batteryValue'),
    btnEngine: $('btnEngine'), engineBtnText: $('engineBtnText'), btnLight: $('btnLight'), lightBtnText: $('lightBtnText'),
    btnBucket: $('btnBucket'), bucketBtnText: $('bucketBtnText'), bucketBtnSub: $('bucketBtnSub'),
    silenceTip: $('silenceTip'), signalBars: $('signalBars'), ledRadio: $('ledRadio'),
    radioLine1: $('radioLine1'), radioLine2: $('radioLine2'), btnMute: $('btnMute'), btnPause: $('btnPause'),
    cabinValue: $('cabinValue'), cabinBar: $('cabinBar'),
    screenStart: $('screenStart'), btnStart: $('btnStart'), screenPause: $('screenPause'),
    pauseSummary: $('pauseSummary'), btnResume: $('btnResume'), btnRestartPause: $('btnRestartPause'),
    screenEnd: $('screenEnd'), endEyebrow: $('endEyebrow'), endStamp: $('endStamp'), endTitle: $('endTitle'),
    endReason: $('endReason'), endTip: $('endTip'), endClock: $('endClock'), endStats: $('endStats'),
    btnAgain: $('btnAgain'), btnToMenu: $('btnToMenu')
  };
  const meterEls = {};
  document.querySelectorAll('.meter').forEach((el) => { meterEls[el.dataset.meter] = el; });

  // Сенсорный режим: на телефоне подсказки ссылаются на кнопки пульта, а не на клавиши.
  // ?touch=1 в адресе принудительно включает его для проверки на компьютере.
  const SEARCH_PARAMS = new URLSearchParams(window.location.search);
  const TOUCH_PREF = window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;
  let touchMode = SEARCH_PARAMS.has('touch') || (TOUCH_PREF
    ? TOUCH_PREF.matches
    : (navigator.maxTouchPoints > 0 || 'ontouchstart' in window));

  function applyTouchModeUI() {
    document.documentElement.classList.toggle('is-touch', touchMode);
  }

  // Цвета для Canvas (единая палитра с CSS)
  const COL = {
    nightTop: '#03070a', nightMid: '#0a161a', nightHor: '#132326',
    dawnTop: '#0b2034', dawnMid: '#643739', dawnHor: '#ffb65a',
    amber: '#ffb000', amberHi: '#ffd572', green: '#8dd28c', red: '#ff5639', cyan: '#8fd9ff'
  };

  /* ======================================================================
     4. ЗВУКОВОЙ ДВИЖОК (Web Audio API, без аудиофайлов)
     ====================================================================== */

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.master = null;
      this.ready = false;
      this.muted = false;
      this.paused = false;
      this.noiseBuffer = null;
      this.engine = null;
      this.wind = null;
      this.staticLayer = null;
      this.alarm = null;
      this.engineOnTarget = false;
      this.lastCrackleAt = 0;
    }

    /** Создаёт AudioContext и все синтезаторы. Вызывать только по жесту пользователя. */
    async ensure() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          try { await this.ctx.resume(); } catch (_) { /* браузер не разрешил звук */ }
        }
        return this.ready;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        const c = new AC();
        this.ctx = c;
        this.master = c.createGain();
        this.master.gain.value = (this.muted || this.paused) ? 0 : 0.85;

        // Компрессор бережёт слух и не даёт гудку с лязгом перегрузить выход
        const comp = c.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.knee.value = 18;
        comp.ratio.value = 5;
        comp.attack.value = 0.004;
        comp.release.value = 0.25;
        this.master.connect(comp);
        comp.connect(c.destination);

        this.noiseBuffer = this._makeNoise(2.5);
        this._buildWind();
        this._buildEngine();
        this._buildStatic();
        this._buildAlarm();
        this.ready = true;
        if (c.state === 'suspended') {
          try { await c.resume(); } catch (_) { /* продолжим после следующего жеста */ }
        }
        return true;
      } catch (err) {
        console.warn('Web Audio недоступен:', err);
        this.ctx = null;
        this.master = null;
        this.ready = false;
        return false;
      }
    }

    /* ---------- Вспомогательные конструкторы узлов ---------- */

    _makeNoise(seconds) {
      const sr = this.ctx.sampleRate;
      const len = Math.max(1, Math.floor(sr * seconds));
      const buf = this.ctx.createBuffer(1, len, sr);
      const data = buf.getChannelData(0);
      let smooth = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        smooth = smooth * 0.35 + white * 0.65;
        data[i] = white * 0.8 + smooth * 0.2;
      }
      return buf;
    }

    _noiseSource() {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      return src;
    }

    _gain(value = 0) {
      const g = this.ctx.createGain();
      g.gain.value = value;
      return g;
    }

    _osc(type, freq) {
      const o = this.ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq;
      return o;
    }

    _filter(type, freq, q = 1) {
      const f = this.ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = freq;
      f.Q.value = q;
      return f;
    }

    _canPlay() {
      return !!(this.ready && this.ctx && !this.paused && !this.muted);
    }

    _applyMaster(timeConstant = 0.05) {
      if (!this.master) return;
      const target = (this.paused || this.muted) ? 0 : 0.85;
      this.master.gain.setTargetAtTime(target, this.ctx.currentTime, timeConstant);
    }

    /* ---------- Фоновые слои ---------- */

    _buildWind() {
      const c = this.ctx;
      const src = this._noiseSource();
      const lp = this._filter('lowpass', 380, 0.5);
      const g = this._gain(0.04);
      src.connect(lp); lp.connect(g); g.connect(this.master);
      const lfo = this._osc('sine', 0.09);
      const lfoGain = this._gain(150);
      lfo.connect(lfoGain); lfoGain.connect(lp.frequency);
      src.start(); lfo.start();
      this.wind = { g, lp };
    }

    _buildEngine() {
      const c = this.ctx;
      const out = this._gain(0.0001);
      out.connect(this.master);
      const lp = this._filter('lowpass', 190, 0.9);
      lp.connect(out);

      const o1 = this._osc('sawtooth', 36);
      const o2 = this._osc('square', 18);
      const o3 = this._osc('triangle', 54);
      const g1 = this._gain(0.42), g2 = this._gain(0.25), g3 = this._gain(0.22);
      o1.connect(g1); g1.connect(lp);
      o2.connect(g2); g2.connect(lp);
      o3.connect(g3); g3.connect(lp);

      // Низкочастотный «рокот» дизеля из отфильтрованного шума
      const rumble = this._noiseSource();
      const rf = this._filter('bandpass', 95, 0.7);
      const rg = this._gain(0.5);
      rumble.connect(rf); rf.connect(rg); rg.connect(lp);

      // Медленное «дыхание» фильтра
      const lfo = this._osc('sine', 0.27);
      const lfoGain = this._gain(22);
      lfo.connect(lfoGain); lfoGain.connect(lp.frequency);

      [o1, o2, o3, rumble, lfo].forEach((n) => n.start());
      this.engine = { out, lp, o1, o2, o3 };
    }

    _buildStatic() {
      const c = this.ctx;
      const mk = (freq, q, gain) => {
        const src = this._noiseSource();
        const bp = this._filter('bandpass', freq, q);
        const hp = this._filter('highpass', 500, 0.7);
        const g = this._gain(0.0001);
        src.connect(bp); bp.connect(hp); hp.connect(g); g.connect(this.master);
        src.start();
        return g;
      };
      this.staticLayer = { low: mk(1750, 0.8, 0.2), high: mk(3200, 2.4, 0.1) };
    }

    _buildAlarm() {
      const c = this.ctx;
      const out = this._gain(0);
      out.connect(this.master);
      const lp = this._filter('lowpass', 2500, 0.6);
      lp.connect(out);

      const o1 = this._osc('sawtooth', 392);
      const o2 = this._osc('square', 523);
      const g1 = this._gain(0.28), g2 = this._gain(0.13);
      o1.connect(g1); g1.connect(lp);
      o2.connect(g2); g2.connect(lp);

      // Пульсация гудка: квадратный LFO раскачивает громкость от 0 до максимума
      const lfo = this._osc('square', 2.6);
      const lfoGain = this._gain(0);
      lfo.connect(lfoGain); lfoGain.connect(out.gain);
      o1.start(); o2.start(); lfo.start();
      this.alarm = { out, lfoGain, o1, o2, active: false, kind: '' };
    }

    /* ---------- Короткие синтезированные звуки ---------- */

    _tone(type, f0, f1, start, dur, vol, attack = 0.006) {
      if (!this.ctx) return;
      const c = this.ctx;
      const t = Math.max(start, c.currentTime);
      const o = c.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(Math.max(1, f0), t);
      if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master);
      o.start(t); o.stop(t + dur + 0.03);
    }

    _noiseBurst(freq, q, vol, dur, start, type = 'bandpass', attack = 0.006) {
      if (!this.ctx) return;
      const c = this.ctx;
      const t = Math.max(start, c.currentTime);
      const src = c.createBufferSource();
      src.buffer = this.noiseBuffer;
      const f = c.createBiquadFilter();
      f.type = type; f.frequency.value = freq; f.Q.value = q;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, vol), t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      const offset = Math.random() * 1.4;
      src.start(t, offset, dur + 0.03);
      src.stop(t + dur + 0.05);
    }

    /** Щелчок тумблера. heavy=true — тяжёлый силовой переключатель. */
    click(heavy = false) {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      this._tone('square', heavy ? 170 : 640, heavy ? 62 : 230, now, heavy ? 0.09 : 0.04, heavy ? 0.13 : 0.075);
      this._noiseBurst(heavy ? 900 : 1900, 0.8, heavy ? 0.06 : 0.035, heavy ? 0.055 : 0.03, now);
    }

    /** Металлический лязг ковша: 'scoop' — забор породы, 'dump' — разгрузка, 'latch' — короткая защёлка. */
    clang(kind = 'scoop') {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime + 0.005;
      const sets = {
        scoop: {
          partials: [[82, 0.26, 0.95, 'sine'], [147, 0.17, 0.72, 'triangle'], [243, 0.12, 0.56, 'triangle'], [461, 0.075, 0.42, 'triangle'], [689, 0.05, 0.32, 'sine']],
          noise: [[430, 0.6, 0.28, 0.36], [1700, 1.4, 0.1, 0.16]]
        },
        dump: {
          partials: [[67, 0.3, 1.05, 'sine'], [118, 0.18, 0.82, 'triangle'], [224, 0.11, 0.62, 'triangle'], [390, 0.08, 0.48, 'triangle'], [611, 0.06, 0.36, 'sine']],
          noise: [[520, 0.5, 0.3, 0.5], [1300, 0.9, 0.12, 0.3], [2600, 1.5, 0.06, 0.2]]
        },
        latch: {
          partials: [[310, 0.1, 0.22, 'triangle'], [742, 0.07, 0.16, 'sine']],
          noise: [[2300, 1.4, 0.07, 0.08]]
        }
      };
      const cfg = sets[kind] || sets.scoop;
      for (const [f, v, d, type] of cfg.partials) this._tone(type, f, f, now, d, v, 0.006);
      for (const [f, q, v, d] of cfg.noise) this._noiseBurst(f, q, v, d, now);
    }

    /** Короткий низкий отказ — неверное действие. */
    deny() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      this._tone('square', 155, 120, now, 0.09, 0.055, 0.004);
      this._tone('square', 125, 96, now + 0.1, 0.11, 0.05, 0.004);
    }

    /** Радио-бип при сообщении. tone: info | ok | warn | danger */
    radioBlip(tone = 'info') {
      if (!this._canPlay()) return;
      const seq = tone === 'danger' ? [520, 390] : tone === 'warn' ? [700, 520] : tone === 'ok' ? [660, 880] : [880, 660];
      const now = this.ctx.currentTime;
      seq.forEach((f, i) => this._tone('square', f, f, now + i * 0.095, 0.075, 0.045, 0.005));
    }

    /** Хрип рации и треск помех при появлении угрозы. */
    radioSquelch() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      this._noiseBurst(1900, 0.9, 0.16, 0.08, now, 'bandpass', 0.004);
      this._noiseBurst(1400, 1.6, 0.11, 0.32, now + 0.1, 'bandpass', 0.02);
      this._tone('sawtooth', 340, 190, now + 0.04, 0.22, 0.035, 0.01);
    }

    /** Гудок самосвала. */
    horn() {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      this._tone('sawtooth', 185, 185, now, 0.55, 0.055, 0.035);
      this._tone('sawtooth', 233, 233, now, 0.55, 0.045, 0.035);
      this._tone('square', 92.5, 92.5, now, 0.55, 0.03, 0.035);
    }

    /** Короткий треск помех поверх постоянного шипения. */
    crackle(strength = 0.5) {
      if (!this._canPlay()) return;
      const now = this.ctx.currentTime;
      const f = 900 + Math.random() * 2600;
      const d = 0.07 + Math.random() * 0.13;
      this._noiseBurst(f, 1.8, 0.11 * clamp(strength, 0.1, 1), d, now, 'bandpass', 0.006);
    }

    /** Звук контакта: обрыв связи, низкий удар и вой. */
    contact() {
      if (!this.ready || !this.ctx) return;
      const wasPaused = this.paused;
      this.paused = false;
      if (wasPaused) this._applyMaster(0.01);
      if (!this.muted) {
        const now = this.ctx.currentTime;
        this._tone('sawtooth', 92, 31, now, 1.1, 0.22, 0.012);
        this._tone('square', 58, 27, now, 1.25, 0.13, 0.012);
        this._noiseBurst(900, 0.4, 0.32, 0.95, now, 'lowpass', 0.01);
        this._noiseBurst(2400, 1.1, 0.16, 0.5, now, 'bandpass', 0.005);
      }
    }

    /** Финальная нота смены: успех — светлый аккорд, провал — падающий гул. */
    finish(success) {
      if (!this.ready || !this.ctx) return;
      this.setAlarm(false);
      this.setThreat(0);
      this.engineOnTarget = false;
      if (this.engine) {
        const now = this.ctx.currentTime;
        this.engine.out.gain.cancelScheduledValues(now);
        this.engine.out.gain.setTargetAtTime(0.0001, now, 0.35);
      }
      this.paused = false;
      this._applyMaster(0.08);
      if (this.muted) return;
      const now = this.ctx.currentTime + 0.12;
      if (success) {
        [261.63, 329.63, 392.0, 523.25, 659.25].forEach((f, i) => {
          this._tone('triangle', f, f, now + i * 0.16, 0.7, 0.085, 0.018);
        });
        this._tone('sine', 130.81, 130.81, now, 1.0, 0.08, 0.06);
        this._tone('sine', 523.25, 523.25, now + 0.95, 1.6, 0.055, 0.08);
      } else {
        [146.83, 110.0, 82.41, 61.74].forEach((f, i) => {
          this._tone('sawtooth', f, f * 0.94, now + i * 0.18, 0.75, 0.065, 0.012);
        });
        this._noiseBurst(120, 0.5, 0.17, 1.1, now, 'lowpass', 0.03);
      }
    }

    /* ---------- Управление длительными слоями ---------- */

    setEngine(on, load = 0) {
      if (!this.ready) return;
      const c = this.ctx, now = c.currentTime, e = this.engine;
      const running = !!on;
      this.engineOnTarget = running;
      const mul = 1 + 0.22 * load;
      const tau = running ? 0.16 : 0.24;
      e.o1.frequency.setTargetAtTime(36 * mul, now, tau);
      e.o2.frequency.setTargetAtTime(18 * mul, now, tau);
      e.o3.frequency.setTargetAtTime(54 * mul, now, tau);
      e.lp.frequency.setTargetAtTime((running ? 190 : 140) + 165 * load, now, 0.15);
      e.out.gain.setTargetAtTime(running ? (0.4 + 0.17 * load) : 0.0001, now, running ? 0.12 : 0.22);
    }

    setThreat(level) {
      if (!this.ready) return;
      const c = this.ctx, now = c.currentTime;
      const l = clamp(level, 0, 1);
      const curve = l > 0 ? Math.pow(l, 1.15) : 0;
      this.staticLayer.low.gain.setTargetAtTime(0.0001 + 0.2 * curve, now, 0.08);
      this.staticLayer.high.gain.setTargetAtTime(0.0001 + 0.1 * curve, now, 0.08);
    }

    setAlarm(active, kind = 'danger') {
      if (!this.ready) return;
      const a = this.alarm;
      active = !!active;
      if (a.active === active && a.kind === kind) return;
      a.active = active;
      a.kind = kind;
      const c = this.ctx, now = c.currentTime;
      const map = { hot: [392, 523], cold: [466, 622], danger: [349, 466] };
      const f = map[kind] || map.danger;
      a.o1.frequency.setTargetAtTime(f[0], now, 0.04);
      a.o2.frequency.setTargetAtTime(f[1], now, 0.04);
      a.out.gain.setTargetAtTime(active ? 0.45 : 0, now, 0.04);
      a.lfoGain.gain.setTargetAtTime(active ? 0.5 : 0, now, 0.04);
    }

    /** Периодическое обновление длительных слоёв (вызывается из игрового цикла ~10 раз в секунду). */
    update(params) {
      if (!this.ready || !params) return;
      this.setEngine(params.engineOn, params.load || 0);
      this.setThreat(params.threat || 0);
      this.setAlarm(!!params.alarm, params.alarmKind || 'danger');
      this.wind.g.gain.setTargetAtTime(params.engineOn ? 0.034 : 0.065, this.ctx.currentTime, 0.5);
      if (params.threat > 0.22) {
        const nowMs = performance.now();
        const gap = 170 + (1 - params.threat) * 520;
        if (nowMs - this.lastCrackleAt > gap) {
          this.lastCrackleAt = nowMs;
          this.crackle(params.threat);
        }
      }
    }

    /** Возобновляет AudioContext после касания или нажатия клавиши, если браузер его приостановил. */
    wake() {
      if (!this.ctx || this.ctx.state !== 'suspended') return;
      try {
        const p = this.ctx.resume();
        if (p && typeof p.catch === 'function') p.catch(() => {});
      } catch (_) { /* звук останется выключенным до следующего жеста */ }
    }

    setPaused(paused) {
      this.paused = !!paused;
      this._applyMaster(0.04);
    }

    setMuted(muted) {
      this.muted = !!muted;
      this._applyMaster(0.04);
      return this.muted;
    }

    /** Сброс перед новой сменой: звук возвращается, тревоги сняты. */
    resetForShift() {
      if (!this.ready) return;
      this.paused = false;
      this._applyMaster(0.04);
      this.setAlarm(false);
      this.setThreat(0);
      this.lastCrackleAt = 0;
      this.wind.g.gain.setTargetAtTime(0.034, this.ctx.currentTime, 0.4);
    }

    /** Полная тишина на стартовом экране. */
    stopAll() {
      if (!this.ready) return;
      const c = this.ctx, now = c.currentTime;
      this.paused = true;
      this._applyMaster(0.03);
      this.setAlarm(false);
      this.setThreat(0);
      this.engineOnTarget = false;
      this.engine.out.gain.cancelScheduledValues(now);
      this.engine.out.gain.setTargetAtTime(0.0001, now, 0.08);
    }
  }

  const sound = new AudioEngine();

  /* ======================================================================
     5. СОСТОЯНИЕ ИГРЫ
     ====================================================================== */

  const view = { w: 0, h: 0, dpr: 1 };
  let ctx = null; // контекст Canvas 2D

  // Точки появления сущности: край уступа → кабина
  const THREAT_SIDES = [
    { from: { x: 0.11, y: 0.51 }, to: { x: 0.40, y: 0.91 }, label: 'слева' },
    { from: { x: 0.47, y: 0.44 }, to: { x: 0.50, y: 0.92 }, label: 'в центре' },
    { from: { x: 0.89, y: 0.53 }, to: { x: 0.63, y: 0.91 }, label: 'справа' }
  ];

  function makeThreat() {
    return { state: 'idle', progress: 0, focus: 0, confuse: 0, side: 0, seed: Math.random() * 10, lit: false };
  }

  function makeTrucks() {
    return CFG.arrivalTimes.map((arrival, i) => ({
      id: CFG.truckIds[i], arrival, state: 'scheduled', load: 0,
      wait: CFG.truckWait, timer: 0, outcome: null, index: i
    }));
  }

  const game = {
    state: 'menu', // menu | playing | paused | contact | victory | defeat
    time: 0,
    engineOn: true,
    lightOn: false,
    batteryDepleted: false,
    battery: CFG.batteryStart,
    engineTemp: CFG.engineTempStart,
    cabinTemp: CFG.cabinStart,
    noise: CFG.noiseEngine,
    pressure: CFG.pressureIdle,
    overheatTimer: 0,
    freezeTimer: 0,
    bucket: 0,
    action: null,
    activeTruck: null,
    activeTruckIndex: -1,
    nextTruckIndex: 0,
    trucks: makeTrucks(),
    loaded: 0,
    attention: 0,
    cooldown: CFG.threatCooldownStart,
    threat: makeThreat(),
    nudge: { text: '', time: 0, cls: '' },
    aim: { x: 0.55, y: 0.58 },
    beam: { x: 0.55, y: 0.58 },
    bucketPos: { x: 0, y: 0 },
    beamLevel: 0,
    dawn: 0,
    contactTimer: 0,
    endReason: null,
    stats: null
  };

  // Визуальные эффекты, не влияющие на правила
  const fx = {
    time: 0,
    snow: [],
    fog: [],
    chunks: [],
    emitAcc: 0,
    staticScene: null,
    shakeX: 0,
    shakeY: 0
  };

  function resetGame() {
    game.time = 0;
    game.engineOn = true;
    game.lightOn = false;
    game.batteryDepleted = false;
    game.battery = CFG.batteryStart;
    game.engineTemp = CFG.engineTempStart;
    game.cabinTemp = CFG.cabinStart;
    game.noise = CFG.noiseEngine;
    game.pressure = CFG.pressureIdle;
    game.overheatTimer = 0;
    game.freezeTimer = 0;
    game.bucket = 0;
    game.action = null;
    game.activeTruck = null;
    game.activeTruckIndex = -1;
    game.nextTruckIndex = 0;
    game.trucks = makeTrucks();
    game.loaded = 0;
    game.attention = 0;
    game.cooldown = CFG.threatCooldownStart;
    game.threat = makeThreat();
    game.nudge = { text: '', time: 0, cls: '' };
    // В меню стрела и луч смотрят в центр разреза
    game.aim.x = 0.55; game.aim.y = 0.58;
    game.beam.x = 0.55; game.beam.y = 0.58;
    if (view.w) game.bucketPos.x = game.aim.x * view.w, game.bucketPos.y = game.aim.y * view.h;
    game.beamLevel = 0;
    game.dawn = 0;
    game.contactTimer = 0;
    game.endReason = null;
    game.stats = {
      scoops: 0, dumps: 0, repelled: 0, missed: 0, spawned: 0,
      maxTemp: CFG.engineTempStart, minBattery: CFG.batteryStart,
      silenceTime: 0, lightTime: 0, engineCuts: 0, lightToggles: 0, focusMax: 0
    };
    fx.chunks.length = 0;
    fx.emitAcc = 0;
    dom.interference.classList.remove('is-contact');
    dom.app.style.setProperty('--interference', '0');
    buildPips();
    updateHUD();
    updatePrompt(true);
  }

  function buildPips() {
    dom.planGoal.textContent = String(CFG.plan);
    dom.planPips.innerHTML = '';
    for (let i = 0; i < CFG.plan; i++) {
      const pip = document.createElement('span');
      pip.className = 'pip';
      dom.planPips.appendChild(pip);
    }
  }

  /* ======================================================================
     6. ВРЕМЯ, ПОДСКАЗКИ, РАЦИЯ
     ====================================================================== */

  function formatClock(seconds) {
    const totalMinutes = CFG.shiftHours * 60;
    const m = Math.floor(clamp(seconds, 0, CFG.totalTime) / CFG.totalTime * totalMinutes);
    return `${pad2(Math.floor(m / 60) % 24)}:${pad2(m % 60)}`;
  }

  function formatDur(seconds) {
    const s = Math.max(0, Math.ceil(seconds));
    return `${pad2(Math.floor(s / 60))}:${pad2(s % 60)}`;
  }

  function inEllipse(nx, ny, z) {
    const dx = (nx - z.x) / z.rx, dy = (ny - z.y) / z.ry;
    return dx * dx + dy * dy <= 1;
  }

  /** Сообщение рации: на стекле и на табло приёмника. */
  function say(text, tone = 'info', beep = true) {
    dom.radioText.textContent = text;
    dom.radioLine2.textContent = text;
    const classes = ['radio-ticker', 'is-flash', 'is-warn', 'is-danger', 'is-ok'];
    dom.radioTicker.classList.remove(...classes.slice(1));
    void dom.radioTicker.offsetWidth; // перезапуск анимации вспышки
    dom.radioTicker.classList.add('is-flash');
    if (tone === 'warn') dom.radioTicker.classList.add('is-warn');
    if (tone === 'danger') dom.radioTicker.classList.add('is-danger');
    if (tone === 'ok') dom.radioTicker.classList.add('is-ok');
    if (beep) sound.radioBlip(tone);
  }

  /** Короткая подсказка-отказ под стеклом (не забивает эфир). */
  function nudge(text, cls = 'is-danger', withSound = true) {
    game.nudge = { text, time: 1.9, cls };
    if (withSound) sound.deny();
    updatePrompt(true);
  }

  function getPrompt() {
    if (game.nudge.time > 0) return { key: '!', text: game.nudge.text, cls: game.nudge.cls || 'is-danger' };
    const s = game, th = s.threat;

    if (th.state === 'approaching') {
      if (!s.engineOn && !s.lightOn) {
        return { key: 'ТИШИНА', text: 'Не включайте свет и двигатель — оно теряет след', cls: 'is-calm' };
      }
      if (s.lightOn) {
        if (th.focus > 0.01) {
          const left = Math.max(0, CFG.threatFocusTime - th.focus);
          return { key: 'ЛУЧ', text: `Держите луч на силуэте: ещё ${left.toFixed(1)} с`, cls: 'is-danger' };
        }
        return touchMode
          ? { key: 'ПРОЖЕКТОР', text: 'Ведите палец по стеклу — наведите луч на силуэт', cls: 'is-danger' }
          : { key: 'F / ЛКМ', text: 'Наведите луч прожектора на силуэт в тумане', cls: 'is-danger' };
      }
      return touchMode
        ? { key: 'ПУЛЬТ', text: 'Включите ПРОЖЕКТОР и наведите луч — или выключите ДВИГАТЕЛЬ и свет', cls: 'is-danger' }
        : { key: 'F или E', text: 'Включите прожектор и наведите луч — или глушите двигатель и свет', cls: 'is-danger' };
    }
    if (th.state === 'retreating') {
      return { key: 'ТУМАН', text: 'Объект уходит. Можно продолжать смену', cls: 'is-calm' };
    }
    if (s.engineTemp >= CFG.overheat || s.overheatTimer > 0) {
      return {
        key: 'ЖАР',
        text: touchMode
          ? 'Перегрев! Дайте двигателю остыть: пауза или выключите ДВИГАТЕЛЬ'
          : 'Перегрев! Дайте двигателю остыть: пауза в работе или E — заглушить',
        cls: 'is-danger'
      };
    }
    if (s.cabinTemp <= CFG.freezeWarn || s.freezeTimer > 0) {
      return {
        key: 'ХОЛОД',
        text: touchMode ? 'Кабина выстывает! Включите ДВИГАТЕЛЬ на пульте' : 'Кабина выстывает! E — запустить двигатель',
        cls: 'is-cold'
      };
    }
    if (!s.engineOn) {
      return {
        key: touchMode ? 'ДВИГАТЕЛЬ' : 'E',
        text: touchMode
          ? 'Двигатель заглушен. Включите его, чтобы греться и грузить'
          : 'Двигатель заглушен. Запустите, чтобы греться и грузить',
        cls: 'is-calm'
      };
    }
    if (s.action) {
      return s.action.type === 'scoop'
        ? { key: 'КОВШ', text: 'Захват породы…', cls: '' }
        : { key: 'КОВШ', text: 'Разгрузка в кузов…', cls: '' };
    }

    const t = s.activeTruck;
    if (t && (t.state === 'arriving' || t.state === 'leaving')) {
      if (t.state === 'arriving') return { key: `БОРТ ${t.id}`, text: 'Самосвал заходит в сектор погрузки…', cls: '' };
      return t.outcome === 'loaded'
        ? { key: `БОРТ ${t.id}`, text: 'Кузов полон, самосвал уходит', cls: 'is-calm' }
        : { key: `БОРТ ${t.id}`, text: 'Самосвал уходит недогруженным', cls: 'is-danger' };
    }
    if (t && t.state === 'waiting') {
      if (s.bucket < 0.5) {
        if (inEllipse(s.aim.x, s.aim.y, ZONE_ROCK)) {
          return {
            key: touchMode ? 'КОВШ' : 'ПРОБЕЛ',
            text: touchMode ? 'Нажмите КОВШ — зачерпнуть породу в забое' : 'Зачерпнуть породу в забое',
            cls: 'is-calm'
          };
        }
        return {
          key: touchMode ? 'ПАЛЕЦ' : 'МЫШЬ',
          text: touchMode
            ? 'Ведите палец по стеклу к забою — тёмная куча слева'
            : 'Ведите стрелу в забой — тёмная куча породы слева',
          cls: ''
        };
      }
      if (inEllipse(s.aim.x, s.aim.y, ZONE_TRUCK)) {
        return {
          key: touchMode ? 'КОВШ' : 'ПРОБЕЛ',
          text: touchMode
            ? `Нажмите КОВШ — высыпать в кузов · ${Math.round(t.load)}%`
            : `Высыпать ковш в кузов · загружено ${Math.round(t.load)}%`,
          cls: 'is-calm'
        };
      }
      return {
        key: touchMode ? 'ПАЛЕЦ' : 'МЫШЬ',
        text: touchMode
          ? 'Ковш полон — ведите палец по стеклу к кузову справа'
          : 'Ковш полон — ведите стрелу к кузову справа',
        cls: ''
      };
    }
    if (s.nextTruckIndex < CFG.arrivalTimes.length) {
      const left = Math.max(0, CFG.arrivalTimes[s.nextTruckIndex] - s.time);
      return { key: 'ОЖИДАНИЕ', text: `Следующий борт через ${Math.ceil(left)} с. Следите за приборами`, cls: '' };
    }
    return { key: 'ТИШИНА', text: 'Рейсов больше нет. Дожить до рассвета', cls: 'is-calm' };
  }

  function updatePrompt(force = false) {
    const p = getPrompt();
    const sig = `${p.key}|${p.text}|${p.cls}`;
    if (!force && sig === updatePrompt._sig) return;
    updatePrompt._sig = sig;
    dom.hintKey.textContent = p.key;
    dom.hintText.textContent = p.text;
    dom.contextHint.className = `context-hint${p.cls ? ' ' + p.cls : ''}`;
  }

  /* ======================================================================
     7. ДЕЙСТВИЯ ИГРОКА
     ====================================================================== */

  function toggleEngine() {
    if (game.state !== 'playing') return;
    setEngine(!game.engineOn);
  }

  function setEngine(on) {
    on = !!on;
    if (on === game.engineOn) return;
    game.engineOn = on;
    if (!on) {
      // Заглушили двигатель — работа ковшом прерывается
      game.action = null;
      game.stats.engineCuts++;
    }
    game.nudge.time = 0;
    sound.click(true);
    updateHUD();
    updatePrompt(true);
  }

  function toggleLight() {
    if (game.state !== 'playing') return;
    setLight(!game.lightOn);
  }

  function setLight(on) {
    on = !!on;
    if (on === game.lightOn) return;
    if (on) {
      if (game.batteryDepleted || game.battery <= CFG.batteryMinOn) {
        nudge('Аккумулятор разряжен. Двигатель на холостых зарядит его при выключенном свете');
        return;
      }
      game.lightOn = true;
      game.stats.lightToggles++;
    } else {
      game.lightOn = false;
    }
    game.nudge.time = 0;
    sound.click(false);
    updateHUD();
    updatePrompt(true);
  }

  function triggerBucket() {
    if (game.state !== 'playing' || game.action) return;
    if (!game.engineOn) {
      nudge(touchMode
        ? 'Двигатель заглушен — включите ДВИГАТЕЛЬ на пульте'
        : 'Двигатель заглушен — нажмите E, чтобы запустить');
      return;
    }
    const t = game.activeTruck;
    if (!t || t.state !== 'waiting') {
      nudge('В секторе нет самосвала — дождитесь следующего борта');
      return;
    }
    if (game.bucket < 0.5) {
      if (!inEllipse(game.aim.x, game.aim.y, ZONE_ROCK)) {
        nudge(touchMode
          ? 'Ведите палец по стеклу к забою — к тёмной куче породы слева'
          : 'Ведите стрелу в забой — к тёмной куче породы слева');
        return;
      }
      beginAction('scoop', t);
    } else {
      if (!inEllipse(game.aim.x, game.aim.y, ZONE_TRUCK)) {
        nudge(touchMode
          ? 'Ведите палец по стеклу к кузову самосвала — он справа'
          : 'Ведите стрелу к кузову самосвала — он справа');
        return;
      }
      beginAction('dump', t);
    }
  }

  function beginAction(type, truck) {
    const dur = type === 'scoop' ? CFG.scoopTime : CFG.dumpTime;
    const target = type === 'scoop'
      ? { x: ZONE_ROCK.x * view.w, y: (ZONE_ROCK.y - 0.012) * view.h }
      : { x: ZONE_TRUCK.x * view.w, y: (ZONE_TRUCK.y - 0.028) * view.h };
    game.action = { type, t: 0, dur, target };
    game.nudge.time = 0;
    const add = type === 'scoop' ? CFG.attentionScoop : CFG.attentionDump;
    game.attention = Math.min(CFG.threatThreshold, game.attention + add);
    sound.clang(type);
    fx.emitAcc = 0;
    updatePrompt(true);
  }

  function finishAction() {
    const a = game.action;
    if (!a) return;
    const t = game.activeTruck;
    game.action = null;
    if (a.type === 'scoop') {
      game.bucket = 1;
      game.stats.scoops++;
      sound.clang('latch');
    } else {
      game.bucket = 0;
      game.stats.dumps++;
      sound.clang('latch');
      if (t && t.state === 'waiting') {
        t.load = Math.min(100, t.load + CFG.loadPerScoop);
        if (t.load >= 100) completeTruck(t);
      }
    }
    updateHUD();
    updatePrompt(true);
  }

  function completeTruck(t) {
    if (!t || t.state !== 'waiting') return;
    t.state = 'leaving';
    t.outcome = 'loaded';
    t.timer = CFG.truckLeave;
    game.loaded++;
    if (game.loaded === CFG.plan) {
      say(`Борт ${t.id}: кузов полный. План смены выполнен — ${CFG.plan} из ${CFG.plan}. Осталось дожить до рассвета.`, 'ok');
    } else if (game.loaded > CFG.plan) {
      say(`Борт ${t.id}: кузов полный. Сверх плана — ${game.loaded} бортов. До рассвета ${formatDur(CFG.totalTime - game.time)}.`, 'ok');
    } else {
      say(`Борт ${t.id}: кузов полный, ухожу. Загружено ${game.loaded} из ${CFG.plan}.`, 'ok');
    }
    updateHUD();
  }

  function missTruck(t) {
    if (!t || t.state !== 'waiting') return;
    t.state = 'leaving';
    t.outcome = 'missed';
    t.timer = CFG.truckLeave;
    game.stats.missed++;
    say(`Борт ${t.id}: ухожу недогруженным — ${Math.round(t.load)}%. В секторе станет тише.`, 'warn');
    updateHUD();
  }

  /* ======================================================================
     8. СУЩНОСТЬ В ТУМАНЕ
     ====================================================================== */

  function spawnThreat() {
    const last = game.threat.side;
    let side = Math.floor(Math.random() * THREAT_SIDES.length);
    if (side === last && Math.random() < 0.7) side = (side + 1 + Math.floor(Math.random() * 2)) % THREAT_SIDES.length;
    game.threat = { state: 'approaching', progress: 0, focus: 0, confuse: 0, side, seed: Math.random() * 10, lit: false };
    game.attention = 0;
    game.nudge.time = 0;
    say('РАЦИЯ: ...скрежет металла... помехи... Оно идёт со стороны уступа. Не паникуйте.', 'danger');
    sound.radioSquelch();
    updateHUD();
    updatePrompt(true);
  }

  function repelThreat() {
    const th = game.threat;
    if (th.state !== 'approaching') return;
    th.state = 'retreating';
    th.focus = 0;
    th.confuse = 0;
    game.stats.repelled++;
    say('Объект отступает в туман. Не отпускайте луч, пока он не скроется.', 'ok');
    updateHUD();
    updatePrompt(true);
  }

  /* ======================================================================
     9. ОБНОВЛЕНИЕ ПРАВИЛ
     ====================================================================== */

  /** Позиция сущности на стекле в пикселях для текущего прогресса. */
  function getThreatPos(progress = game.threat.progress) {
    const side = THREAT_SIDES[game.threat.side] || THREAT_SIDES[1];
    const p = clamp(progress, 0, 1);
    const sway = Math.sin(fx.time * 2.2 + game.threat.seed) * view.w * 0.011 * (0.35 + p);
    const bob = Math.sin(fx.time * 1.7 + game.threat.seed * 1.3) * view.h * 0.006 * p;
    return {
      x: lerp(side.from.x * view.w, side.to.x * view.w, p) + sway,
      y: lerp(side.from.y * view.h, side.to.y * view.h, p) + bob
    };
  }

  function getThreatHitRadius() {
    return clamp(Math.min(view.w, view.h) * 0.105, 40, 78);
  }

  /** Наведён ли луч прожектора прямо на сущность. */
  function isBeamOnThreat() {
    if (!game.lightOn || game.state !== 'playing' || !view.w) return false;
    const th = game.threat;
    if (th.state !== 'approaching') return false;
    const pos = getThreatPos();
    const bx = game.beam.x * view.w, by = game.beam.y * view.h;
    const r = getThreatHitRadius();
    const dx = bx - pos.x, dy = by - pos.y;
    return dx * dx + dy * dy <= r * r;
  }

  function updateBattery(dt, focusing) {
    const s = game;
    if (s.lightOn) {
      const drain = CFG.batteryDrain + (focusing ? CFG.batteryFocusExtra : 0);
      s.battery -= drain * dt;
      s.stats.lightTime += dt;
      if (s.battery <= 0) {
        s.battery = 0;
        s.lightOn = false;
        s.batteryDepleted = true;
        sound.click(false);
        say('Прохождение: аккумулятор разряжен, прожектор погас. Двигатель на холостых восстановит заряд.', 'warn');
      }
    } else if (s.engineOn) {
      s.battery = Math.min(100, s.battery + CFG.batteryCharge * dt);
      if (s.batteryDepleted && s.battery >= CFG.batteryUnlock) s.batteryDepleted = false;
    }
    s.battery = clamp(s.battery, 0, 100);
    s.stats.minBattery = Math.min(s.stats.minBattery, s.battery);
  }

  function updateThermals(dt) {
    const s = game;
    const working = !!s.action;

    // --- Двигатель ---
    if (s.engineOn) {
      if (working) {
        s.engineTemp += CFG.engineWorkHeat * dt;
      } else if (s.engineTemp > CFG.engineIdleTarget) {
        s.engineTemp = Math.max(CFG.engineIdleTarget, s.engineTemp - CFG.engineIdleCool * dt);
      } else {
        s.engineTemp = Math.min(CFG.engineIdleTarget, s.engineTemp + 0.5 * dt);
      }
    } else {
      s.engineTemp = Math.max(18, s.engineTemp - CFG.engineOffCool * dt);
    }
    s.engineTemp = clamp(s.engineTemp, 15, 140);
    s.stats.maxTemp = Math.max(s.stats.maxTemp, s.engineTemp);

    if (s.engineTemp >= CFG.overheatFailTemp) {
      failByEngine();
      return false;
    }
    if (s.engineTemp >= CFG.overheat) s.overheatTimer += dt;
    else s.overheatTimer = Math.max(0, s.overheatTimer - dt * 1.4);
    if (s.overheatTimer >= CFG.overheatGrace) {
      failByEngine();
      return false;
    }

    // --- Кабина ---
    if (s.engineOn) s.cabinTemp = Math.min(CFG.cabinMax, s.cabinTemp + CFG.cabinWarm * dt);
    else s.cabinTemp -= CFG.cabinCool * dt;

    if (s.cabinTemp <= CFG.freezeFail) {
      showEnd('freeze');
      return false;
    }
    if (s.cabinTemp <= CFG.freeze) s.freezeTimer += dt;
    else s.freezeTimer = Math.max(0, s.freezeTimer - dt * 2.0);
    if (s.freezeTimer >= CFG.freezeGrace) {
      showEnd('freeze');
      return false;
    }
    return true;
  }

  function failByEngine() {
    if (game.state !== 'playing') return;
    showEnd('overheat');
  }

  function updatePressureNoise(dt) {
    const s = game;
    const working = !!s.action;
    const targetNoise = working ? (s.action.type === 'scoop' ? CFG.noiseScoop : CFG.noiseDump) : (s.engineOn ? CFG.noiseEngine : CFG.noiseBase);
    const rate = targetNoise > s.noise ? CFG.noiseUp : CFG.noiseDown;
    s.noise += (targetNoise - s.noise) * (1 - Math.exp(-rate * dt));
    s.noise = clamp(s.noise, 0, 100);

    const targetPressure = s.engineOn ? (working ? CFG.pressureWork : CFG.pressureIdle) : CFG.pressureOff;
    s.pressure += (targetPressure - s.pressure) * (1 - Math.exp(-4.2 * dt));
  }

  function updateTrucks(dt) {
    const s = game;

    // Прибытие следующего борта по расписанию
    if (!s.activeTruck && s.nextTruckIndex < s.trucks.length) {
      const next = s.trucks[s.nextTruckIndex];
      if (s.time >= next.arrival) spawnTruck(next);
    }

    const t = s.activeTruck;
    if (!t) return;

    if (t.state === 'arriving') {
      t.timer -= dt;
      if (t.timer <= 0) {
        t.state = 'waiting';
        t.wait = CFG.truckWait;
        // Если игрок уже навёл ковш на кузов — не сбиваем подсказку впустую
        say(`Борт ${t.id}: я в секторе погрузки. Три ковша — и я свободен.`, 'info');
        updatePrompt(true);
      }
    } else if (t.state === 'waiting') {
      // Пока ковш работает, самосвал терпеливо ждёт
      if (!s.action) t.wait -= dt;
      if (t.wait <= 0) missTruck(t);
    } else if (t.state === 'leaving') {
      t.timer -= dt;
      if (t.timer <= 0) {
        t.state = t.outcome === 'loaded' ? 'loaded' : 'missed';
        if (s.activeTruckIndex >= 0) s.trucks[s.activeTruckIndex] = t;
        s.activeTruck = null;
        s.activeTruckIndex = -1;
        // Все рейсы по графику исчерпаны, а план не выполнен — ждать рассвета бессмысленно
        if (s.nextTruckIndex >= s.trucks.length && s.loaded < CFG.plan && s.state === 'playing') {
          showEnd('plan');
        }
      }
    }
  }

  function spawnTruck(t) {
    const s = game;
    t.state = 'arriving';
    t.timer = CFG.truckArrive;
    t.enterP = 0;
    s.activeTruck = t;
    s.activeTruckIndex = t.index;
    s.nextTruckIndex = t.index + 1;
    s.stats.spawned++;
    say(`Диспетчер: борт ${t.id} заходит в сектор погрузки. Примите самосвал.`, 'info', false);
    sound.horn();
    dom.radioTicker.classList.remove('is-flash');
    void dom.radioTicker.offsetWidth;
    dom.radioTicker.classList.add('is-flash');
    updateHUD();
  }

  function updateAction(dt) {
    const a = game.action;
    if (!a) return;
    a.t += dt;
    if (a.t >= a.dur) finishAction();
  }

  function updateThreat(dt, focusing) {
    const s = game, th = s.threat;

    if (th.state === 'idle') {
      s.cooldown = Math.max(0, s.cooldown - dt);
      // Яркий свет и работающий двигатель понемногу привлекают внимание тумана
      const gain = (s.lightOn ? CFG.attentionLight : 0) + (s.engineOn ? CFG.attentionEngine : 0);
      s.attention = Math.min(CFG.threatThreshold, s.attention + gain * dt);
      if (s.cooldown <= 0 && s.attention >= CFG.threatThreshold) spawnThreat();
      return;
    }

    if (th.state === 'approaching') {
      const silent = !s.engineOn && !s.lightOn;

      if (silent) {
        // Режим тишины: объект теряет след, но кабина остывает
        th.confuse += dt;
        s.stats.silenceTime += dt;
        th.focus = Math.max(0, th.focus - dt * 1.5);
        if (th.confuse >= CFG.threatSilenceTime) {
          th.state = 'retreating';
          th.confuse = 0;
          th.focus = 0;
          s.stats.repelled++;
          say('Оно потеряло след и уходит в туман. Не включайте двигатель, пока силуэт не исчезнет.', 'ok');
          updatePrompt(true);
        }
        return;
      }

      th.confuse = 0;

      if (focusing) {
        th.focus += dt;
        s.stats.focusMax = Math.max(s.stats.focusMax, th.focus);
        if (th.focus >= CFG.threatFocusTime) {
          repelThreat();
          return;
        }
      } else {
        th.focus = Math.max(0, th.focus - dt * 1.1);
      }

      // Скорость сближения зависит от того, что делает машинист
      let speed = 1 / CFG.threatApproach;
      if (focusing) speed *= 0.2;
      else if (s.action) speed *= 1.1;
      else if (!s.engineOn && s.lightOn) speed *= 0.95;
      th.progress = clamp(th.progress + speed * dt, 0, 1);

      if (th.progress >= 1) {
        failGame('contact');
      }
      return;
    }

    if (th.state === 'retreating') {
      th.focus = 0;
      th.confuse = 0;
      th.progress -= dt * 0.36;
      if (th.progress <= 0) {
        th.progress = 0;
        th.state = 'idle';
        s.cooldown = CFG.threatCooldown;
        s.attention = 0;
        say('В эфире снова тихо. Можно работать дальше.', 'info', false);
        updatePrompt(true);
      }
    }
  }

  function update(dt) {
    const s = game;
    if (s.state !== 'playing') return;

    // 1. Время смены
    s.time += dt;
    if (s.time >= CFG.totalTime) {
      s.time = CFG.totalTime;
      showEnd(s.loaded >= CFG.plan ? 'win' : 'plan');
      return;
    }

    // 2. Служебные таймеры
    if (s.nudge.time > 0) {
      s.nudge.time = Math.max(0, s.nudge.time - dt);
      if (s.nudge.time === 0) updatePrompt(true);
    }

    // 3. Батарея (расход зависит от того, держим ли луч на сущности)
    const focusing = isBeamOnThreat();
    updateBattery(dt, focusing);

    // 4. Самосвалы и ковш
    updateTrucks(dt);
    if (s.state !== 'playing') return;
    updateAction(dt);
    if (s.state !== 'playing') return;

    // 5. Тепловой режим
    if (!updateThermals(dt)) return;

    // 6. Угроза
    updateThreat(dt, focusing);
    if (s.state !== 'playing') return;

    // 7. Производные показатели
    updatePressureNoise(dt);
  }

  function failGame(reason) {
    const s = game;
    if (s.state !== 'playing') return;
    if (reason === 'contact') {
      // Сначала короткая последовательность помех, затем экран финала
      s.state = 'contact';
      s.contactTimer = 0;
      s.action = null;
      dom.app.dataset.state = 'contact';
      dom.windshield.classList.remove('is-playing');
      dom.interference.classList.add('is-contact');
      dom.app.style.setProperty('--interference', '0.92');
      sound.contact();
      sound.setAlarm(false);
      sound.setThreat(1);
      updatePrompt(true);
      return;
    }
    showEnd(reason);
  }

  function updateContact(dt) {
    const s = game;
    if (s.state !== 'contact') return;
    s.contactTimer += dt;
    if (s.contactTimer >= 1.15) showEnd('contact');
  }

  /* ======================================================================
     10. ФИНАЛ, СТАРТ, ПАУЗА
     ====================================================================== */

  const ENDINGS = {
    win: {
      cls: 'is-win', stamp: 'СДАНО', eyebrow: 'СМЕНА 04 · РАССВЕТ', title: 'Рассвет над разрезом',
      reason: () => game.loaded > CFG.plan
        ? `План перевыполнен: ${game.loaded} из ${CFG.plan} самосвалов. Туман остался позади, а над уступом уже поднимается солнце.`
        : `План выполнен: ${game.loaded} из ${CFG.plan} самосвалов. Туман остался позади, а над уступом уже поднимается солнце.`,
      tip: ''
    },
    overheat: {
      cls: 'is-hot', stamp: 'ПЕРЕГРЕВ', eyebrow: 'СМЕНА ПРЕРВАНА · ПЕРЕГРЕВ', title: 'Двигатель не выдержал',
      reason: () => `Температура двигателя достигла ${Math.round(game.engineTemp)} °C. Стрелка ушла в красную зону, и машина встала посреди разреза.`,
      tip: 'Работа ковшом греет двигатель примерно на 6,5 °C в секунду. Между циклами давайте ему остыть на холостых или ненадолго глушите двигатель.'
    },
    freeze: {
      cls: 'is-cold', stamp: 'ЗАМЕРЗАНИЕ', eyebrow: 'СМЕНА ПРЕРВАНА · ХОЛОД', title: 'Кабина выстыла',
      reason: () => `В кабине ${fmtSigned(game.cabinTemp)} °C. Без работающего двигателя обогрев не справляется с ночным холодом, и руки перестают слушаться рычагов.`,
      tip: 'Режим тишины помогает переждать объект, но не затягивайте его. Как только силуэт ушёл в туман, сразу запускайте двигатель.'
    },
    contact: {
      cls: 'is-contact', stamp: 'КОНТАКТ', eyebrow: 'СМЕНА ПРЕРВАНА · КОНТАКТ', title: 'Оно дотянулось до кабины',
      reason: 'Неизвестный объект подошёл вплотную, пока двигатель или прожектор продолжали работать. Экран захлестнуло помехами, и связь с бортом 04 оборвалась.',
      tip: 'Удерживайте луч на силуэте 2,5 секунды или выключите и двигатель, и свет. Если оно уже рядом, тишина заставит его потерять след.'
    },
    plan: {
      cls: 'is-plan', stamp: 'ПЛАН ПРОВАЛЕН', eyebrow: 'СМЕНА ОКОНЧЕНА · ПЛАН НЕ ВЫПОЛНЕН', title: 'Разрез опустел',
      reason: () => `К рассвету загружено ${game.loaded} из ${CFG.plan} самосвалов. Рейсы по графику закончились, и план смены остался невыполненным.`,
      tip: 'Каждый борт ждёт в секторе 28 секунд. Три полных ковша — один рейс; один пропущенный борт ещё можно наверстать.'
    }
  };

  function statItem(label, value, cls = '', unit = '') {
    return `<div class="stat ${cls}"><dt>${label}</dt><dd>${value}${unit ? `<small>${unit}</small>` : ''}</dd></div>`;
  }

  function fillEndStats(reason) {
    const s = game, st = s.stats;
    const good = s.loaded >= CFG.plan;
    const parts = [
      statItem('Самосвалов загружено', `${s.loaded} / ${CFG.plan}`, `is-accent ${good ? 'is-good' : 'is-bad'}`),
      statItem('Рейсов принято', `${st.spawned} / ${s.trucks.length}`, ''),
      statItem('Ковшей породы', fmtInt(st.scoops), ''),
      statItem('Объектов отпугнуто', fmtInt(st.repelled), ''),
      statItem('Время смены', formatClock(s.time), ''),
      statItem('Макс. температура', `${Math.round(st.maxTemp)}`, '', '°C'),
      statItem('Заряд батареи', `${Math.round(s.battery)}`, '', '%'),
      statItem('В режиме тишины', `${Math.floor(st.silenceTime)}`, '', 'с')
    ];
    dom.endStats.innerHTML = parts.join('');
    dom.endStats.dataset.reason = reason;
  }

  function blurActive() {
    const el = document.activeElement;
    if (el && typeof el.blur === 'function') el.blur();
  }

  function showEnd(reason) {
    const s = game;
    if (s.state !== 'playing' && s.state !== 'contact') return;
    const e = ENDINGS[reason] || ENDINGS.plan;

    s.state = reason === 'win' ? 'victory' : 'defeat';
    s.endReason = reason;
    s.action = null;
    s.contactTimer = 0;
    if (reason === 'win') {
      s.time = CFG.totalTime;
      s.dawn = 0;
      s.lightOn = false;
    }
    dom.app.dataset.state = s.state;
    dom.windshield.classList.remove('is-playing');
    dom.interference.classList.remove('is-contact');
    dom.app.style.setProperty('--interference', '0');
    dom.screenStart.hidden = true;
    dom.screenPause.hidden = true;
    dom.screenEnd.hidden = false;
    dom.screenEnd.className = `screen screen--end ${e.cls}`;
    dom.endEyebrow.textContent = e.eyebrow;
    dom.endStamp.textContent = e.stamp;
    dom.endTitle.textContent = e.title;
    dom.endReason.textContent = typeof e.reason === 'function' ? e.reason() : e.reason;
    dom.endTip.textContent = e.tip || '';
    dom.endClock.textContent = formatClock(s.time);
    fillEndStats(reason);
    blurActive();

    // Финальный звук и остановка длительных слоёв
    sound.finish(reason === 'win');
    updateHUD();
    try { dom.btnAgain.focus({ preventScroll: true }); } catch (_) { dom.btnAgain.focus(); }
  }

  async function beginShiftFromGesture() {
    blurActive();
    // AudioContext создаётся именно здесь — по прямому клику пользователя
    try { await sound.ensure(); } catch (_) { /* играем без звука */ }
    startShift();
  }

  function startShift() {
    blurActive();
    resetGame();
    dom.screenStart.hidden = true;
    dom.screenPause.hidden = true;
    dom.screenEnd.hidden = true;
    dom.interference.classList.remove('is-contact');
    game.state = 'playing';
    dom.app.dataset.state = 'playing';
    dom.windshield.classList.add('is-playing');
    dom.windshield.classList.remove('is-paused');
    if (sound.ready) sound.resetForShift();
    game.nudge.time = 0;
    updateHUD();
    say('Диспетчер: смена принята. Первый борт зайдёт в сектор примерно в 00:23. Не гоните машину.', 'info');
    updatePrompt(true);
    pushAudio(true);
  }

  function toMenu() {
    blurActive();
    resetGame();
    game.state = 'menu';
    dom.app.dataset.state = 'menu';
    dom.windshield.classList.remove('is-playing');
    dom.screenStart.hidden = false;
    dom.screenPause.hidden = true;
    dom.screenEnd.hidden = true;
    dom.screenEnd.className = 'screen screen--end';
    dom.interference.classList.remove('is-contact');
    dom.app.style.setProperty('--interference', '0');
    sound.stopAll();
    updateHUD();
    updatePrompt(true);
    try { dom.btnStart.focus({ preventScroll: true }); } catch (_) { dom.btnStart.focus(); }
  }

  function updatePauseSummary() {
    const s = game;
    const lines = [
      `БОРТ ${formatClock(s.time)} · ЗАГРУЖЕНО ${s.loaded}/${CFG.plan}`,
      `БАТАРЕЯ ${Math.round(s.battery)}% · ДВИГАТЕЛЬ ${Math.round(s.engineTemp)} °C · В КАБИНЕ ${fmtSigned(s.cabinTemp)} °C`
    ];
    if (s.threat.state === 'approaching') lines.push('ВНИМАНИЕ: ОБЪЕКТ В ТУМАНЕ. ПОСЛЕ ПРОДОЛЖЕНИЯ ДЕЙСТВУЙТЕ БЫСТРО.');
    dom.pauseSummary.textContent = lines.join(' · ');
  }

  function togglePause() {
    const s = game;
    if (s.state === 'playing') {
      s.state = 'paused';
      dom.app.dataset.state = 'paused';
      dom.windshield.classList.remove('is-playing');
      dom.windshield.classList.add('is-paused');
      updatePauseSummary();
      dom.screenPause.hidden = false;
      sound.setPaused(true);
      blurActive();
      try { dom.btnResume.focus({ preventScroll: true }); } catch (_) { dom.btnResume.focus(); }
    } else if (s.state === 'paused') {
      resumeGame();
    }
  }

  function resumeGame() {
    const s = game;
    if (s.state !== 'paused') return;
    s.state = 'playing';
    dom.app.dataset.state = 'playing';
    dom.windshield.classList.add('is-playing');
    dom.windshield.classList.remove('is-paused');
    dom.screenPause.hidden = true;
    sound.setPaused(false);
    blurActive();
  }

  /* ======================================================================
     11. ЗВУКОВОЙ КОНТУР И HUD
     ====================================================================== */

  let audioAccumulator = 0;

  /** Уровень треска рации: 0 — чисто, 1 — объект у кабины. */
  function threatAudioLevel() {
    const s = game, th = s.threat;
    if (s.state === 'contact') return 1;
    if (th.state === 'approaching') return clamp(0.22 + 0.78 * th.progress, 0, 1);
    if (th.state === 'retreating') return clamp(th.progress * 0.6, 0, 0.6);
    if (th.state === 'idle') {
      const pre = CFG.threatThreshold * 0.72;
      if (s.attention > pre) return (s.attention - pre) / (CFG.threatThreshold - pre) * 0.14;
    }
    return 0;
  }

  /** Какой гудок должен звучать прямо сейчас. */
  function alarmState() {
    const s = game;
    if (s.state !== 'playing') return { active: false, kind: 'danger' };
    if (s.engineTemp >= CFG.overheat || s.overheatTimer > 0) return { active: true, kind: 'hot' };
    if (s.cabinTemp <= CFG.freezeWarn || s.freezeTimer > 0) return { active: true, kind: 'cold' };
    if (s.threat.state === 'approaching' && s.threat.progress > 0.7) return { active: true, kind: 'danger' };
    return { active: false, kind: 'danger' };
  }

  /** Передаёт текущее состояние синтезатору. Вызывается ~10 раз в секунду. */
  function pushAudio(force = false) {
    if (!sound.ready) return;
    if (!force && game.state !== 'playing') return;
    const s = game;
    const al = alarmState();
    sound.update({
      engineOn: s.engineOn,
      load: s.action ? 1 : 0,
      threat: threatAudioLevel(),
      alarm: al.active,
      alarmKind: al.kind
    });
  }

  function setMeter(name, pct, value, status) {
    const m = meterEls[name];
    if (!m) return;
    const bar = m.querySelector('.meter-track i');
    const out = m.querySelector('.meter-value');
    if (bar) bar.style.width = `${clamp(pct, 0, 100).toFixed(1)}%`;
    if (out) out.textContent = value;
    if (status) m.dataset.status = status; else delete m.dataset.status;
  }

  function setGauge(el, valueEl, fraction, text, level) {
    if (!el) return;
    const p = clamp(fraction, 0, 1);
    el.style.setProperty('--angle', `${(-120 + p * 240).toFixed(1)}deg`);
    if (valueEl) valueEl.textContent = text;
    el.classList.toggle('is-danger', level === 'danger');
    el.classList.toggle('is-warn', level === 'warn');
  }

  function updateHUD() {
    const s = game, th = s.threat;

    /* Часы и план */
    dom.shiftClock.textContent = formatClock(s.time);
    dom.shiftLeft.textContent = `до 06:00 · ${formatDur(Math.max(0, CFG.totalTime - s.time))}`;
    dom.planCount.textContent = String(s.loaded);
    const pips = dom.planPips.children;
    for (let i = 0; i < pips.length; i++) pips[i].classList.toggle('is-done', i < Math.min(s.loaded, CFG.plan));

    /* Полосы HUD */
    const batStatus = (s.batteryDepleted || s.battery <= 14) ? 'danger' : (s.battery <= 30 && s.lightOn) ? 'warn' : '';
    setMeter('battery', s.battery, `${Math.round(s.battery)}%`, batStatus);

    const tempStatus = (s.engineTemp >= CFG.overheat || s.overheatTimer > 0) ? 'danger' : s.engineTemp >= CFG.overheatWarn ? 'warn' : '';
    setMeter('temp', s.engineTemp / 130 * 100, `${Math.round(s.engineTemp)}°`, tempStatus);

    const noiseStatus = s.noise >= 80 ? 'danger' : s.noise >= 55 ? 'warn' : '';
    setMeter('noise', s.noise, `${Math.round(s.noise)}%`, noiseStatus);

    const cabinStatus = (s.cabinTemp <= CFG.freezeWarn || s.freezeTimer > 0) ? 'cold' : s.cabinTemp <= 7 ? 'warn' : '';
    setMeter('cabin', (s.cabinTemp + 12) / 32 * 100, `${fmtSigned(s.cabinTemp)}°`, cabinStatus);

    /* Стрелочные приборы */
    setGauge(dom.gaugePressure, dom.pressureValue, s.pressure / 250, String(Math.round(s.pressure)),
      s.action ? 'warn' : '');
    setGauge(dom.gaugeTemp, dom.tempValue, s.engineTemp / 130, String(Math.round(s.engineTemp)),
      tempStatus === 'danger' ? 'danger' : tempStatus === 'warn' ? 'warn' : '');
    setGauge(dom.gaugeBattery, dom.batteryValue, s.battery / 100, String(Math.round(s.battery)),
      batStatus === 'danger' ? 'danger' : batStatus === 'warn' ? 'warn' : '');

    /* Тумблеры */
    dom.btnEngine.setAttribute('aria-pressed', String(s.engineOn));
    dom.btnEngine.setAttribute('aria-label', `Двигатель: ${s.engineOn ? 'включён' : 'заглушен'}${touchMode ? '' : '. Клавиша E'}`);
    dom.engineBtnText.textContent = s.engineOn ? 'РАБОТА' : 'ЗАГЛУШЕН';

    dom.btnLight.setAttribute('aria-pressed', String(s.lightOn));
    dom.btnLight.setAttribute('aria-label', `Прожектор: ${s.lightOn ? 'включён' : 'выключен'}${touchMode ? '' : '. Клавиша F или левая кнопка мыши'}`);
    dom.lightBtnText.textContent = s.lightOn ? 'ВКЛ' : 'ВЫКЛ';

    if (tempStatus === 'danger') {
      dom.engineStateTag.textContent = 'ПЕРЕГРЕВ ДВИГАТЕЛЯ';
      dom.engineStateTag.className = 'block-note is-danger';
    } else if (!s.engineOn) {
      dom.engineStateTag.textContent = 'ДВИГАТЕЛЬ: ЗАГЛУШЕН';
      dom.engineStateTag.className = 'block-note is-warn';
    } else {
      dom.engineStateTag.textContent = 'ДВИГАТЕЛЬ: РАБОТА';
      dom.engineStateTag.className = 'block-note is-ok';
    }

    dom.silenceTip.classList.toggle('is-active', !s.engineOn && !s.lightOn);

    /* Кнопка ковша */
    let bCls = 'is-idle', bText = 'ЗАЧЕРПНУТЬ', bSub = '';
    const t = s.activeTruck;
    if (s.action) {
      bCls = 'is-working';
      if (s.action.type === 'scoop') { bText = 'ИДЁТ ЗАБОР'; bSub = 'Ковш входит в породу…'; }
      else { bText = 'РАЗГРУЗКА'; bSub = 'Порода летит в кузов…'; }
    } else if (!s.engineOn) {
      bCls = 'is-blocked'; bText = 'ЗАЧЕРПНУТЬ'; bSub = 'Двигатель заглушен';
    } else if (!t || t.state !== 'waiting') {
      bCls = 'is-blocked'; bText = 'ЗАЧЕРПНУТЬ';
      bSub = t && t.state === 'arriving' ? 'Самосвал заходит в сектор…'
        : t && t.state === 'leaving' ? 'Самосвал покидает сектор…'
        : 'В секторе нет самосвала';
    } else if (s.bucket < 0.5) {
      const ok = inEllipse(s.aim.x, s.aim.y, ZONE_ROCK);
      bCls = ok ? 'is-ready' : 'is-idle';
      bText = 'ЗАЧЕРПНУТЬ';
      bSub = ok
        ? (touchMode ? 'Забой под стрелой · нажмите КОВШ' : 'Забой под стрелой · жмите ПРОБЕЛ')
        : (touchMode ? 'Ведите палец в забой (слева)' : 'Ведите стрелу в забой (слева)');
    } else {
      const ok = inEllipse(s.aim.x, s.aim.y, ZONE_TRUCK);
      bCls = ok ? 'is-ready' : 'is-idle';
      bText = 'ВЫСЫПАТЬ';
      bSub = ok
        ? (touchMode ? 'Кузов под стрелой · нажмите КОВШ' : 'Кузов под стрелой · жмите ПРОБЕЛ')
        : (touchMode ? 'Ведите палец к кузову (справа)' : 'Ведите ковш к кузову (справа)');
    }
    dom.btnBucket.className = `work-button ${bCls}`;
    dom.btnBucket.setAttribute('aria-label', touchMode ? 'Работа ковшом: зачерпнуть или высыпать' : 'Работа ковшом. Клавиша Пробел');
    dom.bucketBtnText.textContent = bText;
    dom.bucketBtnSub.textContent = bSub;

    /* Кабина */
    dom.cabinValue.textContent = `${fmtSigned(s.cabinTemp)} °C`;
    dom.cabinValue.className = cabinStatus === 'cold' ? 'is-cold' : cabinStatus === 'warn' ? 'is-warn' : '';
    dom.cabinBar.style.width = `${clamp((s.cabinTemp + 12) / 32 * 100, 0, 100).toFixed(1)}%`;
    dom.cabinBar.style.background = cabinStatus === 'cold'
      ? 'linear-gradient(90deg, #2f6f91, #d3f2ff)'
      : cabinStatus === 'warn'
        ? 'linear-gradient(90deg, #8b6a18, #ffd572)'
        : 'linear-gradient(90deg, #2e6b8a, #8fd9ff)';

    /* Рация */
    dom.radioLine1.textContent = `КАНАЛ 03 · ${formatClock(s.time)}`;
    const tAudio = threatAudioLevel();
    let sig = 2;
    if (th.state === 'approaching') sig = 3 + (th.progress > 0.45 ? 1 : 0) + (th.progress > 0.8 ? 1 : 0);
    else if (th.state === 'retreating') sig = Math.max(1, Math.round(th.progress * 4));
    else if (s.attention > CFG.threatThreshold * 0.72) sig = 2;
    sig = clamp(sig, 0, 5);
    dom.signalBars.dataset.level = String(sig);
    dom.ledRadio.className = (th.state === 'approaching' || s.state === 'contact')
      ? 'led led--red is-on'
      : th.state === 'retreating' ? 'led led--amber is-on' : 'led led--green is-on';

    /* Индикатор эфира */
    let badgeLevel = 0, badgeText = 'ЭФИР ЧИСТ';
    if (s.state === 'contact') { badgeLevel = 2; badgeText = 'СВЯЗЬ ОБОРВАНА'; }
    else if (th.state === 'approaching') {
      badgeLevel = 2;
      if (!s.engineOn && !s.lightOn) { badgeLevel = 3; badgeText = 'ОН ЗАМЕР · ТИШИНА'; }
      else if (th.focus > 0.01) badgeText = 'ЛУЧ ДЕРЖИТ';
      else if (th.progress > 0.72) badgeText = 'ОН У КАБИНЫ';
      else badgeText = 'ОБЪЕКТ В ТУМАНЕ';
    } else if (th.state === 'retreating') { badgeLevel = 3; badgeText = 'ОТСТУПАЕТ В ТУМАН'; }
    else if (s.attention > CFG.threatThreshold * 0.72) { badgeLevel = 1; badgeText = 'ШУМ В ЭФИРЕ'; }
    dom.threatBadge.dataset.level = String(badgeLevel);
    dom.threatText.textContent = badgeText;

    /* Полоса удержания луча */
    const showFocus = s.state === 'playing' && th.state === 'approaching' && s.lightOn && th.focus > 0.01;
    dom.threatPanel.classList.toggle('is-visible', showFocus);
    dom.threatPanel.setAttribute('aria-hidden', String(!showFocus));
    if (showFocus) {
      dom.focusBar.style.width = `${clamp(th.focus / CFG.threatFocusTime * 100, 0, 100).toFixed(1)}%`;
      dom.focusText.textContent = `${Math.min(th.focus, CFG.threatFocusTime).toFixed(1)} с`;
    }

    /* Помехи на стекле */
    if (s.state === 'playing') {
      const glitch = th.state === 'approaching' ? clamp((th.progress - 0.55) * 0.85, 0, 0.42) : 0;
      dom.app.style.setProperty('--interference', glitch.toFixed(3));
    } else if (s.state === 'victory' || s.state === 'defeat') {
      dom.app.style.setProperty('--interference', '0');
    }

    /* Кнопка звука */
    dom.btnMute.setAttribute('aria-pressed', String(sound.muted));
    dom.btnMute.textContent = sound.muted ? 'ЗВУК ВЫКЛ' : 'ЗВУК ВКЛ';
  }

  /* ======================================================================
     12. CANVAS: ПОДГОТОВКА И ВИЗУАЛЬНЫЕ ЭФФЕКТЫ
     ====================================================================== */

  function seedSnow() {
    const rnd = mulberry32(4411);
    const count = Math.round(clamp(view.w * view.h / 5200, 52, 165));
    const pxScale = clamp(Math.min(view.w, view.h) / 700, 0.7, 1.45);
    fx.snow = [];
    for (let i = 0; i < count; i++) {
      fx.snow.push({
        x: rnd(), y: rnd(),
        vy: 0.055 + rnd() * 0.095,
        vx: (rnd() - 0.35) * 0.026 - 0.012,
        r: (0.65 + rnd() * 1.65) * pxScale,
        alpha: 0.28 + rnd() * 0.55,
        phase: rnd() * 6.283,
        wobble: 0.004 + rnd() * 0.009,
        speed: 0.8 + rnd() * 1.7,
        ash: rnd() < 0.3
      });
    }
  }

  function seedFog() {
    const rnd = mulberry32(7331);
    fx.fog = [];
    for (let i = 0; i < 9; i++) {
      fx.fog.push({
        x: rnd(), y: 0.42 + rnd() * 0.43,
        rx: 0.16 + rnd() * 0.21, ry: 0.055 + rnd() * 0.075,
        speed: (0.0035 + rnd() * 0.008) * (rnd() < 0.5 ? -1 : 1),
        phase: rnd() * 6.283,
        alpha: 0.055 + rnd() * 0.055,
        near: rnd() < 0.42
      });
    }
  }

  function buildStaticScene() {
    const rnd = mulberry32(1847);

    // Неровный гребень далёкого отвала на горизонте
    const ridge = [];
    for (let i = 0; i <= 18; i++) {
      const x = i / 18;
      const edge = (i === 0 || i === 18) ? 0 : 1;
      ridge.push({ x, y: 0.452 + edge * (Math.sin(i * 1.9) * 0.012 + (rnd() - 0.5) * 0.03) });
    }

    // Звёзды
    const stars = [];
    for (let i = 0; i < 56; i++) {
      stars.push({
        x: rnd(), y: rnd() * 0.36, r: 0.6 + rnd() * 1.25,
        p: rnd() * 6.283, f: 0.6 + rnd() * 1.8, a: 0.25 + rnd() * 0.55
      });
    }

    // Крупные куски породы в забое (локальные координаты -1..1 / 0..1)
    const rockChunks = [];
    while (rockChunks.length < 34) {
      const x = rnd() * 2 - 1, y = rnd();
      if (Math.abs(x) > 0.62 + 0.36 * y) continue;
      rockChunks.push({ x, y, s: 0.028 + rnd() * 0.05, rot: rnd() * 3.14, shade: 0.55 + rnd() * 0.5 });
    }

    // Мелкая россыпь на переднем плане
    const groundDots = [];
    for (let i = 0; i < 95; i++) {
      groundDots.push({
        x: rnd(), y: 0.73 + rnd() * 0.25, r: 0.7 + rnd() * 2.2,
        a: 0.06 + rnd() * 0.16, warm: rnd() < 0.25
      });
    }

    // Огни на уступах
    const farLights = [
      { x: 0.075, y: 0.585, p: 0.4, big: false }, { x: 0.315, y: 0.612, p: 2.1, big: false },
      { x: 0.675, y: 0.614, p: 4.2, big: false }, { x: 0.93, y: 0.59, p: 1.3, big: false },
      { x: 0.86, y: 0.718, p: 3.3, big: true }, { x: 0.17, y: 0.727, p: 5.1, big: false }
    ];

    fx.staticScene = { ridge, stars, rockChunks, groundDots, farLights };
  }

  function resizeCanvas() {
    const rect = dom.windshield.getBoundingClientRect();
    const newW = Math.max(1, rect.width), newH = Math.max(1, rect.height);
    const oldW = view.w, oldH = view.h;
    view.w = newW; view.h = newH;
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);

    dom.canvas.width = Math.round(newW * view.dpr);
    dom.canvas.height = Math.round(newH * view.dpr);
    ctx = dom.canvas.getContext('2d');
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);

    if (oldW > 0 && oldH > 0) {
      // Сохраняем положение ковша относительно новых размеров
      game.bucketPos.x *= newW / oldW;
      game.bucketPos.y *= newH / oldH;
      if (game.action) {
        game.action.target = game.action.type === 'scoop'
          ? { x: ZONE_ROCK.x * newW, y: (ZONE_ROCK.y - 0.012) * newH }
          : { x: ZONE_TRUCK.x * newW, y: (ZONE_TRUCK.y - 0.028) * newH };
      }
    } else {
      game.bucketPos.x = game.aim.x * newW;
      game.bucketPos.y = game.aim.y * newH;
    }

    buildStaticScene();
    seedSnow();
    seedFog();
  }

  function getBucketSize() {
    return Math.max(46, Math.min(110, Math.min(view.w * 0.09, view.h * 0.2)));
  }

  /** Частицы работающего ковша: пыль при заборе и куски угля при разгрузке. */
  function emitWorkParticles(dt) {
    const s = game, a = s.action;
    if (!a || s.state !== 'playing' || !view.w) return;
    const rate = a.type === 'scoop' ? 26 : 36;
    fx.emitAcc += dt * rate;
    const bs = getBucketSize();
    while (fx.emitAcc >= 1) {
      fx.emitAcc -= 1;
      if (a.type === 'scoop') {
        const dust = Math.random() < 0.45;
        fx.chunks.push({
          x: s.bucketPos.x + (Math.random() - 0.35) * bs * 0.8,
          y: s.bucketPos.y + bs * (0.2 + Math.random() * 0.3),
          vx: (Math.random() - 0.45) * 150, vy: -30 - Math.random() * 150,
          g: 320, life: 0.35 + Math.random() * 0.45, maxLife: 0.8,
          size: dust ? 1.2 + Math.random() * 2.2 : 1.4 + Math.random() * 2.8,
          color: dust ? '#9b917a' : ['#171713', '#2a261d', '#3a3226'][Math.floor(Math.random() * 3)],
          alpha: dust ? 0.26 : 0.9, floor: null, shape: dust ? 'dot' : 'chunk', rot: Math.random() * 3.14,
          vr: (Math.random() - 0.5) * 8
        });
      } else {
        const dust = Math.random() < 0.2;
        const bedX = ZONE_TRUCK.x * view.w;
        fx.chunks.push({
          x: s.bucketPos.x + (Math.random() - 0.5) * bs * 0.7,
          y: s.bucketPos.y + bs * (0.15 + Math.random() * 0.25),
          vx: (bedX - s.bucketPos.x) * (0.8 + Math.random() * 0.9) + (Math.random() - 0.5) * 70,
          vy: 40 + Math.random() * 150,
          g: 620, life: 0.5 + Math.random() * 0.4, maxLife: 0.9,
          size: dust ? 1.2 + Math.random() * 2 : 1.8 + Math.random() * 3.3,
          color: dust ? '#a59a82' : ['#121310', '#24211a', '#353025', '#0c0e0c'][Math.floor(Math.random() * 4)],
          alpha: dust ? 0.24 : 0.95,
          floor: view.h * (ZONE_TRUCK.y + 0.055) + (Math.random() - 0.5) * 16,
          shape: dust ? 'dot' : 'chunk', rot: Math.random() * 3.14, vr: (Math.random() - 0.5) * 10
        });
      }
    }
    // Страховка от разрастания массива
    if (fx.chunks.length > 260) fx.chunks.splice(0, fx.chunks.length - 260);
  }

  /**
   * Обновляет только визуальную часть: снег, туман, частицы, плавные стрелу и луч,
   * дрожание камеры и рассвет. Правила смены обновляются в update().
   */
  function updateEffects(dt) {
    const s = game;
    fx.time += dt;

    /* --- Луч прожектора и стрела --- */
    const beamTargetOn = (s.state === 'playing' && s.lightOn) || s.state === 'menu' || s.state === 'contact';
    const beamTargetLevel = s.state === 'menu' ? 0.72 : s.state === 'contact' ? 0.9 : beamTargetOn ? 1 : 0;
    s.beamLevel += (beamTargetLevel - s.beamLevel) * (1 - Math.exp(-dt * 11));
    if (s.beamLevel < 0.002) s.beamLevel = 0;

    let beamTX = s.aim.x, beamTY = s.aim.y;
    if (s.state === 'menu') {
      // В меню прожектор медленно шарит по разрезу
      s.aim.x = 0.55 + 0.11 * Math.sin(fx.time * 0.17);
      s.aim.y = 0.58 + 0.05 * Math.sin(fx.time * 0.23 + 0.8);
      beamTX = 0.58 + 0.24 * Math.sin(fx.time * 0.29 + 0.4);
      beamTY = 0.57 + 0.095 * Math.sin(fx.time * 0.37 + 1.3);
    }
    if (s.state === 'playing' || s.state === 'menu' || s.state === 'contact') {
      const kb = 1 - Math.exp(-dt * (s.state === 'menu' ? 2.6 : 16));
      s.beam.x += (beamTX - s.beam.x) * kb;
      s.beam.y += (beamTY - s.beam.y) * kb;
    }

    if (view.w) {
      let tgx, tgy, rate = 11;
      if (s.state === 'playing' && s.action) {
        tgx = s.action.target.x; tgy = s.action.target.y; rate = 14;
      } else if (s.state === 'playing' || s.state === 'menu') {
        tgx = s.aim.x * view.w; tgy = s.aim.y * view.h;
        if (s.state === 'menu') rate = 2.4;
      } else {
        tgx = s.bucketPos.x; tgy = s.bucketPos.y;
      }
      const k = 1 - Math.exp(-dt * rate);
      s.bucketPos.x += (tgx - s.bucketPos.x) * k;
      s.bucketPos.y += (tgy - s.bucketPos.y) * k;
    }

    /* --- Частицы --- */
    emitWorkParticles(dt);
    for (let i = fx.chunks.length - 1; i >= 0; i--) {
      const p = fx.chunks[i];
      p.life -= dt;
      if (p.life <= 0) { fx.chunks.splice(i, 1); continue; }
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.floor !== null && p.y >= p.floor) {
        p.y = p.floor;
        p.vy *= -0.18;
        p.vx *= 0.55;
        p.life = Math.min(p.life, 0.18);
      }
    }

    /* --- Снег и пепел --- */
    for (const f of fx.snow) {
      f.y += f.vy * dt;
      f.x += (f.vx - 0.018 + Math.sin(fx.time * f.speed + f.phase) * f.wobble) * dt;
      if (f.y > 1.03) { f.y = -0.03; f.x = Math.random(); }
      if (f.x < -0.03) f.x += 1.06;
      if (f.x > 1.03) f.x -= 1.06;
    }

    /* --- Туман --- */
    for (const f of fx.fog) {
      f.x += f.speed * dt;
      f.y += Math.sin(fx.time * 0.07 + f.phase) * 0.0025 * dt;
      if (f.x < -0.35) f.x += 1.7;
      if (f.x > 1.35) f.x -= 1.7;
    }

    /* --- Дрожание кабины --- */
    let amp = 0;
    if (s.state === 'playing') {
      if (s.action) amp = 4.2;
      else if (s.engineOn) amp = 0.38;
      if (s.lightOn) amp += 0.2;
      if (s.threat.state === 'approaching') amp += Math.pow(s.threat.progress, 2) * 5.5;
      if (s.overheatTimer > 0 || s.freezeTimer > 0) amp += 1.6;
    } else if (s.state === 'contact') {
      amp = 15;
    }
    if (REDUCED_MOTION) amp = 0;
    fx.shakeX = (Math.random() * 2 - 1) * amp;
    fx.shakeY = (Math.random() * 2 - 1) * amp;
    dom.canvas.style.transform = amp > 0.01 ? `translate3d(${fx.shakeX.toFixed(2)}px, ${fx.shakeY.toFixed(2)}px, 0)` : 'none';

    /* --- Рассвет после победы --- */
    if (s.state === 'victory') s.dawn = Math.min(1, s.dawn + dt / 6.5);
  }

  /* ======================================================================
     13. CANVAS: ФОН, УСТУПЫ, ЗАБОЙ, САМОСВАЛ
     ====================================================================== */

  const FONT_UI = 'Consolas, "Courier New", monospace';
  const FONT_DISPLAY = '"Arial Narrow", "Segoe UI", Impact, sans-serif';

  // Контуры уступов разреза (нормированные координаты): левая и правая стенки карьера
  const PIT_LEFT = [
    [[0, 0.505], [0.27, 0.538], [0.385, 0.598], [0.452, 0.678], [0.495, 0.79]],
    [[0, 0.567], [0.22, 0.585], [0.335, 0.636], [0.405, 0.706], [0.468, 0.80]],
    [[0, 0.637], [0.175, 0.65], [0.287, 0.70], [0.36, 0.762], [0.44, 0.822]],
    [[0, 0.71], [0.12, 0.727], [0.23, 0.775], [0.32, 0.846], [0.41, 0.922]]
  ];
  const PIT_RIGHT = [
    [[0.505, 0.79], [0.55, 0.678], [0.62, 0.598], [0.73, 0.538], [1, 0.512]],
    [[0.532, 0.80], [0.59, 0.706], [0.665, 0.636], [0.78, 0.585], [1, 0.577]],
    [[0.56, 0.822], [0.625, 0.762], [0.70, 0.70], [0.825, 0.65], [1, 0.647]],
    [[0.59, 0.922], [0.67, 0.846], [0.76, 0.775], [0.875, 0.727], [1, 0.71]]
  ];

  /** Прямоугольник со скруглёнными углами (собственный путь, без ctx.roundRect). */
  function rr(x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  /** Небольшая бирка с текстом (и, при необходимости, подписью и полосой прогресса). */
  function drawTag(text, cx, top, opts = {}) {
    const fontSize = opts.fontSize || 11;
    const padX = opts.padX || 8, padY = opts.padY || 5;
    const sub = opts.sub || null;
    const bar = opts.bar === undefined ? null : opts.bar;
    ctx.save();
    ctx.font = `700 ${fontSize}px ${FONT_UI}`;
    let textW = ctx.measureText(text).width;
    ctx.font = `600 ${Math.max(8, fontSize - 1.5)}px ${FONT_UI}`;
    const subW = sub ? ctx.measureText(sub).width : 0;
    const bw = Math.max(textW, subW, 58) + padX * 2;
    const bh = padY * 2 + fontSize + (sub ? fontSize : 0) + (bar !== null ? 8 : 0);
    const x = cx - bw / 2, y = top;
    rr(x, y, bw, bh, 2);
    ctx.fillStyle = opts.bg || 'rgba(7,11,9,0.86)';
    ctx.fill();
    ctx.strokeStyle = opts.border || 'rgba(255,176,0,0.42)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = opts.color || '#ffd572';
    ctx.font = `700 ${fontSize}px ${FONT_UI}`;
    ctx.fillText(text, cx, y + padY + fontSize / 2 + 0.5);
    let cy = y + padY + fontSize;
    if (sub) {
      ctx.fillStyle = opts.subColor || 'rgba(221,214,196,0.82)';
      ctx.font = `600 ${Math.max(8, fontSize - 1.5)}px ${FONT_UI}`;
      ctx.fillText(sub, cx, cy + (fontSize - 1.5) / 2 + 1.5);
      cy += fontSize;
    }
    if (bar !== null) {
      const bx = x + padX, by = cy + 3, bwi = bw - padX * 2;
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(bx, by, bwi, 3);
      ctx.fillStyle = opts.barColor || '#ffb000';
      ctx.fillRect(bx, by, bwi * clamp(bar, 0, 1), 3);
    }
    ctx.restore();
    return { x, y, w: bw, h: bh };
  }

  /* ---------- Небо, звёзды, луна и рассвет ---------- */

  function drawSky(t, dawn) {
    const w = view.w, h = view.h;
    const g = ctx.createLinearGradient(0, 0, 0, h * 0.58);
    g.addColorStop(0, mixHex(COL.nightTop, COL.dawnTop, dawn));
    g.addColorStop(0.62, mixHex(COL.nightMid, COL.dawnMid, dawn));
    g.addColorStop(1, mixHex(COL.nightHor, COL.dawnHor, dawn));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h * 0.62);

    // Звёзды гаснут к рассвету
    if (dawn < 0.98 && fx.staticScene) {
      ctx.save();
      ctx.fillStyle = '#e4eee8';
      for (const st of fx.staticScene.stars) {
        const a = st.a * (1 - dawn) * (0.58 + 0.42 * Math.sin(t * st.f + st.p));
        if (a <= 0.015) continue;
        ctx.globalAlpha = a;
        ctx.beginPath();
        ctx.arc(st.x * w, st.y * h, st.r, 0, 6.283);
        ctx.fill();
      }
      ctx.restore();
    }

    // Луна в туманном ореоле
    const mx = w * 0.78, my = h * 0.165, mr = Math.max(15, Math.min(w, h) * 0.048);
    ctx.save();
    ctx.globalAlpha = 1 - dawn * 0.9;
    const halo = ctx.createRadialGradient(mx, my, mr * 0.3, mx, my, mr * 5.2);
    halo.addColorStop(0, 'rgba(188,212,206,0.2)');
    halo.addColorStop(0.35, 'rgba(130,165,165,0.075)');
    halo.addColorStop(1, 'rgba(100,130,130,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(mx - mr * 5.2, my - mr * 5.2, mr * 10.4, mr * 10.4);
    const disc = ctx.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, mr * 0.1, mx, my, mr);
    disc.addColorStop(0, '#e3ede5');
    disc.addColorStop(0.55, '#a9bcb6');
    disc.addColorStop(1, '#6d8382');
    ctx.fillStyle = disc;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, 6.283);
    ctx.fill();
    // Полосы тумана перед луной
    ctx.fillStyle = 'rgba(8,16,19,0.5)';
    ctx.beginPath();
    ctx.ellipse(mx - mr * 1.8, my + mr * 0.45, mr * 2.9, mr * 0.36, -0.08, 0, 6.283);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(mx + mr * 1.5, my - mr * 0.25, mr * 2.5, mr * 0.24, 0.04, 0, 6.283);
    ctx.fill();
    ctx.restore();

    // Солнце и тёплое зарево после победы
    if (dawn > 0.01) {
      const sd = smoothstep(dawn);
      const sx = w * 0.62, sy = h * (0.505 - 0.085 * sd);
      const r = Math.max(40, Math.min(w, h) * 0.24);
      const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 2.7);
      sg.addColorStop(0, `rgba(255,226,166,${0.78 * sd})`);
      sg.addColorStop(0.2, `rgba(255,172,92,${0.44 * sd})`);
      sg.addColorStop(0.55, `rgba(208,96,70,${0.18 * sd})`);
      sg.addColorStop(1, 'rgba(120,60,70,0)');
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.fillStyle = sg;
      ctx.fillRect(0, 0, w, h * 0.82);
      ctx.fillStyle = `rgba(255,240,200,${0.95 * sd})`;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(16, Math.min(w, h) * 0.052), 0, 6.283);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.globalAlpha = 0.14 * sd;
      ctx.strokeStyle = '#ffd38a';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const ang = -2.52 + i * 0.35 + Math.sin(t * 0.2 + i) * 0.03;
        ctx.beginPath();
        ctx.moveTo(sx + Math.cos(ang) * r * 0.32, sy + Math.sin(ang) * r * 0.32);
        ctx.lineTo(sx + Math.cos(ang) * r * 2.3, sy + Math.sin(ang) * r * 2.3);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  /* ---------- Дальний план: гребень, уступы, огни ---------- */

  function traceNorm(points) {
    for (let i = 0; i < points.length; i++) {
      const px = points[i][0] * view.w, py = points[i][1] * view.h;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
  }

  function drawFarPit(t, dawn) {
    const w = view.w, h = view.h, sc = fx.staticScene;
    if (!sc) return;

    // Дальний гребень за карьером
    ctx.beginPath();
    ctx.moveTo(0, h * 0.58);
    for (const p of sc.ridge) ctx.lineTo(p.x * w, p.y * h);
    ctx.lineTo(w, h * 0.58);
    ctx.closePath();
    ctx.fillStyle = mixHex('#071013', '#342a2f', dawn, 0.96);
    ctx.fill();

    // Силуэт обогатительной фабрики на горизонте
    const px0 = w * 0.86, py0 = h * 0.46;
    ctx.save();
    ctx.strokeStyle = mixHex('#050c0e', '#1d181d', dawn, 0.96);
    ctx.fillStyle = mixHex('#050c0e', '#1d181d', dawn, 0.96);
    ctx.lineWidth = Math.max(1.5, w * 0.0014);
    ctx.beginPath();
    ctx.moveTo(px0 - w * 0.035, py0); ctx.lineTo(px0 - w * 0.03, py0 - h * 0.075);
    ctx.lineTo(px0 - w * 0.012, py0 - h * 0.075); ctx.lineTo(px0 - w * 0.006, py0);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px0 - w * 0.02, py0 - h * 0.075); ctx.lineTo(px0 + w * 0.05, py0 - h * 0.12);
    ctx.lineTo(px0 + w * 0.052, py0 - h * 0.112); ctx.lineTo(px0 - w * 0.008, py0 - h * 0.065);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(px0 + w * 0.02, py0 - h * 0.02); ctx.lineTo(px0 + w * 0.02, py0 - h * 0.145);
    ctx.lineTo(px0 + w * 0.026, py0 - h * 0.145); ctx.lineTo(px0 + w * 0.026, py0 - h * 0.02);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    // Проблесковый маячок фабрики
    const beaconA = 0.35 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.9), 3);
    ctx.save();
    ctx.fillStyle = `rgba(255,86,57,${beaconA})`;
    ctx.beginPath(); ctx.arc(px0 + w * 0.023, py0 - h * 0.148, 2.2, 0, 6.283); ctx.fill();
    ctx.restore();

    // Верхняя стена карьера (от горизонта до первого уступа)
    ctx.beginPath();
    ctx.moveTo(0, h * 0.47);
    ctx.lineTo(w, h * 0.47);
    traceNorm(PIT_RIGHT[0].slice().reverse());
    traceNorm(PIT_LEFT[0].slice().reverse());
    ctx.closePath();
    const wall = ctx.createLinearGradient(0, h * 0.47, 0, h * 0.82);
    wall.addColorStop(0, mixHex('#0c181b', '#563a3c', dawn, 1));
    wall.addColorStop(1, mixHex('#050c0e', '#1a1519', dawn, 1));
    ctx.fillStyle = wall;
    ctx.fill();

    // Ступенчатые уступы: каждая полоса темнее предыдущей
    const bandCols = [
      ['#0a1518', '#3b2b32'], ['#081215', '#2c2129'], ['#060e10', '#201a20']
    ];
    const p1 = PIT_LEFT[1], p2 = PIT_LEFT[2], p3 = PIT_LEFT[3];
    const r1 = PIT_RIGHT[1], r2 = PIT_RIGHT[2], r3 = PIT_RIGHT[3];
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      traceNorm(PIT_LEFT[i]); traceNorm(PIT_RIGHT[i]);
      traceNorm(PIT_RIGHT[i + 1].slice().reverse()); traceNorm(PIT_LEFT[i + 1].slice().reverse());
      ctx.closePath();
      ctx.fillStyle = mixHex(bandCols[i][0], bandCols[i][1], dawn, 1);
      ctx.fill();
    }
    // Дно карьера
    ctx.beginPath();
    traceNorm(PIT_LEFT[3]); traceNorm(PIT_RIGHT[3]);
    ctx.lineTo(w, h * 1.02); ctx.lineTo(0, h * 1.02);
    ctx.closePath();
    ctx.fillStyle = mixHex('#050b0c', '#151216', dawn, 1);
    ctx.fill();

    // Пласты угля — тёмные прерывистые полосы вдоль уступов
    ctx.save();
    ctx.setLineDash([Math.max(18, w * 0.022), Math.max(10, w * 0.012), 5, Math.max(10, w * 0.012)]);
    ctx.lineWidth = Math.max(3, h * 0.009);
    ctx.strokeStyle = mixHex('#050707', '#1d1414', dawn, 0.8);
    for (const edge of [PIT_LEFT[0], PIT_LEFT[1], PIT_LEFT[2], PIT_RIGHT[0], PIT_RIGHT[1], PIT_RIGHT[2]]) {
      ctx.beginPath();
      for (let k = 0; k < edge.length; k++) {
        const x = edge[k][0] * w, y = edge[k][1] * h + h * 0.016;
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Светлые кромки уступов
    for (let i = 3; i >= 0; i--) {
      ctx.beginPath();
      traceNorm(PIT_LEFT[i]); traceNorm(PIT_RIGHT[i]);
      ctx.lineWidth = i === 0 ? 1.8 : 1.25;
      ctx.strokeStyle = i === 0
        ? `rgba(164,190,182,${0.22 + 0.2 * dawn})`
        : `rgba(142,168,162,${0.11 + 0.12 * dawn})`;
      ctx.stroke();
    }
    // Тонкие штрихи-«ступеньки» на изломах
    ctx.save();
    ctx.strokeStyle = `rgba(154,180,174,${0.08 + 0.08 * dawn})`;
    ctx.lineWidth = 1;
    for (const edge of [p1, p2, p3, r1, r2, r3]) {
      for (let k = 0; k < edge.length; k++) {
        const x = edge[k][0] * w, y = edge[k][1] * h;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w * 0.012, y + h * 0.022); ctx.stroke();
      }
    }
    ctx.restore();

    // Тусклые огни на уступах
    for (const l of sc.farLights) {
      const lx = l.x * w, ly = l.y * h;
      const a = 0.45 + 0.3 * Math.sin(t * 1.3 + l.p);
      const rad = (l.big ? 3.2 : 2) * clamp(w / 1100, 0.7, 1.4);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const gl = ctx.createRadialGradient(lx, ly, 0, lx, ly, rad * 6);
      gl.addColorStop(0, `rgba(255,176,0,${0.4 * a})`);
      gl.addColorStop(1, 'rgba(255,150,0,0)');
      ctx.fillStyle = gl;
      ctx.fillRect(lx - rad * 6, ly - rad * 6, rad * 12, rad * 12);
      ctx.fillStyle = `rgba(255,212,120,${a})`;
      ctx.beginPath(); ctx.arc(lx, ly, rad, 0, 6.283); ctx.fill();
      ctx.restore();
    }
  }

  /* ---------- Передний план: площадка, дорога, россыпь ---------- */

  function drawGround(t, dawn) {
    const w = view.w, h = view.h, sc = fx.staticScene;

    // Основание площадки
    ctx.beginPath();
    ctx.moveTo(0, h * 0.70);
    ctx.lineTo(w * 0.34, h * 0.735);
    ctx.lineTo(w * 0.55, h * 0.765);
    ctx.lineTo(w * 0.80, h * 0.725);
    ctx.lineTo(w, h * 0.69);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    const gg = ctx.createLinearGradient(0, h * 0.70, 0, h);
    gg.addColorStop(0, mixHex('#0b1111', '#2a2020', dawn, 1));
    gg.addColorStop(0.34, mixHex('#090d0c', '#181315', dawn, 1));
    gg.addColorStop(1, '#030505');
    ctx.fillStyle = gg;
    ctx.fill();

    // Кромка переднего уступа
    ctx.beginPath();
    ctx.moveTo(0, h * 0.70);
    ctx.lineTo(w * 0.34, h * 0.735);
    ctx.lineTo(w * 0.55, h * 0.765);
    ctx.lineTo(w * 0.80, h * 0.725);
    ctx.lineTo(w, h * 0.69);
    ctx.strokeStyle = `rgba(150,170,160,${0.12 + 0.1 * dawn})`;
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Отвальная дорога, по которой заходят самосвалы
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(w * 0.40, h * 0.905);
    ctx.quadraticCurveTo(w * 0.66, h * 0.895, w, h * 0.835);
    ctx.lineTo(w, h * 0.955);
    ctx.quadraticCurveTo(w * 0.66, h * 0.985, w * 0.34, h * 0.965);
    ctx.closePath();
    ctx.fillStyle = mixHex('#111614', '#32272a', dawn, 0.62);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.36)';
    ctx.lineWidth = Math.max(3, h * 0.009);
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      ctx.moveTo(w * 0.40, h * (0.925 + k * 0.03));
      ctx.quadraticCurveTo(w * 0.66, h * (0.92 + k * 0.03), w, h * (0.865 + k * 0.035));
      ctx.stroke();
    }
    ctx.strokeStyle = `rgba(210,200,160,${0.045 + 0.04 * dawn})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(w * 0.42, h * 0.897);
    ctx.quadraticCurveTo(w * 0.66, h * 0.887, w, h * 0.826);
    ctx.stroke();
    ctx.restore();

    // Россыпь и мелкие камешки
    if (sc) {
      for (const d of sc.groundDots) {
        ctx.fillStyle = d.warm
          ? `rgba(170,140,96,${d.a * 0.8})`
          : `rgba(180,196,188,${d.a})`;
        ctx.beginPath();
        ctx.arc(d.x * w, d.y * h, d.r * clamp(w / 1200, 0.7, 1.2), 0, 6.283);
        ctx.fill();
      }
    }

    // Пятна снега и инея у бортов площадки
    const patches = [
      [0.035, 0.925, 0.06, 0.016], [0.105, 0.975, 0.07, 0.018], [0.46, 0.955, 0.09, 0.014],
      [0.56, 0.735, 0.04, 0.009], [0.92, 0.90, 0.055, 0.014], [0.985, 0.76, 0.035, 0.011]
    ];
    for (const [x, y, rx, ry] of patches) {
      ctx.fillStyle = `rgba(176,202,206,${0.045 + 0.035 * dawn})`;
      ctx.beginPath();
      ctx.ellipse(x * w, y * h, rx * w, ry * h, -0.06, 0, 6.283);
      ctx.fill();
    }

    // Тёплый отсвет рассвета на площадке
    if (dawn > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const dg = ctx.createLinearGradient(0, h * 0.70, 0, h);
      dg.addColorStop(0, `rgba(255,170,96,${0.24 * dawn})`);
      dg.addColorStop(1, 'rgba(255,140,80,0)');
      ctx.fillStyle = dg;
      ctx.fillRect(0, h * 0.70, w, h * 0.3);
      ctx.restore();
    }
  }

  /* ---------- Забой: куча породы слева ---------- */

  function drawRockPile(t, dawn) {
    const w = view.w, h = view.h, sc = fx.staticScene;
    const cx = 0.235 * w, baseY = 0.875 * h;
    const sx = w * 0.20, sy = h * 0.195;

    // Тень под кучей
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY + h * 0.006, sx * 1.08, sy * 0.18, 0, 0, 6.283);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(cx, baseY);

    // Силуэт насыпи
    ctx.beginPath();
    ctx.moveTo(-sx, 0);
    ctx.quadraticCurveTo(-sx * 0.82, -sy * 0.5, -sx * 0.4, -sy * 0.96);
    ctx.quadraticCurveTo(-sx * 0.04, -sy * 1.25, sx * 0.2, -sy * 1.08);
    ctx.quadraticCurveTo(sx * 0.6, -sy * 0.82, sx * 0.84, -sy * 0.4);
    ctx.quadraticCurveTo(sx * 0.96, -sy * 0.15, sx, 0);
    ctx.closePath();
    const pg = ctx.createLinearGradient(0, -sy * 1.25, 0, 0);
    pg.addColorStop(0, mixHex('#141a17', '#3a2d2c', dawn, 1));
    pg.addColorStop(0.55, mixHex('#0a0f0e', '#1c1718', dawn, 1));
    pg.addColorStop(1, '#040606');
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.strokeStyle = `rgba(160,182,174,${0.14 + 0.12 * dawn})`;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Крупные куски угля и породы
    if (sc) {
      for (const ch of sc.rockChunks) {
        const px = ch.x * sx * (1.0 - 0.48 * ch.y);
        const py = -ch.y * sy * 1.17;
        const s = ch.s * Math.min(w, h) * 0.36;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ch.rot + 0.04 * Math.sin(t * 0.5 + ch.x * 9));
        ctx.beginPath();
        ctx.moveTo(-s, s * 0.25);
        ctx.lineTo(-s * 0.5, -s * 0.75);
        ctx.lineTo(s * 0.35, -s);
        ctx.lineTo(s, -s * 0.1);
        ctx.lineTo(s * 0.55, s * 0.7);
        ctx.lineTo(-s * 0.4, s * 0.8);
        ctx.closePath();
        ctx.fillStyle = mixHex('#11140f', '#3a3028', dawn, 0.94);
        ctx.globalAlpha = clamp(0.45 + ch.shade * 0.55, 0, 1);
        ctx.fill();
        ctx.globalAlpha = 0.36;
        ctx.strokeStyle = mixHex('#5d6355', '#d6a36e', dawn, 1);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-s * 0.5, -s * 0.72);
        ctx.lineTo(s * 0.32, -s * 0.94);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Пыль и мелкая крошка у подножия
    ctx.fillStyle = `rgba(150,136,108,${0.08 + 0.04 * dawn})`;
    for (let i = 0; i < 9; i++) {
      const px = -sx * 0.85 + (i / 8) * sx * 1.6;
      const py = -sy * 0.05 - Math.abs(Math.sin(i * 2.1)) * sy * 0.14;
      ctx.beginPath();
      ctx.arc(px, py, 1.4 + (i % 3), 0, 6.283);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ---------- Самосвал ---------- */

  function truckOffsetPx(t) {
    if (t.state === 'arriving') {
      const p = clamp(1 - t.timer / CFG.truckArrive, 0, 1);
      return view.w * 0.62 * (1 - easeOutCubic(p));
    }
    if (t.state === 'leaving') {
      const p = clamp(1 - t.timer / CFG.truckLeave, 0, 1);
      return view.w * 0.66 * easeInCubic(p);
    }
    return 0;
  }

  function drawTruck(t, dawn) {
    const tr = game.activeTruck;
    if (!tr) return;
    const w = view.w, h = view.h;
    const offset = truckOffsetPx(tr);
    const tx = 0.73 * w + offset;
    const groundY = 0.915 * h;
    const k = 0.30 * w / 200;
    if (tx < -w * 0.25 || tx > w * 1.3) return;

    const paint = (night, day) => mixHex(night, day, dawn * 0.75, 1);

    // Свет фар на площадке
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const hx = tx - 102 * k, hy = groundY - 10 * k;
    const hg = ctx.createRadialGradient(hx, hy, 2, hx - 30 * k, hy, 130 * k);
    hg.addColorStop(0, `rgba(255,214,140,${0.18 * (1 - dawn * 0.8)})`);
    hg.addColorStop(1, 'rgba(255,190,100,0)');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.ellipse(hx - 25 * k, groundY + 2 * k, 135 * k, 26 * k, 0.03, 0, 6.283);
    ctx.fill();
    ctx.restore();

    // Тень под машиной
    ctx.save();
    ctx.translate(tx, groundY + 4 * k);
    ctx.scale(1, 0.2);
    const sh = ctx.createRadialGradient(0, 0, 8 * k, 0, 0, 128 * k);
    sh.addColorStop(0, 'rgba(0,0,0,0.7)');
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh;
    ctx.beginPath();
    ctx.arc(0, 0, 128 * k, 0, 6.283);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(tx, groundY);
    ctx.scale(k, k);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Колёса
    const drawWheel = (x, r) => {
      ctx.fillStyle = '#030505';
      ctx.beginPath(); ctx.arc(x, -r, r, 0, 6.283); ctx.fill();
      ctx.strokeStyle = '#3d4136';
      ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.arc(x, -r, r - 2.6, 0, 6.283); ctx.stroke();
      ctx.fillStyle = '#504c3d';
      ctx.beginPath(); ctx.arc(x, -r, r * 0.37, 0, 6.283); ctx.fill();
      ctx.fillStyle = '#0a0c0a';
      ctx.beginPath(); ctx.arc(x, -r, r * 0.16, 0, 6.283); ctx.fill();
      ctx.strokeStyle = 'rgba(196,186,146,0.18)';
      ctx.lineWidth = 1.3;
      for (let a = 0.25; a < Math.PI; a += 0.58) {
        ctx.beginPath(); ctx.arc(x, -r, r - 4.6, a, a + 0.19); ctx.stroke();
      }
    };
    drawWheel(-70, 15);
    drawWheel(18, 19);
    drawWheel(48, 19);

    // Рама и бак
    ctx.fillStyle = '#141612';
    rr(-95, -28, 187, 15, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(210,190,130,0.18)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(-93, -28); ctx.lineTo(87, -28); ctx.stroke();
    ctx.fillStyle = '#25271f';
    rr(-36, -24, 32, 12, 3); ctx.fill();

    // Кузов: внешний трапециевидный силуэт
    const bodyGrad = ctx.createLinearGradient(0, -80, 0, -24);
    bodyGrad.addColorStop(0, paint('#7e5214', '#c9842a'));
    bodyGrad.addColorStop(0.5, paint('#5d3c0f', '#98601d'));
    bodyGrad.addColorStop(1, paint('#35240a', '#5c3a13'));
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#1a1206';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-52, -25); ctx.lineTo(-57, -70); ctx.lineTo(-47, -79);
    ctx.lineTo(54, -79); ctx.lineTo(68, -70); ctx.lineTo(58, -25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Внутренняя полость кузова
    ctx.fillStyle = '#070908';
    ctx.beginPath();
    ctx.moveTo(-39, -62); ctx.lineTo(50, -62); ctx.lineTo(47, -32); ctx.lineTo(-35, -32);
    ctx.closePath();
    ctx.fill();

    // Уголь в кузове
    const ratio = clamp(tr.load / 100, 0, 1);
    if (ratio > 0.01) {
      const topY = lerp(-32, -63, ratio);
      ctx.fillStyle = '#181712';
      ctx.beginPath();
      ctx.moveTo(-35, -32);
      ctx.lineTo(-37, topY + 2);
      for (let i = 0; i <= 7; i++) {
        const cx2 = lerp(-37, 50, i / 7);
        const bump = Math.sin(i * 2.2 + tr.index * 1.7) * 2.8 + (i % 2 ? 2.2 : -1.4);
        ctx.lineTo(cx2, topY + bump);
      }
      ctx.lineTo(48, -32);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = ratio >= 1 ? 'rgba(255,198,100,0.4)' : 'rgba(158,156,136,0.26)';
      ctx.lineWidth = 1.7;
      ctx.stroke();
      // Блики на кусках угля
      ctx.fillStyle = 'rgba(150,138,110,0.22)';
      for (let i = 0; i < 6; i++) {
        const gx = lerp(-26, 40, i / 5), gy = topY + 5 + ((i * 7) % 10);
        ctx.beginPath(); ctx.arc(gx, gy + 4, 2.1, 0, 6.283); ctx.fill();
      }
      if (ratio >= 1) {
        // Горка «с шапкой» у переполненного кузова
        ctx.fillStyle = '#201e17';
        ctx.beginPath();
        ctx.moveTo(-14, -63); ctx.quadraticCurveTo(4, -76, 24, -63);
        ctx.closePath(); ctx.fill();
      }
    }

    // Рёбра и обвязка кузова
    ctx.strokeStyle = 'rgba(24,15,4,0.62)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-51, -64); ctx.lineTo(-47, -29); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(60, -64); ctx.lineTo(55, -28); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-49, -34); ctx.lineTo(57, -34); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,208,120,0.36)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-47, -78); ctx.lineTo(54, -78); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-57, -69); ctx.lineTo(-47, -78); ctx.stroke();

    // Кабина (слева — машина смотрит в сторону забоя)
    const cabGrad = ctx.createLinearGradient(0, -68, 0, -24);
    cabGrad.addColorStop(0, paint('#805417', '#cf892d'));
    cabGrad.addColorStop(1, paint('#3b290c', '#6a4517'));
    ctx.fillStyle = cabGrad;
    ctx.strokeStyle = '#1a1206';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-97, -24); ctx.lineTo(-97, -57); ctx.lineTo(-88, -67);
    ctx.lineTo(-62, -67); ctx.lineTo(-55, -57); ctx.lineTo(-55, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Окно кабины
    ctx.fillStyle = mixHex('#071114', '#2b3232', dawn * 0.6, 1);
    ctx.beginPath();
    ctx.moveTo(-91, -56); ctx.lineTo(-86, -62); ctx.lineTo(-64, -62);
    ctx.lineTo(-60, -56); ctx.lineTo(-60, -41); ctx.lineTo(-91, -41);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(208,176,104,0.46)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    // Блик на стекле
    ctx.strokeStyle = 'rgba(170,210,210,0.16)';
    ctx.beginPath(); ctx.moveTo(-87, -60); ctx.lineTo(-73, -42); ctx.stroke();
    // Дверь и поручень
    ctx.strokeStyle = 'rgba(20,13,4,0.65)';
    ctx.beginPath(); ctx.moveTo(-64, -38); ctx.lineTo(-56, -38); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-80, -39); ctx.lineTo(-80, -27); ctx.stroke();

    // Фара и габарит
    const lamp = 0.7 + 0.3 * Math.sin(t * 3.1 + tr.index);
    ctx.fillStyle = `rgba(255,226,160,${lamp})`;
    ctx.beginPath(); ctx.arc(-95, -30, 3.2, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(255,86,57,0.85)';
    ctx.beginPath(); ctx.arc(65, -35, 2.8, 0, 6.283); ctx.fill();

    // Мигающий маячок на крыше
    const bl = 0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 5.2 + tr.index), 2);
    ctx.fillStyle = `rgba(255,176,0,${bl})`;
    ctx.beginPath(); ctx.arc(-74, -72, 3, 0, 6.283); ctx.fill();
    ctx.strokeStyle = 'rgba(20,14,5,0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-46, -78); ctx.lineTo(-46, -91); ctx.lineTo(-40, -91); ctx.stroke();

    ctx.restore();

    // Бирка над самосвалом
    if (tr.state !== 'scheduled') {
      const labelX = tx + 6 * k;
      const labelTop = groundY - 92 * k - (view.w < 560 ? 0 : 4);
      if (labelX > 34 && labelX < w - 34) {
        const fs = view.w < 560 ? 10 : clamp(view.w * 0.0085, 10.5, 12.5);
        if (tr.state === 'arriving') {
          drawTag(`БОРТ ${tr.id} · ЗАХОДИТ`, labelX, labelTop - 6, {
            fontSize: fs, sub: 'въезжает в сектор', color: '#ffe0a0', border: 'rgba(255,176,0,0.42)', barColor: '#ffb000'
          });
        } else if (tr.state === 'waiting') {
          const urgency = tr.wait < 8 ? '#ff8a6f' : '#ffd572';
          drawTag(`БОРТ ${tr.id} · ${Math.round(tr.load)}%`, labelX, labelTop - 6, {
            fontSize: fs, color: urgency,
            border: tr.wait < 8 ? 'rgba(255,86,57,0.62)' : 'rgba(255,176,0,0.42)',
            sub: `кузов ждёт · ${Math.ceil(Math.max(0, tr.wait))} с`,
            bar: tr.wait / CFG.truckWait, barColor: tr.wait < 8 ? '#ff5639' : '#ffb000'
          });
        } else {
          const ok = tr.outcome === 'loaded';
          drawTag(ok ? `БОРТ ${tr.id} · ГОТОВО` : `БОРТ ${tr.id} · ПУСТОЙ`, labelX, labelTop - 6, {
            fontSize: fs, color: ok ? '#a8e3a5' : '#ff9b86',
            border: ok ? 'rgba(141,210,140,0.5)' : 'rgba(255,86,57,0.5)',
            sub: ok ? 'уходит из сектора' : 'недогруз · уходит', bg: ok ? 'rgba(7,16,11,0.86)' : 'rgba(28,10,7,0.86)'
          });
        }
      }
    }
  }

  /* ---------- Подсветка рабочей зоны ---------- */

  function drawZoneHints(t) {
    const s = game;
    if (s.state !== 'playing') return;
    const tr = s.activeTruck;
    if (!tr || tr.state !== 'waiting' || s.action) return;
    const w = view.w, h = view.h;
    const z = s.bucket < 0.5 ? ZONE_ROCK : ZONE_TRUCK;
    const under = inEllipse(s.aim.x, s.aim.y, z);
    const pulse = 0.5 + 0.25 * Math.sin(t * 4.2);
    ctx.save();
    ctx.strokeStyle = `rgba(255,176,0,${under ? 0.9 : pulse + 0.1})`;
    ctx.lineWidth = under ? 2.4 : 1.6;
    ctx.setLineDash([9, 8]);
    ctx.lineDashOffset = -t * 22;
    ctx.beginPath();
    ctx.ellipse(z.x * w, z.y * h, z.rx * w, z.ry * h, 0, 0, 6.283);
    ctx.stroke();
    ctx.restore();
    if (s.bucket < 0.5) {
      drawTag('ЗАБОЙ', z.x * w, Math.max(26, z.y * h - z.ry * h - 34), {
        fontSize: 10.5, color: under ? '#fff0c2' : '#ffd572',
        border: under ? 'rgba(255,214,130,0.85)' : 'rgba(255,176,0,0.36)'
      });
    } else {
      drawTag('КУЗОВ', z.x * w, Math.max(26, z.y * h - z.ry * h - 18), {
        fontSize: 10.5, color: under ? '#fff0c2' : '#ffd572',
        border: under ? 'rgba(255,214,130,0.85)' : 'rgba(255,176,0,0.36)'
      });
    }
  }

  /* ---------- Луч прожектора ---------- */

  function drawBeam(t, dawn) {
    const level = game.beamLevel;
    if (level <= 0.012 || !view.w) return;
    const w = view.w, h = view.h;
    const sx = w * 0.5, sy = h * 0.075;
    const tx = game.beam.x * w, ty = game.beam.y * h;
    const dist = Math.hypot(tx - sx, ty - sy);
    if (dist < 8) return;

    let alpha = level;
    if (game.state === 'contact') alpha *= 0.35 + 0.65 * Math.random();
    else alpha *= 0.93 + 0.07 * Math.sin(t * 33 + Math.sin(t * 7.3) * 2);
    if (game.state === 'playing' && game.battery < 18) alpha *= 0.82 + 0.18 * Math.sin(t * 41);
    if (alpha <= 0.012) return;

    const angle = Math.atan2(ty - sy, tx - sx);
    const half = 0.155;
    const len = Math.min(Math.hypot(w, h) * 1.08, dist * 1.13 + 36);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';

    // Внешний конус
    let g = ctx.createRadialGradient(sx, sy, 12, sx, sy, len);
    g.addColorStop(0, `rgba(255,238,198,${0.38 * alpha})`);
    g.addColorStop(0.45, `rgba(255,218,150,${0.13 * alpha})`);
    g.addColorStop(1, 'rgba(255,210,140,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.arc(sx, sy, len, angle - half, angle + half);
    ctx.closePath();
    ctx.fill();

    // Яркое ядро конуса
    g = ctx.createRadialGradient(sx, sy, 4, sx, sy, len * 0.92);
    g.addColorStop(0, `rgba(255,248,224,${0.32 * alpha})`);
    g.addColorStop(0.7, `rgba(255,232,180,${0.09 * alpha})`);
    g.addColorStop(1, 'rgba(255,225,170,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.arc(sx, sy, len * 0.92, angle - half * 0.36, angle + half * 0.36);
    ctx.closePath();
    ctx.fill();

    // Световое пятно у цели
    const poolR = Math.max(74, Math.min(h * 0.28, w * 0.17));
    g = ctx.createRadialGradient(tx, ty, 0, tx, ty, poolR);
    g.addColorStop(0, `rgba(255,238,200,${0.34 * alpha})`);
    g.addColorStop(0.35, `rgba(255,214,146,${0.16 * alpha})`);
    g.addColorStop(1, 'rgba(255,205,130,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(tx, ty, poolR, 0, 6.283); ctx.fill();

    // Ядро на цели и фара-источник
    g = ctx.createRadialGradient(tx, ty, 0, tx, ty, 26);
    g.addColorStop(0, `rgba(255,250,236,${0.5 * alpha})`);
    g.addColorStop(1, 'rgba(255,235,190,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(tx, ty, 26, 0, 6.283); ctx.fill();

    g = ctx.createRadialGradient(sx, sy, 0, sx, sy, 56);
    g.addColorStop(0, `rgba(255,246,220,${0.65 * alpha})`);
    g.addColorStop(0.3, `rgba(255,210,130,${0.22 * alpha})`);
    g.addColorStop(1, 'rgba(255,190,100,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, 56, 0, 6.283); ctx.fill();
    ctx.restore();
  }

  /* ---------- Сущность в тумане ---------- */

  function entityView() {
    const s = game, th = s.threat;
    if (!view.w || th.state === 'idle') return null;
    const pos = getThreatPos();
    const bx = s.beam.x * view.w, by = s.beam.y * view.h;
    const hitR = getThreatHitRadius();
    const lit = s.lightOn && s.beamLevel > 0.3 && Math.hypot(bx - pos.x, by - pos.y) <= hitR * 1.55;
    const p = clamp(th.progress, 0, 1);
    const bodyH = view.h * (0.12 + 0.23 * p);
    return { pos, lit, p, bodyH, scale: bodyH / 200 };
  }

  function drawEntity(t, dawn) {
    const s = game, th = s.threat;
    if (th.state === 'idle') return;
    const ev = entityView();
    if (!ev) return;
    const { pos, lit, p, bodyH, scale } = ev;

    // В темноте силуэт едва проступает; в луче — виден отчётливо
    let vis = lit ? 0.94 : th.state === 'approaching' ? clamp((p - 0.5) * 0.95, 0, 0.33) : clamp(p * 0.6, 0, 0.27);
    if (lit) vis *= 0.91 + 0.09 * Math.sin(t * 37 + th.seed * 5);
    if (vis <= 0.012) return;

    const swing = Math.sin(t * 2.4 + th.seed) * 7;
    const sway = Math.sin(t * 1.9 + th.seed * 0.7) * 4;
    const rim = lit ? 'rgba(190,226,222,0.4)' : 'rgba(130,160,160,0.06)';
    const dark = lit ? '#020606' : '#010303';

    // Тень под ногами
    ctx.save();
    ctx.globalAlpha = vis * 0.55;
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y + bodyH * 0.02, bodyH * 0.22, bodyH * 0.04, 0, 0, 6.283);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = clamp(vis, 0, 1);
    ctx.translate(pos.x, pos.y);
    ctx.scale(scale, scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Длинные ноги
    const limb = (pathFn, width) => {
      ctx.strokeStyle = rim; ctx.lineWidth = width + 3.2; pathFn(); ctx.stroke();
      ctx.strokeStyle = dark; ctx.lineWidth = width; pathFn(); ctx.stroke();
    };
    limb(() => { ctx.beginPath(); ctx.moveTo(-11, -94); ctx.quadraticCurveTo(-25 - sway * 0.5, -48, -18 - swing, -2); ctx.stroke(); }, 10.5);
    limb(() => { ctx.beginPath(); ctx.moveTo(9, -94); ctx.quadraticCurveTo(24 - sway * 0.5, -48, 17 + swing, -2); ctx.stroke(); }, 10.5);
    ctx.strokeStyle = dark; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(-18 - swing, -2); ctx.lineTo(-31 - swing, 1); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(17 + swing, -2); ctx.lineTo(31 + swing, 1); ctx.stroke();

    // Сгорбленный торс
    ctx.beginPath();
    ctx.moveTo(-31, -156);
    ctx.bezierCurveTo(-35, -132, -23, -116, -14, -92);
    ctx.lineTo(16, -92);
    ctx.bezierCurveTo(23, -114, 29, -132, 23, -152);
    ctx.bezierCurveTo(12, -164, -14, -165, -31, -156);
    ctx.closePath();
    ctx.strokeStyle = rim; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = dark; ctx.fill();

    // Несоразмерно длинные руки с «пальцами»
    limb(() => { ctx.beginPath(); ctx.moveTo(-25, -150); ctx.bezierCurveTo(-58 - sway * 1.6, -128, -62 + sway, -76, -44 + swing * 1.2, -32); ctx.stroke(); }, 9.5);
    limb(() => { ctx.beginPath(); ctx.moveTo(21, -151); ctx.bezierCurveTo(55 + sway * 1.6, -133, 61 - sway, -88, 42 - swing * 0.9, -48); ctx.stroke(); }, 9.5);
    ctx.strokeStyle = dark; ctx.lineWidth = 3.6;
    for (const k of [-5, 0, 5]) {
      ctx.beginPath(); ctx.moveTo(-44 + swing * 1.2, -32); ctx.lineTo(-45 + k * 1.5 + swing * 1.2, -19); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(42 - swing * 0.9, -48); ctx.lineTo(44 + k * 1.4 - swing * 0.9, -36); ctx.stroke();
    }

    // Шея и вытянутая голова
    ctx.fillStyle = dark;
    ctx.beginPath(); ctx.moveTo(-5, -156); ctx.lineTo(8, -160); ctx.lineTo(9, -170); ctx.lineTo(-6, -166); ctx.closePath(); ctx.fill();
    ctx.save();
    ctx.translate(1 + Math.sin(t * 1.3 + th.seed) * 1.5, -174);
    ctx.rotate(-0.12 + Math.sin(t * 1.1 + th.seed) * 0.05);
    ctx.beginPath();
    ctx.ellipse(0, 0, 15.5, 20, 0, 0, 6.283);
    ctx.strokeStyle = rim; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = dark; ctx.fill();
    // Рваные «пряди» тумана вокруг головы
    ctx.strokeStyle = lit ? 'rgba(170,208,204,0.25)' : 'rgba(120,150,150,0.07)';
    ctx.lineWidth = 2.2;
    for (let i = 0; i < 4; i++) {
      const a = -2.5 + i * 0.5 + Math.sin(t * 1.7 + i + th.seed) * 0.15;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 13, Math.sin(a) * 17);
      ctx.quadraticCurveTo(Math.cos(a) * 26, Math.sin(a) * 28, Math.cos(a + 0.3) * 30, Math.sin(a + 0.2) * 38);
      ctx.stroke();
    }
    ctx.restore();

    ctx.restore();

    // Кольцо удержания луча над сущностью
    if (lit && th.state === 'approaching') {
      const cx = pos.x, cy = pos.y - bodyH * 0.66;
      const rad = bodyH * 0.62 + 12;
      ctx.save();
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255,196,96,0.2)';
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, 6.283); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,214,130,0.92)';
      ctx.beginPath();
      ctx.arc(cx, cy, rad, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(th.focus / CFG.threatFocusTime, 0, 1));
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawEntityEyes(t) {
    const s = game, th = s.threat;
    if (th.state === 'idle') return;
    const ev = entityView();
    if (!ev) return;
    const { pos, lit, p, bodyH, scale } = ev;
    if (p < 0.34) return;

    let a = th.state === 'retreating' ? clamp(p * 0.85, 0, 0.62) : clamp((p - 0.34) / 0.24, 0, 1) * (0.42 + p * 0.58);
    if (lit) a = Math.max(a, 0.98);
    a *= 0.84 + 0.16 * Math.sin(t * 6.5 + th.seed * 2);
    if (a <= 0.02) return;

    const ex1 = pos.x + (-5.5) * scale, ex2 = pos.x + 9 * scale;
    const ey = pos.y - 176 * scale;
    const coreR = Math.max(1.5, bodyH * 0.0155);
    const glowR = Math.max(11, bodyH * 0.115);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const ex of [ex1, ex2]) {
      const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, glowR);
      g.addColorStop(0, `rgba(226,255,206,${0.62 * a})`);
      g.addColorStop(0.32, `rgba(150,236,188,${0.3 * a})`);
      g.addColorStop(1, 'rgba(90,200,160,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(ex, ey, glowR, 0, 6.283); ctx.fill();
    }
    ctx.restore();

    ctx.save();
    for (const ex of [ex1, ex2]) {
      ctx.fillStyle = `rgba(246,255,220,${clamp(a * 1.05, 0, 1)})`;
      ctx.beginPath();
      ctx.ellipse(ex, ey, coreR * 1.15, coreR * 0.72, -0.08, 0, 6.283);
      ctx.fill();
      ctx.fillStyle = `rgba(18,34,26,${0.9 * a})`;
      ctx.beginPath();
      ctx.ellipse(ex, ey, coreR * 0.24, coreR * 0.62, 0, 0, 6.283);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ---------- Слои тумана ---------- */

  function fogRgba(alpha, dawn) {
    const k = dawn * 0.75;
    const r = Math.round(lerp(122, 238, k));
    const g = Math.round(lerp(151, 164, k));
    const b = Math.round(lerp(150, 128, k));
    return `rgba(${r},${g},${b},${alpha})`;
  }

  function drawFogLayer(t, dawn, near) {
    const w = view.w, h = view.h;

    if (!near) {
      // Дальняя дымка у горизонта
      const band = ctx.createLinearGradient(0, h * 0.38, 0, h * 0.64);
      band.addColorStop(0, fogRgba(0, dawn));
      band.addColorStop(0.55, fogRgba(0.11 * (1 - dawn * 0.55), dawn));
      band.addColorStop(1, fogRgba(0, dawn));
      ctx.fillStyle = band;
      ctx.fillRect(0, h * 0.38, w, h * 0.26);
    } else {
      // Позёмка у нижнего края стекла
      const low = ctx.createLinearGradient(0, h * 0.72, 0, h);
      low.addColorStop(0, fogRgba(0, dawn));
      low.addColorStop(1, fogRgba(0.13 * (1 - dawn * 0.5), dawn));
      ctx.fillStyle = low;
      ctx.fillRect(0, h * 0.72, w, h * 0.28);
    }

    for (const f of fx.fog) {
      if (f.near !== near) continue;
      const rx = f.rx * w, ry = f.ry * h;
      const alpha = f.alpha * (near ? 1.12 : 0.9) * (1 - dawn * 0.5) * (0.85 + 0.15 * Math.sin(t * 0.23 + f.phase));
      ctx.save();
      ctx.translate(f.x * w, f.y * h);
      ctx.scale(1, ry / Math.max(1, rx));
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      g.addColorStop(0, fogRgba(alpha, dawn));
      g.addColorStop(0.55, fogRgba(alpha * 0.55, dawn));
      g.addColorStop(1, fogRgba(0, dawn));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, 6.283);
      ctx.fill();
      ctx.restore();
    }
  }

  /* ---------- Стрела, гидравлика и ковш ---------- */

  function drawCable(x1, y1, cx, cy, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.strokeStyle = 'rgba(3,5,5,0.86)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(222,196,130,0.2)';
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  function drawSteelBeam(ax, ay, bx, by, wA, wB, colors, dawn) {
    const dx = bx - ax, dy = by - ay;
    const L = Math.hypot(dx, dy) || 1;
    const nx = dy / L, ny = -dx / L; // нормаль к верхней грани
    const A1 = { x: ax + nx * wA / 2, y: ay + ny * wA / 2 };
    const A2 = { x: ax - nx * wA / 2, y: ay - ny * wA / 2 };
    const B1 = { x: bx + nx * wB / 2, y: by + ny * wB / 2 };
    const B2 = { x: bx - nx * wB / 2, y: by - ny * wB / 2 };
    ctx.beginPath();
    ctx.moveTo(A2.x, A2.y); ctx.lineTo(A1.x, A1.y); ctx.lineTo(B1.x, B1.y); ctx.lineTo(B2.x, B2.y);
    ctx.closePath();
    const g = ctx.createLinearGradient(A1.x, A1.y, A2.x, A2.y);
    g.addColorStop(0, mixHex(colors.top[0], colors.top[1], dawn * 0.7, 1));
    g.addColorStop(0.46, mixHex(colors.mid[0], colors.mid[1], dawn * 0.7, 1));
    g.addColorStop(1, mixHex(colors.bot[0], colors.bot[1], dawn * 0.7, 1));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,7,5,0.88)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // Светлая кромка сверху
    ctx.beginPath();
    ctx.moveTo(ax + nx * (wA / 2 - 2), ay + ny * (wA / 2 - 2));
    ctx.lineTo(bx + nx * (wB / 2 - 2), by + ny * (wB / 2 - 2));
    ctx.strokeStyle = `rgba(255,220,150,${0.2 + 0.12 * dawn})`;
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // Заклёпки вдоль балки
    ctx.fillStyle = 'rgba(22,16,7,0.58)';
    for (let i = 0.12; i < 0.96; i += 0.19) {
      const px = lerp(ax, bx, i), py = lerp(ay, by, i);
      const w = lerp(wA, wB, i), off = w * 0.22;
      for (const sgn of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(px + nx * off * sgn, py + ny * off * sgn, Math.max(1.1, w * 0.055), 0, 6.283);
        ctx.fill();
      }
    }
  }

  function drawJoint(x, y, r) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.283);
    ctx.fillStyle = '#16140d'; ctx.fill();
    ctx.strokeStyle = 'rgba(230,197,118,0.34)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.beginPath(); ctx.arc(x - r * 0.18, y - r * 0.2, r * 0.46, 0, 6.283);
    ctx.fillStyle = '#4a3f25'; ctx.fill();
    ctx.beginPath(); ctx.arc(x, y, r * 0.17, 0, 6.283);
    ctx.fillStyle = '#0b0c08'; ctx.fill();
  }

  function drawBoomAndBucket(t, dawn) {
    const w = view.w, h = view.h;
    if (!w) return;

    const P = { x: -0.02 * w, y: 1.04 * h };
    const B = { x: game.bucketPos.x, y: game.bucketPos.y };
    const bs = getBucketSize();

    // Локоть стрелы: дуга вверх-влево от линии «пята → ковш»
    const dx = B.x - P.x, dy = B.y - P.y;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dy / dist, ny = -dx / dist;
    const bend = Math.min(dist * 0.28, h * 0.26);
    const E = { x: (P.x + B.x) / 2 + nx * bend, y: (P.y + B.y) / 2 + ny * bend };

    const boomW1 = clamp(w * 0.034, 26, 50), boomW2 = clamp(w * 0.024, 19, 36);
    const stickW1 = clamp(w * 0.022, 17, 31), stickW2 = clamp(w * 0.013, 10, 18);

    // Тросы и гидроцилиндр — позади балок
    const attach = { x: B.x - bs * 0.22, y: B.y - bs * 0.16 };
    drawCable(E.x, E.y - 6, (E.x + attach.x) / 2 - w * 0.02, (E.y + attach.y) / 2 + h * 0.055, attach.x, attach.y);
    drawCable(E.x + 8, E.y + 8, (E.x + B.x) / 2 - w * 0.015, (E.y + B.y) / 2 + h * 0.075, B.x + bs * 0.04, B.y - bs * 0.05);

    // Гидроцилиндр подъёма стрелы
    const cylA = { x: lerp(P.x, E.x, 0.28) - nx * 18, y: lerp(P.y, E.y, 0.28) - ny * 18 };
    const cylB = { x: lerp(P.x, E.x, 0.8) - nx * 12, y: lerp(P.y, E.y, 0.8) - ny * 12 };
    const cylM = { x: lerp(cylA.x, cylB.x, 0.56), y: lerp(cylA.y, cylB.y, 0.56) };
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#080a08'; ctx.lineWidth = 13; ctx.beginPath(); ctx.moveTo(cylA.x, cylA.y); ctx.lineTo(cylM.x, cylM.y); ctx.stroke();
    ctx.strokeStyle = '#5a5647'; ctx.lineWidth = 7.5; ctx.beginPath(); ctx.moveTo(cylA.x, cylA.y); ctx.lineTo(cylM.x, cylM.y); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(cylA.x + 1, cylA.y - 1); ctx.lineTo(cylM.x + 1, cylM.y - 1); ctx.stroke();
    ctx.strokeStyle = '#080a08'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(cylM.x, cylM.y); ctx.lineTo(cylB.x, cylB.y); ctx.stroke();
    ctx.strokeStyle = '#b3ad96'; ctx.lineWidth = 4.6; ctx.beginPath(); ctx.moveTo(cylM.x, cylM.y); ctx.lineTo(cylB.x, cylB.y); ctx.stroke();
    ctx.restore();

    // Основная стрела и рукоять
    const boomCols = { top: ['#9b742c', '#dba54e'], mid: ['#6d4f1d', '#a2732e'], bot: ['#31240d', '#5b3e1b'] };
    const stickCols = { top: ['#8e6a27', '#cf9a45'], mid: ['#614619', '#946728'], bot: ['#2b200c', '#4f3618'] };
    drawSteelBeam(P.x, P.y, E.x, E.y, boomW1, boomW2, boomCols, dawn);
    drawSteelBeam(E.x, E.y, B.x, B.y, stickW1, stickW2, stickCols, dawn);

    // Поперечные бандажи на стреле
    for (const k of [0.36, 0.68]) {
      const px = lerp(P.x, E.x, k), py = lerp(P.y, E.y, k);
      const ww = lerp(boomW1, boomW2, k) / 2 + 2;
      ctx.save();
      ctx.strokeStyle = 'rgba(20,14,6,0.58)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px + nx * ww, py + ny * ww);
      ctx.lineTo(px - nx * ww, py - ny * ww);
      ctx.stroke();
      ctx.restore();
    }
    drawJoint(E.x, E.y, Math.max(10, boomW2 * 0.55));
    drawJoint(B.x, B.y, Math.max(8, stickW2 * 0.85));

    // ---------- Ковш ----------
    let rot = 0.02 + 0.045 * Math.sin(t * 1.25 + 0.7);
    let fill = game.bucket;
    const act = game.action;
    if (act && act.type === 'scoop') {
      const p = clamp(act.t / act.dur, 0, 1);
      const dip = Math.sin(Math.PI * p);
      rot = 0.08 + dip * 0.58;
      fill = smoothstep(clamp((p - 0.32) / 0.58, 0, 1));
    } else if (act && act.type === 'dump') {
      const p = clamp(act.t / act.dur, 0, 1);
      const tilt = smoothstep(clamp((p - 0.1) / 0.4, 0, 1)) * (1 - smoothstep(clamp((p - 0.72) / 0.27, 0, 1)));
      rot = 0.04 + tilt * 1.82;
      fill = 1 - smoothstep(clamp((p - 0.26) / 0.42, 0, 1));
      if (p > 0.9) fill = 0;
    }

    ctx.save();
    ctx.translate(B.x, B.y);
    ctx.rotate(rot);
    ctx.scale(bs / 100, bs / 100);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Корпус ковша
    const hull = new Path2D();
    hull.moveTo(-49, -33);
    hull.lineTo(-16, -43);
    hull.lineTo(-8, -8);
    hull.lineTo(14, 0);
    hull.lineTo(46, -8);
    hull.lineTo(55, 24);
    hull.lineTo(38, 52);
    hull.quadraticCurveTo(4, 69, -28, 48);
    hull.lineTo(-46, 30);
    hull.closePath();
    const bg = ctx.createLinearGradient(0, -45, 0, 65);
    bg.addColorStop(0, paintCol('#b48a3f', '#e0b56a', dawn));
    bg.addColorStop(0.5, paintCol('#76531f', '#a87a35', dawn));
    bg.addColorStop(1, paintCol('#35250e', '#62431b', dawn));
    ctx.fillStyle = bg;
    ctx.fill(hull);
    ctx.strokeStyle = '#0c0905';
    ctx.lineWidth = 4;
    ctx.stroke(hull);

    // Внутренняя полость (зев)
    ctx.beginPath();
    ctx.moveTo(-13, -35);
    ctx.lineTo(-4, -7);
    ctx.lineTo(15, 1);
    ctx.lineTo(44, -5);
    ctx.lineTo(41, 12);
    ctx.lineTo(11, 17);
    ctx.lineTo(-9, 9);
    ctx.lineTo(-17, -29);
    ctx.closePath();
    ctx.fillStyle = '#080b09';
    ctx.fill();

    // Порода в ковше
    if (fill > 0.03) {
      const heapH = 46 * fill;
      ctx.beginPath();
      ctx.moveTo(-10, -6);
      ctx.quadraticCurveTo(14, -6 - heapH, 43, -6);
      ctx.lineTo(40, -1);
      ctx.lineTo(-5, -1);
      ctx.closePath();
      ctx.fillStyle = '#1a1913';
      ctx.fill();
      ctx.strokeStyle = fill > 0.92 ? 'rgba(255,205,120,0.5)' : 'rgba(140,138,120,0.35)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      // Комья
      ctx.fillStyle = 'rgba(140,130,106,0.3)';
      for (let i = 0; i < 5; i++) {
        const lx = lerp(-2, 34, i / 4), ly = -10 - heapH * (0.35 + 0.35 * Math.sin(i * 1.9 + 1));
        ctx.beginPath(); ctx.arc(lx, ly, 3 + (i % 2), 0, 6.283); ctx.fill();
      }
    }

    // Зубья на передней кромке
    ctx.fillStyle = paintCol('#c39b55', '#e6bd77', dawn);
    ctx.strokeStyle = '#100c06';
    ctx.lineWidth = 2.6;
    const teeth = [[(50, -8), (73, -13), (53, 5)], [(52, 5), (75, 3), (53, 17)], [(51, 17), (69, 22), (48, 29)]];
    for (const [a, b2, c] of teeth) {
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b2[0], b2[1]); ctx.lineTo(c[0], c[1]); ctx.closePath();
      ctx.fill(); ctx.stroke();
    }

    // Накладка и заклёпки на задней стенке
    ctx.fillStyle = 'rgba(22,15,6,0.55)';
    rr(-43, -28, 23, 13, 3); ctx.fill();
    ctx.fillStyle = 'rgba(245,212,136,0.55)';
    for (const [px, py] of [[-39, -22], [-30, -22], [-24, -22], [-35, 2], [-34, 18]]) {
      ctx.beginPath(); ctx.arc(px, py, 2.2, 0, 6.283); ctx.fill();
    }
    // Рёбра жёсткости
    ctx.strokeStyle = 'rgba(20,14,6,0.5)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-28, 48); ctx.quadraticCurveTo(2, 62, 36, 48); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-4, 9); ctx.lineTo(8, 48); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,225,160,0.3)';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(-48, -31); ctx.lineTo(-16, -41); ctx.stroke();

    ctx.restore();

    // Шарнир поверх ковша
    drawJoint(B.x, B.y, Math.max(6, bs * 0.085));
  }

  /** Смешивает «ночной» и «рассветный» цвет для металла. */
  function paintCol(night, day, dawn) {
    return mixHex(night, day, dawn * 0.7, 1);
  }

  /* ---------- Частицы, снег, дворники, прицел, помехи ---------- */

  function drawChunks() {
    if (!fx.chunks.length) return;
    ctx.save();
    for (const p of fx.chunks) {
      const lifeK = p.life < 0.25 ? p.life / 0.25 : 1;
      ctx.globalAlpha = clamp(p.alpha * lifeK, 0, 1);
      if (p.shape === 'dot') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, 6.283);
        ctx.fill();
      } else {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.moveTo(-p.size, p.size * 0.3);
        ctx.lineTo(-p.size * 0.2, -p.size);
        ctx.lineTo(p.size, -p.size * 0.2);
        ctx.lineTo(p.size * 0.5, p.size * 0.8);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.restore();
  }

  /** Попадает ли точка в конус луча (для подсветки снежинок). */
  function pointInBeam(x, y) {
    if (game.beamLevel < 0.12 || !view.w) return false;
    const w = view.w, h = view.h;
    const sx = w * 0.5, sy = h * 0.075;
    const dx = game.beam.x * w - sx, dy = game.beam.y * h - sy;
    const len = Math.hypot(dx, dy);
    if (len < 10) return false;
    const px = x - sx, py = y - sy;
    const tproj = (px * dx + py * dy) / (len * len);
    if (tproj < 0.04 || tproj > 1.18) return false;
    const cross = Math.abs(px * dy - py * dx) / len;
    return cross <= tproj * len * 0.165 + 5;
  }

  function drawSnow(t, dawn) {
    const w = view.w, h = view.h;
    if (!w) return;
    ctx.save();
    for (const f of fx.snow) {
      const x = f.x * w, y = f.y * h;
      const inBeam = pointInBeam(x, y);
      let alpha = f.alpha * (1 - dawn * 0.72) * (inBeam ? 1.25 : 0.85);
      if (dawn > 0.6) alpha *= 0.7;
      if (alpha <= 0.02) continue;
      ctx.beginPath();
      if (inBeam) {
        ctx.fillStyle = f.ash ? `rgba(255,228,190,${alpha})` : `rgba(255,244,214,${alpha})`;
        ctx.arc(x, y, f.r * 1.12, 0, 6.283);
      } else if (f.ash) {
        ctx.fillStyle = `rgba(168,160,146,${alpha * 0.9})`;
        ctx.arc(x, y, f.r * 0.86, 0, 6.283);
      } else {
        ctx.fillStyle = `rgba(208,224,228,${alpha})`;
        ctx.arc(x, y, f.r, 0, 6.283);
      }
      ctx.fill();
    }
    ctx.restore();
  }

  function drawWipers(t) {
    const w = view.w, h = view.h;
    if (!w) return;
    const L = Math.min(w * 0.22, h * 0.43);
    const vib = (game.state === 'playing' && game.engineOn) ? Math.sin(t * 46) * 0.0035 : 0;
    ctx.save();
    ctx.lineCap = 'round';
    const wiper = (sx, dir, lean) => {
      const ax = sx, ay = h * 1.02;
      const ang = -Math.PI / 2 + lean + vib * dir;
      const ex = ax + Math.cos(ang) * L, ey = ay + Math.sin(ang) * L;
      // Поводок
      ctx.strokeStyle = 'rgba(3,6,6,0.74)';
      ctx.lineWidth = Math.max(2.4, w * 0.0024);
      ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.strokeStyle = 'rgba(190,198,176,0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(ax + 1.2, ay); ctx.lineTo(ex + 1.2, ey); ctx.stroke();
      // Щётка
      const bx = ax + Math.cos(ang) * L * 0.9, by = ay + Math.sin(ang) * L * 0.9;
      const px = -Math.sin(ang), py = Math.cos(ang);
      const half = L * 0.18;
      ctx.strokeStyle = 'rgba(2,4,4,0.8)';
      ctx.lineWidth = Math.max(4, w * 0.0038);
      ctx.beginPath();
      ctx.moveTo(bx - px * half, by - py * half);
      ctx.lineTo(bx + px * half, by + py * half);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(170,186,176,0.13)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(bx - px * half - 1.2, by - py * half - 1.2);
      ctx.lineTo(bx + px * half - 1.2, by + py * half - 1.2);
      ctx.stroke();
    };
    wiper(w * 0.2, 1, -0.5);
    wiper(w * 0.8, -1, 0.5);
    ctx.restore();
  }

  function drawReticle(t) {
    if (game.state !== 'playing' || !view.w) return;
    const w = view.w, h = view.h;
    const x = game.aim.x * w, y = game.aim.y * h;
    let color = 'rgba(255,198,88,0.92)';
    const th = game.threat;
    if (game.lightOn && th.state === 'approaching' && isBeamOnThreat()) {
      color = 'rgba(255,246,218,0.98)';
    } else if (!game.engineOn) {
      color = 'rgba(143,217,255,0.82)';
    } else if (!game.action) {
      const tr = game.activeTruck;
      if (tr && tr.state === 'waiting') {
        const z = game.bucket < 0.5 ? ZONE_ROCK : ZONE_TRUCK;
        if (inEllipse(game.aim.x, game.aim.y, z)) color = 'rgba(170,236,168,0.96)';
      }
    }
    const r = 10 + Math.sin(t * 4) * 1.2;
    ctx.save();
    ctx.translate(x, y);
    // Тёмная подложка для контраста
    ctx.strokeStyle = 'rgba(0,0,0,0.5)';
    ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.stroke();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, 6.283); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r + 4), Math.sin(a) * (r + 4));
      ctx.lineTo(Math.cos(a) * (r + 9), Math.sin(a) * (r + 9));
      ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(0, 0, 1.9, 0, 6.283); ctx.fill();
    // Дуга удержания луча прямо у прицела
    const th2 = game.threat;
    if (game.lightOn && th2.state === 'approaching' && th2.focus > 0.02) {
      ctx.strokeStyle = 'rgba(255,214,130,0.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r + 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(th2.focus / CFG.threatFocusTime, 0, 1));
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawGlitch(t) {
    const s = game;
    let amount = 0;
    if (s.state === 'playing') {
      const th = s.threat;
      if (th.state === 'approaching' && th.progress > 0.55) amount = clamp((th.progress - 0.55) * 0.8, 0, 0.34);
      if (s.overheatTimer > 0) amount = Math.max(amount, 0.18);
      if (s.freezeTimer > 0) amount = Math.max(amount, 0.16);
      if (s.batteryDepleted) amount = Math.max(amount, 0.08);
    } else if (s.state === 'contact') {
      amount = clamp(0.35 + s.contactTimer, 0, 1.15);
    } else {
      return;
    }
    if (amount <= 0.012) return;
    const w = view.w, h = view.h;

    // Цветные полосы, как от сбоя видеосигнала
    const bars = Math.round(4 + amount * 14);
    const cols = ['rgba(143,217,255,', 'rgba(255,86,57,', 'rgba(255,244,220,'];
    for (let i = 0; i < bars; i++) {
      const y = Math.random() * h;
      const bh = 1 + Math.random() * 3 * (1 + amount * 2);
      const x = Math.random() * w * 0.6;
      const bw = w * (0.15 + Math.random() * 0.6);
      ctx.fillStyle = `${cols[Math.floor(Math.random() * 3)]}${(0.05 + Math.random() * 0.13 * amount).toFixed(3)})`;
      ctx.fillRect(x, y, bw, bh);
    }

    // Горизонтальные разрывы
    if (Math.random() < 0.35 + amount * 0.5) {
      const y = Math.random() * h;
      const bh = 2 + Math.random() * 10 * amount;
      ctx.fillStyle = `rgba(2,5,6,${(0.25 + Math.random() * 0.35).toFixed(3)})`;
      ctx.fillRect(0, y, w, bh);
      ctx.fillStyle = `rgba(143,217,255,${(0.08 + 0.1 * amount).toFixed(3)})`;
      ctx.fillRect(0, y + bh, w, 1.5);
    }

    // Бегущая строка развёртки
    ctx.fillStyle = 'rgba(255,255,255,0.032)';
    ctx.fillRect(0, (t * 140) % h, w, 1.5);

    if (s.state === 'contact') {
      // В момент контакта экран почти полностью захлёстывает «снег»
      ctx.fillStyle = `rgba(3,8,8,${clamp(0.12 + s.contactTimer * 0.5, 0, 0.62)})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  /* ---------- Сборка кадра ---------- */

  function render(t) {
    if (!ctx || !view.w) return;
    const w = view.w, h = view.h;
    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const dawn = game.state === 'victory' ? smoothstep(game.dawn) : 0;
    const worldActive = game.state === 'playing' || game.state === 'paused' || game.state === 'contact';

    drawSky(t, dawn);
    drawFarPit(t, dawn);
    drawFogLayer(t, dawn, false);
    drawGround(t, dawn);
    drawRockPile(t, dawn);
    if (worldActive) drawTruck(t, dawn);
    drawZoneHints(t);
    drawBeam(t, dawn);
    if (worldActive) drawEntity(t, dawn);
    drawFogLayer(t, dawn, true);
    drawBoomAndBucket(t, dawn);
    drawChunks();
    drawSnow(t, dawn);
    if (worldActive) drawEntityEyes(t);
    if (worldActive || game.state === 'menu') drawWipers(t);
    drawReticle(t);
    drawGlitch(t);
  }

  /* ======================================================================
     14. ВВОД, ЗАПУСК И ГЛАВНЫЙ ЦИКЛ
     ====================================================================== */

  /** Процедурная зернистость для CSS-слоёв (генерируется Canvas, без внешних файлов). */
  function createGrainTexture() {
    const size = 96;
    const c = document.createElement('canvas');
    c.width = size; c.height = size;
    const g = c.getContext('2d');
    const img = g.createImageData(size, size);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      d[i] = v; d[i + 1] = v; d[i + 2] = v;
      d[i + 3] = 38 + Math.floor(Math.random() * 86);
    }
    g.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  }

  function toggleMute() {
    if (!sound.ready) return;
    const m = sound.setMuted(!sound.muted);
    dom.btnMute.setAttribute('aria-pressed', String(m));
    dom.btnMute.textContent = m ? 'ЗВУК ВЫКЛ' : 'ЗВУК ВКЛ';
  }

  /** Переводит координаты указателя в нормированную точку наведения на стекле. */
  function setPointerFromEvent(e) {
    const rect = dom.windshield.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    game.aim.x = clamp(nx, 0.09, 0.91);
    game.aim.y = clamp(ny, 0.22, 0.93);
  }

  function blurAfter(el) {
    if (el && typeof el.blur === 'function') el.blur();
  }

  function bindEvents() {
    let activeTouchId = null;

    /* --- Касание в любом месте: включаем сенсорные подсказки и будим звук --- */
    window.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch' && !touchMode) {
        touchMode = true;
        applyTouchModeUI();
        updateHUD();
        updatePrompt(true);
      }
      if (sound.ready) sound.wake();
    }, { capture: true, passive: true });

    /* --- Лобовое стекло: мышь ведёт стрелу и переключает свет ЛКМ; палец — ведёт стрелу --- */
    dom.canvas.addEventListener('pointermove', (e) => {
      if (game.state !== 'playing') return;
      if (e.pointerType !== 'mouse' && activeTouchId !== null && e.pointerId !== activeTouchId) return;
      setPointerFromEvent(e);
    });
    dom.canvas.addEventListener('pointerdown', (e) => {
      if (game.state !== 'playing') return;
      if (e.pointerType !== 'mouse') {
        // Касание или перо: одним пальцем ведём стрелу, свет и ковш — кнопками пульта
        if (activeTouchId !== null) return;
        activeTouchId = e.pointerId;
        setPointerFromEvent(e);
        try { dom.canvas.setPointerCapture(e.pointerId); } catch (_) { /* не критично */ }
        e.preventDefault();
        return;
      }
      setPointerFromEvent(e);
      if (e.button === 0) {
        e.preventDefault();
        toggleLight();
      }
    });
    const releasePointer = (e) => {
      if (e.pointerId === activeTouchId) activeTouchId = null;
      try { if (dom.canvas.hasPointerCapture && dom.canvas.hasPointerCapture(e.pointerId)) dom.canvas.releasePointerCapture(e.pointerId); } catch (_) { /* ignore */ }
    };
    dom.canvas.addEventListener('pointerup', releasePointer);
    dom.canvas.addEventListener('pointercancel', releasePointer);
    dom.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    /* --- Клавиатура --- */
    window.addEventListener('keydown', (e) => {
      const code = e.code;
      if (sound.ready) sound.wake();
      if (code === 'Escape' || code === 'KeyP') {
        if (game.state === 'playing' || game.state === 'paused') {
          e.preventDefault();
          if (!e.repeat) togglePause();
        }
        return;
      }
      if (game.state !== 'playing') return;
      if (code === 'KeyE' || code === 'KeyF' || code === 'Space' || code === 'KeyM') {
        e.preventDefault(); // не даём странице прокручиваться и «нажимать» скрытые кнопки
        if (e.repeat) return;
        if (code === 'KeyE') toggleEngine();
        else if (code === 'KeyF') toggleLight();
        else if (code === 'Space') triggerBucket();
        else if (code === 'KeyM') toggleMute();
      }
    });

    /* --- Кнопки пульта --- */
    dom.btnEngine.addEventListener('click', (e) => { toggleEngine(); blurAfter(e.currentTarget); });
    dom.btnLight.addEventListener('click', (e) => { toggleLight(); blurAfter(e.currentTarget); });
    dom.btnBucket.addEventListener('click', (e) => { triggerBucket(); blurAfter(e.currentTarget); });
    dom.btnMute.addEventListener('click', (e) => { toggleMute(); blurAfter(e.currentTarget); });
    dom.btnPause.addEventListener('click', (e) => { togglePause(); blurAfter(e.currentTarget); });

    /* --- Экраны --- */
    dom.btnStart.addEventListener('click', () => { beginShiftFromGesture(); });
    const btnStartTop = $('btnStartTop');
    if (btnStartTop) btnStartTop.addEventListener('click', () => { beginShiftFromGesture(); });
    dom.btnResume.addEventListener('click', () => { resumeGame(); });
    dom.btnRestartPause.addEventListener('click', () => { beginShiftFromGesture(); });
    dom.btnAgain.addEventListener('click', () => { beginShiftFromGesture(); });
    dom.btnToMenu.addEventListener('click', () => { toMenu(); });

    /* --- Автопауза при уходе со вкладки --- */
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && game.state === 'playing' && !window.__shiftDebugNoAutoPause) togglePause();
    });

    /* --- Размер окна --- */
    if ('ResizeObserver' in window) {
      const ro = new ResizeObserver(() => resizeCanvas());
      ro.observe(dom.windshield);
    }
    window.addEventListener('resize', () => {
      if (!('ResizeObserver' in window)) resizeCanvas();
    });
  }

  let lastFrameTs = 0;
  let loopStarted = false;

  /**
   * Один шаг игрового кадра: правила → эффекты → звук → HUD → отрисовка.
   * Вынесен отдельно, чтобы main-loop и отладочный прогон использовали один код.
   */
  function tick(dt) {
    const st = game.state;

    if (st === 'playing') {
      update(dt);
      if (game.state === 'playing') {
        updateEffects(dt);
        audioAccumulator += dt;
        if (audioAccumulator >= 0.09) {
          audioAccumulator = 0;
          pushAudio();
        }
        updateHUD();
        updatePrompt();
      } else if (game.state === 'contact') {
        updateEffects(dt);
        audioAccumulator += dt;
        if (audioAccumulator >= 0.06) { audioAccumulator = 0; pushAudio(true); }
        updateHUD();
      } else {
        updateEffects(dt);
        updateHUD();
      }
    } else if (st === 'contact') {
      updateContact(dt);
      updateEffects(dt);
      if (game.state === 'contact') {
        audioAccumulator += dt;
        if (audioAccumulator >= 0.06) { audioAccumulator = 0; pushAudio(true); }
        updateHUD();
      }
    } else if (st === 'paused') {
      // Визуал и время заморожены; убираем остаточное дрожание кадра
      dom.canvas.style.transform = 'none';
    } else if (st === 'menu' || st === 'victory' || st === 'defeat') {
      updateEffects(dt);
    }

    render(fx.time);
  }

  function frame(now) {
    if (!loopStarted) return;
    const rawDt = (now - lastFrameTs) / 1000;
    lastFrameTs = now;
    const dt = clamp(Number.isFinite(rawDt) ? rawDt : 0, 0, 0.05);
    tick(dt);
    requestAnimationFrame(frame);
  }

  function init() {
    // Зерно для CSS-слоёв: генерируем один раз
    document.documentElement.style.setProperty('--grain', `url("${createGrainTexture()}")`);
    applyTouchModeUI();

    resizeCanvas();
    resetGame();
    game.state = 'menu';
    dom.app.dataset.state = 'menu';
    dom.windshield.classList.remove('is-playing');
    dom.screenStart.hidden = false;
    dom.screenPause.hidden = true;
    dom.screenEnd.hidden = true;
    dom.screenEnd.className = 'screen screen--end';

    bindEvents();
    updateHUD();
    updatePrompt(true);

    lastFrameTs = performance.now();
    loopStarted = true;
    requestAnimationFrame(frame);

    /* Небольшой отладочный интерфейс для автотестов: доступен только с ?debug в адресе */
    if (new URLSearchParams(window.location.search).has('debug')) {
      window.__shiftDebug = {
        cfg: CFG,
        game,
        snapshot() {
          const s = game;
          return {
            state: s.state, time: s.time, engineOn: s.engineOn, lightOn: s.lightOn,
            battery: s.battery, engineTemp: s.engineTemp, cabinTemp: s.cabinTemp, noise: s.noise,
            bucket: s.bucket, loaded: s.loaded, nextTruckIndex: s.nextTruckIndex, attention: s.attention,
            dawn: s.dawn, overheatTimer: s.overheatTimer, freezeTimer: s.freezeTimer,
            action: s.action ? s.action.type : null, endReason: s.endReason,
            truck: s.activeTruck ? { id: s.activeTruck.id, state: s.activeTruck.state, load: s.activeTruck.load, wait: s.activeTruck.wait, outcome: s.activeTruck.outcome } : null,
            threat: { state: s.threat.state, progress: s.threat.progress, focus: s.threat.focus, confuse: s.threat.confuse, side: s.threat.side },
            stats: { ...s.stats }
          };
        },
        start() { startShift(); return this.snapshot(); },
        touch() { return { touchMode, htmlClass: document.documentElement.classList.contains('is-touch') }; },
        setTouch(v) { touchMode = !!v; applyTouchModeUI(); updateHUD(); updatePrompt(true); return this.touch(); },
        audio() {
          return {
            ready: sound.ready, state: sound.ctx ? sound.ctx.state : null,
            muted: sound.muted, paused: sound.paused, engineGain: sound.engine ? sound.engine.out.gain.value : null,
            staticGain: sound.staticLayer ? sound.staticLayer.low.gain.value : null,
            alarmActive: sound.alarm ? sound.alarm.active : null
          };
        },
        async ensureAudio() { try { await sound.ensure(); } catch (_) { /* ignore */ } return this.audio(); },
        async resumeAudio() { if (sound.ctx) { try { await sound.ctx.resume(); } catch (_) { /* ignore */ } } return this.audio(); },
        audioTick() { pushAudio(true); return true; },
        aimAtThreat(p) {
          if (p !== undefined) game.threat.progress = clamp(p, 0, 1);
          if (game.threat.state !== 'idle' && view.w) {
            const pos = getThreatPos();
            this.setAim(pos.x / view.w, pos.y / view.h);
          }
          return this.snapshot();
        },
        setThermals(values = {}) {
          if (typeof values.engineTemp === 'number') game.engineTemp = values.engineTemp;
          if (typeof values.cabinTemp === 'number') game.cabinTemp = values.cabinTemp;
          if (typeof values.battery === 'number') game.battery = clamp(values.battery, 0, 100);
          updateHUD(); updatePrompt(true);
          return this.snapshot();
        },
        advance(seconds, step = 0.05) {
          let t = 0;
          while (t < seconds - 1e-9 && game.state === 'playing') {
            const d = Math.min(step, seconds - t);
            update(d);
            t += d;
            if (game.state === 'playing') { updateEffects(d); updateHUD(); }
            else if (game.state === 'contact') { updateContact(1.5); break; }
            else break;
          }
          updateHUD();
          updatePrompt(true);
          render(fx.time);
          return this.snapshot();
        },
        setTime(seconds) {
          if (game.state !== 'playing') return;
          game.time = clamp(seconds, 0, CFG.totalTime - 0.1);
          updateTrucks(0);
          updateHUD();
          updatePrompt(true);
        },
        setAim(x, y) {
          game.aim.x = clamp(x, 0.09, 0.91);
          game.aim.y = clamp(y, 0.22, 0.93);
          game.beam.x = game.aim.x; game.beam.y = game.aim.y;
          if (view.w) { game.bucketPos.x = game.aim.x * view.w; game.bucketPos.y = game.aim.y * view.h; }
          updateHUD();
          updatePrompt(true);
        },
        bucket() { triggerBucket(); updateHUD(); updatePrompt(true); return this.snapshot(); },
        spawnThreat() { if (game.state === 'playing' && game.threat.state === 'idle') { spawnThreat(); updateHUD(); updatePrompt(true); } return this.snapshot(); },
        setThreatProgress(p) { game.threat.progress = clamp(p, 0, 1); if (view.w) { const pos = getThreatPos(); game.beam.x = pos.x / view.w; game.beam.y = pos.y / view.h; } render(fx.time); },
        finish(reason) {
          if (game.state === 'playing' || game.state === 'contact') {
            if (reason === 'contact') { failGame('contact'); updateContact(2); }
            else showEnd(reason);
            updatePrompt(true);
            render(fx.time);
          }
          return this.snapshot();
        },
        setDawn(p) { game.dawn = clamp(p, 0, 1); render(fx.time); return this.snapshot(); },
        tick(dt = 1 / 60) { tick(clamp(Number(dt) || 0, 0, 0.05)); return this.snapshot(); },
        render() { render(fx.time); }
      };
    }
  }

  init();
})();

