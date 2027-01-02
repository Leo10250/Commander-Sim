import type {Infantry} from './army'
import type {Basin} from './basin'
import {TYPES,machine,type Mob} from './content'
import { captainStrike, type CaptainBlade } from './captainBlades'
import { enemyKingdom } from './kingdomCombat'
import { seniority } from './merit'
import type {Companion} from './fellowship'
import type {FrontierTown} from './frontier'
import {MID,dist2,facing,type Fighter,type Side,type Vec} from './model'
import type {Merchant} from './princes'
import {ground} from './raids'
import {slotOf,weapons,type Blade,type Find} from './treasures'
import {segment} from './weapons'
import { reviewed } from './weaponChoice'
import {wildPlaces} from './wilderness'
import type {WorldTrial} from './worldTrial'

export type RelicId=Blade|'phoenix'
export const transferable=(id:unknown):id is RelicId=>id==='phoenix'||typeof id==='string'&&Object.hasOwn(weapons,id)
export const fieldBlade=(id:RelicId):id is CaptainBlade=>id!=='glacier'&&id!=='sunfall'&&id!=='phoenix'
export const handoffRange=246
type Holder='vault'|'you'|'ground'|'courier'|'enemy'|'hunter'|'merchant'|'raider'|'captain'|'fallen'|'medic'|'hearse'|'knight'|'ally'
type Past={holder:Holder;name:string;at:number}
export type Legacy=Past & Vec & {
  id:RelicId;past:Past[];serial?:number;mob?:number;merchant?:number;tainted?:boolean
  enemy?:{slot:number;serial:number}
  draw?:{at:number;ends:Vec[];ang:number};shot?:{at:number;source:Vec;ends:Vec[]}
  ready:number;transfer?:Vec
}
type Officer={name:string;slot:number;serial:number;companion:boolean;merit?:number}
export type RelicView={bow:Legacy;sword:Legacy;plate:Legacy;loans?:Legacy[];officers:Officer[];trial?:WorldTrial;seeker?:number}
type Body=Infantry|Mob|Fighter
const xy=(p:Vec)=>({x:p.x,y:p.y})
const empty=(id:RelicId):Legacy=>({id,holder:'vault',at:0,x:0,y:0,name:'',past:[],ready:0})
export const pieces=(v:RelicView)=>[v.bow,v.sword,v.plate,...(v.loans??[])]
// Unloaned finds (including pre-upgrade saves) still belong to the bag.
// Start tracking a physical bearer only on the first successful transfer.
export function inCollection(v:RelicView,id:Find){
  if(!transferable(id))return
  return pieces(v).find(a=>a.id===id)??{...empty(id),holder:'you' as const}
}
export const loose=(v:RelicView,p:Vec)=>pieces(v).find(a=>a.holder==='ground'&&dist2(p,a)<94**2)
const friendly=(r:Legacy)=>r.holder==='captain'||r.holder==='ally'

// A title travels with a standard. An heir never acquires the previous
// captain's sword unless the sword itself is brought back to the company.
export class Relics {
  readonly view:RelicView={bow:empty('glacier'),sword:empty('sunfall'),plate:empty('phoenix'),officers:[]}
  private readonly objects=pieces(this.view)
  // A relic keeps its owner while a courier brings it back or an officer
  // carries it. Losing the bearer must not make its original owner ambiguous.
  private owners=new Map<RelicId,Side>()
  private missing=new Map<number,Companion>()
  private seeker?:Mob
  private lair?:Vec
  private sale?:Merchant
  private sought=false
  private quiet=false
  constructor(private b:Basin){}
  private get j(){return this.b.journey!}
  private get hero(){return this.b.game.heroes[0]}
  private get now(){return this.b.game.tick}
  private get f(){return this.b.frontier!}
  private get merchants(){return this.j.wealth.princes.merchants}
  private item(id:Find){return this.objects.find(r=>r.id===id)}
  accessible(id:RelicId,seat=this.b.game.seatId){
    const owner=this.owners.get(id)
    return owner===undefined || seat===owner
  }
  bearer(id:RelicId){
    if(this.item(id)?.holder==='you')return this.b.game.captain(this.owners.get(id)??0)
  }
  tracksSoldier(serial:number){return this.objects.some(r=>r.serial===serial)}
  armedCaptains(){
    const armed=new Map<number,string>()
    for(const r of this.objects){
      if(r.holder==='captain'&&r.id!=='phoenix'&&r.serial!==undefined)armed.set(r.serial,r.name)
    }
    return armed
  }
  snapshot():RelicView{
    if(!this.b.game.partner)return this.view
    const local=(r:Legacy)=>!this.accessible(r.id)&&(r.holder==='you'||r.holder==='ground')?empty(r.id):r
    const {bow,sword,plate}=this.view
    return {...this.view,bow:local(bow),sword:local(sword),plate:local(plate),
      loans:this.view.loans?.map(local),
      officers:this.j.hoard.found.some(transferable)?this.eligibleOfficers():[]}
  }
  away(id:Find){
    const r=this.item(id)
    return !!r&&r.holder!=='you'&&r.holder!=='vault'
  }
  private change(r:Legacy,holder:Holder,p:Vec,name=r.name){
    const old=r.holder
    if(old===holder&&name===r.name){Object.assign(r,xy(p));return}
    if(old!=='vault'&&dist2(p,r)<265**2)r.transfer=xy(r)
    else delete r.transfer
    if(old==='you'&&this.j.hoard.worn[slotOf(r.id)]===r.id)this.j.treasures.equip(slotOf(r.id),null)
    if(old==='you'&&r.id!=='phoenix')reviewed(this.j.hoard,r.id)
    if(old==='you'&&this.j.hoard.latest?.items.includes(r.id))delete this.j.hoard.latest
    if(r.name&&r.name!==name||old==='you'||old==='enemy') {
      if(r.past.at(-1)?.name!==r.name||r.past.at(-1)?.holder!==old)r.past.push({name:r.name,holder:old,at:r.at})
      if(r.past.length>7)r.past.shift()
    }
    delete r.draw
    delete r.mob
    delete r.enemy
    delete r.merchant
    if(holder==='you'||holder==='ground')delete r.serial
    if(holder==='knight')r.tainted=true
    Object.assign(r,xy(p),{name,holder,at:this.now,ready:this.now+24})
    if(holder!=='you')this.j.stand.emit(holder==='ground'?'pledge':'mend',p,p,p,0,32,17,70,0)
    if(holder==='knight')this.j.chronicle.tell(p,name+' rides beneath the black standard.',name+' 在黑旗下复生。')
    if(holder==='ally')this.j.chronicle.tell(p,name+' answered your horn from beyond the grave.',name+' 从冥界响应了你的号角。')
    if(holder==='ground')this.j.chronicle.tell(p,'A fallen champion left a relic here.','勇士倒下了，原地留有一件神器。')
  }
  acquired(id:Find,p:Vec){
    const r=this.item(id)
    if(!this.b.game.partner&&transferable(id))this.view.officers=this.eligibleOfficers()
    if(!r)return
    if(this.b.game.partner)this.owners.set(r.id,this.b.game.seatId)
    this.change(r,'you',p,'')
  }
  // A rival's roster can reuse the same serial as one of our companions.
  // Track the actual life, including a soldier under direct control.
  private rival(r:Legacy){
    if(!r.enemy)return
    const {slot,serial}=r.enemy,h=this.b.game.heroes[1]
    if(slot<0)return h.life===serial&&h.slot<0?h:undefined
    const u=this.b.units(1)[slot]
    if(u?.serial===serial)return h.slot===slot?h:u
  }
  secure(id:Find,finder:Infantry|Fighter,chest:Vec){
    const r=this.item(id)
    if(!r)return false
    if(r.holder!=='vault')return true
    if(finder.side){
      this.change(r,'enemy',finder,'')
      const slot=finder.slot
      r.enemy={slot,serial:slot<0?this.b.game.heroes[1].life:this.b.units(1)[slot].serial}
      this.j.chronicle.tell(chest,'Rival troops took a relic from this chest. Defeat the bearer to recover it.','敌军拿走了宝箱中的神器。击败携带者即可取回。')
    }else if('formation' in finder)this.carry(r,finder)
    return true
  }
  use(){
    const h=this.hero,r=loose(this.snapshot(),h)
    if(!r||!h.hp||h.back||h.slot>=0)return false
    this.j.treasures.recover(r.id,xy(r))
    return true
  }
  entrust(u:Infantry,name:string,r=this.view.bow){
    if(this.b.game.partner){
      if(!this.accessible(r.id)||(u.captain??0)!==this.b.game.seatId)return
      this.owners.set(r.id,this.b.game.seatId)
    }
    if(r.holder==='vault')this.j.treasures.withdraw(r.id)
    r.serial=u.serial
    this.change(r,'captain',u,name)
    this.view.officers=this.eligibleOfficers()
  }
  private eligibleOfficers(){
    const b=this.b,j=this.j,v=j.legion.view,h=this.hero
    const out:Officer[]=[]
    if(h.hp&&!h.back&&h.slot<0)for(const u of b.units(0)){
      if(b.game.partner&&(u.captain??0)!==b.game.seatId)continue
      if(!u.hp||u.captive||u.recovering||u.duty||!u.serial||dist2(h,u)>handoffRange**2||TYPES[u.kind].major||u.kind==='graveKnight')continue
      const companion=this.f.view.comrades?.[u.slot]
      const name=companion??(v?.captain===u.slot?v.name:j.guilds.member(u)?.officer)??
        this.objects.find(q=>q.holder==='captain'&&q.serial===u.serial)?.name??
        (seniority(u)===2&&!machine(u.kind)&&!TYPES[u.kind].air?'№'+u.serial:undefined)
      if(name)out.push({slot:u.slot,name,serial:u.serial,companion:!!companion,merit:u.merit})
    }
    return out
  }
  exchange(id:RelicId,serial:number,action?:'lend'|'recover'){
    const h=this.hero,game=this.b.game
    if(!transferable(id)||!this.accessible(id)||!h.hp||h.back||h.slot>=0||this.j.pass?.expedition)return
    let r=this.item(id)
    if(r&&friendly(r)){
      if(action==='lend'||r.serial!==serial)return
      const bearer=r.holder==='ally'?this.j.afterlife.allies.find(m=>m.id===r!.mob):
        this.b.units(0).find(u=>u.serial===serial&&(!game.partner||(u.captain??0)===game.seatId))
      if(!bearer?.hp||('formation' in bearer&&bearer.captive)||dist2(h,bearer)>handoffRange**2)return
      this.j.treasures.recover(id,xy(bearer))
      return
    }
    if(action==='recover'||!this.j.hoard.found.includes(id)||r&&r.holder!=='you')return
    const pick=this.eligibleOfficers().find(q=>q.serial===serial)
    if(!pick||this.objects.some(q=>q.holder==='captain'&&q.serial===serial&&slotOf(q.id)===slotOf(id)))return
    if(!r){
      if(!fieldBlade(id))return
      r={...empty(id),...xy(h),holder:'you'}
      this.objects.push(r)
      ;(this.view.loans??=[]).push(r)
    }
    this.entrust(this.b.units(0)[pick.slot],pick.name,r)
    this.j.report({kind:'gear',items:[id],stored:false,entrustedTo:pick.name})
  }
  loss(u:Infantry){
    for(const r of this.objects){
      // Field weapons drop immediately. Only the three ancient relics follow
      // a dead companion into the existing recovery / black cart storyline.
      if(u.side?r.enemy?.serial===u.serial&&r.enemy.slot===u.slot:
          r.serial===u.serial&&(r.holder==='courier'||r.holder==='captain'&&fieldBlade(r.id)))
        this.change(r,'ground',u,'')
    }
    if(u.side)return
    const items=this.objects.filter(r=>r.serial===u.serial&&r.holder==='captain')
    if(!items.length)return
    const people=this.f.view,roster=people.fellowship
    const i=roster?.findIndex(c=>c.index===u.slot)??-1
    // Only an explicitly entrusted companion leaves automatic recovery.
    // If a medic brings this same life back, restore their gift and rank.
    if(roster&&i>=0){
      this.missing.set(u.serial,roster.splice(i,1)[0])
      delete people.comrades![u.slot]
    }
    for(const r of items)this.change(r,'fallen',u)
    const name=items[0].name
    this.j.chronicle.tell(u,name+' fell here. Look for the lanterns or the black cart.',name+' 在这里倒下。留意灯火与黑色灵车。')
    return name
  }
  private follow(r:Legacy){
    const b=this.b,j=this.j,s=r.serial!,h=this.hero
    const u=b.units(0).find(q=>q.serial===s)
    const body=u&&h.slot===u.slot?h:u
    if(body?.hp){
      const person=this.missing.get(s)
      if(person){
        person.down=0;person.returned=this.now
        this.f.view.fellowship!.push(person)
        this.f.view.comrades![person.index]=person.name
        this.missing.delete(s)
      }
      this.change(r,'captain',body)
      return body
    }
    if(fieldBlade(r.id)){this.change(r,'ground',r,'');return}
    const soul=(m:Mob)=>m.hp&&m.undead?.memory?.side===0&&m.undead.memory.serial===s
    const spirit=j.afterlife.allies.find(soul)??b.creatures.find(soul)
    if(spirit){
      this.change(r,spirit.undead!.ally?'ally':'knight',spirit)
      r.mob=spirit.id
      this.missing.delete(s)
      return spirit
    }
    const medic=j.civilization.gardens.patientPosition(s)
    if(medic){this.change(r,'medic',medic);return}
    const cart=j.unliving.carriage(s)
    if(cart){this.change(r,'hearse',cart);return}
    const grave=j.afterlife.graves.find(q=>q.side===0&&q.serial===s)
    if(grave){this.change(r,'fallen',grave);return}
    this.missing.delete(s)
    this.change(r,'ground',r,'')
  }
  rebirth(u:Infantry|Fighter){
    const plate=this.view.plate,v=this.j.treasures.forSeat(this.owners.get('phoenix')??0)
    if(this.now<v.rebirth)return false
    if(u.side){
      if(this.rival(plate)!==u)return false
    }else if(!('formation' in u)||plate.serial!==u.serial||plate.holder!=='captain')return false
    v.rebirth=this.now+3600
    u.hp=u.kind?TYPES[u.kind].hp:240
    if('formation' in u)u.coveredUntil=this.now+130
    else u.invuln=2
    // A captured plate still animates in the same hoard as friendly gear.
    v.casts.push({id:'phoenix',from:xy(u),to:[],radius:205,at:this.now,enemy:!!u.side})
    if(!u.side&&'formation' in u)for(const m of this.b.creatures)if(m.hp&&!m.militia?.friendly&&dist2(u,m)<205**2)
      this.b.wild.damage(m,195,0,true,false,u)
    this.b.game.emit('cleave',u.side,u)
    return true
  }
  shipment(w:Merchant){
    const r=this.view.bow
    if(r.holder==='vault')this.j.treasures.withdraw('glacier')
    this.change(r,'merchant',w,w.name)
    r.merchant=w.id
    this.j.chronicle.tell(w,w.name+' carries Winterglass. Escort the wagon for the bow.',w.name+' 载着冰川长弓。护送商队可得此弓。')
  }
  paid(w:Merchant){
    if(this.view.bow.merchant===w.id)this.j.treasures.recover('glacier',w)
  }
  stolen(w:Merchant,m:Mob,home:FrontierTown){
    const r=this.view.bow
    if(r.merchant!==w.id)return
    this.change(r,'raider',m,'Rusk')
    r.mob=m.id
    m.hp+=237;m.max+=237
    this.j.chronicle.wreck(w,home)
    this.j.chronicle.tell(w,'Rusk stole Winterglass. Follow the frozen tracks.','拉斯克抢走了冰川长弓。沿冰痕追击。')
  }
  // A rival can open the same cache first. Leave other items in place
  // and never remove gear from the player's bag.
  seek(staged=false){
    const b=this.b,r=this.view.bow
    this.sought=true
    if(r.holder!=='vault'||!this.merchants.length)return
    const sites=wildPlaces(),at=sites.findIndex((p,i)=>p.kind==='cache'&&this.j.treasures.cache(i).includes('glacier'))
    if(at<0||b.wilderness[at].owner!==-1)return
    const dest=this.lair=sites[at]
    const camp=this.f.towns.filter(t=>t.culture==='raider'&&t.owner===-1&&!t.orcs)
      .sort((a,c)=>dist2(a,dest)-dist2(c,dest))[0]
    if(!camp)return
    const sign=dest.x<MID.x?1:-1
    const start=staged?ground(b,{x:dest.x+sign*322,y:dest.y+42}):camp
    this.seeker=b.wild.roamer('raider',start,445)
    this.view.seeker=this.seeker.id
    if(staged){
      Object.assign(this.hero,ground(b,{x:dest.x+sign*156,y:dest.y+177}))
      this.hero.dir=facing(this.hero,dest)
    }
  }
  private expedition(){
    const b=this.b,m=this.seeker,goal=this.lair,r=this.view.bow
    if(!m||!goal)return
    if(!m.hp){delete this.view.seeker;delete this.seeker;return}
    if(!b.wild.free(m))return
    const travel=(to:Vec,speed:number)=>{
      const p=b.navigation.roam(m,to)
      m.dir=facing(m,p)
      const d=Math.min(speed/30,Math.sqrt(dist2(m,p)))
      m.x+=d*Math.cos(m.dir);m.y+=d*Math.sin(m.dir)
      b.constrain(m,1)
    }
    if(r.holder==='vault'){
      if(dist2(m,goal)>48**2){travel(goal,132);return}
      if(!this.j.treasures.withdraw('glacier'))return
      this.change(r,'hunter',m,'Vika')
      r.mob=m.id
      this.j.chronicle.tell(m,'Vika found Winterglass and is seeking a buyer.','维卡找到了冰川长弓，正在寻找买主。')
    }
    if(r.holder==='hunter'){
      if(this.now-r.at<138||r.draw)return
      if(!this.sale||this.now%180===0)this.sale=[...this.merchants].sort((a,c)=>dist2(a,m)-dist2(c,m))[0]
      if(dist2(m,this.sale)>68**2){travel(this.sale,188);return}
      this.shipment(this.sale)
    }
    // A seller escapes to an actual free camp. A player who beat her to
    // the cache keeps their prize even when she reaches them first.
    const home=this.f.towns.filter(t=>t.culture==='raider'&&t.owner===-1&&!t.orcs)
      .sort((a,c)=>dist2(a,m)-dist2(c,m))[0]
    if(home&&dist2(m,home)>92**2)travel(home,149)
    else {b.wild.retireRoamer(m);delete this.view.seeker;delete this.seeker}
  }
  private fighters(p:Vec,ally:boolean,range:number){
    const b=this.b,out:Body[]=[]
    const take=(v:Body)=>{
      if(v.hp&&dist2(v,p)<=range**2&&!b.blocked(p,v,ally?0:1))out.push(v)
    }
    const s=ally?1:0
    for(const h of b.game.fighters)if(h.side===s&&!h.back)take(h)
    b.game.army.nearby(p,range,u=>{if(!u.captive&&!u.recovering)take(u)},s)
    const rival=ally?enemyKingdom(b,this.hero):undefined
    if(rival!==undefined){
      const h=b.game.captain(rival)
      if(!h.back)take(h)
      b.game.army.nearby(p,range,u=>{if(u.captain===rival&&!u.captive&&!u.recovering)take(u)},0)
    }
    if(ally)for(const q of b.creatures){
      if(!q.militia?.friendly&&!q.undead?.ally&&q!==p&&q.id!==this.j.dragon.mother&&
         !(q.id===b.frontier?.view.horde?.mountain&&b.frontier?.view.horde.drum===undefined))take(q)
    }
    else for(const q of this.j.stand.friends)take(q)
    return out
  }
  private fight(r:Legacy,body:Body){
    if(r.id==='phoenix'||this.now<r.ready)return
    if('id' in body?(!body.undead?.ally&&!this.b.wild.free(body))||body.undead?.pause&&body.undead.pause>this.now:
      'formation' in body?body.captive||body.stun>0||body.recovering:false){
      delete r.draw
      return
    }
    if(fieldBlade(r.id)){
      if(this.now%6||'id' in body||r.holder!=='captain')return
      if(captainStrike(this.b,body,r.id,this.fighters(body,true,414)))r.ready=this.now+120
      return
    }
    const bow=r.id==='glacier',ally=friendly(r),range=bow?404:245,wind=bow?42:33
    if(!r.draw){
      if(this.now%6)return
      const target=this.fighters(body,ally,range).sort((a,c)=>dist2(a,r)-dist2(c,r))[0]
      if(!target)return
      const ang=facing(body,target)
      const ends=(bow?[-.52,-.26,0,.26,.52]:[0]).map(a=>({x:r.x+Math.cos(ang+a)*range,y:r.y+Math.sin(ang+a)*range}))
      r.draw={at:this.now,ang,ends}
      return
    }
    const {at,ends}=r.draw
    if(this.now-at<wind)return
    const b=this.b
    r.shot={at:this.now,source:xy(body),ends}
    delete r.draw
    r.ready=this.now+(bow?123:94)
    if(b.survey[0].live(body))b.game.emit(bow?'heavy':'cleave',ally?0:1,body)
    for(const v of this.fighters(body,ally,range+65)){
      if(!ends.some(to=>segment(v,body,to,bow?17:58)))continue
      const amount=ally?(bow?129:201):(bow?52:88)
      if('id' in v){
        if(ally)b.wild.damage(v,amount,0,bow,false,'formation' in body?body:undefined)
        else b.wild.clash(v,amount,body)
      }else if('formation' in v){
        b.fight.hurt(v,amount,body)
        if(bow&&v.hp)v.stun=Math.max(.85,v.stun)
      }else b.game.hitHero(v,body,amount,6,bow?'projectile':'special')
    }
  }
  // A company can bring home a prize without taking it as a loan.
  // They carry it on the march. Only the player can decide to arm them.
  private fetch(r:Legacy){
    const h=this.owners.has(r.id)?this.hero:this.b.game.nearestHero(0,r)
    if(this.now-r.at<30||this.now%6||dist2(h,r)<245**2)return
    const b=this.b
    const band=b.units(0).filter(u=>u.hp&&u.group&&this.accessible(r.id,u.captain??0)&&!u.captive&&!u.duty&&!u.recovering&&
      !TYPES[u.kind].major&&dist2(u,r)<104**2&&!b.blocked(u,r,0))
    if(!band.length)return
    const bearer=band.find(u=>this.objects.some(a=>a.holder==='captain'&&a.serial===u.serial))??band[0]
    this.carry(r,bearer)
  }
  private carry(r:Legacy,bearer:Infantry){
    if(this.b.game.partner)this.owners.set(r.id,bearer.captain??0)
    const v=this.j.legion.view
    const name=this.f.view.comrades?.[bearer.slot]??(v?.captain===bearer.slot?v.name:undefined)
    this.change(r,'courier',bearer,name??'')
    r.serial=bearer.serial
    this.j.chronicle.tell(r,'Your company secured a relic. Recall them or meet them on the road.','小队拾获了一件神器。召回他们，或在路上与他们会合。')
  }
  private escort(r:Legacy){
    const u=this.b.units(0).find(u=>u.serial===r.serial),h=this.hero
    const body=u&&h.slot===u.slot?h:u
    if(!u||!body?.hp||u.captive){
      this.change(r,'ground',body??r,'')
      return
    }
    Object.assign(r,xy(body))
    if(!h.hp||h.back||h.slot>=0||dist2(h,body)>121**2||this.b.blocked(body,h,0))return
    this.j.chronicle.tell(r,'Your company brought back a relic. Press U to equip it.','小队带回了一件神器。按 U 装备。')
    this.j.treasures.recover(r.id,xy(body),false)
    this.b.game.emit('horn',0,h)
  }
  private update(r:Legacy){
    if(r.shot&&this.now-r.shot.at>=42)delete r.shot
    if(r.holder==='vault')return
    if(r.holder==='ground')return this.fetch(r)
    if(r.holder==='courier')return this.escort(r)
    if(r.holder==='you'){Object.assign(r,xy(this.hero));return}
    let body:Body|undefined
    if(r.holder==='enemy'){
      body=this.rival(r)
      if(!body?.hp||'captive' in body&&body.captive)return this.change(r,'ground',body??r,'')
      Object.assign(r,xy(body))
    }else if(r.serial!==undefined)body=this.follow(r)
    else if(r.merchant!==undefined){
      const w=this.merchants[r.merchant]
      if(w)Object.assign(r,xy(w))
      else this.change(r,'ground',r,'')
    }else if(r.mob!==undefined){
      body=this.b.creatures.find(m=>m.hp&&m.id===r.mob)
      if(body)Object.assign(r,xy(body))
      else this.change(r,'ground',r,'')
    }
    if(r.id==='glacier'&&this.now%30===0&&(friendly(r)||r.holder==='merchant'))this.j.nations.frost.visit(r)
    if(body)this.fight(r,body)
  }
  // Existing focused trials keep their original prizes.
  legacyTrial(){this.quiet=true}
  advance(){
    if(!this.quiet&&!this.view.trial&&!this.sought&&this.now>=1200)this.seek()
    if(this.seeker)this.expedition()
    for(const r of this.objects){
      const owner=this.owners.get(r.id)
      if(owner===undefined)this.update(r)
      else this.b.game.asCaptain(owner,()=>this.update(r))
    }
    if(!this.b.game.partner&&this.now%12===0&&this.j.hoard.found.some(transferable))
      this.view.officers=this.eligibleOfficers()
  }
}
