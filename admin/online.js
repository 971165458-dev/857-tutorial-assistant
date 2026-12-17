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
  async function key(group, revision) {
    const {passwords} = JSON.parse(await read('daily-password.json', revision));
    if (typeof passwords?.[group] !== 'string') throw new Error('当前密码组缺少密码。');
    return crypto.subtle.importKey('raw',await hash(passwords[group]),'AES-GCM',false,['encrypt','decrypt']);
  }

  async function commit(files, revision, headline) {
    const parent = await request(repo + '/git/commits/' + revision);
    const tree = await request(repo + '/git/trees', {
      method:'POST',
      data:{
        base_tree:parent.tree.sha,
        tree:Object.entries(files).map(([path, content]) => ({path,content,mode:'100644',type:'blob'})),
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
      if (latest === saved.sha) return {oid:saved.sha, url:saved.html_url};
      if (latest && latest !== revision) throw new Error('提交期间 main 分支有更新，请保留草稿后重试。');
      throw error;
    }
    return {oid:saved.sha, url:saved.html_url};
  }

  async function listPages() {
    const revision = await head();
    const {tree} = await request(repo + '/git/trees/' + revision + '?recursive=1');
    const paths = tree.map(item => item.path).filter(path =>
      /^(?:index\.html|(?:articles|contact|navigation|passwords|services)\/index\.html|articles\/[a-z\d-]+\/index\.html|(?:telegram|x|tiktok)\/(?:tutorials\/)?index\.html)$/.test(path));
    return Promise.all(paths.map(async path => {
      const html = await read(path,revision);
      return {path,title:html.match(/<title>([^<]*)<\/title>/i)?.[1].split(' · ')[0] || path};
    }));
  }

  async function editPage(path, method, data) {
    const revision = await head();
    const html = await read(path, revision);
    const currentVersion = await version(html);
    const locked = html.match(encrypted);
    if (method === 'GET') {
      if (!locked) return {html,version:currentVersion};
      const payload = bytes(locked[3]);
      const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:payload.slice(0,12)},await key(locked[2],revision),payload.slice(12));
      return {html,markdown:decode.decode(plain),version:currentVersion};
    }

    if (currentVersion !== data.version) throw new Error('仓库里的页面已有新版本。请保留草稿后重新打开页面。');
    let next = data.html;
    if (locked) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const payload = new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(locked[2],revision),text.encode(data.markdown)));
      const encryptedBody = new Uint8Array(iv.length + payload.length);
      encryptedBody.set(iv);
      encryptedBody.set(payload,iv.length);
      next = html.replace(encrypted, (_, open, _group, _payload, close) => open + base64(encryptedBody) + close);
    }
    if (typeof next !== 'string' || !/^<!doctype html>/i.test(next) || !/<\/html>\s*$/i.test(next)) throw new Error('请输入完整的 HTML 页面。');
    if (next === html) return {version:currentVersion, unchanged:true};
    return {version:await version(next),commit:await commit({[path]:next},revision,'更新教程助手页面 ' + path)};
  }

  async function newTutorial({title, slug, platform}) {
    title = title.trim();
    if (!title || !/^[a-z\d][a-z\d-]{0,62}$/.test(slug) || !groups.includes(platform)) {
      throw new Error('请填写标题、英文路径和所属平台。');
    }
    const revision = await head();
    const path = 'articles/' + slug + '/index.html';
    const parent = platform + '/tutorials/index.html';
    const [existing, listing] = await Promise.all([read(path,revision,true),read(parent,revision)]);
    if (existing !== null) throw new Error('这个教程路径已存在。');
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
    page.body.dataset.page = 'directory';
    const stylesheet = page.createElement('link');
    stylesheet.rel = 'stylesheet';
    stylesheet.href = '../../assets/directory.css';
    page.head.append(stylesheet);
    const main = page.querySelector('main');
    main.classList.add('directory-panel');
    main.querySelector('h1').textContent = title;
    const article = page.createElement('article');
    article.className = 'article-content';
    article.textContent = '请编辑教程正文。';
    const back = main.querySelector('.guide-back');
    back.href = '../../' + parent;
    const updatedList = listing.replace(/(<ul class="tutorial-list">[\s\S]*?)(<\/ul>)/, (_, start, end) => start + '\n      ' + item.outerHTML + '\n    ' + end);
    list.replaceWith(article);
    const files = {[path]:'<!doctype html>\n' + page.documentElement.outerHTML + '\n', [parent]:updatedList};
    return {path,commit:await commit(files,revision,'新增教程 ' + slug)};
  }

  window.onlineEditor = {
    async authorize(pem) {
      signingKey = await importKey(pem);
      try {
        access = null;
        await head();
      } catch (error) {
        signingKey = undefined;
        access = null;
        throw error;
      }
    },
    async api(url, method, data) {
      const route = new URL(url, location.href);
      if (route.pathname === '/api/pages') return listPages();
      if (route.pathname === '/api/page') return editPage(route.searchParams.get('path'),method,data);
      if (route.pathname === '/api/tutorial') return newTutorial(data);
      throw new Error('该后台操作不可用。');
    },
  };
})();
