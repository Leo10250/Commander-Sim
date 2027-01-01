import { createHash } from 'node:crypto'
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

// Keep the project root, hand-published experiments and generated previews
// separate. A branch named "assets" must never take over the main bundle.
export function pagesPath(branch) {
  if (branch === 'main') return ''
  if (!branch || branch === 'gh-pages' || branch === 'HEAD' ||
      branch.includes('..') || /[\\\x00-\x20\x7f]/.test(branch) ||
      branch.split('/').some(part => !part || part.startsWith('.'))) {
    throw new Error('Expected a source branch')
  }
  const name = branch.replaceAll('/', '--')
  if (name.length <= 100 && branch.split('/').every(part => /^[a-z0-9_]+(?:[.-][a-z0-9_]+)*$/.test(part))) {
    return 'branches/' + name + '/'
  }
  // Reserve three dashes for the suffix. This keeps case, punctuation,
  // long refs and names such as feature--demo distinct from feature/demo.
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 72).replace(/^-|-$/g, '') || 'preview'
  const suffix = createHash('sha256').update(branch).digest('hex').slice(0, 16)
  return 'branches/' + slug + '---' + suffix + '/'
}

// Pages can enqueue a build for the gh-pages push before the REST API
// reflects it. Reuse only a build for this exact site commit. An explicit
// retry of a finished build still requests a fresh publication.
export async function ensurePagesBuild(commit, { pushed, latest, request, wait = delay }) {
  for (let attempt = 0; attempt < (pushed ? 3 : 1); attempt++) {
    if (attempt) await wait(1000)
    let build
    try {
      build = await latest()
    } catch {
      // A first release may have no build history yet.
      break
    }
    if (build?.commit !== commit) continue
    if (build.status === 'queued' || build.status === 'building' || (pushed && build.status === 'built')) return
    break
  }
  await request()
}

const files = [
  'index.html', 'sw.js', 'release.json', 'manifest.webmanifest', 'THIRD-PARTY-NOTICES.txt',
  'apple-touch-icon.png', 'crest.svg', 'alder.png', 'icon-192.png', 'icon-512.png', 'icon-maskable.png',
]

function directory(path) {
  if (!lstatSync(path).isDirectory()) throw new Error('Expected a directory at ' + path)
}

function makeDirectory(path) {
  if (!existsSync(path)) mkdirSync(path)
  directory(path)
}

function readBuild(build) {
  directory(build)
  for (const file of files) {
    if (!lstatSync(join(build, file)).isFile()) throw new Error('Invalid game file ' + file)
  }
  const assets = join(build, 'assets')
  directory(assets)
  for (const file of readdirSync(assets, { withFileTypes: true })) {
    if (!file.isFile() || file.name.startsWith('.') || file.name.endsWith('.map')) {
      throw new Error('Unexpected file in the client assets')
    }
  }
  const { version, id } = JSON.parse(readFileSync(join(build, 'release.json'), 'utf8'))
  const html = readFileSync(join(build, 'index.html'), 'utf8')
  if (!/^[0-9a-f]{12}$/.test(id) || !html.includes('name="commander-release" content="' + version + '/' + id + '"')) {
    throw new Error('The client and release metadata must come from the same build')
  }
  const entries = [...html.matchAll(/(?:src|href)="\.\/assets\/([^"/]+)"/g)]
  if (!entries.length || entries.some(([, name]) => !existsSync(join(assets, name)))) {
    throw new Error('The game entry assets are missing')
  }
  return { version, id }
}

// The destination is a disposable checkout of gh-pages. Replace only the
// files owned by this game, leaving CNAME, other releases and previews alone.
export function stagePages(build, site, branch, commit) {
  if (!/^[0-9a-f]{40}$/.test(commit)) throw new Error('Expected a full commit SHA')
  const path = pagesPath(branch)
  const release = { ...readBuild(build), branch, commit }
  directory(site)
  const target = path ? join(site, path.slice(0, -1)) : site
  if (path) {
    makeDirectory(join(site, 'branches'))
    makeDirectory(target)
    if (readdirSync(target).length) {
      const record = join(target, 'release.json')
      if (!lstatSync(record).isFile() || JSON.parse(readFileSync(record, 'utf8')).branch !== branch) {
        throw new Error('Another site already occupies ' + path)
      }
    }
  }

  for (const file of [...files, 'assets']) {
    const dest = join(target, file)
    const stat = lstatSync(dest, { throwIfNoEntry: false })
    if (stat && !(file === 'assets' ? stat.isDirectory() : stat.isFile())) {
      throw new Error('Unexpected destination at ' + dest)
    }
  }
  const marker = join(site, '.nojekyll')
  if (!existsSync(marker)) writeFileSync(marker, '', { flag: 'wx' })
  rmSync(join(target, 'assets'), { recursive: true, force: true })
  cpSync(join(build, 'assets'), join(target, 'assets'), { recursive: true })
  for (const file of files) {
    if (file !== 'release.json') cpSync(join(build, file), join(target, file))
  }
  writeFileSync(join(target, 'release.json'), JSON.stringify(release) + '\n')
  return { path, release }
}
