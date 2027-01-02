import type { WorldEvent } from '../game/content'
import { detail, t } from '../i18n'
import { say } from './insight'

/** These goals are shared public information, even beyond current sight. */
export function objectiveText(e: WorldEvent) {
  if (e.remaining === 0) {
    if (e.name === 'freeze') return t('thaw')
    if (e.name === 'merchant') return say('Market reached · F collects goods', '商站已到达 · F 回收货物')
    return say('Threat cleared', '威胁已解除')
  }
  if (e.name === 'orcs') return say('Kill the chiefs to scatter the raiders', '击败酋长，驱散劫掠者')
  if (e.name === 'blood') return say('Slay the callers to scatter the horde', '击杀召尸者，驱散尸群')
  if (e.name === 'nest') return say('Slay the nest giants to scatter the packs', '击败巢穴巨兽，驱散狼群')
  if (e.name === 'giants') return say('Kill both giants · Strike after a slam', '击败两名巨人 · 重砸后反击')
  return detail(e.name)
}
