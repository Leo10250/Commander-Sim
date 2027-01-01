import { graveRole, type Bell, type Grave, type UnlivingView } from '../game/afterlife'
import { crownGoals, riteCooldown, riteHealing, riteTargets, type CrownView } from '../game/eternalCrown'
import type { Frame } from '../game/model'
import { rosterLimit } from '../game/muster'
import { SKILLS } from '../game/skillRules'
import { healAmount, maxHealth } from '../game/vitals'
import { say, t } from '../i18n'
import type { FieldAction } from './fieldActions'
import { townName } from './frontierText'

export const hornUse=()=>say(`R · Troops attack faster for ${SKILLS.hornDuration}s`,
  `按 R 提高部队攻速，持续 ${SKILLS.hornDuration} 秒`)

export function hornOffer(charge:number) {
  return {
    detail:Math.floor(charge)+'% → 100% · '+hornUse(),
    context:say('One refill here. The graves remain for the Eternal Crown.','此处只能补充一次。遗骸保留，可供永恒王冠使用。'),
  }
}

export function crownProgress(c:CrownView) {
  const n=c.raised+c.freed
  const goal=!c.stage || c.stage===5 || c.stage===4 && n>=crownGoals[4]?'':'/'+crownGoals[c.stage]
  return n+goal+say(!goal && n===1?' soul':' souls',' 魂')
}

const decline=()=>say('Esc to leave','Esc 离开')

function bellChoice(f:Frame,dead:UnlivingView,bell:Bell,free:boolean) {
  const b=f.basin!,town=b.frontier!.towns[bell.town],team=b.teams[0]
  const label=free?say('Free the living','解放居民'):say('Bind the dead','收服亡者')
  const realm=b.journey?.realms
  const slots=realm?realm.canRecruit?undefined:0:team.muster?Math.max(0,rosterLimit(team.era,team.muster)-team.muster.entered):undefined
  const recruits=slots===undefined?say('Up to 3 recruits if room','有空位可招募最多 3 人'):
    slots===0?say('Roster full · No recruits','队伍已满，无人入队'):
    say(`Recruits +${Math.min(3,slots)}`,`${Math.min(3,slots)} 人入队`)
  const effect=free?recruits:say('3 undead + a summoner who raises more','3 名亡者参战，1 名召唤师自动唤起亡者')
  const population=town?say(' · Population +',' · 人口 +')+(free?5:1):''
  const school=t(free?'warder':'graveKnight')
  const detail=effect+population+say(' · Train ',' · 可训练')+school
  const place=town?townName(town):say('Black Bell','丧钟')
  const reward=dead.crown.stage?say('Crown +3 souls','王冠 +3 魂'):say('Unlock the Eternal Crown · +3 souls','解锁永恒王冠，+3 魂')
  const cost=free?say('The bell keeps clearing nearby unnamed graves. No summoner.','丧钟会持续清除附近无名遗骸，不招来召唤师。'):
    say('Undead take no slots. The summoner stays at the bell.','亡军不占名额，召唤师驻守丧钟。')+
      (b.journey?.opening?say(' Shares the Crown cooldown.','召唤与王冠共用冷却。'):'')
  return {label,detail,confirm:label,context:say('Retake ','收复')+place+' · '+reward+'\n'+cost+
    ' '+decline()}
}

function graveChoice(f:Frame,dead:UnlivingView,targets:Grave[],mercy:boolean) {
  const {stage}=dead.crown,n=targets.length,h=f.heroes[0]
  const label=n ? (mercy?say('Release souls and heal once','安息并治疗一次'):say('Raise the fallen','唤起亡者')) :
    (mercy?say('Sanctify the ground','净化大地'):say('Raise a bone wall','升起骨墙'))
  const wall=say('Bone wall ahead · 4s','前方升起骨墙 4 秒')
  const heal=riteHealing(n)
  const gain=Math.min(Math.max(0,maxHealth(h)-h.hp),healAmount(h,heal.hero))
  const aid=gain?say(`You recover ${gain} HP`,`自身恢复 ${gain} 点生命`):say('You are at full HP','自身已满血')
  const detail=n ? mercy?aid+say(`. Nearby soldiers recover up to ${heal.troop} HP each, undead up to ${heal.undead}.`,
      `。附近士兵每人最多恢复 ${heal.troop} 点生命，亡军最多恢复 ${heal.undead} 点。`)+(stage>=2?say(' Grants a ward.','附带结界。'):''):
    say(`Undead allies +${n} · Follow orders without using army slots`,`${n} 名亡者参战 · 听从军令，不占名额`):
    wall+(mercy?say(' · Ward · Hits enemy undead',' · 结界 · 打击敌方亡军'):'')
  const cooldown=Math.round(riteCooldown(stage)/60*10)/10
  const effects=[]
  if(n){
    effects.push(say(`Uses ${n} grave${n===1?'':'s'} · +${n} soul${n===1?'':'s'}`,`消耗 ${n} 具遗骸，+${n} 魂`))
    if(stage>=4)effects.push(wall)
    if(mercy && stage>=3)effects.push(say('Hits enemy undead','打击敌方亡军'))
  }
  effects.push(say(`Shared cooldown ${cooldown}s`,`共用冷却 ${cooldown} 秒`))
  const names=targets.filter(g=>g.name).map(g=>g.name)
  const locked=mercy && stage<4 && targets.some(g=>['dragon','giant'].includes(graveRole(g))) ?
    say('Rank IV to raise beasts. ','王冠 IV 阶可唤起巨兽。'):
    mercy && names.length && stage<3?say('Rank III to raise named troops. ','王冠 III 阶可唤起有名战士。'):''
  const cost=!n?'':mercy?say('Released souls cannot be raised. ','安息后无法再唤起。'):
    say('Raised souls cannot be used for healing. ','唤起后无法再用这些遗骸治疗。')
  const context=effects.join(' · ')+'\n'+(names.length?names.join(say(', ','、'))+' · ':'')+locked+cost+decline()
  return {label,detail,context,confirm:label}
}

export function rites(f:Frame,actions:FieldAction[]) {
  const dead=f.basin!.journey!.afterlife
  if(!dead)return
  const {stage,cooldown}=dead.crown
  const bell=dead.choice===undefined?undefined:dead.bells.find(q=>q.id===dead.choice)
  if(!bell && (dead.choice!==undefined || !stage || cooldown>f.tick))return
  for(const mercy of [false,true]) {
    const targets=bell?[]:riteTargets(dead.graves,f.heroes[0],stage,mercy)
    if(!bell && !targets.length && stage<4)continue
    const choice=bell?bellChoice(f,dead,bell,mercy):graveChoice(f,dead,targets,mercy)
    const expect=dead.choice??'crown'
    actions.push({...choice,id:'rite:'+expect+':'+mercy,remote:!bell && !targets.length,
      message:{type:'rite',round:f.round,mercy,expect,...(bell?{}:{graves:targets.map(g=>g.id)})}})
  }
}
