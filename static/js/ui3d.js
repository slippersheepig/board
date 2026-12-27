// 3D 空间交互编排层：
// 1. 采用“按钮零位移平面 + 独立 3D 时钟舞台视差 + 卡片镜面高光追踪”架构，彻底消除 CSS preserve-3d 负 Z 轴穿模屏闪与点击丢帧
// 2. 三大 3D 空间布局切换（立体双舱 / 环形驾驶舱 / 沉浸观测台）
// 3. 工具面板 3D 翻转过渡（仅在过渡期启用透视变换，静止态完全回归标准平面命中检测）

import { gpuGovernor } from './gpuGovernor.js?v=3d3';

const LAYOUT_STORAGE_KEY = 'board_layout_3d_v1';

export const LAYOUT_MODES = [
  { id: 'deck',    label: '立体双舱', icon: 'Layers' },
  { id: 'cockpit', label: '环形驾驶舱', icon: 'Cockpit' },
  { id: 'zen',     label: '沉浸观测', icon: 'Zen' },
];

export function initSpatialCards() {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isCoarsePointer = matchMedia('(pointer: coarse)').matches;
  if (reducedMotion || isCoarsePointer) return;

  const clockStage = document.getElementById('clockStage3D');
  const cards = document.querySelectorAll('.card-3d');

  cards.forEach((card) => {
    let rafPending = false;
    let gx = 50;
    let gy = 50;
    let clockRx = 0;
    let clockRy = 0;
    const isClockCard = card.id === 'clockCard';

    function applyVisuals() {
      rafPending = false;
      card.style.setProperty('--gx', `${gx.toFixed(1)}%`);
      card.style.setProperty('--gy', `${gy.toFixed(1)}%`);
      if (isClockCard && clockStage) {
        clockStage.style.setProperty('--clock-rx', `${clockRx.toFixed(2)}deg`);
        clockStage.style.setProperty('--clock-ry', `${clockRy.toFixed(2)}deg`);
      }
    }

    card.addEventListener('pointermove', (e) => {
      if (gpuGovernor.getEffectiveTier() === '2d') return;
      const rect = card.getBoundingClientRect();
      const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
      gx = nx * 100;
      gy = ny * 100;

      // 仅驱动纯视觉的 3D 时钟全息舞台产生立体景深旋转，卡片外壳与按钮栏保持绝对稳固，杜绝负 Z 轴穿模与点击偏移
      if (isClockCard && clockStage) {
        clockRy = (nx - 0.5) * 2 * 10.5;
        clockRx = -(ny - 0.5) * 2 * 10.5;
      }

      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(applyVisuals);
      }
    }, { passive: true });

    card.addEventListener('pointerleave', () => {
      gx = 50;
      gy = 50;
      clockRx = 0;
      clockRy = 0;
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(applyVisuals);
      }
    });
  });
}

export function initSpatialLayoutManager(onZenChange) {
  let currentLayout = 'deck';
  try {
    const saved = localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (saved && ['deck', 'cockpit'].includes(saved)) {
      currentLayout = saved;
    }
  } catch {
    // ignore
  }

  const layoutBtns = document.querySelectorAll('[data-layout-mode]');
  const exitZenBtn = document.getElementById('exitZenBtn');

  function setLayout(modeId) {
    if (!['deck', 'cockpit', 'zen'].includes(modeId)) return;
    currentLayout = modeId;
    document.body.dataset.layout = modeId;

    if (modeId !== 'zen') {
      try {
        localStorage.setItem(LAYOUT_STORAGE_KEY, modeId);
      } catch {
        // ignore
      }
    }

    layoutBtns.forEach((btn) => {
      const active = btn.dataset.layoutMode === modeId;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-pressed', String(active));
    });

    if (typeof onZenChange === 'function') {
      onZenChange(modeId === 'zen');
    }
  }

  layoutBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.dataset.layoutMode;
      if (target === 'zen' && currentLayout === 'zen') {
        setLayout('deck');
      } else {
        setLayout(target);
      }
    });
  });

  if (exitZenBtn) {
    exitZenBtn.addEventListener('click', () => setLayout('deck'));
  }

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && currentLayout === 'zen') {
      setLayout('deck');
    }
  });

  setLayout(currentLayout);
  return { setLayout, getLayout: () => currentLayout };
}

/**
 * 执行工具面板的 3D 全息空间翻转切换（过渡结束后立即清除 3D 变换，确保内部按钮与画布 100% 原生命中精度）
 */
export function mountToolWith3DTransition(toolArea, nextWrapper, direction = 1, onMounted) {
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const is2D = gpuGovernor.getEffectiveTier() === '2d';

  if (reducedMotion || is2D || !toolArea.firstElementChild) {
    toolArea.replaceChildren(nextWrapper);
    if (typeof onMounted === 'function') onMounted();
    return;
  }

  const dirClassOut = direction >= 0 ? 'tool-3d-exit-left' : 'tool-3d-exit-right';
  const dirClassIn = direction >= 0 ? 'tool-3d-enter-right' : 'tool-3d-enter-left';

  toolArea.classList.remove('tool-3d-exit-left', 'tool-3d-exit-right', 'tool-3d-enter-right', 'tool-3d-enter-left');
  toolArea.classList.add(dirClassOut);

  setTimeout(() => {
    toolArea.classList.remove(dirClassOut);
    toolArea.replaceChildren(nextWrapper);
    if (typeof onMounted === 'function') onMounted();

    toolArea.classList.add(dirClassIn);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        toolArea.classList.remove(dirClassIn);
      });
    });
  }, 135);
}
