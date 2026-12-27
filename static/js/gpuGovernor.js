// 自适应 GPU 性能调度器：动态帧率封顶、空闲降频（60 -> 30 FPS）、自适应分辨率与画质档位管理

const STORAGE_KEY = 'board_gpu_mode_v1';
const IDLE_TIMEOUT_MS = 4500;

const TIER_PROFILES = {
  high: {
    tier: 'high',
    label: '极致酷炫',
    dprDesktop: 1.6,
    dprMobile: 1.15,
    activeFps: 60,
    idleFps: 30,
    particleScale: 1.0,
    instanceScale: 1.0,
  },
  balanced: {
    tier: 'balanced',
    label: '智能均衡',
    dprDesktop: 1.3,
    dprMobile: 0.95,
    activeFps: 60,
    idleFps: 30,
    particleScale: 0.72,
    instanceScale: 0.75,
  },
  eco: {
    tier: 'eco',
    label: '轻盈省电',
    dprDesktop: 0.95,
    dprMobile: 0.75,
    activeFps: 36,
    idleFps: 24,
    particleScale: 0.42,
    instanceScale: 0.45,
  },
  '2d': {
    tier: '2d',
    label: '2D 极简',
    dprDesktop: 1.2,
    dprMobile: 1.0,
    activeFps: 30,
    idleFps: 20,
    particleScale: 0,
    instanceScale: 0,
  },
};

function detectInitialAutoTier() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return 'eco';
  const cores = navigator.hardwareConcurrency;
  const mem = navigator.deviceMemory;
  const isMobile = matchMedia('(max-width: 768px)').matches;
  if ((typeof mem === 'number' && mem <= 2) || (typeof cores === 'number' && cores <= 2)) {
    return 'eco';
  }
  if (isMobile || (typeof cores === 'number' && cores <= 4) || (typeof mem === 'number' && mem <= 4)) {
    return 'balanced';
  }
  return 'high';
}

function readInitialMode() {
  const force2D = /[?&#]bg2d\b/.test(location.hash) || /[?&#]bg2d\b/.test(location.search);
  if (force2D) return '2d';
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && ['auto', 'high', 'eco', '2d'].includes(saved)) {
      return saved;
    }
  } catch {
    // 忽略隐私模式读取异常
  }
  return 'auto';
}

class GpuGovernor {
  constructor() {
    this.mode = readInitialMode();
    this.autoTier = detectInitialAutoTier();
    this.lastInputAt = performance.now();
    this.currentFps = 60;
    this._frameCount = 0;
    this._sampleStart = 0;
    this._lowFpsStreak = 0;
    this._listeners = new Set();
    this._telemetryListeners = new Set();

    const markActive = () => {
      this.lastInputAt = performance.now();
    };
    window.addEventListener('pointermove', markActive, { passive: true });
    window.addEventListener('pointerdown', markActive, { passive: true });
    window.addEventListener('wheel', markActive, { passive: true });
    window.addEventListener('keydown', markActive, { passive: true });
    window.addEventListener('touchstart', markActive, { passive: true });

    this._syncDomAttribute();
  }

  getEffectiveTier() {
    if (this.mode === 'auto') return this.autoTier;
    if (this.mode === 'high') return 'high';
    if (this.mode === 'eco') return 'eco';
    return '2d';
  }

  getProfile() {
    const tier = this.getEffectiveTier();
    const base = TIER_PROFILES[tier] || TIER_PROFILES.balanced;
    const isMobile = matchMedia('(max-width: 768px)').matches;
    const rawDpr = window.devicePixelRatio || 1;
    const cap = isMobile ? base.dprMobile : base.dprDesktop;
    return {
      ...base,
      mode: this.mode,
      dpr: Math.min(rawDpr, cap),
      isMobile,
    };
  }

  isIdle(now = performance.now()) {
    return now - this.lastInputAt > IDLE_TIMEOUT_MS;
  }

  getTargetFrameIntervalMs(now = performance.now(), forceActive = false) {
    const profile = this.getProfile();
    const fps = (forceActive || !this.isIdle(now)) ? profile.activeFps : profile.idleFps;
    // 略减 1.2ms 余量，防止 60Hz 显示器因 vsync 微小抖动掉到 30fps
    return Math.max(1000 / fps - 1.2, 14);
  }

  touchActivity() {
    this.lastInputAt = performance.now();
  }

  setMode(nextMode) {
    if (!['auto', 'high', 'eco', '2d'].includes(nextMode)) return;
    if (this.mode === nextMode) return;
    this.mode = nextMode;
    if (nextMode === 'auto') {
      this.autoTier = detectInitialAutoTier();
      this._lowFpsStreak = 0;
    }
    try {
      localStorage.setItem(STORAGE_KEY, nextMode);
    } catch {
      // 忽略写入异常
    }
    this._syncDomAttribute();
    this._emitChange();
    this._emitTelemetry();
  }

  cycleMode() {
    const order = ['auto', 'high', 'eco', '2d'];
    const idx = order.indexOf(this.mode);
    this.setMode(order[(idx + 1) % order.length]);
    return this.mode;
  }

  recordFrame(now = performance.now()) {
    if (!this._sampleStart || now - this._sampleStart > 3500) {
      // 首帧或从后台切回后重置采样起点，避免将 CDN 加载耗时或后台挂起计入掉帧
      this._sampleStart = now;
      this._frameCount = 1;
      return;
    }
    this._frameCount++;
    const elapsed = now - this._sampleStart;
    if (elapsed < 1000) return;

    this.currentFps = Math.min(60, Math.round((this._frameCount * 1000) / elapsed));
    this._frameCount = 0;
    this._sampleStart = now;

    // Auto 模式下，仅在目标为 60FPS 的活跃交互阶段检测连续 3 秒显著掉帧并平滑降档
    if (this.mode === 'auto' && this.autoTier !== 'eco' && !this.isIdle(now) && document.visibilityState === 'visible') {
      if (this.currentFps < 35) {
        this._lowFpsStreak++;
        if (this._lowFpsStreak >= 3) {
          this._lowFpsStreak = 0;
          if (this.autoTier === 'high') {
            this.autoTier = 'balanced';
            this._syncDomAttribute();
            this._emitChange();
          } else if (this.autoTier === 'balanced') {
            this.autoTier = 'eco';
            this._syncDomAttribute();
            this._emitChange();
          }
        }
      } else {
        this._lowFpsStreak = 0;
      }
    }

    this._emitTelemetry();
  }

  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  onTelemetry(fn) {
    this._telemetryListeners.add(fn);
    fn(this.getTelemetry());
    return () => this._telemetryListeners.delete(fn);
  }

  getTelemetry() {
    const profile = this.getProfile();
    const idle = this.isIdle();
    return {
      mode: this.mode,
      tier: profile.tier,
      label: this.mode === 'auto' ? `智能(${TIER_PROFILES[profile.tier].label.slice(0, 2)})` : profile.label,
      fps: this.currentFps,
      idle,
      dpr: Number(profile.dpr.toFixed(2)),
    };
  }

  _syncDomAttribute() {
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.dataset.gpuTier = this.getEffectiveTier();
      document.documentElement.dataset.gpuMode = this.mode;
    }
  }

  _emitChange() {
    const profile = this.getProfile();
    this._listeners.forEach((fn) => {
      try {
        fn(profile);
      } catch (err) {
        console.error('[gpuGovernor] listener error', err);
      }
    });
  }

  _emitTelemetry() {
    const data = this.getTelemetry();
    this._telemetryListeners.forEach((fn) => {
      try {
        fn(data);
      } catch {
        // 忽略 UI 更新异常
      }
    });
  }
}

export const gpuGovernor = new GpuGovernor();
