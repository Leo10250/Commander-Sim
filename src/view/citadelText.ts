import { dist2 } from '../game/model'
import type { CitadelEvent, WalkingView } from '../game/walkingRealm'
import { say, t } from '../i18n'
import { icon } from './icons'
import { company } from './standards'

type Style = WalkingView['culture']
export const song=(c:Style)=>({
  stone:say('Avalanche','落石雨'),orchard:say('Sanctuary','庇护'),forge:say('Reforge','重铸'),
  machine:say('Crossfire','齐射'),orc:say('Quake','地裂'),raider:say('Raid','劫掠'),
  dragon:say('Inferno','火海'),spirit:say('Awaken','唤魂')
})[c]

export function tradition(c:Style,opening:boolean){
  return {
    stone:say('Each crew member drops a boulder on the enemy.','每名守军向敌人投下一块巨石。'),
    orchard:say('Heal the crew and shield nearby allies.','治疗守军，庇护附近的友军。'),
    forge:say('Repair the city and rebuild both arms in battle.','在战场上修复城体，重铸双臂。'),
    raider:say('Launch nearby soldiers into a fan of falling rocks.','将身边的士兵投向前方，与扇形石雨一起落地。'),
    machine:say('Lock onto nearby enemies for a triple volley.','锁定附近敌人，连续齐射三轮。'),
    orc:say('Send three quakes rolling forward.','朝前方连续掀起三道地震。'),
    dragon:say('Scorch a widening path ahead with dragonfire.','向前喷吐龙焰，烧出一条渐宽的火路。'),
    spirit:opening?say('Embrace the Eternal Crown to raise nearby dead. Uses army space and shares the Crown’s cooldown.','接受永恒王冠后可唤起附近亡者。占用兵额，与王冠共用冷却。'):
      say('Raise a warband from the graves around you.','从身边的坟墓中唤起一支战团。')
  }[c]
}

export const citadelTitle=(v:WalkingView,rival=false)=>!v.hp?say('Fallen Walking Citadel','倒下的行走巨城'):
  rival?say('Rival’s Walking Citadel','敌国的行走巨城'):
  v.partnerOwned?say('Partner’s Walking Citadel','队友的行走巨城'):
  v.ally?say('Allied Walking Citadel','友军 · 行走巨城'):say('Hostile Walking Citadel','敌方 · 行走巨城')

export function citadelDuty(v:WalkingView,board='F',rival=false){
  if(!v.hp)return say('Fallen','已倒下')
  if(rival)return v.partnerAboard?say('Rival at the helm','敌对玩家在掌舵'):say('Rival kingdom','敌对王国')
  if(!v.ally)return v.knee?say(`Kneeling · ${board} to free and board`,`已跪地 · 按 ${board} 解放并登城`):
    say('Break an ankle chain to free it','击碎脚镣，解放巨城')
  const q=v.families
  if(q?.waiting)return say(`Boarding families · ${q.waiting} waiting`,`接应居民 · 还有 ${q.waiting} 人等候`)
  if(v.partnerAboard)return say('Partner at the helm','队友在掌舵')+(q?' · '+say(`${q.load} passengers`,`${q.load} 名乘客`):'')
  if(v.aboard)return q?say(`You steer · ${q.load} passengers`,`你在掌舵 · ${q.load} 名乘客`):
    say('You steer','你在掌舵')+' · '+(v.crew.some(p=>p.hp)?'R '+song(v.culture):say('No crew','无守军'))
  if(v.roaming)return q||v.trail&&dist2(v,v.trail)>78**2?say('Rescuing families','正在救援居民'):say('Rescue patrol','巡行救援')
  const leader=v.captain??(v.squad?company(v.squad):v.partnerOwned?say('your partner','队友'):say('you','你'))
  return say('Following ','跟随')+leader+(q?' · '+say(`${q.load} passengers`,`${q.load} 名乘客`):'')
}

export function citadelNotice(e:CitadelEvent,town:string,partnerOwned=false){
  const art=icon('create')
  switch(e.state){
    case 'freed':
    case 'boarded':return partnerOwned?{
      art,title:e.state==='freed'?say('Your partner freed the Walking Citadel','队友解放了行走巨城'):say('Your partner boarded the Walking Citadel','队友登上了行走巨城'),
      detail:e.aboard?say('Your partner is at the helm.','队友正在掌舵。'):say('The citadel follows your partner.','巨城跟随队友。')
    }:{
      art, tone:e.state==='freed'?'gold' as const:undefined,
      title:e.state==='freed'?say('Walking Citadel freed','行走巨城获救'):say('Aboard the Walking Citadel','已登上行走巨城'),
      detail:e.aboard?say('You steer · J attack · Q stomp · F orders','你在掌舵 · J 攻击 · Q 践踏 · F 指令'):
        say('It follows you. Press F nearby to board or send a rescue patrol.','巨城跟随你。靠近后按 F 登城或派出救援队。'),
      extra:e.crew?say('Horn aboard · R ','登城号角 · R ')+song(e.culture):say('Visit an allied town to recruit crew.','前往友军城镇补充守军。')
    }
    case 'left':return {art,
      title:partnerOwned?say('Your partner left the Walking Citadel','队友离开了行走巨城'):say('Left the Walking Citadel','已离开行走巨城'),
      detail:partnerOwned?say('It follows your partner or their squad.','巨城跟随队友或其小队。'):
        say('It follows you or a squad you dispatch nearby.','巨城跟随你或在附近派出的小队。')}
    case 'patrol':return {art,title:say('Citadel · Rescue patrol','巨城 · 巡行救援'),
      detail:partnerOwned?say('Your partner sent the citadel to rescue families.','队友已派巨城救援居民。'):
        say('It ferries families to safety. Use F nearby or Tab to recall it from afar.','自动护送居民到安全城镇。靠近按 F 或远程按 Tab 召回。')}
    case 'recalled':return {art,title:say('Walking Citadel recalled','已召回行走巨城'),
      detail:partnerOwned?say('It returns to your partner with everyone aboard.','巨城携所有乘客返回队友身边。'):
        say('It returns with everyone aboard.','巨城带着所有乘客归队。')}
    case 'crew':return {art:icon('horn'),
      title:(partnerOwned?say('Partner’s citadel · ','队友的巨城 · '):say('Citadel horn · R ','巨城号角 · R '))+song(e.culture),
      detail:town+' · '+t(e.role)+say(' joined the crew','加入巨城守军')+' · '+e.crew+'/7',
      extra:partnerOwned?undefined:say('While aboard · ','登城后 · ')+tradition(e.culture,true)}
    case 'saved':return {art,title:say(`Citadel · ${e.people} rescued`,`巨城 · 救下 ${e.people} 人`),
      detail:partnerOwned?say(`The refuge in ${town} heals your partner and repairs the citadel.`,`${town}的庇护所可为队友疗伤并修复巨城。`):
        say(`The refuge in ${town} heals you and repairs the citadel.`,`${town}的庇护所可为你疗伤并修复巨城。`)}
    case 'fallen':return {art,tone:'danger' as const,title:say('The Walking Citadel fell','行走巨城倒下了'),
      detail:e.rescued?say(`${e.rescued} people found new homes along its road.`,`沿途已有 ${e.rescued} 人因它安家。`):
        e.ally?say('The citadel can no longer fight or rescue families.','失去巨城，无法再出战或救援居民。'):
          say('The chains outlasted the city.','锁链尚存，巨城已倒。')}
  }
}
