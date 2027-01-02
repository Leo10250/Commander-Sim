import { clamp, type Vec } from '../game/model'
import { canvas, rect, stamp, type Brush } from './art'
import type { EscortCue } from './escort'

const ink='#17142c', gold='#ffb53b', ivory='#fff8cd'
const palette={k:ink,g:gold,w:ivory,b:'#953c27',s:'#9edaff'}
const chest=[
  '..kkkkkkkkk..',
  '.kgwwgggwwgk.',
  'kggbbbbbbbggk',
  'kwgbbgggbbgwk',
  'kkkkkwwwkkkkk',
  'kggbkgkgkbggk',
  'kggbkkkkkbggk',
  'kwgggggggggwk',
  '.kkkkkkkkkkk.',
]
const alarmCloth={edge:'#ffb87d',silk:'#fa3a40',fold:'#87102b'}
const cloth={
  offer:   {edge:'#ffe6a6',silk:'#7a4ba7',fold:'#492d74'},
  guarded: {edge:'#9eeaff',silk:'#2079ef',fold:'#153477'},
  storm:   {edge:'#7de9ff',silk:'#1550a3',fold:'#071731'},
  behind:  {edge:'#fff1a7',silk:'#fa931c',fold:'#873511'},
  attacked:alarmCloth,
  stolen:alarmCloth,
}
const question=['..kkkkk..','.kwwwwwk.','kwk...kwk','......kwk','....kwwk.','...kwkk..','...kkk...','...kwk...','...kkk...']
const swords=['kkkk.....kkkk','kwwsk...kswwk','kwwwsk.kswwwk','kswwwskswwwsk','.kswwwwwswsk.','..kswwwwssk..','..kksswwskk..','.kgkswwsskgk.','..kgkswskgk..','.kbkgkkkgkbk.','kgk..k.k..kgk','kk.........kk']
const arrow=[
  'kkk.......kkk',
  'kwwkk...kkwwk',
  'kwgwwkkkwwgwk',
  '.kbggwwwggbk.',
  '..kkbgggbkk..',
  '....kbgbk....',
  '.....kkk.....',
]

// The hoist is fixed to the carriage rail. Only the fly end ripples, so
// the chest and status device retain their silhouettes even at low zoom.
function weave(g:Brush,wave:number,reversed:boolean){
  const {edge,silk,fold}=cloth.offer
  rect(g,ink,-1,-4,3,33)
  rect(g,gold,0,-3,1,31)
  stamp(g,['..k..','.kgk.','kgwgk','.kgk.','..k..'],-2,-5,palette)
  for(let i=0;i<34;i++){
    const y=Math.round(wave*i*i/(34*34))
    const cut=Math.max(0,i-27)
    const x=i+2
    const color=i<3||i>24||i===15?fold:silk
    rect(g,ink,x,y,1,11-cut)
    rect(g,ink,x,y+9+cut,1,11-cut)
    rect(g,edge,x,y+1,1,9-cut)
    rect(g,edge,x,y+10+cut,1,9-cut)
    rect(g,color,x,y+3,1,7-cut)
    rect(g,color,x,y+10+cut,1,7-cut)
    rect(g,fold,x,y+16,1,2)
  }
  stamp(g,chest,4,5,palette)
  // Mirror just the question mark back when the cloth flies to the left.
  if(reversed){g.translate(38+question[0].length,0);g.scale(-1,1)}
  stamp(g,question,19,6+Math.round(wave*.4),palette)
}

// Paint at native resolution before scaling to avoid seams between threads.
const cells=new Map<number,HTMLCanvasElement>()
export function offerFlag(g:Brush,t:number){
  const wave=Math.round(2*Math.sin(t*.095)),reversed=g.getTransform().a<0
  const key=wave+(reversed?5:0)
  let flag=cells.get(key)
  if(!flag){
    const tile=canvas(38,34)
    tile.translate(2,5)
    weave(tile,wave,reversed)
    flag=tile.canvas
    cells.set(key,flag)
  }
  g.drawImage(flag,-2,-5)
}

// Ease into full clearance as the team turns end-on. A binary switch at
// the sprite's change of facing used to throw the name up a whole wagon.
export const hitchLift=(dir:number)=>clamp(-Math.sin(dir)/.85,-1,1)

// The banner is drawn above ground effects, at a fixed pixel size. Only
// the pointer tracks the wagon's exact x when the ribbon meets the edge.
export function cargoAnchor(cue:EscortCue,p:Vec,hero:Vec,z:number,playerFlag=false){
  if(p.x<48||p.x>innerWidth-48||p.y<18||p.y>innerHeight-12)return
  const cart=cue.target
  let height=40,feet=7
  if('tier' in cart){
    const lift=hitchLift(cart.dir)
    height=Math.max(playerFlag?80:cart.tier>=2?51:37,lift*(cart.tier===3?122:76))
    feet=Math.max(feet,-lift*(cart.tier===3?58:44))
  }
  // Leave room for the health strips of thieves grappling at the hitch.
  if(cue.state==='attacked')height=Math.max(height,66)
  const x=clamp(p.x,99,innerWidth-99)
  const top=x<355?218:Math.abs(x-innerWidth/2)<385&&(cue.state==='attacked'||cue.state==='stolen')?177:99
  const bottom=innerHeight-(Math.abs(x-innerWidth/2)<330||x>innerWidth-280?165:30)
  let y=p.y-height*z-38
  // Flip underneath if the banner would cover the hero or the top HUD.
  const below=y<top || (Math.abs(x-hero.x)<110 && y>hero.y-47*z-26 && y<hero.y+30)
  if(below)y=p.y+38+feet*z
  if(y>bottom||y<top)return
  return {x,y,pointer:p.x-x,below}
}

// A single readable order on a folded ribbon. The shape changes, too:
// gold chevrons beckon an absent guard and alarm rays flare in a fight.
export function cargoRibbon(g:Brush,state:EscortCue['state'],action:string,t:number,pointer=0,below=false){
  const {edge,silk,fold}=cloth[state]
  const alarm=state==='attacked'||state==='stolen'
  const pulse=Math.round(Math.sin(t*(alarm ? .22 : .12))*2)
  g.save()
  g.font='900 17px Barlow,"Microsoft YaHei",sans-serif'
  const half=action?Math.max(29,Math.ceil(g.measureText(action).width/4)+13):13
  g.save()
  g.scale(2,2)
  for(const side of [-1,1]){
    g.save()
    g.scale(side,1)
    g.translate(half-2,0)
    for(let i=0;i<11;i++){
      const w=12-Math.min(i,10-i)
      rect(g,ink,0,i-3,w,1)
      if(i>0&&i<10)rect(g,i===1?edge:i>6?fold:silk,0,i-3,w-2,1)
    }
    rect(g,ink,1,5,3,2)
    rect(g,fold,1,5,2,1)
    if(state==='behind'){
      stamp(g,['....kkk','...kgwk','..kgwk.','.kgwk..','kgwk...','.kgwk..','..kgwk.','...kgwk','....kkk'],11+pulse,-5,palette)
    }else if(alarm){
      stamp(g,['....kkk','...kwgk','..kwgk.','.kgkk..','.kk....','.......','..kkkkk','..kwwgk','..kkkkk'],9+pulse,-9,palette)
    }
    g.restore()
  }
  rect(g,ink,-half,-7,2*half,14)
  rect(g,ink,1-half,-8,2*half-2,16)
  rect(g,gold,1-half,-6,2*half-2,12)
  rect(g,gold,2-half,-7,2*half-4,14)
  rect(g,ivory,2-half,-7,2*half-4,1)
  rect(g,fold,2-half,-6,2*half-4,12)
  rect(g,silk,2-half,-6,2*half-4,1)
  rect(g,silk,2-half,5,2*half-4,1)
  stamp(g,state==='attacked'?swords:chest,action?4-half:-6,state==='attacked'?-6:-4,palette)
  g.translate(clamp(Math.round(pointer/2),7-half,half-7),0)
  if(below)g.scale(1,-1)
  stamp(g,arrow,-6,10+Math.round(pulse*.5),palette)
  g.restore()
  g.textAlign='center'
  g.textBaseline='middle'
  g.fillStyle=ink
  g.fillText(action,15,2)
  g.fillStyle='#fffdea'
  g.fillText(action,15,0)
  g.restore()
  return 2*half+32
}

// Navigation preserves the real bearing to the next crossing. Keep the
// chest upright while the arrowhead travels around it.
export function cargoGuide(g:Brush,state:keyof typeof cloth,x:number,y:number,bearing:number){
  const {edge,fold}=cloth[state]
  g.save()
  g.translate(Math.round(x),Math.round(y))
  g.scale(2,2)
  rect(g,ink,-9,-6,18,12)
  rect(g,ink,-7,-8,14,16)
  rect(g,edge,-8,-5,16,10)
  rect(g,edge,-6,-7,12,14)
  rect(g,fold,-7,-5,14,10)
  rect(g,fold,-6,-6,12,12)
  stamp(g,state==='attacked'?swords:chest,-6,state==='attacked'?-6:-4,palette)
  g.rotate(bearing)
  for(let i=0;i<7;i++){
    rect(g,ink,9+i,i-6,1,13-2*i)
    if(i&&i<5)rect(g,edge,9+i,i-4,1,9-2*i)
  }
  g.restore()
  return edge
}
