// Rebuild the install icons from the same pixel shield used by the browser tab.
// The navy canvas is opaque so the icon also works with iOS and adaptive masks.
import { chromium } from 'playwright'
import { readFile, writeFile } from 'node:fs/promises'

const svg = await readFile('public/crest.svg', 'utf8')
const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  for (const [file, size, inset] of [
    ['apple-touch-icon', 180, 3],
    ['icon-192', 192, 3],
    ['icon-512', 512, 3],
    ['icon-maskable', 512, 6],
  ]) {
    const data = await page.evaluate(async ({ svg, size, inset }) => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = size
      const context = canvas.getContext('2d')
      context.fillStyle = '#0c1c31'
      context.fillRect(0, 0, size, size)
      const icon = new Image()
      icon.src = 'data:image/svg+xml,' + encodeURIComponent(svg)
      await icon.decode()
      const margin = Math.round(size * inset / 32)
      context.imageSmoothingEnabled = false
      context.drawImage(icon, margin, margin, size - 2 * margin, size - 2 * margin)
      return canvas.toDataURL('image/png').split(',')[1]
    }, { svg, size, inset })
    await writeFile('public/' + file + '.png', Buffer.from(data, 'base64'))
  }
} finally {
  await browser.close()
}
