// 3D 密码魔方转轮：保留 CSPRNG 拒绝采样零偏差安全随机算法，新增字符集开关、信息熵三维能量条与 3D 滚轮解码动效

const CHARSETS = {
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lower: 'abcdefghijklmnopqrstuvwxyz',
  num:   '0123456789',
  sym:   '!@#$%^&*()_+-=',
};

export async function init() {
  const el = document.createElement('div');
  el.className = 'pw-widget pw-widget-3d';
  el.innerHTML = `
    <div class="pw-controls">
      <label>长度 <input id="pwLen" class="pw-len-input" type="number" value="16" min="4" max="64" /></label>
      <button type="button" id="pwGen">3D 铸造</button>
    </div>
    <div class="pw-charsets" role="group" aria-label="字符集选项">
      <label class="pw-chip"><input type="checkbox" data-set="upper" checked /> A-Z</label>
      <label class="pw-chip"><input type="checkbox" data-set="lower" checked /> a-z</label>
      <label class="pw-chip"><input type="checkbox" data-set="num" checked /> 0-9</label>
      <label class="pw-chip"><input type="checkbox" data-set="sym" checked /> 符号</label>
    </div>
    <div id="pwOut" class="pw-out pw-out-3d" role="button" tabindex="0" title="点击复制密码">点击「3D 铸造」获取密码</div>
    <div class="pw-entropy-wrap">
      <div class="pw-entropy-bar"><div id="pwEntropyFill" class="pw-entropy-fill"></div></div>
      <div id="pwEntropyText" class="pw-entropy-text">熵强度：-- bits</div>
    </div>
  `;

  const lenInput = el.querySelector('#pwLen');
  const genBtn = el.querySelector('#pwGen');
  const outDiv = el.querySelector('#pwOut');
  const entropyFill = el.querySelector('#pwEntropyFill');
  const entropyText = el.querySelector('#pwEntropyText');
  const setChecks = el.querySelectorAll('input[data-set]');

  const randBuf = new Uint32Array(1);
  let currentPassword = '';
  let feedbackTimer = null;
  let scrambleTimer = null;

  function randIndex(max) {
    const limit = Math.floor(0x100000000 / max) * max;
    let value;
    do {
      crypto.getRandomValues(randBuf);
      value = randBuf[0];
    } while (value >= limit);
    return value % max;
  }

  function getPool() {
    let pool = '';
    setChecks.forEach((chk) => {
      if (chk.checked) pool += CHARSETS[chk.dataset.set] || '';
    });
    if (!pool) {
      // 至少保留小写+数字防止空池
      setChecks[1].checked = true;
      setChecks[2].checked = true;
      pool = CHARSETS.lower + CHARSETS.num;
    }
    return pool;
  }

  function updateEntropy(len, poolLen) {
    const bits = Math.round(len * Math.log2(Math.max(2, poolLen)));
    const pct = Math.min(100, Math.round((bits / 128) * 100));
    entropyFill.style.width = `${pct}%`;
    let level = '一般';
    if (bits >= 100) level = '量子级固若金汤';
    else if (bits >= 72) level = '高强度安全';
    else if (bits >= 48) level = '中等强度';
    entropyText.textContent = `信息熵：${bits} bits · ${level}`;
  }

  function generate(animateTumbler = true) {
    if (feedbackTimer) {
      clearTimeout(feedbackTimer);
      feedbackTimer = null;
    }
    if (scrambleTimer) {
      clearInterval(scrambleTimer);
      scrambleTimer = null;
    }

    const rawLen = parseInt(lenInput.value, 10);
    const len = Math.max(4, Math.min(64, Number.isFinite(rawLen) ? rawLen : 16));
    lenInput.value = len;

    const pool = getPool();
    let pwd = '';
    for (let i = 0; i < len; i++) {
      pwd += pool.charAt(randIndex(pool.length));
    }
    currentPassword = pwd;
    updateEntropy(len, pool.length);

    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animateTumbler || reducedMotion) {
      outDiv.textContent = currentPassword;
      return;
    }

    outDiv.classList.remove('pw-tumbling');
    void outDiv.offsetWidth;
    outDiv.classList.add('pw-tumbling');

    let step = 0;
    const totalSteps = 6;
    scrambleTimer = setInterval(() => {
      step++;
      if (step >= totalSteps) {
        clearInterval(scrambleTimer);
        scrambleTimer = null;
        outDiv.textContent = currentPassword;
        return;
      }
      const locked = Math.floor((step / totalSteps) * len);
      let preview = currentPassword.slice(0, locked);
      for (let i = locked; i < len; i++) {
        preview += pool.charAt(Math.floor(Math.random() * pool.length));
      }
      outDiv.textContent = preview;
    }, 32);
  }

  async function copyPassword() {
    if (!currentPassword) return;
    try {
      await navigator.clipboard.writeText(currentPassword);
      if (feedbackTimer) clearTimeout(feedbackTimer);
      outDiv.textContent = '✨ 已复制到剪贴板！';
      feedbackTimer = setTimeout(() => {
        outDiv.textContent = currentPassword;
        feedbackTimer = null;
      }, 1200);
    } catch {
      // 剪贴板不可用时静默降级
    }
  }

  genBtn.addEventListener('click', () => generate(true));
  setChecks.forEach((chk) => chk.addEventListener('change', () => generate(true)));
  lenInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') generate(true);
  });
  outDiv.addEventListener('click', copyPassword);
  outDiv.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      copyPassword();
    }
  });

  el.onToolHide = () => {
    if (scrambleTimer) {
      clearInterval(scrambleTimer);
      scrambleTimer = null;
      outDiv.textContent = currentPassword;
    }
  };

  generate(false);
  return el;
}
