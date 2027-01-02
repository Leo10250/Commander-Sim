import type { FillBrush } from './art'

// Only the opaque ground uses this path. The borders, gradients and moving
// sprites still use their original canvas operations, including transparency.
const littleEndian = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1

function rgba(color: string) {
  if (!/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color)) return
  const rgb = Number.parseInt(color.slice(1, 7), 16)
  const alpha = color.length === 9 ? Number.parseInt(color.slice(7), 16) : 255
  return (alpha << 24) | ((rgb & 255) << 16) | (rgb & 0xff00) | (rgb >>> 16)
}

// A campaign issues over two million integer spans through rect and oval.
// Batch them into a single upload. Keep the buffer local to this call so the
// cached terrain holds only the finished canvas, even across repeated games.
export function paintGround<T>(target: CanvasRenderingContext2D, background: string, draw: (g: FillBrush) => T): T {
  const { width, height } = target.canvas
  const direct = () => {
    target.fillStyle = background
    target.fillRect(0, 0, width, height)
    return draw(target)
  }
  const base = rgba(background)
  if (!littleEndian || base === undefined || (base >>> 24) !== 255 || !target.createImageData || !target.putImageData)
    return direct()
  let image: ImageData
  try {
    image = target.createImageData(width, height)
  } catch {
    return direct()
  }
  const pixels = new Uint32Array(image.data.buffer)
  pixels.fill(base)
  const colors = new Map<string, number>()
  let ink = base, alpha = 255, supported = true
  const result = draw({
    set fillStyle(color: FillBrush['fillStyle']) {
      if (typeof color !== 'string') {
        supported = false
        return
      }
      let value = colors.get(color)
      if (value === undefined) {
        value = rgba(color)
        if (value === undefined) {
          supported = false
          return
        }
        colors.set(color, value)
      }
      ink = value
      alpha = value >>> 24
    },
    fillRect(x, y, w, h) {
      const left = Math.max(0, Math.min(x, x + w)), right = Math.min(width, Math.max(x, x + w))
      const top = Math.max(0, Math.min(y, y + h)), bottom = Math.min(height, Math.max(y, y + h))
      if (left >= right || top >= bottom || !alpha) return
      if (alpha === 255) {
        for (let row = top; row < bottom; row++) {
          const start = row * width + left, end = row * width + right
          if (end - start >= 20) pixels.fill(ink, start, end)
          else for (let i = start; i < end; i++) pixels[i] = ink
        }
        return
      }
      // Source-over on fully opaque pixels. Round each channel only once.
      const red = (ink & 255) * alpha, green = ((ink >>> 8) & 255) * alpha, blue = ((ink >>> 16) & 255) * alpha
      const inverse = 255 - alpha
      for (let row = top; row < bottom; row++) {
        const end = row * width + right
        for (let i = row * width + left; i < end; i++) {
          const old = pixels[i]
          const r = Math.round((red + (old & 255) * inverse) / 255)
          const g = Math.round((green + ((old >>> 8) & 255) * inverse) / 255)
          const b = Math.round((blue + ((old >>> 16) & 255) * inverse) / 255)
          pixels[i] = 0xff000000 | (b << 16) | (g << 8) | r
        }
      }
    },
  })
  // Drawing starts with a fresh seeded stream, so a native retry also
  // preserves the subsequent border and fence placements.
  if (!supported) return direct()
  try {
    target.putImageData(image, 0, 0)
  } catch {
    return direct()
  }
  return result
}
