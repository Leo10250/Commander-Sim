import { TYPES, type Structure } from '../game/content'
import { hasCamp } from '../game/map'
import { CAMPS, CAMP_HP, clamp, dist2, foe, TILT, type Frame, type Side, type Vec } from '../game/model'
import { edgeOf, intersects, solid } from '../game/rampart'
import { visibility } from '../game/vision'
import { say, t } from '../i18n'
import { fieldLabels, labelFits } from './fieldLabels'
import { wound } from './enemyHealth'
import { label } from './standards'
import type { Brush } from './art'

// Match Basin.exposed. A town fort and an unrelated tower provide cover
// but neither powers the camp shield. A disabled main post still counts.
export function shieldPost(p: Structure, defender: Side) {
  return !p.vacant && p.owner===defender && p.site<0 && p.hp>0 && p.progress>=1 &&
    (p.kind==='yard' || p.kind==='bastion' || p.kind==='fort' || p.kind==='castle')
}

export function siegeGuide(f: Frame, me: Side=0) {
  const v=f.basin, enemy=foe(me), camp=CAMPS[enemy]
  if(!v || !hasCamp(v,enemy) || !f.camps[enemy] || f.outcome!==null || v.journey?.peaceAt!==undefined ||
      v.teams[me].sightedAt===undefined || visibility(f,me,camp)!==2)return
  const exposed=f.exposed[enemy]
  // Remembered posts can have stale hit points. Only count live sightings.
  const targets=exposed?[]:v.buildings.filter(p=>shieldPost(p,enemy)&&visibility(f,me,p)===2)
  const status=exposed?say('Camp exposed','敌营已暴露'):say('Camp shielded','敌营护盾')
  const title=status+(targets.length?say(' · Posts in sight ×',' · 可见外防 ×')+targets.length:'')
  const note=exposed?say('Strike the camp','攻击主营')+' · '+Math.ceil(f.camps[enemy])+' / '+CAMP_HP:
    targets.length?say('Destroy the outer posts or send ground troops inside','摧毁外防，或派地面兵进入内圈'):
      say('Send ground troops into the ring or scout for outer posts','派地面兵进入内圈，或侦察外防')
  return {title,status,note,targets,camp,exposed}
}

export const compactSiege=(width:number,height:number)=>height<540||width<900

// F is only a fallback here. Pickups, rescues and any actual local
// conversation still run first. An unscouted camp provides no guidance.
export function siegeInteraction(f:Frame) {
  const hero=f.heroes[0]
  if(!hero.hp||hero.back||dist2(hero,CAMPS[1])>=540**2)return
  const siege=siegeGuide(f)
  if(!siege)return
  const action=siege.exposed?
    say('Attack the camp directly. No F needed.','攻营无需按 F，直接攻击主营。'):
    say('Press 3 to charge into the ring or destroy outer posts. No F needed.',
      '攻营无需按 F。按 3 冲锋，让地面兵突入内圈，或摧毁外防。')
  return siege.title+' · '+action
}

// The ring stays on the ground. Stack the two lines on its clear side,
// dropping the extra hint before it could cover a defender or the hotbar.
export function siegeCaption(g:Brush, guide:NonNullable<ReturnType<typeof siegeGuide>>, p:Vec,
  radius:number, ink:string, nearby:boolean) {
  if(p.x<0||p.x>innerWidth||p.y<0||p.y>innerHeight)return
  const used=fieldLabels(g)??[]
  const compact=compactSiege(innerWidth,innerHeight)
  // In landscape the health strip already names the shield state.
  if(compact&&!nearby)return
  const short=guide.exposed?say('Strike the camp','攻击主营'):say('Ground troops into the ring','地面兵突入内圈')
  g.save()
  g.font='800 15px Barlow, "Microsoft YaHei", sans-serif'
  for(const rows of compact?[[short]]:nearby?[[guide.title,guide.note],[guide.title]]:[[guide.title]]){
    const half=Math.ceil(Math.max(...rows.map(text=>g.measureText(text).width))/2)+10
    if(half*2+12>innerWidth)continue
    const x=clamp(p.x,half+6,innerWidth-half-6),height=rows.length*28
    for(const top of [p.y+radius*TILT+2,p.y-radius*TILT-height-2]){
      if(top<4||top+height>innerHeight-4||!labelFits(used,{left:x-half,right:x+half,top,bottom:top+height}))continue
      rows.forEach((text,i)=>label(g,{x,y:top+14+28*i},text,i?'#f4e7cb':ink))
      g.restore()
      return
    }
  }
  g.restore()
}

type View = { ox:number; oy:number; w:number; h:number; masks?:readonly DOMRectReadOnly[] }
export type SiegeMark = {
  at: Vec; dy: number; hp: number; max: number; color: string
  name?: string; priority?: boolean; wall?:boolean; shielded?:boolean; defender?:boolean
}

// Both captains' troops occupy side zero. Only the *other* company's
// soldiers and the town's own posted wardens obstruct a transfer at war.
export function siegeDefenders(f:Frame):SiegeMark[] {
  const v=f.basin,j=v?.journey,r=j?.realms,hero=f.heroes[0],land=v?.frontier
  if(!v||!land||!hero.hp||r?.mode!=='war'||f.outcome!==null)return []
  const towns=r.otherTowns.map(id=>land.towns[id]).filter(p=>p?.owner===0&&
    dist2(p,hero)<420**2&&visibility(f,0,p)===2)
  if(!towns.length)return []
  const marks:SiegeMark[]=[]
  const color='#ff5a54'
  for(const u of land.folk??[]){
    if(!u.posted||!u.hp||visibility(f,0,u)!==2)continue
    const town=land.towns[u.home]
    if(!towns.includes(town)||dist2(town,u)>225**2)continue
    // A soldier stranded outside a closed section cannot hold the flag.
    if(v.buildings.some(p=>{
      if(!solid(p)||p.span===undefined||p.vacant||visibility(f,0,p)!==2)return false
      const edge=edgeOf(p)
      return edge&&!(p.owner===0&&edge.gate)&&intersects(edge,u,town,13)
    }))continue
    marks.push({at:u,dy:-31,hp:u.hp,max:u.max,color,defender:true,name:say('Town guard','驻城民兵')})
  }
  for(const slot of j?.partnerCompany??[]){
    const u=f.armies[0][slot]
    if(!u?.hp||!u.kind||!towns.some(p=>dist2(p,u)<225**2)||visibility(f,0,u)!==2)continue
    const type=TYPES[u.kind]
    marks.push({at:u,dy:type.air?-63:type.major?-51:-32,hp:u.hp,max:type.hp,color,defender:true,
      name:say('Guard · ','守军 · ')+t(u.kind)})
  }
  // Keep the last defenders obvious while a full garrison keeps its
  // compact health strips. Slot order stays stable as the fighters move.
  for(const [i,m] of marks.entries()){
    if(i<2)m.priority=true
    else m.name=undefined
  }
  return marks
}

// All measurements below are CSS pixels. At minimum zoom, a full-health
// tower must still look different from a nearly destroyed wall segment.
export function siegeHealth(g:Brush, marks:SiegeMark[], z:number, view:View, nearby=false) {
  if(!marks.length)return
  const {ox,oy,w,h}=view
  const used=fieldLabels(g)??[...view.masks??[]]
  const ink='#101729', gold='#ffe78e'
  g.save()
  g.font='800 13px Barlow, "Microsoft YaHei", sans-serif'
  g.textAlign='center'
  g.textBaseline='middle'
  g.lineJoin='round'
  marks.sort((a,b)=>Number(!!b.priority)-Number(!!a.priority) ||
    Number(!!a.wall)-Number(!!b.wall) || a.hp/a.max-b.hp/b.max)
  for(const m of marks){
    const x=Math.round(ox+m.at.x*z),feet=Math.round(oy+m.at.y*TILT*z)
    const y=Math.round(feet+m.dy*z)
    const offscreen=x<0||x>w||feet<0||y>h
    if(offscreen&&(!m.priority||!nearby))continue
    const fraction=clamp(m.hp/m.max,0,1)
    // Full guards keep a pointer when they are the reason F is blocked.
    // Building durability remains visible even before the first hit.
    const strip=!m.defender||wound(m.hp,m.max)!==undefined
    if(!strip&&!m.name)continue
    const accent=m.shielded?'#98ebff':m.defender?'#ffae92':gold
    const percent=fraction===1?100:Math.min(99,Math.ceil(fraction*100))
    const title=m.name && (strip?m.name+'  '+percent+'%':m.name)
    const width=title?Math.max(82,Math.ceil(g.measureText(title).width)+16):
      m.wall?clamp(Math.round(26*z),16,32):clamp(Math.round(46*z),28,58)
    const height=title?strip?30:22:9
    // Search above the roof first. A displaced callout keeps a line to
    // its building. Neither the player nor a higher-priority alert moves.
    const left=Math.round(clamp(x-width/2,6,w-width-6))
    const top=Math.round(clamp(y-height-5,6,h-height-10))
    let box: {left:number;right:number;top:number;bottom:number}|undefined
    const offsets=m.priority?[0,-40,40,-80,80,-120,120,-160,160]:[0,-13,-26,13]
    for(const dx of m.priority?[0,-width-6,width+6]:[0]){
      for(const dy of offsets){
        const l=left+dx,t=top+dy
        if(l<5||l+width>w-5||t<5||t+height+5>h-5)continue
        const choice={left:l,right:l+width,top:t,bottom:t+height+5}
        if(labelFits(used,choice)){box=choice;break}
      }
      if(box)break
    }
    if(!box)continue
    used.push(box)
    const l=box.left,t=box.top,mid=Math.round(l+width/2),base=t+height
    if(m.priority){
      const targetY=clamp(y,6,h-6)
      const px=clamp(x,6,w-6),start=clamp(x,l+8,l+width-8),py=clamp(targetY,t,base)
      // A displaced pointer can cross a different post's health strip.
      // Keep that strip (and dodge warnings) legible above every pointer.
      g.save()
      g.globalCompositeOperation='destination-over'
      const angle=Math.atan2((offscreen?feet:y)-py,x-start)
      g.save()
      g.translate(px,targetY)
      g.rotate(angle)
      g.beginPath()
      g.moveTo(-5,-6);g.lineTo(2,0);g.lineTo(-5,6)
      g.lineWidth=3;g.strokeStyle=accent;g.stroke()
      g.lineWidth=6;g.strokeStyle=ink;g.stroke()
      g.restore()
      g.beginPath()
      g.moveTo(start,py)
      g.lineTo(px,targetY)
      g.lineWidth=2;g.strokeStyle=accent;g.stroke()
      g.lineWidth=4;g.strokeStyle=ink;g.stroke()
      g.restore()
    }
    g.fillStyle=ink;g.fillRect(l,t,width,height)
    if(title){
      g.fillStyle=accent;g.fillRect(l,t,width,2)
      g.fillText(title,mid,t+12)
    }
    if(!strip)continue
    g.fillStyle='#473248';g.fillRect(l+2,base-7,width-4,5)
    const filled=Math.max(1,Math.floor((width-4)*fraction))
    g.fillStyle=m.color;g.fillRect(l+2,base-7,filled,5)
    g.fillStyle='#ffffff99';g.fillRect(l+2,base-7,filled,1)
  }
  g.restore()
}
