// 3D 能量核番茄钟：支持多预设时长 + CSS preserve-3d 三轴陀螺仪能量核心环 + 后台防节流精准到期时间

export async function init() {
  const el = document.createElement('div');
  el.className = 'pom-widget pom-widget-3d';
  el.innerHTML = `
    <div class="pom-presets" role="group" aria-label="时长预设">
      <button type="button" class="pom-preset active" data-min="25">25m 专注</button>
      <button type="button" class="pom-preset" data-min="15">15m 冲刺</button>
      <button type="button" class="pom-preset" data-min="5">5m 小憩</button>
    </div>
    <div id="pomCore" class="chrono-core-3d">
      <div class="core-ring core-ring-1" aria-hidden="true"></div>
      <div class="core-ring core-ring-2" aria-hidden="true"></div>
      <div class="core-ring core-ring-3" aria-hidden="true"></div>
      <div id="pomDisplay" class="pom-display">25:00</div>
    </div>
    <div class="pom-btns">
      <button type="button" id="pomStart">开始</button>
      <button type="button" id="pomStop">暂停</button>
      <button type="button" id="pomReset">重置</button>
    </div>
  `;

  let totalSeconds = 25 * 60;
  let remainingMs = totalSeconds * 1000;
  let deadline = 0;
  let timer = null;

  const coreEl = el.querySelector('#pomCore');
  const displayEl = el.querySelector('#pomDisplay');
  const startBtn = el.querySelector('#pomStart');
  const stopBtn = el.querySelector('#pomStop');
  const resetBtn = el.querySelector('#pomReset');
  const presetBtns = el.querySelectorAll('.pom-preset');

  function formatT(totalSec) {
    const m = Math.floor(totalSec / 60).toString().padStart(2, '0');
    const s = (totalSec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  }

  function syncCoreState(state) {
    coreEl.dataset.state = state; // 'idle' | 'running' | 'done'
  }

  function render() {
    if (deadline) {
      const leftMs = deadline - Date.now();
      if (leftMs <= 0) {
        clearInterval(timer);
        timer = null;
        deadline = 0;
        remainingMs = 0;
        startBtn.textContent = '开始';
        displayEl.textContent = '完成！';
        syncCoreState('done');
        return;
      }
      remainingMs = leftMs;
    } else if (remainingMs <= 0) {
      displayEl.textContent = '完成！';
      syncCoreState('done');
      return;
    }
    displayEl.textContent = formatT(Math.ceil(remainingMs / 1000));
  }

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const mins = parseInt(btn.dataset.min, 10) || 25;
      presetBtns.forEach((b) => b.classList.toggle('active', b === btn));
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      deadline = 0;
      totalSeconds = mins * 60;
      remainingMs = totalSeconds * 1000;
      startBtn.textContent = '开始';
      displayEl.textContent = formatT(totalSeconds);
      syncCoreState('idle');
    });
  });

  startBtn.addEventListener('click', () => {
    if (timer) return;
    if (remainingMs <= 0) remainingMs = totalSeconds * 1000;
    deadline = Date.now() + remainingMs;
    startBtn.textContent = '专注中';
    syncCoreState('running');
    timer = setInterval(render, 250);
    render();
  });

  stopBtn.addEventListener('click', () => {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
    render();
    deadline = 0;
    syncCoreState('idle');
    if (remainingMs > 0) startBtn.textContent = '继续';
  });

  resetBtn.addEventListener('click', () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
    deadline = 0;
    remainingMs = totalSeconds * 1000;
    startBtn.textContent = '开始';
    displayEl.textContent = formatT(totalSeconds);
    syncCoreState('idle');
  });

  el.onToolHide = () => {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  };

  el.onToolShow = () => {
    if (deadline && !timer) {
      syncCoreState('running');
      timer = setInterval(render, 250);
    }
    render();
  };

  syncCoreState('idle');
  return el;
}
