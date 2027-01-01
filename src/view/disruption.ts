import { t } from '../i18n'
import { producerImpact, type RaidReceipt } from '../game/disruption'
import { FULL_RECRUIT, waveMax } from '../game/economy'
import { serviceDelay, townRecruitment } from '../game/map'
import { reserveSize, type Frame, type Side } from '../game/model'
import { capChange, join, lossText, perMinute, say, siteName } from './insight'

const seconds = (ticks: number) => Math.max(0, Math.ceil(ticks / 60)) + t('sec')
const change = ([from, to]: [number, number]) => from + '→' + to

/** A forecast assumes this particular producer falls now and the routes
 * stay as they are. No hidden enemy unit data or simulated orders. */
export function impactText(f: Frame, post: number) {
  const v = f.basin,
    p = v?.buildings[post]
  if (!v || !p) return ''
  const s = p.owner,
    q = v.teams[s],
    x = producerImpact(v, f.size, f.reserves[s], post)
  if (!x || (townRecruitment(v,s) && (x.kind === 'training' || x.kind === 'yard'))) return ''
  if (x.backup) return say('Backup online', '备用设施仍运作')
  const next =
    x.paid && x.paidAt
      ? (f.growth ? say('Paid', '补员') : say('Next wave', '下波')) +
        ' ' +
        (x.paid[0] === x.paid[1] ? say('unchanged ', '不变 ') + x.paid[0] : '≈' + change(x.paid)) +
        say(' in ', ' 剩') +
        seconds(x.paidAt - f.tick)
      : ''
  const first =
    x.first && x.firstAt
      ? say('New ', '扩军 ') +
        (x.first[0] === x.first[1] ? say('unchanged ', '不变 ') + x.first[0] : '≈' + change(x.first)) +
        say(' in ', ' 剩') +
        seconds(x.firstAt - f.tick)
      : ''
  if (x.rate)
    return join(
      say('Recruitment ', '征募 ') + change(x.rate) + perMinute(),
      !!x.cap && capChange(...x.cap),
      f.reserves[s] >= reserveSize(f.size) && say('Store full', '预备兵已满'),
      next,
    )
  if (x.kind === 'yard' || x.cap) {
    const blocked = q.supply.rear === 'blocked' && q.waveSite < 0
    return join(
      x.cap
        ? say('Field cap ', '在场上限 ') + change(x.cap)
        : say('Wave cap ', '补员上限 ') + change([waveMax(f.size, true), waveMax(f.size, false)]),
      first,
      next || (!first && say('No wave due', '暂无波次')),
      blocked && say('No safe route', '路线受阻'),
    )
  }
  return lossText(f, s, p.kind, p)
}

function recovery(f: Frame, r: RaidReceipt) {
  const v = f.basin!,
    p = v.buildings[r.post]
  if (r.displaced) return say('Site changed', '目标已变更')
  if (r.ended !== undefined) return say('Restored', '已恢复')
  if (p.hp && p.down > 0) return say('Restarts in ', '恢复倒计时 ') + seconds(p.down * 60)
  if (v.sites[r.site]?.contested) return say('Secure the flag', '先守住据点')
  if (p.worker >= 0 && p.upgrade === p.kind) return say('Repair assigned', '已派员抢修')
  // Maintenance preferences stay private. Both commanders can compare
  // the same earliest starts without assuming a crew has been sent.
  const wait = Math.ceil(serviceDelay(p)),
    auto = Math.ceil(serviceDelay(p, true))
  return join(
    wait ? say('Repair ≥', '抢修至少等 ') + wait + t('sec') : say('Needs repair', '等待抢修'),
    auto > wait && say('Auto ≥', '自动至少等 ') + auto + t('sec'),
  )
}

/** Paid and new counts are positions held at the actual beat. Barracks
 * progress is a capped output difference. Neither is a death or a debit. */
export function raidText(f: Frame, defender: Side, raid?: RaidReceipt) {
  const v = f.basin,
    r = raid ?? v?.teams[defender].raids?.[0]
  if (!v || !r) return ''
  // Both human rulers occupy side zero. Identify the attacking captain
  // from the defender's seat instead of calling the other player the AI.
  const realms = !defender && v.journey?.realms
  const attacker = realms && realms.mode === 'war' && (r.source === 0 || r.razedBy === 0)
    ? (realms.captain === 0 ? '2P' : '1P')
    : t(defender ? 'blue' : 'red')
  const raidBy = attacker + (r.squad ? ' ' + r.squad : '') + say(' raid', '突袭')
  const source =
    r.source === -1
      ? (r.creature ? t(r.creature) : say('World', '灾害')) + (r.razedAt !== undefined ? ' → ' + raidBy : '')
      : raidBy
  const duration = seconds((r.ended ?? f.tick) - r.at)
  const shortfall = (r.missed ?? 0) / FULL_RECRUIT
  const local = townRecruitment(v,defender)
  const effect = local ? '' :
    r.kind === 'training'
      ? shortfall > 0
        ? say('Recruitment shortfall ', '少征募 ') + (shortfall < 0.01 ? '<0.01' : +shortfall.toFixed(2))
        : say('No missed income', '暂无征募损失')
      : r.kind === 'yard'
        ? join(
            r.first && r.first > 0 ? say('New delayed ', '扩军推迟 ') + r.first : '',
            r.paid && r.paid > 0 ? say('Paid delayed ', '补员推迟 ') + r.paid : '',
            !r.first && !r.paid && say('No wave delay', '未延误出兵'),
          )
        : ''
  const next = v.teams[defender].outlook
  const beat = Math.min(next?.paidAt ?? Infinity, next?.firstAt ?? Infinity)
  return join(
    source,
    siteName(v, r.site),
    t(r.kind),
    say('Offline ', '停用 ') + duration,
    effect,
    recovery(f, r),
    !local && (r.kind === 'training' || r.kind === 'yard') &&
      Number.isFinite(beat) &&
      say('Next wave ', '下波 ') + seconds(beat - f.tick),
  )
}
