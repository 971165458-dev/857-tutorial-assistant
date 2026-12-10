(() => {
  if (document.documentElement.dataset.inAppBrowser) return;

  document.body.insertAdjacentHTML("beforeend", `
  <footer class="site-footer">
    <div class="announcement-header">
      <h2>网站公告</h2>
      <span>共 1 条</span>
    </div>
    <article class="announcement-entry">
      <div>
        <h3>不看JJ短10CM～不看JJ短10CM</h3>
        <time datetime="2026-08-14">2026/8/14</time>
      </div>
      <a href="https://www.ash857.cc.cd/blog/ash9" aria-label="查看详情：售前售后必看">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2.6"/></svg>
        <span>查看详情</span>
      </a>
    </article>
  </footer>
  `);
})();
