import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const { ensurePagesBuild, pagesPath, stagePages } = await import(new URL('../scripts/pages.mjs', import.meta.url).href)
const feature = 'feature/unknown-world-integration'
const sha = 'a'.repeat(40)
const second = 'b'.repeat(40)

test('Publishing reuses a Pages build for the same site commit, even if it appears a moment later', async () => {
  for (const status of ['queued', 'building', 'built']) {
    let reads = 0, waits = 0
    await ensurePagesBuild(sha, {
      pushed: true,
      latest: () => ({ commit: ++reads === 1 ? second : sha, status }),
      wait: () => { waits++ },
      request: () => assert.fail('Duplicate build request'),
    })
    assert.deepEqual([reads, waits], [2, 1])
  }
})

test('A missing, failed or unrelated Pages build requests one release and propagates request failures', async () => {
  for (const latest of [
    () => ({ commit: sha, status: 'errored' }),
    () => ({ commit: second, status: 'building' }),
    () => { throw new Error('No build history') },
  ]) {
    let requests = 0, waits = 0
    await ensurePagesBuild(sha, {
      pushed: true, latest,
      wait: () => { assert.ok(++waits <= 2) },
      request: () => { requests++ },
    })
    assert.equal(requests, 1)
  }
  await assert.rejects(ensurePagesBuild(sha, {
    pushed: true,
    latest: () => ({ commit: sha, status: 'errored' }),
    request: () => { throw new Error('Build rejected') },
  }), /Build rejected/)
})

test('A release retry reuses a running build and can request a new build after completion', async () => {
  for (const status of ['queued', 'building', 'built', 'errored']) {
    let requests = 0
    await ensurePagesBuild(sha, {
      pushed: false,
      latest: () => ({ commit: sha, status }),
      wait: () => assert.fail('Retry already has a site commit'),
      request: () => { requests++ },
    })
    assert.equal(requests, status === 'queued' || status === 'building' ? 0 : 1)
  }
})

function fixture(t: TestContext) {
  const root = mkdtempSync(join(tmpdir(), 'commander-pages-'))
  t.after(() => rmSync(root, { force: true, recursive: true }))
  const build = join(root, 'client')
  const site = join(root, 'site')
  mkdirSync(join(build, 'assets'), { recursive: true })
  mkdirSync(site)
  const put = (dir: string, file: string, text: string) => writeFileSync(join(dir, file), text)
  const read = (file: string) => readFileSync(join(site, file), 'utf8')
  for (const file of ['sw.js', 'manifest.webmanifest', 'THIRD-PARTY-NOTICES.txt', 'apple-touch-icon.png',
    'crest.svg', 'alder.png', 'icon-192.png', 'icon-512.png', 'icon-maskable.png']) put(build, file, 'game')
  put(build, 'assets/play.js', 'play')
  put(build, 'release.json', JSON.stringify({ version: '1.0.0', id: '0123456789ab' }))
  put(build, 'index.html', '<meta name="commander-release" content="1.0.0/0123456789ab"><script src="./assets/play.js"></script>')
  return { build, site, read, put }
}

test('Main owns the project root and branch names produce stable, separate Pages directories', () => {
  assert.equal(pagesPath('main'), '')
  assert.equal(pagesPath(feature), 'branches/feature--unknown-world-integration/')
  const names = ['assets', 'Main', 'feature/x', 'feature--x', 'feature-x', 'feature/X', 'version/1.6',
    'release/演练', 'release/演习', 'what#now', 'x'.repeat(245), 'x'.repeat(246)]
  const paths = names.map(name => pagesPath(name))
  assert.equal(new Set(paths).size, names.length)
  for (const [i, path] of paths.entries()) {
    assert.match(path, /^branches\/[a-z0-9_.-]{1,100}\/$/)
    assert.equal(pagesPath(names[i]), path)
  }
  for (const ref of ['gh-pages', 'HEAD', '', '../assets', 'a/../main', '/tmp', 'x//y', '.git', 'a\\b']) {
    assert.throws(() => pagesPath(ref))
  }
})

test('A branch update cleans only its assets, then main updates without disturbing previews or older games', t => {
  const { build, site, read, put } = fixture(t)
  put(site, 'CNAME', 'play.example.org')
  put(site, 'index.html', 'home')
  mkdirSync(join(site, 'unknown-world'))
  put(site, 'unknown-world/index.html', 'old')
  mkdirSync(join(site, 'assets'))
  put(site, 'assets/old.js', 'old')
  const a = stagePages(build, site, feature, sha)
  const b = stagePages(build, site, 'testing', sha)
  assert.equal(read('index.html'), 'home')
  assert.equal(read('assets/old.js'), 'old')
  put(site, a.path + 'assets/stale.js', 'obsolete')
  put(build, 'assets/play.js', 'updated')
  stagePages(build, site, feature, second)
  assert.equal(read(a.path + 'assets/play.js'), 'updated')
  assert.equal(existsSync(join(site, a.path, 'assets/stale.js')), false)
  assert.equal(read(b.path + 'assets/play.js'), 'play')
  assert.equal(JSON.parse(read(a.path + 'release.json')).commit, second)
  assert.equal(JSON.parse(read(b.path + 'release.json')).commit, sha)
  stagePages(build, site, 'main', second)
  assert.equal(existsSync(join(site, 'assets/old.js')), false)
  assert.equal(read('CNAME'), 'play.example.org')
  assert.equal(read('.nojekyll'), '')
  assert.equal(read('unknown-world/index.html'), 'old')
  assert.equal(read('assets/play.js'), 'updated')
  assert.equal(JSON.parse(read('release.json')).branch, 'main')
  assert.equal(read(a.path + 'sw.js'), 'game')
  assert.equal(read(b.path + 'assets/play.js'), 'play')
})

test('Incomplete or mismatched builds cannot replace the last working client', t => {
  const { build, site, read, put } = fixture(t)
  stagePages(build, site, 'main', sha)
  rmSync(join(build, 'assets/play.js'))
  assert.throws(() => stagePages(build, site, 'main', second), /missing/)
  assert.equal(read('assets/play.js'), 'play')
  put(build, 'index.html', 'out of date')
  assert.throws(() => stagePages(build, site, 'main', second), /same build/)
  assert.equal(JSON.parse(read('release.json')).commit, sha)
})

test('The publisher refuses a conflicting directory or a symlink instead of writing outside the preview', t => {
  const { build, site, put, read } = fixture(t)
  const preview = join(site, pagesPath(feature).slice(0, -1))
  mkdirSync(preview, { recursive: true })
  put(preview, 'release.json', JSON.stringify({ branch: 'other' }))
  assert.throws(() => stagePages(build, site, feature, sha), /already occupies/)
  assert.equal(JSON.parse(read(pagesPath(feature) + 'release.json')).branch, 'other')
  rmSync(preview, { recursive: true })
  symlinkSync(build, preview, 'junction')
  assert.throws(() => stagePages(build, site, feature, sha), /Expected a directory/)
  assert.equal(JSON.parse(readFileSync(join(build, 'release.json'), 'utf8')).branch, undefined)
})
