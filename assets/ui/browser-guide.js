(() => {
  if (!document.documentElement.dataset.inAppBrowser) return;

  function showBrowserGuide() {
    document.body.insertAdjacentHTML("afterbegin", `
  <main id="in-app-browser-gate" aria-labelledby="browser-guide-title" data-pagefind-ignore>
      <section class="browser-guide-card">
        <h1 id="browser-guide-title">请在浏览器中打开</h1>
        <p>请复制当前链接，然后打开手机浏览器，将链接粘贴到地址栏。</p>
        <button id="browser-guide-copy" type="button">复制链接</button>
        <label>
          当前链接
          <input id="browser-guide-url" type="text" readonly />
        </label>
        <p id="browser-guide-status" role="status"></p>
      </section>
    </main>
  `);

    const copy = document.getElementById("browser-guide-copy");
    const field = document.getElementById("browser-guide-url");
    const status = document.getElementById("browser-guide-status");
    field.value = window.location.href;

    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(field.value);
        status.textContent = "已复制，请在浏览器地址栏粘贴打开。";
      } catch {
        field.focus();
        field.select();
        status.textContent = "请长按选中的链接，手动复制。";
      }
    });
  }

  showBrowserGuide();
})();
