const inAppBrowser = /MicroMessenger|(?:^|[\s(])QQ(?:\/|\s|$)/i.test(navigator.userAgent);
if (inAppBrowser) document.documentElement.dataset.inAppBrowser = "true";

document.addEventListener('DOMContentLoaded', () => {
  const article = document.querySelector('main .article-content');
  if (!article || document.documentElement.hasAttribute('data-allow-copy')) return;

  // Only reader pages run this script. The editor preview keeps text selectable.
  const main = article.closest('main');
  main.dataset.copyRestricted = '';
  const exempt = 'input, textarea, select, [contenteditable="true"], dialog, video, audio, iframe, button';
  function restricted(node) {
    const element = node?.nodeType === Node.TEXT_NODE ? node.parentElement : node;
    return main.contains(element) && !element.closest(exempt);
  }
  function blockCopy(event) {
    if (event.target.closest(exempt)) return;
    const selection = window.getSelection();
    if (restricted(selection?.anchorNode) || restricted(selection?.focusNode) ||
        (selection?.isCollapsed && restricted(event.target))) event.preventDefault();
  }
  document.addEventListener('copy', blockCopy);
  document.addEventListener('keydown', event => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'c') blockCopy(event);
  });
  main.addEventListener('contextmenu', event => {
    if (restricted(event.target)) event.preventDefault();
  });
});
