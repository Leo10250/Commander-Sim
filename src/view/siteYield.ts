import type { BasinView, SiteName } from '../game/content'
import type { Frame, Side } from '../game/model'
import { siteOutput } from '../game/siteYield'
import { visibility } from '../game/vision'
import { say } from '../i18n'
import { otherTown, townName } from './frontierText'
import { join } from './insight'
import { goodName } from './wealthNames'

export function siteRate(name: SiteName) {
  const output = siteOutput(name)
  if (!output) return
  const { good, period } = output
  const product = good === 'coins' ? say('Coins', '金币') : goodName(good)
  const seconds = period / 60
  const rate = say(
    product + ' +1 every ' + seconds + 's',
    '每 ' + seconds + ' 秒产出 1 ' + (good === 'coins' ? '枚' : '份') + product,
  )
  return { good, period, product, rate }
}

// Both captains fly blue flags. Only the current ruler receives the work clock.
export function otherRuler(v: BasinView, i: number) {
  const site = v.sites[i]
  return !!(v.journey?.realms && site?.owner === 0 && siteOutput(site.name) && !v.teams[0].siteYields?.[i]?.work)
}

export function siteProduction(f: Frame, s: Side, i: number) {
  const v = f.basin!, j = v.journey, site = v.sites[i]
  if (!j || !site || visibility(f, s, site) !== 2) return
  const output = siteRate(site.name)
  if (!output) return
  const work = site.owner === s && v.teams[s].siteYields?.[i]?.work
  if (!work) return { ...output, status: '', detail: join(say('While held', '持有时'), output.rate) }

  const seconds = Math.ceil((output.period - work.worked) / 60)
  const left = seconds > 0 ? say(seconds + 's left', '还需 ' + seconds + ' 秒') :
    say('1 ready', output.good === 'coins' ? '已暂存 1 枚' : '已暂存 1 份')
  const town = work.town === undefined ? undefined : v.frontier?.towns[work.town]
  let status: string
  if (site.contested || site.progress > 0) status = join(say('Contested · Paused', '争夺中，已暂停'), left)
  else if (!j.founded) status = join(left, say('Awaiting coronation', '待建国后入库'))
  else if (output.good === 'coins') status = left + ' → ' + say('Treasury', '国库')
  else if (town?.owner === s && !otherTown(town, j) && visibility(f, s, town) === 2)
    status = left + ' → ' + townName(town)
  else status = join(left, work.full ? say('Stores full', '仓库已满') : say('No safe store', '暂无安全仓库'))
  return { ...output, status, detail: join(output.rate, status) }
}
