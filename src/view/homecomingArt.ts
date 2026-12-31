import { Texture } from 'pixi.js'
import type { HomeLetter } from '../game/passLetters'
import { canvas, oval, rect, stamp, type Brush } from './art'
import { shaft, type peopleAtlas } from './frontierPeople'
import type { Draw } from './frontierLife'

type Scene=HomeLetter['scene']
const ink='#211931',wood='#cd743c',oak='#7c3e32',gold='#ffbe47',cream='#fff6d2'
const colors={k:ink,b:oak,m:wood,y:gold,w:cream,s:'#475371',i:'#91a6bb',r:'#be3648',h:'#ff7156'}

// The same wax seal marks both stories, even after the player reads the letter.
function post(g:Brush){
  shaft(g,23,7,0,-16,wood)
  stamp(g,[
    '.kkkkkkkkkkkkk.','kbyyyyyyyyyyybk','kykkkkkkkkkkkyk','kykwwwwwwwwwkyk',
    'kykiwwwwwwwikyk','kykwiwwwwwiwkyk','kykwwirhriwwkyk','kykwwirrriwwkyk',
    'kykwiwwrwwiwkyk','kykiwwwwwwwikyk','kykkkkkkkkkkkyk','kbyyyyyyyyyyybk','.kkkkkkkkkkkkk.',
  ],16,-17,colors)
}

function watch(g:Brush,win:boolean){
  // A clear lane between sharpened stakes, or a charred gap and a snapped beam.
  for(const side of [-1,1]){
    for(let i=0;i<4;i++){
      const x=side*(10+i*5),broken=!win&&side===-1&&i<3
      const top=broken?-4-i*3:-16-i%2*3
      rect(g,ink,x-3,top,7,-top+1)
      rect(g,broken?colors.s:oak,x-2,top+1,5,-top-1)
      rect(g,broken?oak:wood,x-2,top+1,2,-top-1)
      if(!broken)stamp(g,['..k..','.kwk.','kwyyk','kyyyk','mmmmm'],x-2,top-3,colors)
    }
    const brace=win||side===1?-12:-4
    shaft(g,side*7,brace,side*20,0,gold)
    shaft(g,side*7,-2,side*20,brace+2,wood)
  }
  if(!win){
    shaft(g,-23,-6,28,10,oak)
    shaft(g,-9,-10,14,14,wood)
    shaft(g,-2,3,9,-5,wood)
    for(const x of [-6,3])stamp(g,['.ssi..','issss.','kkkkkk'],x,4,colors)
    return
  }
  for(const x of [-10,10])shaft(g,x,0,0,-25,wood)
  rect(g,ink,-14,-26,29,5)
  rect(g,wood,-13,-25,27,3)
  rect(g,gold,-13,-25,27,1)
  for(const x of [-10,10])rect(g,ink,x,-24,1,1)
  stamp(g,['....kkk....','....kyk....','...kkkkk...','..kyyyyyk..','.kbbbbbbbk.',
    '..kywwwyk..','..kywwwyk..','..kywwwyk..','..kyyyyyk..','..kkkkkkk..','....kyk....','.....k.....'], -5,-21,colors)
  stamp(g,['kkkkkkkkk','kyyyyyyyk','kysssssyk','kysswssyk','kywwwwwyk','kysswssyk','.kysssyk.','..kyyyk..','...kkk...'],-20,-12,colors)
}

function tent(g:Brush,x:number,y:number,warm:boolean){
  shaft(g,x,y,0,-24,wood)
  rect(g,ink,x-3,y-22,7,1)
  for(let i=0;i<11;i++){
    const w=i+3,top=y-21+i*2
    rect(g,ink,x-w-1,top,2*w+3,4)
    rect(g,warm?'#cb5940':colors.s,x-w,top,2*w+1,3)
    rect(g,warm?'#ff9c52':colors.i,x-w,top,w+2,3)
    rect(g,warm?cream:'#c3d6d8',x-w+1,top,2,3)
    if(i>4)rect(g,ink,x-i+5,top,2*i-9,3)
    if(warm&&i>5)rect(g,gold,x-i+6,top,2*i-11,3)
  }
  for(const side of [-1,1])shaft(g,x+side*10,y-6,side*5,7,cream)
}

function camp(g:Brush,win:boolean,mittens:boolean){
  if(win)tent(g,11,-7,true)
  tent(g,-12,0,win)
  stamp(g,['..ii...ii..','.issiiissi.','kiisssssiik','.kkkkkkkkk.'],-5,5,colors)
  if(win)stamp(g,['....h....','...hh....','...hyh.h.','.h.hyyhh.','.hhyyyhh.','.hywwyyh.','..ywwwy..','...yyy...'],-4,-2,colors)
  if(mittens){
    shaft(g,-12,-19,23,-3,cream)
    for(const x of [-7,1])stamp(g,['.kkkk.','.kwwk.','.kuukk','kcuuuk','kcuukk','.kbbk.','..kk..'],
      x,-18+(x>0?1:0),{...colors,u:'#2c82f5',c:'#8deafa',b:'#2452bd'})
  }
}

const tiles=new Map<string,Texture>()
function site(scene:Scene,win:boolean,mittens:boolean){
  const key=scene+win+mittens
  let tile=tiles.get(key)
  if(!tile){
    const g=canvas(68,52)
    g.translate(34,39)
    oval(g,'#64373399',0,2,32,10)
    oval(g,win?'#efb768':'#9f8470',0,0,32,10)
    if(scene==='watch')watch(g,win)
    else camp(g,win,mittens)
    post(g)
    tile=Texture.from(g.canvas)
    tile.source.scaleMode='nearest'
    tiles.set(key,tile)
  }
  return tile
}

export function drawLetterSite(letter:HomeLetter,mittens:boolean,tick:number,x:number,y:number,z:number,active:boolean,
  quiet:boolean,a:ReturnType<typeof peopleAtlas>,draw:Draw){
  const {scene,win}=letter
  draw(site(scene,win,mittens),x,y,2*z)
  if(!active||z<.46)return
  const t=quiet?0:tick,beat=Math.floor(t/6)%8
  if(scene==='watch'){
    const trip=t%264,west=trip>=132,walk=Math.min(trip,264-trip),progress=Math.min(1,walk/88)
    const px=x+(46*progress-42)*z
    draw(a.actor(win?'logger':'smith',win?walk<88?'walk':'idle':'work',beat),win?px:x-28*z,y+15*z,z,1,win&&west)
    if(win)draw(a.shaft,px+(west?-8:8)*z,y+2*z,z,1,false,Math.PI/2,28*z/48)
  }else{
    draw(a.actor('porter','idle',beat),x-21*z,y+17*z,z)
    if(win)draw(a.actor('grocer','greet',beat),x+20*z,y+17*z,z,1,true)
  }
  if(win&&!quiet){
    const u=t%96/96
    draw(a.spark,x+Math.sin(7*u)*6*z,y+(scene==='watch'?-28:-28*u)*z,1.45*z,Math.sin(u*Math.PI))
  }
}
