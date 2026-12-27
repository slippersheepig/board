// 3D 空间交互编排层：卡片悬浮视差倾斜与高光折射、三大 3D 空间布局切换（双舱 / 环形驾驶舱 / 沉浸观测台）、工具 3D 空间翻转过渡

import { gpuGovernor } from './gpuGovernor.js';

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

  const cards = document.querySelectorAll('.card-3d');
  cards.forEach((card) => {
    let rafPending = false;
    let targetRx = 0;
    let targetRy = 0;
    let gx = 50;
    let gy = 50;

    function applyTilt() {
      rafPending = false;
      card.style.setProperty('--rx', `${targetRx.toFixed(2)}deg`);
      card.style.setProperty('--ry', `${targetRy.toFixed(2)}deg`);
      card.style.setProperty('--gx', `${gx.toFixed(1)}%`);
      card.style.setProperty('--gy', `${gy.toFixed(1)}%`);
    }

    card.addEventListener('pointermove', (e) => {
      if (gpuGovernor.getEffectiveTier() === '2d') return;
      // 当鼠标在 3D 交互画布或滑块上拖拽时，自动收敛卡片倾斜角度，保证内部 3D 操控丝滑稳定
      if (e.target.closest('.widget-3d-stage, input[type="range"]')) {
        targetRx = 0;
        targetRy = 0;
      } else {
        const rect = card.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
        const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
        const maxDeg = card.id === 'clockCard' ? 7.5 : 4.5;
        targetRy = (nx - 0.5) * 2 * maxDeg;
        targetRx = -(ny - 0.5) * 2 * maxDeg;
        gx = nx * 100;
        gy = ny * 100;
      }
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(applyTilt);
      }
    }, { passive: true });

    card.addEventListener('pointerleave', () => {
      targetRx = 0;
      targetRy = 0;
      gx = 50;
      gy = 50;
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(applyTilt);
      }
    });
  });
}

export function initSpatialLayoutManager(onZenChange) {
  let currentLayout = 'deck';
  try {
    const saved = localStorage.getItem(LAYOUT_STORAGE_KEY);
    // 刷新页面时不默认进入隐藏 UI 的 zen 模式，防止新用户找不到面板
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

  // 支持按 Esc 键随时退出沉浸观测台
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && currentLayout === 'zen') {
      setLayout('deck');
    }
  });

  setLayout(currentLayout);
  return { setLayout, getLayout: () => currentLayout };
}

/**
 * 执行工具面板的 3D 全息空间翻转切换（按左右方向呈现顺/逆时针 3D 魔方舱门旋转）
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
  }, 145);
}
