(() => {
  if (document.documentElement.dataset.inAppBrowser) return;

  const status = document.querySelector('[data-password-status]');
  const grid = document.querySelector('[data-password-groups]');
  const file = new URL('../../daily-password.json', document.currentScript.src);
  const labels = { 抖音: 'TikTok', 飞机: 'Telegram（纸飞机）', 推特: 'X（推特）' };

  async function showPasswords() {
    try {
      const response = await fetch(file, { cache: 'no-store' });
      if (!response.ok) throw new Error('Password file unavailable');
      const data = await response.json();
      for (const [group, password] of Object.entries(data.passwords)) {
        const card = document.createElement('section');
        card.className = 'directory-card';
        const title = document.createElement('h2');
        title.textContent = labels[group] ?? group;
        const value = document.createElement('code');
        value.className = 'directory-badge';
        value.textContent = password;
        card.append(title, value);
        grid.append(card);
      }
      const updated = new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Shanghai', dateStyle: 'medium', timeStyle: 'short',
      }).format(new Date(data.updatedAt));
      status.textContent = '最近更新 ' + updated + '（北京时间）';
    } catch {
      status.textContent = '密码读取失败，请稍后刷新页面。';
    }
  }
  showPasswords();
})();
