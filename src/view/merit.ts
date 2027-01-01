import { meritTiers } from '../game/merit'
import { say, t } from '../i18n'

export function rankBenefit(rank: 1 | 2) {
  const {power, protection} = meritTiers[rank]
  return say('Attack & healing', '攻击与治疗') + ' +' + power + '% · ' +
    say('Damage taken', '承伤') + ' −' + protection + '%'
}

export const rankRows = () => ([1, 2] as const).map(rank =>
  '<div><span>' + t(rank === 2 ? 'elite' : 'veteran') + ' · ' + meritTiers[rank].merit +
  ' ' + t('merit') + '</span><strong>' + rankBenefit(rank) + '</strong></div>'
).join('')
