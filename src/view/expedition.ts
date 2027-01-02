import { captureReadout, requirementText } from './capture'
import { visibility } from '../game/vision'
import type { BasinView, Dispatch, Site, TeamView } from '../game/content'
import { activity, resumeAt } from '../game/activity'
import { CAMPS, MID, dist2, homeBank, type Frame, type Side } from '../game/model'
import { keyVillage, town } from '../game/map'
import { rescuedBy, riderLimit } from '../game/expedition'
import { previewOrder, type TacticalPreview } from '../tactics'
import { join, pct, say, siteName, thresholdText } from './insight'
import { detail, t } from '../i18n'
import { otherRuler, siteProduction } from './siteYield'

export const isLead = (p?: Site) => !!p && !town(p) && p.name !== 'ferry'
export function leads(v: BasinView, s: Side) {
  const rank = (site: Site) => Number(site.name !== 'wagon') * 2 + Number(site.x < MID.x !== (homeBank(s) === 0))
  // The two public pairs stay in the same order after a capture.
  return v.sites
    .flatMap((site, i) => (isLead(site) && ((v.teams[s].surveyed??0)&(1<<i)) ? [i] : []))
    .sort((i, j) => rank(v.sites[i]) - rank(v.sites[j]))
}
export const fieldName = (v: BasinView, i: number) => {
  if (!isLead(v.sites[i])) return siteName(v, i)
  return (v.sites[i].x < MID.x ? say('West ', '西岸') : say('East ', '东岸')) + siteName(v, i)
}
export function ownerText(f: Frame, s: Side, i: number) {
  const v = f.basin!, site = v.sites[i]
  if (v.journey && visibility(f, s, site) !== 2) return say('Last seen', '上次探查')
  if (otherRuler(v, i)) return say('Other kingdom', '另一王国')
  return site.owner === s ? say('Ours', '我方') : site.owner < 0 ? say('Neutral', '中立') : say('Enemy', '敌方')
}
const veteran = (id?: number) => (id === undefined ? '' : t('veteran') + ' №' + id)
const clock = (tick: number) =>
  Math.floor(tick / 3600) + ':' + String(Math.floor(tick / 60) % 60).padStart(2, '0')

export function localActivity(f: Frame, s: Side, i: number) {
  const v = f.basin!,
    site = v.sites[i],
    a = site?.evacuation ?? (i < 0 ? v.teams[s].evacuation : undefined)
  const phase = activity(a, f.tick)
  if (phase === 'productive') return ''
  const resume = resumeAt(a)
  return join(
    phase === 'evacuating'
      ? say('Evacuating', '居民疏散中')
      : phase === 'returning'
        ? say('Returning', '居民返家中')
        : say('Sheltering', '居民避难中'),
    site && keyVillage(site) && site.owner === s && say('Rally paused', '前线集结暂停'),
    !!resume && Math.ceil((resume - f.tick) / 60) + t('sec'),
  )
}
export function detourText(team: TeamView, i: number) {
  const d = team.supply.detour
  if (!d || d.site !== i) return ''
  return join(
    clock(d.at),
    d.recovery ? say('Evacuation', '疏散') : say('Unsafe route', '路线受阻'),
    d.count + say(' diverted', ' 人改道'),
    say('Extra ~', '多走约 ') + d.seconds + t('sec'),
  )
}
export function homeMark(v: BasinView, s: Side) {
  const team = v.teams[s]
  if (team.household === 'market')
    return join(say('Market opened', '集市开张'), team.marketAt !== undefined && clock(team.marketAt))
  if (team.household === 'wagon') {
    const families = v.sites.filter((p) => p.rescue && rescuedBy(v, s, p.rescue))
    const riders = families.reduce((n, p) => n + p.rescue!.riders.length, 0)
    return join(
      families.length === 1
        ? say('Family safe', '一家人已获救')
        : families.length + say(' families safe', ' 户已获救'),
      riders ? riders + say(' retrained', ' 人转训骑兵') : say('No eligible riders', '无人可转训'),
    )
  }
  return ''
}

export function reward(f: Frame, s: Side, i: number) {
  const v = f.basin!
  if (v.journey && isLead(v.sites[i]) && visibility(f, s, v.sites[i]) !== 2)
    return { benefit: '', facts: '', record: '', production: '' }
  const first = firstReward(f, s, i)
  const production = siteProduction(f, s, i)?.detail ?? ''
  if (production && !v.sites[i].spent) first.benefit = join(say('First capture', '首占'), first.benefit)
  return { ...first, production }
}

// Recapture transfers production, never the original training or rescue.
function firstReward(f: Frame, s: Side, i: number) {
  const v = f.basin!,
    team = v.teams[s],
    site = v.sites[i]
  if (i < 0)
    return {
      benefit: say('Protect your camp and reserves', '守住主营与预备兵'),
      facts: homeMark(v, s),
      record: v.sites
        .flatMap((p, j) =>
          p.rescue && rescuedBy(v, s, p.rescue)
            ? [join(fieldName(v, j), clock(p.rescue.at), veteran(p.rescue.veteran))]
            : [],
        )
        .join(' · '),
    }
  const r = site.rescue
  if (r) {
    if (r.side === s && !rescuedBy(v, s, r))
      return {
        benefit: say('Other kingdom rescued the family', '另一王国已救走一家人'),
        facts: clock(r.at),
        record: '',
      }
    const n = r.riders.length
    const result = n ? n + say(' became cavalry', ' 人转训骑兵') : say('No eligible riders', '无人可转训骑兵')
    return {
      benefit: join(
        r.side === s
          ? say('Family safe at home', '家人已在主营安顿')
          : say('Rival rescued the family', '对方已救走一家人'),
        result,
      ),
      facts: join(
        clock(r.at),
        !!n && r.nearby + say(' near · ', ' 人在场 · ') + (n - r.nearby) + say(' away', ' 人在外'),
        veteran(r.veteran),
        r.fought && say('Commander fought', '统帅参战'),
      ),
      record: join(!!n && '№' + r.riders.join(' · №'), !v.journey && say('Reward claimed', '奖励已领取')),
    }
  }
  const refit = team.siteYields?.[i]?.refit
  if (site.name === 'smithy' && refit)
    return {
      benefit: join(say('First capture', '首占'), refit.count
        ? say('Shield guards +', '转训盾兵 +') + refit.count
        : refit.already ? say('All eligible troops were already guards', '符合条件的士兵已是盾兵')
          : say('No eligible troops', '当时没有可转训的士兵')),
      facts: clock(refit.at),
      record: '',
    }
  if (site.spent)
    return {
      benefit: v.journey ? say('First reward claimed', '首占奖励已领取') :
        say('Reward claimed · Flag can still change hands', '奖励已领取 · 仍可争夺旗帜'),
      facts: '',
      record: '',
    }
  if (site.name === 'wagon' || site.name === 'smithy') {
    const p = team.candidates?.[i],
      wagon = site.name === 'wagon'
    const ready = p?.ready
    return {
      benefit: wagon
        ? say('Bring a family home · Retrain cavalry', '营救一家人 · 转训骑兵')
        : say('Retrain survivors as shield guards', '幸存士兵转训为盾兵'),
      facts:
        ready === undefined
          ? say('Up to ', '最多 ') + riderLimit(team.muster?.entered ?? f.size) + say(' free soldiers', ' 名空闲士兵')
          : ready === 0
            ? wagon
              ? say('No eligible riders · Family still saved', '无人可转训 · 仍可营救家人')
              : say('No eligible guards', '暂无可转训的士兵')
            : join(
                ready + say(' eligible', ' 人符合条件'),
                p!.nearby + say(' here', ' 人在场'),
                ready - p!.nearby + say(' elsewhere', ' 人在外'),
                veteran(p?.veteran),
              ),
      record: ready ? say('Nearest free survivors at capture', '占领时按距离转训空闲幸存者') : '',
    }
  }
  let benefit = detail(site.name)
  if (keyVillage(site)) benefit = say('Forward waves · Building plots', '前线增援 · 建筑地块')
  if (site.name === 'outpost') benefit = say('Bastion · Rally and safe return', '堡垒 · 前线增援与安全回归')
  if (site.name === 'keep')
    benefit = say('Hold the flag for volleys · Gates and towers', '留兵守旗齐射 · 可建城门与哨塔')
  if (site.name === 'ferry') benefit = say('Raid production from the far bank', '渡河突袭敌方产兵点')
  if (site.name === 'mine') benefit = say('Next new build starts half done', '下一项新建工程从一半进度开始')
  if (site.name === 'shrine')
    benefit = say('Protect troops near your commander for 30s', '保护统帅身边的士兵 30 秒')
  if (site.name === 'ruins')
    benefit = say('Device for your next rush · V for lost arts', '装置强化下次冲刺 · V 查看失传技艺')
  if (site.name === 'den')
    benefit = say('Dragon egg · F with a free major slot', '龙蛋 · 主力名额空闲时按 F 回收')
  if ((site.name === 'shrine' || site.name === 'ruins') && !team.legend && !team.relic)
    benefit = join(say('Rare relic', '稀有奇珍'), benefit)
  const market = keyVillage(site) && !team.household && !v.sites.some((p) => p.name === 'wagon')
  return {
    benefit,
    facts: market ? say('First village opens a market at home', '首次占领村庄后主营开设集市') : '',
    record: '',
  }
}

export function comparison(v: BasinView, s: Side, i: number) {
  const site = v.sites[i]
  if (!site || site.spent || site.owner === s) return ''
  if (isLead(site)) {
    const village = [s, 1 - s].find((j) => v.sites[j].owner !== s)
    return village === undefined
      ? ''
      : join(siteName(v, village), say('Forward waves instead', '另一选择是前线增援'))
  }
  if (!keyVillage(site)) return ''
  const alt = leads(v, s).find((j) => !v.sites[j].spent)
  if (alt === undefined) return ''
  const lead = v.sites[alt].name
  const prize =
    lead === 'wagon'
      ? say('Family and riders', '营救家人并转训骑兵')
      : lead === 'smithy'
        ? say('Shield guards', '转训盾兵')
        : lead === 'mine'
          ? say('Faster build', '加快新建')
          : lead === 'shrine'
            ? say('A ward', '庇护')
            : lead === 'ruins'
              ? say('A device', '装置')
              : say('Dragon egg', '龙蛋')
  return join(fieldName(v, alt), prize)
}

export function objective(f: Frame, s: Side, i: number) {
  const site = f.basin!.sites[i]
  if (!site) return ''
  if(f.basin!.journey && visibility(f,s,site)!==2)return say('Last seen · Send scouts for news','上次探查 · 派斥候获取消息')
  const capture=!s?captureReadout(f,i,true):undefined
  if(capture)return join(capture.title,capture.note)
  const claim =
    site.raising >= 0 && site.progress > 0
      ? (site.raising === s ? say('Our claim ', '我方占领 ') : say('Enemy claim ', '敌方占领 ')) +
        pct(site.progress)
      : ''
  return join(
    site.contested && !site.guarded && say('Contested', '争夺中'),
    site.guarded && say('Defeat guards', '先清除守卫'),
    site.owner !== s && thresholdText(f, s, i),
    claim || (site.owner !== s && say('Hold 6s', '驻守 6 秒')),
  )
}

export function assignment(f: Frame, s: Side, i: number) {
  const v = f.basin!,
    team = v.teams[s],
    point = i < 0 ? CAMPS[s] : v.sites[i]
  const assigned = team.squads.findIndex(
    (q, j) =>
      q &&
      q.mission !== 'return' &&
      team.sailing !== j + 1 &&
      (i >= 0
        ? q.site === i
        : q.site < 0 && q.post < 0 && q.mission === 'guard' && dist2(q, point) < 65 ** 2),
  )
  const id = (assigned >= 0 ? assigned : team.squads.indexOf(null)) + 1
  const squad = assigned >= 0 ? team.squads[assigned]! : undefined
  const p = id ? previewOrder(f, s, point, id, 15, squad ? 'recall' : 'send') : undefined
  const job = p?.units.length ? p.order : undefined
  const count = squad?.left ?? 0
  const defend = i < 0 || v.sites[i].owner === s
  const caption = !id
    ? say('No free squad', '无空闲小队')
    : count
      ? say('Recall ', '召回 ') + count
      : !job
        ? say('No free troops', '暂无闲兵')
        : join(p!.requirement ? say('Rally','集结') : defend ? say('Defend', '防守') : say('Capture', '占领'), String(p!.units.length))
  return { job, caption, count, state: squad?.state, squad, id, p, point }
}
export type Expedition = ReturnType<typeof assignment>
export function travel(p: TacticalPreview) {
  return p.eta
    ? say('ETA ~', '约 ') + p.eta + t('sec')
    : p.units.length
      ? say('Wall on route · ETA unknown', '前方有墙 · 到达时间未知')
      : ''
}
export function squadState(q: Dispatch) {
  if (q.state === 'combat') return say('Fighting', '交战中')
  if (q.state === 'march') return say('Marching', '行军中')
  if (q.state === 'short') return say('Need troops', '兵力不足')
  if (q.state === 'capturing') return say('Capturing', '占领中')
  if (q.state === 'regroup') return say('Regrouping', '整队中')
  if (q.state === 'returning') return say('Returning', '归队中')
  return say('Holding', '驻守中')
}
export function assignmentLine(d: Expedition) {
  const p = d.p
  if (!p || !d.job) return d.caption
  if (d.squad)
    return join(
      t('squad') + ' ' + d.id,
      squadState(d.squad),
      d.count + '/' + d.squad.start,
      say('Until recalled', '驻守至召回'),
    )
  return join(
    t('squad') + ' ' + d.id,
    travel(p),
    p.remaining + say(' stay', ' 人留下'),
    p.requirement ? requirementText(p.requirement) : p.ground < p.needed
      ? say('Short ', '差 ') + (p.needed - p.ground) + say(' ground', ' 名地面兵')
      : p.goal.mission === 'guard'
        ? say('Guard until recalled', '驻守至召回')
        : say('Then guard', '占领后驻守'),
  )
}
