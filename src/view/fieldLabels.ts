import type { Brush } from './art'

type Box = Pick<DOMRectReadOnly,'left'|'right'|'top'|'bottom'>
type Sign = { box: Box; paint: () => void }

// Several layers paint on the same canvas, some in world units and some
// in CSS pixels. Share only their projected bounds for this frame.
const frames = new WeakMap<Brush,{ used: Box[]; quiet: Sign[]; priority: Array<()=>void>; original?: readonly Box[] }>()

export function beginFieldLabels(g: Brush, masks?: readonly DOMRectReadOnly[], original = false) {
  const used: Box[] = [...masks ?? []]
  // The original Titan view laid out each layer independently. Keep its
  // HUD masks separate from reservations added by the shared layout.
  frames.set(g, { used, quiet: [], priority: [], original: original ? masks ?? [] : undefined })
  return used
}

export const originalMasks = (g: Brush) => frames.get(g)?.original

export function fieldLabels(g: Brush) {
  const frame = frames.get(g)
  return frame?.original ? undefined : frame?.used
}

export function labelFits(used: readonly Box[], box: Box) {
  return !used.some(r => box.left < r.right + 3 && box.right > r.left - 3 &&
    box.top < r.bottom + 3 && box.bottom > r.top - 3)
}

// A passing trader has one natural place for a name. If a warning, the
// player or a town already occupies it, let the sprite speak for itself.
export function quietLabel(g: Brush, box: Box, paint: () => void) {
  const frame = frames.get(g)
  if (frame && !frame.original) frame.quiet.push({ box, paint })
  else paint()
}

// Reserve the spot now, then paint after large creatures, flying troops
// and other world effects. The final brush uses CSS pixels on every screen.
export function priorityLabel(g:Brush,box:Box,paint:()=>void) {
  const frame=frames.get(g)
  if(!frame||frame.original||!labelFits(frame.used,box))return false
  frame.used.push(box)
  frame.priority.push(paint)
  return true
}

export function finishFieldLabels(g: Brush) {
  const frame = frames.get(g)
  if (!frame) return
  frames.delete(g)
  for (const { box, paint } of frame.quiet) {
    if (!labelFits(frame.used, box)) continue
    frame.used.push(box)
    paint()
  }
  for(const paint of frame.priority)paint()
}
