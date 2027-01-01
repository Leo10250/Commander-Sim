import { Texture } from 'pixi.js'
import { machine, TYPES, type Kind } from '../game/content'
import type { Frame, Vec } from '../game/model'
import { visibility } from '../game/vision'
import { say } from '../i18n'
import { canvas, rect, stamp, type Brush, type Pose } from './art'
import { fieldLabels } from './fieldLabels'

export function enemyName(color:number){
  return [say('Black Stags','黑鹿卫队'),say('Iron Hawks','铁鹰卫队'),say('Ash Wolves','灰狼卫队')][color]
}

// A single embroidered device follows the company from the field to
// the journal. Bone antlers, outstretched wings and pointed ears are
// designed to remain distinguishable even without the coloured trim.
const ink='#150f20',bone='#fff1ce'
const dyes=[
  ['#201d2a','#373046','#ff7826','#ffbf55','#a63326'],
  ['#27263f','#423e62','#f35447','#ffa776','#a91c37'],
  ['#392133','#5c3240','#f08f58','#ffce93','#b84548']
].map(([c,d,r,y,b])=>({'#':ink,w:bone,t:'#daa776',c,d,r,y,b}))
const mirror=(rows:string[])=>rows.map(row=>row+row.slice(0,-1).split('').reverse().join(''))
const devices=[
  mirror([
    '..w......','w.w..w...','w.ww.w...','wwww.w...',
    '..wwww...','w...ww...','wwwwwww..','....ttwww',
    '..www.wwy','...ttwwww','......#ww','......rww',
    '.......ww','.......tw','........t',
  ]),
  mirror([
    'w........','ww.......','wwww.....','twww...ww',
    '.twwww.ww','wwtwwwwwr','.wwtwwwww','..ttwwwwy',
    '..wwtwwww','...ww.tww','....t..tt','.......ww',
    '......wwy','.....tt.y','........b',
  ]),
  mirror([
    '.w.......','.ww......','.wtw.....','.wtww..ww',
    '.w#twwwww','.wwwwwwww','wwwwtwwwy','.wwr#twww',
    'www#rr#ww','.ttwwwwww','..ww#twww','...w.tww#',
    '......www','.......tw','........t',
  ])
]
const badges:string[]=[]
export function enemyBadge(color:number){
  if(badges[color])return badges[color]
  const p=dyes[color],g=canvas(25,25)
  for(let y=0;y<25;y++){
    const x=y<3?2-y:y>16?Math.round((y-16)*1.375):0
    rect(g,ink,x,y,25-2*x,1)
    if(!y||y===24)continue
    rect(g,y<3?p.y:p.r,x+1,y,23-2*x,1)
    if(y>=3&&y<=21)rect(g,p.c,x+3,y,19-2*x,1)
  }
  stamp(g,devices[color],4,4,p)
  return badges[color]=`<img class="enemy-badge" src="${g.canvas.toDataURL()}" width="25" height="25" alt="" draggable="false" style="vertical-align:middle;image-rendering:pixelated">`
}

// Roster disclosure is decided by the simulation. Check the source
// frame again before using interpolated feet near a fog boundary.
type Mark={color:number;captain:boolean}
export function enemyRoll(f:Frame){
  const companies=f.basin?.journey?.conquest?.rival?.companies
  if(!companies?.length)return
  const roll=new Map<number,Mark>()
  for(const c of companies)for(const m of c.visible){
    const u=f.armies[1][m.slot]
    if(u?.hp&&visibility(f,0,u)===2)roll.set(m.slot,{color:c.color,captain:m.captain})
  }
  return roll
}

const fittings=new Map<string,Texture>()
const pins=[
  ['w.w.w','wwwww','..w..','..t..'],
  ['w...w','ww.ww','.www.','..t..'],
  ['w...w','ww.ww','wrwrw','.twt.']
]
export function enemyKit(mark:Mark,kind:Kind,pose:Pose){
  if(machine(kind)||TYPES[kind].air)return
  const {color,captain}=mark
  const shield=kind==='knight'||kind==='shield'||kind==='drakeGuard'||kind==='armored'
  const mounted=kind==='horseBow'||kind==='cavalry'||kind==='drakeKnight'||kind==='wolfRider'
  const up=pose==='guard'||pose==='lift',hit=pose==='cut'||pose==='bash'
  const key=[color,captain,mounted&&kind,kind==='giant',shield&&(up?'up':hit?'hit':'rest')].join('/')
  const ready=fittings.get(key)
  if(ready)return ready
  const g=canvas(48,64),p=dyes[color]
  g.translate(24,48)
  if(kind==='giant')g.scale(1.33,1.33)
  if(mounted)g.translate(kind==='horseBow'?-7:-4,kind==='wolfRider'?-10:kind==='drakeKnight'?-11:-15)
  // A black shoulder patch (or the face of the shield), leaving the
  // red uniform, weapon, silhouette and combat pose visible.
  const x=shield?(up?-8:hit?-3:-9):-12,y=shield?(up?-12:-10):-13
  stamp(g,['.#######.','#yyrrrrr#','#rcccccb#','#rcccccb#','#rcccccb#','#bcccccb#','.brccrb.','..brrb..','...bb...'],x,y,p)
  stamp(g,pins[color],x+2,y+2,p)
  if(captain){
    stamp(g,['...###...','..#wyb#..','##byryb##','rrrbbbrbr','b##rrr##b'], -5,-24,p)
  }
  const tex=Texture.from(g.canvas)
  tex.source.scaleMode='nearest'
  fittings.set(key,tex)
  return tex
}

const fabrics:HTMLCanvasElement[]=[]
function cloth(color:number){
  if(fabrics[color])return fabrics[color]
  const g=canvas(50,38),p=dyes[color]
  for(let x=0;x<50;x++){
    const tooth=x>40?Math.ceil((x-40)*1.5):0
    for(const y of [0,37]){
      const h=19-tooth
      rect(g,ink,x,y?38-h:0,1,h)
      if(!x||x===49)continue
      rect(g,x<3||x===39?p.r:x===8||x===9||x===33?p.d:p.c,x,y?38-h:1,1,h-1)
      rect(g,y?p.r:p.y,x,y?35:1,1,2)
      if(tooth)rect(g,p.b,x,y?38-h:18-tooth,1,1)
    }
  }
  g.scale(2,2)
  stamp(g,devices[color],2,2,p)
  return fabrics[color]=g.canvas
}

// Fly to the right, opposite the player's left-facing colours. Assemble
// the folds at native resolution to avoid cracks at fractional zoom.
let folds:Brush|undefined
export function enemyStandards(g:Brush,f:Frame,screen:(p:Vec)=>Vec,z:number,tick:number,
    reduced:boolean,visual=f,lift?:(slot:number)=>number|undefined){
  const companies=f.basin?.journey?.conquest?.rival?.companies
  if(!companies?.length)return
  const hero=screen(visual.heroes[0]),zoom=g.getTransform().a
  for(const c of companies){
    const bearer=c.visible.find(m=>m.captain)
    if(!bearer)continue
    const u=f.armies[1][bearer.slot],feet=visual.armies[1][bearer.slot]
    if(!u?.hp||!feet?.hp||visibility(f,0,u)!==2)continue
    const at=screen(feet),x=Math.round(at.x+13*z),y=Math.round(at.y-(lift?.(bearer.slot)??0)*z)
    if(x< -54*z||x>g.canvas.width/zoom+6*z||y<0||y>g.canvas.height/zoom+128*z)continue
    const p=dyes[c.color],silk=cloth(c.color),q=folds??=canvas(silk.width,46)
    q.clearRect(0,0,silk.width,46)
    for(let i=0;i<silk.width;i++){
      const wave=reduced?0:Math.sin(tick*.12-i*.16)*(.4+i*.045)
      q.drawImage(silk,i,0,1,38,i,4+Math.round(wave),1,38)
    }
    g.save()
    g.imageSmoothingEnabled=false
    if(visual.heroes[0].hp&&hero.x>x-20*z&&hero.x<x+64*z&&hero.y>y-132*z&&hero.y<y+31*z)g.globalAlpha*=.48
    g.translate(x,y)
    g.scale(z,z)
    rect(g,ink,-2,-117,5,112)
    rect(g,p.b,-1,-116,3,109)
    rect(g,p.r,0,-116,1,109)
    for(const v of [-112,-82,-42,-14])rect(g,p.y,-1,v,3,2)
    g.drawImage(q.canvas,1,-119)
    stamp(g,['....#....','...#w#...','..#wyb#..','.#wyryb#.','#wbrrrbb#','.#brbrb#.','..#rbr#..','.##bbb##.','.ryyyyyr.'], -4,-125,p)
    g.restore()
    fieldLabels(g)?.push({left:x-4*z,right:x+51*z,top:y-125*z,bottom:y-75*z})
  }
}
