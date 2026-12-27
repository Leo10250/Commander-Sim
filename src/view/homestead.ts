import { CAMPS, MID, dist2, type Frame, type Side, type Vec } from '../game/model'
import type { BasinView, Family, Path, TeamView } from '../game/content'

export type Hearth = 'wagon' | 'market'
export type Pad = [x: number, y: number]
export type Row = {
  roofs: Pad[]
  farms: Pad[]
  well: Pad
  workshop: Pad
  stalls: Pad[]
  fire: Pad
  pots: Pad[]
  laundry: Pad
  lanes: [Pad, Pad][]
  household?: Pad
}

// Surveyed west-bank ground anchors, mirrored with the land (never the
// occupying army). The loops leave every road, post, plot and gate usable.
const home: Row = {
  roofs: [
    [122, 806],
    [269, 755],
    [207, 1159],
    [185, 744],
    [113, 1168],
    [296, 1150],
    [374, 513],
    [117, 493],
    [469, 511],
  ],
  farms: [
    [139, 1092],
    [474, 1344],
  ],
  well: [107, 954],
  workshop: [407, 608],
  stalls: [
    [372, 958],
    [443, 979],
  ],
  fire: [161, 1017],
  pots: [
    [105, 875],
    [469, 940],
    [95, 1013],
  ],
  laundry: [166, 1161],
  household: [247, 1095],
  lanes: [
    [
      [122, 820],
      [169, 817],
    ],
    [
      [269, 770],
      [185, 785],
    ],
    [
      [205, 1174],
      [123, 1175],
    ],
    [
      [367, 973],
      [463, 991],
    ],
  ],
}
const village: Row = {
  roofs: [
    [765, 701],
    [1048, 698],
    [815, 451],
    [1152, 650],
    [759, 467],
  ],
  farms: [
    [777, 1086],
    [1137, 539],
  ],
  well: [1154, 590],
  workshop: [1052, 500],
  stalls: [[1168, 716]],
  fire: [755, 938],
  pots: [
    [867, 470],
    [1141, 680],
    [714, 1029],
  ],
  laundry: [810, 491],
  lanes: [
    [
      [765, 713],
      [814, 746],
    ],
    [
      [1048, 711],
      [993, 735],
    ],
    [
      [1152, 663],
      [1172, 740],
    ],
  ],
}
const outpost: Row = {
  roofs: [
    [1361, 1315],
    [930, 1096],
    [932, 1359],
  ],
  farms: [[920, 1283]],
  well: [960, 1238],
  workshop: [1004, 1408],
  stalls: [[1063, 1090]],
  fire: [1321, 1354],
  pots: [
    [915, 1239],
    [1402, 1257],
  ],
  laundry: [957, 1392],
  lanes: [
    [
      [1361, 1327],
      [1406, 1290],
    ],
    [
      [930, 1108],
      [948, 1139],
    ],
    [
      [932, 1371],
      [982, 1389],
    ],
  ],
}
export const district = (site: number): Row => (site < 0 ? home : site < 2 ? village : outpost)
export function pad(p: Vec, [x, y]: Pad) {
  return { x: p.x > MID.x ? 2 * MID.x - x : x, y }
}
export type Style = {
  s: Side
  era: number
  family: Family | null
  path: Path | null
  powered: boolean
  seed: number
  hearth?: Hearth
  closed: boolean
  rebuilding: boolean
  established: boolean
}

export function theme(team: TeamView) {
  return team.phase >= 2 ? team.path : team.phase ? team.primary : null
}

type Change = { at: Vec; slot?: number; serial?: number }
function remains(mark: Change | undefined, view: BasinView) {
  if (mark?.slot === undefined) return true
  const b = view.buildings[mark.slot]
  return b && !b.vacant && b.serial === mark.serial && b.hp > 0 && b.progress === 1
}

// A homecoming is local feedback. Never replay old events on first load or
// after a round reset. A rescued household takes precedence over routine work.
export class Homecoming {
  private away?: boolean
  private before?: BasinView
  private hearth?: Hearth
  private change?: Change
  private family = false
  private until = 0
  private mark?: Change
  private last = -1

  locate(at: Vec) {
    this.until = this.last + 120
    this.mark = { at: { x: at.x, y: at.y } }
  }

  update(f: Frame, s: Side, hearth?: Hearth) {
    const v = f.basin
    if (!v || this.last === f.tick) return this.mark?.at
    if (f.tick < this.last) this.away = undefined
    this.last = f.tick
    const t = v.teams[s],
      p = CAMPS[s]
    const away = dist2(f.heroes[s], p) > 360 ** 2
    if (this.away === undefined || !this.before) {
      this.change = this.mark = undefined
      this.family = false
    } else if (this.away) {
      if (!remains(this.change, v)) this.change = undefined
      if (hearth && hearth !== this.hearth) {
        this.family = true
        this.change = { at: pad(p, home.household!) }
      }
      if (!this.family) {
        const prior = this.before.teams[s]
        if (t.era > prior.era) this.change = { at: p }
        if (t.phase > prior.phase && t.phase <= 2) this.change = { at: pad(p, home.workshop) }
        if (t.completion && t.completion.at !== prior.completion?.at) {
          for (let i = 0; i < v.buildings.length; i++) {
            const b = v.buildings[i],
              old = this.before.buildings[i]
            if (
              b.site >= 0 ||
              b.owner !== s ||
              b.vacant ||
              b.kind !== t.completion.kind ||
              b.hp <= 0 ||
              b.progress < 1 ||
              (b.span !== undefined && b.span > 0)
            )
              continue
            if (
              !old ||
              old.serial !== b.serial ||
              old.kind !== b.kind ||
              old.progress < 1 ||
              (t.completion.repair && old.hp < b.hp && b.hp === b.max)
            ) {
              this.change = { at: { x: b.x, y: b.y }, slot: i, serial: b.serial }
              break
            }
          }
        }
      }
      if (!away && this.change) {
        this.until = this.last + 120
        this.mark = this.change
        this.change = undefined
        this.family = false
      }
    }
    if (this.until <= this.last || !remains(this.mark, v)) this.mark = undefined
    this.before = v
    this.hearth = hearth
    this.away = away
    return this.mark?.at
  }
}
