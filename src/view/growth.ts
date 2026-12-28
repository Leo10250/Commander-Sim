import { foe, reserveSize, type Frame, type Side } from '../game/model'
import { baseLimit, FIRST_LIMIT, GROWTH_SLOTS, musterDue, OPENING } from '../game/muster'
import { t } from '../i18n'
import { join, say } from './insight'

export function growthRule() {
  const reserves = reserveSize(OPENING)
  return `<p class="supply-rule growth-rule" role="status"><b>${say(
    `${OPENING} at start → ${FIRST_LIMIT} base, up to ${GROWTH_SLOTS} with training`,
    `开局 ${OPENING} 人 → 基础上限 ${FIRST_LIMIT}，有训练场可达 ${GROWTH_SLOTS} 人`,
  )}</b>${say(
    `First arrivals from Era II · ${reserves} reserves for replacements`,
    `时代 II 起扩军 · 另有 ${reserves} 名预备兵用于补员`,
  )}</p>`
}

// The starting forty are included in the host's first-use counter. Show
// them separately so that each row reads as start + new + waves − lost.
export function growthRecap(f: Frame, me: Side) {
  const row = (s: Side) => {
    const m = f.basin!.teams[s].muster!
    return `<tr><th scope="row">${s === me ? say('You', '我方') : say('Enemy', '敌方')}</th>
      <td>${OPENING}</td><td>+${m.entered - OPENING}</td><td>+${m.paid}</td>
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
  const first = recent(f.tick, m.at),
    paid = recent(f.tick, q.at)
  const blocked = (first && !m.sent) || (paid && !q.sent)
  const full = f.count[s] >= team.cap
  const canGrow = m.entered < baseLimit(team.era)
  const held = m.blocked === 'limit' ? say('At cap', '达到上限') : say('New held', '扩军受阻')
  const newText = first
    ? m.sent
      ? say('New +', '扩军 +') + m.sent
      : held
    : canGrow && !full && say('New ', '扩军 ') + seconds(musterDue(m, f.tick))
  const waveText = paid
    ? q.sent
      ? say('Wave +', '补员 +') + q.sent
      : say('Wave held', '补员受阻')
    : f.wave[s] > 0 && (f.reserves[s] ? say('Wave ', '补员 ') + seconds(f.wave[s]) : t('exhausted'))
  const next = ['II', 'III', 'IV'][team.era]
  const fallback =
    f.count[s] > team.cap
      ? say('Over cap', '超过上限')
      : m.entered === FIRST_LIMIT
        ? say('Growth complete', '扩军完毕')
        : canGrow
          ? say('At cap', '达到上限')
          : say('New at ' + next, next + (team.era ? ' 继续扩军' : ' 起扩军'))
  return { message: join(newText, waveText) || fallback, blocked, arrived: !blocked && (first || paid) }
}
