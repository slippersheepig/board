// 共享 Three.js 模块加载器：多 CDN 容灾、版本锁定与单例缓存，杜绝重复拉取

const THREE_SOURCES = [
  'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
  'https://fastly.jsdelivr.net/npm/three@0.160.0/build/three.module.js',
  'https://unpkg.com/three@0.160.0/build/three.module.js',
  'https://cdn.jsdelivr.net/npm/three/build/three.module.js',
];

let cachedThreePromise = null;
let cachedThreeModule = null;
let webglSupportedCache = null;

export function canUseWebGL() {
  if (webglSupportedCache !== null) return webglSupportedCache;
  try {
    const c = document.createElement('canvas');
    webglSupportedCache = !!(
      window.WebGLRenderingContext &&
      (c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl'))
    );
  } catch {
    webglSupportedCache = false;
  }
  return webglSupportedCache;
}

export async function loadThree() {
  if (!canUseWebGL()) return null;
  if (cachedThreeModule) return cachedThreeModule;
  if (cachedThreePromise) return cachedThreePromise;

  cachedThreePromise = (async () => {
    let lastErr = null;
    for (const src of THREE_SOURCES) {
      try {
        const mod = await import(/* @vite-ignore */ src);
        cachedThreeModule = mod;
        return mod;
      } catch (err) {
        lastErr = err;
        console.warn(`[threeLoader] CDN 源不可用: ${src}`, err?.message || err);
      }
    }
    console.warn('[threeLoader] Three.js 全部源加载失败，将启用 2D 降级模式', lastErr);
    cachedThreePromise = null;
    return null;
  })();

  return cachedThreePromise;
}
