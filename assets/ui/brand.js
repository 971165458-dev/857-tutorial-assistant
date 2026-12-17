(() => {
  if (document.documentElement.dataset.inAppBrowser) return;

  document.querySelector(".home-resources").insertAdjacentHTML("afterbegin", `
    <div class="site-title">
      <img src="assets/logo.jpg" width="128" height="128" alt="">
      <span>857</span>
    </div>
  `);
})();
