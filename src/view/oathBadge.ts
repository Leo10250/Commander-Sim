import {readyJ} from '../game/mastery'
import type {Frame} from '../game/model'
import {stamp,type Brush} from './art'
import {arms,hasCrest} from './royalArms'

// The gold point of the ordinary player marker is still the aiming reference.
// The crest above it stays the same size at every zoom level.
export const crests={
  graveKnight:[
    '.....#.....',
    '##..#g#..##',
    '#a###a###a#',
    '#saagagaas#',
    '.#wwwwwww#.',
    '.#wsswssw#.',
    '.#waawaaw#.',
    '..#wwsww#..',
    '..#wswsw#..',
    '...#www#...',
    '....###....',
  ],
  orcHunter:[
    '#####.#####',
    '#wwa###aww#',
    '#ww#####ww#',
    '#a#w###w#a#',
    '###wa#aw###',
    '.###gwg###.',
    '..#aagaa#..',
    '.#aa###aa#.',
    '#wa#...#aw#',
    '#ga#...#ag#',
    '###.....###',
  ],
  pike:[
    '.#.#...#.#.',
    '#w#w#.#w#w#',
    '#aaa#g#aaa#',
    '.#s#gwg#s#.',
    '.#a#####a#.',
    '.#awwwwwa#.',
    '.#as###sa#.',
    '.#as#.#sa#.',
    '.#ss#.#ss#.',
    '#waa#.#aaw#',
    '####...####',
  ],
  wolfRider:[
    '##.......##',
    '#a#.....#a#',
    '#wa#####aw#',
    '#swawwwaws#',
    '#saaswsaas#',
    '#a##awa##a#',
    '.#wwawaww#.',
    '.#sawwwas#.',
    '..#sw#ws#..',
    '...#aaa#...',
    '....###....',
  ],
  healer:[
    '....###....',
    '..##wpw##..',
    '.#ppwpwpp#.',
    '.#wwgggww#.',
    '..#pgwgp#..',
    '.#wwgggww#.',
    '##ppwwwpp##',
    '#aa##p##aa#',
    '.#saa#aas#.',
    '..##sas##..',
    '....###....',
  ],
  fireDrake:[
    '....##.....',
    '....#g#....',
    '...#agg#...',
    '.#.#asga##.',
    '#a#asssa#a#',
    '#asaggssaa#',
    '#saawggsas#',
    '#sagwwwgas#',
    '.#sagwgas#.',
    '..##aaa##..',
    '....###....',
  ],
}
const wings={
  graveKnight:['......##','...###a#','.##aaw#.','#aass#..','#ss##...','###.....'],
  orcHunter:['##......','#w#####.','#aawww##','.##asss#','...####.'],
  pike:['..######','##wwaws#','#aaass#.','.##ss#..','...##...'],
  wolfRider:['...#####','###waa##','#waass#.', '.##ssa##','...####.'],
  healer:['..#####.','##wwaa##','#aaass#.', '.#ass#..','..###...'],
  fireDrake:['.....###','..###ag#','##gaas#.', '#ass##..','##sa#...','..###...'],
}

export function oathColors(key:keyof typeof crests):Record<string,string>{
  const [s,a]=arms[key]
  return {'#':'#101629',s,a,w:'#fffbe5',p:'#fc86a4',g:'#ffcc42'}
}

export function oathBadge(g:Brush,f:Frame,x:number,y:number,reduced:boolean){
  if(f.basin?.starAge)return
  const b=f.basin!,j=b.journey!,h=f.heroes[0],key=j.heart?.coronation?.kind
  if(!j.founded||h.back||h.slot!==-1||f.tick-j.foundedAt<170||!hasCrest(key,!!j.opening))return
  const colors=oathColors(key)
  g.save()
  g.translate(Math.round(x),Math.round(y)-6)
  g.scale(2,2)
  // Leave room on either side for the counterattack and rally cues.
  if(!readyJ(h,b.teams[0],f.tick)){
    const flutter=reduced?0:Math.round(Math.sin(f.tick/(h.moving?7:16)))
    for(const side of [1,-1]){
      g.save()
      g.scale(side,1)
      stamp(g,wings[key],4,-7+flutter,colors)
      g.restore()
    }
  }
  g.translate(-.5,0)
  stamp(g,crests[key],-5,-11,colors)
  g.restore()
}
