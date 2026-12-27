// 3D 失落神谕骰：支持 D6 / D8 / D12 / D20 四种立体多面体物理弹跳投掷与神谕签解卦

import { mountWidget3D } from '../widgetRenderer.js?v=3d3';

const DICE_TYPES = [
  { id: 'd6',  sides: 6,  label: 'D6 立方',   color: 0x00e5ff },
  { id: 'd8',  sides: 8,  label: 'D8 星辰',   color: 0x9d6bff },
  { id: 'd12', sides: 12, label: 'D12 黄道',  color: 0xffcf66 },
  { id: 'd20', sides: 20, label: 'D20 神谕',  color: 0xff5e9c },
];

const ORACLES = [
  '【星轨大吉】引力顺行，今日心中所想之事宜果断出击。',
  '【忙人免进】时空提示：放下焦虑，偷得浮生半日闲方有妙思。',
  '【灵光乍现】遗迹共鸣强烈，困扰多时的问题将在换个角度后迎刃而解。',
  '【稳守星盘】能量处于蓄力期，宜打磨细节、早睡养神，忌仓促拍板。',
  '【奇点跃迁】跳出惯性轨道，尝试一种全新的方案会有意外惊喜。',
  '【深海静谧】外界喧嚣皆为背景白噪，专注眼前一事即可破局。',
  '【双星交汇】适合沟通协作或联系老友，思维碰撞将带来新机遇。',
  '【逍遥上签】今日宜奖励自己一顿美食或一杯热饮，万事顺遂。',
];

function secureRoll(sides) {
  const buf = new Uint32Array(1);
  crypto.getRandomValues(buf);
  return (buf[0] % sides) + 1;
}

export async function init() {
  const el = document.createElement('div');
  el.className = 'app3d-widget oracle-widget';
  el.innerHTML = `
    <div class="app3d-toolbar">
      <div class="app3d-seg" role="group" aria-label="选择多面体骰子">
        ${DICE_TYPES.map((d, i) => `<button type="button" class="seg-btn${i === 3 ? ' active' : ''}" data-dice="${d.id}">${d.label}</button>`).join('')}
      </div>
      <button type="button" id="oracleRollBtn" class="app3d-action-btn">🎲 投掷神谕</button>
    </div>
    <div id="oracleStage" class="widget-3d-stage" title="点击舞台投掷 3D 多面体"></div>
    <div class="oracle-result-card">
      <div id="oracleNum" class="oracle-num">D20 · ?</div>
      <div id="oracleText" class="oracle-text">点击「投掷神谕」或轻触上方 3D 祭坛唤醒命运多面体</div>
    </div>
  `;

  const stageEl = el.querySelector('#oracleStage');
  const rollBtn = el.querySelector('#oracleRollBtn');
  const numEl = el.querySelector('#oracleNum');
  const textEl = el.querySelector('#oracleText');
  const diceBtns = el.querySelectorAll('[data-dice]');

  let currentDice = DICE_TYPES[3]; // 默认 D20
  let session3D = null;
  let trigger3DThrow = null;
  let switch3DGeometry = null;

  function revealOutcome() {
    const val = secureRoll(currentDice.sides);
    const isCrit = val === currentDice.sides;
    const isMin = val === 1;
    let fortune = ORACLES[(val + currentDice.sides) % ORACLES.length];
    if (isCrit) fortune = '🌟 【天选暴击 · 满点大吉】宇宙能量满溢，心想事成，万事皆允！';
    else if (isMin) fortune = '🍵 【摸鱼特赦 · 1 点禅定】神谕批准今日原地躺平充电，严禁内卷！';

    numEl.textContent = `${currentDice.label.split(' ')[0]} · ${val} 点`;
    numEl.classList.toggle('oracle-crit', isCrit);
    textEl.textContent = fortune;
  }

  function doRoll() {
    numEl.textContent = `${currentDice.label.split(' ')[0]} · 旋转中…`;
    textEl.textContent = '多面体正在星坛重力场中翻滚…';
    if (trigger3DThrow) {
      trigger3DThrow();
    } else {
      setTimeout(revealOutcome, 260);
    }
  }

  diceBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const found = DICE_TYPES.find((d) => d.id === btn.dataset.dice);
      if (!found) return;
      currentDice = found;
      diceBtns.forEach((b) => b.classList.toggle('active', b === btn));
      if (switch3DGeometry) switch3DGeometry(found);
      doRoll();
    });
  });

  rollBtn.addEventListener('click', doRoll);

  async function mountStage() {
    if (session3D) return;
    session3D = await mountWidget3D(stageEl, ({ THREE, canvas }) => {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(44, 1, 1, 600);
      camera.position.set(0, 28, 138);
      camera.lookAt(0, -4, 0);

      scene.add(new THREE.AmbientLight(0x456085, 1.3));
      const keyLight = new THREE.PointLight(0xffffff, 240, 0, 1);
      keyLight.position.set(50, 80, 90);
      scene.add(keyLight);

      // 祭坛底座双光环与碰撞涟漪环
      const floorY = -24;
      const altarRing = new THREE.Mesh(
        new THREE.RingGeometry(36, 40, 48),
        new THREE.MeshBasicMaterial({ color: 0x00f0ff, side: THREE.DoubleSide, transparent: true, opacity: 0.35 })
      );
      altarRing.rotation.x = Math.PI / 2;
      altarRing.position.y = floorY;
      scene.add(altarRing);

      const rippleRing = new THREE.Mesh(
        new THREE.RingGeometry(10, 13, 36),
        new THREE.MeshBasicMaterial({ color: 0xffdf80, side: THREE.DoubleSide, transparent: true, opacity: 0 })
      );
      rippleRing.rotation.x = Math.PI / 2;
      rippleRing.position.y = floorY + 0.5;
      scene.add(rippleRing);

      const dieHolder = new THREE.Group();
      scene.add(dieHolder);

      let solidMesh = null;
      let wireMesh = null;

      function createGeometry(THREE_MOD, id) {
        if (id === 'd6') return new THREE.BoxGeometry(34, 34, 34);
        if (id === 'd8') return new THREE.OctahedronGeometry(26, 0);
        if (id === 'd12') return new THREE.DodecahedronGeometry(25, 0);
        return new THREE_MOD.IcosahedronGeometry(26, 0);
      }

      function rebuildDie(diceCfg) {
        while (dieHolder.children.length) {
          const child = dieHolder.children[0];
          if (child.geometry) child.geometry.dispose();
          if (child.material) child.material.dispose();
          dieHolder.remove(child);
        }
        const geo = createGeometry(THREE, diceCfg.id);
        solidMesh = new THREE.Mesh(
          geo,
          new THREE.MeshStandardMaterial({
            color: 0x102238,
            emissive: diceCfg.color,
            emissiveIntensity: 0.36,
            roughness: 0.25,
            metalness: 0.72,
            flatShading: true,
          })
        );
        wireMesh = new THREE.LineSegments(
          new THREE.EdgesGeometry(geo),
          new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 })
        );
        wireMesh.scale.setScalar(1.02);
        dieHolder.add(solidMesh, wireMesh);
      }

      rebuildDie(currentDice);

      // 轻量物理状态：重力抛投 + 弹性地面反弹 + 角速度阻尼
      let rolling = false;
      let vy = 0;
      let vx = 0;
      let wx = 0.5, wy = 0.8, wz = 0.2;
      let rippleLife = 0;

      trigger3DThrow = () => {
        rolling = true;
        dieHolder.position.set((Math.random() - 0.5) * 24, 18, 0);
        vy = 95 + Math.random() * 35;
        vx = (Math.random() - 0.5) * 35;
        wx = (Math.random() < 0.5 ? -1 : 1) * (9 + Math.random() * 8);
        wy = (Math.random() < 0.5 ? -1 : 1) * (10 + Math.random() * 8);
        wz = (Math.random() - 0.5) * 12;
      };

      switch3DGeometry = (cfg) => rebuildDie(cfg);

      const onCanvasClick = () => doRoll();
      canvas.addEventListener('click', onCanvasClick);

      return {
        scene,
        camera,
        isBusy: () => rolling || rippleLife > 0,
        update(dt, t) {
          altarRing.rotation.z = t * 0.35;

          if (rolling) {
            vy -= 360 * dt;
            dieHolder.position.y += vy * dt;
            dieHolder.position.x += vx * dt;
            // 回归中心约束
            dieHolder.position.x *= Math.pow(0.25, dt);

            const restY = floorY + 22;
            if (dieHolder.position.y <= restY) {
              dieHolder.position.y = restY;
              if (Math.abs(vy) > 26) {
                vy = -vy * 0.52;
                wx *= 0.68;
                wy *= 0.68;
                wz *= 0.68;
                rippleLife = 1.0;
              } else {
                vy = 0;
                rolling = false;
                revealOutcome();
              }
            }

            dieHolder.rotation.x += wx * dt;
            dieHolder.rotation.y += wy * dt;
            dieHolder.rotation.z += wz * dt;
          } else {
            // 静止后轻盈悬浮自转
            dieHolder.position.y = floorY + 25 + Math.sin(t * 2.2) * 3.5;
            dieHolder.rotation.y += dt * 0.55;
            dieHolder.rotation.x += dt * 0.2;
          }

          if (rippleLife > 0) {
            rippleLife = Math.max(0, rippleLife - dt * 2.2);
            const s = 1 + (1 - rippleLife) * 3.2;
            rippleRing.scale.setScalar(s);
            rippleRing.material.opacity = rippleLife * 0.75;
          }
        },
        dispose() {
          canvas.removeEventListener('click', onCanvasClick);
          trigger3DThrow = null;
          switch3DGeometry = null;
        },
      };
    });

    if (!session3D) {
      stageEl.hidden = true;
    } else {
      stageEl.hidden = false;
    }
  }

  el.onToolShow = () => {
    mountStage();
  };

  el.onToolHide = () => {
    if (session3D) {
      session3D.unmount();
      session3D = null;
    }
  };

  mountStage();
  return el;
}
