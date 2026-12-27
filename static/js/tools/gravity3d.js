// 3D 引力奇点粒子场：单次 Points DrawCall 驱动数百三维星体粒子，支持光标实时牵引、双星涡旋、奇点坍缩与超新星爆发

import { mountWidget3D } from '../widgetRenderer.js?v=3d3';

const PRESETS = [
  { id: 'vortex',  label: '奇点涡旋' },
  { id: 'binary',  label: '双星系统' },
  { id: 'torus',   label: '磁约束环' },
  { id: 'repulse', label: '斥力脉冲' },
];

export async function init() {
  const el = document.createElement('div');
  el.className = 'app3d-widget gravity-widget';
  el.innerHTML = `
    <div class="app3d-toolbar">
      <div class="app3d-seg" role="group" aria-label="引力场模式">
        ${PRESETS.map((p, i) => `<button type="button" class="seg-btn${i === 0 ? ' active' : ''}" data-preset="${p.id}">${p.label}</button>`).join('')}
      </div>
      <button type="button" id="gravBurstBtn" class="app3d-action-btn">💥 超新星爆发</button>
    </div>
    <div id="gravStage" class="widget-3d-stage" title="移动指针牵引引力奇点，按住增强引力"></div>
    <div class="app3d-caption">在 3D 视窗内移动光标牵引引力中心 · 仅 1 次 GPU DrawCall 实时演算</div>
  `;

  const stageEl = el.querySelector('#gravStage');
  const burstBtn = el.querySelector('#gravBurstBtn');
  const presetBtns = el.querySelectorAll('[data-preset]');

  let currentPreset = 'vortex';
  let session3D = null;
  let triggerSupernova = null;

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      currentPreset = btn.dataset.preset;
      presetBtns.forEach((b) => b.classList.toggle('active', b === btn));
    });
  });

  burstBtn.addEventListener('click', () => {
    if (triggerSupernova) triggerSupernova();
  });

  async function mountStage() {
    if (session3D) return;
    session3D = await mountWidget3D(stageEl, ({ THREE, canvas, profile }) => {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(48, 1, 1, 800);
      camera.position.set(0, 38, 165);
      camera.lookAt(0, 0, 0);

      const N = Math.max(160, Math.round(380 * (profile.particleScale || 0.8)));
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(N * 3);
      const vel = new Float32Array(N * 3);
      const col = new Float32Array(N * 3);

      const c1 = new THREE.Color(0x00f0ff);
      const c2 = new THREE.Color(0xffcf66);
      const c3 = new THREE.Color(0xb266ff);
      const tmp = new THREE.Color();

      for (let i = 0; i < N; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 18 + Math.random() * 68;
        pos[i * 3] = Math.cos(a) * r;
        pos[i * 3 + 1] = (Math.random() - 0.5) * 32;
        pos[i * 3 + 2] = Math.sin(a) * r;

        vel[i * 3] = -Math.sin(a) * 24;
        vel[i * 3 + 1] = (Math.random() - 0.5) * 6;
        vel[i * 3 + 2] = Math.cos(a) * 24;

        const m = i / N;
        tmp.copy(m < 0.5 ? c1 : c2).lerp(c3, (i % 7) / 7);
        col[i * 3] = tmp.r;
        col[i * 3 + 1] = tmp.g;
        col[i * 3 + 2] = tmp.b;
      }

      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));

      // 柔和发光点贴图
      const dotCanvas = document.createElement('canvas');
      dotCanvas.width = dotCanvas.height = 32;
      const dg = dotCanvas.getContext('2d');
      const grad = dg.createRadialGradient(16, 16, 1, 16, 16, 15);
      grad.addColorStop(0, 'rgba(255,255,255,1)');
      grad.addColorStop(0.4, 'rgba(180,245,255,0.75)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      dg.fillStyle = grad;
      dg.fillRect(0, 0, 32, 32);
      const dotTex = new THREE.CanvasTexture(dotCanvas);

      const points = new THREE.Points(
        geo,
        new THREE.PointsMaterial({
          map: dotTex,
          size: 5.8,
          vertexColors: true,
          transparent: true,
          opacity: 0.92,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      scene.add(points);

      // 引力核线框球指示器
      const attractorA = new THREE.Mesh(
        new THREE.OctahedronGeometry(5.5, 0),
        new THREE.MeshBasicMaterial({ color: 0x00f0ff, wireframe: true })
      );
      const attractorB = new THREE.Mesh(
        new THREE.OctahedronGeometry(4.5, 0),
        new THREE.MeshBasicMaterial({ color: 0xffcf66, wireframe: true })
      );
      attractorB.visible = false;
      scene.add(attractorA, attractorB);

      let cursorX = 0;
      let cursorY = 0;
      let pressing = false;

      triggerSupernova = () => {
        for (let i = 0; i < N; i++) {
          const ix = i * 3;
          const dx = pos[ix] - attractorA.position.x;
          const dy = pos[ix + 1] - attractorA.position.y;
          const dz = pos[ix + 2] - attractorA.position.z;
          const len = Math.max(1, Math.hypot(dx, dy, dz));
          const boost = 75 + Math.random() * 55;
          vel[ix] += (dx / len) * boost;
          vel[ix + 1] += (dy / len) * boost;
          vel[ix + 2] += (dz / len) * boost;
        }
      };

      const onMove = (e) => {
        const rect = canvas.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        const ny = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
        cursorX = nx * 62;
        cursorY = ny * 38;
      };
      const onDown = (e) => {
        pressing = true;
        onMove(e);
      };
      const onUp = () => {
        pressing = false;
      };
      const onLeave = () => {
        cursorX = 0;
        cursorY = 0;
        pressing = false;
      };

      canvas.addEventListener('pointermove', onMove, { passive: true });
      canvas.addEventListener('pointerdown', onDown);
      window.addEventListener('pointerup', onUp, { passive: true });
      canvas.addEventListener('pointerleave', onLeave);

      return {
        scene,
        camera,
        isBusy: () => pressing,
        update(dt, t) {
          const isBinary = currentPreset === 'binary';
          attractorB.visible = isBinary;

          if (isBinary) {
            attractorA.position.set(Math.cos(t * 1.4) * 34, 0, Math.sin(t * 1.4) * 34);
            attractorB.position.set(-Math.cos(t * 1.4) * 34, 0, -Math.sin(t * 1.4) * 34);
          } else {
            attractorA.position.x += (cursorX - attractorA.position.x) * Math.min(1, dt * 8);
            attractorA.position.y += (cursorY - attractorA.position.y) * Math.min(1, dt * 8);
            attractorA.position.z = 0;
          }
          attractorA.rotation.y += dt * 2.2;
          attractorB.rotation.y -= dt * 2.2;

          const pullMul = pressing ? 2.1 : 1.0;

          for (let i = 0; i < N; i++) {
            const ix = i * 3;
            let px = pos[ix];
            let py = pos[ix + 1];
            let pz = pos[ix + 2];
            let vx = vel[ix];
            let vy = vel[ix + 1];
            let vz = vel[ix + 2];

            if (currentPreset === 'torus') {
              // 3D 环面磁约束流场
              const majorR = 48;
              const rXZ = Math.max(0.1, Math.hypot(px, pz));
              const tx = (px / rXZ) * majorR;
              const tz = (pz / rXZ) * majorR;
              vx += ((tx - px) * 2.6 - (pz / rXZ) * 36) * dt;
              vy += (-py * 2.8) * dt;
              vz += ((tz - pz) * 2.6 + (px / rXZ) * 36) * dt;
            } else {
              const dx = attractorA.position.x - px;
              const dy = attractorA.position.y - py;
              const dz = attractorA.position.z - pz;
              const distSq = dx * dx + dy * dy + dz * dz + 140;
              const dist = Math.sqrt(distSq);
              const sign = currentPreset === 'repulse' ? -1 : 1;
              const force = (2400 * pullMul * sign) / distSq;

              vx += (dx / dist) * force * dt + (-dz / dist) * 18 * dt;
              vy += (dy / dist) * force * dt - py * 0.45 * dt;
              vz += (dz / dist) * force * dt + (dx / dist) * 18 * dt;

              if (isBinary) {
                const dx2 = attractorB.position.x - px;
                const dy2 = attractorB.position.y - py;
                const dz2 = attractorB.position.z - pz;
                const d2Sq = dx2 * dx2 + dy2 * dy2 + dz2 * dz2 + 140;
                const d2 = Math.sqrt(d2Sq);
                const f2 = (2200 * pullMul) / d2Sq;
                vx += (dx2 / d2) * f2 * dt;
                vy += (dy2 / d2) * f2 * dt;
                vz += (dz2 / d2) * f2 * dt;
              }

              // 斥力模式下外围弹性回拢，防止粒子飞散消失
              if (currentPreset === 'repulse') {
                vx -= px * 0.65 * dt;
                vy -= py * 0.65 * dt;
                vz -= pz * 0.65 * dt;
              }
            }

            // 柔和阻尼防数值发散
            const damp = Math.pow(0.68, dt);
            vx *= damp;
            vy *= damp;
            vz *= damp;

            pos[ix] = px + vx * dt;
            pos[ix + 1] = py + vy * dt;
            pos[ix + 2] = pz + vz * dt;
            vel[ix] = vx;
            vel[ix + 1] = vy;
            vel[ix + 2] = vz;
          }

          geo.attributes.position.needsUpdate = true;
        },
        dispose() {
          canvas.removeEventListener('pointermove', onMove);
          canvas.removeEventListener('pointerdown', onDown);
          window.removeEventListener('pointerup', onUp);
          canvas.removeEventListener('pointerleave', onLeave);
          triggerSupernova = null;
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
