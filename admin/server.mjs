import { createServer } from 'node:http'
import { createHash, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto'
import { mkdir, readFile, readdir, rename, rm, rmdir, writeFile } from 'node:fs/promises'
import { dirname, extname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { branchHead, publishFiles, readPublishedFile } from './github.mjs'

const admin = fileURLToPath(new URL('./', import.meta.url))
const root = resolve(process.env.TUTORIAL_SITE_DIR || join(admin, '..'))
const autoPublish = process.env.TUTORIAL_LOCAL_ONLY !== '1'
const port = Number(process.env.PORT || 4178)
const host = '127.0.0.1:' + port
const token = randomBytes(32).toString('hex')
const types = { '.html':'text/html; charset=utf-8', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.gif':'image/gif', '.svg':'image/svg+xml', '.ico':'image/x-icon' }
const platforms = new Set(['telegram', 'x', 'tiktok'])
const encrypted = /(<script type="application\/octet-stream" id="encrypted-article" data-password-group="([^"]+)">\s*)([\w+/]+={0,2})(\s*<\/script>)/
const hash = data => createHash('sha256').update(data).digest()
const version = html => hash(html).toString('hex')
const encode = text => text.replace(/[&<>"]/g, char => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[char])

async function pages() {
  const articles = await readdir(join(root, 'articles'), { withFileTypes: true })
  const entries = await Promise.all(articles.filter(entry => entry.isDirectory() && /^[a-z\d-]+$/.test(entry.name)).map(async entry => {
    const folder = 'articles/' + entry.name
    return (await readdir(join(root,folder))).includes('index.html') ? folder + '/index.html' : null
  }))
  return [
    'index.html','navigation/index.html','services/index.html','contact/index.html','passwords/index.html','articles/index.html','articles/downloads.html',
    ...[...platforms].flatMap(platform => [platform+'/index.html',platform+'/tutorials/index.html',platform+'/tutorials/ios.html']),
    ...entries.filter(Boolean),
  ]
}

async function readPage(path, head) {
  const content = autoPublish ? await readPublishedFile(path, head) : await readFile(join(root, path), 'utf8')
  if (content === null) throw new Error('仓库里找不到这个页面。')
  return content
}

async function saveFiles(files, head, message) {
  const commit = autoPublish ? await publishFiles(files, head, message) : null
  try {
    for (const [path, contents] of Object.entries(files)) {
      const file = join(root, path)
      if (contents === null) {
        await rm(file, {force:true})
        await rmdir(dirname(file)).catch(error => {
          if (!['ENOENT','ENOTEMPTY'].includes(error.code)) throw error
        })
        continue
      }
      await mkdir(dirname(file), { recursive:true })
      await replaceFile(file, contents)
    }
  } catch (error) {
    if (!commit) throw error
    return { commit, localCopyFailed:true }
  }
  return { commit }
}

async function replaceFile(file, data) {
  const temp = file + '.' + randomBytes(8).toString('hex') + '.tmp'
  try {
    await writeFile(temp, data, { flag:'wx' })
    await rename(temp, file)
  } finally {
    await rm(temp, { force:true })
  }
}

async function body(request) {
  const parts = []
  let size = 0
  for await (const part of request) {
    size += part.length
    if (size > 8 * 1024 * 1024) throw new Error('页面超过 8 MB')
    parts.push(part)
  }
  return JSON.parse(Buffer.concat(parts))
}

async function keyFor(group, head) {
  const { passwords } = JSON.parse(await readPage('daily-password.json', head))
  if (typeof passwords?.[group] !== 'string') throw new Error('当前密码组缺少密码')
  return hash(passwords[group])
}

function newTutorial(title, parent) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="icon" type="image/jpeg" sizes="128x128" href="../../assets/logo.jpg">
  <title>${title} · 857 教程助手</title>
  <link rel="stylesheet" href="../../assets/site.css">
  <link rel="stylesheet" href="../../assets/directory.css?v=copy-2">
  <script src="../../assets/site.js?v=copy-2"></script>
  <script src="../../assets/ui/browser-guide.js" defer></script>
  <script src="../../assets/ui/contact-navigation.js?v=links-1" defer></script>
  <script src="../../assets/ui/resource-navigation.js?v=links-1" defer></script>
</head>
<body data-page="directory">
  <main class="account-guide page-guide directory-panel" aria-labelledby="directory-title">
    <h1 id="directory-title">${title}</h1>
    <article class="article-content"><p>请编辑教程正文。</p></article>
    <a class="guide-back" href="${parent}">返回上一步</a>
  </main>
</body>
</html>
`
}

async function createTutorial(data) {
  const { slug, platform } = data
  const title = typeof data.title === 'string' ? data.title.trim() : ''
  if (!title || title.length > 100 || typeof slug !== 'string' || !/^[a-z\d](?:[a-z\d-]{0,62})$/.test(slug) || !platforms.has(platform)) {
    throw new Error('请填写标题、英文路径和所属平台')
  }
  const path = 'articles/' + slug + '/index.html'
  const directory = dirname(join(root, path))
  const menus = {android:['index'],ios:['ios'],both:['index','ios']}[data.device ?? 'both']
  if (!Array.isArray(menus)) throw new Error('请选择所属系统')
  const head = autoPublish ? await branchHead() : null
  if (autoPublish && await readPublishedFile(path, head) !== null) throw new Error('这个教程路径已存在')
  const name = encode(title)
  const item = `<li><a class="account-option" href="../../${path}">${name}</a></li>\n    `
  const back = menus.length > 1 ? platform + '/index.html' : platform + '/tutorials/' + menus[0] + '.html'
  const files = { [path]:newTutorial(name, '../../'+back) }
  const originals = {}
  for (const menu of menus) {
    const indexPath = platform + '/tutorials/' + menu + '.html'
    const index = await readPage(indexPath, head)
    const start = index.indexOf('<ul class="tutorial-list">')
    const end = index.indexOf('</ul>', start)
    if (start < 0 || end < 0) throw new Error('找不到平台教程列表')
    originals[indexPath] = index
    files[indexPath] = index.slice(0,end) + item + index.slice(end)
  }
  if (autoPublish) return { path, ...await saveFiles(files, head, '新增教程 ' + slug) }
  await mkdir(directory)
  try {
    await writeFile(join(root, path), files[path], { flag:'wx' })
    for (const key of Object.keys(originals)) await replaceFile(join(root,key),files[key])
  } catch (error) {
    for (const [key,html] of Object.entries(originals)) await replaceFile(join(root,key),html)
    await rm(directory, { recursive:true, force:true })
    throw error
  }
  return { path }
}

let mutations = Promise.resolve()
const server = createServer(async (req, res) => {
  const reply = (code, data, type = 'application/json; charset=utf-8') => {
    res.writeHead(code, { 'Content-Type':type, 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', 'Cross-Origin-Resource-Policy':'same-origin' })
    res.end(type.startsWith('application/json') ? JSON.stringify(data) : data)
  }
  if (req.headers.host !== host) return reply(403, { error:'请通过本机管理地址访问' })
  const url = new URL(req.url, 'http://' + host)
  const isRead = req.method === 'GET'
  try {
    if (isRead && url.pathname === '/') {
      const html = await readFile(join(admin, 'index.html'), 'utf8')
      return reply(200, html.replace('__EDITOR_TOKEN__', token).replace('__AUTO_PUBLISH__', String(autoPublish)), types['.html'])
    }
    if (isRead && ['/editor.js','/online.js','/style.css'].includes(url.pathname)) {
      return reply(200, await readFile(join(admin, url.pathname.slice(1))), types[extname(url.pathname)])
    }
    if (isRead && ['/assets/logo.jpg','/assets/vendor/marked.umd.js','/assets/admin-editor/canvas.js','/assets/admin-editor/canvas.css','/assets/admin-editor/tutorial-apple.svg'].includes(url.pathname)) {
      return reply(200, await readFile(join(root, url.pathname.slice(1))), types[extname(url.pathname)])
    }
    if (isRead && (url.pathname === '/site/profile.png' || /^\/site\/(?:assets|images)\/(?:[\w.-]+\/)*[\w.-]+$/.test(url.pathname))) {
      const type = types[extname(url.pathname)]
      if (type && (type.startsWith('image/') || type === 'text/css')) {
        res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; style-src 'unsafe-inline'")
        return reply(200, await readFile(join(root, url.pathname.slice(6))), type)
      }
    }
    if (!url.pathname.startsWith('/api/') || req.headers['x-editor-token'] !== token) return reply(403, { error:'无法访问' })
    if (!isRead && req.headers.origin !== 'http://' + host) return reply(403, { error:'请求来源无效' })

    if (url.pathname === '/api/navigation' && (isRead || req.method === 'PUT')) {
      const config = 'assets/navigation.json'
      const data = isRead ? null : await body(req)
      const operation = mutations.then(async () => {
        const head = autoPublish ? await branchHead() : null
        const current = await readPage(config,head)
        if (isRead) return {links:JSON.parse(current),version:version(current)}
        if (data.version !== version(current)) throw new Error('导航已更新，请重新打开。')
        const next = JSON.stringify(data.links,null,2) + '\n'
        if (next === current) return {unchanged:true}
        return saveFiles({[config]:next},head,'更新教程助手导航链接')
      })
      mutations = operation.catch(() => {})
      return reply(200,await operation)
    }

    if (isRead && url.pathname === '/api/pages') {
      const list = await Promise.all((await pages()).map(async path => {
        const html = await readFile(join(root, path), 'utf8')
        return { path, title: html.match(/<title>([^<]*)<\/title>/i)?.[1].split(' · ')[0] || path }
      }))
      return reply(200, list)
    }

    const path = url.searchParams.get('path')
    const isArticle = typeof path === 'string' && /^articles\/[a-z\d-]+\/index\.html$/.test(path)
    if (url.pathname === '/api/page' && ((autoPublish && isArticle) || (await pages()).includes(path))) {
      if (isRead) {
        const head = autoPublish ? await branchHead() : null
        const html = await readPage(path, head)
        const match = html.match(encrypted)
        if (!match) return reply(200, { html, version:version(html) })
        const data = Buffer.from(match[3], 'base64')
        const decipher = createDecipheriv('aes-256-gcm', await keyFor(match[2], head), data.subarray(0,12))
        decipher.setAuthTag(data.subarray(-16))
        const markdown = Buffer.concat([decipher.update(data.subarray(12,-16)),decipher.final()]).toString('utf8')
        return reply(200, { html, markdown, version:version(html) })
      }
      if (req.method === 'PUT') {
        const data = await body(req)
        const save = mutations.then(async () => {
          const head = autoPublish ? await branchHead() : null
          const html = await readPage(path, head)
          if (version(html) !== data.version) throw new Error('页面已被其他操作修改，请重新打开')
          const match = html.match(encrypted)
          let next = data.html
          if (match) {
            if (typeof data.markdown !== 'string') throw new Error('请输入加密教程的正文')
            const iv = randomBytes(12)
            const cipher = createCipheriv('aes-256-gcm', await keyFor(match[2], head), iv)
            const payload = Buffer.concat([iv, cipher.update(data.markdown), cipher.final(), cipher.getAuthTag()]).toString('base64')
            const shell = data.html ?? html
            if (typeof shell !== 'string' || shell.match(encrypted)?.[2] !== match[2]) throw new Error('加密文章的密码组不能在正文编辑中修改')
            next = shell.replace(encrypted, (_, open, _group, _payload, close) => open+payload+close)
          }
          if (typeof next !== 'string' || !/^<!doctype html>/i.test(next) || !/<\/html>\s*$/i.test(next)) throw new Error('请输入完整的 HTML 页面')
          if (next === html) return { version:version(next), unchanged:true }
          const saved = await saveFiles({ [path]:next }, head, '更新教程助手页面 ' + path)
          return { version:version(next), ...saved }
        })
        mutations = save.catch(() => {})
        return reply(200, await save)
      }
    }

    if (req.method === 'DELETE' && url.pathname === '/api/tutorial') {
      const data = await body(req)
      const remove = mutations.then(async () => {
        const allowed = await pages()
        if (!allowed.includes(data.path) || !/^articles\/(?!ash[79]\/)[a-z0-9-]+\/index\.html$/.test(data.path)) {
          throw new Error('该页面不可删除')
        }
        const head = autoPublish ? await branchHead() : null
        if (version(await readPage(data.path,head)) !== data.version) throw new Error('文章已更新，请重新打开')
        const files = {}
        for (const change of data.changes) {
          if (!allowed.includes(change.path) || /^articles\/[^/]+\//.test(change.path) ||
              typeof change.html !== 'string' || version(await readPage(change.path,head)) !== change.version) {
            throw new Error('列表已更新，请重试')
          }
          files[change.path] = change.html
        }
        files[data.path] = null
        return saveFiles(files,head,'删除教程 ' + data.path)
      })
      mutations = remove.catch(() => {})
      return reply(200,await remove)
    }

    if (req.method === 'POST' && url.pathname === '/api/tutorial') {
      const data = await body(req)
      const create = mutations.then(() => createTutorial(data))
      mutations = create.catch(() => {})
      return reply(201, await create)
    }
    return reply(404, { error:'页面不存在' })
  } catch (error) {
    return reply(400, { error:error.code === 'EEXIST' ? '这个教程路径已存在' : error.code ? '无法读取或写入页面文件' : error.message })
  }
})
server.listen(port, '127.0.0.1', () => console.log('教程助手后台 http://' + host + '/'))
