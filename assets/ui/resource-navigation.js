(() => {
  if (document.documentElement.dataset.inAppBrowser) return;

  document.body.insertAdjacentHTML("beforeend", `
  <nav class="guide-links guide-resources" aria-label="站点导航与服务">
    <a href="https://www.ash857.cc.cd/#navigation" target="_blank" rel="noopener noreferrer">
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="9"/><path d="m15.5 8.5-2 5-5 2 2-5 5-2Z"/></svg>
      <span>网址导航</span>
    </a>
    <a href="https://www.ash857.cc.cd/#services" target="_blank" rel="noopener noreferrer">
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/></svg>
      <span>更多服务</span>
    </a>
  </nav>
  `);
})();
