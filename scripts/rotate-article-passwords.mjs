import { createCipheriv, createDecipheriv, createHash, randomBytes, randomInt } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { readFile, readdir, writeFile } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
const articlesDir = new URL('articles/', root)
const passwordFile = new URL('daily-password.json', root)
const encryptedScript = /(<script type="application\/octet-stream" id="encrypted-article" data-password-group="([^"]+)">\s*)([\w+/]+={0,2})(\s*<\/script>)/

const initialize = process.argv.includes('--initialize')
const check = process.argv.includes('--check')
const old = JSON.parse(initialize ? readFileSync(0, 'utf8') : await readFile(passwordFile, 'utf8'))
const now = new Date()
const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(now)
const key = password => createHash('sha256').update(String(password)).digest()

const articles = []
const previousPasswords = new Map()
for (const entry of await readdir(articlesDir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue
  const file = new URL(encodeURIComponent(entry.name) + '/index.html', articlesDir)
  const html = await readFile(file, 'utf8')
  const match = encryptedScript.exec(html)
  if (!match) {
    if (html.includes('id="encrypted-article"')) throw new Error(`${entry.name} 的加密文章缺少有效的密码组或正文`)
    continue
  }
  const [, , group, payload] = match
  const password = old.passwords?.[group] ?? (initialize ? old.password : undefined)
  if (!/^\d{4}$/.test(password ?? '')) throw new Error(`缺少「${group}」的现有密码`)
  const bytes = Buffer.from(payload, 'base64')
  try {
    const decipher = createDecipheriv('aes-256-gcm', key(password), bytes.subarray(0, 12))
    decipher.setAuthTag(bytes.subarray(-16))
    const plaintext = Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()])
    articles.push({ file, html, group, plaintext })
    previousPasswords.set(group, String(password))
  } catch {
    throw new Error(`${entry.name} 的正文与记录的密码不匹配`)
  }
}
if (!articles.length) {
  console.log('暂无加密教程，跳过密码轮换')
  process.exit(0)
}

if (check || (!initialize && old.rotatedDate === date)) {
  console.log(`已核对 ${articles.length} 篇加密教程的密码与正文`)
} else {
  const used = new Set([...previousPasswords.values(), ...Object.values(old.passwords ?? {}).map(String)])
  const passwords = Object.fromEntries([...previousPasswords.keys()].sort().map(group => {
    let password
    do password = String(randomInt(1111, 10000))
    while (used.has(password))
    used.add(password)
    return [group, password]
  }))
  for (const { file, html, group, plaintext } of articles) {
    const iv = randomBytes(12)
    const cipher = createCipheriv('aes-256-gcm', key(passwords[group]), iv)
    const payload = Buffer.concat([iv, cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]).toString('base64')
    await writeFile(file, html.replace(encryptedScript, (_, opening, _group, _old, closing) => opening + payload + closing))
  }
  await writeFile(passwordFile, JSON.stringify({ passwords, rotatedDate: date, updatedAt: now.toISOString() }, null, 2) + '\n')
  console.log(`已为 ${articles.length} 篇加密教程更新 ${previousPasswords.size} 组密码`)
}
