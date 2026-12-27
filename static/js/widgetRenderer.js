// 单例共享 3D 小工具渲染舞台：所有 3D 交互应用复用同一个 WebGLRenderer，零上下文泄漏，隐藏即 0% GPU

import { gpuGovernor } from './gpuGovernor.js?v=3d3';
import { canUseWebGL, loadThree } from './threeLoader.js?v=3d3';

let sharedCanvas = null;
let sharedRenderer = null;
let activeSession = null;

function disposeObjectTree(root) {
  if (!root) return;
  const textures = new Set();
  root.traverse((obj) => {
    if (obj.geometry) {
      obj.geometry.dispose();
    }
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const m of mats) {
      for (const key of ['map', 'emissiveMap', 'alphaMap', 'roughnessMap', 'bumpMap']) {
        if (m[key] && !textures.has(m[key])) {
          textures.add(m[key]);
          m[key].dispose();
        }
      }
      m.dispose();
    }
  });
}

function ensureSharedRenderer(THREE) {
  if (sharedRenderer && sharedCanvas) return { renderer: sharedRenderer, canvas: sharedCanvas };
  const canvas = document.createElement('canvas');
  canvas.className = 'widget-3d-canvas';
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'default',
    stencil: false,
    depth: true,
  });
  renderer.setClearColor(0x000000, 0);
  sharedCanvas = canvas;
  sharedRenderer = renderer;
  return { renderer, canvas };
}

/**
 * 在指定容器内挂载共享 3D 舞台
 * @param {HTMLElement} hostEl 承载画布的 DOM 容器
 * @param {(ctx: {THREE: any, renderer: any, canvas: HTMLCanvasElement, profile: any}) => {
 *   scene: any,
 *   camera: any,
 *   update?: (dt: number, elapsed: number) => void,
 *   onResize?: (w: number, h: number) => void,
 *   isBusy?: () => boolean,
 *   dispose?: () => void
 * }} setupFn
 */
export async function mountWidget3D(hostEl, setupFn) {
  if (!hostEl) return null;

  // 若当前处于 2D 极简档位或不支持 WebGL，直接返回 null 由调用方展示优雅降级提示/2D 视图
  if (gpuGovernor.getEffectiveTier() === '2d' || !canUseWebGL()) {
    return null;
  }

  const THREE = await loadThree();
  if (!THREE) return null;

  // 先卸载上一个挂载的 3D 应用，确保同一时刻最多只有一个工具占用舞台
  if (activeSession) {
    activeSession.unmount();
  }

  let pair;
  try {
    pair = ensureSharedRenderer(THREE);
  } catch (err) {
    console.warn('[widgetRenderer] 初始化共享渲染器失败', err);
    return null;
  }

  const { renderer, canvas } = pair;
  hostEl.appendChild(canvas);

  const profile = gpuGovernor.getProfile();
  renderer.setPixelRatio(Math.min(profile.dpr, 1.5));

  const app = setupFn({ THREE, renderer, canvas, profile });
  if (!app || !app.scene || !app.camera) {
    return null;
  }

  let running = true;
  let rafId = 0;
  let lastFrameTs = 0;
  const clock = new THREE.Clock();

  function syncSize() {
    if (!hostEl.isConnected) return;
    // 优先取不受 CSS 3D rotateY 翻转动画透视投影影响的真实布局宽高，保证球体与几何体严格等比正圆
    const cw = hostEl.clientWidth;
    const ch = hostEl.clientHeight;
    const rect = (!cw || !ch) ? hostEl.getBoundingClientRect() : null;
    const w = Math.max(180, Math.floor(cw || rect?.width || 360));
    const h = Math.max(160, Math.floor(ch || rect?.height || 240));
    const p = gpuGovernor.getProfile();
    renderer.setPixelRatio(Math.min(p.dpr, 1.5));
    renderer.setSize(w, h, false);
    if (app.camera.isPerspectiveCamera) {
      app.camera.aspect = w / h;
      app.camera.updateProjectionMatrix();
    }
    if (typeof app.onResize === 'function') {
      app.onResize(w, h);
    }
  }

  const ro = typeof ResizeObserver !== 'undefined'
    ? new ResizeObserver(() => syncSize())
    : null;
  if (ro) ro.observe(hostEl);
  syncSize();

  const offGov = gpuGovernor.onChange((newProfile) => {
    if (newProfile.tier === '2d') {
      pause();
      return;
    }
    renderer.setPixelRatio(Math.min(newProfile.dpr, 1.5));
    syncSize();
    if (document.visibilityState === 'visible' && hostEl.isConnected) {
      resume();
    }
  });

  function frame(ts) {
    if (!running) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(frame);

    const busy = typeof app.isBusy === 'function' ? app.isBusy() : false;
    const minInterval = gpuGovernor.getTargetFrameIntervalMs(ts, busy);
    if (lastFrameTs && ts - lastFrameTs < minInterval) {
      return;
    }
    lastFrameTs = ts;

    const dt = Math.min(clock.getDelta(), 0.08);
    const elapsed = clock.getElapsedTime();
    if (typeof app.update === 'function') {
      app.update(dt, elapsed);
    }
    renderer.render(app.scene, app.camera);
  }

  function pause() {
    running = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function resume() {
    if (running && rafId) return;
    if (gpuGovernor.getEffectiveTier() === '2d') return;
    running = true;
    lastFrameTs = 0;
    clock.getDelta();
    syncSize();
    rafId = requestAnimationFrame(frame);
  }

  function onVisibility() {
    if (document.visibilityState === 'visible' && hostEl.isConnected) {
      resume();
    } else {
      pause();
    }
  }
  document.addEventListener('visibilitychange', onVisibility);

  rafId = requestAnimationFrame(frame);

  const session = {
    pause,
    resume,
    syncSize,
    unmount() {
      pause();
      document.removeEventListener('visibilitychange', onVisibility);
      offGov();
      if (ro) ro.disconnect();
      if (typeof app.dispose === 'function') {
        try {
          app.dispose();
        } catch (err) {
          console.warn('[widgetRenderer] dispose hook error', err);
        }
      }
      disposeObjectTree(app.scene);
      if (canvas.parentElement === hostEl) {
        hostEl.removeChild(canvas);
      }
      if (activeSession === session) {
        activeSession = null;
      }
    },
  };

  activeSession = session;
  return session;
}
