import type { Specialist } from '../game/goldrush'
import type { Workshop } from '../game/diaspora'
import type { Frame } from '../game/model'
import { rosterLimit } from '../game/muster'
import type { HireIssue } from '../game/roadRecord'
import { say } from '../i18n'
import { needs } from '../game/wealth'
import { goodName } from './wealthNames'

// Diaspora.enlist can transfer a local guard instead of equipping a new
// body. The workshop still needs its stock on hand to open the offer.
export function workshopFee(f:Frame,q:Workshop){
  const resident=f.basin!.journey!.diaspora?.members.some(k=>k.town===q.town&&k.kind===q.unit&&k.resident?.hp)
  if(resident)return say('Local guard · No cost','本地守卫入队 · 免费')+
    (q.made>=2?say(' · Need 1 in store · ',' · 需备 1 ')+goodName(needs[q.unit]):'')
  return q.made>=2?say('Costs 1 ','消耗 1 ')+goodName(needs[q.unit]):say('No cost','免费')
}

export function specialistSkill(role:Specialist){
  switch(role){
    case 'fireDrake':return say('Flies over walls and sets three fires.','飞越城墙，龙息点燃三片地面。')
    case 'giant':return say('Holds the front line with heavy melee hits.','在前排承伤，近战重击敌人。')
    case 'gunner':return say('Targets raiders and can hit a second enemy.','优先射击突袭兵，子弹可波及第二个目标。')
  }
}

// A camp needs a first-life slot. Workshops can also spend a reserve on
// an eligible replacement. Independent kingdoms use their own roster.
export function hireBlock(f:Frame,workshop=false):HireIssue|undefined{
  const b=f.basin!, r=b.journey!.realms, team=b.teams[0]
  const ranks=b.journey!.afterlife?.ranks
  if(ranks&&ranks.used>=ranks.limit)return 'company'
  if(r)return r.canRecruit?undefined:'company'
  if(workshop&&f.count[0]>=team.cap)return 'company'
  const m=team.muster
  if(m&&m.entered<rosterLimit(team.era,m))return
  if(!workshop)return 'roster'
  if(!f.reserves[0])return 'reserves'
  if(m&&!m.eligible&&m.recoverAt>f.tick)return 'recover'
}

export function hireReason(f:Frame,issue:HireIssue){
  const b=f.basin!, team=b.teams[0], r=b.journey!.realms
  const ranks=b.journey!.afterlife?.ranks
  if(issue==='company'&&ranks?.summoned&&ranks.used>=ranks.limit)
    return say('Army full · '+ranks.summoned+' summoned. Wait for a vacancy.',
      '兵额已满，含召唤亡军 '+ranks.summoned+' 人，等有空位后再来。')
  switch(issue){
    case 'roster':return !b.journey!.founded&&b.journey!.memory?
      say('New recruit slots used. Found a kingdom and advance an era.','新兵名额已用完，建国并进入下一时代后再来。'):team.era<3?
      say('All new recruit slots used. Return next era.','本时代新兵名额已用完，进入下一时代后再来。'):
      say('No new slots left. Use B → Recruit for replacements.','新兵名额已用完，按 B → 募兵可补员。')
    case 'company':return r&&r.population<r.limit?
      say('No slot ready. Wait for a replacement slot.','暂无可用名额，等补员名额恢复后再来。'):
      say('Army full. Return when a slot opens.','部队已满，有空位后再来。')
    case 'reserves':return say('No reserves. Restock before recruiting.','预备兵不足，补充后再来。')
    case 'recover':return say('Replacement slots are recovering. Try again shortly.','补员名额恢复中，稍后再试。')
    case 'space':return say('No clear space. Move troops away from the square.','没有出兵空间，移开广场上的部队再试。')
    case 'supplies':return say('Supplies missing or reserved. Check B → Recruit.','物资不足或已预留，按 B → 募兵查看。')
    case 'training':return say('Town under attack or training changed. Check B → Recruit.','城镇遇袭或兵种已变，按 B → 募兵重新选择。')
    case 'unseen':return say('Find this soldier first. B → Recruit shows where to look.','尚未见过这类专兵。按 B → 募兵查看出没地点。')
    case 'town':return say('Choose a safe town you control.','请选择安全的己方城镇。')
    case 'changed':return say('Training or squad changed. Check B → Recruit.','兵种或接收小队已变，按 B → 募兵重新查看。')
    case 'cooldown':return say('Recruiting is on cooldown. Check B → Recruit.','招募冷却中，按 B → 募兵查看剩余时间。')
    case 'camp':return say('Camp offer changed. Approach on foot and check again.','矿场选项已变，步行靠近后重新查看。')
  }
}
