import { RELEASE_TICKS, type Pair, type Release, type Summary } from '../game/model'

// Keep weapon-specific timbre and muzzle/shaft art on the same variant.
export function shotStyle(e: Pick<Release, 'kind' | 'variant'>) {
  if (e.variant === 'arrow' || e.variant === 'pierce')
    return e.kind === 'thrower' ? 'javelin' : e.kind === 'fireBow' ? 'flame' : 'bow'
  if (e.kind === 'laser' || e.kind === 'plasma') return 'laser'
  if (e.kind === 'tempest' || e.kind === 'mage' || e.kind === 'siegeMage') return 'magic'
  if (e.kind === 'spitter') return 'acid'
  return 'gun'
}

/**
 * Both projections see the recent history, including shots emitted on a
 * skipped tick. Consume it once per seat. A newly connected viewer starts
 * at the first displayed snapshot, while live warnings are always drawn.
 */
export class ReleaseCursor {
  private round = -1
  private joined = -1
  private latest: Pair<number> = [-1, -1]

  clear() {
    this.round = -1
  }

  // False also tells legacy one-shot effects to skip the join snapshot.
  accept(frame: Pick<Summary, 'releases' | 'round' | 'tick'>, play: (event: Release) => void) {
    if (frame.round !== this.round) {
      this.round = frame.round
      this.joined = frame.tick
      this.latest[0] = this.latest[1] = -1
      return false
    }
    for (const e of frame.releases) {
      if (e.round !== frame.round || e.seq <= this.latest[e.side] || e.tick > frame.tick) continue
      this.latest[e.side] = e.seq
      if (e.tick > this.joined && frame.tick - e.tick < RELEASE_TICKS) play(e)
    }
    return true
  }
}
