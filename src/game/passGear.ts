import type { Infantry } from './army'
import { captainReach } from './captainBlades'
import { pieces } from './relics'
import type { Basin } from './basin'
import { TYPES } from './content'
import { onFloor } from './foundryMap'
import { dist2, facing, type Strike, type Vec } from './model'
import { echoPower, reflectedFan, type ForgottenView, type God, type Omen } from './forgotten'
import { conducting, imprint, RelicPowers } from './relicPowers'
import { damage, passTargets, type PassActor, type PassBattle, type PassHero, type PassFoe, type PassTroop } from './passBattle'
import { bound } from './passCrossing'
import { leaderSkills } from './passSkills'
import { GearPowers, type GearTimers, type GearView } from './treasures'

// Each room has its own tick counter, and the calendar at home advances at
// half speed. A travelling clock keeps cooldowns attached to the wearer.
type Relics={earned:God[];signs:(Omen & {next?:number})[];towers:ForgottenView['towers']}
export type PassGear=GearView & GearTimers & {tick:number;coins:number;relics?:Relics}

// Keep the physical relic with the original roster entry while the home
// battle is suspended. Only its effect and remaining delay travel.
export function passTraining(b:Basin,u:Infantry){
  const r=pieces(b.journey!.relic).find(r=>r.holder==='captain'&&r.serial===u.serial&&r.id!=='phoenix')
  return {
    speed:u.speed,
    ...(u.merit?{merit:u.merit}:{}),
    ...(r&&r.id!=='phoenix'?{loan:{id:r.id,wait:Math.max(0,r.ready-b.game.tick)}}:{}),
  }
}

export function mountGear(p:PassBattle,b:Basin){
  const t=b.journey?.treasures
  if(!t||p.hero.gear)return
  const earned=b.journey?.forgotten?.shrines.filter(s=>s.earned!==undefined).map(s=>s.kind)
  p.hero.gear={
    tick:b.game.tick,coins:0,
    relics:earned?.length?{earned,signs:[],towers:[]}:undefined,
    worn:{...t.view.worn},casts:[],rebirth:t.view.rebirth,
    petAt:t.petAt,guardAt:t.guardAt,dashArmorAt:t.dashArmorAt,
  }
  delete t.view.spores
  t.view.casts=[]
}

export function clearGearFX(h:PassHero){
  if(h.skills?.crown)delete h.skills.crown.volley
  if(!h.gear)return
  const relics=h.gear.relics
  if(relics){relics.signs=[];relics.towers=[]}
  delete h.gear.spores
  h.gear.casts=[]
}

export function restoreGear(p:PassBattle,b:Basin){
  const t=b.journey?.treasures,v=p.hero.gear
  if(!t||!v)return
  const rebase=(at:number)=>at>v.tick?b.game.tick+at-v.tick:0
  t.view.rebirth=rebase(v.rebirth)
  t.petAt=rebase(v.petAt)
  t.guardAt=rebase(v.guardAt)
  t.dashArmorAt=rebase(v.dashArmorAt)
  b.teams[0].points+=v.coins
  for(const u of p.troops)if(u.loan&&!u.local){
    const r=pieces(b.journey!.relic).find(r=>r.id===u.loan!.id)
    if(r?.holder==='captain'&&r.serial===b.units(0)[u.slot]?.serial)r.ready=b.game.tick+u.loan.wait
  }
}

// Stateless adapter. Only the plain PassGear payload goes in a save.
class PassPowers extends GearPowers<PassActor>{
  constructor(private p:PassBattle,readonly view:PassGear,private carrier?:PassTroop){super()}
  protected get hero(){
    const u=this.carrier
    return u?{...this.p.hero,x:u.x,y:u.y,hp:u.hp,dir:u.dir}:this.p.hero
  }
  protected get stats(){return leaderSkills(this.p.hero)}
  protected override heal(life:number){
    const u=this.carrier
    if(!u)return super.heal(life)
    if(u.hp&&life>0)u.hp=Math.min(u.max,u.hp+Math.max(1,Math.round(u.max*life/600)))
  }
  protected get now(){return this.view.tick}
  get timers(){return this.view}
  private powers(view:Relics){
    return new RelicPowers<PassActor>({
      now:this.now,view,
      land:v=>{if(this.p.foundry)onFloor(v);else bound(v);return v},
      targets:(at,r)=>this.enemies(at,r).filter(v=>'kind' in v||v===this.p.boss),
      armored:v=>'kind' in v&&conducting((v as PassFoe).kind),
      hit:(v,_at,power)=>this.hit(v,power),
    })
  }
  castRelic(action:Strike|'horn'|'dash'){
    const v=this.view.relics
    if(!v)return
    const spells=this.powers(v),h=this.hero,s=this.stats
    if(action==='dash'){
      if(v.earned.includes('sorcerer')){
        const q=spells.decoy({...h,dir:s.dir})
        Object.assign(q,{next:this.now+13})
      }
    }else if(action==='horn'){
      if(v.earned.includes('architect'))spells.towers(h)
      if(v.earned.includes('overlord'))spells.meteors(h)
    }else{
      if(v.earned.includes('mirror'))spells.echo(h,imprint(action,h,s.style,s.crown?.blades,this.view.worn))
      if(action==='rush'&&v.earned.includes('storm'))spells.storm(h)
    }
  }
  advance(){
    this.view.tick++
    super.advance()
    const v=this.view.relics
    if(!v||!v.signs.length&&!v.towers.length)return
    const spells=this.powers(v)
    v.signs=v.signs.filter(q=>this.now<=q.at+q.wind+q.live)
    for(const q of v.signs){
      if(q.kind==='decoy'&&q.next!==undefined&&this.now>=q.next&&this.now<q.at+q.live)q.next=spells.shadow(q)
      if(this.now!==q.at+q.wind)continue
      if(q.kind==='meteor'){
        spells.impact(q)
        for(const t of this.enemies(q.to,130))if(!('kind' in t)&&t!==this.p.boss)this.hit(t,410)
      }
      if(q.kind==='echo'){
        const fan=reflectedFan(q)
        for(const f of passTargets(this.p))if('kind' in f||f===this.p.boss){
          const power=echoPower(q,f,fan)
          if(power)this.hit(f,Math.round(power*.93))
        }
      }
    }
    if(v.towers.length)spells.defend()
  }
  protected enemies(at:Vec,r:number){
    return passTargets(this.p).filter(f=>f.hp&&dist2(at,f)<r*r)
      .sort((a,b)=>dist2(a,at)-dist2(b,at))
  }
  protected blocked(at:Vec){
    const q={x:at.x,y:at.y}
    if(this.p.foundry)onFloor(q)
    else bound(q)
    return dist2(at,q)>0
  }
  protected hit(target:PassActor,power:number,stun=false,push=0){
    const h=this.hero,before=target.hp
    if(!before)return false
    damage(this.p,this.carrier??h,target,power)
    if(target.hp===before)return false
    if(!target.hp||!('kind' in target))return true
    const f=target as PassFoe
    if(f.marshal||TYPES[f.kind].major)return true
    if(stun)f.stun=Math.max(f.stun??0,48)
    if(push)this.knock(f,push,()=>this.p.foundry?onFloor(f):bound(f))
    return true
  }
  protected protect(seconds:number){
    this.hero.invulnerable=Math.max(this.hero.invulnerable,Math.round(seconds*60))
  }
  protected aid(at:Vec,r:number,hp:number){
    const helped=this.p.troops.filter(u=>u.hp&&u.hp<u.max&&dist2(u,at)<r*r)
    for(const u of helped)u.hp=Math.min(u.max,u.hp+hp)
    return helped
  }
  protected drum(horn:number){
    const s=this.stats
    s.charge=Math.min(100,s.charge+horn)
  }
  protected loot(points:number){this.view.coins+=points}
  protected gainStamina(stamina:number){
    const h=this.hero
    h.stamina=Math.min(h.cap,h.stamina+stamina)
  }
}

export function captainCast(p:PassBattle,u:PassTroop,enemies:PassActor[]){
  const loan=u.loan!,gear=p.hero.gear
  if(loan.wait>0&&--loan.wait>0)return
  if(p.tick%6||!gear||!p.hero.skills)return
  const reach=loan.id==='glacier'?340:loan.id==='sunfall'?349:captainReach[loan.id]
  const target=enemies.filter(v=>v.hp&&('kind' in v||v===p.boss)&&dist2(u,v)<=reach**2)
    .sort((a,b)=>dist2(a,u)-dist2(b,u))[0]
  if(!target)return
  loan.wait=120
  u.dir=facing(u,target)
  new PassPowers(p,{...gear,worn:{weapon:loan.id}},u).strike('heavy')
}

export const passGear=(p:PassBattle)=>p.hero.gear&&new PassPowers(p,p.hero.gear)
