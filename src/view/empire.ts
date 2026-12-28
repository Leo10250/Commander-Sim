import type { BasinView, RaidReport } from '../game/content'
import { MUSTER_TIME } from '../game/empire'
import { join, say, siteName } from './insight'

export const activeRaid = (r?: RaidReport) => r?.stage === 'muster' || r?.stage === 'march' || r?.stage === 'battle'

// Use the existing scouting readout. A moving party doesn't merit another
// modal. A player who missed the original warning can still find it on M.
export function campaignIntel(v: BasinView, tick: number) {
  const e = v.empire
  if (!e?.holds && !e?.raid) return ''
  const r = e.raid
  if (r) {
    const target = siteName(v, r.target)
    switch (r.stage) {
      case 'muster': return join(say('Muster ', '集结 ')+Math.max(0, Math.ceil((r.since + MUSTER_TIME - tick) / 60))+'s', target)
      case 'march': return r.count + say(' raiders → ', ' 名突袭兵 → ') + target
      case 'battle': return join(target, say('Raid underway','遭遇突袭'))
      case 'broken': return say('Raid supply line cut', '突袭补给线已切断')
      case 'repelled': return say('Raid repelled', '突袭已击退')
      case 'sacked': return join(target, say('Raided','遭到掠夺'))
      case 'recalled': return say('Raiders withdrawing', '突袭部队撤离')
    }
  }
  return join(say('Flags ', '据点 ') + e.holds, say('Walled towns ', '有城墙的城镇 ') + e.towns)
}

export function raidWarning(v: BasinView, tick: number) {
  const r = v.empire?.raid
  if (!r || !activeRaid(r) || (r.target >= 0 && v.sites[r.target]?.owner !== 0)) return
  // Maintain the map badge and scouting readout for the entire march.
  // Keep the centre of the screen clear after the first few seconds.
  if (r.stage !== 'battle' && tick - r.since >= 360) return
  return join(
    r.stage === 'muster' ? say('Raid forming', '敌方集结') : r.count + say(' raiders', ' 名突袭兵'),
    siteName(v, r.target), say('Defend ›', '派队防守 ›'),
  )
}
