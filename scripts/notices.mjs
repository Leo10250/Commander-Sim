// Ship the license texts alongside the static client, including bundled fonts.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const { packages } = JSON.parse(readFileSync('package-lock.json','utf8'))
const notices = []
for (const [dir, meta] of Object.entries(packages)) {
  if (!dir || meta.dev) continue
  const name = dir.split('node_modules/').pop()
  const filename = readdirSync(dir).find(value => /^license(\.(md|txt))?$/i.test(value))
  if (!filename) throw new Error(`Missing license for ${name}`)
  const license = readFileSync(join(dir,filename),'utf8')
  notices.push(`${name} ${meta.version} · ${meta.license}\n\n${license.trim()}`)
}
writeFileSync('dist/client/THIRD-PARTY-NOTICES.txt',notices.join('\n\n---------\n\n') + '\n')
writeFileSync('dist/client/.nojekyll','')
