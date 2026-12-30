(() => {
  if (document.documentElement.dataset.inAppBrowser) return;

  const list = document.querySelector('[data-shared-apple-ids]');
  const template = document.querySelector('[data-shared-apple-id-card]');
  const dialog = document.getElementById('shared-apple-id-dialog');
  const status = dialog.querySelector('[data-shared-apple-id-status]');
  const source = new URL('../generated/shared-apple-ids.js', document.currentScript.src);
  let previous = '';
  let loading = false;

  function setField(card, field, value) {
    const display = card.querySelector(`[data-value="${field}"]`);
    const button = card.querySelector(`[data-copy="${field}"]`);
    display.textContent = value || '暂未提供';
    button.disabled = !value;
    const label = button.textContent;
    let reset;

    button.addEventListener('click', async () => {
      clearTimeout(reset);
      try {
        await navigator.clipboard.writeText(value);
        button.textContent = '已复制';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(display);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        button.textContent = '请手动复制';
      }
      reset = setTimeout(() => { button.textContent = label; }, 1800);
    });
  }

  function loadSnapshot() {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const url = new URL(source);
      url.searchParams.set('t', Date.now());
      script.src = url.href;
      function finish() {
        clearTimeout(timeout);
        window.removeEventListener('shared-apple-id-snapshot', receive);
        script.remove();
      }
      function receive(event) {
        finish();
        resolve(event.detail);
      }
      function fail() {
        finish();
        reject(new Error('共享 ID 列表不可用'));
      }
      const timeout = setTimeout(fail, 10000);
      window.addEventListener('shared-apple-id-snapshot', receive);
      script.addEventListener('error', fail, { once: true });
      document.head.append(script);
    });
  }

  async function refresh() {
    if (loading) return;
    loading = true;
    if (list.hidden) status.textContent = '正在提取共享 ID…';
    try {
      const { available, accounts } = await loadSnapshot();
      if (!available || !Array.isArray(accounts)) throw new Error('共享 ID 列表不可用');
      const entries = accounts;
      const snapshot = JSON.stringify(entries);
      status.textContent = entries.length ? '' : '来源站本次更新暂无共享 ID。';
      if (snapshot === previous) return;
      const cards = entries.map(({ id, password, checkTime }) => {
        const card = template.content.firstElementChild.cloneNode(true);
        setField(card, 'account', id);
        setField(card, 'password', password);
        card.querySelector('[data-check-time]').textContent = checkTime || '暂未提供';
        return card;
      });
      list.replaceChildren(...cards);
      list.hidden = cards.length === 0;
      previous = snapshot;
    } catch {
      list.replaceChildren();
      list.hidden = true;
      previous = '';
      status.textContent = '暂时无法读取本次更新列表，请稍后重试。';
    } finally {
      loading = false;
    }
  }

  document.addEventListener('click', event => {
    if (!event.target.closest('[data-shared-apple-id-open]')) return;
    dialog.showModal();
    refresh();
  });
  setInterval(() => {
    if (dialog.open && !document.hidden) refresh();
  }, 5 * 60 * 1000);
})();
