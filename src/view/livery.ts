import { colors, darks, lights, stamp, oval, rect, type Pose, type Brush } from './art'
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

export type Attire = Pick<TeamView, 'plan'|'phase'|'primary'|'era'|'mastery'>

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
    const family = team.phase ? team.primary : null
    const color =
      family === 'industry' ? steel : family === 'arcane' ? violet : family === 'savage' ? ember : ivory
    if (family === 'savage') {
      for (const x of [-7, 4]) stamp(g, ['w..', 'ww.', '.ww', '.##'], x, -24, p)
    } else if (family === 'arcane') {
      stamp(g, ['..m..', '.mwm.', 'mwlwm', '.mmm.', '..m..'], -3, -25, p)
    } else if (family === 'industry') {
      stamp(g, ['..######', '#sswss#s', '#cddccd#'], -7, -21, p)
    }
    if (team.era >= 1) rect(g, p.l, -6, -7, 8, 2)
    if (team.era >= 2) rect(g, steel, -8, -11, 3, 4)
    if (team.era >= 3) stamp(g, ['#w#', 'wcw', '#w#'], -7, -12, p)
    // Rank follows the commander through peaceful and damaged eras.
    // A clasp, trailing plume and gilt wing sit behind the faction crest.
    if (team.mastery >= 3)
      stamp(g, ['####......', '#www####..', '.#wwwwwe##', '..#eeeeee#', '...##eeww#', '.....#####'], -18, -24, p)
    if (team.mastery >= 2)
      stamp(g, ['....####', '...#llw#', '..#llcc#', '.#lccd#.', '.#ccd#..', '#cd##...', '###.....'], -16, -20, p)
    if (team.mastery)
      stamp(g, ['.###.', '#www#', '#wle#', '#wee#', '.###.'], -11, -21, p)
    rect(g, color, -5, -14, 10, 1)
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

export function apparatus(g: Brush, id: string, s: Side, pose: Pose) {
  const p = projection(s),
    move = pose === 'walk' || pose === 'cut',
    raise = pose === 'lift'
  if (id==='troll' || id==='titan') {
    const titan=id==='titan'
    oval(g,'#142e426c',0,1,titan?23:17,5)
    g.save()
    g.scale(2,2)
    // Stone shoulders and a cleft crest distinguish a titan from the
    // tusked, club-wielding troll, even when neither is moving.
    const skin=titan?{u:'#667694',v:'#40496c',h:'#b5cbd3',a:'#ffba68'}:
      {u:'#73a249',v:'#40634a',h:'#b2d857',a:'#ce7752'}
    const kit={...p,...skin}
    const stride=pose==='walk'?1:pose==='stride'?-1:0
    for(const d of [-1,1])stamp(g,['.####.','#uuvv#','#vuuu#','######'],d*(3+stride)-3,-3,kit)
    g.translate(0,pose==='recoil'?2:move?1:0)
    stamp(g,[
      '....########....',
      '..##lllllccc##..',
      '.#lccccccccccd#.',
      '#suuhhhuuuuuvvs#',
      '#cvvhccclcuvvdc#',
      '.#dvucccclddvd#.',
      '..#uucdccduuv#..',
      '...#vccgddvv#...',
      '...#ddwggwdd#...',
      '...#ccddcdcc#...',
      '....########....',
    ],-8,-13,{...kit,g:ember})
    if(titan) {
      stamp(g,[
        '.##.....##..',
        '.#h##.##h#..',
        '.#hua#auh#..',
        '.#huuauuh#..',
        '##hhuauuh##.',
        '#vhhuauuuuv#',
        '#vv#####vvv#',
        '.#v#eee#vv#.',
        '.#vuuuuuuv#.',
        '..#vvavvv#..',
        '...######...',
      ],-6,-20,kit)
      for(const d of [-1,1]){
        stamp(g,['..##.....','.#hu##...','.#hhuu###','##hlccuu#','#hcccllv#','#uccddcv#','.#######.'],d<0?-11:3,-16-(raise?4:0),kit)
        stamp(g,['.#####.','#hhuuu#','#auuuv#','#vaauv#','#vvaav#','.#####.'],d<0?-12:6,raise?-21:-10,kit)
      }
    } else {
      stamp(g,[
        '....######....',
        '...#acclla#...',
        '...#lllllc#...',
        '##.#huuhuu#.#.',
        '#u#hhuuvvu##u#',
        '.#uuv#wuvuuv#.',
        '..#wuuuuuuw#..',
        '..#wwvvvvww#..',
        '...#vuuuvv#...',
        '....######....',
      ],-6,-18,kit)
      stamp(g,['.####.','#cllc#','#cccd#','#dccd#','#uhhu#','#vuvv#','.####.'],-9,-11,kit)
      g.save()
      g.translate(6,-8)
      g.rotate(raise?-.26:pose==='recoil'?1.4:.47)
      rect(g,ink,-1,-8,3,12)
      rect(g,'#cc8448',0,-8,1,11)
      stamp(g,['.#####.','#swwws#','#avava#','#sssss#','#vaava#','.#####.'],-3,-12,kit)
      g.restore()
    }
    g.restore()
    return true
  }
  if (id === 'aegisDrone' || id === 'repairDrone' || id === 'plasma') {
    const heavy = id === 'plasma',
      guard = id === 'aegisDrone'
    oval(g, '#10203355', 0, 1, 13, 4)
    g.save()
    g.translate(0, heavy ? -8 : move ? -18 : -16)
    if (heavy) {
      rect(g, ink, -13, -1, 26, 9)
      rect(g, p.c, -11, 0, 22, 6)
      for (const x of [-10, 4]) rect(g, jade, x, 6, 6, 2)
      g.save()
      g.translate(3, -1)
      g.rotate(raise ? -1.02 : -0.57)
      rect(g, ink, -2, -5, 21, 9)
      rect(g, p.l, 0, -3, 18, 5)
      rect(g, jade, 13, -3, 6, 5)
      g.restore()
    }
    stamp(
      g,
      [
        '....#######....',
        '..##sssssss##..',
        '.#cccccccccdd#.',
        '##cd######ddc##',
        '#dc#jjwwjj#ccd#',
        '.##d######dd##.',
        '...##ddddd##...',
        '.....#####.....',
      ],
      -7,
      -7,
      p,
    )
    if (!heavy)
      for (const d of [-1, 1]) {
        const x = d * 10
        rect(g, ink, x - 2, -4, 5, 10)
        rect(g, p.c, x - 1, -3, 3, 8)
        if (guard) rect(g, jade, x - 1, -6, 3, 3)
        else {
          rect(g, jade, x - 2, 7, 5, 1)
          rect(g, jade, x, 5, 1, 5)
        }
      }
    g.restore()
    return true
  }
  if (id === 'outrider') {
    oval(g, '#10203355', 0, 0, 16, 3)
    for (const x of [-9, 9]) {
      oval(g, ink, x, -3, 5, 5)
      oval(g, steel, x, -3, 3, 3)
      rect(g, ink, x - 1, -5, 2, 4)
    }
    stamp(
      g,
      [
        '...##########....',
        '.##lccccccccc##..',
        '##cccddddddccll##',
        '#dsddssssdddwwww#',
        '.#ddccccccdddd##.',
        '..############...',
      ],
      -9,
      -10,
      p,
    )
    rect(g, ink, -3, -11, 18, 3)
    stamp(
      g,
      ['.#######.', '#ssssscc#', '#ccccccc#', '#dd#jjjj#', '.#dd####.', '..#ccc#..', '..#dccl#.'],
      -6,
      -17,
      p,
    )
    return true
  }
  if (['mutant', 'spitter', 'ravager', 'regenerator', 'behemoth'].includes(id)) {
    const giant = id === 'behemoth',
      wild = id === 'ravager',
      skin = giant ? '#7e658b' : wild ? '#7e6a3c' : '#629047'
    g.save()
    if (giant) g.scale(1.53, 1.53)
    oval(g, '#18334266', 0, 1, 12, 4)
    for (const x of [-8, 3]) {
      rect(g, ink, x + (move ? 2 : 0), -8, 5, 10)
      rect(g, skin, x + 1 + (move ? 2 : 0), -7, 3, 7)
    }
    oval(g, ink, -1, -9, 12, 9)
    oval(g, skin, -1, -9, 10, 7)
    // A small heraldic harness leaves the muscle and jaw silhouettes visible.
    stamp(g,['..#####..','.##lllc##','##lccccd#','#dcccwcc#','.dccddcd.','..dcccd..','...#c#...','....#....'],-10,-13,p)
    const q = { ...p, u: skin, z: giant ? '#bd9eca' : '#bce269' }
    for (const x of [-11, -6, -1]) stamp(g, ['..z.', '.zz.', 'zuu.', 'uuu.'], x, -19 + (move ? 0 : 1), q)
    if (id === 'regenerator') {
      for (const x of [-9, -4, 1]) stamp(g, ['.jj.', 'jwwj', 'jjjj', '.jj.'], x, -20 + (move ? 1 : 0), q)
    }
    stamp(
      g,
      [
        '..#######...',
        '.#uzzuzuu#..',
        '##uuuuuuu##.',
        '#uu##e###u##',
        '#uuuuuuuuuu#',
        '.#uu#w#w#w#.',
        '..##dduud#..',
        '....#####...',
      ],
      0,
      -16 + (move ? 1 : 0),
      q,
    )
    if (id === 'spitter') oval(g, '#bfff64', 9, -9, move ? 4 : 3, 3)
    if(giant) {
      stamp(g,['w........','ww.......','.ww......','.ewww....','..eewwww.','...##eee#'],-16,-24,q)
      stamp(g,['..z..z..','..z..z..','.zzz.zzz','zzzzzzzz','uuruuuuu'], -6,-22,{...q,r:p.c})
    }
    if (wild || giant) for (const x of [-10, 8]) stamp(g, ['..w.', '.ww.', '.ew.', '.#e#'], x, -20, q)
    g.restore()
    return true
  }
  return false
}
