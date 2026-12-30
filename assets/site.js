const inAppBrowser = /MicroMessenger|(?:^|[\s(])QQ(?:\/|\s|$)/i.test(navigator.userAgent);
if (inAppBrowser) document.documentElement.dataset.inAppBrowser = "true";

document.addEventListener('DOMContentLoaded', () => {
  const article = document.querySelector('main .article-content');
  if (!article || document.documentElement.hasAttribute('data-allow-copy')) return;

  // Only reader pages run this script. The editor preview keeps text selectable.
  const main = article.closest('main');
  main.dataset.copyRestricted = '';
  const exempt = 'input, textarea, select, [contenteditable="true"], dialog, video, audio, iframe, button';
  function inControl(node) {
    const element = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    return element?.closest?.(exempt);
  }
  function blockCopy(event) {
    if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      if (main.contains(event.target) && !inControl(event.target)) event.preventDefault();
      return;
    }
    // Select All and drags from outside the article can have both ends outside main.
    for (let i = 0; i < selection.rangeCount; i++) {
      const range = selection.getRangeAt(i);
      if (range.intersectsNode(main) && !inControl(range.commonAncestorContainer)) {
        event.preventDefault();
        return;
      }
    }
  }
  document.addEventListener('copy', blockCopy, true);
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c') blockCopy(event);
  }, true);
  for (const type of ['selectstart','contextmenu']) {
    main.addEventListener(type, event => {
      if (!inControl(event.target)) event.preventDefault();
    }, true);
  }
});
