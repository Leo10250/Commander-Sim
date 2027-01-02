import { alliedZone } from './playerColors'
import { captureReadout, requirementText } from './capture'
import { marchRequirement } from '../game/flagRules'
import { recoveryCrew, reservedMajor } from '../game/discoveries'
import { isSupport, type Site } from '../game/content'
import { lineageOptions } from '../game/lineage'
import { captureNeeded, keyVillage, SITE_RADIUS, town } from '../game/map'
import { CAMPS, CAMP_HP, dist2, foe, type Frame, type Side, type Vec } from '../game/model'
import { save, setting, t } from '../i18n'
import { join, say } from './insight'

// Closing a panel is disruptive. A contested flag, a far-off raid, or
// crossing an ordinary warning at full health is not cause to steal focus.
export function imminent(f:Frame,s:Side){
  const h=f.heroes[s],enemy=f.heroes[foe(s)]
  if(!h.hp)return true
  if(h.invuln || h.act==='dash')return false
  if(h.hp<=60 && (h.hurt || (enemy.hp && dist2(enemy,h)<104**2 && ['heavy','light','rush','windup'].includes(enemy.act))))return true
  return !!f.basin?.zones.some(z=>{
    if(alliedZone(f,s,z) || z.left>.44 || z.kind==='ward'||z.kind==='arrow'||z.kind==='shot')return false
    if(h.hp>(z.kind==='shell'?66:z.kind==='volley'?26:38))return false
    return (h.x-z.tx)**2+(h.y-z.ty)**2<(z.radius+12)**2
  })
}

export function danger(f: Frame, s: Side) {
  const h=f.heroes[s], e=foe(s), chop=f.chops[e], enemy=f.heroes[e]
  const raid=f.basin?.event?.active && f.basin.creatures.some(m=>m.hp && m.kind!=='guard' && dist2(h,m)<238**2)
  return !!raid || !h.hp || h.hurt>0 || (enemy.hp>0 && dist2(enemy,h)<142**2) ||
    !!(chop && f.armies[e][chop.slot] && dist2(h,f.armies[e][chop.slot])<151**2) ||
    !!f.basin?.zones.some(z=> !alliedZone(f,s,z) && z.kind!=='ward' &&
      ((h.x-z.tx)**2+(h.y-z.ty)**2<(z.radius+86)**2 || dist2(h,z)<(z.radius+74)**2))
}
export type Lesson = 'village' | 'build' | 'pin' | 'charge' | 'family' | 'branch' | 'outside' | 'siege' | 'salvage' | 'major' | 'threat' | 'breach'
const known = new Set<Lesson>(setting('learned-v1','').split(',').filter(Boolean) as Lesson[])
function learned(id: Lesson) {
  if(known.has(id)) return
  known.add(id)
  save('learned-v1',[...known].join(','))
}
export const winText = () => say('Destroy the enemy camp','摧毁敌方主营')
const next = (p:Vec,q:Vec) => dist2(p,q)
function closest(h:Vec,sites:Site[]) {
  return sites.sort((a,b)=>next(h,a)-next(h,b))[0]
}
// UI state belongs to the person playing, never to the host's match.
class Guidance {
  enabled=setting('guidance','1')==='1'
  current?:Lesson
  marker?:Vec
  private skipped = new Set<Lesson>()
  private pinSeen=false
  private chargedAfterPin=false
  private seenTraining=false
  private lastTip=0
  private lastId?:Lesson
  start() {
    this.skipped.clear()
    this.current=this.lastId=this.marker=undefined
    this.pinSeen=this.chargedAfterPin=this.seenTraining=false
    this.lastTip=0
  }
  toggle() {
    this.enabled=!this.enabled
    save('guidance',this.enabled?'1':'0')
    this.current=this.marker=undefined
  }
  reset() {
    this.start()
    known.clear()
    save('learned-v1','')
    if(!this.enabled) this.toggle()
  }
  skip() {
    if(this.current) this.skipped.add(this.current)
    this.current=this.marker=undefined
  }
  suggest(f:Frame,s:Side) {
    this.marker=this.current=undefined
    const v=f.basin!, team=v.teams[s], h=f.heroes[s], e=foe(s)
    const villages=v.sites.filter(p=>town(p)&&p.owner===s)
    if (villages.length) learned('village')
    if (team.completion || v.buildings.some(b=>b.owner===s && b.site>=0 && !['bastion','wall'].includes(b.kind))) learned('build')
    if(team.pin) {
      this.pinSeen=true
      if (team.pinned) learned('pin')
    }
    if (h.order==='charge'&&this.pinSeen) this.chargedAfterPin=true
    if (this.chargedAfterPin) learned('charge')
    if (team.primary) learned('family')
    if (team.path) learned('branch')
    if (team.secondary) learned('outside')
    if (team.major>=0) learned('major')
    if (team.asset || v.loot.some(l=>l.owner===s)) learned('salvage')
    if (f.exposed[e] && f.camps[e]<CAMP_HP) learned('breach')
    if (f.armies[s].some(u=>u.hp && u.kind && ['ram','catapult'].includes(u.kind))) learned('siege')
    if (!this.enabled || danger(f,s) || f.exposed[s] || (v.event && !v.event.active)) return ''
    const allow=(id: Lesson)=>!known.has(id)&&!this.skipped.has(id)
    const offer=(id:Lesson,value:string,point?:Vec)=>{
      if(id!==this.lastId) { this.lastId=id;this.lastTip=f.tick }
      // Sustained suggestions yield to the objective periodically.
      if((f.tick-this.lastTip)%840>635) return ''
      this.current=id
      this.marker=point
      return value
    }
    const prize=!team.asset && !v.loot.some(l=>l.owner===s) &&
      v.loot.find(l=>l.owner===-1&&dist2(l,h)<270**2&&recoveryCrew(team,l)&&
        (!reservedMajor(l)||team.major<0))
    if(prize&&allow('salvage')) {
      const competes=reservedMajor(prize)&&team.crew>=0&&!team.native
      return offer('salvage',join(t(prize.kind),competes?say('F delays your own major','按 F 将推迟己方主力出战'):say('Tap F and cover the crew','轻按 F 并掩护回收人员')),prize)
    }
    if (team.sightedAt!==undefined && f.exposed[e] && allow('breach')) {
      // The centre banner already reports the opening. Give the remaining
      // main force a concrete next step, and stop prompting after the order.
      if (h.order === 'charge' || !f.armies[s].some(u => u.hp && !u.group && !(team.pin && u.kind && isSupport(u.kind)))) return ''
      return offer('breach', say('3 sends your main force to their camp','按 3 令主力直取敌营'), CAMPS[e])
    }
    if (v.teams[e].major>=0 && f.armies[e][v.teams[e].major]?.hp && allow('threat')) {
      if(this.lastId==='threat' && f.tick-this.lastTip>420) learned('threat')
      else return offer('threat', say('Enemy major · Dodge marked hits','敌方主力已出战 · 闪避攻击标记'))
    }
    const near = closest(h, v.sites.filter(p=>town(p) && p.owner!==s && dist2(h,p)<(SITE_RADIUS+41)**2))
    const first=near??closest(h,v.sites.filter((p,i)=>p.owner!==s && keyVillage(p) && ((team.surveyed??0)&(1<<i))))
    if(first && allow('village')) {
      if(!s && v.journey){
        const site=v.sites.indexOf(first)
        const live=captureReadout(f,site,true)
        if(live)return offer('village',live.note,first)
        const rule=marchRequirement(v,site,team.ground)
        if(rule)return offer('village',requirementText(rule),first)
      }
      const inside=first.inside?.[s]??0
      const text=near?(first.guarded?say('Defeat the guards','击败守卫'):first.contested?say('Clear enemy defenders','消灭守军'):
        team.ground && inside<captureNeeded(team.ground)?say('Bring troops inside the ring','带兵进入占领圈'):say('Stay inside the ring','守住占领圈')):
        join(say('Lead your troops to ','带兵占领')+t(first.name), f.tick<900&&say('WASD to move','WASD 移动'))
      return offer('village',text,first)
    }
    if (villages.length && allow('build') && team.available && !team.completion) {
      const town=closest(h,villages.filter(p=>!p.contested && p.name!=='keep'))
      if (town && dist2(h,town)<385**2) return offer('build',say('B builds anywhere · F here','B 远程建造 · F 原地开工'),town)
    }
    const support=f.armies[s].some(u=>u.hp>0 && !u.group && u.kind && isSupport(u.kind))
    if (team.firstBow && support) this.seenTraining=true
    if (this.seenTraining&&support&&allow('pin') && !team.pin && !this.pinSeen)
      return offer('pin',say('4 pins support · 3 advances infantry','4 远程留守 · 3 步兵冲锋'))
    if (support&&team.pin&&allow('charge') && !this.chargedAfterPin)
      return offer('charge',say('3 advances infantry · Hold 1 to recall all','3 步兵冲锋 · 长按 1 全军归队'))
    const id=(['family','branch','outside'] as const)[team.phase]
    if (id && allow(id) && lineageOptions(team).length)
      return offer(id, say('C to choose your path anywhere', '随时按 C 选择文明路线'))
    if (team.era>=2 && allow('siege') && f.count[s]) return offer('siege',say('Protect rams to break gates','掩护冲车撞破城门'))
    if (team.path && team.era>=2 && team.phase>=2 && allow('major') && !team.native && team.crew<0 && team.major===-1) return offer('major',say('Keep a crew free for Era IV','留出一名士兵供时代 IV 出战'))
    return ''
  }
}
export const guidance = new Guidance()
