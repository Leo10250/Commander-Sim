import { Texture } from 'pixi.js'
import type { RivalSource } from '../game/rivalEconomy'
import { say } from '../i18n'
import { canvas, oval, rect, stamp, type Brush } from './art'

const ink='#20182e',red='#c02a39',oxblood='#741d33',gold='#f7af3d',cream='#fff1ac'
const palette={k:ink,r:red,d:oxblood,g:gold,l:cream,w:'#fffcf0',s:'#afd1e6',b:'#597090',o:'#784030',a:'#cd7836'}

// A single device on the stores, the scout's report and the campaign map.
const devices={
  ingots:[
    '....kkkkkk....','...kwwwwssk...','...kssssbbk...','...kbbbbbbk...',
    '.kkkkkkkkkkkk.','kwwwwskkwwwwsk','kssssbkkssssbk','kbbbbbkkbbbbbk','kkkkkkkkkkkkkk',
  ],
  grain:[
    '.....l....','....llg...','....lgg...','ll...g..ll','llg....llg','glgg..llgg',
    '.ggg.gggo.','ll..g...ll','llg.g..llg','.lggg.lgg.','..gggggg..','....gg....','....gg....',
  ],
  shoe:[
    '.lll....lll.','lwsg....lwsg','lwsk....lwsk','lsb......lsb','lsb......lsb',
    'lsb......lsb','lwsk....lwsk','lwsg....lwsg','.lwsg..lwsg.','..lwwwwssg..','...lssssg...',
  ],
  axe:[
    '......gg......','ww...kgak...ww','wwsskkggkkssww','wsssssggsssssw','wssbbbgabbbssw',
    'ssbkkkggkkkbss','sbk..kgak..kbs','b....kgak....b','.....kgak.....','.....kgak.....',
    '.....kgak.....','.....kllk.....',
  ],
}
const device=(s:RivalSource)=>s.iron?'ingots':s.kind==='outrider'?'shoe':s.kind==='giant'?'axe':'grain'
const badges=new Map<string,HTMLCanvasElement>()

export function rivalCaption(s:RivalSource,short=false,byRoad=false){
  const role=s.iron?say('Iron','铁料'):s.kind==='outrider'?say('Riders','骑兵'):
    s.kind==='giant'?say('Giants','巨人'):say('Provisions','粮草')
  if(short)return role
  if(!s.held)return say('Rival supply cut','敌军补给已切断')
  if(!s.secure)return role+say(' halted','停供')
  if(s.iron)return byRoad?say(`${s.iron} iron per wagon`,`每车 ${s.iron} 铁`):say(`+${s.iron} iron per draft`,`每次征兵 +${s.iron} 铁`)
  return device(s)==='grain'?say(`+${s.food} provisions per draft`,`每次征兵 +${s.food} 粮草`):role
}

/** Centred at the current origin. Lowered, crossed colours mean no dispatch. */
export function rivalBadge(g:Brush,s:RivalSource){
  const motif=device(s),active=s.held&&s.secure
  const key=motif+Number(active)
  let image=badges.get(key)
  if(!image){
    const b=canvas(20,22)
    for(let i=0;i<10;i++){
      const h=17+Math.ceil(i/2)
      for(const x of [i,19-i]){
        rect(b,ink,x,0,1,h)
        if(i)rect(b,active?gold:'#afb2bc',x,1,1,h-2)
        if(i>=2)rect(b,active?i<4?red:oxblood:'#45415a',x,2,1,h-4)
      }
    }
    const art=devices[motif]
    stamp(b,art,10-art[0].length/2,9-Math.floor(art.length/2),palette)
    if(!active)for(let i=0;i<16;i++){
      rect(b,ink,16-i,i,4,6)
      rect(b,'#ff805c',16-i,i+1,4,3)
    }
    image=b.canvas
    badges.set(key,image)
  }
  g.drawImage(image,-10,-11)
}

function crate(g:Brush,x:number,y:number){
  stamp(g,[
    'kkkkkkkkkkkkkkkk','klggggggggggggak','kggooooooooogaok','kaoaaaoaaogaoaok',
    'kaoaaaoogaoaaook','kaoaaogaooaaaook','kaoogaoaaoaaaook','kagaoaoaaoaaaook',
    'kgggggggggggggak','koaooooooooooaok','kkkkkkkkkkkkkkkk',
  ],x,y,palette)
}

const posts=new Map<string,Texture>()
export function rivalPost(s:RivalSource){
  const motif=device(s),key=motif+Number(s.secure)
  let texture=posts.get(key)
  if(texture)return texture
  const g=canvas(72,80)
  g.translate(36,60)
  oval(g,'#21112875',0,1,33,8)
  oval(g,'#815534',0,0,30,7)
  oval(g,'#b17a46',0,-1,28,6)
  rect(g,ink,-3,-51,6,52)
  rect(g,palette.o,-2,-50,4,48)
  rect(g,palette.a,-2,-49,2,48)
  stamp(g,['...kk...','..kwwk..','.kwwsgk.','kwwssbgk','.kssbbk.','..kbbk..'], -4,-58,palette)
  // The banner drops to half mast and the racks empty when fighting starts.
  g.save()
  g.translate(0,s.secure?-36:-24)
  rect(g,ink,-15,-14,30,5)
  rect(g,gold,-14,-13,28,3)
  rect(g,cream,-14,-13,28,1)
  for(const x of [-14,11]){
    rect(g,ink,x-1,-11,5,12)
    rect(g,s.secure?red:'#575570',x,-10,3,8)
    rect(g,gold,x,-4,3,2)
  }
  rivalBadge(g,s)
  g.restore()
  crate(g,-24,-11)
  crate(g,9,-9)
  if(s.secure){
    crate(g,-21,-20)
    if(motif==='ingots'){
      for(const [x,y] of [[7,-13],[17,-13],[12,-17],[-13,-4],[-3,-4],[-8,-8]])
        stamp(g,['.kkkkkkkk.','kwwwwwwssk','kssssssbbk','kbbbbbbbbk','kkkkkkkkkk'],x,y,palette)
    }else{
      for(const [x,y] of [[8,-21],[16,-20],[-12,-11],[-4,-10]])
        stamp(g,[
          '..kggggk..','...kllk...','...koak...','..klllgk..','.kllllggk.',
          'kllwllgggk','kllwllggak','kllllggaak','kllggggaak','.kggaaaak.','..kkkkkk..',
        ],x,y,palette)
    }
  }
  texture=Texture.from(g.canvas)
  texture.source.scaleMode='nearest'
  posts.set(key,texture)
  return texture
}
