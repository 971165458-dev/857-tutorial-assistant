const inAppBrowser = /MicroMessenger|(?:^|[\s(])QQ(?:\/|\s|$)/i.test(navigator.userAgent);
if (inAppBrowser) document.documentElement.dataset.inAppBrowser = "true";

const browserGuide = `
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
`;

const contactLinks = `
<nav class="guide-links guide-contacts" aria-label="购买与售后联系方式">
  <a href="https://tool.gljlw.com/qq/?qq=971165458" target="_blank" rel="noopener noreferrer">
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <g id="qq-penguin">
        <path d="M12 3.5c-3.2 0-5 2.3-5 5.3v1L4.7 14a1.4 1.4 0 0 0 2 1.7l.5-.3c.4 1.7 1.1 2.7 2 3.2l-1 1a.7.7 0 0 0 .5 1.2h6.6a.7.7 0 0 0 .5-1.2l-1-1c.9-.5 1.6-1.5 2-3.2l.5.3a1.4 1.4 0 0 0 2-1.7L17 9.8v-1c0-3-1.8-5.3-5-5.3Z"/>
        <path d="M7.1 10.5c3.2 2 6.6 2 9.8 0M10.3 8.4h.1m3.2 0h.1"/>
      </g>
    </svg>
    <span>售后QQ</span>
  </a>
  <a href="https://tool.gljlw.com/qq/?qq=1226407713" target="_blank" rel="noopener noreferrer">
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#qq-penguin"/></svg>
    <span>买号QQ</span>
  </a>
  <a href="https://qm.qq.com/q/NtUAtCibi6" target="_blank" rel="noopener noreferrer">
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="9" cy="8" r="3"/><path d="M3 19v-1a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v1m2-14a3 3 0 0 1 0 6m4 8v-1a4 4 0 0 0-3-3.9"/></svg>
    <span>买号Q群</span>
  </a>
  <a href="https://t.me/dianbaodashen1" target="_blank" rel="noopener noreferrer">
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m21 4-4 16-5.5-5-4 3 .5-5-4.5-2.2L21 4ZM8 13l9-5"/></svg>
    <span>Tg频道</span>
  </a>
</nav>
`;

const resourceLinks = `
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
`;

const iosNoticeMarkup = `
<dialog id="ios-notice" class="account-guide ios-notice" aria-labelledby="ios-notice-title">
    <h2 id="ios-notice-title" tabindex="-1" autofocus>iOS 软件下载须知</h2>
    <ol>
      <li>共享账号只能在 App Store 登录，不能在设置中登录。</li>
      <li>请务必按照教程操作，千万不要使用我们的账号登录 iCloud(设置)！否则你的设备有可能被锁死！未按教程操作导致的任何损失本站概不负责。</li>
    </ol>
    <div class="ios-notice-actions">
      <form method="dialog">
        <button type="submit" class="guide-back">返回</button>
      </form>
      <button type="button" class="ios-confirm" id="ios-confirm" disabled>了解（3 秒）</button>
    </div>
  </dialog>
`;

function showBrowserGuide() {
  document.body.insertAdjacentHTML("afterbegin", browserGuide);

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

function setupIosNotice(trigger) {
  document.body.insertAdjacentHTML("beforeend", iosNoticeMarkup);
  const iosNotice = document.querySelector('#ios-notice');
  const iosConfirm = document.querySelector('#ios-confirm');
  let iosTimer;

  trigger.addEventListener('click', () => {
    if (iosNotice.open) return;

    clearInterval(iosTimer);
    iosConfirm.disabled = true;
    iosConfirm.textContent = '了解（3 秒）';
    iosNotice.showModal();
    const deadline = performance.now() + 3000;
    iosTimer = setInterval(() => {
      const remaining = Math.ceil((deadline - performance.now()) / 1000);
      if (remaining > 0) {
        iosConfirm.textContent = `了解（${remaining} 秒）`;
        return;
      }
      clearInterval(iosTimer);
      iosConfirm.textContent = '了解';
      iosConfirm.disabled = false;
    }, 1000);
  });

  iosNotice.addEventListener('close', () => {
    if (!iosNotice.open) clearInterval(iosTimer);
  });
  iosConfirm.addEventListener('click', () => {
    if (iosNotice.open && !iosConfirm.disabled) location.assign(trigger.dataset.iosTarget);
  });
}

document.addEventListener("DOMContentLoaded", () => {
  if (inAppBrowser) {
    showBrowserGuide();
    return;
  }
  if (document.body.dataset.page !== "home") {
    document.body.insertAdjacentHTML("afterbegin", contactLinks);
    document.body.insertAdjacentHTML("beforeend", resourceLinks);
  }

  const iosDownload = document.querySelector("[data-ios-target]");
  if (iosDownload) setupIosNotice(iosDownload);
});
