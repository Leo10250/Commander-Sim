import { flagRequirement, type FlagRequirement } from '../game/flagRules'
import type { FrontierTown } from '../game/frontier'
import { PLEDGE_RADIUS } from '../game/journey'
import { SITE_RADIUS } from '../game/map'
import { dist2, type Frame } from '../game/model'
import { visibility } from '../game/vision'
import { CLAIM_RADIUS } from '../game/wilderness'
import { say } from '../i18n'
import { join } from './insight'
import { townName } from './frontierText'
import { siegeInteraction } from './siegeTargets'
import { relations } from './citySigns'
import { independentCity } from '../game/cityStates'

type Readout = { title:string; note:string; radius:number }

export function requirementText(rule:FlagRequirement) {
  switch(rule){
    case 'commander':return say('No ground troops · Commander must hold the ring','无地面兵，统帅须亲自守圈')
    case 'locked':return say('Found a kingdom first · P for steps','先建国再占领 · 按 P 查看步骤')
    case 'pledge':return say('Earn a pledge · Commander presses F','赢得效忠后，统帅到场按 F')
    case 'claim':return say('Commander claims a clear square with F','清理广场，统帅到场按 F 占领')
    case 'transfer':return say('Drive defenders away · Commander presses F','击退守军，统帅到场按 F 夺取')
    case 'peace':return say('At peace · Cannot capture','和平共处，无法夺取')
  }
}

// A detached company can send its own status to the map. Never reuse
// another flag's guards, a partner's troop count or a remembered sighting.
export function captureReadout(f:Frame, target:FrontierTown | number, map=false):Readout|undefined {
  const v=f.basin!, j=v.journey
  if(!j)return
  const id=typeof target==='number'?target:target.site
  const town=typeof target==='number'?v.frontier?.towns.find(t=>t.site===id):target
  const site=id>=0?v.sites[id]:undefined, at=town??site
  const h=f.heroes[0]
  if(!at || (!map && (!h.hp || dist2(h,at)>=268**2)) || visibility(f,0,at)!==2)return
  const local=j.localFlag
  const matches=(q:NonNullable<typeof local>)=>town?q.town===town.id:q.site===id
  const flag=local && matches(local)?local:j.companyFlags?.find(matches)
  const wild=town && !site?v.wilderness?.[town.wild]:undefined
  if(!site&&!wild)return
  const owner=(site??wild)!.owner, realms=j.realms
  if(owner===-1&&independentCity(town)){
    // Trading or paying a claim is not a pledge. Capture starts only
    // once this particular realm is at war with the city.
    if(relations(town,j)?.state!=='war')return
    const guards=town.city.guards
    const hold=say('Commander or ground troops · Hold 4s','统帅或地面兵守旗 4 秒')
    const theirs=flag?.claimant!==undefined&&flag.claimant!==(realms?.captain??0)
    const progress=Math.min(99,Math.round((wild?.progress??0)*100))
    const title=guards?say('Defeat guards ×','击败守军 ×')+guards:
      (theirs?say('Other player ','对方占领 '):say('Capture ','占领 '))+progress+'%'
    const note=flag?.pressure?.disputed?say('Rival in ring','对方也在争夺'):hold
    return {title,note,radius:CLAIM_RADIUS}
  }
  const rule=flagRequirement(v,target)
  if(owner===0 && !rule)return
  const occupation=town?.city&&town.orcs?say('Orc occupation','兽人占领'):''
  const guards=flag?.guards??wild?.guards??0
  const guarded=guards>0 || !!site?.guarded
  const clear=guards?say('Defeat guards ×','击败守军 ×')+guards:
    site?.name==='keep' && v.event?.name==='giants' && v.event.active?say('Defeat the blockading giants','击败封锁要塞的巨人'):
    guarded?say('Defeat guards','清除守卫'):say('Clear the square','清理广场')
  const radius=site?SITE_RADIUS:CLAIM_RADIUS
  if(rule==='peace')return {title:say('Ally','盟友'),note:requirementText(rule),radius:0}
  if(j.afterlife?.bells.some(b=>b.state==='black' && dist2(b,at)<4))
    return {title:say('Undead','亡者占领'),note:say('Clear the dead · F at the bell','清除亡者 · 黑钟旁按 F'),radius:0}
  if(rule==='locked')
    return {title:say('Locked','尚未解锁'),note:join(guarded&&clear,requirementText(rule)),radius:0}

  // Pledges and player-to-player transfers have no timer or troop quota.
  // The host checks whether the F action is actually available.
  if(town && rule) {
    const other=rule==='transfer'
    const here=h.hp>0 && dist2(h,town)<=PLEDGE_RADIUS**2
    const ready=j.ready && j.town===town.id
    const title=join(occupation,say('Commander ','统帅 ')+Number(here)+'/1')
    const escort=town.culture==='orchard' && v.frontier!.wagons.some(w=>w.from===town.id && w.escort &&
      !w.escort.road && !w.escort.saved && !w.escort.lost)
    const note=ready?other?say('F · Capture','F 夺取'):occupation?say('F · Reclaim','F 收复'):
      realms?say('F · Claim','F 占领'):say('F · Accept pledge','F 接受效忠'):
      other && guards?say('Drive defenders away ×','击退附近守军 ×')+guards:
      guarded?clear:
      flag?.unsafe?say('Drive hostiles away from the flag','击退旗帜周围的敌人'):
      !flag?requirementText(rule):
      !realms && !j.offers.includes(town.id)?escort?say('Save the wagon','救援马车'):town.culture==='forge'?say('Defend here or bring the crown','协助守城或带来王冠'):say('Earn a pledge · Help defend','协助守城，赢得效忠'):
      j.walking?.aboard || j.dragon.mounted || j.harvest?.flight!==undefined?say('Dismount at the flag','在旗旁落地'):
      h.slot>=0 || h.back?say('Return as commander','等待统帅归队'):
      !here?say('Approach the flag · F','靠近旗帜按 F'):clear
    return {title,note,radius:PLEDGE_RADIUS}
  }

  const pulse=flag?.pressure
  // Once conquered, a city follows ordinary settlement rules. The
  // occupation report can arrive before any company reaches the square.
  if(!pulse&&occupation)return {title:occupation,note:guarded?clear:say('Clear the square · Hold for 2s','清场后守旗 2 秒'),radius}
  if(!pulse)return
  const {here,need,enemy,resisted,commander,disputed}=pulse
  const seat=realms?.captain??0
  const label=commander?say('Commander ','统帅 '):site?say('Ground ','地面兵 '):say('In ring ','圈内己方 ')
  const side=site?site.raising:wild!.claim
  const captain=flag?.claimant
  const theirs=side===0 && captain!==undefined && captain!==seat
  const progress=side<0?0:Math.min(99,Math.round((site??wild)!.progress*100))
  const title=(side===1?say('Enemy ','敌方占领 '):theirs?say('Other player ','对方占领 '):say('Capture ','占领 '))+progress+'%'
  const short=need-here
  const action=guarded?clear:resisted?say('Drive off ×','击退守军 ×')+enemy:
    disputed?say('Rival in ring','对方也在争夺'):theirs?say('Other player claiming','对方正在占领'):
    short>0?site&&!commander?say('Bring '+short+' more','还差 '+short+' 人'):say('Enter ring','进入圈内'):
    say('Hold the ring','守住占领圈')
  // A surplus is not an army-cap violation. Make the minimum explicit
  // when a large column pours onto a flag that only needs a few troops.
  const count=label+here+(here>need?say(' (min '+need+')','（至少 '+need+'）'):'/'+need)
  const note=join(count,enemy>0&&!resisted&&!guarded&&!disputed&&!theirs&&say('Guards ','守军 ')+enemy,action)
  return {title:join(occupation,title),note,radius}
}

// The same flag can require a personal pledge, an automatic military
// occupation, or no action at all. Read the acting captain's live flag
// instead of a route's last objective, even when the player has pressed F.
export function captureInteraction(f:Frame) {
  const v=f.basin,j=v?.journey,flag=j?.localFlag
  if(!v||!j||f.heroes[0].back)return
  if(!flag)return siegeInteraction(f)
  const town=flag.town===undefined?undefined:v.frontier?.towns[flag.town]
  if(town&&j.ready&&j.town===town.id)return
  const target=town??flag.site
  const status=captureReadout(f,target)
  if(!status)return siegeInteraction(f)
  const name=town?townName(town):say('Flag','旗帜')
  const manual=flagRequirement(v,target)
  const automatic=!manual&&status.radius>0
  const guide=automatic?say('Automatic capture · no F needed','自动占领，无需按 F'):undefined
  return join(name,guide,status.title,status.note)
}
