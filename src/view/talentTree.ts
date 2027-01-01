import type { Frame } from '../game/model'
import { ADVENTURE_RANKS, strikePower } from '../game/skillRules'
import { branches, canLearn, killsPerDeed, levelPower, pointsLeft, talentRank } from '../game/talents'
import { say } from '../i18n'
import { sigil } from './icons'
import { deedCount, rankLabel } from './combatCard'

const paths = () => ({
  blade: {
    name:say('Blade','强攻'), color:'#ffaa87',
    steps:[
      [say('Edge','锋芒'),say('Attack +25%','普攻威力 +25%')],
      [say('Flurry','连斩'),say('Recovery −22%','普攻后摇 −22%')],
      [say('Reach','延伸'),say('Reach +20%','攻击距离 +20%')],
      [say('Cleave','破军'),say('Heavy +60%','蓄力威力 +60%')],
    ],
  },
  guard: {
    name:say('Guard','坚守'), color:'#91d1ff',
    steps:[
      [say('Mail','铁壁'),say('Damage in −18%','受伤 −18%')],
      [say('Rebuke','盾击'),say('Q ×2 · CD −40%','Q 威力翻倍\n冷却 −40%')],
      [say('Resolve','回春'),say('Parry heals 10%','招架回血 10%')],
      [say('Last stand','背水'),say('Half damage at ≤40% HP','生命 ≤40% 时\n减伤增至 50%')],
    ],
  },
  wind: {
    name:say('Wind','疾行'), color:'#75e1c5',
    steps:[
      [say('Sprint','轻足'),say('Speed +18%','移速 +18%')],
      [say('Stride','游身'),say('Dash costs 15','冲刺只需 15 体力')],
      [say('Slipstream','追风'),say('Dash CD −30%\nE CD −45%','冲刺冷却 −30%\nE 冷却 −45%')],
      [say('Tempest','风暴'),say('Dash area +50%\nHit +60%','冲刺范围 +50%\n威力 +60%')],
    ],
  },
  banner: {
    name:say('Banner','统御'), color:'#ffda85',
    steps:[
      [say('Fervor','振奋'),say('R charge 7 → 11','号角蓄力 7 → 11')],
      [say('Renew','振作'),say('R heals you 20%','吹号回血 20%')],
      [say('Relief','援护'),say('R heals troops +24','吹号为友军\n额外恢复 24')],
      [say('War cry','战歌'),say('R CD −40%\nAttack +50% in R','R 冷却 −40%\n期间攻击 +50%')],
    ],
  },
})

const badge = { blade:'attack', guard:'block', wind:'dash', banner:'horn' } as const

// Each card is the next real step on that path. The full tree and quick
// choice use the same step names, costs and compare-and-set command.
export function talentChoices(f:Frame) {
  const h=f.heroes[0], details=paths(), left=pointsLeft(h)
  return `<div class="pick-status" role="status">
    <b>${say(left===1?'1 point':left+' points','技能点 '+left)}</b>
    <span>${say('Each choice is permanent.','选定后无法撤销。')}</span>
  </div>
  <div class="pick-paths">${branches.map(branch=>{
    const path=details[branch], depth=talentRank(h,branch)
    const step=path.steps[depth]
    const from=h.talents??0
    const enabled=step && canLearn(h,{type:'talent',round:f.round,branch,from})
    return `<button type="button" style="--path:${path.color}" ${enabled?'class="learnable"':'disabled'}
      data-kit="learn-${branch}-${from}-${depth}">
      <span>${sigil(badge[branch])}${path.name}</span>
      <b>${step?.[0]??say('Complete','已学满')}</b>
      <small>${step?.[1]??''}</small>
    </button>`
  }).join('')}</div>
  <button type="button" class="view-tree" data-kit="talents">${say('View skill tree','查看技能树')} <kbd>U</kbd></button>`
}

export function talentTree(f:Frame) {
  const h=f.heroes[0], team=f.basin!.teams[0], rank=team.mastery
  const left=pointsLeft(h), details=paths()
  const hit=(move:'light'|'heavy')=>strikePower({...h,kind:undefined,back:0,buff:0,weapon:team.plan.weapon},move,team,Infinity,true)
  const note=h.back||!h.hp?say('Wait for your return.','英雄回归后可学习。'):
    say('Choose one per point. Permanent.','每点学一招，选定后无法撤销。')
  return `<h3>${rankLabel(rank)} / ${ADVENTURE_RANKS.length+1}<small>${deedCount(team)}</small></h3>
    <div class="tree-stats">${say('Weapon','武器')} +${rank*levelPower}% · ${say('Tap','轻击')} ${hit('light')} · ${say('Hold','蓄力')} ${hit('heavy')}</div>
    <div class="tree-hint"><b role="status">${say('Points','技能点')} ${left}</b> · ${note}</div>
    <div class="tree-paths">${branches.map(branch=>{
      const depth=talentRank(h,branch), path=details[branch]
      const order={type:'talent' as const,round:f.round,branch,from:h.talents??0}
      return `<section style="--path:${path.color}"><strong>${path.name} · ${depth}/4</strong>${path.steps.map(([name,bonus],index)=>{
        const done=index<depth, ready=index===depth&&canLearn(h,order)
        const state=done?say('Learned','已学'):ready?say('Learn','学习'):say('Locked','未解锁')
        return `<button type="button" data-kit="learn-${branch}-${order.from}-${index}" ${ready?'':'disabled'}
          aria-label="${state} · ${path.name} · ${name} · ${bonus}" class="${done?'learned':ready?'learnable':'locked'}">
          <b>${done?'✓ ':ready?'＋ ':''}${name}</b><small>${bonus}</small></button>`
      }).join('')}</section>`
    }).join('')}</div>
    ${ADVENTURE_RANKS[rank]?'<small>'+say('Deeds from quests, rescue, loot, towns and combat','任务、救援、开箱、收城或战斗可获功绩')+
      ' · '+say('Defeats','击败敌人')+' '+((h.battleMarks??0)%killsPerDeed)+'/'+killsPerDeed+'</small>':''}`
}
