import { townRecruitment } from '../game/map'
import { foe, reserveSize, type Frame, type Side } from '../game/model'
import { campLevy, rosterLimit, FIRST_LIMIT, GROWTH_SLOTS, musterDue, FOUNDERS, OPENING } from '../game/muster'
import { t } from '../i18n'
import { join, say } from './insight'

export function growthRule() {
  const reserves = reserveSize(OPENING)
  return `<p class="supply-rule growth-rule" role="status"><b>${say(
    `${FOUNDERS} at start → ${FIRST_LIMIT} base, up to ${GROWTH_SLOTS} with training`,
    `开局 ${FOUNDERS} 人 → 基础上限 ${FIRST_LIMIT}，有训练营可达 ${GROWTH_SLOTS} 人`,
  )}</b>${say(
    `12 march out · 4 guard home · ${reserves} in reserve`,
    `12 人出征 · 4 人留守 · ${reserves} 名预备兵`,
  )}</p>`
}

// The founders are included in the host's first-use counter. Show
// them separately so that each row reads as start + new + waves − lost.
export function growthRecap(f: Frame, me: Side) {
  const row = (s: Side) => {
    const m = f.basin!.teams[s].muster!
    const initial=f.basin!.journey && s===0?0:FOUNDERS
    return `<tr><th scope="row">${s === me ? say('You', '我方') : say('Enemy', '敌方')}</th>
      <td>${initial}</td><td>+${m.entered - initial}</td><td>+${m.paid}</td>
      <td>−${m.losses}</td><td>${f.count[s]}</td></tr>`
  }
  return `<table class="growth-recap"><thead><tr>
    <th scope="col">${t('growthTrial')}</th><th scope="col">${say('Start', '开局')}</th>
    <th scope="col">${t('firstArrivals')}</th><th scope="col">${t('replacements')}</th>
    <th scope="col">${t('soldiersLost')}</th><th scope="col">${t('soldiersAlive')}</th>
    </tr></thead><tbody>${row(me)}${row(foe(me))}</tbody></table>`
}

const recent = (tick: number, at: number) => at > 0 && at <= tick && tick - at < 150
const seconds = (n: number) => Math.ceil(n) + t('sec')

// Independent rulers recruit locally. Only a shared or solo kingdom
// starts a home levy and replacement clock at coronation.
export function recruitmentHint(f: Frame, s: Side) {
  const journey = f.basin?.journey
  if (s || !journey) return ''
  if (journey.realms) {
    if (journey.realms.population >= journey.realms.limit) return say('At cap', '达到上限')
    return journey.realms.canRecruit ? say('Recruit in towns', '在城镇招募') : say('No eligible slots', '暂无可用空位')
  }
  return journey.founded ? '' : say('Camp recruitment starts after coronation', '加冕后主营开始征兵')
}

export function nextArrival(f: Frame, s: Side) {
  const m = f.basin!.teams[s].muster!, campaign = !!f.basin!.journey?.memory
  // The worker publishes a frame before the first tick opens the levy clock.
  const wait = m.opened ? musterDue(m, f.tick, campaign) : campLevy(campaign).period / 60
  return seconds(wait)
}

// Preserve both receipts when the two clocks coincide. A split wave may
// send some replacements to a forward flag. Only count local ones at home.
export function homeArrivals(f: Frame, s: Side) {
  const { muster, supply } = f.basin!.teams[s]
  const first = muster && recent(f.tick, muster.at) ? muster.sent : 0
  const paid = recent(f.tick, supply.at) ? supply.sent - supply.forward : 0
  if (!first && !paid) return
  return {
    first: first ? t('firstArrivals') + ' +' + first : '',
    wave: paid ? t('replacements') + ' +' + paid : '',
  }
}

export function growthStatus(f: Frame, s: Side) {
  const team = f.basin!.teams[s],
    m = team.muster!,
    q = team.supply
  if (townRecruitment(f.basin!, s))
    return { message: recruitmentHint(f, s), blocked: false, arrived: false }
  const first = recent(f.tick, m.at),
    paid = recent(f.tick, q.at)
  const blocked = (first && !m.sent) || (paid && !q.sent)
  const full = f.count[s] >= team.cap
  const canGrow = m.entered < rosterLimit(team.era, m)
  const held = m.blocked === 'limit' ? say('At cap', '达到上限') : say('New held', '扩军受阻')
  const newText = first
    ? m.sent
      ? say('New +', '扩军 +') + m.sent
      : held
    : canGrow && !full && (recruitmentHint(f, s) || say('New ', '扩军 ') + nextArrival(f, s))
  const waveText = paid
    ? q.sent
      ? say('Wave +', '补员 +') + q.sent
      : say('Wave held', '补员受阻')
    : f.wave[s] > 0 && (f.reserves[s] ? say('Wave ', '补员 ') + seconds(f.wave[s]) : t('exhausted'))
  const next = ['II', 'III', 'IV'][team.era]
  const fallback =
    f.count[s] > team.cap
      ? say('Over cap', '超过上限')
      : m.entered === rosterLimit(3, m)
        ? say('Growth complete', '扩军完毕')
        : canGrow
          ? say('At cap', '达到上限')
          : say('New at ' + next, next + (team.era ? ' 继续扩军' : ' 起扩军'))
  return { message: join(newText, waveText) || fallback, blocked, arrived: !blocked && (first || paid) }
}
