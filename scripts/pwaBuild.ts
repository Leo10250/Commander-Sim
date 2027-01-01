import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

// The same relative URLs work at an origin root, a Pages subdirectory, and
// inside a Mac launcher's memory-only build. Never cache the entire origin.
const files = [
  'alder.png', 'crest.svg', 'manifest.webmanifest', 'apple-touch-icon.png',
  'icon-192.png', 'icon-512.png', 'icon-maskable.png',
]

export function offlineBuild(): Plugin {
  return {
    name: 'commander-offline',
    apply: 'build',
    enforce: 'post',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const page = bundle['index.html']
        if (!page || page.type !== 'asset') return
        const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string }
        const worker = readFileSync('scripts/offline-worker.js', 'utf8')
        const assets = Object.keys(bundle).filter(path => path.startsWith('assets/') && !path.endsWith('.map')).sort()
        const hash = createHash('sha256').update(version).update(worker).update(page.source)
        for (const path of files) hash.update(path).update(readFileSync('public/' + path))
        for (const path of assets) {
          const entry = bundle[path]
          hash.update(path).update(entry.type === 'chunk' ? entry.code : entry.source)
        }
        const id = hash.digest('hex').slice(0, 12)
        const html = Buffer.from(page.source).toString('utf8').replace(
          '</head>', '  <meta name="commander-release" content="' + version + '/' + id + '">\n</head>',
        )
        page.source = html
        const info = JSON.stringify({ version, id })
        this.emitFile({ type: 'asset', fileName: 'release.json', source: info + '\n' })
        const payload = JSON.stringify({ id, html, assets: [...files, ...assets] })
        this.emitFile({ type: 'asset', fileName: 'sw.js', source: 'const release = ' + payload + '\n' + worker })
      },
    },
  }
}
