import type { Infantry } from './army'
import { stream } from './atlas'
import type { Basin } from './basin'
import { TYPES, type Armor, type Mob, type Weapon } from './content'
import { HERO_HP, dist2, type Fighter, type Strike, type Vec } from './model'
import { segment } from './weapons'
import { impact } from './contact'

// A find inherits one tested stance. The power belongs to the actual
// object, so a starter bow never gets the frost fan by accident.
export const weapons = {
  sunfall:'greatsword', conduit:'spear', glacier:'bow',
  caldera:'hammer', harvest:'sword', vortex:'axes',
} as const
export const armors = {
  phoenix:'mail', thorn:'plate', ghost:'lightArmor',
  tide:'plate', gale:'lightArmor', grove:'mail',
} as const
export const familiars = ['wasp','moth','fox','bat','wisp','drumling'] as const
export type Blade = keyof typeof weapons
export type Suit = keyof typeof armors
export type Familiar = typeof familiars[number]
export type Find = Blade | Suit | Familiar
export type Worn = { weapon?:Blade; armor?:Suit; familiar?:Familiar }
export type Slot = keyof Worn
export const slots = ['weapon','armor','familiar'] as const
export const slotOf = (id:Find): Slot => id in weapons ? 'weapon' : id in armors ? 'armor' : 'familiar'
export type Magic = { id:Find; at:number; from:Vec; to:Vec[]; radius:number }
export type Hoard = {
  original: { weapon: Weapon; armor: Armor }
  worn: Worn
  found: Find[]
  latest?: Vec & { at:number; items:Find[] }
  casts: Magic[]
  rebirth: number
}
type Victim = Infantry | Mob | Fighter
const pos = ({x,y}:Vec) => ({x,y})
const forward = (h:Fighter, angle:number, range:number) =>
  ({ x:h.x+Math.cos(h.dir+angle)*range, y:h.y+Math.sin(h.dir+angle)*range })

export class Treasures {
  readonly view: Hoard
  private deck:Find[][]=[]
  private petAt=0
  private guardAt=0
  constructor(private b:Basin) {
    const {weapon,armor}=b.teams[0].plan
    this.view={ original:{weapon,armor}, worn:{}, found:[], casts:[], rebirth:0 }
    // One road cache per weapon or suit, plus a creature riding in
    // every other chest. This deck never consumes the world event RNG.
    const roll=stream(b.worldSeed ^ 0x53be29)
    const shuffle=(ids:Find[])=>{
      for(let i=ids.length-1;i>0;i--){
        const j=Math.floor(roll()*(i+1))
        const tmp=ids[i];ids[i]=ids[j];ids[j]=tmp
      }
      return ids
    }
    const blades=shuffle(Object.keys(weapons) as Blade[])
    const suits=shuffle(Object.keys(armors) as Suit[])
    const pets=shuffle([...familiars])
    for(let i=0;i<blades.length;i++) this.deck.push([blades[i]],[suits[i],pets[i]])
  }
  plunder(chest:Vec){
    // Take one unclaimed treasure per slot, then spread out the remaining
    // familiars so road chests still have a find wherever possible.
    const remaining=this.deck.length
    const items:Find[]=[]
    for(const kind of slots){
      const item=this.deck.flat().find(id=>slotOf(id)===kind)
      if(item)items.push(item)
    }
    this.deck=this.deck.map(batch=>batch.filter(id=>!items.includes(id))).filter(batch=>batch.length)
    for(const batch of this.deck){
      if(this.deck.length>=remaining)break
      if(batch.length>1)this.deck.push(batch.splice(1))
    }
    if(items.length){
      this.deck.unshift(items)
      this.open(chest)
    }
    const h=this.hero
    h.hp=HERO_HP
    this.b.teams[0].horn=100
  }
  open(chest:Vec) {
    const items=this.deck.shift()
    if(!items)return
    const v=this.view
    v.latest={ ...pos(chest), at:this.now, items }
    for(const item of items) {
      v.found.push(item)
      this.equip(slotOf(item),item)
    }
  }
  equip(slot:Slot,item:Find|null) {
    const v=this.view
    if(!slots.includes(slot) || (item!==null && (!v.found.includes(item) || slotOf(item)!==slot)))return
    if(item===null) delete v.worn[slot]
    else v.worn={...v.worn,[slot]:item}
    const plan=this.b.teams[0].plan
    const weapon=v.worn.weapon ? weapons[v.worn.weapon] : v.original.weapon
    const armor=v.worn.armor ? armors[v.worn.armor] : v.original.armor
    this.b.teams[0].plan={ ...plan, weapon, armor }
    if(!this.hero.back && this.hero.slot<0) this.hero.weapon=weapon
  }

  private get hero(){return this.b.game.heroes[0]}
  private get now(){return this.b.game.tick}
  private cast(id:Find,from:Vec,to:Vec[],radius=0){
    this.view.casts.push({id,at:this.now,from:pos(from),to:to.map(pos),radius})
  }
  private enemies(center:Vec,radius:number) {
    const b=this.b, out:Victim[]=[]
    const gather=(v:Victim)=>{
      if(v.hp && dist2(center,v)<radius**2 && !b.blocked(this.hero,v,0))out.push(v)
    }
    for(const m of b.creatures)gather(m)
    b.game.army.nearby(center,radius,gather,1)
    gather(b.game.heroes[1])
    return out.sort((a,b)=>dist2(a,center)-dist2(b,center))
  }
  private hit(v:Victim,damage:number,stun=false,push=0) {
    const b=this.b,h=this.hero,hp=v.hp
    if(!hp)return false
    if('id' in v) b.wild.damage(v,damage,0,stun,true)
    else if('formation' in v){
      b.fight.hurt(v,damage,h,true)
      if(v.hp && stun)v.stun=Math.max(.8,v.stun)
    } else {
      b.game.hitHero(v,h,damage,push,'special')
      if(!v.hp && !v.back)b.gain(0)
    }
    if(v.hp===hp)return false
    if(!v.hp)h.kills++
    else if(push && !('act' in v)){
      const d=Math.max(1,Math.sqrt(dist2(h,v)))
      if(('id' in v && v.max<900)||('formation' in v && !TYPES[v.kind].major)){
        const force=Math.max(-d+14,push)
        for(let i=0;i<4;i++){
          v.x+=(v.x-h.x)/d*force/4; v.y+=(v.y-h.y)/d*force/4
          b.constrain(v,'id' in v ? 0 : 1)
        }
      }
    }
    impact(b,h,v,hp,'blade')
    return true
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
    if(!h.hp || h.back || h.slot>=0)return
    if(move==='rush' || move==='bash'){
      if(armor==='tide' && move==='bash') this.nova(armor,h,174,72,true,52)
      if(armor==='gale' && move==='rush'){
        h.invuln=Math.max(h.invuln,1.6)
        this.cast(armor,h,[forward(h,0,202)],60)
      }
      return
    }
    if(!id)return
    const heavy=move==='heavy', power=heavy?1.8:1
    if(id==='glacier'||id==='sunfall'){
      const range=id==='glacier'?341:heavy?350:235
      const ends=(id==='glacier' ? heavy?[-.52,-.26,0,.26,.52]:[-.24,0,.24] : [0])
        .map(angle=>forward(h,angle,range))
      const width=id==='glacier'?15:heavy?56:31
      this.cast(id,h,ends,width)
      for(const v of this.enemies(h,range))
        if(ends.some(t=>segment(v,h,t,width))) this.hit(v,Math.round(power*(id==='sunfall'?65:45)),id==='glacier')
    } else if (id==='conduit') {
      const pool=this.enemies(h,414), path:Vec[]=[]
      let from:Vec=h
      for(let i=0;i<(heavy?7:4);i++){
        const target=pool.filter(v=>dist2(v,from)<(i?148:207)**2 &&
          (i || Math.cos(h.dir-Math.atan2(v.y-h.y,v.x-h.x))>.38))
          .sort((a,b)=>dist2(a,from)-dist2(b,from))[0]
        if(!target)break
        pool.splice(pool.indexOf(target),1)
        path.push(pos(target));from=target
        this.hit(target,Math.round(63*power))
      }
      this.cast(id,h,path.length?path:[forward(h,0,145)])
    } else if(id==='caldera'){
      this.nova(id,forward(h,0,63),heavy?135:88,Math.round(92*power),heavy,23)
    } else if(id==='harvest'){
      const count=this.nova(id,h,heavy?144:100,Math.round(45*power))
      h.hp=Math.min(HERO_HP,h.hp+Math.min(5,count)*12)
    } else this.nova(id,h,heavy?182:134,Math.round(50*power),false,-48)
  }
  dodge(){
    const h=this.hero
    if(!h.back && h.hp && this.view.worn.armor==='ghost')this.nova('ghost',h,134,100,true)
  }
  struck(damage:number) {
    const h=this.hero, id=this.view.worn.armor
    if(h.back || !id || !damage)return
    if(id==='phoenix' && damage>=h.hp && this.now>=this.view.rebirth){
      this.view.rebirth=this.now+3600
      h.hp=240
      h.invuln=2
      this.nova('phoenix',h,205,195,true,45)
      return 0
    }
    if(id==='thorn' && this.now>=this.guardAt){
      this.guardAt=this.now+48
      this.nova('thorn',h,118,86,false,16)
    }
    return damage
  }
  advance() {
    const v=this.view, h=this.hero
    if(v.latest && this.now-v.latest.at>=300)delete v.latest
    if(v.casts.length)v.casts=v.casts.filter(c=>this.now-c.at<50)
    if(!h.hp || h.back || h.slot>=0)return
    const {armor,familiar}=v.worn
    if(armor==='grove' && this.now>=this.guardAt) {
      this.guardAt=this.now+150
      const helped:Vec[]=[]
      this.b.game.army.nearby(h,210,u=>{
        if(u.hp && u.hp<TYPES[u.kind].hp){
          u.hp=Math.min(TYPES[u.kind].hp,u.hp+32)
          helped.push(u)
        }
      },0)
      if(h.hp<HERO_HP){h.hp=Math.min(HERO_HP,h.hp+30);helped.push(h)}
      if(helped.length)this.cast('grove',h,helped.slice(0,9),210)
    }
    if(!familiar || this.now<this.petAt)return
    this.petAt=this.now+18
    const target=this.enemies(h,256)[0]
    if(!target)return
    const team=this.b.teams[0]
    const from={x:h.x-(team.asset && team.assetSlot<0?55:37),y:h.y-53}
    if(familiar==='drumling'){
      const t=this.b.teams[0]
      t.horn=Math.min(100,t.horn+12)
      h.buff=Math.max(h.buff,1.8)
      this.cast(familiar,from,[h],62)
      this.petAt=this.now+300
    }else if(familiar==='fox'){
      this.nova(familiar,target,86,58)
      this.petAt=this.now+138
    }else{
      this.cast(familiar,from,[target])
      const hit=this.hit(target,familiar==='wasp'?37:58,familiar==='wisp')
      if(hit && familiar==='bat')h.hp=Math.min(HERO_HP,h.hp+23)
      if(hit && familiar==='moth'){
        h.stamina=Math.min(100,h.stamina+26)
        h.dash=Math.max(0,h.dash-.7)
      }
      this.petAt=this.now+(familiar==='wasp'?33:96)
    }
  }
}
