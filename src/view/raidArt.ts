import { TILT, type Vec } from '../game/model'
import type { Merchant } from '../game/princes'
import { say } from '../i18n'
import { canvas, rect, stamp, type Brush } from './art'
import { hitchLift } from './cargoArt'

const ink='#20152d', gold='#ffbb43', ivory='#fffbd8'
const dyes={k:ink,g:gold,w:ivory,s:'#a1cdeb',r:'#ea3540',b:'#94213c',o:'#d97836'}
const blades=[
  'wwk.....kww','swwk...kwws','.swwk.kwws.','..swwkwws..','...swwws...',
  '..gkwwskg..','...gwkwg...','..gkg.gkg..','.g..g.g..g.',
]
const shield=[
  'kkkkkkkkkkk','kgggggggggk','kgkkkkkkkgk','kgkkkkkkkgk','kgkkkkkkkgk','kgkkkkkkkgk',
  'kgkkkkkkkgk','kgkkkkkkkgk','kgkkkkkkkgk','.kggkkkggk.','...kgggk...','....kkk....',
]
const digits=[
  [],['..ww.','.www.','wwww.','..ww.','..ww.','..ww.','wwwww'],
  ['wwwww','...ww','...ww','wwwww','ww...','ww...','wwwww'],
  ['wwwww','...ww','...ww','.wwww','...ww','...ww','wwwww'],
]

// One small pennant per pose. The fly end moves, the shield stays
// legible, and a turn of the wagon never reverses the number.
const flags=new Map<number,HTMLCanvasElement>()
export function raidPennant(g:Brush,y:number,t:number,guards:number){
  const wave=Math.round(Math.sin(t*.12))
  const reversed=guards>0&&g.getTransform().a<0
  const key=(reversed?-guards:guards)*3+wave
  let flag=flags.get(key)
  if(!flag){
    const tile=canvas(32,16,{willReadFrequently:true})
    for(let x=0;x<32;x++){
      const tip=Math.max(0,x-25),dy=1+(x>=24?wave:0)
      for(const d of [0,1,2]){
        const c=d===0?ink:d===1?gold:x<3||x>23?dyes.b:dyes.r
        const h=7-tip-d
        if(h>0){
          rect(tile,c,x,dy+d,1,h)
          rect(tile,c,x,dy+14-d-h,1,h)
        }
      }
    }
    const number=guards&&digits[guards]
    stamp(tile,blades,number?2:7,3,dyes)
    if(number){
      stamp(tile,shield,14,2,dyes)
      if(reversed){tile.translate(39,0);tile.scale(-1,1)}
      stamp(tile,number,17,4,dyes)
    }
    flag=tile.canvas
    flags.set(key,flag)
  }
  rect(g,ink,-1,y-2,3,-y-10)
  rect(g,gold,0,y-1,1,-y-11)
  rect(g,ivory,-1,y-2,3,2)
  g.drawImage(flag,1,y-2)
}

const letter=[
  '.kkkkkkkkkkkkk.','kwwwwwwwwwwwwwk','kowwwwwwwwwwwok','kgowwwwwwwwwogk',
  'kggowwwwwwwoggk','kwggobbbbogggwk','kwwwbrwrbbwwwwk','kwggbrrrbbggwwk',
  'kgoowbbbbwwoogk','kogggggggggggok','.kkkkkkkkkkkkk.',
]
let mail:HTMLCanvasElement|undefined

// The health bar and the wagon name are drawn in screen pixels. On the
// first steps, leave room for both before following the runner up the road.
export function messengerBadge(g:Brush,m:Vec&{dir:number},t:number,w?:Merchant){
  const {a:z,e,f}=g.getTransform()
  const x=Math.round(e+m.x*z),foot=f+m.y*TILT*z
  if(x<0||x>g.canvas.width||foot<0||foot>g.canvas.height+23*z)return
  let y=foot-23*z-34
  if(w&&m.y<w.y-24&&Math.abs(m.x-w.x)*z<76){
    const height=Math.max(w.tier>=2?76:66,hitchLift(w.dir)*(w.tier===3?125:85))
    y=Math.min(y,f+(w.y*TILT-height)*z-33)
  }
  const below=foot+40<g.canvas.height&&(y<14||w&&m.y>=w.y-24)
  if(below)y=foot+27
  if(!mail){
    const tile=canvas(15,11,{willReadFrequently:true})
    stamp(tile,letter,0,0,dyes)
    mail=tile.canvas
  }
  g.save()
  g.setTransform(1,0,0,1,x,Math.round(y+2*Math.sin(t*.12)))
  const text=say('Messenger','报信者')
  g.font='800 14px Barlow, "Microsoft YaHei", sans-serif'
  const width=Math.ceil(g.measureText(text).width)+8
  const left=x+width+16>g.canvas.width||x>width+16&&Math.cos(m.dir)<-.15
  const start=left?-width-13:13
  rect(g,ink,start,-10,width,20)
  g.textAlign='center'
  g.textBaseline='middle'
  g.fillStyle=ivory
  g.fillText(text,start+width/2,0)
  g.drawImage(mail,-15,-11,30,22)
  if(below)g.scale(1,-1)
  for(let i=0;i<6;i++){
    rect(g,ink,-6+i,10+i,12-2*i,1)
    if(i<4)rect(g,gold,-4+i,10+i,8-2*i,1)
  }
  g.restore()
}
