import { type EventReport } from '../game/content'
import { type Frame, type Side } from '../game/model'
import { t } from '../i18n'
import { join, say, siteName } from './insight'

export function affectedSites(a: EventReport) {
  const sites: number[] = []
  for (let i = -1; i < 10; i++) if (a.shelters & (1 << (i + 1))) sites.push(i)
  return sites
}

export function aftermathText(f: Frame, s: Side, brief = false) {
  const v = f.basin,
    a = v?.teams[s].aftermath
  if (!a || !v) return ''
  const places = affectedSites(a)
  const impact = join(
    a.name==='giants' && (a.cleared ? say('Bridge cleared', '已突破封锁') : say('Giants withdrew','巨人已撤离')),
    !!a.giants && say(`Helped kill ${a.giants}/2`,`参与击杀 ${a.giants}/2`),
    !!a.cleared && !!a.giants && say('25s ward earned','获得 25 秒结界'),
    places.length > 0 &&
      (brief
        ? say('Sheltered at ' + places.length, '避险据点 ' + places.length)
        : say('Took shelter at ', '居民避险 ') + places.map((i) => siteName(v, i)).join(say(', ', '、'))),
    a.outages > 0 && say('World interruptions ', '野外袭击停产 ') + a.outages,
    a.saved > 0 && say('Bites cleared ', '救回伤兵 ') + a.saved,
    a.turned > 0 && say('Turned ', '变为丧尸 ') + a.turned,
  )
  const fallback =
    a.name==='storm'&&v.journey?.opening
      ? say('Storm delays lifted · See road reports', '商路风暴解除 · 详见旅途记录')
      : a.name === 'freeze'
      ? say('River thawed · Cross by bridge', '冰面融化 · 改走桥梁')
      : a.name === 'merchant'
        ? say('Merchant departed', '商人已离开')
        : say('No new shelters or world outages', '无新增避险或野外袭击停产')
  return join(
    impact ? say('During ' + t(a.name), t(a.name) + '期间') : t(a.name) + say(' ended', '结束'),
    impact || fallback,
  )
}
