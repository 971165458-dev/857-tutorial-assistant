(() => {
  const form = document.querySelector('[data-unlock]');
  if (!form || document.documentElement.dataset.inAppBrowser) return;

  const status = form.querySelector('[role="status"]');
  const input = form.querySelector('input[name="password"]');
  const button = form.querySelector('button[type="submit"]');
  const content = document.querySelector('[data-article-content]');
  const root = new URL('../../', document.currentScript.src);
  const ciphertext = document.getElementById('encrypted-article').textContent.trim();
  const allowed = new Set('a b blockquote br code del div em figcaption figure h1 h2 h3 h4 h5 h6 hr i img li ol p pre section small span strong table tbody td th thead tr ul video iframe'.split(' '));
  const remove = new Set(['script', 'style', 'object', 'embed', 'template', 'noscript']);
  const frames = new Set(['www.youtube.com', 'www.youtube-nocookie.com', 'player.bilibili.com', 'embed.wave.video']);
  let unlocking = false;

  function updateButton() {
    button.disabled = unlocking || !input.value;
    button.textContent = unlocking ? '解锁中…' : '解锁文章';
  }
  input.addEventListener('input', () => {
    status.textContent = '';
    updateButton();
  });
  updateButton();

  function safeURL(input) {
    const value = input.trim().replace(/^(?:https?:)?\/\/(?:www\.)?ash857\.cc\.cd(?=\/|$)/i, '');
    if (value.startsWith('/blog/')) {
      const item = /^\/blog\/([a-z0-9-]+)\/?([?#].*)?$/i.exec(value);
      if (item) return new URL('articles/' + item[1] + '/index.html' + (item[2] ?? ''), root);
      return null;
    }
    if (value.startsWith('/#')) return new URL(value.slice(2) + '/index.html', root);
    if (value.startsWith('/') && !value.startsWith('//')) return new URL(value.slice(1), root);
    if (value.startsWith('#')) return new URL(value, window.location.href);
    if (/^(?:\.\.?\/)+[^/]/.test(value)) {
      const resolved = new URL(value, window.location.href);
      return resolved.href.startsWith(root.href) ? resolved : null;
    }
    if (!/^(https?:|mailto:)/i.test(value)) return null;
    try { return new URL(value); } catch { return null; }
  }

  function clean(parent, output) {
    for (const child of parent.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        output.append(document.createTextNode(child.textContent));
        continue;
      }
      const tag = child.localName;
      if (!tag || remove.has(tag)) continue;
      if (tag === 'button' && child.hasAttribute('data-shared-apple-id-open') && document.getElementById('shared-apple-id-dialog')) {
        const trigger = document.createElement('button');
        trigger.type = 'button';
        trigger.className = 'shared-apple-id-open';
        trigger.dataset.sharedAppleIdOpen = '';
        trigger.setAttribute('aria-haspopup','dialog');
        trigger.textContent = child.textContent;
        output.append(trigger);
        continue;
      }
      if (!allowed.has(tag)) { clean(child, output); continue; }
      const node = document.createElement(tag);
      for (const attr of ['href', 'src']) {
        const value = child.getAttribute(attr);
        if (!value || (attr === 'href' ? tag !== 'a' : !['img', 'iframe', 'video'].includes(tag))) continue;
        if (tag === 'img' && /^data:image\/(?:png|jpeg|webp|gif);base64,[a-z\d+/]+=*$/i.test(value)) {
          node.setAttribute('src', value);
          continue;
        }
        const url = safeURL(value);
        if (!url || (tag === 'iframe' && (url.protocol !== 'https:' || !frames.has(url.hostname)))) continue;
        node.setAttribute(attr, url.href);
      }
      if (tag === 'img' || tag === 'iframe') node.loading = 'lazy';
      if (tag === 'img') node.alt = child.getAttribute('alt') ?? '';
      if (tag === 'a' && child.title === '教程按钮') node.title = child.title;
      if (tag === 'img' && child.title === '教程海报') node.title = child.title;
      if (tag === 'iframe') {
        if (!node.hasAttribute('src')) continue;
        node.title = '视频';
        node.allowFullscreen = true;
        node.referrerPolicy = 'strict-origin-when-cross-origin';
      }
      if (tag === 'video') { node.controls = true; node.playsInline = true; }
      const color = child.style?.color;
      const align = child.style?.textAlign;
      if (/^(?:#[\da-f]{3,8}|rgba?\([\d.,\s]+\))$/i.test(color ?? '')) node.style.color = color;
      if (/^(left|center|right)$/.test(align ?? '')) node.style.textAlign = align;
      for (const name of child.classList) {
        if (/^(tutorial-[\w-]+|article-video|shared-apple-id-trigger)$/.test(name)) node.classList.add(name);
      }
      const layout = child.getAttribute('data-layout');
      if (node.classList.contains('tutorial-section') && /^(text|text-image|image-text|text-icon)$/.test(layout)) node.dataset.layout = layout;
      if (node.classList.contains('tutorial-section-icon')) {
        const icon = child.getAttribute('data-icon');
        if (icon && /^[a-z-]+$/.test(icon)) node.dataset.icon = icon;
      }
      clean(child, node);
      output.append(node);
    }
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!input.value || unlocking) return;
    unlocking = true;
    status.textContent = '';
    updateButton();
    try {
      const password = new FormData(form).get('password');
      const bytes = Uint8Array.from(atob(ciphertext), char => char.charCodeAt(0));
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password));
      const key = await crypto.subtle.importKey('raw', digest, 'AES-GCM', false, ['decrypt']);
      const source = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, key, bytes.slice(12));
      const raw = new TextDecoder().decode(source);
      const parsed = new DOMParser().parseFromString(content.hasAttribute('data-html-source') ? raw : marked.parse(raw), 'text/html');
      const nodes = document.createDocumentFragment();
      clean(parsed.body, nodes);
      content.replaceChildren(nodes);
      content.hidden = false;
      form.reset();
      form.hidden = true;
    } catch {
      status.textContent = '解锁失败，请核对文章密码。';
    } finally {
      unlocking = false;
      updateButton();
    }
  });
})();
