import { hasCamp, structuresAt } from '../game/map'
import type { Frame } from '../game/model'
import type { FrontierTown } from '../game/frontier'
import { say, t } from '../i18n'
import { townName } from './frontierText'
import { theme } from './homestead'
import { join, workshopLimit } from './insight'
import { thumbnail } from './scenery'
import { forecast } from './workForecast'
import type { Row } from './worksList'
import './construction.css'

export function constructionHeader() {
  return `<header class="construction-header">
    <h2 id="road-title">${say('Build', '建设')}</h2>
    <div role="group" aria-labelledby="road-title">
      <button data-desk="town" aria-pressed="true">${say('Local', '本城')}<kbd>B</kbd></button>
      <button data-desk="office" aria-pressed="false" title="${say('Choose a site, replace buildings or manage repairs', '跨区选址、改建和自动维修')}">${say('Army works', '跨区军务')}<kbd>R</kbd></button>
    </div>
    <button data-road="close">${say('Back', '返回')} <kbd>Esc</kbd></button>
  </header>`
}

export function facilities(nearby: boolean, queued: boolean) {
  const source = queued ? say('Queued jobs use local stores only', '排队项目只扣本城库存，行囊物资需先入库')
    : nearby ? say('Local stores first · Pack covers shortages', '优先本城库存 · 不足时用行囊补足')
    : say('Local stores · Return to town to use your pack', '使用本城库存 · 回城后可用行囊补足')
  return `<div class="local-group"><strong>${say('Town facilities', '城镇设施')}</strong>
    <small>${source}</small></div>`
}

export function militarySection(f: Frame, town: FrontierTown, rows: Row[], offset: number) {
  const v = f.basin!, team = v.teams[0]
  const title = say('Military works', '军事工事')
  if (!rows.length) {
    const where = hasCamp(v,0)
      ? say('Choose the camp or another post.', '可另选主营或其他据点。')
      : say('Choose another post.', '可另选己方据点。')
    return `<div class="local-army"><div class="local-group"><strong>${title}</strong>
      <small>${say('No military plots here. ', '本城没有军用地块。') + where}</small>
      <button data-cross-works="sites">${say('Choose site', '跨区选址')}<kbd>R</kbd></button></div></div>`
  }
  const plots = structuresAt(v,0,town.site).length + '/' + workshopLimit(v,town.site,team.era)
  const cost = say('1 soldier on loan · No materials', '借调 1 名士兵 · 不耗物资')
  const buttons = rows.map((r,i) => {
    const status = r.state === 'locked'
      ? r.button === t('noCrew') ? say('No free soldier', '缺空闲士兵') : r.button
      : r.task ? join(say('Build', '可建'), r.badge) : r.badge
    return `<button data-military="${r.key}" data-site="${r.site}" data-state="${r.state}" aria-pressed="false" aria-keyshortcuts="${offset+i+1}">
      ${thumbnail(r.art,0,team.era,theme(team))}
      <span>${r.title}<small>${status}</small></span><kbd>${offset+i+1}</kbd></button>`
  }).join('')
  return `<div class="local-army"><div class="local-group"><strong>${title}</strong>
      <small>${say('Plots ', '地块 ') + plots} · ${cost}</small></div>
    <div class="local-plots" role="group" aria-label="${title}">${buttons}</div></div>`
}

export function militaryDetails(f: Frame, town: FrontierTown, row: Row, note?: string) {
  const time = row.duration && row.point && (row.task || row.active)
    ? forecast(f,0,row.point,row.duration,row.active) : ''
  const extra = row.state !== 'locked' ? '' :
    row.button === t('noCrew') ? say('Recruit a ground soldier or wait for one to return.', '招募地面士兵，或等施工中的士兵归队。') :
    row.hint === row.button ? say('Select an existing military building to replace it.', '也可选中已有的军事工事进行改建。') : row.button
  return `<div class="military-details"><strong>${townName(town)} · ${row.title}</strong>
    <span>${join(row.benefit, row.hint)}</span>
    ${time ? '<small>' + time + '</small>' : ''}
    ${extra ? '<small class="needs">' + extra + '</small>' : ''}
    ${note ? '<em data-work-report role="status">' + note + '</em>' : ''}</div>`
}

// Keep the town DOM mounted, including its scroll position and selected branch.
export function showKingdom(desk: HTMLElement, shown: boolean) {
  desk.classList.toggle('kingdom-desk', shown)
  for (const button of desk.querySelectorAll<HTMLButtonElement>('.construction-header [data-desk]'))
    button.setAttribute('aria-pressed', String(shown === (button.dataset.desk === 'office')))
}
