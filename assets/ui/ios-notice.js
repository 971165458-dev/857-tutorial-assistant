(() => {
  if (document.documentElement.dataset.inAppBrowser) return;

  function setupIosNotice(trigger) {
    document.body.insertAdjacentHTML("beforeend", `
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
  `);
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

  const trigger = document.querySelector("[data-ios-target]");
  if (trigger) setupIosNotice(trigger);
})();
