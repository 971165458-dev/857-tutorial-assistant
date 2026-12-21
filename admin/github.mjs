import { spawn } from 'node:child_process'

const repo = '971165458-dev/857-tutorial-assistant'
const gh = process.env.TUTORIAL_GH_PATH || 'gh'
const apiRoot = 'repos/' + repo

function api(args, input) {
  return new Promise((resolve, reject) => {
    const child = spawn(gh, ['api', ...args], {
      stdio: ['pipe','pipe','pipe'],
      env: { ...process.env, GH_PROMPT_DISABLED:'1' },
      timeout: 25000,
    })
    const stdout = []
    const stderr = []
    child.stdout.on('data', bytes => stdout.push(bytes))
    child.stderr.on('data', bytes => stderr.push(bytes))
    child.stdin.on('error', () => {})
    child.on('error', () => reject(new Error('无法启动 GitHub CLI，请确认已安装 gh。')))
    child.on('close', code => {
      if (code === 0) return resolve(Buffer.concat(stdout).toString('utf8'))
      const details = Buffer.concat(stderr).toString('utf8')
      if (/HTTP 404/.test(details)) return resolve(null)
      if (/gh auth login|HTTP 401|HTTP 403/.test(details)) {
        return reject(new Error('GitHub 授权不足，请确认 gh 已登录并可写入教程助手仓库。'))
      }
      reject(new Error('GitHub 请求失败，可能是网络中断或分支刚刚有更新，请稍后重试。'))
    })
    child.stdin.end(input === undefined ? undefined : JSON.stringify(input))
  })
}

export async function branchHead() {
  const head = await api([apiRoot + '/git/ref/heads/main', '--jq', '.object.sha'])
  if (!head || !/^[\da-f]{40}\s*$/.test(head)) throw new Error('无法读取教程助手仓库的 main 分支。')
  return head.trim()
}

export function readPublishedFile(path, head) {
  const encoded = path.split('/').map(encodeURIComponent).join('/')
  return api([apiRoot + '/contents/' + encoded + '?ref=' + head, '-H', 'Accept: application/vnd.github.raw+json'])
}

export async function publishFiles(files, head, headline) {
  const response = await api(['graphql', '--input', '-'], {
    query: `mutation PublishTutorial($input: CreateCommitOnBranchInput!) {
      createCommitOnBranch(input: $input) { commit { oid url } }
    }`,
    variables: { input: {
      branch: { repositoryNameWithOwner:repo, refName:'refs/heads/main' },
      expectedHeadOid: head,
      message: { headline },
      fileChanges: {
        deletions: Object.entries(files).filter(([,value]) => value === null).map(([path]) => ({path})),
        additions: Object.entries(files).filter(([,value]) => value !== null).map(([path, contents]) => ({
          path,
          contents: Buffer.from(contents).toString('base64'),
        })),
      },
    } },
  })
  const commit = response && JSON.parse(response).data?.createCommitOnBranch?.commit
  if (!commit?.oid) throw new Error('GitHub 未返回提交结果，请重新打开页面核对后重试。')
  return commit
}
