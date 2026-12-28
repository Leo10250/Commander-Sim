import type { Family, Path, TeamView } from '../game/content'
import type { Side } from '../game/model'
import { colors, darks, forged, lights, rect, stamp, type Brush, type Pose } from './art'

// Appearance follows the confirmed civilization and branch. Every living slot,
// including the current soldier, changes uniform on the same frame.
type Realm = Pick<TeamView, 'phase' | 'primary' | 'path'>
type Kit = Family | Path | 'steel'
export function uniform(team?: Realm): Kit {
  return (team && (team.phase >= 2 ? team.path : team.phase ? team.primary : null)) || 'steel'
}

// Plate highlight, midtone, shadow and weapon trim. Keep the owner's
// blue or red on the broadest bands, including captured foreign units.
const kits: Record<Kit, string[]> = {
  steel:    ['#fcffff', '#b5d5e9', '#506684', '#ffcc5a'],
  industry: ['#fee3a3', '#b77c4c', '#5a3d44', '#ff992f'],
  modern:   ['#ddf3ff', '#758296', '#303546', '#ff8d26'],
  alien:    ['#fbffff', '#a09cfa', '#413174', '#5dffbc'],
  arcane:   ['#fcfaff', '#bb9dfc', '#704499', '#7affef'],
  magic:    ['#fdf6ff', '#bd83df', '#612d97', '#ff8cef'],
  mythic:   ['#ffffed', '#a3cffc', '#554594', '#56ffff'],
  savage:   ['#fff1b2', '#de8644', '#79383a', '#ffbf41'],
  horde:    ['#fff9c4', '#e17028', '#712e2b', '#ffe267'],
  monster:  ['#cff27a', '#72aa66', '#29495a', '#81ff87'],
}

const ink = '#15152b'
const ordinary = new Set(['warrior', 'hunter', 'axe', 'shield', 'knight', 'pike', 'archer', 'cavalry', 'horseBow'])
const casters = new Set(['tempest', 'mage', 'wizard', 'shaman', 'healer', 'siegeMage', 'priest'])

// The forge fits a helmet and shoulder plate underneath the civilization's
// plume, horns or crystal. Leave the medic's cross and specialist hoods clear.
export function armor(g: Brush, id: string, s: Side, pose: Pose, tier: number, kit: Kit) {
  const [bone, metal, shadow, light] = kits[kit]
  const p = { ...forged(tier), c: colors[s], b: darks[s], l: lights[s], x: light, y: metal, z: shadow, i: bone }
  g.save()
  g.translate(pose === 'cut' || pose === 'bash' || pose === 'sprint' ? 2 : pose === 'recoil' ? -2 : 0,
    pose === 'walk' || pose === 'guard' ? 1 : pose === 'lift' ? -1 : 0)
  if (ordinary.has(id) || id === 'armored') {
    stamp(g, [
      '....########....',
      '..##wwwhhhmm##..',
      '.#wwhhhmwhmmmd#.',
      '#whhmmmwwhmmmd#.',
      '#hmddddhhmdddd#.',
      '#hlccccccccccb#.',
      '#mm############.',
      '#md##aa##aaa##..',
      '.#mhd##hh##md#..',
      '..#mhmmhmmmd#...',
      '...#########....',
    ], -8, -20, p)
    if (tier > 1) {
      if (kit === 'arcane' || kit === 'magic' || kit === 'mythic' || kit === 'alien') {
        stamp(g, ['#....#......', '#x#..#x#....', '.#ix##ix#...', '..#xiixix#..', '##xxxyyyx#..', '.#iyyyzzz#..', '..####xx#...'], -13, -25, p)
        stamp(g, ['..#..', '.#x#.', '#xix#', '.#x#.', '..#..'], 2, -23, p)
      } else if (kit === 'savage' || kit === 'monster' || kit === 'horde') {
        stamp(g, ['.#.......', '#i#......', '#ii#.....', '#iiiy##..', '.#iiiyy#.', '..#yyyy#.', '...#####.'], -12, -26, p)
        stamp(g, ['...#', '..#i', '.#ii', '#iiy', '#yy#', '###.'], 4, -25, p)
      } else if (kit === 'industry' || kit === 'modern') {
        stamp(g, ['.######.', '#iiyyyz#', '#zxxxxz#', '.#yyyy#.', '.#zxxz#.', '.#zyyz##', '.#dhmmd#', '.#dhmmd#', '..#####.'], -12, -24, p)
        stamp(g, ['..###...', '##hhm##.', '#zzxzz#.', '#xxixx#.'], -1, -23, p)
      } else {
        stamp(g, ['.......#....', '##....#w#...', '#wh###whm#..', '.#whhhmmm#..', '..##mmmmd#..', '....##dd#...'], -13, -24, p)
        stamp(g, ['..##', '.#w#', '#wh#', '#m#.', '##..'], 4, -23, p)
      }
    }
  } else if (id !== 'medic') {
    stamp(g, ['.###########.', '#whhmmhmmmdd#', '.#md##x###d#.'], -6, -17, p)
  }
  const shield = id === 'warrior' || id === 'shield' || id === 'knight' || id === 'cavalry' || id === 'armored'
  if (shield) {
    stamp(g, [
      '.###########.',
      '#whhhhhhmmmd#',
      '#hlcccccccbd#',
      '#mlcccwcccbd#',
      '#mcclwhhccbd#',
      '#mccwhahmbbd#',
      '#mcbbhmmbbbd#',
      '.#mbbbmbbbd#.',
      '..#mhmbmdd#..',
      '...#mhmdm#...',
      '....#mmd#....',
      '.....###.....',
    ], -12, -11, p)
  } else {
    stamp(g, ['..#######..', '.#whhhmmm#.', '#hhmmmmmdd#', '#mdcccccbd#', '.#cllccb#..', '..######...'], -12, -12, p)
  }
  if (tier > 1) {
    stamp(g, ['#......', '#w##...', '#whh###', '.#hhmmm', '..#mmmd', '...####'], -15, -15, p)
    if (shield) stamp(g, ['..###', '.#whm', '#whmm', '#mhmd', '.#md#', '..##.'], -15, -10, p)
  }
  g.restore()
}

// Mounts and engines wear the same metals on a riveted side plate.
export function barding(g: Brush, tier: number, side: Side, x: number, y: number) {
  if (!tier) return
  const p = { ...forged(tier), c: colors[side], b: darks[side] }
  stamp(g, ['..#########.', '.#wwhhhmmmd#', '#hmmmmmmmd#.', '#mdcccacbd#.', '.#hmcccbd#..', '..#hhmbd#...', '...#mmd#....', '....###.....'], x, y, p)
  if (tier > 1) stamp(g, ['##.....', '#w##...', '#whh###', '.#hhmmm', '..##mdd', '....###'], x - 3, y - 3, p)
}

export function fittings(
  g: Brush, id: string, s: Side, pose: Pose, era: number, kit: Kit, rank: number,
) {
  if (era < 0) return
  const hero = rank >= 0
  const [h, m, d, a] = kits[kit]
  const p = {
    '#': ink, h, m, d, a, c: colors[s], b: darks[s], l: lights[s],
    w: '#fff9c9', g: '#ffbf39', u: '#a5532d', f: '#f3a75d',
  }
  const attack = pose === 'cut' || pose === 'bash'
  g.save()
  g.translate(attack || pose === 'sprint' ? 2 : pose === 'recoil' ? -2 : 0,
    pose === 'walk' || pose === 'guard' ? 1 : pose === 'lift' ? -1 : 0)
  if (hero) {
    if (!rank) {
      stamp(g, [
        '..#########..',
        '.#ufufuuuuu#.',
        '#ufuuuuuddu#.',
        '#ggggggggggg#',
        '#ccccccccccc#',
        '#bu#fffffffu#',
        '.#u#ff##ff##.',
        '..#uffffffu#.',
        '..##uuuuuu#..',
        '....######...',
      ], -6, -19, p)
    } else {
      const gilded = rank > 1 ? { ...p, m: '#f9a127', d: '#a2442c', h: '#fff27b' } : p
      // Vanes taper away from the weapon pivot. The crest's cut-out and
      // visor stay legible when a dense formation eclipses a cloak.
      stamp(g, [
        '.....######....',
        '...##llcccb#...',
        '..#llcccb##....',
        '.#ccbb##g#.....',
        '#cb###.###.....',
        '##.............',
      ], -11, -25, p)
      stamp(g, [
        '.....#####.....',
        '...##hhhmh##...',
        '..#whhhhmhmm#..',
        '.#whhmmmghmmd#.',
        '#hhmmmmhwhmmd#.',
        '#mccccccgcccc#.',
        '#mc###########.',
        '.#d##ww##www#..',
        '.#md###m###d#..',
        '..##mdmmmmd#...',
        '....#######....',
      ], -7, -20, gilded)
      if (rank >= 2) {
        stamp(g, ['##.......', '#w##.....', '#gww##...', '.#ggww###', '..#ggggm#', '...#ggmd#', '....####.'], -13, -20, gilded)
        stamp(g, ['..##', '.#w#', '.#g#', '#gg#', '###.'], 5, -21, p)
        stamp(g, ['.######.', '#whhhgm#', '#gggmgd#', '.#dcbd#.', '..####..'], -10, -11, gilded)
      }
      if (rank >= 3) {
        stamp(g, [
          '##..............',
          '#w####..........',
          '.#wwww####......',
          '..#ggwwwww###...',
          '...##gaaggwww##.',
          '..#wwwwgaagggmg#',
          '...#ggggmmggmm#.',
          '....##gggmaag#..',
          '......###ggmd#..',
          '.........####...',
        ], -21, -25, gilded)
        stamp(g, ['...w...', '..waw..', '.#waw#.', '#gawaag', '.#gag#.', '..#g#..'], -2, -25, p)
        stamp(g, ['..w..', '..a..', 'wawaw', '..a..', '..w..'], -16, -16, p)
      }
    }
    if (kit !== 'steel') {
      if (kit === 'industry' || kit === 'modern' || kit === 'alien')
        stamp(g, ['.#####.', '#hamam#', '#dadaa#', '.#####.'], -11, -10, p)
      else if (kit === 'savage' || kit === 'horde' || kit === 'monster')
        stamp(g, ['##..##.', '#h#.#h#', '.#hh#m#', '..#md#.'], -11, -11, p)
      else stamp(g, ['..#..', '.#a#.', '#awa#', '.#a#.', '..#..'], -11, -11, p)
    }
    g.restore()
    return
  }
  if (era === 0) {
    if (id === 'warrior' || id === 'axe') {
      stamp(g, [
        '...#####...', '..#ffggf#..', '.#fuuuuuf#.', '#fucccccuu#',
        '#fucgggcuf#', '#uucgwgcuu#', '#uucgggcuu#', '.#uucccuu#.', '..#uuuuu#..', '...#####...',
      ], -10, -10, p)
    }
    g.restore()
    return
  }

  const armoured = kit === 'modern' || kit === 'industry'
  const rune = kit === 'arcane' || kit === 'magic' || kit === 'mythic'
  const tusk = kit === 'savage' || kit === 'monster' || kit === 'horde'
  if (ordinary.has(id)) {
    if (armoured || kit === 'alien') {
      stamp(g, [
        '..###########...',
        '.#hhhhhmmmmm##..',
        '#hmmmmmmdddddd#.',
        '#mmccccccccccd#.',
        '#dcb###########.',
        '#dc##aaaaaaaah#.',
        '#dd############.',
        '.#mmdmdmmdmd#...',
        '..##########....',
      ], -7, -19, p)
    } else if (tusk) {
      stamp(g, [
        '...#########..',
        '..#hhhhhhmmd#.',
        '.#hmmmmmmddd#.',
        '#lccccccccccb#',
        '#cc###########',
        '.#d##aa#aaa##.',
        '.#mdhdmdmhd#..',
        '..#mmwhwhm#...',
        '...#######....',
      ], -7, -19, p)
    } else {
      stamp(g, [
        '....#######...',
        '..##hhhhmmm#..',
        '.#hhhhhmmddd#.',
        '#hhmmmmmdddd#.',
        '#lccccccccccb#',
        '#cc###########',
        '.#b##hh##hh##.',
        '.#md########..',
        '..##mdmmmd#...',
        '....######....',
      ], -7, -19, p)
    }
    if (id === 'warrior' || id === 'cavalry') {
      stamp(g, ['#########', '#hhhhmmm#', '#hllcccd#', '#hccaccd#', '#mcaawcd#', '#mccacbd#', '.#mcbbd#.', '..#mmd#..', '...###...'], -10, -10, p)
    }
  }
  // Specialist traits (cross, horns, hood, hammer, bow/string and muzzle)
  // remain visible. Only add the owner's devices behind them.
  if (kit === 'steel') {
    stamp(g, ['..######..', '.#lllccc#.', '#cccb##g#.', '#bb##..##.', '##........'], -10, -22, p)
  } else if (armoured) {
    stamp(g, ['..####.', '.#hhmd#', '.#mmdd#', '.#aaa##', '##ddd#.', '#mccd#.', '#mccd#.', '#dccc#.', '.####..'], -12, -16, p)
    if (kit === 'modern') {
      rect(g, ink, -10, -23, 2, 9)
      rect(g, p.a, -10, -23, 2, 2)
    }
  } else if (kit === 'alien') {
    stamp(g, ['...aaaa....', '.aawwwwaa..', '#aa####aaa#', '.##....###.'], -6, -24, p)
    stamp(g, ['..##..', '.#ah#.', '#aac#.', '.#ac#.', '.#ac#.', '..##..'], -12, -14, p)
  } else if (rune) {
    const wing = kit === 'mythic'
    stamp(g, wing
      ? ['##......', '#h#.....', '#hh##...', '.#ahh##.', '..#aahh#', '.#hhamm#', '..#maa#.', '...###..']
      : ['..##...', '.#aa#..', '#awma#.', '#amah#.', '.#ad#..', '..##...'], -12, -21, p)
    if (!casters.has(id)) {
      stamp(g, ['..#..', '.#a#.', '#aha#', '.#a#.', '..#..'], -2, -23, p)
      if (wing) stamp(g, ['..#.', '.#h#', '.#a#', '#ma#', '###.'], 3, -23, p)
    }
  } else {
    stamp(g, ['##.....', '#h#....', '#hh#...', '.#hh##.', '..#hmm#', '...###.'], -10, -22, p)
    stamp(g, ['..##', '..#h', '.#hh', '#hm#', '###.'], 4, -22, p)
    if (kit === 'horde') stamp(g, ['.#.#.#.', '#mamam#', '#mamm#.', '#mmm#..'], -4, -23, p)
    if (kit === 'monster') stamp(g, ['.a..a..', '#ha#ha#', '#mmhhm#', '.#mdm#.'], -11, -13, p)
  }
  if (era >= 2 && !casters.has(id))
    stamp(g, ['.######', '#hhmmm#', '#mcccd#', '#bcccb#', '.####..'], -10, -11, p)
  if (era >= 3) {
    stamp(g, ['.#.....', '#ha##..', '.#haa#.', '..#mhg#', '...###.'], -13, -15, p)
    if (kit === 'steel' || kit === 'industry' || kit === 'modern')
      stamp(g, ['...####..', '.##hhaa#.', '#haammd#.', '.######..'], -5, -22, p)
  }
  g.restore()
}

/** Small standards on beasts and siege engines preserve the chassis,
 * elevation and exact muzzle of independently moving non-humans. */
export function standard(g: Brush, s: Side, era: number, kit: Kit, x: number, y: number) {
  if (era < 1) return
  const [h, m, d, a] = kits[kit]
  const p = { '#': ink, c: colors[s], b: darks[s], l: lights[s], a, d, h, m }
  stamp(g, ['..##########', '.#lllccccc##', '#cccccccc#h#', '.#bbbbbbb#d#', '..#######.##', '..........##', '..........##', '..........##'], x, y, p)
  if (era >= 2) stamp(g, ['..#..', '.#a#.', '#aha#', '.#a#.', '..#..'], x + 3, y, p)
  if (era >= 3) stamp(g, ['...#', '..#h', '.#ah', '#aad', '###.'], x + 7, y - 4, p)
}
