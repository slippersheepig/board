// 应用总控编排层：
// 1. 统筹 3D 多元宇宙背景（background3d）与 2D 节能背景（background2d）的按需初始化与热切换
// 2. 联动顶部全息控制台（5 大 3D 场景星际跃迁、3 大空间布局模式、GPU 自适应档位与实时 FPS 胶囊）
// 3. 管理 11 款 3D 应用/小工具的按需懒加载、方向感知的 3D 空间翻转过渡及生命周期挂起

import { gpuGovernor } from './gpuGovernor.js?v=3d3';
import { canUseWebGL, loadThree } from './threeLoader.js?v=3d3';
import { initSpatialCards, initSpatialLayoutManager, mountToolWith3DTransition } from './ui3d.js?v=3d3';

const bgCanvas = document.getElementById('bgCanvas');
const sceneBtns = document.querySelectorAll('[data-scene-id]');
const warpPulseBtn = document.getElementById('warpPulseBtn');
const zenNextSceneBtn = document.getElementById('zenNextSceneBtn');
const gpuModeBtn = document.getElementById('gpuModeBtn');
const gpuLabel = document.getElementById('gpuLabel');

let activeBgStop = null;
let activeBgType = null; // '3d' | '2d'
let bgController3D = null;
let bgSwitchEpoch = 0;
let isZenActive = false;

function syncSceneButtons(sceneId) {
  sceneBtns.forEach((btn) => {
    const active = btn.dataset.sceneId === sceneId;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

// Replace canvas element when switching between WebGL and 2D context (a single <canvas> cannot hold both 'webgl' and '2d')
function ensureFreshBgCanvas(desiredType) {
  const current = document.getElementById('bgCanvas');
  if (!current) return null;
  if (!current.dataset.ctxType) {
    current.dataset.ctxType = desiredType;
    return current;
  }
  if (current.dataset.ctxType === desiredType) {
    return current;
  }
  const replacement = document.createElement('canvas');
  replacement.id = 'bgCanvas';
  replacement.setAttribute('aria-hidden', 'true');
  replacement.dataset.ctxType = desiredType;
  current.replaceWith(replacement);
  return replacement;
}

async function activateBackgroundForCurrentTier() {
  if (!bgCanvas && !document.getElementById('bgCanvas')) return;
  const epoch = ++bgSwitchEpoch;
  const tier = gpuGovernor.getEffectiveTier();
  const want3D = tier !== '2d' && canUseWebGL();

  if (want3D && activeBgType === '3d' && bgController3D) {
    return;
  }
  if (!want3D && activeBgType === '2d' && activeBgStop) {
    return;
  }

  // 销毁旧背景渲染循环
  if (activeBgStop) {
    activeBgStop();
    activeBgStop = null;
    bgController3D = null;
    activeBgType = null;
  }

  if (want3D) {
    const THREE = await loadThree();
    if (epoch !== bgSwitchEpoch) return;
    if (THREE) {
      try {
        const mod3d = await import('./background3d.js?v=3d3');
        if (epoch !== bgSwitchEpoch) return;
        const targetCanvas = ensureFreshBgCanvas('3d');
        const ctrl = mod3d.init(THREE, targetCanvas);
        if (ctrl) {
          activeBgStop = ctrl;
          bgController3D = ctrl;
          activeBgType = '3d';
          ctrl.setZenInteractive(isZenActive);
          syncSceneButtons(ctrl.getCurrentSceneId());
          return;
        }
      } catch (err) {
        console.warn('[main] 3D 宇宙引擎启动异常，自动降级 2D', err);
      }
    }
  }

  // 2D 降级或用户主动选择 2D 极简档位
  const mod2d = await import('./background2d.js?v=3d3');
  if (epoch !== bgSwitchEpoch) return;
  const targetCanvas2d = ensureFreshBgCanvas('2d');
  activeBgStop = mod2d.init(targetCanvas2d);
  bgController3D = null;
  activeBgType = '2d';
}

// 延后启动背景引擎，优先保障首屏文字与主时钟渲染
if (document.readyState === 'complete') {
  activateBackgroundForCurrentTier();
} else {
  window.addEventListener('load', () => {
    setTimeout(activateBackgroundForCurrentTier, 24);
  }, { once: true });
}

// 监听 GPU 档位切换（例如从 智能/酷炫 切到 2D 极简，或反向切回 3D）
gpuGovernor.onChange(() => {
  activateBackgroundForCurrentTier();
});

// 顶部 GPU 实时遥测胶囊更新
gpuGovernor.onTelemetry((data) => {
  if (gpuLabel) {
    const stateTag = data.idle && data.tier !== '2d' ? '节能待机' : `${data.fps} FPS`;
    gpuLabel.textContent = `${data.label} · ${stateTag}`;
  }
  if (gpuModeBtn) {
    gpuModeBtn.dataset.tier = data.tier;
  }
});

if (gpuModeBtn) {
  gpuModeBtn.addEventListener('click', () => {
    gpuGovernor.cycleMode();
  });
}

// 5 大 3D 宇宙场景切换绑定
sceneBtns.forEach((btn) => {
  btn.addEventListener('click', async () => {
    const targetScene = btn.dataset.sceneId;
    if (!targetScene) return;

    // 若当前在 2D 模式点击 3D 场景按钮，自动唤醒至智能 3D 模式
    if (gpuGovernor.getEffectiveTier() === '2d' && canUseWebGL()) {
      gpuGovernor.setMode('auto');
      await activateBackgroundForCurrentTier();
    }

    if (bgController3D) {
      const id = bgController3D.setScene(targetScene);
      syncSceneButtons(id);
    }
  });
});

if (warpPulseBtn) {
  warpPulseBtn.addEventListener('click', () => {
    if (bgController3D) {
      bgController3D.triggerPulse(0.95);
    }
  });
}

if (zenNextSceneBtn) {
  zenNextSceneBtn.addEventListener('click', () => {
    if (bgController3D) {
      const nextId = bgController3D.nextScene();
      syncSceneButtons(nextId);
    }
  });
}

// 初始化 3D 卡片悬浮视差与空间布局控制器
initSpatialCards();
initSpatialLayoutManager((zenMode) => {
  isZenActive = zenMode;
  if (bgController3D) {
    bgController3D.setZenInteractive(zenMode);
  }
});

// ================= 11 款 3D 应用/小工具按需加载与 3D 空间翻转切换 =================
const toolArea = document.getElementById('toolArea');
const buttons = Array.from(document.querySelectorAll('#toolButtons button'));
const loaded = new Map();
const loadingPromises = new Map();
let activeToolName = null;
let activeToolIndex = -1;
let loadRequestId = 0;

function showHint(msg) {
  if (!toolArea) return;
  const hint = document.createElement('div');
  hint.className = 'hint';
  hint.textContent = msg;
  toolArea.replaceChildren(hint);
}

function invokeLifecycle(name, hookName) {
  const entry = loaded.get(name);
  if (entry && typeof entry[hookName] === 'function') {
    entry[hookName]();
  }
}

function updateActiveButton(name) {
  buttons.forEach((b) => {
    const isActive = b.dataset.tool === name;
    b.classList.toggle('active', isActive);
    b.setAttribute('aria-pressed', String(isActive));
  });
}

function getOrCreateTool(name) {
  if (loaded.has(name)) {
    return Promise.resolve(loaded.get(name));
  }
  if (loadingPromises.has(name)) {
    return loadingPromises.get(name);
  }

  const promise = (async () => {
    const module = await import(`./tools/${name}.js?v=3d3`);
    const el = await module.init();
    // 模块首次创建后默认先挂起后台循环，待正式挂载至舞台时统一由 onShow 唤醒
    if (typeof el.onToolHide === 'function') {
      el.onToolHide();
    }
    const wrapper = document.createElement('div');
    wrapper.className = 'tool-wrapper';
    wrapper.appendChild(el);
    const entry = {
      wrapper,
      onShow: typeof el.onToolShow === 'function' ? () => el.onToolShow() : null,
      onHide: typeof el.onToolHide === 'function' ? () => el.onToolHide() : null,
    };
    loaded.set(name, entry);
    return entry;
  })();

  loadingPromises.set(name, promise);
  promise.finally(() => {
    loadingPromises.delete(name);
  });
  return promise;
}

async function loadTool(name, btnIndex = 0) {
  if (!toolArea || !name) return;
  if (activeToolName === name && loaded.has(name)) return;

  const requestId = ++loadRequestId;
  const direction = activeToolIndex === -1 || btnIndex >= activeToolIndex ? 1 : -1;

  if (activeToolName && activeToolName !== name) {
    invokeLifecycle(activeToolName, 'onHide');
    activeToolName = null;
  }

  updateActiveButton(name);
  if (bgController3D) {
    bgController3D.triggerPulse(0.28);
  }

  if (loaded.has(name)) {
    const entry = loaded.get(name);
    activeToolName = name;
    activeToolIndex = btnIndex;
    mountToolWith3DTransition(toolArea, entry.wrapper, direction, () => {
      if (activeToolName === name) {
        invokeLifecycle(name, 'onShow');
      }
    });
    return;
  }

  showHint('正在构建 3D 全息模块…');
  try {
    const entry = await getOrCreateTool(name);
    if (requestId !== loadRequestId) {
      if (typeof entry.onHide === 'function') {
        entry.onHide();
      }
      return;
    }
    activeToolName = name;
    activeToolIndex = btnIndex;
    mountToolWith3DTransition(toolArea, entry.wrapper, direction, () => {
      if (activeToolName === name) {
        invokeLifecycle(name, 'onShow');
      }
    });
  } catch (err) {
    console.error(err);
    if (requestId === loadRequestId) {
      showHint(`模块加载失败：${err?.message || err}`);
    }
  }
}

buttons.forEach((b, idx) => {
  b.addEventListener('click', () => loadTool(b.dataset.tool, idx));
});
