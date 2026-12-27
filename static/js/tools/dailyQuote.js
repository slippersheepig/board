// 3D 远古全息石碑 · 每日名言：保留服务端 API 对接、超时保护与调试展开，升级 3D 悬浮铭文碑与翻转显现动效

export async function init() {
  const el = document.createElement('div');
  el.className = 'quote-widget quote-widget-3d';
  el.innerHTML = `
    <div class="quote-monolith-3d" id="quoteMonolith">
      <div class="monolith-rune monolith-rune-tl" aria-hidden="true">◈</div>
      <div class="monolith-rune monolith-rune-tr" aria-hidden="true">◈</div>
      <div class="quote-title">失落文明 · 每日碑文</div>
      <div id="quoteText" class="quote-text">加载中…</div>
      <div id="quoteMeta" class="quote-meta"></div>
      <div class="monolith-rune monolith-rune-bl" aria-hidden="true">◈</div>
      <div class="monolith-rune monolith-rune-br" aria-hidden="true">◈</div>
    </div>
    <details id="quoteDebug" class="quote-debug" hidden>
      <summary>查看网关调试详情</summary>
      <pre id="quoteDebugContent"></pre>
    </details>
    <button type="button" id="quoteRefresh" class="quote-refresh">唤醒碑文</button>
  `;

  const monolithEl = el.querySelector('#quoteMonolith');
  const textEl = el.querySelector('#quoteText');
  const metaEl = el.querySelector('#quoteMeta');
  const debugEl = el.querySelector('#quoteDebug');
  const debugContentEl = el.querySelector('#quoteDebugContent');
  const refreshBtn = el.querySelector('#quoteRefresh');

  let loading = false;

  function renderDebug(debug) {
    if (!debug || Object.keys(debug).length === 0) {
      debugEl.hidden = true;
      debugContentEl.textContent = '';
      return;
    }
    debugEl.hidden = false;
    debugContentEl.textContent = JSON.stringify(debug, null, 2);
  }

  function animateTabletReveal() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    monolithEl.classList.remove('monolith-pulse');
    void monolithEl.offsetWidth;
    monolithEl.classList.add('monolith-pulse');
  }

  async function loadQuote() {
    if (loading) return;
    loading = true;
    if (refreshBtn) refreshBtn.disabled = true;

    textEl.textContent = '星际铭文解析中…';
    metaEl.textContent = '';
    renderDebug(null);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const resp = await fetch('/api/daily-quote', {
        method: 'GET',
        signal: controller.signal,
        cache: 'no-store',
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        const error = new Error(`http-${resp.status}`);
        error.payload = data;
        throw error;
      }
      textEl.textContent = data.quote || '你瞅啥';
      animateTabletReveal();
      if (data.isFallback) {
        const reason = data.debug?.error ? `，原因：${data.debug.error}` : '';
        metaEl.textContent = data.date ? `纪元日期：${data.date}（已启用守护兜底${reason}）` : `已启用守护兜底${reason}`;
        renderDebug(data.debug);
      } else {
        metaEl.textContent = data.date ? `纪元日期：${data.date}` : '';
        renderDebug(null);
      }
    } catch (err) {
      textEl.textContent = '你瞅啥';
      animateTabletReveal();
      metaEl.textContent = '请求失败，已启用守护兜底文案';
      renderDebug({
        error: err?.message || 'request_failed',
        payload: err?.payload || null,
      });
    } finally {
      clearTimeout(timer);
      loading = false;
      if (refreshBtn) refreshBtn.disabled = false;
    }
  }

  refreshBtn.addEventListener('click', loadQuote);
  loadQuote();
  return el;
}
