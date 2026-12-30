(() => {
  if (document.documentElement.dataset.inAppBrowser) return;

  document.body.insertAdjacentHTML("afterbegin", `
  <nav class="guide-links guide-contacts" aria-label="购买与售后联系方式">
    <a data-nav-key="support" data-fallback="https://tool.gljlw.com/qq/?qq=971165458" target="_blank" rel="noopener noreferrer">
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
        <g id="qq-penguin">
          <path d="M12 3.5c-3.2 0-5 2.3-5 5.3v1L4.7 14a1.4 1.4 0 0 0 2 1.7l.5-.3c.4 1.7 1.1 2.7 2 3.2l-1 1a.7.7 0 0 0 .5 1.2h6.6a.7.7 0 0 0 .5-1.2l-1-1c.9-.5 1.6-1.5 2-3.2l.5.3a1.4 1.4 0 0 0 2-1.7L17 9.8v-1c0-3-1.8-5.3-5-5.3Z"/>
          <path d="M7.1 10.5c3.2 2 6.6 2 9.8 0M10.3 8.4h.1m3.2 0h.1"/>
        </g>
      </svg>
      <span>售后QQ</span>
    </a>
    <a data-nav-key="sales" data-fallback="https://tool.gljlw.com/qq/?qq=1226407713" target="_blank" rel="noopener noreferrer">
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#qq-penguin"/></svg>
      <span>买号QQ</span>
    </a>
    <a data-nav-key="group" data-fallback="https://qm.qq.com/q/NtUAtCibi6" target="_blank" rel="noopener noreferrer">
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="9" cy="8" r="3"/><path d="M3 19v-1a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v1m2-14a3 3 0 0 1 0 6m4 8v-1a4 4 0 0 0-3-3.9"/></svg>
      <span>买号Q群</span>
    </a>
    <a data-nav-key="channel" data-fallback="https://t.me/dianbaodashen1" target="_blank" rel="noopener noreferrer">
      <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m21 4-4 16-5.5-5-4 3 .5-5-4.5-2.2L21 4ZM8 13l9-5"/></svg>
      <span>Tg频道</span>
    </a>
  </nav>
  `);
})();
