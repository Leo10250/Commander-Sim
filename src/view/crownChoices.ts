import { graveRole, type Bell, type Grave, type UnlivingView } from '../game/afterlife'
import { crownGoals, riteCooldown, riteHealing, riteTargets, type CrownView } from '../game/eternalCrown'
import type { Frame } from '../game/model'
import { rosterLimit } from '../game/muster'
import { SKILLS } from '../game/skillRules'
import { healAmount, maxHealth } from '../game/vitals'
import { say, t } from '../i18n'
import type { FieldAction } from './fieldActions'
import { townName, traditionName } from './frontierText'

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

const decline=()=>say('Esc · Decide later','Esc · 稍后决定')
const room=(dead:UnlivingView)=>dead.ranks?Math.max(0,dead.ranks.limit-dead.ranks.used):Infinity
export function armyPlaces(dead:UnlivingView){
  const r=dead.ranks
  return r?say('Army ','兵额 ')+r.used+'/'+r.limit:''
}
const needsVote=(f:Frame)=>!!f.partner&&!f.basin?.journey?.realms
function costOfCrown(f:Frame){
  const j=f.basin!.journey!,oath=j.heart?.coronation?.kind
  const before=oath?traditionName(oath):say('Future tradition','立国传统')
  return before+' → '+traditionName('graveKnight')+
    say(' · Permanent. R now restores undead troops. Keep names, ranks and commands. Summons use army slots.',
      ' · 不可逆。R 改为修复亡军。保留姓名、战功和军令，召唤也占兵额。')+
    (needsVote(f)?say(' Both rulers must agree.','须双方同意。'):'')
}

function throneChoice(f:Frame,dead:UnlivingView,mercy:boolean):FieldAction{
  const label=mercy?say('Let the fallen rest','让亡者安息'):say('Accept the Eternal Crown','接受永恒王冠')
  const detail=mercy?say('Keep your tradition. Each rite heals once. No raising the dead.',
    '保留原传统，每次安息仪式治疗一次，放弃召唤亡军。'):
    say('Become the Undying Court. Transform your army and all future recruits.',
      '转为不死王庭，现有部队与今后新兵全部化为亡者。')
  const effect=mercy?say('This bearer renounces summoning for good. Keep your army, towns and workshops.',
    '持冠者永久放弃召唤，保留现有军队、城镇和工坊。'):costOfCrown(f)
  return {label,detail,context:[effect,armyPlaces(dead)].filter(Boolean).join('\n'),confirm:label,
    id:'rite:throne:'+mercy,message:{type:'rite',round:f.round,mercy,expect:'throne'}}
}

function bellChoice(f:Frame,dead:UnlivingView,bell:Bell,free:boolean) {
  const b=f.basin!,town=b.frontier!.towns[bell.town],team=b.teams[0]
  const choose=!!b.journey?.opening&&!b.journey.founding?.undying&&!dead.crown.stage
  const label=free?say('Free the living','解放居民'):choose?say('Bind the dead · Become undead','收服亡者 · 转为不死文明'):say('Bind the dead','收服亡者')
  const realm=b.journey?.realms
  const slots=realm?realm.canRecruit?undefined:0:team.muster?Math.max(0,Math.min(room(dead),rosterLimit(team.era,team.muster)-team.muster.entered)):undefined
  const recruits=slots===undefined?say('Up to 3 recruits if room','有空位可招募最多 3 人'):
    slots===0?say('Roster full · No recruits','队伍已满，无人入队'):
    say(`Recruits +${Math.min(3,slots)}`,`${Math.min(3,slots)} 人入队`)
  const bodies=Math.min(4,room(dead))
  const effect=free?recruits:!bodies?say('Army full · No summons','兵额已满，不会召唤'):
    bodies===1?say('Room for one summoner','仅余 1 席，召唤师驻守'):
    say('Room for 1 summoner and '+(bodies-1)+' fighters','空位可容纳 1 名召唤师和 '+(bodies-1)+' 名亡者')
  const population=town?say(' · Population +',' · 人口 +')+(free?5:1):''
  const school=t(free?'warder':'graveKnight')
  const detail=effect+population+say(' · Train ',' · 可训练')+school
  const place=town?townName(town):say('Black Bell','丧钟')
  const reward=dead.crown.stage?say('Crown +3 souls','王冠 +3 魂'):say('Unlock the Eternal Crown · +3 souls','解锁永恒王冠，+3 魂')
  const cost=free?(choose?say('Keep your tradition. Renounce summoning for good. ','保留原传统，永久放弃召唤。'):'')+
    say('The bell clears nearby unnamed graves.','丧钟持续清除附近无名遗骸。'):
    (choose?costOfCrown(f)+' ':'')+armyPlaces(dead)+
    (bodies?say(' · The summoner guards this bell and raises fallen troops using your cooldown.',' · 召唤师驻守丧钟，自动唤起亡者，与王冠共用冷却。'):'')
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
    say(`Undead allies +${n} · `,`${n} 名亡者参战 · `)+armyPlaces(dead)+(dead.ranks?' → '+(dead.ranks.used+n)+'/'+dead.ranks.limit:''):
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
  const locked=dead.crown.path==='mercy'?'':mercy && stage<4 && targets.some(g=>['dragon','giant'].includes(graveRole(g))) ?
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
  if(dead.crown.path==='sealed'){
    actions.push(throneChoice(f,dead,false),throneChoice(f,dead,true))
    return
  }
  const {stage,cooldown}=dead.crown
  const bell=dead.choice===undefined?undefined:dead.bells.find(q=>q.id===dead.choice)
  if(!bell && (dead.choice!==undefined || !stage || cooldown>f.tick))return
  for(const mercy of [false,true]) {
    if(!mercy&&dead.crown.path==='mercy')continue
    const targets=bell?[]:riteTargets(dead.graves,f.heroes[0],stage,mercy,Infinity,f.basin!.journey!.realms?.captain)
    if(!mercy&&targets.length){
      if(!room(dead))continue
      targets.splice(room(dead))
    }
    if(!bell && !targets.length && stage<4)continue
    const choice=bell?bellChoice(f,dead,bell,mercy):graveChoice(f,dead,targets,mercy)
    const expect=dead.choice??'crown'
    const convert=!!bell&&!mercy&&!!f.basin!.journey!.opening&&!f.basin!.journey!.founding?.undying
    actions.push({...choice,id:'rite:'+expect+':'+mercy,remote:!bell && !targets.length,
      message:{type:'rite',round:f.round,mercy,expect,...(convert?{convert:true}:{}),...(bell?{}:{graves:targets.map(g=>g.id)})}})
  }
}
