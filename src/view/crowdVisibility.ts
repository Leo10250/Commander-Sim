import { clamp, TILT, type Fighter, type Side, type Vec } from '../game/model'
import type { DeadRole } from '../game/afterlife'
import type { CompanyDye } from './companyArt'

// Occupied half-width and standing height, excluding transparent texture
// margins. A wyrm can hide the player with its wings far from its feet.
export const deadSilhouette: Record<DeadRole,[number,number]> = {
  ghoul:[10,20], revenant:[11,29], knight:[22,44], caller:[14,43], king:[27,80],
  giant:[41,107], dragon:[81,105], wagon:[32,43], anchor:[16,56], standard:[14,52],
}

// Measure the space between the two silhouettes, in projected world pixels.
// The near end clears the hero's torso. The narrower far end clears the next
// swing without making a whole column translucent as it marches past.
export function allyOpacity(hero: Pick<Fighter,'x'|'y'|'dir'|'hp'>, rival?: Side, tilt=TILT) {
  const dx = 68 * Math.cos(hero.dir), dy = 68 * Math.sin(hero.dir) * tilt
  const length2 = dx*dx + dy*dy
  return (feet: Vec, dye?: CompanyDye, halfWidth=11, height=30, lift=0) => {
    // Both PvP armies travel in side zero. Their seat, not their array,
    // determines which ranks may fade near this player.
    if (!hero.hp || dye === 'enemy' || (rival !== undefined && dye === rival)) return 1
    const x = feet.x - hero.x
    if (Math.abs(x) > 104 + halfWidth) return 1
    const y = (feet.y-hero.y)*tilt - lift - height/2 + 15
    const t = clamp((x*dx+y*dy)/length2, 0, 1)
    const across = Math.max(0, Math.abs(x-dx*t) - Math.max(0, halfWidth-11))
    const above = Math.max(0, Math.abs(y-dy*t) - Math.max(0, height/2-15))
    const radius = 36 - 11*t, distance2 = across*across + above*above
    if (distance2 >= radius*radius) return 1
    const u = Math.sqrt(distance2)/radius
    return 1 - (.78-.25*t)*(1-u*u*(3-2*u))
  }
}
