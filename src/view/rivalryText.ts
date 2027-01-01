import { outmatched, raidSites } from '../game/captainRaid'
import { onRoad, type IronConvoy } from '../game/ironConvoy'
import type { Frame } from '../game/model'
import type { RivalView } from '../game/rivalEconomy'
import type { Encounter, Lesson } from '../game/rivalry'
import { say } from '../i18n'
import { townName } from './frontierText'
import { duration } from './memoryText'

export const guardPlan=(lesson:Lesson)=>lesson==='picket'?
  say('Guarding the old bend','驻守旧弯道'):say('Riding with the wagon','随车护送')

export const recordedPlan=(e:Encounter)=>e.unseen?say('Guard not sighted','未目击守军'):
  e.prior?say('Old bend','旧弯道'):e.lesson?guardPlan(e.lesson):say('Rode to the rescue','遇袭后增援')

export const canRetryDownstream=(r:RivalView,c:IronConvoy)=>onRoad(c)&&!!r.raider&&!r.raider.reason&&
  !outmatched(r.raider.available,c.guards)&&!!raidSites(r,c)?.downstream

export function encounterResult(h:Encounter){
  if(h.result==='fell')return say(h.name+' fell in battle',h.name+' 战死')
  if(h.result==='repelled')return say(h.raider+' failed to take the wagon',h.raider+' 未能夺下铁料车')
  return say(h.raider+' seized the wagon',h.raider+' 截获铁料车')
}

// The forecast comes from the encounters the player knows about. Even
// with a strong pattern, only a scout can confirm today's deployment.
export function officerBrief(f:Frame,r:RivalView,c?:IronConvoy){
  const state=r.initiative,history=state?.rivalries
  if(!history?.length)return
  const completed=c&&history.findLast(h=>h.wagon===c.id)
  const forecast=c&&!completed?raidSites(r,c):undefined
  const last=completed??(forecast?history.findLast(h=>h.name===forecast.name&&h.town===c!.from&&h.to===c!.to):history.at(-1))
  if(!last)return
  const town=townName(f.basin!.frontier!.towns[last.town])
  const {name,raider}=last
  if(!forecast||!c){
    if(c&&completed?.result==='repelled'){
      const retry=r.raid?.wagon===c.id
      const tip=retry?say('A second attempt is underway.','正再次设伏。'):
        canRetryDownstream(r,c)?say('The wagon is still moving. Try downstream.','车队尚在路上，可以在下游再试一次。'):
        c.state==='captured'?say('The wagon was later seized.','随后成功截获了这辆车。'):undefined
      return {last,town,why:say(raider+'’s first attempt failed.',raider+' 首次伏击未果。'),
        label:say('First attempt','首次伏击'),move:recordedPlan(last),tip,seen:false}
    }
    const tip=last.result==='seized'&&(last.lesson==='picket'||last.unseen)?
      say('Watch for a closer escort next time.','下次当心队长随车护送。'):
      last.lesson==='picket'&&last.result==='repelled'?say('Next time, try a different bend.','下次不妨换个地方设伏。'):undefined
    return {last,town,why:encounterResult(last),label:say('Last encounter','上次交锋'),
      move:recordedPlan(last),tip,seen:false}
  }
  const sight=state?.active.find(a=>a.side===1&&a.wagon===c.id&&a.name===name&&a.seen!==undefined)
  const age=sight?.seen===undefined?0:Math.max(0,f.tick-sight.seen)
  const picket=(sight?.lesson??forecast.lesson)==='picket'
  const why=forecast.lesson==='picket'?
    say(raider+' seized two wagons at the same bend.',raider+' 曾在同一处弯道截获两辆铁料车。'):
    last.lesson==='picket'&&last.result==='seized'?
    say(raider+' took a wagon despite the guard at the bend.',raider+' 突破弯道防守，夺下铁料车。'):encounterResult(last)
  const label=sight?.lesson?(sight.missing||age>=60?say('Seen '+duration(age/60)+' ago',duration(age/60)+'前目击'):say('Scouts confirm','侦察确认')):
    say('Likely move','推测行动')
  const move=sight?.lesson?guardPlan(sight.lesson):picket?
    say('Ride ahead to guard the old bend','提前布防旧弯道'):say('Stay with the wagon','贴身护送铁料车')
  const tip=r.raid?.wagon===c.id||r.raider?.reason?undefined:picket&&forecast.downstream?
    say('Strike downstream to slip past the watch.','在下游设伏，有机会绕开守军。'):
    say('Draw the guard away before the ambush.','先引开守军，再发动伏击。')
  return {last,town,why,label,move,tip,seen:!!sight?.lesson}
}
