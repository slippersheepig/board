// 3D 星空音律琴：3D 射线拾取（Raycasting）悬浮水晶音柱 + 纯原生 Web Audio API 空灵五声音阶合成器（零音频文件体积）

import { mountWidget3D } from '../widgetRenderer.js?v=3d3';

const NOTES = [
  { name: 'C4', freq: 261.63, color: 0x00f0ff },
  { name: 'D4', freq: 293.66, color: 0x38d9ff },
  { name: 'E4', freq: 329.63, color: 0x66b8ff },
  { name: 'G4', freq: 392.00, color: 0x9994ff },
  { name: 'A4', freq: 440.00, color: 0xc57aff },
  { name: 'C5', freq: 523.25, color: 0xf06eff },
  { name: 'D5', freq: 587.33, color: 0xff7aa8 },
  { name: 'E5', freq: 659.25, color: 0xffcf70 },
];

let audioCtx = null;

function playCrystalBell(freq) {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;
    if (!audioCtx) audioCtx = new AudioContextClass();
    if (audioCtx.state === 'suspended') audioCtx.resume();

    const now = audioCtx.currentTime;
    const master = audioCtx.createGain();
    master.gain.setValueAtTime(0.001, now);
    master.gain.linearRampToValueAtTime(0.18, now + 0.015);
    master.gain.exponentialRampToValueAtTime(0.0008, now + 1.45);
    master.connect(audioCtx.destination);

    // 基频正弦波 + 泛音三角波塑造空灵水晶钟声
    const osc1 = audioCtx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = audioCtx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);
    const overtoneGain = audioCtx.createGain();
    overtoneGain.gain.setValueAtTime(0.28, now);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, now + 0.55);

    osc1.connect(master);
    osc2.connect(overtoneGain);
    overtoneGain.connect(master);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.5);
    osc2.stop(now + 1.5);
  } catch {
    // 浏览器音频策略受限时静默降级为纯视觉波纹
  }
}

export async function init() {
  const el = document.createElement('div');
  el.className = 'app3d-widget synth-widget';
  el.innerHTML = `
    <div class="app3d-toolbar">
      <span class="app3d-subtitle">轻触或划过 3D 水晶音柱奏响空灵星音</span>
      <button type="button" id="synthAutoBtn" class="app3d-action-btn" aria-pressed="false">🎶 星海自动冥想</button>
    </div>
    <div id="synthStage" class="widget-3d-stage" title="点击或滑动拨动 3D 水晶音柱"></div>
    <div class="synth-keys" role="group" aria-label="音阶快捷琴键">
      ${NOTES.map((n, idx) => `<button type="button" class="synth-key-btn" data-idx="${idx}">${n.name}</button>`).join('')}
    </div>
  `;

  const stageEl = el.querySelector('#synthStage');
  const autoBtn = el.querySelector('#synthAutoBtn');
  const keyBtns = el.querySelectorAll('.synth-key-btn');

  let session3D = null;
  let triggerPillarVisual = null;
  let autoTimer = null;

  function triggerNote(idx) {
    const note = NOTES[idx];
    if (!note) return;
    playCrystalBell(note.freq);
    const btn = keyBtns[idx];
    if (btn) {
      btn.classList.add('is-active');
      setTimeout(() => btn.classList.remove('is-active'), 220);
    }
    if (triggerPillarVisual) {
      triggerPillarVisual(idx);
    }
  }

  keyBtns.forEach((btn) => {
    btn.addEventListener('click', () => triggerNote(Number(btn.dataset.idx)));
  });

  function stopAutoPlay() {
    if (autoTimer) {
      clearInterval(autoTimer);
      autoTimer = null;
    }
    autoBtn.classList.remove('active');
    autoBtn.setAttribute('aria-pressed', 'false');
  }

  autoBtn.addEventListener('click', () => {
    if (autoTimer) {
      stopAutoPlay();
      return;
    }
    autoBtn.classList.add('active');
    autoBtn.setAttribute('aria-pressed', 'true');
    const pattern = [0, 2, 3, 4, 5, 4, 3, 2, 1, 3, 5, 7, 5, 4, 2, 0];
    let step = 0;
    triggerNote(pattern[0]);
    autoTimer = setInterval(() => {
      step = (step + 1) % pattern.length;
      triggerNote(pattern[step]);
    }, 460);
  });

  async function mountStage() {
    if (session3D) return;
    session3D = await mountWidget3D(stageEl, ({ THREE, canvas }) => {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, 1, 1, 600);
      camera.position.set(0, 42, 155);
      camera.lookAt(0, 2, 0);

      scene.add(new THREE.AmbientLight(0x456085, 1.4));
      const pLight = new THREE.PointLight(0xffffff, 240, 0, 1);
      pLight.position.set(0, 80, 90);
      scene.add(pLight);

      const pillars = [];
      const pickMeshes = [];
      const waves = [];

      // 半圆形剧场弧度排列 8 根 3D 水晶音柱
      NOTES.forEach((note, i) => {
        const ratio = i / (NOTES.length - 1);
        const angle = (ratio - 0.5) * 1.55;
        const radius = 64;
        const x = Math.sin(angle) * radius;
        const z = Math.cos(angle) * radius - 38;
        const h = 44 - i * 2.2;

        const mesh = new THREE.Mesh(
          new THREE.CylinderGeometry(4.8, 6.2, h, 6),
          new THREE.MeshStandardMaterial({
            color: 0x10253a,
            emissive: note.color,
            emissiveIntensity: 0.35,
            roughness: 0.2,
            metalness: 0.75,
            flatShading: true,
          })
        );
        mesh.position.set(x, 0, z);
        mesh.userData.noteIndex = i;
        scene.add(mesh);

        pickMeshes.push(mesh);
        pillars.push({
          mesh,
          baseX: x,
          baseZ: z,
          energy: 0,
        });
      });

      triggerPillarVisual = (idx) => {
        const p = pillars[idx];
        if (!p) return;
        p.energy = 1.0;

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(5, 7.5, 32),
          new THREE.MeshBasicMaterial({
            color: NOTES[idx].color,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9,
          })
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(p.baseX, -22, p.baseZ);
        scene.add(ring);
        waves.push({ mesh: ring, life: 1.0 });
      };

      // 3D 射线拾取：支持点击或按下滑动拨弦
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let isStrumming = false;
      let lastHitIdx = -1;

      function pickAtEvent(e) {
        const rect = canvas.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(pickMeshes, false);
        if (hits.length > 0) {
          const idx = hits[0].object.userData.noteIndex;
          if (idx !== lastHitIdx) {
            lastHitIdx = idx;
            triggerNote(idx);
          }
        } else {
          lastHitIdx = -1;
        }
      }

      const onDown = (e) => {
        isStrumming = true;
        lastHitIdx = -1;
        pickAtEvent(e);
      };
      const onMove = (e) => {
        if (!isStrumming) return;
        pickAtEvent(e);
      };
      const onUp = () => {
        isStrumming = false;
        lastHitIdx = -1;
      };

      canvas.addEventListener('pointerdown', onDown);
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp, { passive: true });

      return {
        scene,
        camera,
        isBusy: () => waves.length > 0 || isStrumming,
        update(dt, t) {
          pillars.forEach((p, i) => {
            if (p.energy > 0) {
              p.energy = Math.max(0, p.energy - dt * 2.4);
            }
            p.mesh.position.y = Math.sin(t * 2.0 + i * 0.6) * 2.5 + p.energy * 11;
            p.mesh.rotation.y = t * 0.4 + p.energy * 1.5;
            p.mesh.material.emissiveIntensity = 0.35 + p.energy * 1.25;
          });

          for (let i = waves.length - 1; i >= 0; i--) {
            const w = waves[i];
            w.life -= dt * 1.6;
            if (w.life <= 0) {
              scene.remove(w.mesh);
              w.mesh.geometry.dispose();
              w.mesh.material.dispose();
              waves.splice(i, 1);
            } else {
              const s = 1 + (1 - w.life) * 4.5;
              w.mesh.scale.setScalar(s);
              w.mesh.material.opacity = w.life * 0.85;
            }
          }
        },
        dispose() {
          canvas.removeEventListener('pointerdown', onDown);
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          triggerPillarVisual = null;
        },
      };
    });

    stageEl.hidden = !session3D;
  }

  el.onToolShow = () => mountStage();
  el.onToolHide = () => {
    stopAutoPlay();
    if (session3D) {
      session3D.unmount();
      session3D = null;
    }
  };

  mountStage();
  return el;
}
