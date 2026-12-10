(() => {
  if (document.documentElement.dataset.inAppBrowser) return;

  document.body.insertAdjacentHTML("afterbegin", `
  <header class="site-title">
      <img src="assets/logo.jpg" width="128" height="128" alt="">
      <span>857海外号商</span>
    </header>
  `);
})();
