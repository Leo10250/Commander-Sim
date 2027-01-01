import { say } from '../i18n'
import { dist2, type Frame } from '../game/model'
import { PASS_REACH, type PassOrder } from '../game/mountainPass'
import type { FieldAction } from './fieldActions'
import { townName } from './frontierText'
import { roadStatus } from './mountainRoadText'

// Reuse the local F menu. No modal state is replicated to the other hero.
export function gateActions(f:Frame):FieldAction[]{
  const j=f.basin!.journey!,s=j.pass!,h=f.heroes[0],towns=f.basin!.frontier!.towns
  const gate=dist2(h,s.gate)<=PASS_REACH**2
  const action=(order:PassOrder,label:string,detail:string):FieldAction=>({
    id:'pass',label,detail,message:{type:'pass',order,round:f.round}
  })
  if(!s.forge){
    if(!gate||s.defense)return []
    if(!s.log)return [{
      ...action('defend',say('Defend Frosthaven','保卫霜港村'),say('Two waves at the gate','在山门抵御两波进攻')),
      context:say('Defeat the Forgemaster to build an ancient forge. Both armies can help.',
        '击败铸造大师即可建造远古锻炉。两支军队均可参战。'),
      confirm:say('Light the beacon','点燃烽火')
    }]
    return j.pledged.filter(id=>!towns[id].orcs).map(id=>({
      ...action({forge:id},say('Forge · ','锻炉 · ')+townName(towns[id]),say('Train armored infantry here','在此训练重甲步兵')),
      context:say('Choose one permanent home for the ancient forge.','远古锻炉只能建造一次。'),
      confirm:say('Build here','在此建造')
    }))
  }
  const road=s.road,t=towns[s.forge.town]
  if(!road||!j.pledged.includes(t.id)||t.orcs||!gate&&dist2(h,s.forge)>=145**2)return []
  const choices:FieldAction[]=[]
  if(!road.guest&&(road.phase==='waiting'||road.phase==='rest')){
    if(road.phase==='waiting')choices.push(action('trade',say('Open the Sunsteel route','开通日钢商路'),say('Goods only','只运货物')))
    for(const [order,name] of [['runa','Runa'],['ivar','Ivar']] as const)
      if(road.reserved!==name&&!towns.some(q=>q.life?.residents.some(p=>p.name===name)))
        choices.push(action(order,say('Invite ','邀请')+name,say('Settle in ','定居于')+townName(t)))
  }
  if(!t.danger)choices.push(action(gate?'toForge':'toGate',
    gate?say('Travel to the forge','前往锻炉'):say('Travel to the pass','前往山隘'),
    say('Your hero only','仅自己前往')+' · '+roadStatus(road)))
  return choices
}
