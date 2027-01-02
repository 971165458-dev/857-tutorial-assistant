const byId = id => document.getElementById(id);
const pages = byId('pages');
const search = byId('search');
const preview = byId('preview');
const source = byId('source');
const status = byId('status');
const dialog = byId('create');
const cardEditor = byId('card-editor');
const guideEditor = byId('guide-editor');
const guideActions = byId('guide-actions');
const removeGuide = byId('remove-guide-option');
const token = document.querySelector('[name="editor-token"]').content;
const online = token === '__EDITOR_TOKEN__';
const autoPublish = online || document.querySelector('[name="auto-publish"]').content === 'true';
const commitLink = byId('commit-link');
let active = null;
let selected = null;
let visual = true;
let dirty = false;
let visualDirty = false;
let opening = 0;
let pending = 0;
let submitting = false;
let mainMode = false;
let mainUnsaved = false;
let unmountMain;
const mainCanvas = byId('main-article-editor');
const mainModeButton = byId('main-editor-mode');
const submitChanges = byId('submit-changes');
submitChanges.hidden = !online;
if (online) {
  byId('save').classList.remove('primary');
  byId('save').textContent = '保留草稿';
}

function updateSubmit() {
  submitChanges.textContent = pending ? '提交到 GitHub（' + pending + '）' : '提交到 GitHub';
  submitChanges.disabled = submitting || (!pending && !dirty);
}

function guideList() {
  return preview.contentDocument?.querySelector('[data-account-options], body[data-page="device"] main > .account-options, body[data-page="tutorials"] main > .tutorial-list');
}

function guideOption(element) {
  const option = element?.closest('.account-option');
  return option && guideList()?.contains(option) ? option : null;
}

function selectElement(element) {
  finishTextEdit();
  selected?.removeAttribute('data-admin-selected');
  selected = element;
  if (selected) selected.dataset.adminSelected = '';
  guideEditor.hidden = true;
  removeGuide.disabled = !guideOption(selected);
  updateMenuActions();
}

async function api(url, method = 'GET', data) {
  if (online) return window.onlineEditor.api(url, method, data);
  const response = await fetch(url, {
    method,
    headers: { 'x-editor-token': token, 'content-type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const payload = await response.json();
  if (!response.ok) throw new Error(payload.error);
  return payload;
}

async function loadPages(refresh = false) {
  const list = await api(refresh ? '/api/pages?refresh=1' : '/api/pages');
  const parser = new DOMParser();
  const groups = { '教程文章': [], '三级菜单': [], '引导与列表': [], '站点页面': [] };
  for (const { title, path } of list) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'page-link';
    button.dataset.path = path;
    button.textContent = path === 'index.html' ? '网站首页' : parser.parseFromString(title, 'text/html').body.textContent;
    if (path.includes('/tutorials/')) {
      const platform = {telegram:'Telegram',x:'X',tiktok:'TikTok'}[path.split('/')[0]];
      button.textContent = platform + ' · ' + (path.endsWith('/ios.html') ? '苹果' : '安卓(鸿蒙)');
      groups['三级菜单'].push(button);
      continue;
    }
    const group = /^articles\/[^/]+\//.test(path) ? '教程文章' :
      path === 'articles/downloads.html' || /^(telegram|x|tiktok)\//.test(path) ? '引导与列表' : '站点页面';
    groups[group].push(button);
  }
  pages.replaceChildren(...Object.entries(groups).map(([name, buttons]) => {
    const section = document.createElement('section');
    section.className = 'page-group';
    const heading = document.createElement('h2');
    heading.textContent = name;
    section.append(heading, ...buttons);
    return section;
  }));
  byId('menu-article').replaceChildren(new Option('自定义链接', ''), ...groups['教程文章'].map(
    button => new Option(button.textContent, '../../' + button.dataset.path)
  ));
  filterPages();
}

function filterPages() {
  const query = search.value.trim().toLowerCase();
  for (const group of pages.children) {
    for (const button of group.querySelectorAll('button')) {
      button.hidden = ![button.textContent, button.dataset.path].some(text => text.toLowerCase().includes(query));
    }
    group.hidden = !group.querySelector('button:not([hidden])');
  }
}
search.addEventListener('input', filterPages);

function markDirty() {
  dirty = true;
  if (visual) visualDirty = true;
  byId('save').disabled = false;
  status.textContent = '有未保存的修改';
  updateSubmit();
}

function finishTextEdit() {
  selected?.removeAttribute('contenteditable');
  selected?.querySelector('.account-name[contenteditable="true"]')?.removeAttribute('contenteditable');
}

function capture() {
  if (!visualDirty) return;
  finishTextEdit();
  const documentCopy = preview.contentDocument.documentElement.cloneNode(true);
  for (const marker of documentCopy.querySelectorAll('[data-admin-preview], [data-admin-selected]')) {
    if (marker.hasAttribute('data-admin-preview')) marker.remove();
    else marker.removeAttribute('data-admin-selected');
  }
  if (active.encrypted) {
    const article = documentCopy.querySelector('[data-article-content]');
    for (const image of article.querySelectorAll('[data-preview-src]')) {
      image.setAttribute('src', image.dataset.previewSrc);
      delete image.dataset.previewSrc;
    }
    source.value = article.innerHTML.trim() + '\n';
  } else {
    source.value = '<!doctype html>\n' + documentCopy.outerHTML + '\n';
  }
  visualDirty = false;
}

function render() {
  const doc = new DOMParser().parseFromString(active.encrypted ? active.html : source.value, 'text/html');
  if (active.encrypted) {
    const article = doc.querySelector('[data-article-content]');
    const rendered = doc.createElement('template');
    rendered.innerHTML = article.hasAttribute('data-html-source') ? source.value : marked.parse(source.value);
    article.replaceChildren(rendered.content);
    article.hidden = false;
    doc.querySelector('[data-unlock]')?.remove();
    const site = new URL(online ? '../' : '/site/', location.href);
    for (const image of article.querySelectorAll('img[src^="/"]:not([src^="//"])')) {
      image.dataset.previewSrc = image.getAttribute('src');
      image.src = new URL(image.dataset.previewSrc.slice(1), site).href;
    }
  }
  const base = doc.createElement('base');
  base.dataset.adminPreview = '';
  base.href = new URL((online ? '../' : '/site/') + active.path, location.href).href;
  const policy = doc.createElement('meta');
  policy.dataset.adminPreview = '';
  policy.httpEquiv = 'Content-Security-Policy';
  policy.content = "default-src 'none'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; base-uri 'self'; form-action 'none'";
  const style = doc.createElement('style');
  style.dataset.adminPreview = '';
  style.textContent = '.page-guide {animation:none !important} [data-admin-selected] {outline:2px solid #2471be; outline-offset:2px}';
  doc.head.prepend(policy, base, style);
  selected = null;
  cardEditor.hidden = true;
  guideEditor.hidden = true;
  guideActions.hidden = true;
  removeGuide.disabled = true;
  byId('edit').disabled = true;
  byId('selection').textContent = '点击预览中的文字进行选择';
  preview.srcdoc = '<!doctype html>' + doc.documentElement.outerHTML;
}

function showMode() {
  const article = /^articles\/[^/]+\/index\.html$/.test(active.path);
  mainModeButton.hidden = !article;
  mainModeButton.textContent = mainMode ? '页面预览' : '主站编辑';
  byId('save').textContent = mainMode && !online ? '保存设置' : online ? '保留草稿' : '保存页面';
  mainCanvas.hidden = !mainMode;
  byId('mode').hidden = mainMode;
  byId('save').hidden = mainMode && online;
  if (mainMode) {
    source.hidden = byId('stage').hidden = byId('toolbar').hidden = true;
    guideActions.hidden = guideEditor.hidden = cardEditor.hidden = true;
    mountArticleCanvas();
    return;
  }
  unmountMain?.();
  unmountMain = undefined;
  source.hidden = visual;
  byId('stage').hidden = !visual;
  byId('toolbar').hidden = !visual;
  if (!visual) cardEditor.hidden = true;
  if (!visual) {
    guideActions.hidden = true;
    guideEditor.hidden = true;
  }
  byId('mode').textContent = visual ? (active.encrypted ? '正文源码' : 'HTML 源码') : '可视化编辑';
  if (visual) render();
}

function mountArticleCanvas() {
  unmountMain?.();
  const shell = new DOMParser().parseFromString(active.encrypted ? active.html : source.value,'text/html');
  const body = shell.querySelector('.article-content');
  const heading = shell.querySelector('main h1');
  const cover = shell.querySelector('.article-cover');
  let savedMarkdown = active.encrypted ? source.value : body.innerHTML.trim();
  const site = new URL(online ? '../' : '/site/', location.href);
  const articleUrl = new URL(active.path, site);
  const resolveMedia = url => {
    if (url.startsWith('/') && !url.startsWith('//')) return new URL(url.slice(1),site).href;
    return URL.canParse(url,articleUrl) ? new URL(url,articleUrl).href : '';
  };
  unmountMain = window.mountMainTutorialEditor(mainCanvas, {
    title:heading.textContent,
    md:savedMarkdown,
    description:shell.querySelector('meta[name="description"]')?.content ?? '',
    cover:cover?.getAttribute('src') ?? '',
    resolveMedia,
    onChange:() => { mainUnsaved = true; },
    onSave:async article => {
      try {
        heading.textContent = article.title;
        shell.title = article.title + ' · 857 教程助手';
        const meta = shell.querySelector('meta[name="description"]') ?? shell.createElement('meta');
        meta.name = 'description';
        meta.content = article.description;
        if (article.description) shell.head.append(meta);
        else meta.remove();
        const existingCover = shell.querySelector('.article-cover');
        if (article.cover) {
          if (!isWebAddress(article.cover) && !/^data:image\/(?:png|jpeg|webp|gif);base64,[a-z\d+/]+=*$/i.test(article.cover)) {
            throw new Error('请使用图片网址或上传图片。');
          }
          const image = existingCover ?? shell.createElement('img');
          image.classList.add('article-cover');
          image.setAttribute('src',article.cover);
          image.alt = '';
          if (!existingCover) body.before(image);
        } else existingCover?.remove();
        if (active.encrypted) {
          active.html = '<!doctype html>\n' + shell.documentElement.outerHTML + '\n';
          source.value = article.md;
        } else {
          if (article.md !== savedMarkdown) body.innerHTML = marked.parse(article.md);
          source.value = '<!doctype html>\n' + shell.documentElement.outerHTML + '\n';
        }
        dirty = true;
        await saveDraft();
        savedMarkdown = article.md;
        mainUnsaved = false;
      } catch (error) {
        status.textContent = error.message;
      }
    },
  });
}

function unfinishedCanvas() {
  return mainMode && (mainUnsaved || Boolean(mainCanvas.querySelector('[data-item-save]')));
}

async function openPage(path) {
  const request = ++opening;
  status.textContent = '正在打开页面…';
  let page;
  try {
    page = await api('/api/page?path=' + encodeURIComponent(path));
  } catch (error) {
    if (request === opening) throw error;
    return;
  }
  if (request !== opening) return;
  byId('copy-setting').hidden = !/^articles\/[a-z\d-]+\/index\.html$/.test(path);
  allowCopy.checked = /<html\b[^>]*\sdata-allow-copy(?:=|\s|>)/i.test(page.html);
  const settings = byId('password-settings');
  settings.hidden = !online || !/^articles\/[a-z\d-]+\/index\.html$/.test(path);
  const group = page.html.match(/id="encrypted-article" data-password-group="([^"]+)"/)?.[1];
  settings.textContent = group ? '密码设置 · ' + group : '密码设置';
  byId('delete-article').hidden = !/^articles\/(?!ash[79]\/)[a-z0-9-]+\/index\.html$/.test(path);
  active = { path, version:page.version, encrypted:page.markdown !== undefined, html:page.html };
  pages.querySelector('[aria-current]')?.removeAttribute('aria-current');
  const item = pages.querySelector(`[data-path="${CSS.escape(path)}"]`);
  item?.setAttribute('aria-current', 'page');
  byId('title').textContent = item?.textContent ?? path;
  source.value = active.encrypted ? page.markdown : page.html;
  visual = true;
  mainMode = /^articles\/[^/]+\/index\.html$/.test(path) && Boolean(window.mountMainTutorialEditor);
  mainUnsaved = false;
  dirty = false;
  visualDirty = false;
  byId('mode').disabled = false;
  byId('save').disabled = true;
  updateSubmit();
  showMode();
  commitLink.hidden = true;
  status.textContent = online ? (pending ? '草稿已保留，等待统一提交' : '编辑保留在当前页面') :
    active.encrypted ? '加密正文 · 保存时重新加密' : autoPublish ? '保存后推送到 GitHub' : '本机编辑';
}

function showSaved(result, localMessage) {
  if (result.commit) {
    commitLink.href = result.commit.url;
    commitLink.hidden = false;
    status.textContent = result.localCopyFailed ? '已推送到 GitHub，本机副本未更新' : '已推送到 GitHub，等待网站发布';
  } else {
    status.textContent = result.unchanged ? '页面没有变化' : localMessage;
  }
}

preview.addEventListener('load', () => {
  const doc = preview.contentDocument;
  guideActions.hidden = !visual || !guideList();
  updateMenuActions();
  doc.addEventListener('input', markDirty);
  doc.addEventListener('click', event => {
    if (event.target.closest('a, button')) event.preventDefault();
    if (active?.encrypted && !event.target.closest('[data-article-content]')) return;
    if (event.target.isContentEditable && selected?.contains(event.target)) return;
    const card = event.target.closest('a.directory-card');
    const next = card ?? guideOption(event.target) ?? event.target.closest('h1, h2, h3, h4, p, li, blockquote, a, figcaption, button');
    if (!next) return;
    selectElement(next);
    byId('edit').disabled = Boolean(card);
    cardEditor.hidden = !card;
    const heading = card?.querySelector('h2, h3');
    if (card) {
      cardEditor.reset();
      cardEditor.elements.name.value = heading?.textContent.trim() ?? '';
      cardEditor.elements.link.value = card.getAttribute('href') ?? '';
      cardEditor.elements.image.value = card.querySelector('img')?.getAttribute('src') ?? '';
      byId('card-error').textContent = '';
    }
    const label = (heading ?? next).textContent.trim().replace(/\s+/g, ' ');
    byId('selection').textContent = '已选中：' + (label.length > 26 ? label.slice(0, 26) + '…' : label || '空内容');
  });
});

function isWebAddress(value) {
  return URL.canParse(value, location.href) &&
    ['http:', 'https:'].includes(new URL(value, location.href).protocol);
}

function updateMenuActions() {
  const home = guideList()?.hasAttribute('data-account-options');
  const menu = guideList()?.matches('ul');
  const row = home ? guideOption(selected) : menu && guideOption(selected)?.closest('li');
  for (const id of ['edit-menu','menu-up','menu-down']) byId(id).hidden = !menu && !home;
  byId('edit-menu').textContent = home ? '编辑按钮' : '编辑菜单项';
  byId('edit-menu').disabled = !row;
  byId('menu-up').disabled = !row || !row.previousElementSibling;
  byId('menu-down').disabled = !row || !row.nextElementSibling;
  byId('add-guide-option').textContent = home ? '新增首页按钮' : menu ? '新增菜单项' : '新增引导按钮';
  removeGuide.textContent = menu ? '移除菜单项' : '删除选中按钮';
  removeGuide.title = menu ? '只移除入口，保留教程文章' : '';
}

function moveMenuItem(up) {
  const row = guideList()?.hasAttribute('data-account-options') ? guideOption(selected) : guideOption(selected)?.closest('li');
  if (!row) return;
  const neighbor = up ? row.previousElementSibling : row.nextElementSibling;
  if (!neighbor) return;
  finishTextEdit();
  if (up) neighbor.before(row);
  else neighbor.after(row);
  selected.scrollIntoView({block:'nearest'});
  updateMenuActions();
  markDirty();
}
byId('menu-up').onclick = () => moveMenuItem(true);
byId('menu-down').onclick = () => moveMenuItem(false);

const articlePicker = byId('menu-article');
articlePicker.onchange = () => {
  guideEditor.elements.link.value = articlePicker.value;
  if (articlePicker.value) guideEditor.elements.name.value = articlePicker.selectedOptions[0].textContent;
};
guideEditor.elements.link.oninput = () => { articlePicker.value = ''; };

function showGuideForm(editing) {
  finishTextEdit();
  guideEditor.reset();
  const home = guideList().hasAttribute('data-account-options');
  for (const field of ['subtitle','icon','file']) guideEditor.elements[field].closest('label').hidden = !home;
  byId('menu-article-label').hidden = !guideList().matches('ul');
  guideEditor.dataset.mode = editing ? 'edit' : 'add';
  guideEditor.querySelector('[type="submit"]').textContent = editing ? '应用到预览' : '添加到预览';
  if (editing) {
    guideEditor.elements.name.value = home ? selected.querySelector('.account-name > span')?.textContent ?? '' : selected.textContent.trim();
    if (home) {
      guideEditor.elements.subtitle.value = selected.querySelector('small')?.textContent ?? '';
      guideEditor.elements.icon.value = selected.querySelector('img')?.getAttribute('src') ?? '';
    }
    guideEditor.elements.link.value = selected.getAttribute('href') || '';
    articlePicker.value = guideEditor.elements.link.value;
    if (articlePicker.selectedIndex < 0) articlePicker.value = '';
  }
  byId('guide-error').textContent = '';
  guideEditor.hidden = false;
  guideEditor.elements.name.focus();
}
byId('edit-menu').onclick = () => showGuideForm(true);
byId('add-guide-option').onclick = () => showGuideForm(false);
byId('cancel-guide-option').addEventListener('click', () => {
  guideEditor.hidden = true;
  byId('add-guide-option').focus();
});
guideEditor.addEventListener('submit', async event => {
  event.preventDefault();
  const list = guideList();
  if (!list) return;
  const name = guideEditor.elements.name.value.trim();
  const link = guideEditor.elements.link.value.trim();
  if (!name || !link || !isWebAddress(link)) {
    byId('guide-error').textContent = '请填写按钮名称以及网页链接或相对路径。';
    return;
  }
  const doc = list.ownerDocument;
  const editing = guideEditor.dataset.mode === 'edit';
  const option = editing ? guideOption(selected) : doc.createElement('a');
  if (!option) return;
  if (list.hasAttribute('data-account-options')) {
    let src;
    const submit = guideEditor.querySelector('[type=submit]');
    submit.disabled = true;
    try {
      src = await imageSource(guideEditor.elements.icon.value.trim(),guideEditor.elements.file.files[0]);
    } catch (error) {
      byId('guide-error').textContent = error.message;
      return;
    } finally {
      submit.disabled = false;
    }
    if (guideEditor.hidden || list !== guideList() || (editing && selected !== option)) return;
    const badge = option.querySelector('.account-icon') ?? doc.createElement('span');
    badge.classList.add('account-icon');
    badge.setAttribute('aria-hidden','true');
    if (src) {
      const icon = doc.createElement('img');
      icon.setAttribute('src',src);
      icon.alt = '';
      badge.replaceChildren(icon);
    } else badge.textContent = Array.from(name)[0];
    const label = doc.createElement('span');
    label.className = 'account-name';
    const title = doc.createElement('span');
    title.textContent = name;
    const subtitle = doc.createElement('small');
    subtitle.textContent = guideEditor.elements.subtitle.value.trim();
    label.append(title,subtitle);
    option.replaceChildren(badge,label);
    if (!editing) list.append(option);
  } else if (editing) {
    option.textContent = name;
  } else if (list.matches('ul')) {
    const item = doc.createElement('li');
    option.textContent = name;
    item.append(option);
    list.append(item);
  } else {
    const label = doc.createElement('span');
    label.className = 'account-name';
    label.textContent = name;
    option.append(label);
    list.append(option);
  }
  option.classList.add('account-option');
  option.setAttribute('href', link);
  selectElement(option);
  cardEditor.hidden = true;
  byId('edit').disabled = false;
  byId('selection').textContent = '已选中：' + name;
  guideEditor.hidden = true;
  option.scrollIntoView({ block:'nearest' });
  byId('add-guide-option').focus({ preventScroll:true });
  markDirty();
});
removeGuide.addEventListener('click', () => {
  const option = guideOption(selected);
  if (!option) return;
  if (guideList().hasAttribute('data-account-options') && !confirm('移除这个首页按钮？对应页面和教程会保留。')) return;
  selectElement(null);
  const item = option.closest('li');
  if (item?.parentElement === guideList()) item.remove();
  else option.remove();
  byId('edit').disabled = true;
  byId('selection').textContent = '选择预览中的内容或按钮';
  byId('add-guide-option').focus();
  markDirty();
});

async function imageSource(src,file) {
  if (file?.size) {
    if (file.size > 1024 * 1024 || !['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)) {
      throw new Error('请上传 1 MB 以内的 PNG、JPEG、WebP 或 GIF 图片。');
    }
    return new Promise((resolve,reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('无法读取图片，请重试。'));
      reader.readAsDataURL(file);
    });
  }
  if (src && !isWebAddress(src) && !/^data:image\/(?:png|jpeg|webp|gif);base64,[a-z\d+/]+=*$/i.test(src)) {
    throw new Error('请填写图片网址或相对路径，或直接上传图片。');
  }
  return src;
}

cardEditor.addEventListener('submit', async event => {
  event.preventDefault();
  const card = selected;
  if (!card?.matches('a.directory-card')) return;
  const { name, link, image, file } = Object.fromEntries(new FormData(cardEditor));
  const title = name.trim();
  const href = link.trim();
  let src = image.trim();
  const error = byId('card-error');
  error.textContent = '';
  if (!title || !href || !isWebAddress(href)) {
    error.textContent = '请填写名称以及网页链接或相对路径。';
    return;
  }
  try {
    src = await imageSource(src,file);
  } catch (failure) {
    error.textContent = failure.message;
    return;
  }
  if (card !== selected || !visual || cardEditor.hidden) return;
  let heading = card.querySelector('h2, h3');
  if (!heading) {
    heading = card.ownerDocument.createElement('h3');
    (card.querySelector('.directory-card-heading') ?? card).append(heading);
  }
  heading.textContent = title;
  card.setAttribute('href', href);
  let picture = card.querySelector('img');
  if (src) {
    if (!picture) {
      picture = card.ownerDocument.createElement('img');
      picture.alt = '';
      picture.loading = 'lazy';
      (card.querySelector('.directory-card-heading') ?? card).prepend(picture);
    }
    if (picture.hasAttribute('srcset') && picture.getAttribute('src') !== src) picture.removeAttribute('srcset');
    picture.setAttribute('src', src);
  } else {
    picture?.remove();
  }
  cardEditor.elements.image.value = src;
  cardEditor.elements.file.value = '';
  byId('selection').textContent = '已选中：' + title;
  markDirty();
});

byId('edit').addEventListener('click', () => {
  if (!selected) return;
  if (guideOption(selected) && guideList().hasAttribute('data-account-options')) return showGuideForm(true);
  const text = selected.querySelector('.account-name') ?? selected;
  text.contentEditable = 'true';
  text.focus();
});

byId('toolbar').addEventListener('click', event => {
  const view = event.target.dataset.view;
  if (view) {
    byId('stage').dataset.view = view;
    for (const button of byId('toolbar').querySelectorAll('[data-view]')) {
      button.setAttribute('aria-pressed', String(button.dataset.view === view));
    }
    return;
  }
  const tag = event.target.dataset.element;
  if (!tag || !active) return;
  const doc = preview.contentDocument;
  const block = doc.createElement(tag === 'button' ? 'a' : tag);
  if (['a','button','img'].includes(tag)) {
    const address = prompt(tag === 'img' ? '图片网址或相对路径' : '超链接地址');
    if (!address?.trim()) return;
    let target = address.trim();
    if (!isWebAddress(target)) {
      status.textContent = '请输入网页链接或相对路径';
      return;
    }
    if (active.encrypted && !/^(?:https?:|\/|#)/i.test(target)) {
      const site = new URL(online ? '../' : '/site/', location.href);
      const resolved = new URL(target, doc.baseURI);
      if (!resolved.href.startsWith(site.href)) {
        status.textContent = '请输入站内路径或完整的网页链接';
        return;
      }
      target = '/' + resolved.href.slice(site.href.length);
    }
    if (tag === 'img') {
      block.setAttribute('src', target);
      block.alt = prompt('图片说明') || '';
    } else {
      block.setAttribute('href', target);
      block.textContent = prompt('链接文字') || (tag === 'button' ? '立即下载' : '查看链接');
      if (tag === 'button') block.title = '教程按钮';
    }
  } else if (tag === 'section') {
    block.className = 'tutorial-section';
    block.append(doc.createElement('h2'), doc.createElement('p'));
    block.firstElementChild.textContent = '板块标题';
    block.lastElementChild.textContent = '编辑板块内容';
  } else if (tag !== 'hr') {
    block.textContent = tag === 'h2' ? '新标题' : '编辑正文';
  }
  const article = doc.querySelector('.article-content') ?? doc.querySelector('main') ?? doc.body;
  finishTextEdit();
  article.insertBefore(block, article.querySelector(':scope > .guide-back'));
  block.scrollIntoView({ block:'nearest' });
  markDirty();
});

source.addEventListener('input', markDirty);
mainModeButton.addEventListener('click', () => {
  if (unfinishedCanvas() && !confirm('还有未保留的画布改动，切换后会放弃这些改动。继续？')) return;
  capture();
  mainMode = !mainMode;
  mainUnsaved = false;
  visual = true;
  showMode();
});
byId('mode').addEventListener('click', () => {
  capture();
  visual = !visual;
  showMode();
});
byId('home-settings').onclick = () => {
  search.value = '';
  filterPages();
  if (active?.path === 'index.html' && !visual) byId('mode').click();
  else pages.querySelector('[data-path="index.html"]')?.click();
};
pages.addEventListener('click', async event => {
  const path = event.target.closest('[data-path]')?.dataset.path;
  if (!path || path === active?.path || submitting) return;
  if ((unfinishedCanvas() || (!online && dirty)) && !confirm('放弃尚未保存的修改？')) return;
  try {
    if (online && dirty) await saveDraft();
    await openPage(path);
  }
  catch (error) { status.textContent = error.message; }
});

const allowCopy = byId('allow-copy');
allowCopy.addEventListener('change', () => {
  dirty = true;
  byId('save').disabled = false;
  status.textContent = (allowCopy.checked ? '允许复制' : '禁止复制') + (online ? '，提交后生效' : '，保存后生效');
  updateSubmit();
});

// Apply the per-article setting after capturing the preview or canvas, without
// rewriting encrypted content or reserializing the rest of the document.
function capturePage() {
  capture();
  if (byId('copy-setting').hidden) return;
  const page = active.encrypted ? active.html : source.value;
  const html = page.replace(/<html\b[^>]*>/i, tag => {
    const clean = tag.replace(/\sdata-allow-copy(?:="[^"]*"|='[^']*')?(?=\s|>)/i, '');
    return allowCopy.checked ? clean.slice(0,-1) + ' data-allow-copy="">' : clean;
  });
  if (active.encrypted) active.html = html;
  else source.value = html;
}

async function saveDraft() {
  capturePage();
  const current = active;
  const revision = source.value;
  const data = current.encrypted ?
    {version:current.version,html:current.html,markdown:revision} : {version:current.version,html:revision};
  const result = await api('/api/page?path=' + encodeURIComponent(current.path), 'PUT', data);
  pending = result.pending ?? pending;
  if (active === current) {
    current.version = result.version;
    dirty = visualDirty || source.value !== revision;
    byId('save').disabled = !dirty;
    showSaved(result, online ? '草稿已保留，等待统一提交' : '已保存到本机工作区');
  }
  updateSubmit();
}

byId('save').addEventListener('click', async () => {
  if (online) {
    try { await saveDraft(); }
    catch (error) { status.textContent = error.message; }
    return;
  }
  capturePage();
  const save = byId('save');
  save.disabled = true;
  commitLink.hidden = true;
  status.textContent = autoPublish ? '正在保存并推送…' : '正在保存…';
  try {
    const revision = source.value;
    const current = active;
    const data = { version:current.version, html:current.encrypted ? current.html : revision, ...(current.encrypted ? {markdown:revision} : {}) };
    const result = await api('/api/page?path=' + encodeURIComponent(current.path), 'PUT', data);
    if (active !== current) return;
    active.version = result.version;
    dirty = visualDirty || source.value !== revision;
    save.disabled = !dirty;
    showSaved(result, '已保存到本机工作区');
    if (dirty) status.textContent += '，还有新修改未保存';
  } catch (error) {
    save.disabled = false;
    status.textContent = error.message;
  }
});

byId('new').addEventListener('click', async () => {
  if (submitting || ((unfinishedCanvas() || (!online && dirty)) && !confirm('放弃尚未保存的修改？'))) return;
  try {
    if (online && dirty) await saveDraft();
  } catch (error) {
    status.textContent = error.message;
    return;
  }
  byId('create-status').textContent = '';
  dialog.showModal();
});
byId('cancel').addEventListener('click', () => dialog.close());
byId('create-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = event.submitter;
  button.disabled = true;
  try {
    const data = Object.fromEntries(new FormData(form));
    const result = await api('/api/tutorial', 'POST', data);
    if (online) pending = result.pending;
    search.value = '';
    await loadPages();
    await openPage(result.path);
    form.reset();
    dialog.close();
    showSaved(result, online ? '新教程已加入草稿，提交后发布' : '教程已创建并加入平台列表');
  } catch (error) {
    byId('create-status').textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
window.addEventListener('beforeunload', event => {
  if (dirty || pending || unfinishedCanvas()) event.preventDefault();
});

// Resolve links relative to each page, including the iOS notice button.
async function linkedPages(target) {
  const site = new URL(online ? '../' : '/site/', location.href);
  const destination = new URL('./', new URL(target, site));
  const changes = [];
  for (const {dataset:{path}} of pages.querySelectorAll('.page-link')) {
    if (/^articles\/[^/]+\//.test(path)) continue;
    const {html,version} = await api('/api/page?path=' + encodeURIComponent(path));
    const page = new DOMParser().parseFromString(html, 'text/html');
    const base = new URL(path, site);
    let updated = html;
    let serialize = false;
    for (const link of page.querySelectorAll('a[href],button[data-ios-target]')) {
      const value = link.dataset.iosTarget || link.getAttribute('href');
      if (!URL.canParse(value, base)) continue;
      const url = new URL(value, base);
      if (url.origin !== destination.origin ||
          url.pathname.replace(/\/(index\.html)?$/, '') !== destination.pathname.slice(0,-1)) continue;
      const row = link.closest('.tutorial-list > li');
      const entry = row && row.childElementCount === 1 ? row : link;
      const markup = entry.outerHTML;
      // Preserve formatting when undoing a new tutorial in the same batch.
      const inserted = '\n      ' + markup + '\n    ';
      if (row && updated.includes(inserted + '</ul>')) updated = updated.replace(inserted + '</ul>', '</ul>');
      else if (updated.includes(markup) && updated.indexOf(markup) === updated.lastIndexOf(markup)) updated = updated.replace(markup, '');
      else serialize = true;
      entry.remove();
    }
    if (serialize) updated = '<!doctype html>\n' + page.documentElement.outerHTML + '\n';
    if (updated !== html) changes.push({path,version,html:updated});
  }
  return changes;
}

const passwordDialog = byId('password-dialog');
const groupSelect = byId('password-group');
const groupPassword = byId('group-password');
const groupName = byId('group-name');
const passwordForm = byId('password-form');
const protectionUrl = () => '/api/protection?path=' + encodeURIComponent(active.path);
function updatePasswordForm() {
  const creating = groupSelect.value === ':new';
  const locked = Boolean(groupSelect.value);
  byId('group-name-label').hidden = !creating;
  byId('group-password-label').hidden = !locked;
  groupName.required = groupPassword.required = creating;
  groupPassword.placeholder = creating ? '输入四位数字' : '留空沿用该组密码';
  groupPassword.value = '';
  byId('password-error').textContent = '';
  byId('group-impact').textContent = !locked ? '提交后任何人都能直接阅读正文。' :
    creating ? '若要给这篇文章单独设密码，请为它新建一个组。' :
    '填写新密码会同时修改该组所有文章的密码。仅想加入该组，请留空。';
}
groupSelect.onchange = updatePasswordForm;
byId('password-settings').onclick = async () => {
  if (submitting || !active) return;
  if (unfinishedCanvas()) {
    status.textContent = '请先在画布中保留草稿，再设置文章密码。';
    return;
  }
  const submit = passwordForm.querySelector('[type=submit]');
  passwordForm.reset();
  groupSelect.replaceChildren(new Option('正在读取…',''));
  updatePasswordForm();
  byId('password-article').textContent = byId('title').textContent;
  submit.disabled = true;
  passwordDialog.showModal();
  try {
    if (dirty) await saveDraft();
    const {current,groups} = await api(protectionUrl());
    groupSelect.replaceChildren(new Option('公开阅读（无需密码）',''),
      ...groups.map(group => new Option(group.name + '（' + group.count + ' 篇）',group.name)),
      new Option('＋ 新建密码组',':new'));
    groupSelect.value = current;
    updatePasswordForm();
    submit.disabled = false;
  } catch (error) {
    byId('password-error').textContent = error.message;
  }
};
byId('password-cancel').onclick = () => passwordDialog.close();
passwordDialog.onclose = () => passwordForm.reset();
passwordForm.onsubmit = async event => {
  event.preventDefault();
  const button = event.submitter;
  const create = groupSelect.value === ':new';
  const group = create ? groupName.value.trim() : groupSelect.value;
  const password = groupPassword.value.trim();
  if (password && !create && !confirm('确认更新「' + group + '」组全部文章的今日密码？')) return;
  button.disabled = true;
  try {
    const result = await api(protectionUrl(),'PUT',{group,password,create});
    pending = result.pending;
    updateSubmit();
    if (result.changed) {
      await openPage(active.path);
      status.textContent = '密码设置已暂存，提交到 GitHub 后生效。';
    }
    passwordDialog.close();
  } catch (error) {
    byId('password-error').textContent = error.message;
  } finally {
    button.disabled = false;
  }
};

const deletion = byId('delete-dialog');
const confirmDelete = byId('delete-confirm');
byId('delete-article').addEventListener('click', () => {
  if (!active || submitting) return;
  byId('delete-name').textContent = byId('title').textContent + '（' + active.path + '）';
  byId('delete-description').textContent = '将移除文章和列表中的对应入口，放弃这篇文章的未保存修改。' +
    (online ? '点击「提交到 GitHub」后才会在线上生效。' : autoPublish ? '确认后立即推送到 GitHub。' : '确认后立即删除本机文章。');
  byId('delete-error').textContent = '';
  deletion.showModal();
});
byId('delete-cancel').onclick = () => deletion.close();
deletion.oncancel = event => { if (confirmDelete.disabled) event.preventDefault(); };
confirmDelete.onclick = async () => {
  const {path,version} = active;
  confirmDelete.disabled = byId('delete-cancel').disabled = true;
  try {
    const changes = await linkedPages(path);
    const result = await api('/api/tutorial', 'DELETE', {path,version,changes});
    pending = result.pending ?? pending;
    dirty = mainUnsaved = visualDirty = false;
    search.value = '';
    await loadPages();
    await openPage('articles/ash7/index.html');
    deletion.close();
    showSaved(result, online && pending ? '删除已暂存，提交后生效' : '文章已移除');
  } catch (error) {
    byId('delete-error').textContent = error.message;
  } finally {
    confirmDelete.disabled = byId('delete-cancel').disabled = false;
    updateSubmit();
  }
};

submitChanges.addEventListener('click', async () => {
  if (submitting) return;
  if (unfinishedCanvas()) {
    status.textContent = '请先保存当前板块，再点击画布里的「保留草稿」。';
    return;
  }
  submitting = true;
  const workspace = document.querySelector('.workspace');
  const sidebar = document.querySelector('.sidebar');
  workspace.inert = sidebar.inert = true;
  byId('mode').disabled = byId('save').disabled = true;
  updateSubmit();
  let result;
  try {
    const path = active?.path ?? 'articles/ash7/index.html';
    if (dirty) await saveDraft();
    status.textContent = '正在提交全部草稿…';
    result = await api('/api/submit', 'POST');
    pending = result.pending;
    await loadPages(true);
    const button = pages.querySelector(`[data-path="${CSS.escape(path)}"]`);
    await openPage(button ? path : 'articles/ash7/index.html');
    showSaved(result, '全部草稿已提交');
  } catch (error) {
    if (result?.commit) {
      showSaved(result, '');
      status.textContent = '已提交到 GitHub，页面列表刷新失败';
    } else {
      status.textContent = error.message;
    }
  } finally {
    workspace.inert = sidebar.inert = false;
    submitting = false;
    byId('mode').disabled = !active;
    byId('save').disabled = !dirty;
    updateSubmit();
  }
});

async function start() {
  await loadPages();
  await openPage('articles/ash7/index.html');
}
if (online) {
  const auth = byId('github-auth');
  const message = byId('github-auth-status');
  auth.addEventListener('cancel', event => event.preventDefault());
  byId('github-auth-form').addEventListener('submit', async event => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = event.submitter;
    const keyFile = form.elements.pem.files[0];
    form.reset();
    button.disabled = true;
    message.textContent = '正在连接 GitHub…';
    try {
      await window.onlineEditor.authorize(await keyFile.text());
      await start();
      auth.close();
    } catch (error) {
      message.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  auth.showModal();
} else {
  start().catch(error => { status.textContent = error.message; });
}

const navigationDialog = byId('navigation-dialog');
const navigationForm = byId('navigation-form');
const navigationStatus = byId('navigation-status');
const navigationSave = navigationForm.querySelector('[type=submit]');
const navigationCancel = byId('navigation-cancel');
let navigationVersion;
navigationSave.textContent = online ? '保留草稿' : autoPublish ? '保存并推送' : '保存导航';
byId('navigation-settings').onclick = async () => {
  if (submitting) return;
  navigationForm.reset();
  navigationStatus.textContent = '';
  navigationSave.disabled = true;
  navigationDialog.showModal();
  try {
    const {links,version} = await api('/api/navigation');
    navigationVersion = version;
    for (const input of navigationForm.querySelectorAll('input')) input.value = links[input.name] ?? '';
    navigationSave.disabled = false;
  } catch (error) {
    navigationStatus.textContent = error.message;
  }
};
navigationCancel.onclick = () => navigationDialog.close();
navigationDialog.oncancel = event => { if (navigationCancel.disabled) event.preventDefault(); };
navigationForm.onsubmit = async event => {
  event.preventDefault();
  const links = {};
  for (const input of navigationForm.querySelectorAll('input')) {
    const value = input.value.trim();
    if (!value || !isWebAddress(value) || /[\s\\]/.test(value)) {
      navigationStatus.textContent = input.labels[0].textContent + '：请填写有效的 HTTP、HTTPS 网址或站内路径。';
      input.focus();
      return;
    }
    links[input.name] = value;
  }
  navigationSave.disabled = navigationCancel.disabled = true;
  try {
    const result = await api('/api/navigation','PUT',{version:navigationVersion,links});
    pending = result.pending ?? pending;
    updateSubmit();
    navigationDialog.close();
    showSaved(result, online ? '导航已暂存，点击「提交到 GitHub」后生效' : '导航已保存');
  } catch (error) {
    navigationStatus.textContent = error.message;
  } finally {
    navigationSave.disabled = navigationCancel.disabled = false;
  }
};
