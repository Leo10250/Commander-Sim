import type { Kind } from '../game/content'
import type { FrontierTown } from '../game/frontier'
import { oval, rect, stamp, type Brush } from './art'
import { arms, hasCrest } from './royalArms'
import type { Tradition as Oath } from '../game/founding'
export type { Oath }

// Both the town sheet and the coronation animation use these anchor
// points. The town sheet paints at two world units per pixel.
export function bannerPosts(rank:number) {
  return {x:[46,54,67,68,58][rank],y:[-52,-58,-66,-68,-69][rank]}
}

export function townOath(t: FrontierTown, founder?: Kind, opening=false): Oath | undefined {
  if (t.owner !== 0 || t.orcs || t.scorched) return
  if (hasCrest(founder,opening)) return founder
}

const ink = '#231e34'
export const oathShade = { graveKnight:'#281c42', wolfRider: '#152e57', healer: '#12423c', fireDrake: '#511e34', orcHunter:'#1a2235', pike:'#172a55' }
const tile = { graveKnight:'#8f76b4', wolfRider: '#4595cd', healer: '#38bb71', fireDrake: '#f04a1d', orcHunter:'#7b8ba6', pike:'#508adb' }
const plaster = { graveKnight:'#c3c2dc', wolfRider: '#9cbed5', healer: '#ffe7a6', fireDrake: '#895562', orcHunter:'#b49882', pike:'#ffdf98' }

// One half of each carved gable, mirrored at the ridge. Shape carries the
// oath at map scale, even where a banner is lost in the crowd.
const gables = {
  graveKnight:[
    '...........c....','..........#w#...','..........#c#...','##.......#trt#..',
    'w#.......#rrs#..','tc#......#rts#..','rt#.....#ctrtc#.','rtc#...#trrrrs#.',
    'srtc###ttrstss#.','rsttrrrrssctrs#.','srttttrrrcwcrs#.',
    'rssrrtttrrctrs#.','trrssrrrrrrsss#.','tttrrssttrrtrrt#','rrtttrrrrstttrr#',
    'ssrrttttttttttr#','ccccccccccccccc#','######ctc######.','......#c#.......',
  ],
  // The hunters bind overlapping iron plates between a pair of tusks.
  orcHunter: [
    '............##..', '...........#w#..', '##........#ww#..', 'wg#......#wwt#..',
    'ggg#....#wwt#...', 'cggs#..#wwts#...', 'tttt###wwts#....', 'rrrtttwwts#.....',
    'ssrrrttts##.....', 'gggsssrrrtt#....', 'tttgggssrrtt#...', 'rrrtttgggsrrt#..',
    'ssrrrttttggggg#.', 'ttssssrrrrttttt#', 'rrrtttssssrrrrr#', 'ggggggggggggggg#',
    'ssssssssssssss#.', '#######gtg####..', '.......#g#......', '........#.......',
  ],
  // The Free Towns' twin lookouts echo their open city gate.
  pike: [
    '.......###.###..', '.......#w#.#w#..', '.......#ct#ct#..', '.......#ttttt#..',
    '..##...#rsssr#..', '##ct#..#rgwgr#..', 'wctrt###rgwgr#..', 'cttrrtt#rsssr#..',
    'ttrrttttttttr#..', 'rsrrrrrrrrrrr#..', 'rrssrrtttrrttt#.', 'tttrssrrrrrrrrr#',
    'rrrtttrssrrrrrr#', 'ssrrrrtttrsssss#', 'ggggggggggggggg#', 'sssssscttcsssss#',
    '######cggc#####.', '......#tt#......', '.......##.......',
  ],
  wolfRider: [
    '...........##...', '..........#w#...', '.........#ww#...', '........#wcw#...',
    '##.....#wccw#...', 'cw#...#wcrrw#...', 'ccw###wcrrsw#...', 'tccwwwccccw#....',
    'rttccccccw#.....', 'rrrtttttcw#.....', 'rrrssrrttcw#....', 'rsgggsrrttcw#...',
    'sgwgggsrrttcw#..', 'gs###gsrrrttcw#.', 'ssssssttrrrttcw#', 'ccwwwcccccccccc#',
    'ssssssccssssccs#', '#######c####c##.', '.......#....c...', '............#...',
  ],
  healer: [
    '##..............', 'wg#.............', 'gg#...##........', 'rr#..#ct##......',
    'tt###ctttr#.....', 'cctttttrr#......', 'ttttrrrs#.......', 'rrrssss#..pp....',
    'gggggg##.pwwp...', 'sssssst#pwpwp...', 'cctttttrppgp.pp.', 'tttttttrrp##pwp.',
    'trrrttrrrttttpr#', 'rsrrrsrrrtrrrrs#', 'gssrsssrrrssss#.', 'gggsgggsssggg#..',
    '###g###ggg#p#...', '..........pwp...', '...........p....',
  ],
  fireDrake: [
    '..#.............', '.#g#............', '##tg#...........', 'gttr#......##...',
    'wgtr#.....#t#...', 'wwgt#....#gt#...', 'gwgr#...#gtr#...', 'trr#...#gtrs#...',
    '###...#gtrs#....', 'ggg###rtrs#.....', 'rrrttttrs##...##', 'ssrrtttrss####t#',
    'rrsrrrtttrrrgt#.', 'ttrrsrrtttttt#..', 'ggtttrrsrrrs#...', 'rrgggtttggg#....',
    '##rrrgggrr#.....', '..###rrr##......', '.....###........',
  ],
}

export function oathHouse(g: Brush, oath: Oath, high: boolean, hall = false, porch = false) {
  const [roof, edge, emblem] = arms[oath], shade = oathShade[oath]
  const h = (high ? 21 : 13) + (porch ? 3 : 0)
  const colors = { '#': ink, s: shade, r: roof, t: tile[oath], c: edge, g: '#ffbf32', w: '#fffad9', p: '#ff85ac' }
  if (hall) g.scale(2, 2)
  if (porch && oath === 'fireDrake') {
    stamp(g, ['#######', '#wgggt#', '#######', '.#rrr#.', '.#sst#.', '.#rrr#.', '.#sst#.', '.#rrr#.',
      '.#sst#.', '.#rrr#.', '.#sst#.', '.#rrr#.', '.#sst#.', '.#rrr#.'], -11, -h - 15, colors)
  }
  rect(g, ink, -12, -h, 25, h + 1)
  rect(g, plaster[oath], -11, -h + 1, 23, h - 2)
  rect(g, shade, -11, -h, 23, 4)
  rect(g, shade, -11, -3, 23, 2)
  for (const side of [-1, 1]) {
    rect(g, shade, side * 10 - 1, -h, 3, h)
    rect(g, roof, side * 10 - 1, -h, 2, h - 2)
    rect(g, tile[oath], side * 10 - 1, -h + 3, 1, h - 7)
    rect(g, colors.g, side * 10 - 1, -4, 3, 1)
    for (let y = -9; y > -h; y -= 8) {
      rect(g, ink, side * 7 - 1, y, 3, 6)
      rect(g, colors.g, side * 7, y + 1, 1, 4)
      rect(g, colors.w, side * 7, y + 1, 1, 2)
    }
    g.save()
    g.scale(side, 1)
    stamp(g, gables[oath], 0, -h - 15, colors)
    g.restore()
  }
  rect(g, ink, -4, -10, 9, 10)
  rect(g, roof, -3, -9, 7, 9)
  rect(g, shade, 0, -9, 3, 9)
  rect(g, ink, 0, -8, 1, 8)
  rect(g, colors.g, -1, -5, 3, 1)
  rect(g, shade, -5, -11, 11, 2)
  rect(g, colors.g, -5, -11, 11, 1)
  rect(g, '#ab8175', -4, -1, 9, 1)
  if (hall || (high && !porch)) {
    oval(g, ink, 0, -h + 1, 7, 7)
    oval(g, colors.g, 0, -h + 1, 6, 6)
    oval(g, shade, 0, -h + 1, 5, 5)
    stamp(g, [...emblem], -3, -h - 2, { '#': edge })
  } else if (porch) {
    if (high) stamp(g, ['.###.', '#g#g#', '#w#w#', '#####', '#g#g#', '#####'], -2, -20, colors)
    stamp(g, ['..###########..', '.#ctttrtttrtt#.', '#ttrrrtrrrtrrt#', '#ggggggggggggg#', '.##..#####..##.'], -7, -13, colors)
    const posts = oath === 'healer' ? ['..#..', '.ppp.', 'pwpgp', '.ppp.', '..g..'] :
      oath === 'wolfRider' ? ['..c..', '.wcw.', '.wcc.', '..c..', '..c..'] : ['..#..', '.ggg.', '.gwg.', '.tgt.', '..#..']
    for (const x of [-8, 4]) stamp(g, posts, x, -10, colors)
  }
}

// Mark both ends of the high street. The road itself stays open for units.
export function oathGate(g: Brush, oath: Oath, x: number, y: number) {
  g.save()
  g.translate(x, y)
  oval(g, '#291c3966', 0, 0, 14, 4)
  rect(g, ink, -3, -19, 7, 19)
  rect(g, '#8f5446', -2, -18, 4, 17)
  rect(g, '#d28146', -2, -15, 1, 13)
  const grit = oath === 'healer' ? '#ffb4cb' : oath === 'wolfRider' ? '#def8ff' : oath==='fireDrake' ? '#eb752c' : arms[oath][1]
  for (let i = 0; i < 18; i++) {
    const dx = i * 7 % 29 - 14, dy = i * 11 % 7 - 3
    rect(g, i % 3 ? oathShade[oath] : grit, dx, dy, i % 3 ? 2 : 3, 1)
  }
  if (oath === 'orcHunter' || oath === 'pike' || oath === 'graveKnight') {
    const [roof,edge,crest]=arms[oath],shade=oathShade[oath]
    const paint={'#':ink,w:'#fffce2',t:tile[oath],s:shade,r:roof,c:edge}
    if(oath==='orcHunter'){
      for(const side of [-1,1]){
        g.save()
        g.scale(side,1)
        stamp(g,['......##','.....#w#','....#ww#','...#wwt#','..#wwt#.','.#wwts#.','#wwtt#..','#ccts#..','#rrs#...'],2,-30,paint)
        g.restore()
      }
    }else if(oath==='graveKnight'){
      stamp(g,['......c......','..c..#w#..c..','.#w#.#c#.#w#.','.#c##tct##c#.','.#trrtrtrrt#.','.#rtttrtttr#.','.#ccccccccc#.'], -6,-28,paint)
    }else{
      stamp(g,['###..###..###','#w#..#w#..#w#','#ct##ctt##ct#','#rrrrrrrrrrr#','#sssssssssss#'], -6,-26,paint)
    }
    rect(g,ink,-7,-22,15,18)
    rect(g,edge,-6,-21,13,16)
    rect(g,roof,-5,-20,11,14)
    stamp(g,[...crest],-3,-18,{'#':edge})
    for(const y of [-7,-4])rect(g,shade,-9,y,19,2)
  } else if (oath === 'healer') {
    for (const [u,v] of [[-7,-14],[6,-13],[8,-20],[-2,-22]]) {
      oval(g, oathShade.healer, u, v, 9, 7)
      oval(g, tile.healer, u, v - 2, 8, 5)
      oval(g, '#ed6799', u, v - 4, 8, 5)
      oval(g, '#ffb4c6', u - 1, v - 6, 6, 4)
      for (let i = 0; i < 12; i++) {
        const dx = (i * 7 + v * v) % 13 - 6, dy = i * i % 10 - 9
        rect(g, i % 4 === 0 ? '#fff3db' : i % 2 ? '#ffbdce' : '#db4d82', u + dx, v + dy, 2, 2)
      }
      rect(g, '#ffe732', u + 2, v, 3, 3)
      rect(g, '#fff7d4', u + 2, v, 2, 1)
    }
  } else if (oath === 'wolfRider') {
    for (let tier = 0; tier < 3; tier++) {
      const r = 13 - tier * 3, top = -24 - 7 * tier
      for (let i = -r; i <= r; i++) {
        const offset = Math.abs(i), tips = Math.abs(i * i + tier) % 5
        const v = top + Math.round(offset * 1.15) + tips
        rect(g, ink, i, v - 1, 1, 11)
        rect(g, oathShade.wolfRider, i, v, 1, 9)
        rect(g, tile.wolfRider, i, v, 1, 7 - tips)
        rect(g, i > 0 ? '#96dff7' : '#e1fcff', i, v, 1, 5 - tips)
      }
    }
  } else {
    rect(g, ink, -6, -16, 13, 15)
    rect(g, oathShade.fireDrake, -5, -16, 11, 13)
    rect(g, tile.fireDrake, -2, -15, 5, 10)
    rect(g, '#ffcd49', -1, -15, 3, 8)
    rect(g, ink, -8, -4, 17, 4)
    rect(g, '#b5543b', -7, -3, 15, 2)
    rect(g, '#ffb535', -6, -3, 12, 1)
    for (let i = 0; i < 6; i++) {
      rect(g, ink, -6 - i, -13 - i, 13 + i * 2, 2)
      rect(g, i === 5 ? '#ffcf53' : '#ad5142', -5 - i, -13 - i, 11 + i * 2, 1)
    }
    g.scale(2, 2)
    stamp(g, ['....r....','....rr...','...rgr..r','.r.rggr.r','.rrgwgrgr','.rgwwwgg.','..gwwwg..'], -4, -16,
      { r: '#ff5025', g: '#ffb11b', w: '#fffbb4' })
  }
  g.restore()
}
