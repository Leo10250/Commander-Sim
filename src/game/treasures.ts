import { diagnostics } from './diagnosticHooks'
import type { RelicId } from './relics'
import { acceptsChoice, choiceTicks, offerWeapon, reviewed, type WeaponDecision, type WeaponOffer } from './weaponChoice'
import type { Infantry } from './army'
import { stream } from './atlas'
import { region, type Region } from './regions'
import { wildPlaces } from './wilderness'
import type { Basin } from './basin'
import { TYPES, type Armor, type Mob, type Weapon } from './content'
import { dist2, type Fighter, type Side, type Strike, type Vec } from './model'
import { segment } from './weapons'
import { impact } from './contact'
import { healAmount, maxHealth, maxStamina } from './vitals'
import { roadPower } from './roadCombat'
import { enemyKingdom } from './kingdomCombat'

// A find inherits one tested stance. The power belongs to the actual
// object, so a starter bow never gets the frost fan by accident.
export const weapons = {
  sunfall:'greatsword', conduit:'spear', glacier:'bow',
  caldera:'hammer', harvest:'sword', vortex:'axes', vein:'hammer',
} as const
export const armors = {
  phoenix:'mail', thorn:'plate', ghost:'lightArmor',
  tide:'plate', gale:'lightArmor', grove:'mail', mooncap:'lightArmor',
} as const
export const familiars = ['wasp','moth','fox','bat','wisp','drumling','magpie'] as const
export type Blade = keyof typeof weapons
export type Suit = keyof typeof armors
export type Familiar = typeof familiars[number]
export type Find = Blade | Suit | Familiar
export type Worn = { weapon?:Blade; armor?:Suit; familiar?:Familiar }
export type Slot = keyof Worn
export const slots = ['weapon','armor','familiar'] as const
export const slotOf = (id:Find): Slot => id in weapons ? 'weapon' : id in armors ? 'armor' : 'familiar'
export type Magic = { id:Find; at:number; from:Vec; to:Vec[]; radius:number; enemy?:boolean }
export type Hoard = {
  original: { weapon: Weapon; armor: Armor }
  worn: Worn
  found: Find[]
  offer?:WeaponOffer
  pending?:Blade[]
  origins?:Partial<Record<Find,Region>>
  spores?:Vec & {at:number}
  latest?: Vec & { at:number; items:Find[]; stored?:boolean }
  casts: Magic[]
  rebirth: number
}
type Victim = Infantry | Mob | Fighter
const pos = ({x,y}:Vec) => ({x,y})
const forward = (h:Vec & {dir:number}, angle:number, range:number) =>
  ({ x:h.x+Math.cos(h.dir+angle)*range, y:h.y+Math.sin(h.dir+angle)*range })

// This is the extra hit after the normal weapon strike. On the road even a
// large blast should reward catching a crowd more than hitting a lone boss.
const magic:Record<Blade,number> = {
  glacier:45, sunfall:65, vein:71, conduit:63, caldera:92, harvest:45, vortex:50,
}
export function bladeBonus(id:Blade, heavy:boolean, road:boolean, rank = 0) {
  const power = road ? (heavy ? .18 : .08) : (heavy ? 1.8 : 1)
  const base = Math.round(magic[id]*power)
  // Even a four-point enchantment improves at every weapon level.
  return road ? base + rank * Math.max(1, Math.round(base * .2)) : base
}

// Keep the original adventure trials intact. Hero healing is expressed on
// the original 600 HP bar, then scaled once to the wearer's current cap.
const classicEffects = {
  tide:72, galeSeconds:1.6, ghost:100, dashDelay:0,
  phoenix:{damage:195, heal:240}, thorn:{damage:86, delay:48},
  mooncap:{damage:82, heal:74, allies:58}, grove:{heal:30, allies:32},
  drumling:{horn:12, seconds:1.8}, moth:{stamina:26, dash:.7},
  fox:58, wasp:37, petHit:58, batHeal:23,
}
const roadEffects:typeof classicEffects = {
  tide:14, galeSeconds:.8, ghost:14, dashDelay:180,
  phoenix:{damage:48, heal:150}, thorn:{damage:12, delay:90},
  mooncap:{damage:12, heal:30, allies:18}, grove:{heal:12, allies:12},
  drumling:{horn:6, seconds:.9}, moth:{stamina:10, dash:.3},
  fox:10, wasp:4, petHit:7, batHeal:6,
}

const provenance:Record<Find,Region>={
  glacier:'taiga', tide:'taiga', wisp:'taiga',
  sunfall:'badlands', caldera:'badlands', phoenix:'badlands', fox:'badlands',
  vortex:'fen', ghost:'fen', mooncap:'fen', bat:'fen',
  harvest:'orchard', thorn:'orchard', moth:'orchard',
  conduit:'copper', vein:'copper', wasp:'copper',
  gale:'vale', grove:'vale', drumling:'vale', magpie:'vale',
}


export type GearView=Pick<Hoard,'worn'|'casts'|'rebirth'|'spores'|'latest'|'offer'>
export type GearTimers={petAt:number;guardAt:number;dashArmorAt:number}
type Wearer=Vec & {hp:number;dir:number;slot?:number;back?:number}

// The same treasure follows the commander between maps. The playfield owns
// targeting, hit resolution and time units. The item owns every trigger,
// shape, cooldown, cast path and power, including the classic trial variants.
export abstract class GearPowers<T extends Vec & {hp:number}> {
  abstract readonly view:GearView
  abstract get timers():GearTimers
  protected abstract get hero():Wearer
  protected abstract get stats():Fighter
  protected abstract get now():number
  protected abstract enemies(center:Vec,radius:number):T[]
  protected abstract hit(target:T,damage:number,stun?:boolean,push?:number):boolean
  protected abstract blocked(point:Vec):boolean
  protected abstract protect(seconds:number):void
  protected abstract aid(center:Vec,radius:number,hp:number,spores:boolean):Vec[]
  protected abstract drum(horn:number):void
  protected abstract gainStamina(amount:number):void
  protected abstract loot(points:number):void
  protected get petX(){return -37}
  private get kit(){return this.stats.growth===undefined?classicEffects:roadEffects}
  protected heal(life:number){
    const h=this.hero
    h.hp=Math.min(maxHealth(this.stats),h.hp+healAmount(this.stats,life))
  }
  protected knock(target:T,push:number,constrain:()=>void){
    const h=this.hero,d=Math.max(1,Math.sqrt(dist2(h,target)))
    const force=Math.max(-d+14,push)
    for(let i=0;i<4;i++){
      target.x+=(target.x-h.x)/d*force/4
      target.y+=(target.y-h.y)/d*force/4
      constrain()
    }
  }
  protected cast(id:Find,from:Vec,to:Vec[],radius=0){
    this.view.casts.push({id,at:this.now,from:pos(from),to:to.map(pos),radius})
  }
  private nova(id:Find,at:Vec,r:number,damage:number,stun=false,push=0) {
    const victims=this.enemies(at,r).slice(0,22)
    this.cast(id,at,victims.slice(0,9),r)
    let count=0
    for(const v of victims) if(this.hit(v,damage,stun,push))count++
    return count
  }
  strike(move:Strike) {
    const h=this.hero, {weapon:id,armor}=this.view.worn
    if(!h.hp || h.back || (h.slot??-1)>=0)return
    if(move==='rush' || move==='bash'){
      if(armor==='tide' && move==='bash') this.nova(armor,h,174,this.kit.tide,true,52)
      if(armor==='gale' && move==='rush'){
        this.protect(this.kit.galeSeconds)
        this.cast(armor,h,[forward(h,0,202)],60)
      }
      return
    }
    if(!id)return
    const road=this.stats.growth!==undefined, heavy=move==='heavy'
    const damage=bladeBonus(id,heavy,road,this.stats.growth)
    if(id==='glacier'||id==='sunfall'){
      const range=id==='glacier'?341:heavy?350:235
      const arrows=id==='sunfall' || (road&&!heavy) ? [0] :
        heavy&&!road ? [-.52,-.26,0,.26,.52] : [-.24,0,.24]
      const ends=arrows.map(angle=>forward(h,angle,range))
      const width=id==='glacier'?15:heavy?56:31
      this.cast(id,h,ends,width)
      for(const v of this.enemies(h,range))
        if(ends.some(t=>segment(v,h,t,width))) this.hit(v,damage,id==='glacier')
    } else if(id==='vein'){
      const seam:Vec[]=[]
      for(let n=1;n<=(heavy?6:4);n++){
        const p=forward(h,0,50*n)
        if(this.blocked(p))break
        seam.push(p)
      }
      const end=seam.at(-1)
      if(end){
        const width=heavy?51:34
        this.cast(id,h,seam,width)
        for(const v of this.enemies(h,seam.length*50+width))
          if(segment(v,h,end,width))this.hit(v,damage,heavy||!road,heavy?75:0)
      }
    } else if (id==='conduit') {
      const pool=this.enemies(h,414), path:Vec[]=[]
      let from:Vec=h
      const jumps=road ? (heavy ? 4 : 2) : (heavy ? 7 : 4)
      for(let i=0;i<jumps;i++){
        const target=pool.filter(v=>dist2(v,from)<(i?148:207)**2 &&
          (i || Math.cos(h.dir-Math.atan2(v.y-h.y,v.x-h.x))>.38))
          .sort((a,b)=>dist2(a,from)-dist2(b,from))[0]
        if(!target)break
        pool.splice(pool.indexOf(target),1)
        path.push(pos(target));from=target
        this.hit(target,damage)
      }
      this.cast(id,h,path.length?path:[forward(h,0,145)])
    } else if(id==='caldera'){
      this.nova(id,forward(h,0,63),heavy?135:88,damage,heavy,heavy||!road?23:0)
    } else if(id==='harvest'){
      const count=this.nova(id,h,heavy?144:100,damage)
      if(road && !heavy)return
      const life=road ? Math.min(3,count)*6 : Math.min(5,count)*12
      this.heal(life)
    } else this.nova(id,h,heavy?182:134,damage,false,road&&!heavy?-16:-48)
  }
  dodge(){
    const h=this.hero, armor=this.view.worn.armor
    if(h.back || !h.hp || (armor!=='mooncap' && armor!=='ghost') || this.now<this.timers.dashArmorAt)return
    const kit=this.kit
    this.timers.dashArmorAt=this.now+kit.dashDelay
    if(armor==='mooncap')this.view.spores={...pos(h),at:this.now}
    else this.nova('ghost',h,134,kit.ghost,true)
  }
  struck(damage:number) {
    const h=this.hero, id=this.view.worn.armor
    if(h.back || !id || !damage)return
    const kit=this.kit
    if(id==='phoenix' && damage>=h.hp && this.now>=this.view.rebirth){
      this.view.rebirth=this.now+3600
      h.hp=healAmount(this.stats,kit.phoenix.heal)
      this.protect(2)
      this.nova('phoenix',h,205,kit.phoenix.damage,true,45)
      return 0
    }
    if(id==='thorn' && this.now>=this.timers.guardAt){
      this.timers.guardAt=this.now+kit.thorn.delay
      this.nova('thorn',h,118,kit.thorn.damage,false,16)
    }
    return damage
  }
  advance() {
    const v=this.view, h=this.hero, kit=this.kit
    if(v.latest && this.now-v.latest.at>=300)delete v.latest
    if(v.offer && this.now-v.offer.at>=choiceTicks)delete v.offer
    if(v.casts.length)v.casts=v.casts.filter(c=>this.now-c.at<50)
    if(v.spores&&this.now-v.spores.at>=48){
      const p=v.spores
      delete v.spores
      if(h.hp&&!h.back&&(h.slot??-1)<0){
        this.nova('mooncap',p,148,kit.mooncap.damage,true)
        if(dist2(p,h)<148**2)this.heal(kit.mooncap.heal)
        this.aid(p,148,kit.mooncap.allies,true)
      }
    }
    if(!h.hp || h.back || (h.slot??-1)>=0)return
    const {armor,familiar}=v.worn
    if(armor==='grove' && this.now>=this.timers.guardAt) {
      this.timers.guardAt=this.now+150
      const helped=this.aid(h,210,kit.grove.allies,false)
      if(h.hp<maxHealth(this.stats)){this.heal(kit.grove.heal);helped.push(h)}
      if(helped.length)this.cast('grove',h,helped.slice(0,9),210)
    }
    if(!familiar || this.now<this.timers.petAt)return
    this.timers.petAt=this.now+18
    const target=this.enemies(h,256)[0]
    if(!target)return
    const from={x:h.x+this.petX,y:h.y-53}
    if(familiar==='drumling'){
      this.drum(kit.drumling.horn)
      this.stats.buff=Math.max(this.stats.buff,kit.drumling.seconds)
      this.cast(familiar,from,[h],62)
      this.timers.petAt=this.now+300
    }else if(familiar==='fox'){
      this.nova(familiar,target,86,kit.fox)
      this.timers.petAt=this.now+138
    }else{
      this.cast(familiar,from,[target])
      const damage=familiar==='wasp' ? kit.wasp : kit.petHit
      const hit=this.hit(target,damage,familiar==='wisp')
      if(hit && familiar==='magpie'&&!target.hp)this.loot(3)
      if(hit && familiar==='bat')this.heal(kit.batHeal)
      if(hit && familiar==='moth'){
        this.gainStamina(kit.moth.stamina)
        this.stats.dash=Math.max(0,this.stats.dash-kit.moth.dash)
      }
      this.timers.petAt=this.now+(familiar==='wasp'?33:96)
    }
  }
}

export class Treasures extends GearPowers<Victim> {
  protected override cast(id:Find,from:Vec,to:Vec[],radius=0){
    super.cast(id,from,to,radius)
    diagnostics.get(this.b.game)?.cast(this.hero,id,from,to,radius)
  }
  view: Hoard
  private other?:Hoard
  private otherTimers?:GearTimers
  forSeat(seat:Side){return seat===this.b.game.seatId?this.view:this.other!}
  claimed(id:Find){return this.view.found.includes(id)||!!this.other?.found.includes(id)}
  override advance(){
    super.advance()
    if(this.b.game.partner)this.b.game.withPartner(()=>super.advance())
  }
  addPartner(){
    this.other={original:{...this.view.original},worn:{},found:[],casts:[],rebirth:0}
  }
  swapWearer(){
    if(!this.other)return
    const previous=this.view
    this.view=this.other
    this.other=previous
  }
  revision=0
  private vaults=new Map<number,Find[]>()
  private origins=new Map<Find,Region>()
  petAt=0
  guardAt=0
  dashArmorAt=0
  get timers():GearTimers{
    return this.b.game.seatId ? this.otherTimers??={petAt:0,guardAt:0,dashArmorAt:0} : this
  }
  constructor(private b:Basin) {
    super()
    const {weapon,armor}=b.teams[0].plan
    const bag=():Hoard=>({ original:{weapon,armor}, worn:{}, found:[], casts:[], rebirth:0 })
    this.view=bag()

    // Bury each original in a physical cache. Use the most appropriate
    // region still available, reserving a single weapon for the home road.
    const roll=stream(b.worldSeed ^ 0x53be29)
    const points=wildPlaces()
    const sites=points.flatMap((p,i)=>p.kind==='cache'?[i]:[])
    if(!sites.length)return
    const home=sites.shift()!
    const climates=points.map(p=>region(p.x,p.y))
    const blades=Object.keys(weapons) as Blade[]
    const suits=Object.keys(armors) as Suit[]
    const starters=blades.filter(id=>provenance[id]===climates[home])
    const first=starters.length?starters[Math.floor(roll()*starters.length)]:'sunfall'
    this.vaults.set(home,[first])
    for(const i of sites)this.vaults.set(i,[])
    // Match the signature pieces first. A local pair (such as Winterglass
    // and its wisp) outranks a distant empty chest until those empty
    // chests need the last few items. A slot can only be filled once.
    const signatures:Find[]=['glacier','wisp','mooncap','vein','phoenix','magpie']
    const goods:Find[]=[...new Set<Find>([...signatures,...blades,...suits,...familiars])].filter(id=>id!==first)
    for(const [n,id] of goods.entries()){
      const remaining=goods.length-n
      const empty=sites.filter(i=>!this.vaults.get(i)!.length).length
      const choices=sites.length?sites:[home]
      let best=choices[0],score=-Infinity
      for(const i of choices){
        const batch=this.vaults.get(i)!
        if(batch.length&&remaining<=empty)continue
        const weight=(climates[i]===provenance[id]?8:0)+roll()-batch.length*5
          -(batch.length>=2?30:0)-(batch.some(q=>slotOf(q)===slotOf(id))?50:0)
        if(weight>score){best=i;score=weight}
      }
      this.vaults.get(best)!.push(id)
    }
  }
  cache(i:number):readonly Find[]{return this.vaults.get(i)??[]}
  private give(chest:Vec,items:Find[],equip=true,announce=true,issued=false){
    if(!items.length)return
    const v=this.view
    // Preserve scripted loadouts and direct returns. A mixed chest can
    // equip its familiar while leaving the new blade in the bag.
    const held:Find[]=[], stored:Find[]=[]
    for(const item of items){
      if(!issued && this.b.deeds && item in weapons){
        if(!v.found.includes(item)){
          offerWeapon(v,item as Blade,this.now)
          stored.push(item)
          continue
        }
        // A returning loan must not displace the blade used in its absence.
        if(v.worn.weapon && v.worn.weapon!==item){
          stored.push(item)
          continue
        }
      }
      if(equip)held.push(item)
      else stored.push(item)
    }
    if(announce){
      if(held.length)this.b.journey?.report({kind:'gear',items:held,stored:false})
      if(stored.length)this.b.journey?.report({kind:'gear',items:stored,stored:true,
        offered:v.offer && stored.includes(v.offer.id) || undefined})
    }
    if(!held.length&&v.latest?.stored&&v.latest.at===this.now)v.latest.items.push(...items)
    else v.latest={ ...pos(chest), at:this.now, items:[...items], stored:!held.length }
    v.origins??={}
    for(const item of items){
      if(!v.found.includes(item))v.found.push(item)
      this.b.journey?.relics?.acquired(item,chest)
      v.origins[item]??=this.origins.get(item)??region(chest.x,chest.y)
      if(held.includes(item))this.equip(slotOf(item),item)
    }
  }
  private separate(items:Find[]){
    this.revision++
    // Hoards and commissioned pieces draw from the same finite collection.
    // Backfill an emptied chest from a secondary find if one is available.
    for(const [i,batch] of this.vaults)this.vaults.set(i,batch.filter(id=>!items.includes(id)))
    for(const [i,batch] of this.vaults)if(!batch.length){
      if(this.b.wilderness[i].owner===1){this.vaults.delete(i);continue}
      const spare=[...this.vaults.values()].find(q=>q.length>1)
      if(spare)batch.push(spare.pop()!)
    }
  }
  // A finder who isn't the hero removes the actual original, too.
  withdraw(id:Find){
    const site=[...this.vaults].find(([,items])=>items.includes(id))
    if(!site)return false
    const chest=wildPlaces()[site[0]]
    this.origins.set(id,region(chest.x,chest.y))
    this.separate([id])
    return true
  }
  recover(id:RelicId,p:Vec,equip=true){
    const relics=this.b.journey?.relics
    if(relics?.away(id)&&relics.accessible(id))this.give(p,[id],equip)
  }
  award(id:Find,p:Vec,announce=true){
    if(this.claimed(id)||this.b.journey?.relics?.away(id))return false
    this.separate([id])
    const game=this.b.game
    // Trial and checkpoint equipment granted before the first tick is
    // the initial loadout. A chest opened at spawn is still a discovery.
    game.asCaptain(game.claimant(p),()=>this.give(p,[id],true,announce,this.now===0))
    return true
  }
  plunder(chest:Vec){
    const game=this.b.game
    game.asCaptain(game.claimant(chest),()=>this.collectHoard(chest))
  }
  private collectHoard(chest:Vec){
    const available=[...this.vaults.values()].flat(),items:Find[]=[]
    for(const kind of slots){
      const matches=available.filter(id=>slotOf(id)===kind)
      const item=matches.find(id=>provenance[id]===region(chest.x,chest.y))??matches[0]
      if(item)items.push(item)
    }
    this.separate(items)
    this.give(chest,items)
    const h=this.hero
    h.hp=maxHealth(h)
    this.b.teams[0].horn=100
  }
  finderSeat(finder:Infantry|Fighter):Side {
    if(finder.side || !this.b.game.partner)return 0
    return 'formation' in finder ? finder.captain ?? 0 : this.b.game.ownerOf(finder)
  }
  open(chest:Vec,finder:Infantry|Fighter=this.hero){
    this.b.game.asCaptain(this.finderSeat(finder),()=>this.collectChest(chest,finder))
  }
  private collectChest(chest:Vec,finder:Infantry|Fighter){
    const index=wildPlaces().findIndex(p=>p.kind==='cache'&&p.x===chest.x&&p.y===chest.y)
    const batch=this.vaults.get(index)
    if(!batch)return
    this.vaults.delete(index)
    this.revision++
    if(finder===this.hero){
      if(batch.length)this.b.deeds?.achieve('cache',index)
      return this.give(chest,batch)
    }
    const ordinary:Find[]=[]
    for(const id of batch){
      if(this.b.journey!.relics.secure(id,finder,chest))this.origins.set(id,region(chest.x,chest.y))
      else ordinary.push(id)
    }
    if(finder.side===0)this.give(chest,ordinary,false)
    else if(ordinary.length)this.vaults.set(index,ordinary)
  }
  chooseWeapon(m:WeaponDecision){
    const v=this.view,h=this.hero
    if(m.round!==this.b.game.round || !acceptsChoice(v,m,this.now) ||
      !h.hp || h.back || h.slot>=0 || this.b.journey?.pass?.expedition ||
      this.b.journey?.relics.away(m.id))return false
    if(m.action==='equip')this.equip('weapon',m.id)
    else if(m.action==='keep')reviewed(v,m.id)
    else delete v.offer
    return true
  }
  equip(slot:Slot,item:Find|null) {
    const v=this.view
    if(item&&this.b.journey?.relics?.away(item))return
    if(!slots.includes(slot) || (item!==null && (!v.found.includes(item) || slotOf(item)!==slot)))return
    if(slot==='weapon'){
      delete v.offer
      if(item)reviewed(v,item as Blade)
    }
    if(item===null) delete v.worn[slot]
    else v.worn={...v.worn,[slot]:item}
    const plan=this.b.teams[0].plan
    const weapon=v.worn.weapon ? weapons[v.worn.weapon] : v.original.weapon
    const armor=v.worn.armor ? armors[v.worn.armor] : v.original.armor
    this.b.teams[0].plan={ ...plan, weapon, armor }
    if (!this.hero.back && this.hero.slot < 0) this.hero.weapon = weapon
  }

  protected get hero(){return this.b.game.heroes[0]}
  protected get now(){return this.b.game.tick}
  protected enemies(center:Vec,radius:number) {
    const b=this.b, out:Victim[]=[]
    const gather=(v:Victim)=>{
      if(v.hp && dist2(center,v)<radius**2 && !b.blocked(this.hero,v,0))out.push(v)
    }
    for(const m of b.creatures)gather(m)
    b.game.army.nearby(center,radius,gather,1)
    gather(b.game.heroes[1])
    const rival = enemyKingdom(b, this.hero)
    if (rival !== undefined) {
      gather(b.game.captain(rival))
      b.game.army.nearby(center, radius, u => {
        if (u.captain === rival) gather(u)
      }, 0)
    }
    return out.sort((a,b)=>dist2(a,center)-dist2(b,center))
  }
  protected hit(v:Victim,damage:number,stun=false,push=0) {
    const b=this.b,h=this.hero,hp=v.hp
    if(!hp)return false
    if(b.journey?.opening && h.growth===undefined)damage=Math.round(damage*roadPower(b.teams[0].mastery))
    // Physical heavies and shield bashes can still interrupt bosses.
    if (b.journey?.opening && 'id' in v && v.max >= 400) stun = false
    if('id' in v) b.wild.damage(v,damage,0,stun,true)
    else if('formation' in v){
      b.fight.hurt(v,damage,h,true)
      if(v.hp && stun)v.stun=Math.max(.8,v.stun)
    } else {
      b.game.hitHero(v,h,damage,push,'special')
      if(!v.hp && !v.back)b.gain(0)
    }
    if(v.hp===hp)return false
    diagnostics.get(b.game)?.enchanted(h,v,hp-v.hp)
    if(!v.hp)h.kills++
    else if(push && !('act' in v)){
      if(('id' in v && v.max<900)||('formation' in v && !TYPES[v.kind].major)){
        this.knock(v,push,()=>b.constrain(v,'id' in v ? 0 : v.side))
      }
    }
    impact(b,h,v,hp,'blade')
    return true
  }
  protected get stats(){return this.hero}
  protected blocked(point:Vec){return this.b.blocked(this.hero,point,0)}
  protected protect(seconds:number){this.hero.invuln=Math.max(this.hero.invuln,seconds)}
  protected aid(center:Vec,radius:number,hp:number,spores:boolean){
    const helped:Vec[]=[]
    this.b.game.army.nearby(center,radius,u=>{
      if(!u.hp || (this.b.realms&&u.captain!==this.b.game.seatId) || (spores&&u.recovering) || u.hp>=TYPES[u.kind].hp)return
      u.hp=Math.min(TYPES[u.kind].hp,u.hp+hp)
      helped.push(u)
    },0)
    return helped
  }
  protected get petX(){
    const team=this.b.teams[0]
    return team.asset&&team.assetSlot<0?-55:-37
  }
  protected drum(horn:number){
    const team=this.b.teams[0]
    team.horn=Math.min(100,team.horn+horn)
  }
  protected loot(points:number){this.b.teams[0].points+=points}
  protected gainStamina(stamina:number){
    const h=this.hero
    h.stamina=Math.min(maxStamina(h),h.stamina+stamina)
  }
}
