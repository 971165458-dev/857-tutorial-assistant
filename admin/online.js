(() => {
  const repository = '971165458-dev/857-tutorial-assistant';
  const appId = '4208905';
  const github = 'https://api.github.com/';
  const repo = 'repos/' + repository;
  const text = new TextEncoder();
  const decode = new TextDecoder();
  const groups = ['telegram','x','tiktok'];
  const encrypted = /(<script type="application\/octet-stream" id="encrypted-article" data-password-group="([^"]+)">\s*)([\w+/]+={0,2})(\s*<\/script>)/;
  let signingKey;
  let access;
  let fetchingAccess;
  let snapshot;
  const drafts = new Map();
  const navPath = 'assets/navigation.json';

  async function request(route, {method = 'GET', raw = false, data, allowMissing = false, authorization, denied} = {}) {
    const response = await fetch(github + route, {
      method, cache:'no-store', signal:AbortSignal.timeout(25000),
      headers: {
        Authorization:'Bearer ' + (authorization ?? await installationToken()),
        Accept:raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json',
        ...(data ? {'Content-Type':'application/json'} : {}),
      },
      body:data ? JSON.stringify(data) : undefined,
    });
    if (response.status === 404 && allowMissing) return null;
    if ([400,401,403,404,409,422].includes(response.status) && denied) {
      throw new Error(denied + '（GitHub ' + response.status + '）');
    }
    if (response.status === 401 || response.status === 403) {
      throw new Error('GitHub 拒绝访问教程助手仓库（' + response.status + '）。');
    }
    if (!response.ok) throw new Error('GitHub 请求失败，请稍后重试。');
    return raw ? response.text() : response.json();
  }

  const head = async () => (await request(repo + '/git/ref/heads/main')).object.sha;
  const read = (path, revision, allowMissing = false) =>
    request(repo + '/contents/' + path.split('/').map(encodeURIComponent).join('/') + '?ref=' + revision, {raw:true, allowMissing});
  function useRevision(revision) {
    if (snapshot?.revision !== revision) snapshot = {revision, files:new Map(), paths:null};
    return snapshot;
  }

  function cachedRead(path, current) {
    if (!current.files.has(path)) {
      const pending = read(path, current.revision).catch(error => {
        current.files.delete(path);
        throw error;
      });
      current.files.set(path, pending);
    }
    return current.files.get(path);
  }

  function rememberCommit(files, parent, revision) {
    const previous = snapshot?.revision === parent ? snapshot.files : [];
    snapshot = {revision, files:new Map(previous), paths:null};
    for (const [path, content] of Object.entries(files)) snapshot.files.set(path, Promise.resolve(content));
  }
  const bytes = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
  function base64(value) {
    let buffer = '';
    for (let start = 0; start < value.length; start += 8192) {
      buffer += String.fromCharCode(...value.subarray(start,start+8192));
    }
    return btoa(buffer);
  }

  function der(tag, value) {
    const length = value.length;
    const size = length < 128 ? [length] : length < 256 ? [0x81, length] : [0x82, length >> 8, length & 255];
    return Uint8Array.from([tag, ...size, ...value]);
  }

  async function importKey(pem) {
    const match = pem.trim().match(/^-----BEGIN (RSA PRIVATE KEY|PRIVATE KEY)-----([\s\S]+)-----END \1-----$/);
    if (!match) throw new Error('请选择有效的 GitHub App .pem 密钥文件。');
    try {
      let key = bytes(match[2].replace(/\s/g, ''));
      if (match[1] === 'RSA PRIVATE KEY') {
        // PKCS#8 wraps the PKCS#1 key with its RSA algorithm identifier.
        const rsa = [0x30,0x0d,0x06,0x09,0x2a,0x86,0x48,0x86,0xf7,0x0d,0x01,0x01,0x01,0x05,0x00];
        key = der(0x30, [0x02,0x01,0x00,...rsa,...der(0x04,key)]);
      }
      return await crypto.subtle.importKey('pkcs8',key,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
    } catch {
      throw new Error('无法读取该密钥，请选择 GitHub 下载的 .pem 文件。');
    }
  }

  const base64url = value => base64(value).replace(/=+$/, '').replace(/\+/g,'-').replace(/\//g,'_');
  async function refreshToken() {
    const now = Math.floor(Date.now() / 1000);
    const header = base64url(text.encode(JSON.stringify({alg:'RS256',typ:'JWT'})));
    const claims = base64url(text.encode(JSON.stringify({iat:now-60,exp:now+8*60,iss:appId})));
    const payload = header + '.' + claims;
    const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5',signingKey,text.encode(payload));
    const authorization = payload + '.' + base64url(new Uint8Array(signature));
    const app = await request('app',{
      authorization,
      denied:'GitHub 未接受这把私钥。请从 Ash857-Biogg（4208905）的 Private keys 下载或选择已有的 .pem',
    });
    if (String(app.id) !== appId) throw new Error('这把密钥不属于 Ash857-Biogg（4208905）。');
    const installation = await request(repo + '/installation',{
      authorization, allowMissing:true,
      denied:'密钥验证已通过，但 GitHub 拒绝读取教程助手的 App 安装信息',
    });
    if (!installation) throw new Error('这个 GitHub App 尚未获准访问 857-tutorial-assistant 仓库。');
    access = await request('app/installations/' + installation.id + '/access_tokens',{
      method:'POST', authorization,
      data:{repositories:[repository.split('/')[1]], permissions:{contents:'write'}},
      denied:'密钥验证已通过，但 GitHub 拒绝签发仓库写入令牌。请检查教程助手已加入安装范围，且 Contents 为 Read and write',
    });
    return access.token;
  }

  async function installationToken() {
    if (access?.token && Date.parse(access.expires_at) > Date.now()+60000) return access.token;
    if (!signingKey) throw new Error('请先导入 GitHub App 密钥。');
    fetchingAccess ??= refreshToken().finally(() => { fetchingAccess = null; });
    return fetchingAccess;
  }

  const hash = value => crypto.subtle.digest('SHA-256', text.encode(value));
  const version = async value =>
    Array.from(new Uint8Array(await hash(value)), byte => byte.toString(16).padStart(2,'0')).join('');
  async function key(group, current) {
    const {passwords} = JSON.parse(await cachedRead('daily-password.json', current));
    if (typeof passwords?.[group] !== 'string') throw new Error('当前密码组缺少密码。');
    return crypto.subtle.importKey('raw',await hash(passwords[group]),'AES-GCM',false,['encrypt','decrypt']);
  }

  async function commit(files, revision, headline) {
    const parent = await request(repo + '/git/commits/' + revision);
    const tree = await request(repo + '/git/trees', {
      method:'POST',
      data:{
        base_tree:parent.tree.sha,
        tree:Object.entries(files).map(([path, content]) => ({path,...(content === null ? {sha:null} : {content}),mode:'100644',type:'blob'})),
      },
      denied:'GitHub 拒绝写入教程文件。请检查 App 的 Contents 写入权限',
    });
    const saved = await request(repo + '/git/commits', {
      method:'POST',
      data:{message:headline, tree:tree.sha, parents:[revision]},
      denied:'GitHub 拒绝创建提交',
    });
    try {
      await request(repo + '/git/refs/heads/main', {
        method:'PATCH',
        data:{sha:saved.sha, force:false},
        denied:'GitHub 拒绝更新 main 分支。请检查分支规则是否允许该 App 写入',
      });
    } catch (error) {
      const latest = await head().catch(() => null);
      if (latest !== saved.sha) {
        if (latest && latest !== revision) throw new Error('提交期间 main 分支有更新，请保留草稿后重试。');
        throw error;
      }
    }
    rememberCommit(files, revision, saved.sha);
    return {oid:saved.sha, url:saved.html_url};
  }

  async function listPages(refresh) {
    const current = refresh || !snapshot ? useRevision(await head()) : snapshot;
    if (!current.paths || refresh) {
      const {tree} = await request(repo + '/git/trees/' + current.revision + '?recursive=1');
      current.paths = tree.map(item => item.path).filter(path =>
        /^(?:index\.html|articles\/downloads\.html|(?:articles|contact|navigation|passwords|services)\/index\.html|articles\/[a-z\d-]+\/index\.html|(?:telegram|x|tiktok)\/(?:index|tutorials\/(?:index|ios))\.html)$/.test(path));
      await cachedRead('daily-password.json', current);
      if (tree.some(item => item.path === navPath)) await cachedRead(navPath,current);
    }
    const paths = [...new Set([...current.paths,...drafts.keys()])].filter(path => path !== navPath && !drafts.get(path)?.deleted);
    return Promise.all(paths.map(async path => {
      const html = drafts.get(path)?.html ?? await cachedRead(path,current);
      return {path,title:html.match(/<title>([^<]*)<\/title>/i)?.[1].split(' · ')[0] || path};
    }));
  }

  async function pageDraft(path) {
    if (drafts.get(path)?.deleted) throw new Error('这篇文章已标记为删除。');
    if (drafts.has(path)) return drafts.get(path);
    const html = await cachedRead(path, snapshot);
    const locked = html.match(encrypted);
    if (!locked) return {base:html,html};
    const payload = bytes(locked[3]);
    const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:payload.slice(0,12)},await key(locked[2],snapshot),payload.slice(12));
    return {base:html,html,markdown:decode.decode(plain)};
  }

  async function editPage(path, method, data) {
    const {base,html,markdown} = await pageDraft(path);
    const currentVersion = await version(markdown ?? html);
    if (method === 'GET') return {html,markdown,version:currentVersion};
    if (currentVersion !== data.version) throw new Error('草稿已有新版本，请重新打开页面。');
    if (markdown !== undefined) {
      if (typeof data.markdown !== 'string') throw new Error('请输入教程正文。');
      const shell = data.html ?? html;
      if (typeof shell !== 'string' || shell.match(encrypted)?.[2] !== html.match(encrypted)?.[2]) throw new Error('加密文章的密码组不能在正文编辑中修改。');
      drafts.set(path, {base,html:shell,markdown:data.markdown});
    } else {
      if (typeof data.html !== 'string' || !/^<!doctype html>/i.test(data.html) || !/<\/html>\s*$/i.test(data.html)) throw new Error('请输入完整的 HTML 页面。');
      if (data.html === base) drafts.delete(path);
      else drafts.set(path, {base,html:data.html});
    }
    return {version:await version(data.markdown ?? data.html),pending:drafts.size};
  }

  // Keep the published manifest for decryption until all drafts commit together.
  const passwordChanges = new Map();
  const manifestPath = 'daily-password.json';
  const articlePath = /^articles\/[a-z\d-]+\/index\.html$/;
  async function passwordGroups() {
    const manifest = JSON.parse(await cachedRead(manifestPath,snapshot));
    const members = new Map();
    for (const path of new Set([...snapshot.paths,...drafts.keys()])) {
      if (!articlePath.test(path) || drafts.get(path)?.deleted) continue;
      const html = drafts.get(path)?.html ?? await cachedRead(path,snapshot);
      const group = html.match(encrypted)?.[2];
      if (!group) continue;
      if (!members.has(group)) members.set(group,[]);
      members.get(group).push(path);
    }
    return {manifest,members};
  }

  function changeProtection(article,group) {
    const page = new DOMParser().parseFromString(article.html,'text/html');
    const body = page.querySelector('article.article-content');
    if (!body) throw new Error('找不到文章正文。');
    let markdown = article.markdown;
    if (!group) {
      if (markdown === undefined) return article;
      body.innerHTML = body.hasAttribute('data-html-source') ? markdown : marked.parse(markdown);
      body.hidden = false;
      body.removeAttribute('data-article-content');
      body.removeAttribute('data-html-source');
      page.querySelectorAll('[data-unlock],#encrypted-article,script[src*="/article-unlock.js"],script[src*="/marked.umd.js"]').forEach(node => node.remove());
      markdown = undefined;
    } else if (markdown === undefined) {
      // Keep the optional dialog and its card template outside the encrypted text.
      const dialog = body.querySelector('#shared-apple-id-dialog');
      const card = body.querySelector('template[data-shared-apple-id-card]');
      if (dialog && card) {
        body.after(dialog,card);
        const widget = page.querySelector('script[src*="/shared-apple-ids.js"]');
        if (widget) widget.setAttribute('src','../../assets/ui/shared-apple-ids.js?v=groups-1');
      }
      markdown = body.innerHTML;
      body.replaceChildren();
      body.hidden = true;
      body.dataset.articleContent = '';
      body.dataset.htmlSource = '';
      body.before(document.getElementById('unlock-template').content.cloneNode(true));
      const payload = page.createElement('script');
      payload.type = 'application/octet-stream';
      payload.id = 'encrypted-article';
      payload.dataset.passwordGroup = group;
      payload.textContent = 'pending';
      body.before(payload);
      for (const file of ['vendor/marked.umd.js','ui/article-unlock.js?v=groups-1']) {
        const script = page.createElement('script');
        script.src = '../../assets/' + file;
        script.defer = true;
        page.head.append(script);
      }
    } else {
      page.getElementById('encrypted-article').dataset.passwordGroup = group;
    }
    const html = '<!doctype html>\n' + page.documentElement.outerHTML + '\n';
    if (group && html.match(encrypted)?.[2] !== group) throw new Error('保存密码组失败，请检查文章格式。');
    return {base:article.base,html,markdown};
  }

  async function protection(path,method,data) {
    if (!articlePath.test(path)) throw new Error('请选择教程文章。');
    const article = await pageDraft(path);
    const {manifest,members} = await passwordGroups();
    const current = article.html.match(encrypted)?.[2] ?? '';
    if (method === 'GET') return {current,groups:[...members].map(([name,paths]) => ({name,count:paths.length}))};
    const {group,password,create} = data;
    if (group && !/^[\p{L}\p{N}_ -]{1,32}$/u.test(group)) throw new Error('组名限 1–32 个字，可用文字、数字、空格、短横线和下划线。');
    if (create && (!group || members.has(group))) throw new Error('请输入尚未使用的分组名称。');
    if (!create && group && !members.has(group)) throw new Error('分组不存在。');
    if ((create || password) && !/^\d{4}$/.test(password)) throw new Error('请输入四位数字密码。');
    const changes = new Map();
    if (password && group) {
      for (const name of members.keys()) {
        if (name !== group && (passwordChanges.get(name) ?? manifest.passwords[name]) === password)
          throw new Error('密码与其他组重复，请换一个。');
      }
      for (const member of members.get(group) ?? []) changes.set(member,await pageDraft(member));
    }
    if (group !== current) changes.set(path,changeProtection(article,group));
    if (group && password) passwordChanges.set(group,password);
    for (const [key,value] of changes) drafts.set(key,value);
    return {pending:drafts.size,changed:changes.size};
  }

  async function submitDrafts() {
    if (!drafts.size) return {unchanged:true,pending:0};
    const pending = new Map(drafts);
    const revision = await head();
    const current = revision === snapshot.revision ? snapshot : {revision,files:new Map()};
    const affectsGroups = [...pending.values()].some(draft =>
      draft.base?.match(encrypted)?.[2] !== draft.html?.match(encrypted)?.[2]);
    const updateManifest = affectsGroups || passwordChanges.size > 0;
    if (updateManifest && revision !== snapshot.revision) throw new Error('仓库已更新。为避免覆盖最新密码，请先备份未提交的修改，再刷新后台重新设置。');
    const files = Object.fromEntries(await Promise.all([...pending].map(async ([path, draft]) => {
      const published = revision === snapshot.revision ? draft.base : await read(path,revision,true);
      if (published !== draft.base) throw new Error('远端页面已有更新，草稿已保留。请核对页面 ' + path + ' 后再提交。');
      if (draft.deleted) return [path,null];
      if (draft.markdown === undefined) return [path,draft.html];
      const locked = draft.html.match(encrypted);
      if (!locked) throw new Error('缺少加密文章模板。');
      const override = passwordChanges.get(locked[2]);
      const encryptionKey = override
        ? await crypto.subtle.importKey('raw',await hash(override),'AES-GCM',false,['encrypt'])
        : await key(locked[2],current);
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const payload = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},encryptionKey,text.encode(draft.markdown)));
      const encryptedBody = new Uint8Array(iv.length + payload.length);
      encryptedBody.set(iv);
      encryptedBody.set(payload,iv.length);
      return [path,draft.html.replace(encrypted, (_, open, _group, _payload, close) => open + base64(encryptedBody) + close)];
    })));
    if (updateManifest) {
      const {manifest,members} = await passwordGroups();
      const passwords = Object.fromEntries([...members.keys()].map(name => {
        const password = passwordChanges.get(name) ?? manifest.passwords[name];
        if (!/^\d{4}$/.test(password)) throw new Error('缺少有效的分组密码。');
        return [name,password];
      }));
      if (JSON.stringify(passwords) !== JSON.stringify(manifest.passwords)) {
        manifest.passwords = passwords;
        manifest.updatedAt = new Date().toISOString();
        files[manifestPath] = JSON.stringify(manifest,null,2) + '\n';
      }
    }
    const saved = await commit(files,revision,'更新教程助手页面');
    passwordChanges.clear();
    for (const path of pending.keys()) drafts.delete(path);
    return {commit:saved,pending:drafts.size};
  }

  async function deleteTutorial({path,version:expected,changes}) {
    if (!/^articles\/(?!ash[79]\/)[a-z0-9-]+\/index\.html$/.test(path) ||
        (!snapshot.paths.includes(path) && !drafts.has(path))) throw new Error('该页面不可删除。');
    const article = await pageDraft(path);
    if (await version(article.markdown ?? article.html) !== expected) throw new Error('文章已更新，请重新打开。');
    const updates = await Promise.all(changes.map(async change => {
      const {base,html} = await pageDraft(change.path);
      if (await version(html) !== change.version) throw new Error('列表已更新，请重试。');
      return [change.path, {base,html:change.html}];
    }));
    for (const [key,value] of updates) {
      if (value.html === value.base) drafts.delete(key);
      else drafts.set(key,value);
    }
    if (article.base === null) drafts.delete(path);
    else drafts.set(path,{base:article.base,deleted:true});
    return {pending:drafts.size};
  }

  async function newTutorial({title, slug, platform, device = 'both'}) {
    title = title.trim();
    if (!title || !/^[a-z\d][a-z\d-]{0,62}$/.test(slug) || !groups.includes(platform) || !['both','android','ios'].includes(device)) {
      throw new Error('请填写标题、英文路径和所属平台。');
    }
    const path = 'articles/' + slug + '/index.html';
    const parent = platform + '/tutorials/' + (device === 'ios' ? 'ios' : 'index') + '.html';
    if (snapshot.paths.includes(path) || drafts.has(path)) throw new Error('这个教程路径已存在。');
    const {base,html:listing} = await pageDraft(parent);
    const page = new DOMParser().parseFromString(listing,'text/html');
    const list = page.querySelector('.tutorial-list');
    if (!list) throw new Error('找不到平台教程列表。');
    const item = page.createElement('li');
    const link = page.createElement('a');
    link.className = 'account-option';
    link.href = '../../' + path;
    link.textContent = title;
    item.append(link);
    list.append(item);
    page.title = title + ' · 857 教程助手';
    const icon = page.querySelector('link[rel="icon"]') ?? page.createElement('link');
    icon.rel = 'icon';
    icon.type = 'image/jpeg';
    icon.setAttribute('sizes', '128x128');
    icon.href = '../../assets/logo.jpg';
    page.head.append(icon);
    page.body.dataset.page = 'directory';
    const stylesheet = page.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = '../../assets/directory.css?v=copy-2';
    page.querySelector('script[src*="/assets/site.js"]').src = '../../assets/site.js?v=copy-2';
    page.head.append(stylesheet);
    const main = page.querySelector('main');
    main.classList.add('directory-panel');
    main.querySelector('h1').textContent = title;
    const article = page.createElement('article');
    article.className = 'article-content';
    article.textContent = '请编辑教程正文。';
    const back = main.querySelector('.guide-back');
    back.href = '../../' + parent;
    const appendItem = html => {
      const updated = html.replace(/(<ul class="tutorial-list">[\s\S]*?)(<\/ul>)/, (_, start, end) => start + '\n      ' + item.outerHTML + '\n    ' + end);
      if (updated === html) throw new Error('找不到平台教程列表。');
      return updated;
    };
    const updates = new Map([[parent,{base,html:appendItem(listing)}]]);
    if (device === 'both') {
      const ios = platform + '/tutorials/ios.html';
      const other = await pageDraft(ios);
      updates.set(ios,{base:other.base,html:appendItem(other.html)});
      back.href = '../../' + platform + '/index.html';
    }
    list.replaceWith(article);
    drafts.set(path,{base:null,html:'<!doctype html>\n' + page.documentElement.outerHTML + '\n'});
    for (const [key,value] of updates) drafts.set(key,value);
    return {path,pending:drafts.size};
  }

  window.onlineEditor = {
    async authorize(pem) {
      signingKey = await importKey(pem);
      try {
        access = null;
        useRevision(await head());
      } catch (error) {
        signingKey = undefined;
        access = null;
        throw error;
      }
    },
    async api(url, method, data) {
      const route = new URL(url, location.href);
      if (route.pathname === '/api/navigation') {
        const base = await cachedRead(navPath,snapshot);
        const html = drafts.get(navPath)?.html ?? base;
        if (method === 'GET') return {links:JSON.parse(html),version:await version(html)};
        if (method !== 'PUT' || data.version !== await version(html)) throw new Error('导航已更新，请重新打开。');
        const next = JSON.stringify(data.links,null,2) + '\n';
        if (next === base) drafts.delete(navPath);
        else drafts.set(navPath,{base,html:next});
        return {pending:drafts.size,unchanged:next === html};
      }
      if (route.pathname === '/api/protection') return protection(route.searchParams.get('path'),method,data);
      if (route.pathname === '/api/pages') return listPages(route.searchParams.has('refresh'));
      if (route.pathname === '/api/page') return editPage(route.searchParams.get('path'),method,data);
      if (route.pathname === '/api/tutorial' && method === 'DELETE') return deleteTutorial(data);
      if (route.pathname === '/api/tutorial') return newTutorial(data);
      if (route.pathname === '/api/submit' && method === 'POST') return submitDrafts();
      throw new Error('该后台操作不可用。');
    },
  };
})();
