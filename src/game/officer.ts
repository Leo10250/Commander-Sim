import type {Infantry} from './army'
import type {Basin} from './basin'
import {machine,TYPES,type Dispatch} from './content'
import {dist2} from './model'
import {pieces,type Legacy} from './relics'
import {affected} from './skirmish'

const condition=(u:Infantry)=>u.hp/TYPES[u.kind].hp
const ready=(u:Infantry)=>u.hp&&!u.away&&!u.duty&&!u.captive&&!u.recovering&&!u.guard

// A detached officer reacts to the same incoming attacks the player sees.
// These calls never issue movement orders or change a squad's assignment.
export class Officer {
  private called=new WeakMap<Dispatch,number>()
  private learned=new WeakMap<Infantry,{serial:number;ready:number}>()
  constructor(private b:Basin){}
  advance(){
    const b=this.b,now=b.game.tick,j=b.journey!
    if(now%6)return
    for(const relic of pieces(j.relic)){
      if(relic.holder!=='captain')continue
      const captain=b.units(0).find(u=>u.serial===relic.serial)
      if(!captain||!ready(captain)||!captain.group)continue
      if(b.game.partner&&(captain.captain??0)!==b.game.seatId)b.game.withPartner(()=>this.react(captain,relic))
      else this.react(captain,relic)
    }
  }
  private react(captain:Infantry,relic:Legacy){
    const b=this.b,now=b.game.tick,j=b.journey!
    const hero=b.game.armyLeader(0,captain)
    if(captain.stun>0||j.war.held(captain)||
      j.sky.held(captain)||j.grove.held(captain)||hero.hp&&dist2(hero,captain)<360**2)return
    const party=b.squadsFor(captain)[captain.group-1],last=this.learned.get(captain)
    if(!party||party.scout||party.mission==='return'||(this.called.get(party)??0)>now||
      last?.serial===captain.serial&&last.ready>now)return
    const rank=b.units(0).filter(u=>u.group===captain.group&&(!b.game.partner||u.captain===captain.captain)&&ready(u)&&!TYPES[u.kind].air&&
      !machine(u.kind)&&dist2(u,captain)<201**2&&!b.blocked(captain,u,0))
    if(rank.length<2)return
    const wounded=rank.filter(u=>condition(u)<.45).sort((a,c)=>condition(a)-condition(c))
    const danger=b.zones.find(z=>z.owner!==0&&z.left<.52&&z.radius&&z.kind!=='ward'&&
      z.kind!=='trap'&&rank.some(u=>affected(z,u)))
    const hospital=wounded.length&&j.heart.gardens.gardens.find(q=>q.doses>1&&
      b.frontier!.towns[q.town].owner===0&&(dist2(captain,q)<211**2||
        q.camp?.opened&&dist2(captain,q.camp)<181**2))
    const first=!this.called.has(party)
    if(hospital){
      // Keep a dose for the stretcher. A live officer can learn the
      // orchard drill here and teach it to a different company later.
      hospital.doses--
      for(const u of wounded.slice(0,3)){
        u.hp=Math.min(TYPES[u.kind].hp,u.hp+Math.ceil(TYPES[u.kind].hp*.45))
        u.tendedAt=now
        j.stand.emit('mend',captain,u,u,0,38,14,48,0)
      }
      captain.rescues++
      j.legion.feat(captain,'rescue')
      if(first)j.chronicle.tell(captain,relic.name+' brought the wounded to the orchard medics.',
        relic.name+' 带着伤员向果园医师求援。')
    }else if(danger){
      const wall=j.legion.knows(captain,'iron')||j.legion.knows(captain,'mountain')||
        rank.some(u=>u.kind==='shield'||u.kind==='armored')
      if(wall)for(const u of rank)if(affected(danger,u))j.grove.cover(u)
      if(j.legion.knows(captain,'sky'))j.iron.rain(rank,captain)
      captain.stands++
      if(first)j.chronicle.tell(captain,relic.name+' rallied the company under fire.',
        relic.name+' 在敌人的火力下重整队伍。')
    }else if(wounded.length&&j.legion.knows(captain,'root')&&
      wounded.some(u=>now-(u.struckAt??-1000)<72)){
      j.grove.canopy(captain,rank)
    }else return
    j.stand.emit('beat',captain,captain,party.center,0,43,18,193,0)
    for(const u of rank){
      u.coveredUntil=Math.max(u.coveredUntil??0,now+96)
      u.inspiredUntil=Math.max(u.inspiredUntil??0,now+150)
    }
    captain.merit++
    this.called.set(party,now+480)
    this.learned.set(captain,{serial:captain.serial,ready:now+480})
  }
}
