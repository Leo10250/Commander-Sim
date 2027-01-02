import { colors, darks, lights, stamp, rect, type Pose, type Brush } from './art'
import type { TeamView } from '../game/content'
import type { Side } from '../game/model'

const ink = '#151a36'
const steel = '#a1b8c4',
  jade = '#73f8d5',
  violet = '#e9a3ff',
  ember = '#ffad3d',
  ivory = '#ffecaf'
const projection = (s: Side) => ({
  c: colors[s],
  l: lights[s],
  d: darks[s],
  '#': ink,
  w: ivory,
  s: steel,
  e: ember,
  j: jade,
  m: violet,
})

export type Attire = Pick<TeamView, 'plan'|'phase'|'primary'|'path'|'era'|'mastery'|'legend'|'gear'|'adventurer'>

/** Pixel fittings drawn in the same atlas cell as the base pose. Crests,
 * weapons and shoulders vary independently of the human footprint. */
export function livery(g: Brush, k: string, s: Side, pose: Pose, team?: Attire) {
  const p = projection(s),
    attack = pose === 'cut' || pose === 'bash'
  g.save()
  g.translate(attack ? 2 : 0, pose === 'walk' || pose === 'guard' ? 1 : pose === 'lift' ? -1 : 0)
  if (team) {
    const { armor } = team.plan
    if (armor === 'plate')
      for (const x of [-10, 4])
        stamp(g, ['.#######', '##sssss#', '#sswwdc#', '#cccccd#', '.######.'], x, -11, p)
    if (armor === 'lightArmor') stamp(g, ['..#######.', '##cccccll#', '#ccd####..', '..##......'], -14, -12, p)
    if (armor === 'mail') stamp(g, ['#s#s#s#s#', '#csdcdsc#', '#dsdsdsd#'], -4, -9, p)
    if (team.era >= 1) rect(g, p.l, -6, -7, 8, 2)
    if (team.era >= 2) rect(g, steel, -8, -11, 3, 4)
    if (team.era >= 3) stamp(g, ['#w#', 'wcw', '#w#'], -7, -12, p)
  } else if (['armored', 'gunner', 'rifle', 'medic'].includes(k)) {
    stamp(
      g,
      ['..#########...', '.##sssssssss#.', '##sssdddddss##', '#dcccccccccdd#', '.############.'],
      -7,
      -20,
      p,
    )
    if (k !== 'medic') {
      rect(g, ink, -3, -14, 10, 4)
      rect(g, k === 'gunner' ? ember : jade, 0, -13, 6, 2)
    }
    if (k === 'armored')
      stamp(g, ['#######', '#ssssc#', '#scddc#', '#scddc#', '#sccdc#', '#ssdsc#', '#######'], -7, -9, p)
    if (k === 'gunner') {
      stamp(g, ['#######', '#sdsss#', '#ddwwd#', '#dwwdd#', '#wwddd#', '#######'], -11, -12, p)
      rect(g, ink, 10, -7, 8, 5)
      rect(g, steel, 12, -6, 5, 2)
    }
    if (k === 'medic') stamp(g, ['.#####.', '#wwwjw#', '#wwjjj#', '#wwwjw#', '#wwwww#', '.#####.'], -9, -12, p)
    if ((k === 'gunner' || k === 'rifle') && attack)
      stamp(g, ['.w...', 'ewe..', 'wewew', 'ewe..', '.w...'], 23, -10, p)
  } else if (k === 'alienGuard' || k === 'laser') {
    stamp(
      g,
      [
        '....#######...',
        '..##sssssss##.',
        '.##ssccccccss#',
        '###dccdddddd##',
        '.###jjjjjjjjj#',
        '..###########.',
      ],
      -7,
      -19,
      p,
    )
    stamp(g, ['#..#..#', '#jj#jj#', '.##d##.', '..###..'], -4, -8, p)
    if (k === 'alienGuard') stamp(g, ['..jj.', '.jwj.', 'jwj..', 'jj...'], -10, -13, p)
  } else if (['spellblade', 'tempest', 'siegeMage', 'warder', 'veilKnife'].includes(k)) {
    stamp(g, ['.....##.....', '...##mm##...', '..#mmwwmm#..', '.#mccccccm#.', '#dd######dd#'], -6, -21, p)
    if (k === 'tempest')
      stamp(g, ['..jjj.', '.jjj..', 'jjj...', '.jjjjj', '..jjj.', '.jjj..', '.j....'], 9, attack ? -19 : -24, p)
    if (k === 'warder')
      stamp(
        g,
        ['...##...', '.##mm##.', '#mmwwmm#', '#mcwwcm#', '#mcwwcm#', '#mmccmm#', '.##mm##.', '...##...'],
        -8,
        -9,
        p,
      )
    if (k === 'veilKnife') stamp(g, ['....mww#', '..#mm##.', 'mm###...'], -13, -7, p)
    if (k === 'siegeMage') for (const x of [-10, 8]) rect(g, violet, x, -21 + (attack ? 0 : 3), 3, 3)
  } else if (['drakeGuard', 'fireBow', 'drakeKnight', 'priest'].includes(k)) {
    for (const x of [-7, 4]) stamp(g, ['e...', 'ew..', '#ew.', '.#ee', '..##'], x, -23, p)
    stamp(g, ['#e#e#e#e#e#', '#dwwweeedd#'], -6, -17, p)
    if (k === 'drakeGuard')
      stamp(g, ['########', '#eeeeew#', '#ecccdw#', '#ecccdw#', '#dcecdw#', '.#####..'], -7, -8, p)
    if (k === 'priest') rect(g, ivory, -6, -17, 11, 3)
    if (k === 'fireBow') stamp(g, ['..e.', 'we..', 'eww.', '.we.'], 15, -11, p)
  } else if (['thrower', 'orcHunter', 'furyAxe', 'demolisher', 'shaman'].includes(k)) {
    if (k === 'furyAxe') stamp(g, ['..e..e...', '.eeeeee..', 'eeeeeeee#', '.##cccc##'], -6, -22, p)
    if (k === 'thrower') stamp(g, ['.ww..ww.', '.ss..ss.', '.#s..#s.', '.#s..#s.', '.#s..#s.'], -11, -21, p)
    if (k === 'orcHunter') stamp(g, ['.#ww....', '###sww..', '#ccd##w.', '#cd##...'], -11, -17, p)
    if (k === 'shaman') stamp(g, ['#wwwwww#', '#w#ww#w#', '.wwwwww.', '..w..w..'], -4, -15, p)
    if (k === 'demolisher')
      stamp(g, ['.#####.', '#dsssd#', '#dcccd#', '#dcwcd#', '#dcccd#', '.#####.'], -10, -13, p)
  }
  g.restore()
}
