import { ORDERS, type Order } from '../game/model'
import type { Kind } from '../game/content'
import { say, t } from '../i18n'
import { icon } from './icons'

type Placement =
  | { place: 'field' }
  | { place: 'pass'; current: Order | 'mixed' }
  | { place: 'roster'; current: Order | 'mixed'; kind?: Kind }

// All three surfaces share the order list, icons, labels and shortcut numbers.
// The listeners stay local: a roster row can dispatch to a single troop type.
export function orderButtons(row: Placement) {
  return ORDERS.map((order, i) => {
    const field = row.place === 'field'
    const single = row.place === 'roster' && row.kind
    const label = row.place === 'pass' && order === 'hold' ? say('Hold','坚守') : t(order)
    const binding = field ? `data-order="${order}" aria-describedby="${order}-hint"` :
      row.place === 'roster' ? `data-pass="order/${order}/${row.kind ?? ''}"` : `data-tactic="${order}"`
    const state = field ? '' : `aria-pressed="${row.current === order}"`
    const hint = field ? `<span role="tooltip" class="order-hint" id="${order}-hint">${t(`${order}Info`)}</span>` : ''
    const key = single ? '' : `<kbd class="ui-key">${i + 1}</kbd>`
    return `<button type="button" class="ui-button army-order" ${binding} ${state} aria-label="${t(order)}">
      ${row.place === 'roster' ? '' : icon(order)}<span>${label}</span>${key}${hint}</button>`
  }).join('')
}
