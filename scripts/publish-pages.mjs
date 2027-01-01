import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { ensurePagesBuild, pagesPath, stagePages } from './pages.mjs'

const repo = 'Leo10250/Commander-Sim'
const api = 'repos/' + repo
const run = (command, args, cwd) => execFileSync(command, args, { cwd, encoding: 'utf8' }).trim()
const gh = (...args) => run('gh', args)
const git = (...args) => run('git', args)
const summary = message => appendFileSync(process.env.GITHUB_STEP_SUMMARY, message + '\n')
const tip = branch => git('ls-remote', 'origin', 'refs/heads/' + branch).split('\t')[0]

// Run on pull requests too. Exercise the production bundle without GitHub credentials.
function check() {
  const site = mkdtempSync(join(tmpdir(), 'game-check-'))
  try {
    const sha = process.env.GITHUB_SHA || '0'.repeat(40)
    for (const branch of ['feature/unknown-world-integration', 'main']) {
      const { path, release } = stagePages('dist/client', site, branch, sha)
      console.log('Checked', release.id, 'at /' + path)
    }
  } finally {
    rmSync(site, { recursive: true, force: true })
  }
}

// Retry publication for the pushed commit. Never upload the caller's working tree.
function retry() {
  const branch = git('branch', '--show-current')
  pagesPath(branch)
  const sha = git('rev-parse', 'HEAD')
  if (!/^(https:\/\/github\.com\/|git@github\.com:)Leo10250\/Commander-Sim(?:\.git)?$/i.test(git('remote', 'get-url', 'origin'))) {
    throw new Error('Run this command from the upstream Commander-Sim checkout')
  }
  if (git('status', '--porcelain') || tip(branch) !== sha) throw new Error('Push a clean source branch first')
  const runs = JSON.parse(gh('api', api + '/actions/runs?event=push&head_sha=' + sha))
  const match = runs.workflow_runs.find(r => r.head_branch === branch && r.path === '.github/workflows/publish.yml')
  if (!match) throw new Error('No push run for this commit. Push a branch that includes the publish workflow.')
  if (match.status === 'completed') gh('run', 'rerun', String(match.id), '--repo', repo)
  console.log(match.html_url)
}

async function verify(url, release) {
  for (let attempt = 0; attempt < 60; attempt++) {
    try {
      const check = async file => {
        const response = await fetch(url + file + '?check=' + release.commit + '-' + attempt, {
          redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(10000),
        })
        if (!response.ok) throw new Error(file + ' returned HTTP ' + response.status)
        return response.text()
      }
      const info = JSON.parse(await check('release.json'))
      if (info.commit === release.commit && info.branch === release.branch && info.version === release.version &&
          info.id === release.id &&
          (await check('index.html')).includes('name="commander-release" content="' + release.version + '/' + release.id + '"')) return
    } catch (error) {
      if (attempt % 6 === 0) console.log('Waiting for Pages:', error.message)
    }
    await delay(10000)
  }
  throw new Error('Pages did not serve the requested release at ' + url)
}

async function publish() {
  const { GITHUB_REPOSITORY, GITHUB_EVENT_NAME, GITHUB_REF, GITHUB_REF_NAME: branch, GITHUB_SHA: sha } = process.env
  if (GITHUB_REPOSITORY !== repo || GITHUB_EVENT_NAME !== 'push' || GITHUB_REF !== 'refs/heads/' + branch ||
      git('rev-parse', 'HEAD') !== sha) throw new Error('Expected an upstream branch push')
  const path = pagesPath(branch)
  if (tip(branch) !== sha) return summary('A newer push or branch deletion superseded this build.')
  const config = JSON.parse(gh('api', api + '/pages'))
  if (config.build_type !== 'legacy' || config.source?.branch !== 'gh-pages' || config.source.path !== '/') {
    throw new Error('Expected GitHub Pages to publish from the root of gh-pages. No settings were changed.')
  }
  const url = new URL(path, config.html_url.replace(/\/?$/, '/')).href
  const site = mkdtempSync(join(tmpdir(), 'game-pages-'))
  git('fetch', '--depth=1', '--no-tags', 'origin', 'refs/heads/gh-pages')
  git('worktree', 'add', '--detach', site, 'FETCH_HEAD')
  const siteGit = (...args) => run('git', args, site)
  const { release } = stagePages('dist/client', site, branch, sha)
  siteGit('add', '--all', '--', '.')
  const pushed = Boolean(siteGit('diff', '--cached', '--name-only'))
  if (pushed) {
    siteGit('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com',
      'commit', '-m', 'Publish ' + sha.slice(0, 12) + ' to /' + path)
    if (tip(branch) !== sha) return summary('A newer push or branch deletion superseded this build.')
    // A normal push rejects an unexpected concurrent change to the publishing branch.
    siteGit('-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential',
      'push', 'origin', 'HEAD:refs/heads/gh-pages')
  }
  const published = siteGit('rev-parse', 'HEAD')
  console.log('Pages commit', published, 'serves', sha, 'at', url)
  await ensurePagesBuild(published, {
    pushed,
    latest: () => JSON.parse(gh('api', api + '/pages/builds/latest')),
    request: () => gh('api', '--method', 'POST', api + '/pages/builds', '--silent'),
  })
  await verify(url, release)
  summary('### [Play this build](' + url + ')\n\nSource `' + sha + '` · Pages `' + published + '`')
}

switch (process.argv[2]) {
  case 'check': check(); break
  case 'retry': retry(); break
  case 'publish': await publish(); break
  default: throw new Error('Choose check, retry or publish')
}
