// 多元宇宙 3D 场景引擎（5 大主题场景 + 星际跃迁 FOV/Z 轴切换 + 自由轨道观测 + GPU 自适应帧率调度）

import { gpuGovernor } from './gpuGovernor.js?v=3d3';

export const SCENE_CATALOG = [
  { id: 'sanctum', name: '失落遗迹', icon: '🏛️', desc: '远古全息星环与零重力悬浮方尖碑', clearColor: 0x02060d },
  { id: 'solar',   name: '星轨纪元', icon: '🪐', desc: '太阳系行星环、土星光环与小行星晶带', clearColor: 0x02050a },
  { id: 'galaxy',  name: '量子星云', icon: '🌌', desc: '三旋臂对数星系、黑洞吸积盘与极轴喷流', clearColor: 0x03030b },
  { id: 'cyber',   name: '赛博矩阵', icon: '⚡', desc: '无限滚动霓虹地形网格与全息数据阵列', clearColor: 0x04020c },
  { id: 'abyss',   name: '深海灵境', icon: '🔮', desc: '幽蓝生物荧光晶簇与漂浮灵光孢子', clearColor: 0x010810 },
];

let activeController = null;

function makeRadialGlowTexture(THREE, size, stops) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const half = size / 2;
  const grad = g.createRadialGradient(half, half, size * 0.03, half, half, half * 0.96);
  for (const [offset, color] of stops) {
    grad.addColorStop(offset, color);
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePlanetTexture(THREE, hexBase, hexBand) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = hexBase;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = hexBand;
  let y = 0;
  while (y < c.height) {
    const h = 3 + Math.random() * 8;
    g.globalAlpha = 0.16 + Math.random() * 0.28;
    g.fillRect(0, y, c.width, h);
    y += h + Math.random() * 5;
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 180; i++) {
    g.fillStyle = `rgba(255,255,255,${Math.random() * 0.08})`;
    g.fillRect(Math.random() * c.width, Math.random() * c.height, 1.5, 1.5);
  }
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRingTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, c.width, 0);
  grad.addColorStop(0.0, 'rgba(255, 220, 170, 0.0)');
  grad.addColorStop(0.18, 'rgba(245, 210, 155, 0.55)');
  grad.addColorStop(0.42, 'rgba(210, 175, 130, 0.22)');
  grad.addColorStop(0.55, 'rgba(255, 232, 190, 0.65)');
  grad.addColorStop(0.82, 'rgba(180, 210, 255, 0.35)');
  grad.addColorStop(1.0, 'rgba(180, 210, 255, 0.0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStarboxTexture(THREE, starCount) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 1024;
  const g = c.getContext('2d');
  g.fillStyle = '#02050a';
  g.fillRect(0, 0, c.width, c.height);

  const neb1 = g.createRadialGradient(350, 360, 25, 350, 360, 360);
  neb1.addColorStop(0, 'rgba(65, 28, 135, 0.22)');
  neb1.addColorStop(0.55, 'rgba(30, 16, 78, 0.08)');
  neb1.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = neb1;
  g.fillRect(0, 0, c.width, c.height);

  const neb2 = g.createRadialGradient(680, 640, 35, 680, 640, 340);
  neb2.addColorStop(0, 'rgba(0, 110, 165, 0.18)');
  neb2.addColorStop(0.6, 'rgba(8, 36, 86, 0.06)');
  neb2.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = neb2;
  g.fillRect(0, 0, c.width, c.height);

  for (let i = 0; i < starCount; i++) {
    const x = 6 + Math.random() * (c.width - 12);
    const y = 6 + Math.random() * (c.height - 12);
    const r = Math.random() * 1.35 + 0.28;
    const a = 0.25 + Math.random() * 0.75;
    g.fillStyle = `rgba(255,255,255,${a})`;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    if (Math.random() < 0.15) {
      g.fillStyle = `rgba(130,225,255,${a * 0.82})`;
      g.beginPath();
      g.arc(x, y, r * 0.65, 0, Math.PI * 2);
      g.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function circlePoints(THREE, r, seg) {
  const pts = [];
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
  }
  return pts;
}

export function init(THREE, canvas, options = {}) {
  if (!canvas || !THREE || typeof THREE.WebGLRenderer === 'undefined') return null;
  if (activeController) activeController.dispose();

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const profile = gpuGovernor.getProfile();

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      stencil: false,
      depth: true,
    });
  } catch (e) {
    console.warn('[bg3d] WebGLRenderer 初始化失败', e);
    return null;
  }

  renderer.setPixelRatio(profile.dpr);
  renderer.setClearColor(0x02060d, 1);

  const scene = new THREE.Scene();
  const BASE_FOV = 55;
  let camW = window.innerWidth;
  let camH = window.innerHeight;
  const camera = new THREE.PerspectiveCamera(BASE_FOV, camW / camH, 1, 4500);

  // 共享柔和圆点精灵纹理（所有发光粒子、光晕共用，显著省显存）
  const softDotTex = makeRadialGlowTexture(THREE, 64, [
    [0.0, 'rgba(255,255,255,1)'],
    [0.32, 'rgba(200,245,255,0.75)'],
    [1.0, 'rgba(0,180,255,0)'],
  ]);
  const warmGlowTex = makeRadialGlowTexture(THREE, 256, [
    [0.0, 'rgba(255,255,240,0.96)'],
    [0.32, 'rgba(255,195,95,0.48)'],
    [0.7, 'rgba(255,120,30,0.12)'],
    [1.0, 'rgba(255,100,20,0)'],
  ]);
  const cyanGlowTex = makeRadialGlowTexture(THREE, 256, [
    [0.0, 'rgba(230,255,255,0.95)'],
    [0.3, 'rgba(0,240,255,0.48)'],
    [0.68, 'rgba(110,80,255,0.16)'],
    [1.0, 'rgba(0,0,0,0)'],
  ]);

  // ================= 全局深空星盒与跃迁星流层 =================
  const starbox = new THREE.Mesh(
    new THREE.BoxGeometry(2000, 2000, 2000),
    new THREE.MeshBasicMaterial({
      map: makeStarboxTexture(THREE, profile.isMobile ? 280 : 460),
      side: THREE.BackSide,
      depthWrite: false,
      transparent: true,
      opacity: 0.92,
    })
  );
  scene.add(starbox);

  // 跃迁星尘粒子（常态缓慢漂浮，跃迁时沿 Z 轴高速穿梭）
  const warpStarCount = Math.max(45, Math.round((profile.isMobile ? 70 : 130) * profile.particleScale));
  const warpGeo = new THREE.BufferGeometry();
  const warpPos = new Float32Array(warpStarCount * 3);
  for (let i = 0; i < warpStarCount; i++) {
    warpPos[i * 3] = (Math.random() - 0.5) * 1100;
    warpPos[i * 3 + 1] = (Math.random() - 0.5) * 750;
    warpPos[i * 3 + 2] = (Math.random() - 0.5) * 900;
  }
  warpGeo.setAttribute('position', new THREE.BufferAttribute(warpPos, 3));
  const warpMat = new THREE.PointsMaterial({
    map: softDotTex,
    color: 0xc8f2ff,
    size: 5.5,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const warpPoints = new THREE.Points(warpGeo, warpMat);
  scene.add(warpPoints);

  // 全局基础光照
  const ambientLight = new THREE.AmbientLight(0x334766, 1.15);
  scene.add(ambientLight);
  const mainPointLight = new THREE.PointLight(0xffe0b0, 210, 0, 1);
  scene.add(mainPointLight);
  const rimLight = new THREE.DirectionalLight(0x7a9cff, 0.48);
  rimLight.position.set(-320, 240, 380);
  scene.add(rimLight);

  // ================= 五大 3D 主题场景构建器 =================
  const sceneEntries = new Map();
  const dummy = new THREE.Object3D();

  // ---------------- 1. 失落遗迹 (Sanctum) ----------------
  function buildSanctumScene() {
    const group = new THREE.Group();

    // 远古八面体能量核心 + 内核发光体 + 线框外骨骼
    const coreGroup = new THREE.Group();
    const outerCoreGeo = new THREE.OctahedronGeometry(36, 0);
    const outerCore = new THREE.Mesh(
      outerCoreGeo,
      new THREE.MeshStandardMaterial({
        color: 0x10384f,
        emissive: 0x00a8cc,
        emissiveIntensity: 0.55,
        roughness: 0.22,
        metalness: 0.78,
        flatShading: true,
      })
    );
    const coreWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(outerCoreGeo),
      new THREE.LineBasicMaterial({ color: 0x66f7ff, transparent: true, opacity: 0.88 })
    );
    coreWire.scale.setScalar(1.06);

    const innerCrystal = new THREE.Mesh(
      new THREE.IcosahedronGeometry(17, 0),
      new THREE.MeshBasicMaterial({ color: 0xffdf8e, wireframe: true })
    );

    const coreHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: cyanGlowTex,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    coreHalo.scale.set(210, 210, 1);

    coreGroup.add(outerCore, coreWire, innerCrystal, coreHalo);
    group.add(coreGroup);

    // 三层反向旋转的 3D 陀螺仪星盘符文环
    const gyroRings = [];
    const ringConfigs = [
      { r: 74, tube: 1.3, color: 0x00f0ff, rx: 0.55, ry: 0.2, sx: 0.48, sy: 0.31 },
      { r: 108, tube: 1.5, color: 0xffcf70, rx: -0.42, ry: 0.65, sx: -0.34, sy: 0.44 },
      { r: 146, tube: 1.2, color: 0x9d7bff, rx: 0.92, ry: -0.3, sx: 0.24, sy: -0.29 },
    ];
    for (const cfg of ringConfigs) {
      const ringHolder = new THREE.Group();
      ringHolder.rotation.set(cfg.rx, cfg.ry, 0);
      const torus = new THREE.Mesh(
        new THREE.TorusGeometry(cfg.r, cfg.tube, 8, 72),
        new THREE.MeshBasicMaterial({
          color: cfg.color,
          transparent: true,
          opacity: 0.72,
        })
      );
      ringHolder.add(torus);

      // 环上镶嵌符文刻度节点（低多边形菱形）
      const ticks = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(circlePoints(THREE, cfg.r + 7, 24)),
        new THREE.LineBasicMaterial({ color: cfg.color, transparent: true, opacity: 0.28 })
      );
      ticks.rotation.x = Math.PI / 2;
      ringHolder.add(ticks);

      group.add(ringHolder);
      gyroRings.push({ holder: ringHolder, sx: cfg.sx, sy: cfg.sy });
    }

    // InstancedMesh 零重力悬浮远古方尖碑群（1 次 DrawCall 渲染全部遗迹石柱！）
    const pillarCount = Math.max(14, Math.round(32 * profile.instanceScale));
    const pillarGeo = new THREE.CylinderGeometry(2.2, 4.2, 34, 6);
    const pillarMat = new THREE.MeshStandardMaterial({
      color: 0x1c2b3d,
      emissive: 0x0b3954,
      emissiveIntensity: 0.42,
      roughness: 0.45,
      metalness: 0.55,
      flatShading: true,
    });
    const pillars = new THREE.InstancedMesh(pillarGeo, pillarMat, pillarCount);
    const pillarMeta = [];
    for (let i = 0; i < pillarCount; i++) {
      const angle = (i / pillarCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.15;
      const dist = 175 + (i % 3) * 38 + Math.random() * 18;
      const yBase = (Math.random() - 0.5) * 95;
      const scale = 0.55 + Math.random() * 0.85;
      pillarMeta.push({
        angle,
        dist,
        yBase,
        scale,
        bobSpeed: 0.7 + Math.random() * 0.9,
        bobPhase: Math.random() * Math.PI * 2,
        tiltX: (Math.random() - 0.5) * 0.35,
        tiltZ: (Math.random() - 0.5) * 0.35,
        orbitSpeed: 0.045 + (i % 2 === 0 ? 0.02 : -0.015),
      });
    }
    group.add(pillars);

    // 底部全息能量祭坛法阵
    const altarRing = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(circlePoints(THREE, 210, 64)),
      new THREE.LineBasicMaterial({ color: 0x00d8ff, transparent: true, opacity: 0.24 })
    );
    altarRing.position.y = -75;
    group.add(altarRing);

    return {
      group,
      lightColor: 0x70f2ff,
      lightIntensity: 230,
      update(dt, t, pulseBoost) {
        const speedMul = 1 + pulseBoost * 3.2;
        outerCore.rotation.y += dt * 0.45 * speedMul;
        outerCore.rotation.x += dt * 0.18 * speedMul;
        coreWire.rotation.y = outerCore.rotation.y;
        coreWire.rotation.x = outerCore.rotation.x;
        innerCrystal.rotation.y -= dt * 0.9 * speedMul;
        innerCrystal.rotation.z += dt * 0.5 * speedMul;

        const breath = 1 + Math.sin(t * 2.0) * 0.08 + pulseBoost * 0.22;
        coreHalo.scale.set(210 * breath, 210 * breath, 1);
        coreGroup.position.y = Math.sin(t * 1.2) * 6;

        for (const r of gyroRings) {
          r.holder.rotation.x += dt * r.sx * speedMul;
          r.holder.rotation.y += dt * r.sy * speedMul;
        }

        for (let i = 0; i < pillarCount; i++) {
          const m = pillarMeta[i];
          m.angle += dt * m.orbitSpeed * (1 + pulseBoost * 1.8);
          const x = Math.cos(m.angle) * m.dist;
          const z = Math.sin(m.angle) * m.dist;
          const y = m.yBase + Math.sin(t * m.bobSpeed + m.bobPhase) * 9;
          dummy.position.set(x, y, z);
          dummy.rotation.set(m.tiltX, -m.angle, m.tiltZ);
          dummy.scale.set(m.scale, m.scale, m.scale);
          dummy.updateMatrix();
          pillars.setMatrixAt(i, dummy.matrix);
        }
        pillars.instanceMatrix.needsUpdate = true;
      },
    };
  }

  // ---------------- 2. 星轨纪元 (Solar Upgraded) ----------------
  function buildSolarScene() {
    const group = new THREE.Group();
    group.rotation.set(0.44, 0, -0.12);

    const sunRadius = 32;
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(sunRadius, 28, 20),
      new THREE.MeshBasicMaterial({ color: 0xffdd94 })
    );
    group.add(sun);

    const sunGlowInner = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: warmGlowTex,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    const sunGlowOuter = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: warmGlowTex,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    sunGlowInner.scale.set(sunRadius * 5, sunRadius * 5, 1);
    sunGlowOuter.scale.set(sunRadius * 10.5, sunRadius * 10.5, 1);
    group.add(sunGlowInner, sunGlowOuter);

    const planets = [];
    function addPlanet({ orbitR, radius, color, bandColor, speed, phase, hasRing }) {
      const pivot = new THREE.Group();
      pivot.rotation.y = phase || 0;

      const ring = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(circlePoints(THREE, orbitR, 96)),
        new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.3 })
      );
      pivot.add(ring);

      const holder = new THREE.Group();
      pivot.add(holder);
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 24, 18),
        new THREE.MeshStandardMaterial({
          map: makePlanetTexture(THREE, color, bandColor),
          roughness: 0.62,
          metalness: 0.14,
        })
      );
      mesh.position.set(orbitR, 0, 0);
      mesh.rotation.z = 0.25;
      holder.add(mesh);

      if (hasRing) {
        const saturnRingGeo = new THREE.RingGeometry(radius * 1.45, radius * 2.55, 48);
        // 调整 UV 使线性渐变沿径向展开
        const posAttr = saturnRingGeo.attributes.position;
        const uvAttr = saturnRingGeo.attributes.uv;
        for (let i = 0; i < posAttr.count; i++) {
          const vx = posAttr.getX(i);
          const vy = posAttr.getY(i);
          const d = Math.hypot(vx, vy);
          const u = (d - radius * 1.45) / (radius * 1.1);
          uvAttr.setXY(i, Math.max(0, Math.min(1, u)), 0.5);
        }
        const saturnRing = new THREE.Mesh(
          saturnRingGeo,
          new THREE.MeshBasicMaterial({
            map: makeRingTexture(THREE),
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
          })
        );
        saturnRing.position.set(orbitR, 0, 0);
        saturnRing.rotation.x = Math.PI * 0.42;
        saturnRing.rotation.y = 0.25;
        holder.add(saturnRing);
      }

      group.add(pivot);
      const entry = { holder, mesh, speed: speed * 60, spin: 0.35 + Math.random() * 0.3 };
      planets.push(entry);
      return entry;
    }

    addPlanet({ orbitR: 58, radius: 6.2, color: '#c8a06a', bandColor: '#8f6f42', speed: 0.0018, phase: 0.6 });
    const earth = addPlanet({ orbitR: 105, radius: 12.5, color: '#3b8ed8', bandColor: '#6fd08c', speed: 0.00105, phase: 2.1 });
    addPlanet({ orbitR: 152, radius: 9.0, color: '#d96f43', bandColor: '#f0b07a', speed: 0.00074, phase: 3.9 });
    addPlanet({ orbitR: 222, radius: 15.5, color: '#e3c088', bandColor: '#b58d58', speed: 0.00042, phase: 5.1, hasRing: true });

    // 地月子系统
    const moonPivot = new THREE.Group();
    moonPivot.position.set(105, 0, 0);
    const moonOrbit = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(circlePoints(THREE, 23, 40)),
      new THREE.LineBasicMaterial({ color: 0x9fb4c8, transparent: true, opacity: 0.28 })
    );
    const moonMesh = new THREE.Mesh(
      new THREE.SphereGeometry(4, 14, 10),
      new THREE.MeshStandardMaterial({ color: 0xc2ccd6, roughness: 0.85 })
    );
    moonMesh.position.set(23, 0, 0);
    moonPivot.add(moonOrbit, moonMesh);
    earth.holder.add(moonPivot);

    // InstancedMesh 小行星晶石带（位于火星与土星之间，1 次 DrawCall 渲染）
    const astCount = Math.max(45, Math.round(140 * profile.instanceScale));
    const astMesh = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1.9, 0),
      new THREE.MeshStandardMaterial({ color: 0x8ea4bd, roughness: 0.7, metalness: 0.25, flatShading: true }),
      astCount
    );
    const astData = [];
    for (let i = 0; i < astCount; i++) {
      const a = (i / astCount) * Math.PI * 2 + Math.random() * 0.2;
      const r = 178 + (Math.random() - 0.5) * 22;
      const y = (Math.random() - 0.5) * 10;
      const s = 0.5 + Math.random() * 1.15;
      dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
      dummy.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      dummy.scale.set(s, s * 0.75, s);
      dummy.updateMatrix();
      astMesh.setMatrixAt(i, dummy.matrix);
      astData.push({ a, r, y, s });
    }
    const beltGroup = new THREE.Group();
    beltGroup.add(astMesh);
    group.add(beltGroup);

    return {
      group,
      lightColor: 0xffe0b0,
      lightIntensity: 210,
      update(dt, t, pulseBoost) {
        const mul = 1 + pulseBoost * 3.0;
        for (const p of planets) {
          p.holder.rotation.y += dt * p.speed * mul;
          p.mesh.rotation.y += dt * p.spin;
        }
        moonPivot.rotation.y += dt * 0.65 * mul;
        beltGroup.rotation.y += dt * 0.035 * mul;

        const p1 = 1 + Math.sin(t * 1.7) * 0.07 + pulseBoost * 0.18;
        const p2 = 1 + Math.sin(t * 1.7 + 0.8) * 0.12 + pulseBoost * 0.25;
        sunGlowInner.scale.set(sunRadius * 5 * p1, sunRadius * 5 * p1, 1);
        sunGlowOuter.scale.set(sunRadius * 10.5 * p2, sunRadius * 10.5 * p2, 1);
      },
    };
  }

  // ---------------- 3. 量子星云 (Spiral Galaxy) ----------------
  function buildGalaxyScene() {
    const group = new THREE.Group();
    group.rotation.set(0.56, 0, -0.18);

    const starCount = Math.max(700, Math.round(2200 * profile.particleScale));
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(starCount * 3);
    const col = new Float32Array(starCount * 3);

    const cCore = new THREE.Color(0xffe7a8);
    const cMid = new THREE.Color(0x00e5ff);
    const cOuter = new THREE.Color(0x9b5cff);
    const tmpColor = new THREE.Color();

    const ARMS = 3;
    const MAX_R = 250;
    for (let i = 0; i < starCount; i++) {
      const ratio = Math.pow(Math.random(), 1.45);
      const r = 14 + ratio * MAX_R;
      const armAngle = ((i % ARMS) / ARMS) * Math.PI * 2;
      const spinAngle = r * 0.026;
      const spread = (0.18 + ratio * 0.65) * 26;
      const rx = (Math.random() - 0.5) * spread;
      const ry = (Math.random() - 0.5) * (18 * (1 - ratio * 0.65));
      const rz = (Math.random() - 0.5) * spread;

      const a = armAngle + spinAngle;
      pos[i * 3] = Math.cos(a) * r + rx;
      pos[i * 3 + 1] = ry;
      pos[i * 3 + 2] = Math.sin(a) * r + rz;

      if (ratio < 0.35) {
        tmpColor.copy(cCore).lerp(cMid, ratio / 0.35);
      } else {
        tmpColor.copy(cMid).lerp(cOuter, (ratio - 0.35) / 0.65);
      }
      col[i * 3] = tmpColor.r;
      col[i * 3 + 1] = tmpColor.g;
      col[i * 3 + 2] = tmpColor.b;
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));

    const galaxyPoints = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        map: softDotTex,
        size: 6.2,
        vertexColors: true,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    group.add(galaxyPoints);

    // 中心黑洞视界球体 + 吸积盘光环 + 相对论极轴喷流
    const blackHole = new THREE.Mesh(
      new THREE.SphereGeometry(15, 24, 18),
      new THREE.MeshBasicMaterial({ color: 0x020205 })
    );
    const accretionRing = new THREE.Mesh(
      new THREE.TorusGeometry(24, 2.2, 10, 64),
      new THREE.MeshBasicMaterial({ color: 0xffcf75, transparent: true, opacity: 0.88 })
    );
    accretionRing.rotation.x = Math.PI / 2;

    const coreGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: warmGlowTex,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    coreGlow.scale.set(170, 170, 1);

    const jetTop = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: cyanGlowTex,
        transparent: true,
        opacity: 0.52,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    jetTop.scale.set(36, 220, 1);
    jetTop.position.y = 65;

    const jetBottom = jetTop.clone();
    jetBottom.position.y = -65;

    group.add(blackHole, accretionRing, coreGlow, jetTop, jetBottom);

    return {
      group,
      lightColor: 0x99d8ff,
      lightIntensity: 180,
      update(dt, t, pulseBoost) {
        const mul = 1 + pulseBoost * 3.5;
        galaxyPoints.rotation.y += dt * 0.085 * mul;
        accretionRing.rotation.z -= dt * 0.8 * mul;
        const pulse = 1 + Math.sin(t * 2.4) * 0.09 + pulseBoost * 0.25;
        coreGlow.scale.set(170 * pulse, 170 * pulse, 1);
        jetTop.scale.set(34 * pulse, 220 * (1 + pulseBoost * 0.35), 1);
        jetBottom.scale.copy(jetTop.scale);
      },
    };
  }

  // ---------------- 4. 赛博矩阵 (Cyber Horizon Grid) ----------------
  function buildCyberScene() {
    const group = new THREE.Group();

    // 程序化峡谷霓虹地形线框网格
    const SEG_X = profile.tier === 'eco' ? 26 : 38;
    const SEG_Z = profile.tier === 'eco' ? 24 : 34;
    const planeGeo = new THREE.PlaneGeometry(760, 680, SEG_X, SEG_Z);
    planeGeo.rotateX(-Math.PI / 2);

    const posAttr = planeGeo.attributes.position;
    const baseXZ = new Float32Array(posAttr.count * 2);
    for (let i = 0; i < posAttr.count; i++) {
      baseXZ[i * 2] = posAttr.getX(i);
      baseXZ[i * 2 + 1] = posAttr.getZ(i);
    }

    const terrain = new THREE.Mesh(
      planeGeo,
      new THREE.MeshBasicMaterial({
        color: 0x00e5ff,
        wireframe: true,
        transparent: true,
        opacity: 0.34,
      })
    );
    terrain.position.set(0, -88, -40);
    group.add(terrain);

    // 远景赛博落日圆盘 + 光晕
    const cyberSunGroup = new THREE.Group();
    cyberSunGroup.position.set(0, 48, -280);
    const cyberSun = new THREE.Mesh(
      new THREE.CircleGeometry(78, 48),
      new THREE.MeshBasicMaterial({ color: 0xff4da6, transparent: true, opacity: 0.82 })
    );
    const sunHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: warmGlowTex,
        color: 0xff55cc,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    sunHalo.scale.set(360, 360, 1);
    cyberSunGroup.add(cyberSun, sunHalo);

    // 落日横向切割条纹，塑造经典 Synthwave 视觉而无需片元着色器
    for (let i = 0; i < 5; i++) {
      const bar = new THREE.Mesh(
        new THREE.PlaneGeometry(165, 4 + i * 1.6),
        new THREE.MeshBasicMaterial({ color: 0x04020c })
      );
      bar.position.set(0, -14 - i * 12, 1);
      cyberSunGroup.add(bar);
    }
    group.add(cyberSunGroup);

    // 悬浮全息数据立方阵列（InstancedMesh 1 次 DrawCall）
    const cubeCount = Math.max(12, Math.round(26 * profile.instanceScale));
    const cubes = new THREE.InstancedMesh(
      new THREE.BoxGeometry(10, 10, 10),
      new THREE.MeshStandardMaterial({
        color: 0x160a33,
        emissive: 0x9d4edd,
        emissiveIntensity: 0.65,
        roughness: 0.25,
        metalness: 0.8,
      }),
      cubeCount
    );
    const cubeMeta = [];
    for (let i = 0; i < cubeCount; i++) {
      cubeMeta.push({
        x: (Math.random() < 0.5 ? -1 : 1) * (95 + Math.random() * 190),
        y: -25 + Math.random() * 145,
        z: -240 + Math.random() * 340,
        s: 0.55 + Math.random() * 1.1,
        speed: 24 + Math.random() * 32,
        rot: Math.random() * Math.PI,
      });
    }
    group.add(cubes);

    let scrollOffset = 0;
    return {
      group,
      lightColor: 0xff66d9,
      lightIntensity: 200,
      update(dt, t, pulseBoost) {
        const mul = 1 + pulseBoost * 3.0;
        scrollOffset += dt * 52 * mul;

        // 顶点波浪地形（仅数百顶点，CPU 计算耗时 < 0.05ms）
        for (let i = 0; i < posAttr.count; i++) {
          const x = baseXZ[i * 2];
          const z = baseXZ[i * 2 + 1] + scrollOffset;
          // 中央留出平坦航道，两侧隆起霓虹山脉
          const valley = Math.min(1, Math.pow(Math.abs(x) / 145, 1.8));
          const wave = (Math.sin(x * 0.025 + t * 0.8) + Math.cos(z * 0.028)) * 28 * valley;
          posAttr.setY(i, wave);
        }
        posAttr.needsUpdate = true;

        for (let i = 0; i < cubeCount; i++) {
          const c = cubeMeta[i];
          c.z += dt * c.speed * mul;
          if (c.z > 130) c.z = -260;
          c.rot += dt * 0.8;
          dummy.position.set(c.x, c.y + Math.sin(t * 1.5 + i) * 6, c.z);
          dummy.rotation.set(c.rot, c.rot * 0.7, 0);
          dummy.scale.setScalar(c.s);
          dummy.updateMatrix();
          cubes.setMatrixAt(i, dummy.matrix);
        }
        cubes.instanceMatrix.needsUpdate = true;
      },
    };
  }

  // ---------------- 5. 深海灵境 (Abyssal Bioluminescence) ----------------
  function buildAbyssScene() {
    const group = new THREE.Group();

    // 中央发光灵境水母/能量晶核
    const coreCrystal = new THREE.Mesh(
      new THREE.IcosahedronGeometry(28, 1),
      new THREE.MeshStandardMaterial({
        color: 0x053b48,
        emissive: 0x00ffc8,
        emissiveIntensity: 0.48,
        roughness: 0.18,
        metalness: 0.4,
        wireframe: false,
        flatShading: true,
      })
    );
    const crystalShell = new THREE.Mesh(
      new THREE.IcosahedronGeometry(35, 1),
      new THREE.MeshBasicMaterial({
        color: 0x48ffe0,
        wireframe: true,
        transparent: true,
        opacity: 0.35,
      })
    );
    const abyssGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: cyanGlowTex,
        color: 0x22ffd5,
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    abyssGlow.scale.set(240, 240, 1);
    group.add(coreCrystal, crystalShell, abyssGlow);

    // 环绕生物荧光棱柱晶簇（InstancedMesh）
    const shardCount = Math.max(18, Math.round(42 * profile.instanceScale));
    const shards = new THREE.InstancedMesh(
      new THREE.OctahedronGeometry(7, 0),
      new THREE.MeshStandardMaterial({
        color: 0x0b4f6c,
        emissive: 0x00d9c0,
        emissiveIntensity: 0.55,
        roughness: 0.2,
        metalness: 0.5,
        flatShading: true,
      }),
      shardCount
    );
    const shardMeta = [];
    for (let i = 0; i < shardCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const radius = 85 + Math.random() * 145;
      shardMeta.push({
        theta,
        phi,
        radius,
        sy: 1.2 + Math.random() * 1.8,
        sx: 0.5 + Math.random() * 0.7,
        phase: Math.random() * Math.PI * 2,
      });
    }
    group.add(shards);

    // 上浮荧光孢子流
    const sporeCount = Math.max(50, Math.round(140 * profile.particleScale));
    const sporeGeo = new THREE.BufferGeometry();
    const sporePos = new Float32Array(sporeCount * 3);
    for (let i = 0; i < sporeCount; i++) {
      sporePos[i * 3] = (Math.random() - 0.5) * 460;
      sporePos[i * 3 + 1] = (Math.random() - 0.5) * 360;
      sporePos[i * 3 + 2] = (Math.random() - 0.5) * 360;
    }
    sporeGeo.setAttribute('position', new THREE.BufferAttribute(sporePos, 3));
    const spores = new THREE.Points(
      sporeGeo,
      new THREE.PointsMaterial({
        map: softDotTex,
        color: 0x66ffe8,
        size: 7.5,
        transparent: true,
        opacity: 0.78,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    group.add(spores);

    return {
      group,
      lightColor: 0x33ffd8,
      lightIntensity: 205,
      update(dt, t, pulseBoost) {
        const mul = 1 + pulseBoost * 2.6;
        coreCrystal.rotation.y += dt * 0.22 * mul;
        coreCrystal.rotation.z = Math.sin(t * 0.6) * 0.15;
        crystalShell.rotation.y -= dt * 0.15 * mul;
        const s = 1 + Math.sin(t * 1.4) * 0.06 + pulseBoost * 0.18;
        crystalShell.scale.setScalar(s);
        abyssGlow.scale.set(240 * s, 240 * s, 1);

        for (let i = 0; i < shardCount; i++) {
          const m = shardMeta[i];
          m.theta += dt * 0.08 * mul;
          const r = m.radius + Math.sin(t * 1.1 + m.phase) * 10;
          const x = r * Math.sin(m.phi) * Math.cos(m.theta);
          const y = r * Math.cos(m.phi) + Math.cos(t * 0.9 + m.phase) * 8;
          const z = r * Math.sin(m.phi) * Math.sin(m.theta);
          dummy.position.set(x, y, z);
          dummy.lookAt(0, 0, 0);
          dummy.scale.set(m.sx, m.sy, m.sx);
          dummy.updateMatrix();
          shards.setMatrixAt(i, dummy.matrix);
        }
        shards.instanceMatrix.needsUpdate = true;

        for (let i = 0; i < sporeCount; i++) {
          sporePos[i * 3 + 1] += dt * (11 + (i % 5) * 2.5) * mul;
          sporePos[i * 3] += Math.sin(t * 0.8 + i) * dt * 4;
          if (sporePos[i * 3 + 1] > 180) sporePos[i * 3 + 1] = -180;
        }
        sporeGeo.attributes.position.needsUpdate = true;
      },
    };
  }

  // 注册全部 5 个主题场景（非活跃场景 group.visible = false，零额外 DrawCall）
  const builders = {
    sanctum: buildSanctumScene,
    solar: buildSolarScene,
    galaxy: buildGalaxyScene,
    cyber: buildCyberScene,
    abyss: buildAbyssScene,
  };

  for (const meta of SCENE_CATALOG) {
    const built = builders[meta.id]();
    built.meta = meta;
    built.group.visible = false;
    scene.add(built.group);
    sceneEntries.set(meta.id, built);
  }

  // 读取记忆场景，默认启动契合主题的“失落遗迹”
  let currentSceneId = options.initialScene || 'sanctum';
  try {
    const savedScene = localStorage.getItem('board_scene_id_v1');
    if (savedScene && sceneEntries.has(savedScene)) {
      currentSceneId = savedScene;
    }
  } catch {
    // 忽略读取异常
  }

  let activeEntry = sceneEntries.get(currentSceneId);
  activeEntry.group.visible = true;
  renderer.setClearColor(activeEntry.meta.clearColor, 1);
  mainPointLight.color.setHex(activeEntry.lightColor);
  mainPointLight.intensity = activeEntry.lightIntensity;

  // ================= 星际跃迁过渡状态机 =================
  let transition = null; // { targetId, progress, duration, switched }
  let pulseBoost = 0;

  function setScene(targetId) {
    if (!sceneEntries.has(targetId)) return currentSceneId;
    if (targetId === currentSceneId && !transition) return currentSceneId;

    gpuGovernor.touchActivity();
    try {
      localStorage.setItem('board_scene_id_v1', targetId);
    } catch {
      // ignore
    }

    if (reducedMotion) {
      activeEntry.group.visible = false;
      activeEntry.group.scale.setScalar(1);
      currentSceneId = targetId;
      activeEntry = sceneEntries.get(targetId);
      activeEntry.group.visible = true;
      activeEntry.group.scale.setScalar(1);
      renderer.setClearColor(activeEntry.meta.clearColor, 1);
      mainPointLight.color.setHex(activeEntry.lightColor);
      mainPointLight.intensity = activeEntry.lightIntensity;
      return currentSceneId;
    }

    transition = {
      targetId,
      progress: 0,
      duration: 0.86,
      switched: false,
    };
    return targetId;
  }

  function nextScene() {
    const idx = SCENE_CATALOG.findIndex((s) => s.id === currentSceneId);
    const next = SCENE_CATALOG[(idx + 1) % SCENE_CATALOG.length];
    return setScene(next.id);
  }

  function triggerPulse(strength = 0.75) {
    gpuGovernor.touchActivity();
    pulseBoost = Math.min(1.3, pulseBoost + strength);
  }

  // ================= 相机距离与自由轨道观测控制 =================
  const NEED_R = 265;
  function idealCamDist() {
    const tanF = Math.tan((BASE_FOV / 2) * Math.PI / 180);
    const aspect = camW / camH;
    const distForWidth = NEED_R / (tanF * Math.max(aspect, 0.36));
    const distForHeight = NEED_R / tanF;
    return Math.max(distForWidth, distForHeight, 490);
  }

  let baseCamDist = idealCamDist();
  let zoomFactor = 1.0;
  let zenInteractive = false;

  let mouseX = 0;
  let mouseY = 0;
  let yaw = 0;
  let pitch = 0.16;
  let orbitYawOffset = 0;
  let orbitPitchOffset = 0;
  let isDraggingOrbit = false;
  let lastDragX = 0;
  let lastDragY = 0;

  function onPointerMove(e) {
    mouseX = (e.clientX / window.innerWidth - 0.5) * 2;
    mouseY = -(e.clientY / window.innerHeight - 0.5) * 2;
    if (isDraggingOrbit) {
      const dx = e.clientX - lastDragX;
      const dy = e.clientY - lastDragY;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
      orbitYawOffset -= dx * 0.0065;
      orbitPitchOffset = Math.max(-0.95, Math.min(0.95, orbitPitchOffset + dy * 0.0055));
    }
  }

  function onPointerDown(e) {
    if (!zenInteractive) return;
    // 仅在点击空白画布或观测区域时启动拖拽旋转，不拦截按钮点击
    if (e.target.closest('button, input, select, textarea, a, .card')) return;
    isDraggingOrbit = true;
    lastDragX = e.clientX;
    lastDragY = e.clientY;
  }

  function onPointerUp() {
    isDraggingOrbit = false;
  }

  function onWheel(e) {
    if (!zenInteractive) return;
    if (e.target.closest('.card')) return;
    zoomFactor = Math.max(0.52, Math.min(1.75, zoomFactor + e.deltaY * 0.00075));
  }

  function onPointerLeave() {
    mouseX = 0;
    mouseY = 0;
    isDraggingOrbit = false;
  }

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  window.addEventListener('pointerdown', onPointerDown, { passive: true });
  window.addEventListener('pointerup', onPointerUp, { passive: true });
  window.addEventListener('wheel', onWheel, { passive: true });
  document.addEventListener('pointerleave', onPointerLeave);

  function setZenInteractive(enabled) {
    zenInteractive = !!enabled;
    canvas.style.pointerEvents = zenInteractive ? 'auto' : 'none';
    if (!zenInteractive) {
      isDraggingOrbit = false;
      zoomFactor = 1.0;
      orbitYawOffset = 0;
      orbitPitchOffset = 0;
    }
  }

  function repositionCamera(currentDist) {
    const cy = Math.cos(pitch);
    camera.position.set(
      Math.sin(yaw) * cy * currentDist,
      Math.sin(pitch) * currentDist,
      Math.cos(yaw) * cy * currentDist
    );
    camera.lookAt(0, 0, 0);
  }

  function resize() {
    camW = window.innerWidth;
    camH = window.innerHeight;
    camera.aspect = camW / camH;
    const curProfile = gpuGovernor.getProfile();
    renderer.setPixelRatio(curProfile.dpr);
    renderer.setSize(camW, camH, false);
    baseCamDist = idealCamDist();
    starbox.scale.setScalar(Math.max(1, (baseCamDist * 1.8) / 1000));
    camera.updateProjectionMatrix();
  }

  window.addEventListener('resize', resize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
  resize();

  const offGovChange = gpuGovernor.onChange((newProfile) => {
    if (newProfile.tier !== '2d') {
      renderer.setPixelRatio(newProfile.dpr);
      renderer.setSize(camW, camH, false);
    }
  });

  // ================= 主渲染循环（受 GPU 调度器智能限帧） =================
  const clock = new THREE.Clock();
  const clearColorTmp = new THREE.Color();
  const targetColorTmp = new THREE.Color();
  let rafId = 0;
  let lastRenderTs = 0;
  let running = document.visibilityState === 'visible';

  function animate(ts) {
    if (!running) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(animate);

    const forceHighRate = !!transition || isDraggingOrbit || pulseBoost > 0.08;
    const minInterval = gpuGovernor.getTargetFrameIntervalMs(ts, forceHighRate);
    if (lastRenderTs && ts - lastRenderTs < minInterval) {
      return;
    }
    lastRenderTs = ts;
    gpuGovernor.recordFrame(ts);

    const dt = Math.min(clock.getDelta(), 0.09);
    const t = clock.getElapsedTime();

    // 脉冲衰减
    if (pulseBoost > 0) {
      pulseBoost = Math.max(0, pulseBoost - dt * 1.45);
    }

    // 星际跃迁状态演进
    let warpIntensity = 0;
    if (transition) {
      transition.progress += dt / transition.duration;
      const p = Math.min(1, transition.progress);
      // 钟形曲线：中点达到跃迁峰值
      warpIntensity = Math.sin(p * Math.PI);
      camera.fov = BASE_FOV + warpIntensity * 32;
      camera.updateProjectionMatrix();

      if (p < 0.5) {
        const shrink = Math.max(0.06, 1 - (p / 0.5) * 0.92);
        activeEntry.group.scale.setScalar(shrink);
      } else {
        if (!transition.switched) {
          transition.switched = true;
          activeEntry.group.visible = false;
          activeEntry.group.scale.setScalar(1);

          currentSceneId = transition.targetId;
          activeEntry = sceneEntries.get(currentSceneId);
          activeEntry.group.visible = true;
          mainPointLight.color.setHex(activeEntry.lightColor);
          mainPointLight.intensity = activeEntry.lightIntensity;
        }
        const growP = (p - 0.5) / 0.5;
        const eased = 1 - Math.pow(1 - growP, 3);
        activeEntry.group.scale.setScalar(Math.max(0.06, eased));

        clearColorTmp.setHex(renderer.getClearColor(clearColorTmp).getHex());
        targetColorTmp.setHex(activeEntry.meta.clearColor);
        clearColorTmp.lerp(targetColorTmp, 0.25);
        renderer.setClearColor(clearColorTmp, 1);
      }

      if (p >= 1) {
        activeEntry.group.scale.setScalar(1);
        camera.fov = BASE_FOV;
        camera.updateProjectionMatrix();
        renderer.setClearColor(activeEntry.meta.clearColor, 1);
        transition = null;
      }
    }

    // 星盒与跃迁星尘粒子更新
    if (!reducedMotion) {
      starbox.rotation.y += dt * 0.0045;
      starbox.rotation.x += dt * 0.0012;

      const zSpeed = 24 + warpIntensity * 950 + pulseBoost * 180;
      for (let i = 0; i < warpStarCount; i++) {
        warpPos[i * 3 + 2] += dt * zSpeed;
        if (warpPos[i * 3 + 2] > 450) {
          warpPos[i * 3 + 2] = -450;
          warpPos[i * 3] = (Math.random() - 0.5) * 1100;
          warpPos[i * 3 + 1] = (Math.random() - 0.5) * 750;
        }
      }
      warpGeo.attributes.position.needsUpdate = true;
      warpMat.size = 5.5 + warpIntensity * 6.5;
    }

    // 更新当前活跃的 3D 主题场景
    activeEntry.update(dt, t, pulseBoost + warpIntensity * 0.8);

    // 相机球面平滑追踪
    const autoYaw = reducedMotion ? 0 : Math.sin(t * 0.12) * 0.13;
    const autoPitch = reducedMotion ? 0 : Math.cos(t * 0.09) * 0.05;
    const targetYaw = autoYaw + mouseX * (zenInteractive ? 0.15 : 0.36) + orbitYawOffset;
    const targetPitch = Math.max(
      -1.15,
      Math.min(1.15, 0.16 + autoPitch + mouseY * (zenInteractive ? 0.1 : 0.22) + orbitPitchOffset)
    );
    const lerp = 1 - Math.exp(-3.2 * dt);
    yaw += (targetYaw - yaw) * lerp;
    pitch += (targetPitch - pitch) * lerp;

    const currentDist = baseCamDist * zoomFactor * (1 - warpIntensity * 0.12);
    repositionCamera(currentDist);

    renderer.render(scene, camera);
  }

  function onVisibility() {
    if (document.visibilityState === 'visible') {
      if (!running) {
        running = true;
        lastRenderTs = 0;
        clock.getDelta();
        rafId = requestAnimationFrame(animate);
      }
    } else {
      running = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }
  }
  document.addEventListener('visibilitychange', onVisibility);

  if (running) {
    rafId = requestAnimationFrame(animate);
  } else {
    renderer.render(scene, camera);
  }

  function dispose() {
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    offGovChange();
    window.removeEventListener('resize', resize);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('wheel', onWheel);
    document.removeEventListener('pointerleave', onPointerLeave);
    document.removeEventListener('visibilitychange', onVisibility);
    canvas.style.pointerEvents = 'none';

    const disposedTextures = new Set();
    scene.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      for (const m of mats) {
        if (m.map && !disposedTextures.has(m.map)) {
          disposedTextures.add(m.map);
          m.map.dispose();
        }
        m.dispose();
      }
    });
    renderer.dispose();
    if (activeController && activeController.dispose === dispose) {
      activeController = null;
    }
  }

  const controller = {
    dispose,
    setScene,
    nextScene,
    triggerPulse,
    setZenInteractive,
    getCurrentSceneId: () => (transition ? transition.targetId : currentSceneId),
    getScenes: () => SCENE_CATALOG,
  };

  // 向后兼容原调用方式（既可作函数调用 stop()，也挂载了丰富控制方法）
  const callableStop = () => dispose();
  Object.assign(callableStop, controller);
  activeController = callableStop;
  return callableStop;
}

export function getController() {
  return activeController;
}

export function hasActive() {
  return !!activeController;
}
