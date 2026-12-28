import { CAMP_BOW_RANGE } from '../game/perimeter'
import { wildPlaces, CLAIM_RADIUS, SPRING_RADIUS, WILD_AGGRO, type WildPlace, type WildState } from '../game/wilderness'
import { CAMPS, FIELD, TILT, dist2, foe, type Frame, type Side, type Vec } from '../game/model'
import { visibility } from '../game/vision'
import { online } from '../game/map'
import { say, join } from './insight'
import { wildArt } from './wildArt'

type Kind=WildPlace['kind']
const danger='#ff8464', amber='#ffdc74', jade='#88ffda', ink='#101b2b'
export const wildName=(kind:Kind)=>({
  cache:say('Forgotten cache','遗落宝箱'), spring:say('Moonwell','月泉'),
  camp:say('Raider camp','流寇营地'), lair:say('Wolf den','狼穴'), roost:say('Drake roost','火龙巢'),
})[kind]

export function spoils(kind:Kind, trained?:number, relic=true){
  if(kind==='cache')return say('+10 civilization · +50 horn','文明进度 +10 · 号角 +50')
  if(kind==='spring')return say('Heals your commander and troops here','持续治疗附近的我方统帅和部队')
  const recruits=kind==='lair'?say('wolf riders','狼骑兵'):kind==='camp'?say('outriders','突击骑手'):say('fire drakes','火龙')
  const count=trained??(kind==='roost'?2:4)
  const change=trained===undefined ? say('Train up to ','最多转训 ')+count+' '+recruits :
    count ? say('Trained ','已转训 ')+count+' '+recruits : say('No eligible troops','无可转训部队')
  return join(kind==='roost' && relic && say('Relic choice','挑选奇珍'),change)
}
export const wildAt=(f:Frame,s:Side,p:Vec)=>wildPlaces().findIndex((q,i)=>
  !!f.basin?.wilderness?.[i] && dist2(q,p)<=CLAIM_RADIUS**2 && visibility(f,s,q)>0)

function hostile(kind:Kind){
  return kind==='roost'||kind==='lair'||kind==='camp'
}
function guarded(kind:Kind,state:WildState,live:boolean){
  return state.owner<0 && (live ? state.guards>0 : hostile(kind))
}
// The last known camp still carries risk in fog. A visible breach or
// a disabled bastion is a real opening and removes the warning.
function campRisk(f:Frame,s:Side){
  const e=foe(s), visibilityAtCamp=visibility(f,s,CAMPS[e])
  if(!visibilityAtCamp)return false
  if(visibilityAtCamp===1)return true
  if(f.exposed[e])return false
  const post=f.basin!.buildings.find(b=>b.owner===e&&b.site<0&&['bastion','fort','castle'].includes(b.kind))
  return !post||visibility(f,s,post)<2||online(post)
}
const equipped=(f:Frame,s:Side)=>f.basin?.buildings.some(b=>b.owner===s && b.kind==='barracks' && online(b))
const color=(p:WildPlace, d:WildState, s:Side, live:boolean)=>
  d.owner>=0 ? d.owner===s ? jade : '#f9a696' : guarded(p.kind,d,live)?danger:p.kind==='spring'?jade:amber

export function wildReport(f:Frame,s:Side,i:number){
  const p=wildPlaces()[i], v=f.basin!, d=v.wilderness![i]
  const live=visibility(f,s,p)===2
  const t=v.teams[s]
  if(d.owner!==-1)return {
    label:d.owner===s ? say('Claimed by you','我方已领取') : say('Claimed by rival','敌方已领取'),
    benefit:d.owner!==s ? say('The reward is gone.','奖励已被夺走。') : spoils(p.kind,d.trained,false),
    note:'',
  }
  const armed=guarded(p.kind,d,live)
  const hold=p.kind==='cache' ? say('Hold for 1s','驻留 1 秒') : say('Hold for 2s','驻留 2 秒')
  const enemy=p.kind==='camp'?say('Raider volleys','流寇齐射'):p.kind==='lair'?say('Wolves slow stragglers','狼群减速落单士兵'):say('Elite drake · Dodge dives','精英火龙 · 躲避俯冲')
  return {
    label: armed ? join(enemy,live && d.guards+say(' left',' 只守卫')) : hold,
    benefit:spoils(p.kind,undefined,!t.legend&&!t.relic),
    note:armed ? join(equipped(f,s)?say('Barracks active · +65% damage','兵营已生效 · 伤害 +65%'):
      say('Build barracks for +65% damage','建兵营可提升 65% 伤害'),say('Clear the guards, then hold for 2s.','消灭守卫后驻留 2 秒。')) :
      say('Move your commander or ground troops inside the ring.','派统帅或地面部队进入光圈。'),
  }
}

function ring(g:CanvasRenderingContext2D,p:Vec,r:number,sx:number,sy:number,c:string,stroke:number,amount=1){
  g.beginPath()
  g.ellipse(p.x*sx,p.y*sy,r*sx,r*sy,0,-Math.PI/2,Math.PI*2*amount-Math.PI/2)
  g.lineWidth=stroke
  g.strokeStyle=c
  g.stroke()
}

export function wildMarks(g:CanvasRenderingContext2D,f:Frame,s:Side,w:number,h:number,mini=false){
  const v=f.basin
  if(!v?.wilderness)return
  const sx=w/FIELD.width, sy=h/FIELD.height, camp=CAMPS[foe(s)]
  g.save()
  if(campRisk(f,s)){
    g.setLineDash([5,3])
    ring(g,camp,CAMP_BOW_RANGE,sx,sy,danger,mini?1:2)
    g.setLineDash([])
  }
  for(const [i,p] of wildPlaces().entries()){
    const d=v.wilderness[i], seen=visibility(f,s,p)
    if(!seen||!d)continue
    const live=seen===2,c=color(p,d,s,live)
    const x=Math.round(p.x*sx),y=Math.round(p.y*sy)
    g.save()
    if(guarded(p.kind,d,live)){
      if(!mini)g.setLineDash([4,3])
      ring(g,p,WILD_AGGRO,sx,sy,danger+'da',mini?1:1.6)
      g.setLineDash([])
      g.fillStyle='#bd3e3438'
      g.fill()
    }
    const spent=d.owner!==-1
    const r=mini?(spent?2:3):spent?7:12
    g.fillStyle=ink
    g.beginPath()
    g.arc(x,y,r+1,0,Math.PI*2)
    g.fill()
    g.strokeStyle=c
    g.lineWidth=mini?1:2
    g.stroke()
    if(!live)g.globalAlpha=.77
    if(mini){
      g.fillStyle=c
      g.fillRect(x-1.5,y-1.5,3,3)
    } else {
      const size=r*(p.kind==='cache'?3.1:2.25)
      g.drawImage(wildArt(p.kind,spent),x-size*.5,y-size*(p.kind==='cache' ? .63 : .51),size,size*.89)
    }
    g.restore()
  }
  g.restore()
}

// Rings show the actual reach of ambushes. A guarded site never displays
// a capture countdown before the last defender falls.
export function wildEffects(g:CanvasRenderingContext2D,f:Frame,s:Side,z:number,reduced:boolean,ox:number,oy:number,w:number,h:number){
  const v=f.basin
  if(!v?.wilderness)return
  const camp=CAMPS[foe(s)], clock=reduced?0:f.tick/60
  g.save()
  if(campRisk(f,s)){
    g.setLineDash([10,9])
    ring(g,camp,CAMP_BOW_RANGE,1,TILT,'#ff674fd4',2/z)
    g.setLineDash([])
  }
  for(const [i,p] of wildPlaces().entries()){
    const x=p.x*z+ox,y=p.y*TILT*z+oy,m=WILD_AGGRO*z
    if(x< -m||x>w+m||y< -m||y>h+m)continue
    const seen=visibility(f,s,p), d=v.wilderness[i]
    if(!seen||!d)continue
    const live=seen===2, c=color(p,d,s,live)
    const armed=guarded(p.kind,d,live)
    const spent=d.owner!==-1
    if(spent&&p.kind!=='spring'&&f.tick-d.at>186)continue
    const radius=spent && p.kind==='spring'?SPRING_RADIUS:CLAIM_RADIUS
    if(armed){
      g.setLineDash([11,8])
      ring(g,p,WILD_AGGRO,1,TILT,'#551f25ae',4/z)
      ring(g,p,WILD_AGGRO,1,TILT,danger,1.8/z)
      g.setLineDash([])
    }
    g.setLineDash([7,6])
    ring(g,p,radius,1,TILT,c+'d4',1.8/z)
    g.setLineDash([])
    if(d.progress && !spent)ring(g,p,radius,1,TILT,d.claim===s?jade:danger,5/z,d.progress)
    if(!live)continue
    g.save()
    g.translate(p.x,p.y*TILT)
    if(!spent || p.kind==='spring'){
      const n=p.kind==='cache'?42:84
      const glow=g.createRadialGradient(0,-n/2,2,0,-n/2,n)
      glow.addColorStop(0,c+'41')
      glow.addColorStop(1,c+'00')
      g.fillStyle=glow
      g.fillRect(-n,-n*1.5,n*2,n*2)
      for(let a=0;a<8;a++){
        const dx=Math.round(Math.cos(i+a*1.9+clock*.74)*(n-5))
        const dy=Math.round(6-((a*47+clock*32)%(n+18)))
        g.fillStyle=a%2?c:'#fff6cf'
        g.fillRect(dx-1,dy-1,3,3)
        if(a%3===1){g.fillRect(dx-3,dy,7,1);g.fillRect(dx,dy-3,1,7)}
      }
    }
    if(spent&&f.tick-d.at<136&&!reduced){
      const r=radius*(.25+1.4*(f.tick-d.at)/136)
      g.globalAlpha=1-(f.tick-d.at)/136
      ring(g,{x:0,y:0},r,1,TILT,c,5/z)
      g.globalAlpha=1
    }
    g.translate(0,26)
    g.scale(1/z,1/z)
    g.font='bold 14px system-ui'
    g.textAlign='center'
    const claim=p.kind==='cache' ? say('Hold 1s','驻留 1 秒'):say('Hold 2s','驻留 2 秒')
    const label=join(wildName(p.kind),spent?(d.owner===s?say('Yours','我方'):say('Enemy','敌方')):
      armed?(p.kind==='roost'?say('Elite','精英'):d.guards+say(' guards',' 守卫')):claim)
    const size=Math.ceil(g.measureText(label).width)+16
    g.fillStyle=ink+'ee'
    g.fillRect(-size/2,-13,size,23)
    g.fillStyle=c
    g.fillRect(-size/2,-13,3,23)
    g.fillText(label,0,3)
    if(!spent && dist2(p,f.heroes[s])<410**2){
      const t=v.teams[s]
      const reward=spoils(p.kind,undefined,!t.relic&&!t.legend)
      g.font='bold 13px system-ui'
      const span=Math.ceil(g.measureText(reward).width)+14
      g.fillStyle=ink+'df'
      g.fillRect(-span/2,11,span,21)
      g.fillStyle='#fff2b1'
      g.fillText(reward,0,26)
    }
    g.restore()
  }
  g.restore()
}
