import { bowPixels } from './bowArt'
import { type Blade, type Suit, type Familiar, type Find, slotOf } from '../game/treasures'
import { canvas, rect, stamp, type Pose, type Brush } from './art'

type Paint = [number, number, number]
const inks:Record<Find,Paint>={
  vein:[0xfffac1,0xffb62d,0x994033],mooncap:[0xe8ffda,0x79ffb3,0x6544ba],magpie:[0xfff8ad,0xe9ad43,0x174973],
  sunfall:[0xfff7ad,0xffa527,0xb63132],conduit:[0xffffbd,0x65f2ff,0x4051ce],
  glacier:[0xf4ffff,0x77e2ff,0x3065bc],caldera:[0xffef86,0xff6921,0x8b2139],
  harvest:[0xffddf0,0xff4f94,0x7b2460],vortex:[0xccffef,0x35fabb,0x166376],
  phoenix:[0xfff597,0xff652f,0x9e1f44],thorn:[0xffe6ae,0xcc7fff,0x593683],
  ghost:[0xa6ffef,0x36b8df,0x212966],tide:[0xeaffff,0x5894ff,0x16357e],
  gale:[0xffffff,0xffcd50,0x865047],grove:[0xf8ffa7,0x86e643,0x1d7556],
  wasp:[0xffffd7,0xffbd2f,0xab503a],moth:[0xf6ffe4,0x77ffc9,0x1a9686],
  fox:[0xfff7cc,0xff7228,0xb3283a],bat:[0xff8da4,0x9953cc,0x412973],
  wisp:[0xfcffff,0x75eaff,0x4666d3],drumling:[0xffe88a,0xec495b,0x9a343f],
}
const hex=(n:number)=>'#'+n.toString(16).padStart(6,'0')
const ink='#14152d', gold='#ffbc47', white='#ffffef'
const palette=(id:Find)=>{
  const [h,m,d]=inks[id]
  return {'#':ink,h:hex(h),m:hex(m),d:hex(d),g:gold,w:white,a:'#af6337',s:'#483755'}
}
export const shine=(id:Find)=>hex(inks[id][1])
export const light=(id:Find)=>hex(inks[id][0])

// One grip at the origin. Rotate this very same art into the hand,
// the bag and the airborne treasure, including the bow string.
const arms=new Map<string,HTMLCanvasElement>()
export function wield(g:Brush,id:Blade,pose:Pose='idle') {
  const key=id==='glacier'?id+pose:id
  if(!arms.has(key)){
    const hand=canvas(48,52)
    hand.translate(23,30)
    weaponPixels(hand,id,pose)
    arms.set(key,hand.canvas)
  }
  g.drawImage(arms.get(key)!,-23,-30)
}

// The soldier atlas is drawn on a smaller grid than the commander. Render
// a loan in place of the usual weapon, inside the marching or riding pose.
export type Loan={id:Blade;pose:Pose;pitch:number}
export function carry(g:Brush,id:Blade,pose:Pose,pitch:number,x:number,y:number) {
  const bow=id==='glacier',s=bow?.84:.78
  g.save()
  g.translate(x,y)
  g.rotate(bow?pitch:pose==='lift'?.1:pose==='cut'?Math.PI/2+pitch*.8:pose==='follow'?1.9:.57)
  g.scale(s,s)
  wield(g,id,pose)
  g.restore()
  rect(g,ink,x-2,y-2,5,5)
  rect(g,gold,x-1,y-1,3,3)
  rect(g,white,x-1,y-1,2,1)
}

function weaponPixels(g:Brush,id:Blade,pose:Pose) {
  const p=palette(id)
  if(id==='glacier')return bowPixels(g,pose,12,{...p,k:ink},true)
  const long=id==='conduit'||id==='harvest'
  rect(g,ink,-2,long?-21:-14,5,long?31:20)
  rect(g,p.d,-1,long?-20:-13,3,long?29:18)
  rect(g,gold,0,long?-20:-12,1,long?29:17)
  if(id==='sunfall'){
    stamp(g,[
      '.....#.....','....#w#....','...#whm#...','..#hwhmd#..','..#wwhmd#..','..#hwhgm#..',
      '..#hwhgm#..','..#mhggd#..','..#hwhgm#..','..#hwhgm#..','..#hgmgm#..','..#hmwgm#..',
      '..#hmwgm#..','..#hhmgd#..','#.#hhmgd#.#','#h##gm##mh#','#ghhmwmhhg#','.##gmhmga##',
      '...##g##...','....#d#....',
    ],-5,-24,p)
  }else if(id==='conduit'){
    stamp(g,[
      '......#......','.....#w#.....','#....#h#....#','#m#.#whm#.#m#','#w#.#whm#.#w#',
      '#wh##whm##hw#','.hm##hmd##mh.','.mh##hmd##hm.','.##hgwhggh##.','...##gmg##...',
      '....#hmh#....','.....###.....',
    ],-6,-26,p)
    for(let i=0;i<4;i++)rect(g,p.m,-1,-13+i*4,3,2)
  }else if(id==='vein'){
    stamp(g,[
      '.........###.........','......###whm###......','....##hhgwhmghh##....','...#hhgddghddgmhh#...',
      '..#hwmd#mgwgmd#mhh#..','.#hhm##.#hhm#..##mh#.','.#hm#...#mgh#....#mh#','#hm#....#dgm#.....#mh',
      '#h#.....#mgh#......#m','#.......#ggg#.......#',
    ],-10,-21,p)
    rect(g,p.h,-1,-11,3,2)
    rect(g,p.g,-2,3,5,2)
  }else if(id==='caldera'){
    stamp(g,[
      '..##...###...##..','.#hm###ghg###mh#.','#hhmhggmwmggmhh#.',
      '#hmmddddhddddmmh#','#mds#mdhmhdm#sdm#','#mds#dmmwmmd#sdm#',
      '#hdd#dmhmhmd#ddh#','#hmmddddhddddmmh#','#mmmaaaagaaaammm#','.###dd#ggg#dd###.',
      '....##.###.##....',
    ],-8,-19,p)
  }else if(id==='harvest'){
    stamp(g,[
      '....#######.........','..##wwhhhhm####.....','.#whhmmmmmmmdd##....',
      '#hmmdd#####mmmd##...','##gm##.....##mmd##..','.#gm#........##hm#..','..##...........#hm#.',
      '................#h#.','.................##.',
    ],-4,-23,p)
  }else{
    stamp(g,[
      '..#.....#..','.#h#...#h#.','#hw#...#wh#','#hhm###mhh#','#hmmdhdmmh#',
      '#mddgwhgdm#','#hdmmhdmmh#','#whm###mhw#','.#m#...#m#.','..#.....#..',
    ],-5,-16,p)
  }
}

const helms:Record<Suit,string[]>={
  mooncap:[
    '.....########.....','...##wmhmmdwd##...','..#wmdmhmmmmwmd#..','.#mhdmwmddmmhmdm#.',
    '#hmmdmmdmdhmmwmdm#','#mmmmhhwwhhmmmmmd#','.##hhmmddmmhhhh##.','...############...',
  ],
  phoenix:[
    '..#.....#......#..','..#h#..#g#...#h#..','...#mh#gwh##hm#...','.#..#mgggggmm#..#.',
    '.#h##dmhwhmd##gh#.','..#hmgmmmmmgmgh#..','...#ddggwggdd##...','....#gds#sdg#.....',
  ],
  thorn:[
    '.#..............#.','.#h#...##.....#h#.','.#hm#.#mh#...#mh#.','..#mm#hwhm###mm#..',
    '...#hmmddmmmmm#...','...#dd#ghg#ddd#...','..#md#d###d#dm#...','..###.......###...',
  ],
  ghost:[
    '.......####.......','.....##dhhm##.....','...##ddmhmmd##....','..#dmdmmhhmmd#....',
    '..#mdmmdddddm#....','.#mmd########d#...','.#md#..hhmhh#d#...','#md#....#...#dm#..',
  ],
  tide:[
    '........#.........','..#....#h#....#...','..#m..#gmg#..m#...','..#hm#hmwmh#mh#...',
    '..#whhmmgmmhhw#...','...#mdgggggdm#....','...#mm#mhmm#m#....','..#hg#..#..#gh#...',
  ],
  gale:[
    '#................#','#h#............#h#','#hwh#.######.#hwh#','.#hhh#mmmghm#hhh#.',
    '.#whhgghwwhgghhw#.','..#hhhgggggghhh#..','...#ghmmdmmmhg#...','....##..g...##....',
  ],
  grove:[
    '.....#.......#....','...##h#...#.#h##..','..#hmm#..#h#mmmh#.','..#hmmd##hm#dmh#..',
    '...##dmhhmmmm##...','..#hhmmghgmdmmh#..','.#mmmdgggggddmmh#.','.#d##...#....##d#.',
  ],
}

export function suit(g:Brush,id:Suit,pose:Pose) {
  const p=palette(id)
  g.save()
  g.translate(pose==='cut'||pose==='bash'||pose==='sprint'?2:pose==='recoil'?-2:0,
    pose==='walk'||pose==='guard'?1:pose==='lift'?-1:0)
  // The eyes stay clear even when a class crest sits behind the helm.
  rect(g,ink,-5,-17,11,8)
  for(const eye of [-3,2]){
    rect(g,p.m,eye-1,-14,4,2)
    rect(g,p.h,eye,-14,2,2)
  }
  stamp(g,['....#######....','...#hhmgmmh#...','..#mddhwhddm#..','..#dddmhmddd#..','...#hmdddmh#...','....#ggagg#....'],-8,-10,p)
  for(const dir of [-1,1]){
    g.save();g.scale(dir,1)
    if(id==='tide'){
      stamp(g,['......###','...###hm#','.##hhmd#.','#mhmmd#..','#md##md#.','.#..##md#'],5,-16,p)
    }else if(id==='mooncap'){
      stamp(g,['...####...','..#hhmd#..','.#hmwdhm#.','#hmmhmmdm#','#ddmmdddd#','.##hhh###.','...#wd#...','...#md#...'],5,-17,p)
    }else if(id==='grove'){
      stamp(g,['......##.','..##.#mh#','.#mh#mh#.','#hhmmh#..','#mmd##...','.#mmhd#..','..##mmh#.','....###..'],5,-15,p)
    }else if(id==='ghost'){
      stamp(g,['.###....','#hmmd#..','.#ddmh#.','.#ddmd#.','..#ddm#.','..#d##m#','..##..##'],5,-11,p)
    }else if(id==='phoenix'){
      stamp(g,['.......#','......#h','...#.#hw','..#h#hw#','.#hwmmd#','#wmmd##.','#dm##...'],5,-17,p)
    }else if(id==='thorn'||id==='gale'){
      stamp(g,['......#','....#h#','...#hm#','..#whd#','.#hmd#.','#mg##..'],5,-17,p)
    }
    stamp(g,['.####..','#hhhm#.','#gmmmd#','#mddd##','.####..'],4,-11,p)
    rect(g,p.d,4,-16,3,7)
    rect(g,p.m,5,-14,1,5)
    g.restore()
  }
  stamp(g,helms[id],-9,-23,p)
  if(id==='ghost')stamp(g,['..#ddm#..','#dmdhmd#.', '.#mmhmd#.', '...#mm#..', '...#d#...'],-4,-14,p)
  g.restore()
}

const beasts:Record<Familiar,string[]>={
  magpie:['.....####....','....#dddd#...','...#dddw#d#..','..#dwwwdddg##','.#dwdddww#...','#dddhwww#....','##dhwww#.....','.#d#gg#......','#dd#..#......','##...........'],
  wasp:['..#...#..','...#.#...','..#####..','.#mwwhm#.','.#d#d#d#.','..#ggg#..','..#ddd#..','...#g#...','....#....'],
  moth:['..#...#..','...#.#...','...#h#...','..#hwh#..','...#g#...','...#d#...','....#....'],
  fox:['..#.....#..','..#m#.#m#..','..#hm#mh#..','#.#mmmmm#..','#hmm#mm#m#.','#mmhwwwwh#.','.#ddmmm##..','..#hmmd#...','...##.##...'],
  bat:['#.....#','#h#.#h#','#m###m#','#mw#wm#','#ddhdd#','.#www#.','..#d#..'],
  wisp:['.....#.....','....#h#....','..##hw##...','.#hmwhmh#..','.#hwhhmm#..','#mm#m#mmd#.','.#mmwmmh#..','..#dmhh#...','...#mh#....','..#m##.....','..##.......'],
  drumling:['....##.....','..##hh##...','.#ghmggg#..','.#d#hh#d#..','#mmhwwhmm#.','#ghgggghg#.','#dggmggmd#.','.#mghggm#..','..######...','..#g#.#g#..'],
}

export function familiar(g:Brush,id:Familiar,beat:number) {
  const p=palette(id)
  if(id==='magpie'){
    for(const side of [-1,1]){
      g.save()
      g.translate(-1,0);g.scale(side,1);g.rotate(-.45+Math.sin(beat*.67)*.84)
      stamp(g,['........#','......##d','....##hd#','..##whdd#','.##wwdd#.', '#hdddd#..','#####....'],0,-6,p)
      g.restore()
    }
    stamp(g,beasts[id],-6,-4,p)
    rect(g,p.h,5,0,3,3)
    rect(g,p.g,5,2,3,2)
    return
  }
  if(id==='wasp'||id==='bat'||id==='moth'){
    const bat=id==='bat', moth=id==='moth'
    const wing=bat?['...####','..#hmm#','.#hmd#.','#hmdm#.','##d#d#.','..#.#..']
      :moth?['..####.','.#whhm#','#hmghm#','#hmmh#.','.#hh#.','.#mgm#','..#h#.','...#.']
      :['..####.','.#wwhh#','#whhm#.','.###...']
    const angle = bat ? -.12+Math.cos(beat*.65)*.83 : moth ? Math.sin(beat*.42)*.36 : -.5+Math.sin(beat*2)*.62
    for(const dir of [-1,1]){
      g.save()
      g.scale(dir,1);g.translate(2,0)
      g.rotate(angle)
      stamp(g,wing,0,moth?-5:-4,p)
      g.restore()
    }
    stamp(g,beasts[id],bat?-3:-4,bat?-4:-5,p)
    if(id==='wasp')rect(g,p.a,0,4,1,2)
    return
  }
  if(id==='fox'){
    g.save()
    g.translate(-3,2);g.rotate(Math.sin(beat*.48)*.5)
    stamp(g,['.##....','#ww#...','#whm#..','.#hmm#.','.#mdmm#','..#ddm#','...###.'],-6,-6,p)
    g.restore()
  }else if(id==='wisp'){
    for(let i=0;i<3;i++){
      const phase=beat*.32+i*2.094
      rect(g,i===2?p.h:p.m,Math.round(Math.sin(phase)*7),Math.round(Math.cos(phase)*6),2,2)
    }
  }else{
    for(const dir of [-1,1]){
      g.save();g.scale(dir,1);g.translate(6,0)
      g.rotate(-.55+dir*Math.cos(beat)*.55)
      rect(g,ink,-1,-6,3,8);rect(g,gold,0,-5,1,6)
      rect(g,ink,-2,-7,5,4);rect(g,white,-1,-6,3,2)
      g.restore()
    }
  }
  stamp(g,beasts[id],-5,-5,p)
}

export function itemArt(g:Brush,id:Find){
  const slot=slotOf(id)
  g.save()
  if(slot==='weapon'){
    if(id==='glacier') g.scale(1.25,1.25)
    else if(id==='vortex'){
      for(const d of [-1,1]){
        g.save();g.translate(5*d,0);g.rotate(d*.55);g.scale(1.35,1.35);g.translate(0,6)
        wield(g,'vortex');g.restore()
      }
    }else{
      g.rotate(.68)
      if(id==='caldera') g.scale(1.43,1.43)
      else if(id==='sunfall')g.scale(1.4,1.4)
      else if(id==='conduit')g.scale(1.24,1.24)
      else g.scale(1.16,1.16)
      g.translate(0,id==='caldera'?7:9)
    }
    if(id!=='vortex')wield(g,id as Blade)
  } else if(slot==='armor'){
    g.translate(0,17)
    g.scale(1.25,1.25)
    rect(g,ink,-6,-17,13,9)
    suit(g,id as Suit,'idle')
  } else {
    g.scale(1.9,1.9)
    familiar(g,id as Familiar,0)
  }
  g.restore()
}
const icons=new Map<Find,string>()
export function itemIcon(id:Find){
  if(!icons.has(id)){
    const g=canvas(42,42)
    g.translate(21,21)
    itemArt(g,id)
    icons.set(id,g.canvas.toDataURL())
  }
  return '<img alt="" draggable="false" src="'+icons.get(id)+'">'
}
