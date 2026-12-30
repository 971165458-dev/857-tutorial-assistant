(() => {
  if (document.documentElement.dataset.inAppBrowser) return;

  const grid = document.getElementById('password-grid');
  const template = document.getElementById('password-card-template');
  const updated = document.getElementById('password-updated');
  const countdown = document.getElementById('password-countdown');
  const error = document.getElementById('password-error');
  const localPreview = location.protocol === 'file:';
  const file = localPreview
    ? new URL('https://971165458-dev.github.io/857-tutorial-assistant/daily-password.json')
    : new URL('../../daily-password.json', document.currentScript.src);
  if (localPreview) {
    error.textContent = '无法连接线上密码数据，请稍后重试或打开线上密码页。';
  }
  const groups = new Set(['抖音', '飞机', '推特']);
  const dateInBeijing = value => new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Shanghai'}).format(value);
  let lastReadDate = '';
  let loading = false;
  let lastAttempt = 0;

  async function showPasswords() {
    if (loading) return;
    loading = true;
    lastAttempt = Date.now();
    try {
      const response = await fetch(file, { cache: 'no-store' });
      if (!response.ok) throw new Error('Password file unavailable');
      const data = await response.json();
      const entries = Object.entries(data.passwords ?? {});
      if (!entries.length) {
        grid.textContent = '暂无使用密码的文章';
        lastReadDate = dateInBeijing(new Date());
        error.hidden = true;
        return;
      }
      const cards = entries.map(([name, password]) => {
        const card = template.content.firstElementChild.cloneNode(true);
        card.querySelector('h2').textContent = name;
        card.querySelector('code').textContent = password;
        const button = card.querySelector('button');
        const label = button.querySelector('span');
        let reset;
        button.addEventListener('click', async () => {
          const title = groups.has(name) ? name + '通用教程密码' : name.endsWith('密码') ? name : name + '密码';
          clearTimeout(reset);
          try {
            await navigator.clipboard.writeText(title + '：' + password);
            label.textContent = '已复制';
          } catch {
            label.textContent = '复制失败';
          }
          reset = setTimeout(() => { label.textContent = '复制'; }, 1200);
        });
        return card;
      });
      const lastUpdated = new Date(data.updatedAt);
      updated.textContent = new Intl.DateTimeFormat('zh-CN', {
        timeZone:'Asia/Shanghai', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', hour12:false,
      }).format(lastUpdated);
      lastReadDate = dateInBeijing(lastUpdated);
      grid.replaceChildren(...cards);
      error.hidden = true;
    } catch {
      error.hidden = false;
    } finally {
      loading = false;
    }
  }

  function updateCountdown() {
    const now = Date.now();
    const offset = 8 * 3600000;
    const next = (Math.floor((now + offset) / 86400000) + 1) * 86400000 - offset;
    const seconds = Math.max(0, Math.floor((next - now) / 1000));
    countdown.textContent = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
      .map(value => String(value).padStart(2, '0')).join(':');
    if (lastReadDate !== dateInBeijing(now) && now - lastAttempt >= 60000) showPasswords();
  }

  showPasswords();
  updateCountdown();
  setInterval(updateCountdown, 1000);
})();
