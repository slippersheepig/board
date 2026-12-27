// 3D 全息主时钟系统：支持「3D 星盘摆钟」「3D 悬浮棱镜数显」「3D 远古日晷星坛」三种真 3D 形态无缝切换
// 采用 CSS preserve-3d 硬件合成多层 Z 轴景深，兼顾视网膜级矢量清晰度与近乎零额外 GPU 着色开销

import { gpuGovernor } from './gpuGovernor.js?v=3d3';
import { getSyncedNow, getSyncMeta, loadTimeOffset } from './timeSync.js?v=3d3';

const CLOCK_MODE_KEY = 'board_clock_mode_v1';
const ROMAN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

export const CLOCK_MODES = [
  { id: 'astrolabe', label: '星盘摆钟', icon: '🧭' },
  { id: 'holoCube',  label: '棱镜数显', icon: '🧊' },
  { id: 'sundial',   label: '日晷星坛', icon: '🏛️' },
];

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

export function initClock3D() {
  const stage = document.getElementById('clockStage3D');
  const dateText = document.getElementById('dateText');
  const syncBadge = document.getElementById('ntpSyncBadge');
  const modeBtns = document.querySelectorAll('[data-clock-mode]');

  if (!stage) return;

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const PENDULUM_AMP = reducedMotion ? 4 : 10.5;

  // ========== 形态 1：3D 分层星盘摆钟（5 个独立 Z 轴景深层） ==========
  const marksGroup = document.getElementById('marks');
  const numeralsGroup = document.getElementById('romanNumerals');
  const outerRuneRing = document.getElementById('outerRuneGroup');
  const hourHand = document.getElementById('hourHand');
  const minuteHand = document.getElementById('minuteHand');
  const secondHand = document.getElementById('secondHand');
  const pendulumGroup = document.getElementById('pendulumGroup');

  function buildAstrolabeLayers() {
    if (marksGroup && marksGroup.childElementCount === 0) {
      const radius = 136;
      for (let i = 0; i < 60; i++) {
        const ang = (i * Math.PI) / 30;
        const isHour = i % 5 === 0;
        const inner = isHour ? radius * 0.79 : radius * 0.87;
        const outer = radius * 0.95;
        marksGroup.appendChild(
          createSvgEl('line', {
            x1: Math.cos(ang) * inner,
            y1: Math.sin(ang) * inner,
            x2: Math.cos(ang) * outer,
            y2: Math.sin(ang) * outer,
            stroke: isHour ? '#aef4ff' : 'rgba(200,240,255,0.18)',
            'stroke-width': isHour ? 2.4 : 1.1,
            'stroke-linecap': 'round',
          })
        );
      }
    }

    if (numeralsGroup && numeralsGroup.childElementCount === 0) {
      const radius = 136;
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2 - Math.PI / 2;
        const tx = Math.cos(ang) * radius * 0.63;
        const ty = Math.sin(ang) * radius * 0.63 + 6;
        const t = createSvgEl('text', {
          x: tx,
          y: ty,
          'text-anchor': 'middle',
          'font-family': "Georgia, 'Times New Roman', serif",
          'font-size': 17,
          fill: '#ffdca7',
          'font-weight': 700,
        });
        t.textContent = ROMAN[i];
        numeralsGroup.appendChild(t);
      }
    }

    if (outerRuneRing && outerRuneRing.childElementCount === 0) {
      const r = 138;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const isMajor = i % 3 === 0;
        outerRuneRing.appendChild(
          createSvgEl('circle', {
            cx: Math.cos(a) * r,
            cy: Math.sin(a) * r,
            r: isMajor ? 2.6 : 1.3,
            fill: isMajor ? '#00f0ff' : 'rgba(157,107,255,0.65)',
          })
        );
      }
    }
  }

  // ========== 形态 2：3D 悬浮棱镜数显舱 ==========
  const holoView = document.getElementById('clockViewHolo');
  const digitEls = [];
  const lastDigits = ['', '', '', '', '', ''];
  let holoArcCircle = null;
  let holoMsEl = null;

  function buildHoloCubeView() {
    if (!holoView || holoView.childElementCount > 0) return;
    holoView.innerHTML = `
      <div class="holo-orbit-ring" aria-hidden="true">
        <svg viewBox="0 0 260 260" class="holo-arc-svg">
          <circle cx="130" cy="130" r="116" fill="none" stroke="rgba(0,240,255,0.14)" stroke-width="3" stroke-dasharray="6 8"/>
          <circle id="holoProgressArc" cx="130" cy="130" r="106" fill="none" stroke="#00f0ff" stroke-width="4"
                  stroke-linecap="round" stroke-dasharray="666" stroke-dashoffset="666" transform="rotate(-90 130 130)"/>
        </svg>
      </div>
      <div class="holo-prisms-row" aria-label="3D 数字时间">
        <div class="holo-prism"><span class="holo-digit" data-d="0">0</span></div>
        <div class="holo-prism"><span class="holo-digit" data-d="1">0</span></div>
        <div class="holo-sep">:</div>
        <div class="holo-prism"><span class="holo-digit" data-d="2">0</span></div>
        <div class="holo-prism"><span class="holo-digit" data-d="3">0</span></div>
        <div class="holo-sep">:</div>
        <div class="holo-prism holo-prism-sec"><span class="holo-digit" data-d="4">0</span></div>
        <div class="holo-prism holo-prism-sec"><span class="holo-digit" data-d="5">0</span></div>
      </div>
      <div class="holo-sub-bar">
        <span id="holoMsText" class="holo-ms">.000</span>
        <span class="holo-tag">3D HOLOGRAPHIC CHRONO</span>
      </div>
    `;
    holoView.querySelectorAll('.holo-digit').forEach((el) => digitEls.push(el));
    holoArcCircle = holoView.querySelector('#holoProgressArc');
    holoMsEl = holoView.querySelector('#holoMsText');
  }

  // ========== 形态 3：3D 远古日晷星坛 ==========
  const sundialView = document.getElementById('clockViewSundial');
  let sdSecWheel = null;
  let sdMinWheel = null;
  let sdHourWheel = null;
  let sdCenterReadout = null;

  function buildSundialView() {
    if (!sundialView || sundialView.childElementCount > 0) return;
    sundialView.innerHTML = `
      <div class="sundial-scene">
        <div class="sundial-altar">
          <svg id="sdSvg" viewBox="-150 -150 300 300" class="sundial-svg">
            <circle r="142" fill="rgba(4,16,28,0.55)" stroke="rgba(0,240,255,0.35)" stroke-width="2"/>
            <g id="sdSecRing"></g>
            <g id="sdMinRing"></g>
            <g id="sdHourRing"></g>
            <line x1="0" y1="-22" x2="0" y2="-144" stroke="#ff5e7e" stroke-width="2.5" stroke-linecap="round"/>
            <circle cx="0" cy="-142" r="4" fill="#ff5e7e"/>
          </svg>
          <div class="sundial-laser-spire" aria-hidden="true"></div>
          <div id="sdCenterReadout" class="sundial-floating-time">00:00:00</div>
        </div>
      </div>
    `;

    sdSecWheel = sundialView.querySelector('#sdSecRing');
    sdMinWheel = sundialView.querySelector('#sdMinRing');
    sdHourWheel = sundialView.querySelector('#sdHourRing');
    sdCenterReadout = sundialView.querySelector('#sdCenterReadout');

    // 外环：60 秒刻度盘
    sdSecWheel.appendChild(createSvgEl('circle', { r: 126, fill: 'none', stroke: 'rgba(0,240,255,0.25)', 'stroke-width': 1.2 }));
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2 - Math.PI / 2;
      if (i % 5 === 0) {
        const txt = createSvgEl('text', {
          x: Math.cos(a) * 126,
          y: Math.sin(a) * 126 + 3.5,
          'text-anchor': 'middle',
          'font-size': 9.5,
          fill: '#8eeeff',
          'font-family': 'monospace',
        });
        txt.textContent = String(i).padStart(2, '0');
        sdSecWheel.appendChild(txt);
      } else {
        sdSecWheel.appendChild(
          createSvgEl('circle', {
            cx: Math.cos(a) * 126,
            cy: Math.sin(a) * 126,
            r: 1,
            fill: 'rgba(255,255,255,0.3)',
          })
        );
      }
    }

    // 中环：60 分刻度盘
    sdMinWheel.appendChild(createSvgEl('circle', { r: 94, fill: 'none', stroke: 'rgba(255,214,120,0.3)', 'stroke-width': 1.2 }));
    for (let i = 0; i < 12; i++) {
      const val = i * 5;
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      const txt = createSvgEl('text', {
        x: Math.cos(a) * 94,
        y: Math.sin(a) * 94 + 3.5,
        'text-anchor': 'middle',
        'font-size': 10,
        fill: '#ffdca7',
        'font-weight': '700',
        'font-family': 'monospace',
      });
      txt.textContent = `${String(val).padStart(2, '0')}m`;
      sdMinWheel.appendChild(txt);
    }

    // 内环：12 时罗马刻度盘
    sdHourWheel.appendChild(createSvgEl('circle', { r: 60, fill: 'none', stroke: 'rgba(165,125,255,0.38)', 'stroke-width': 1.4 }));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      const txt = createSvgEl('text', {
        x: Math.cos(a) * 60,
        y: Math.sin(a) * 60 + 4,
        'text-anchor': 'middle',
        'font-size': 11,
        fill: '#d9c6ff',
        'font-weight': '700',
      });
      txt.textContent = ROMAN[i];
      sdHourWheel.appendChild(txt);
    }
  }

  buildAstrolabeLayers();
  buildHoloCubeView();
  buildSundialView();

  // ========== 模式切换管理（带 3D 翻转过渡） ==========
  let currentMode = 'astrolabe';
  try {
    const saved = localStorage.getItem(CLOCK_MODE_KEY);
    if (saved && CLOCK_MODES.some((m) => m.id === saved)) {
      currentMode = saved;
    }
  } catch {
    // ignore
  }

  function applyClockMode(modeId, animateFlip = false) {
    if (!CLOCK_MODES.some((m) => m.id === modeId)) return;
    currentMode = modeId;
    try {
      localStorage.setItem(CLOCK_MODE_KEY, modeId);
    } catch {
      // ignore
    }

    modeBtns.forEach((btn) => {
      const active = btn.dataset.clockMode === modeId;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    if (animateFlip && !reducedMotion) {
      stage.classList.add('clock-flipping');
      setTimeout(() => {
        stage.dataset.mode = modeId;
        updateClockFrame(performance.now());
      }, 150);
      setTimeout(() => {
        stage.classList.remove('clock-flipping');
      }, 340);
    } else {
      stage.dataset.mode = modeId;
    }
  }

  modeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.clockMode;
      if (target && target !== currentMode) {
        applyClockMode(target, true);
      }
    });
  });

  // ========== 帧渲染逻辑 ==========
  function updateClockFrame(perfTs) {
    const now = getSyncedNow();
    const ms = now.getMilliseconds();
    const secInt = now.getSeconds();
    const minInt = now.getMinutes();
    const hour24 = now.getHours();

    const s = secInt + ms / 1000;
    const m = minInt + s / 60;
    const h = (hour24 % 12) + m / 60;

    if (currentMode === 'astrolabe') {
      if (hourHand) hourHand.setAttribute('transform', `rotate(${(h / 12) * 360})`);
      if (minuteHand) minuteHand.setAttribute('transform', `rotate(${(m / 60) * 360})`);
      if (secondHand) secondHand.setAttribute('transform', `rotate(${(s / 60) * 360})`);
      if (pendulumGroup) {
        const angle = Math.sin(perfTs / 700) * PENDULUM_AMP;
        pendulumGroup.setAttribute('transform', `translate(0,34) rotate(${angle})`);
      }
      if (outerRuneRing && !reducedMotion) {
        outerRuneRing.setAttribute('transform', `rotate(${(-perfTs * 0.008) % 360})`);
      }
    } else if (currentMode === 'holoCube') {
      const str =
        String(hour24).padStart(2, '0') +
        String(minInt).padStart(2, '0') +
        String(secInt).padStart(2, '0');

      for (let i = 0; i < 6; i++) {
        const ch = str[i];
        if (lastDigits[i] !== ch && digitEls[i]) {
          lastDigits[i] = ch;
          const el = digitEls[i];
          el.textContent = ch;
          if (!reducedMotion) {
            el.parentElement.classList.remove('prism-tick');
            // 触发轻量 CSS 3D Z 轴弹跳翻转
            void el.parentElement.offsetWidth;
            el.parentElement.classList.add('prism-tick');
          }
        }
      }
      if (holoMsEl) {
        holoMsEl.textContent = `.${String(ms).padStart(3, '0')}`;
      }
      if (holoArcCircle) {
        const circumference = 666;
        const offset = circumference * (1 - s / 60);
        holoArcCircle.setAttribute('stroke-dashoffset', offset.toFixed(1));
      }
    } else if (currentMode === 'sundial') {
      // 反向旋转刻度盘，使当前时刻精确对准正上方（12 点方向）激光指针
      if (sdSecWheel) sdSecWheel.setAttribute('transform', `rotate(${-(s / 60) * 360})`);
      if (sdMinWheel) sdMinWheel.setAttribute('transform', `rotate(${-(m / 60) * 360})`);
      if (sdHourWheel) sdHourWheel.setAttribute('transform', `rotate(${-(h / 12) * 360})`);
      if (sdCenterReadout) {
        const txt = `${String(hour24).padStart(2, '0')}:${String(minInt).padStart(2, '0')}:${String(secInt).padStart(2, '0')}`;
        if (sdCenterReadout.textContent !== txt) {
          sdCenterReadout.textContent = txt;
        }
      }
    }

    // 日期仅在跨天变化时写 DOM
    const dateStr = `${now.getFullYear()}年${now.getMonth() + 1}月${now.getDate()}日 · ${WEEKDAYS[now.getDay()]}`;
    if (dateText && dateText.textContent !== dateStr) {
      dateText.textContent = dateStr;
    }
  }

  function refreshSyncBadge() {
    if (!syncBadge) return;
    const meta = getSyncMeta();
    if (!meta.loaded) {
      syncBadge.textContent = 'NTP 校准中…';
    } else if (meta.isFallback) {
      syncBadge.textContent = '本地时钟源';
    } else {
      const sign = meta.offsetMs >= 0 ? '+' : '';
      syncBadge.textContent = `NTP 授时 Δ ${sign}${meta.offsetMs}ms`;
    }
  }

  applyClockMode(currentMode, false);
  updateClockFrame(performance.now());
  refreshSyncBadge();

  loadTimeOffset().then(() => {
    refreshSyncBadge();
    if (document.visibilityState === 'visible') {
      updateClockFrame(performance.now());
    }
  });

  let lastTs = 0;
  let active = document.visibilityState === 'visible';
  let rafId = 0;

  function loop(ts) {
    if (!active) {
      rafId = 0;
      return;
    }
    const minInterval = reducedMotion ? 33 : gpuGovernor.getTargetFrameIntervalMs(ts, false);
    if (!lastTs || ts - lastTs >= minInterval) {
      updateClockFrame(ts);
      lastTs = ts;
    }
    rafId = requestAnimationFrame(loop);
  }

  document.addEventListener('visibilitychange', () => {
    active = document.visibilityState === 'visible';
    if (active) {
      lastTs = 0;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(loop);
    } else if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  });

  if (active) {
    rafId = requestAnimationFrame(loop);
  }
}

// 兼容直接作为独立模块加载或由 main.js 调起
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initClock3D, { once: true });
} else {
  initClock3D();
}
