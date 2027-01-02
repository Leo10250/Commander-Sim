import { FORD_GENERAL, FORD_RADIUS } from '../game/fordRules'
import { HERO_HP, MID, SIDES, TILT, clamp, sign, type Frame, type Side, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { say } from '../i18n'
import { colors, darks, lights, rect, stamp, type Brush } from './art'
import { markHeight } from './basinFX'
import type { Project } from './standards'

const ink='#101329', gold='#ffdb79', ivory='#fff7cd'
const bridge=[
  '##.......##',
  '##..###..##',
  '###########',
  '###########',
  '###.....###',
  '##.......##',
  '##.......##',
]

// The banks keep their own heraldry as the boundary changes hands.
// Each column moves the cloth and its woven insignia together.
function standard(g:Brush,x:number,y:number,s:Side,scale:number,tick:number) {
  g.save()
  g.translate(Math.round(x),Math.round(y))
  g.scale(-sign(s),1)
  const patch=(c:string,x:number,y:number,w:number,h:number)=>{
    const l=Math.round(x*scale),t=Math.round(y*scale)
    rect(g,c,l,t,Math.round((x+w)*scale)-l,Math.round((y+h)*scale)-t)
  }
  patch(ink,-2,-39,5,40)
  patch('#a96432',0,-36,2,36)
  patch(gold,0,-36,1,30)
  patch(ink,-3,-39,7,6)
  patch(gold,-2,-38,5,4)
  patch(ivory,-1,-40,3,4)
  patch(ink,-4,-4,9,5)
  patch('#c78b48',-3,-3,7,2)
  for(let i=0;i<16;i++){
    const dy=-32+Math.round(Math.sin(i*.42-tick/8)*i*.15)
    const left=2+i*2
    const height=i>11?16:20
    patch(ink,left,dy-1,3,height+2)
    patch(i===11?gold:lights[s],left,dy,2,height)
    if(i!==11)patch(i===0||i>11?darks[s]:colors[s],left,dy+2,2,height-4)
    const edge=Math.abs(i-5)
    if(edge<4)patch(ivory,left,dy+3+edge*2,2,14-edge*4)
    if(edge===0)patch(colors[s],left,dy+8,2,4)
  }
  g.restore()
}

function outline(g:Brush,color:string,width:number){
  g.lineWidth=width+2.5
  g.strokeStyle=ink
  g.stroke()
  g.lineWidth=width
  g.strokeStyle=color
  g.stroke()
}

function boundary(g:Brush,center:Vec,r:number,tone:string){
  const {x,y}=center
  const step=Math.PI/(r<100?8:16)
  g.save()
  g.globalAlpha=.78
  g.beginPath()
  for(let i=0;i*step<2*Math.PI;i++){
    const a=(i+.1)*step
    g.moveTo(x+r*Math.cos(a),y+r*TILT*Math.sin(a))
    g.ellipse(x,y,r,r*TILT,0,a,(i+.9)*step)
  }
  outline(g,tone,2.3)
  for(const d of [-1,1]){
    // The approaches show where a free soldier starts counting.
    for(const offset of [0,7]){
      const px=x+d*(r+7+offset)
      g.beginPath()
      g.moveTo(px+6*d,y-7);g.lineTo(px,y);g.lineTo(px+6*d,y+7)
      outline(g,tone,2)
    }
  }
  g.restore()
}

function caption(g:Brush,p:Vec,text:string,color:string){
  const x=Math.round(p.x),y=Math.round(p.y)
  g.strokeStyle=ink
  g.lineWidth=3.5
  g.strokeText(text,x,y)
  g.fillStyle=color
  g.fillText(text,x,y)
}

// A player can pan beyond the crossing in the order map. Keep both goals
// reachable even if the camera has left the army on the opposite bank.
function cue(g:Brush,p:Vec,text:string,color:string,roster:number,prior?:Vec){
  const dx=p.x-innerWidth/2,dy=p.y-innerHeight/2
  const sx=Math.max(32,innerWidth/2-68-(dx<0?roster:0)),sy=Math.max(24,innerHeight/2-146)
  const k=Math.min(sx/Math.abs(dx),sy/Math.abs(dy))
  const at={x:innerWidth/2+dx*k,y:innerHeight/2+dy*k}
  if(prior && Math.abs(at.x-prior.x)<100 && Math.abs(at.y-prior.y)<40)
    at.y+=at.y<innerHeight/2?42:-42
  g.save()
  g.translate(Math.round(at.x),Math.round(at.y))
  g.rotate(Math.atan2(dy,dx))
  g.beginPath()
  g.moveTo(9,0);g.lineTo(-6,-8);g.lineTo(-3,0);g.lineTo(-6,8);g.closePath()
  g.lineWidth=4;g.strokeStyle=ink;g.stroke()
  g.fillStyle=color;g.fill()
  g.restore()
  caption(g,{x:at.x,y:at.y+18},text,color)
  return at
}

export function fordArt(g:Brush,f:Frame,screen:Project,z:number,reduced:boolean,command=false){
  const battle=f.basin?.ford
  if(!battle)return
  const center=screen(MID),r=FORD_RADIUS*z,tick=reduced?0:f.tick
  const color=battle.control===-1?gold:battle.control===0?'#7ce7ff':'#ff795d'
  const heroes=f.heroes.map(screen)
  const roster=command?Math.min(clamp(innerWidth*.19,210,285),innerWidth*.32):0
  const visible=(p:Vec)=>p.x>roster+12&&p.x<innerWidth-12&&p.y>20&&p.y<innerHeight-10
  const title=say('Kingsford','王渡桥'),you=say('You','你')
  g.save()
  g.font='800 15px Barlow,"Microsoft YaHei",sans-serif'
  g.textAlign='center'
  g.textBaseline='middle'
  g.lineJoin='round'

  // This layer is above the troops. Never draw a signal over a controlled
  // character, their health bar, or the windup marker at their feet.
  g.save()
  for(const s of SIDES)if(f.heroes[s].hp){
    const p=heroes[s],h=markHeight(f.heroes[s],z)
    g.beginPath()
    g.rect(0,0,innerWidth,innerHeight)
    g.rect(p.x-h,p.y-h-26,h*2,h+34)
    g.clip('evenodd')
  }
  if(center.x+r>0&&center.x-r<innerWidth&&center.y+r*TILT>0&&center.y-r*TILT<innerHeight){
    boundary(g,center,r,color)
    const size=clamp(z*1.14,.8,1.52)
    if(r>75)for(const s of SIDES)standard(g,center.x-sign(s)*r*.56,center.y-r*TILT*.83,s,size,tick)
    const x=Math.round(center.x),y=Math.round(center.y-r*TILT-14)
    const full=r>92,half=full?Math.ceil(g.measureText(title).width/2)+19:15
    if(!heroes.some((p,i)=>f.heroes[i].hp&&Math.abs(p.x-x)<half+32&&Math.abs(p.y-y-24)<65)){
      rect(g,ink,x-half,y-11,2*half,22)
      rect(g,color,x-half,y-11,2*half,2)
      stamp(g,bridge,x-(full?half-6:5),y-3,{'#':color})
      if(full)caption(g,{x:x+8,y:y+1},title,ivory)
    }
  }
  for(const s of SIDES){
    const q=battle.reserves[s]
    if(!q.sent||q.arrived||!q.count||s===1&&visibility(f,0,q.center)!==2)continue
    const p=screen(q.center)
    if(visible(p))standard(g,p.x,p.y-25*z,s,.67,tick)
  }
  g.restore()

  const bridgeCue=!visible(center)?cue(g,center,title,color,roster):undefined
  if(f.heroes[0].hp&&!visible(heroes[0]))cue(g,heroes[0],you,gold,roster,bridgeCue)

  // Effects already paints the rival's red HP strip and the commander's
  // yellow chevron. Keep the two titles separate during a close duel.
  let own:Vec|undefined
  for(const s of SIDES){
    const h=f.heroes[s],p=heroes[s]
    if(!h.hp||h.back||h.slot>=0||!visible(p))continue
    const top=p.y-markHeight(h,z)
    const at={x:p.x,y:top-(s?23:38)}
    if(own&&Math.abs(at.x-own.x)<88&&at.y>own.y-20&&at.y<heroes[0].y+14){
      if(Math.abs(at.y-own.y)<30)at.y=own.y-22
      else at.x=own.x+(at.x<own.x?-91:91)
    }
    if(!s){
      own=at
      rect(g,ink,p.x-23,top-29,46,6)
      rect(g,'#79f7be',p.x-22,top-28,44*h.hp/HERO_HP,4)
    }
    const name=s?say('Marshal Voss','沃斯元帅'):you
    const label=name+(battle.general[s]?' +'+FORD_GENERAL:'')
    const half=Math.max(23,Math.ceil(g.measureText(label).width/2)+5)
    rect(g,s?'#2c132ae0':'#101329e0',at.x-half,at.y-10,half*2,19)
    caption(g,at,label,s?'#ffb19c':gold)
  }
  g.restore()
}
