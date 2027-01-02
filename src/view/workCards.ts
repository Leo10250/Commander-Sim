import { settlementText } from './kingdom'
import { SETTLEMENTS, trading } from '../game/kingdom'
import { CAMPS, type Frame, type Side, type Vec } from '../game/model'
import { keyVillage, online, structuresAt, townRecruitment } from '../game/map'
import { type BasinView } from '../game/content'
import { join, say, siteName, perMinute, workshopLimit } from './insight'
import { ALL_SITES, maintenance, militaryName, own, roman, type Row, type Tab } from './worksList'
import { rate } from '../game/economy'
import { t } from '../i18n'
import { fieldName, homeMark, isLead, leads, localActivity, ownerText } from './expedition'
import { siteProduction } from './siteYield'
import { siteSeat } from './playerColors'

const mark = `<svg viewBox="0 0 20 20" aria-hidden="true" shape-rendering="crispEdges"><path fill="#5c3526" d="M2 16h2v-2h2v-2h2v-2h2V8h3v4h-2v2H9v2H7v2H5v2H2z"/><path fill="#ffa850" d="M2 15h2v-2h2v-2h2V9h2V7h3v3h-2v2H9v2H7v2H5v2H2z"/><path fill="#91abb5" d="M3 4h2V2h6v2h3v2h2v2h3v4h-2v2h-4v-2h-2v-2H9V8H7V6H3z"/><path fill="#fff2c3" d="M2 4V2h2V1h7v2h3v2h-4V4H6v1H2zm11 6 4-4 2 2-4 4z"/></svg>`
export const place = (label: string, act: string, attr = '', cls = '') =>
  `<button class="ui-button${cls?' '+cls:''}" type="button" data-office="${act}" ${attr}>${label}</button>`
const tabs: Tab[] = ['build', 'service']

export const buildingTools = () => `<nav id="build-launch" hidden>
 ${place(`<kbd>B</kbd>${mark}<span>${say('Build', '建造')}</span>`, 'open', 'aria-expanded="false" aria-controls="office"')}
 ${place('', 'upgrade', 'hidden')}
</nav>
<aside id="office" class="ui-sheet" hidden aria-label="${say('Settlement works', '领地建设')}">
 <header>${mark}<strong>${say('Works', '建设')}</strong><span class="office-era"></span>
 <div class="work-count"></div>${place('×', 'close', `aria-label="${say('Close', '关闭')}"`)}</header>
 <div class="work-policies ui-group"></div>
 <div class="work-sites" aria-label="${say('Sites', '据点')}"></div>
 <div class="work-site"></div><div class="work-tabs"></div>
 <div class="work-banner"></div>
 <div class="work-rows"></div>
 <div class="work-destinations" hidden></div>
 <div class="work-bottom">
   <div class="work-details"><div class="work-insight"></div></div><div class="work-links"></div>
 </div>
 <div class="work-feedback" role="status" hidden></div>
 <footer>${say('← → Site　 ↑ ↓ Item　 Tab Group　 Enter Act', '← → 据点　 ↑ ↓ 项目　 Tab 切换　 Enter 确定')}</footer>
</aside>`
export const art = (id: string, era: number, s: number, seat?: Side) =>
  `<i data-art="${id}" data-side="${s}" data-era="${era}"${seat === undefined ? '' : ' data-owner-seat="' + seat + '"'}></i>`
export const pressed = (yes: boolean) => `aria-pressed="${yes}"`
export const off = (disabled: boolean) => (disabled ? ' disabled' : '')
const allLabel = () => say('All sites', '全部据点')
export const queues = (f: Frame, s: Side, all: boolean, managing: boolean, busy: boolean) => {
  const v = f.basin!,
    team = v.teams[s],
    { auto, improve, paused } = team.maintenance
  const { active, waiting, damaged, support } = maintenance(v, s)
  const disabled = !f.heroes[s].hp || busy
  const locked = disabled || team.editing >= 0
  const status = join(
    active + say(' active', ' 施工'),
    waiting + (paused && waiting === support ? say(' paused', ' 暂停') : say(' waiting', ' 等候')),
  )
  const count = place(
    status + ' ▾',
    'queue',
    `aria-label="${say('Manage queue', '管理队列')} · ${status}" ${pressed(managing)}`,
    paused ? 'paused' : support ? 'queued' : '',
  )
  const toggle = (name: string, title: string, enabled: boolean, action: string) =>
    place(
      `<span>${name}</span><b>${enabled ? say('Auto ✓', '自动开') : say('Auto off', '自动关')}</b>`,
      action,
      `title="${title}" aria-label="${title}" ${pressed(enabled)}${off(enabled ? disabled : locked)}`,
      'toggle-work',
    )
  const sweep = say('Repair all', '一键修复')
  const targets =
    paused && damaged
      ? say('Resume · ', '恢复 · ') + damaged
      : say(damaged + (damaged === 1 ? ' job' : ' jobs'), damaged + ' 项')
  const policies =
    (f.soloGrowth && !all && !managing
      ? place(say('Kingdom', '全境建设'), 'kingdom')
      : place(allLabel(), 'all', pressed(all))) +
    place(
      `<span>${sweep}</span><b>${targets}</b>`,
      'sweep',
      `title="${say('Queue one pass at all owned sites, even with auto repairs off', '为所有己方据点安排一次修复，关闭自动修复时也可使用')}"${off(!damaged || locked)}`,
      'sweep',
    ) +
    toggle(
      say('Repairs', '修复'),
      say('Automatic safe repairs', '安全时自动修复'),
      auto,
      auto ? 'repairOff' : 'repairOn',
    ) +
    toggle(
      say('Upgrades', '升级'),
      say('Upgrade safe posts automatically', '安全时自动升级防御据点'),
      improve,
      improve ? 'upgradeOff' : 'upgradeOn',
    )
  return { count, policies, support }
}

const stateName = (v: BasinView, s: Side, i: number) =>
  own(v, s, i) ? say('Ours', '我方') : (v.sites[i]?.owner ?? -1) < 0 ? say('Neutral', '中立') : say('Enemy', '敌方')
const compass = (a: Vec, b: Vec) =>
  ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'][
    (Math.round((4 * Math.atan2(b.y - a.y, b.x - a.x)) / Math.PI) + 8) % 8
  ]

export function sites(f: Frame, s: Side, selected: number, locations: number[], upgrades: number[]) {
  const v = f.basin!,
    era = v.teams[s].era
  return locations
    .map((i) => {
      const site = v.sites[i],
        owner = i < 0 ? s : site.owner,
        ours = own(v, s, i)
      const buildings = structuresAt(v, s, i)
      const hot =
        ours &&
        (site?.contested || !!localActivity(f, s, i) || v.buildings[v.teams[s].signals.risk]?.site === i)
      const up = upgrades.some((id) => v.buildings[id].site === i)
      const p = i < 0 ? CAMPS[s] : site
      const icon = i < 0 ? 'capital' : site.name
      const limit = workshopLimit(v, i, era)
      const cap = ours && site?.name !== 'ferry' ? buildings.length + '/' + limit : ''
      const output =
        ours &&
        buildings
          .filter(online)
          .map((x) => militaryName(v, x.kind))
          .join(' · ')
      const title = join(
        siteName(v, i),
        stateName(v, s, i),
        cap && say('Plots ', '地块 ') + cap,
        output,
        localActivity(f, s, i),
        i < 0 && homeMark(v, s),
      )
      const plots = cap
        ? '<i class="mini-slots" aria-hidden="true">' +
          Array.from({ length: limit }, (_, j) =>
            j < buildings.length ? '<i class="filled"></i>' : '<i></i>',
          ).join('') +
          '</i>'
        : ''
      const label =
        i < 0
          ? say('Camp', '主营')
          : [
              say('Ash.', '灰木'),
              say('Bram.', '荆棘'),
              say('Keep', '王冠'),
              say('Ferry', '渡口'),
              say('West', '西哨'),
              say('East', '东哨'),
            ][i]
      const change = hot
        ? '!'
        : up
          ? '↑'
          : v.buildings.some((q) => q.site === i && q.owner === s && !q.vacant && q.hp < q.max)
            ? '+'
            : i < 0 && v.teams[s].household
              ? '◆'
              : ''
      return place(
        art(icon, ours ? era : 0, owner) +
          `<span>${label}</span><b>${compass(f.heroes[s], p)}</b>${change ? '<em>' + change + '</em>' : ''}` +
          plots,
        'site/' + i,
        `${pressed(selected === i)} title="${title}" aria-label="${title}"`,
        (ours ? 'ally' : owner < 0 ? 'neutral' : 'rival') + (change ? ' changed' : ''),
      )
    })
    .join('')
}

export function tabsFor(v: BasinView, i: number, selected: Tab | undefined, upgrades: number[], campaignSide?: Side) {
  const all = i === ALL_SITES
  const count = upgrades.filter((slot) => all || v.buildings[slot].site === i).length
  if (campaignSide !== undefined && all && (selected === 'build' || v.journey?.opening)) {
    const explore = v.journey?.opening && leads(v, campaignSide).length ? place(say('Explore', '探索'), 'explore', pressed(false), 'explore') : ''
    return place(v.journey?.opening ? say('Site selection', '跨区选址') : say('Build', '建设'), 'tab/build', pressed(selected === 'build')) +
      place(say('Repair & upgrade', '升级与修复') + (count ? ' ↑' + count : ''), 'tab/service', pressed(selected === 'service')) +
      place(say('By site', '据点管理'), 'local') + explore
  }
  const basic = tabs
    .map((k) => {
      const text =
        k === 'build'
          ? all && campaignSide === undefined
            ? say('Build at camp', '主营建造')
            : say('Build', all ? '建设' : '建造')
          : count
            ? say('Upgrades ↑', '升级 ↑') + count
            : say('Upkeep', '修复升级')
      return place(text, 'tab/' + k, pressed(k === selected))
    })
    .join('')
  return all && (campaignSide === undefined || leads(v, campaignSide).length)
    ? basic + place(say('Explore', '探索'), 'explore', pressed(false), 'explore') : basic
}

export function destinations(f: Frame, s: Side, row: Row) {
  const options = row.destinations
  if (!options?.length) return ''
  const v = f.basin!
  const heading = row.task || row.chooseSite === 'build'
    ? say('Build at', '建造地点')
    : say('Already built at', '现有建筑')
  const auto = row.chooseSite ? say('Select a site', '选择地点') : row.task && row.site === options[0] ?
    say('Nearest site', '最近据点') : ''
  const buttons = options.map(i => {
    const label = siteName(v, i)
    const here = i < 0 ? CAMPS[s] : v.sites[i]
    return place(art(i < 0 ? 'capital' : v.sites[i].name, v.teams[s].era, s) +
      `<span>${label}</span><b>${compass(f.heroes[s], here)}</b>`, 'place/' + i, pressed(i === row.site))
  })
  return `<div><strong>${heading}</strong><small>${auto}</small></div>` + buttons.join('')
}

export function siteLine(f: Frame, s: Side, i: number, guard: string, busy: boolean) {
  const v = f.basin!,
    team = v.teams[s],
    site = v.sites[i],
    ours = own(v, s, i)
  const used = structuresAt(v, s, i),
    limit = workshopLimit(v, i, team.era)
  const state = v.journey && isLead(site) ? ownerText(f, s, i) : !ours
    ? stateName(v, s, i)
    : site?.contested
      ? say('Contested', '争夺中')
      : site?.name === 'ferry' || isLead(site)
        ? say('Secured', '已占领')
        : join(say('Plots ', '地块 ') + used.length + '/' + limit, used.length === limit && say('Full', '已满'))
  const usesCamp = !townRecruitment(v, s)
  const forward = site && (keyVillage(site) || site.name === 'outpost')
  const rally =
    usesCamp && ours && forward
      ? place(
          team.rally === i ? say('Rally ✓', '集结 ✓') : say('Rally', '集结'),
          'rally',
          `title="${say('Send up to half a wave here while safe', '安全时至多半波增援在此集结')}"` +
            off(busy || !f.heroes[s].hp || team.rally === i || site.contested),
        )
      : ''
  const production =
    usesCamp && ours && (i < 0 || used.some((p) => p.kind === 'training' && online(p)))
      ? join(say('Reserves', '预备兵'), '+' + rate(f.size, team.supply.active) + perMinute())
      : ''
  const value =
    ours && site
      ? keyVillage(site)
        ? usesCamp && say('Forward waves', '前线增援')
        : site.name === 'outpost'
          ? say('Safe return', '安全回归')
          : site.name === 'keep'
            ? say('Volley with guards', '留兵齐射')
            : ''
      : ''
  const home = i < 0 && homeMark(v, s)
  const status = localActivity(f, s, i)
  const service = status || (ours && forward ? join(settlementText(site, true),
    !v.journey?.memory && site.prosperity === SETTLEMENTS[2] - 1 && !used.some(online) ? say('Build here to grow','建造后继续发展') :
      (site.prosperity ?? 0) < SETTLEMENTS[4] && trading(v, s, f.tick, i) && say('Trade ↑','商路 ↑'))
    : home || join(value, production))
  return (
    `<div><b>${fieldName(v, i)}</b> <span>${state}</span>${service ? '<small class="' + (status ? 'alarm' : home ? 'hearth' : '') + '">' + service + '</small>' : ''}</div>` +
    rally +
    guard
  )
}
export function leadCards(f: Frame, s: Side, selected: number) {
  const v = f.basin!
  return leads(v, s)
    .map((i) => {
      const p = v.sites[i],
        owner = ownerText(f, s, i)
      const output = siteProduction(f, s, i)
      const image = p.rescue ? 'releasedWagon' : p.name
      const label = v.journey ? output?.product ?? owner :
        p.rescue ? say('Rescued', '已营救') :
        p.spent ? say('Claimed', '已领取') :
        p.guarded ? say('Guarded', '有守卫') : owner
      const live = v.journey ? !!output?.status : p.owner === s
      const name = fieldName(v, i)
      return place(
        art(image, 0, p.owner, siteSeat(v,i)) + `<span>${name}</span><small>${label}</small>`,
        'lead/' + i,
        `${pressed(i === selected)} aria-label="${join(name, owner, label !== owner && label)}"`,
        !v.journey && p.spent ? 'claimed' : live ? 'live' : 'lead',
      )
    })
    .join('')
}
// A besieged town can have an entire ring of walls with the same delay.
// State that reason once and show what differs between the damaged buildings.
export function commonRepair(rows: Row[]) {
  const repairs = rows.filter(r => r.state === 'alert' && r.category === t('mend'))
  if (repairs.length < 2 || !repairs.every(r => r.badge === repairs[0].badge)) return
  const badge = repairs[0].badge
  return join(say(repairs.length + ' repairs', repairs.length + ' 处待修'), badge !== t('mend') && badge)
}

export function rowCard(f: Frame, s: Side, row: Row, selected: boolean, all: boolean, groupRepairs = false) {
  const v = f.basin!
  const title = `<span>${row.title}</span>`,
    icon = art(row.art, v.teams[s].era, s)
  const site = all ? join(siteName(v, row.site), row.category) : row.category
  const repair = groupRepairs && row.state === 'alert' && row.category === t('mend') && row.existing !== undefined
    ? v.buildings[row.existing] : undefined
  const condition = repair ? say('HP ', '耐久 ') + Math.ceil(repair.hp) + '/' + repair.max : ''
  const badge =
    row.badge === t('noCrew')
      ? say('No crew', '无人可派')
      : row.badge === t('repairFirst')
        ? say('Repair first', '先修复')
        : row.badge
  return place(
    icon + (all || row.key === row.art ? `<em>${site}</em>` : '') + title + `<small>${condition || badge}</small>`,
    'pick/' + row.key,
    `${pressed(selected)} aria-label="${join(!row.chooseSite && siteName(v, row.site), !row.chooseSite && stateName(v, s, row.site), row.category, row.title, row.badge, condition)}"`,
    row.state,
  )
}
export function lineFor(f: Frame, s: Side, i: number, tab: Tab, editing: number) {
  const v = f.basin!,
    team = v.teams[s],
    era = team.era
  const site = v.sites[i]
  if (editing >= 0) {
    const action = site?.name === 'keep' ? t('removePlot') : say('Replace', '改建')
    return join(action + ' ' + militaryName(v, v.buildings[editing].kind), say('Esc cancels', 'Esc 取消'))
  }
  if (tab === 'service') return say('I Bastion → II Fort → III Castle', 'I 堡垒 → II 要塞 → III 城堡')
  if (site?.name === 'keep') return say('One watchtower only', '仅可建一座瞭望塔')
  const full = structuresAt(v, s, i).length === workshopLimit(v, i, era)
  if (v.empire && site && (keyVillage(site) || site.name === 'outpost') && !full)
    return (site.prosperity ?? 0) < SETTLEMENTS[2] ?
      say('Town · 2nd ram from II · Rivals see your flag', '城镇 · II 起增训冲车 · 敌方将看到城旗') :
      say('Fortified · Secure towns support a second ram', '已筑墙 · 安全城镇可增训一辆冲车')
  return join(
    full
      ? say('Full · Pick a building to replace', '已满 · 可选择旧建筑改建')
      : i < 0 ? say('Pick 3 of 4 · Free walls from Era II', '四选三 · 时代 II 自动筑墙') :
      v.journey?.memory ? say('Safe time and trade grow a town','安居和贸易促进城镇成长') : say('Build here to grow a walled town','在此建造可发展为有城墙的城镇'),
    i >= 0 && era < 2 && say('+1 at III', 'III 加一位'),
  )
}
export const eraLabel = (era: number) => say('Era ', '时代 ') + roman[era]
