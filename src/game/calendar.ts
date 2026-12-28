import type { EventName, WorldEvent } from './content'

export const localEncounter = (name: EventName) =>
  name === 'wolves' || name === 'bandits' || name === 'merchant'
export const catastrophe = (name: EventName) => name === 'boss' || name === 'invasion' || name === 'eruption'
const first: EventName[] = ['blood', 'orcs', 'migration']
const regional: EventName[] = [...first, 'nest', 'giants', 'storm', 'freeze']
const small: EventName[] = ['wolves', 'bandits', 'merchant']
const rare: EventName[] = ['invasion', 'eruption', 'boss']
export const worldStage = (sec: number) => (sec < 60 ? 0 : sec < 240 ? 1 : sec < 480 ? 2 : 3)
export const quiet = 12

// Only draws from the world's private clock. No draws while active or
// because of a kill. In particular, a cleared wave cannot reroll the rest
// of a match. Times are warning starts, and a major event takes priority.
export class Calendar {
  private nextSmall: number
  private nextLarge: number
  private calm = 0
  private previous: EventName[] = []
  private previousSmall?: EventName
  private catastrophe = false
  private index = 0
  private large = 0
  constructor(private roll: () => number) {
    this.nextSmall = this.range(54, 66)
    this.nextLarge = Math.max(this.nextSmall + 102, this.range(154, 176))
  }
  cleared(sec: number) {
    // A long siege may have outlasted the next warning. Never replace it
    // with a backlog of incidents on the same frame.
    this.calm = Math.max(this.calm, sec + quiet)
  }
  private range(a: number, b: number) {
    return a + Math.floor(this.roll() * (b - a + 1))
  }
  private draw(list: EventName[]) {
    return list[this.range(0, list.length - 1)]
  }
  private choose(sec: number, intro: boolean): EventName | undefined {
    if (sec < this.calm || sec >= 1160) return
    if (sec >= this.nextLarge && sec <= 1130) {
      if (!this.catastrophe && sec >= 450 && this.roll() < 0.32) return this.draw(rare)
      const pool = this.large ? regional : first
      return this.draw(pool.filter((k) => !this.previous.includes(k)))
    }
    if (sec < this.nextSmall || (this.nextLarge <= 1130 && this.nextLarge - sec < 40)) return
    return intro && !this.index ? 'wolves' : this.draw(small.filter((k) => k !== this.previousSmall))
  }
  due(sec: number, intro: boolean) {
    const name = this.choose(sec, intro)
    if (name)
      return this.open(
        sec,
        name,
        localEncounter(name) ? this.range(7, 10) : this.range(12, 16),
        this.range(0, 1),
      )
  }
  open(sec: number, name: EventName, warning: number, route: number, featured = false): WorldEvent {
    const small = localEncounter(name),
      duration = small ? this.range(16, 18) : featured && name === 'giants' ? 76 : this.range(42, 50)
    if (small) {
      this.previousSmall = name
      // Leave room for another minor encounter before the next major.
      const gap = this.nextLarge - sec
      this.nextSmall =
        gap >= 100 && this.nextLarge <= 1130
          ? this.nextLarge - Math.min(gap - 60, this.range(40, 42))
          : sec + this.range(70, 94)
    } else {
      this.large++
      if (catastrophe(name)) this.catastrophe = true
      this.previous = [name, ...this.previous.slice(0, 1)]
      this.nextLarge = sec + this.range(180, 214)
      this.nextSmall = sec + Math.max(this.range(68, 77), warning + duration + quiet)
    }
    this.calm = sec + warning + duration + quiet
    return {
      name,
      serial: ++this.index,
      stage: worldStage(sec),
      left: warning,
      active: false,
      route,
      warning,
      duration,
      points: [],
    }
  }
}
