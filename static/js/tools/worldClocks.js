// 3D 全息地球世界时钟：交互式 3D 经纬大陆球体 + 城市坐标信标 + 点击城市自动球面平滑转向（2D 模式自动优雅降级）

import { getSyncedNow, loadTimeOffset } from '../timeSync.js?v=3d3';
import { mountWidget3D } from '../widgetRenderer.js?v=3d3';

const CITIES = [
  { id: 'UTC',              label: 'UTC 协调时', lat: 0,     lon: 0,      color: 0xaee8ff },
  { id: 'Asia/Shanghai',    label: '北京',       lat: 39.9,  lon: 116.4,  color: 0x00f0ff },
  { id: 'Asia/Tokyo',       label: '东京',       lat: 35.68, lon: 139.69, color: 0x70ffdf },
  { id: 'Europe/London',    label: '伦敦',       lat: 51.5,  lon: -0.12,  color: 0xffd166 },
  { id: 'Europe/Paris',     label: '巴黎',       lat: 48.85, lon: 2.35,   color: 0xc59bff },
  { id: 'America/New_York', label: '纽约',       lat: 40.71, lon: -74.0,  color: 0xff7b9c },
  { id: 'Australia/Sydney', label: '悉尼',       lat: -33.86, lon: 151.2, color: 0x5ce1e6 },
];

function latLonToVec3(THREE, latDeg, lonDeg, radius) {
  const phi = (90 - latDeg) * (Math.PI / 180);
  const theta = (lonDeg + 180) * (Math.PI / 180);
  const x = -radius * Math.sin(phi) * Math.cos(theta);
  const z = radius * Math.sin(phi) * Math.sin(theta);
  const y = radius * Math.cos(phi);
  return new THREE.Vector3(x, y, z);
}

function makeHoloEarthTexture(THREE) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');

  // 深海全息底色
  const bg = g.createLinearGradient(0, 0, 0, c.height);
  bg.addColorStop(0, '#041424');
  bg.addColorStop(0.5, '#07233b');
  bg.addColorStop(1, '#041424');
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);

  // 经纬网格线
  g.strokeStyle = 'rgba(0, 240, 255, 0.16)';
  g.lineWidth = 1;
  for (let x = 0; x <= c.width; x += 32) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, c.height);
    g.stroke();
  }
  for (let y = 0; y <= c.height; y += 32) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(c.width, y);
    g.stroke();
  }
  // 赤道高亮线
  g.strokeStyle = 'rgba(0, 240, 255, 0.42)';
  g.beginPath();
  g.moveTo(0, c.height / 2);
  g.lineTo(c.width, c.height / 2);
  g.stroke();

  // 简化风格化大陆能量点阵轮廓（无需加载外部图片资源，零网络请求）
  const continents = [
    // 北美
    [70, 58, 72, 42], [115, 95, 22, 24],
    // 南美
    [138, 134, 34, 66],
    // 欧洲与非洲
    [242, 54, 48, 34], [244, 96, 52, 76],
    // 亚洲
    [292, 50, 128, 62], [356, 112, 46, 26],
    // 大洋洲
    [392, 152, 48, 34],
  ];
  g.fillStyle = 'rgba(0, 235, 255, 0.34)';
  for (const [rx, ry, rw, rh] of continents) {
    for (let py = ry; py < ry + rh; py += 5) {
      for (let px = rx; px < rx + rw; px += 5) {
        const nx = (px - (rx + rw / 2)) / (rw / 2);
        const ny = (py - (ry + rh / 2)) / (rh / 2);
        if (nx * nx + ny * ny <= 1.05) {
          g.fillRect(px, py, 3, 3);
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  if (THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export async function init() {
  const el = document.createElement('div');
  el.className = 'wc-widget wc-widget-3d';
  el.innerHTML = `
    <div class="wc-3d-layout">
      <div class="wc-globe-pane">
        <div id="wcGlobeHost" class="widget-3d-stage wc-globe-stage" title="拖拽旋转地球，点击右侧城市自动定位"></div>
        <div id="wcGlobeHint" class="wc-globe-caption">拖拽旋转 3D 地球 · 点击城市精准转向</div>
      </div>
      <div id="wcList" class="wc-list"></div>
    </div>
  `;

  const globeHost = el.querySelector('#wcGlobeHost');
  const globeHint = el.querySelector('#wcGlobeHint');
  const listEl = el.querySelector('#wcList');

  let selectedIndex = 1; // 默认聚焦北京
  let focusTargetRotY = -(116.4 * Math.PI) / 180 - Math.PI / 2;
  let focusTargetRotX = (39.9 * Math.PI) / 180 * 0.45;
  let autoFollowCity = true;
  let session3D = null;
  let markerMeshes = [];

  const rowElements = CITIES.map((city, idx) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'wc-row wc-row-btn' + (idx === selectedIndex ? ' active' : '');

    const lbl = document.createElement('span');
    lbl.className = 'wc-label';
    lbl.textContent = city.label;

    const timeSpan = document.createElement('span');
    timeSpan.className = 'wc-time';

    row.append(lbl, timeSpan);
    listEl.appendChild(row);

    row.addEventListener('click', () => {
      selectedIndex = idx;
      rowElements.forEach((r, i) => r.row.classList.toggle('active', i === idx));
      // 计算令该城市经度正对相机的目标旋转角
      focusTargetRotY = -((city.lon + 90) * Math.PI) / 180;
      focusTargetRotX = (city.lat * Math.PI) / 180 * 0.5;
      autoFollowCity = true;
    });

    const formatter = new Intl.DateTimeFormat('zh-Hans-CN', {
      timeZone: city.id,
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });

    return { row, formatter, timeSpan };
  });

  async function mountGlobe() {
    if (session3D) return;
    session3D = await mountWidget3D(globeHost, ({ THREE, canvas }) => {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, 1, 1, 500);
      camera.position.set(0, 0, 148);

      scene.add(new THREE.AmbientLight(0x45688e, 1.4));
      const sunLight = new THREE.DirectionalLight(0xfff0cc, 1.8);
      sunLight.position.set(120, 45, 110);
      scene.add(sunLight);

      const globeGroup = new THREE.Group();
      globeGroup.rotation.y = focusTargetRotY;
      globeGroup.rotation.x = focusTargetRotX;
      scene.add(globeGroup);

      const R = 44;
      const earthMesh = new THREE.Mesh(
        new THREE.SphereGeometry(R, 36, 24),
        new THREE.MeshPhongMaterial({
          map: makeHoloEarthTexture(THREE),
          emissive: 0x052038,
          shininess: 28,
        })
      );
      globeGroup.add(earthMesh);

      // 大气层外圈光环网格
      const atmoWire = new THREE.Mesh(
        new THREE.SphereGeometry(R * 1.045, 20, 14),
        new THREE.MeshBasicMaterial({
          color: 0x00f0ff,
          wireframe: true,
          transparent: true,
          opacity: 0.11,
        })
      );
      globeGroup.add(atmoWire);

      // 赤道卫星轨道环
      const orbitPts = [];
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2;
        orbitPts.push(new THREE.Vector3(Math.cos(a) * (R * 1.24), 0, Math.sin(a) * (R * 1.24)));
      }
      const orbitLine = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(orbitPts),
        new THREE.LineBasicMaterial({ color: 0x00f0ff, transparent: true, opacity: 0.34 })
      );
      orbitLine.rotation.x = 0.35;
      orbitLine.rotation.z = -0.22;
      scene.add(orbitLine);

      // 各城市 3D 坐标信标柱与光球
      markerMeshes = CITIES.map((city) => {
        const pos = latLonToVec3(THREE, city.lat, city.lon, R + 1.2);
        const topPos = latLonToVec3(THREE, city.lat, city.lon, R + 8.5);
        const pinGroup = new THREE.Group();

        const stem = new THREE.Line(
          new THREE.BufferGeometry().setFromPoints([pos, topPos]),
          new THREE.LineBasicMaterial({ color: city.color, transparent: true, opacity: 0.85 })
        );
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(1.9, 10, 10),
          new THREE.MeshBasicMaterial({ color: city.color })
        );
        dot.position.copy(topPos);

        pinGroup.add(stem, dot);
        globeGroup.add(pinGroup);
        return { dot };
      });

      let dragging = false;
      let prevX = 0;
      let prevY = 0;

      const onDown = (e) => {
        dragging = true;
        autoFollowCity = false;
        prevX = e.clientX;
        prevY = e.clientY;
      };
      const onMove = (e) => {
        if (!dragging) return;
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        prevX = e.clientX;
        prevY = e.clientY;
        globeGroup.rotation.y += dx * 0.01;
        globeGroup.rotation.x = Math.max(-1.0, Math.min(1.0, globeGroup.rotation.x + dy * 0.008));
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
        isBusy: () => dragging || autoFollowCity,
        update(dt, t) {
          if (autoFollowCity && !dragging) {
            const dy = focusTargetRotY - globeGroup.rotation.y;
            const dx = focusTargetRotX - globeGroup.rotation.x;
            globeGroup.rotation.y += dy * Math.min(1, dt * 5.5);
            globeGroup.rotation.x += dx * Math.min(1, dt * 5.5);
            if (Math.abs(dy) < 0.004 && Math.abs(dx) < 0.004) {
              autoFollowCity = false;
            }
          } else if (!dragging) {
            globeGroup.rotation.y += dt * 0.12;
          }

          orbitLine.rotation.y = t * 0.35;
          markerMeshes.forEach((m, idx) => {
            const isSel = idx === selectedIndex;
            const s = isSel ? 1.45 + Math.sin(t * 5) * 0.28 : 0.9;
            m.dot.scale.setScalar(s);
          });
        },
        dispose() {
          canvas.removeEventListener('pointerdown', onDown);
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        },
      };
    });

    if (!session3D) {
      globeHost.hidden = true;
      globeHint.textContent = '当前为 2D 极简模式（切换至智能/酷炫档位可开启 3D 交互地球）';
    } else {
      globeHost.hidden = false;
      globeHint.textContent = '拖拽旋转 3D 地球 · 点击城市精准转向';
    }
  }

  let timerId = null;
  function renderTimes() {
    const now = getSyncedNow();
    rowElements.forEach(({ formatter, timeSpan }) => {
      timeSpan.textContent = formatter.format(now);
    });
  }

  function start() {
    if (!timerId) {
      renderTimes();
      timerId = setInterval(renderTimes, 1000);
    }
    mountGlobe();
  }

  function stop() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    if (session3D) {
      session3D.unmount();
      session3D = null;
    }
  }

  el.onToolShow = start;
  el.onToolHide = stop;

  start();
  loadTimeOffset().then(() => {
    if (timerId) renderTimes();
  });
  return el;
}
