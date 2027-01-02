import type { Basin } from './basin'
import type { FrontierTown } from './frontier'
import { machine, TYPES, type Mob } from './content'
import { dist2 } from './model'
import { healHero } from './vitals'
import { envoyPost, isRoyal, treaties, type Spouse } from './peopleRules'

// Only raiders assigned to this town and ordinary hostile dead are fair
// targets. Leave named spirits, tamed creatures, siege bosses, both human
// players and the rival kingdom entirely outside the treaty.
function raider(b:Basin,t:FrontierTown,m:Mob){
  if(!m.hp||dist2(m,t)>340**2)return false
  const dead=m.undead
  if(dead)return !dead.ally&&dead.captain===undefined&&!dead.memory?.name&&
    (dead.role==='ghoul'||dead.role==='revenant'||dead.role==='caller')
  const horde=b.frontier!.horde
  return m.kind==='invader'&&m.id!==horde?.drum&&horde?.destination(m)===t.id
}

function tend(b:Basin,t:FrontierTown){
  const g=b.game,h=g.heroes[0]
  let healed=h.hp&&!h.back&&h.slot===-1&&dist2(h,t)<320**2?healHero(h,32):0
  g.army.nearby(t,320,u=>{
    if(!u.hp||u.recovering||u.captive||machine(u.kind)||g.partner&&(u.captain??0)!==g.seatId)return
    const amount=Math.min(14,Math.max(0,TYPES[u.kind].hp-u.hp))
    u.hp+=amount
    healed+=amount
  },0)
  if(healed)b.journey!.stand.emit('mend',t,t,t,0,45,20,270,0)
  return healed
}

export function royalRelief(b:Basin,spouse:Spouse,towns:FrontierTown[]){
  const j=b.journey!,g=b.game,now=g.tick,previous=spouse.relief
  const {role,name}=spouse.person
  if(!isRoyal(role))return false
  const {period,power,targets}=treaties[role]
  const held=(t:FrontierTown)=>t.danger&&j.opening!.construction.held(t)
  if(previous&&now<previous.until)return held(towns[previous.town])
  for(const t of towns){
    if(!held(t))continue
    const origin=envoyPost(t,g.seatId)
    let damage=0,count=0
    for(const m of b.creatures){
      if(!raider(b,t,m))continue
      const before=m.hp
      // Independent support cannot advance personal kill quests, elections
      // or hero ranks. The ordinary neutral combat path resolves casualties.
      b.wild.clash(m,power,origin)
      damage+=before-m.hp
      const cue=j.stand.emit(role==='prince'?'rush':'salvo',origin,origin,m,0,16,12,21,0)
      if(role==='princess')cue.flavor='sky'
      if(role==='king')cue.flavor='iron'
      if(++count===targets)break
    }
    if(!count)continue
    const healed=role==='queen'?tend(b,t):0
    const arrived=!previous||previous.town!==t.id||now-previous.until>5*60
    spouse.relief={town:t.id,at:now,until:now+period*60,
      sorties:(previous?.sorties??0)+Number(arrived),damage:(previous?.damage??0)+damage,healed:(previous?.healed??0)+healed}
    if(arrived)j.report({kind:'family',state:'relief',role,name,town:t.id,damage,healed})
    return true
  }
  return false
}
