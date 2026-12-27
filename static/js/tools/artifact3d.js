// 3D 奇物全息沙盒：支持四大失落文明神圣几何（梅尔卡巴、超维环面结、戴森球核、量子晶格）360° 拖拽检视、解构爆炸展开与光谱调色

import { mountWidget3D } from '../widgetRenderer.js?v=3d3';

const ARTIFACTS = [
  { id: 'merkaba', label: '梅尔卡巴' },
  { id: 'knot',    label: '超维环结' },
  { id: 'dyson',   label: '戴森核心' },
  { id: 'lattice', label: '量子晶格' },
];

export async function init() {
  const el = document.createElement('div');
  el.className = 'app3d-widget artifact-widget';
  el.innerHTML = `
    <div class="app3d-toolbar">
      <div class="app3d-seg" role="group" aria-label="切换 3D 奇物">
        ${ARTIFACTS.map((a, i) => `<button type="button" class="seg-btn${i === 0 ? ' active' : ''}" data-art="${a.id}">${a.label}</button>`).join('')}
      </div>
      <button type="button" id="artWireBtn" class="app3d-action-btn" aria-pressed="false">全息线框</button>
    </div>
    <div id="artStage" class="widget-3d-stage" title="按住拖拽 360° 旋转检视"></div>
    <div class="art-controls">
      <label class="art-slider-lbl">
        <span>解构展开</span>
        <input id="artExplode" type="range" min="0" max="100" value="18" />
      </label>
      <label class="art-slider-lbl">
        <span>能量光谱</span>
        <input id="artHue" type="range" min="0" max="360" value="190" />
      </label>
    </div>
  `;

  const stageEl = el.querySelector('#artStage');
  const wireBtn = el.querySelector('#artWireBtn');
  const explodeInput = el.querySelector('#artExplode');
  const hueInput = el.querySelector('#artHue');
  const artBtns = el.querySelectorAll('[data-art]');

  let currentArtId = 'merkaba';
  let wireframeMode = false;
  let explodeRatio = 0.18;
  let hueDeg = 190;
  let session3D = null;
  let rebuildArtifactFn = null;
  let updateColorFn = null;

  artBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      currentArtId = btn.dataset.art;
      artBtns.forEach((b) => b.classList.toggle('active', b === btn));
      if (rebuildArtifactFn) rebuildArtifactFn();
    });
  });

  wireBtn.addEventListener('click', () => {
    wireframeMode = !wireframeMode;
    wireBtn.classList.toggle('active', wireframeMode);
    wireBtn.setAttribute('aria-pressed', String(wireframeMode));
    if (rebuildArtifactFn) rebuildArtifactFn();
  });

  explodeInput.addEventListener('input', () => {
    explodeRatio = Number(explodeInput.value) / 100;
  });

  hueInput.addEventListener('input', () => {
    hueDeg = Number(hueInput.value);
    if (updateColorFn) updateColorFn();
  });

  async function mountStage() {
    if (session3D) return;
    session3D = await mountWidget3D(stageEl, ({ THREE, canvas }) => {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(44, 1, 1, 600);
      camera.position.set(0, 12, 145);
      camera.lookAt(0, 0, 0);

      scene.add(new THREE.AmbientLight(0x455a75, 1.35));
      const pLight = new THREE.PointLight(0xffffff, 260, 0, 1);
      pLight.position.set(65, 75, 95);
      scene.add(pLight);

      const root = new THREE.Group();
      scene.add(root);

      let parts = []; // { obj, dir: Vector3, maxDist: number, spin?: number }
      const mainColor = new THREE.Color();
      const emissiveColor = new THREE.Color();

      function syncColors() {
        mainColor.setHSL(hueDeg / 360, 0.82, 0.28);
        emissiveColor.setHSL(hueDeg / 360, 0.95, 0.55);
        root.traverse((child) => {
          if (child.isMesh && child.material) {
            if (child.material.color) child.material.color.copy(wireframeMode ? emissiveColor : mainColor);
            if (child.material.emissive) child.material.emissive.copy(emissiveColor);
          } else if (child.isLineSegments && child.material) {
            child.material.color.copy(emissiveColor);
          }
        });
      }

      function makeMaterial() {
        if (wireframeMode) {
          return new THREE.MeshBasicMaterial({
            color: emissiveColor,
            wireframe: true,
            transparent: true,
            opacity: 0.85,
          });
        }
        return new THREE.MeshStandardMaterial({
          color: mainColor,
          emissive: emissiveColor,
          emissiveIntensity: 0.42,
          roughness: 0.22,
          metalness: 0.76,
          flatShading: true,
        });
      }

      function clearRoot() {
        while (root.children.length) {
          const c = root.children[0];
          c.traverse((n) => {
            if (n.geometry) n.geometry.dispose();
            if (n.material) n.material.dispose();
          });
          root.remove(c);
        }
        parts = [];
      }

      function buildCurrentArtifact() {
        clearRoot();
        syncColors();

        if (currentArtId === 'merkaba') {
          // 对偶正四面体（梅尔卡巴）+ 八向能量碎片
          const t1 = new THREE.Mesh(new THREE.TetrahedronGeometry(32, 0), makeMaterial());
          const t2 = new THREE.Mesh(new THREE.TetrahedronGeometry(32, 0), makeMaterial());
          t2.rotation.x = Math.PI;
          t2.rotation.y = Math.PI / 4;
          root.add(t1, t2);
          parts.push(
            { obj: t1, dir: new THREE.Vector3(0, 1, 0), maxDist: 16 },
            { obj: t2, dir: new THREE.Vector3(0, -1, 0), maxDist: 16 }
          );

          for (let i = 0; i < 8; i++) {
            const sx = i & 1 ? 1 : -1;
            const sy = i & 2 ? 1 : -1;
            const sz = i & 4 ? 1 : -1;
            const dir = new THREE.Vector3(sx, sy, sz).normalize();
            const sat = new THREE.Mesh(new THREE.OctahedronGeometry(5.5, 0), makeMaterial());
            root.add(sat);
            parts.push({ obj: sat, dir, baseDist: 24, maxDist: 30 });
          }
        } else if (currentArtId === 'knot') {
          const knot = new THREE.Mesh(
            new THREE.TorusKnotGeometry(21, 5.5, 96, 14, 2, 3),
            makeMaterial()
          );
          root.add(knot);
          parts.push({ obj: knot, dir: new THREE.Vector3(0, 0, 0), maxDist: 0 });

          for (let i = 0; i < 3; i++) {
            const ring = new THREE.Mesh(
              new THREE.TorusGeometry(38 + i * 7, 1.1, 8, 56),
              makeMaterial()
            );
            ring.rotation.set(i * 0.9, i * 0.6, 0);
            root.add(ring);
            parts.push({
              obj: ring,
              dir: new THREE.Vector3(0, 0, 0),
              maxDist: 0,
              scaleBoost: 0.45 + i * 0.15,
              spinAxis: i,
            });
          }
        } else if (currentArtId === 'dyson') {
          const core = new THREE.Mesh(new THREE.IcosahedronGeometry(16, 1), makeMaterial());
          root.add(core);
          parts.push({ obj: core, dir: new THREE.Vector3(0, 0, 0), maxDist: 0 });

          // 12 块环绕戴森集能板
          for (let i = 0; i < 12; i++) {
            const phi = Math.acos(1 - (2 * (i + 0.5)) / 12);
            const theta = Math.PI * (1 + Math.sqrt(5)) * i;
            const dir = new THREE.Vector3(
              Math.sin(phi) * Math.cos(theta),
              Math.cos(phi),
              Math.sin(phi) * Math.sin(theta)
            ).normalize();
            const panel = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.5, 2.2, 6), makeMaterial());
            panel.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
            root.add(panel);
            parts.push({ obj: panel, dir, baseDist: 25, maxDist: 28 });
          }
        } else if (currentArtId === 'lattice') {
          // 3x3x3 悬浮量子魔方晶格
          const step = 13;
          for (let x = -1; x <= 1; x++) {
            for (let y = -1; y <= 1; y++) {
              for (let z = -1; z <= 1; z++) {
                const cube = new THREE.Mesh(new THREE.BoxGeometry(8.5, 8.5, 8.5), makeMaterial());
                const basePos = new THREE.Vector3(x * step, y * step, z * step);
                const dir = basePos.length() > 0.01 ? basePos.clone().normalize() : new THREE.Vector3();
                root.add(cube);
                parts.push({ obj: cube, basePos, dir, maxDist: 24 });
              }
            }
          }
        }
        syncColors();
      }

      rebuildArtifactFn = buildCurrentArtifact;
      updateColorFn = syncColors;
      buildCurrentArtifact();

      let dragging = false;
      let prevX = 0;
      let prevY = 0;
      const onDown = (e) => {
        dragging = true;
        prevX = e.clientX;
        prevY = e.clientY;
      };
      const onMove = (e) => {
        if (!dragging) return;
        root.rotation.y += (e.clientX - prevX) * 0.01;
        root.rotation.x += (e.clientY - prevY) * 0.01;
        prevX = e.clientX;
        prevY = e.clientY;
      };
      const onUp = () => {
        dragging = false;
      };

      canvas.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp, { passive: true });

      return {
        scene,
        camera,
        isBusy: () => dragging,
        update(dt, t) {
          if (!dragging) {
            root.rotation.y += dt * 0.45;
            root.rotation.x = Math.sin(t * 0.5) * 0.22;
          }

          for (const p of parts) {
            if (p.basePos) {
              p.obj.position.copy(p.basePos).addScaledVector(p.dir, explodeRatio * p.maxDist);
            } else {
              const d = (p.baseDist || 0) + explodeRatio * p.maxDist;
              p.obj.position.copy(p.dir).multiplyScalar(d);
            }
            if (p.scaleBoost) {
              p.obj.scale.setScalar(1 + explodeRatio * p.scaleBoost);
              p.obj.rotation.z += dt * (0.4 + p.spinAxis * 0.2);
            }
          }
        },
        dispose() {
          canvas.removeEventListener('pointerdown', onDown);
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          rebuildArtifactFn = null;
          updateColorFn = null;
        },
      };
    });

    stageEl.hidden = !session3D;
  }

  el.onToolShow = () => mountStage();
  el.onToolHide = () => {
    if (session3D) {
      session3D.unmount();
      session3D = null;
    }
  };

  mountStage();
  return el;
}
