import { ARMIES, clock, type Army, type Frame, type Side } from './game/model'
import {
  ARMORS,
  CLASSES,
  EVENTS,
  FAMILIES,
  FINALS,
  PATHS,
  TECHNIQUES,
  WEAPONS,
  duration,
  family,
  majorFor,
  type Loadout,
  type EventName,
} from './game/content'
import { detail, supplyText, t, zh, type Word } from './i18n'
import type { LinkState } from './room'
import { icon, crown, type Glyph } from './view/icons'

export type Settings = { auto: boolean; reduced: boolean; audio: boolean }
export type Setup = {
  plan: Loadout
  drill?: EventName
  solo: boolean
  host: boolean
  size: Army
  code: string
  ready: boolean
  linked: LinkState
}

export const btn = (action: string, word: Word, primary = false, disabled = false) =>
  `<button type="button" data-act="${action}" class="btn ${primary ? 'gold' : ''}" ${disabled ? 'disabled' : ''}><span>${t(word)}</span></button>`
export const small = (act: string, glyph: Glyph, word: Word) =>
  `<button type="button" data-act="${act}" class="utility" aria-label="${t(word)}" title="${t(word)}">${icon(glyph)}</button>`

export function toolbar(audio: boolean) {
  const full = !!document.fullscreenElement
  return `<button class="language utility" data-act="language" aria-label="${t('toggleLanguage')}">${icon('globe')}<span>${zh ? 'English' : '简体中文'}</span></button>
  ${small('sound', audio ? 'sound' : 'mute', audio ? 'soundOff' : 'soundOn')}
  ${document.fullscreenEnabled ? small('screen', full ? 'windowed' : 'fullscreen', full ? 'windowed' : 'fullscreen') : ''}`
}

export function title() {
  const entry = (
    id: 'create' | 'join' | 'solo',
  ) => `<button type="button" class="btn entry ${id === 'create' ? 'gold' : ''}" data-act="${id}">
    ${icon(id)}<span>${t(id)}</span>${icon('arrow')}</button>`
  return `<div class="title-wrap">
    <h1 class="logo" aria-label="${t('title')}">${crown}
      ${zh ? '<strong class="cn">军团统帅</strong>' : '<strong>COMMANDER</strong><em><i></i>SIM<i></i></em>'}
    </h1>
    <div class="playtest-name">${t('playtest')}</div>
    <nav class="entries">${entry('create')}${entry('join')}${entry('solo')}</nav>
    <button type="button" data-act="help" class="help">${icon('book')}${t('controls')}</button>
  </div>`
}

export function panel(heading: Word, contents: string, exit = 'home', style = '') {
  return `<section class="panel ${style}" aria-labelledby="panel-heading" role="dialog" aria-modal="true">
   <div class="head"><h2 id="panel-heading">${t(heading)}</h2>${exit ? small(exit, 'x', 'close') : ''}</div>
   <div class="content">${contents}</div></section>`
}

export function toggle(id: 'auto' | 'reduced', checked: boolean) {
  return `<button type="button" class="toggle" data-act="${id}" role="switch" aria-checked="${checked}">
    <span><b>${t(id)}${id === 'auto' ? ' <kbd>F</kbd>' : ''}</b>
    <small>${t(id === 'auto' ? 'autoHelp' : 'reducedHelp')}</small></span>
    <i aria-hidden="true"></i></button>`
}

export function joiner(code: string) {
  return panel(
    'join',
    `<p>${t('enter')}</p><form id="codeform" autocomplete="off">
    <input name="code" id="code" maxlength="12" placeholder="– – – – – –" value="${code}" aria-label="${t('roomCode')}" spellcheck="false" autocapitalize="characters" inputmode="text">
    <p id="invalid" role="alert" hidden>${t('invalid')}</p>
    <button type="submit" class="btn gold"><span>${t('join')}</span></button></form>`,
  )
}

function fieldPlan(s: Setup) {
  const plan = s.plan
  const locked = s.ready && !s.host
  const select = (label: Word, values: readonly Word[], key: Word, small = false) =>
    `<label class="pick"><span>${t(label)}</span><select data-pick="${label}" ${locked ? 'disabled' : ''}>${values
      .map((v) => `<option value="${v}" ${key === v ? 'selected' : ''}>${t(v)}</option>`)
      .join('')}</select>${small ? '' : '<small>' + detail(key) + '</small>'}</label>`
  const options = FAMILIES.filter((k) => k !== family(plan.path))
  const index = PATHS.indexOf(plan.path)
  return `<section class="loadout"><h3>${t('outfit')}</h3>
      <div class="load-grid">${select('weapon', WEAPONS, plan.weapon)}${select('armor', ARMORS, plan.armor)}</div>
      ${select('specialty', CLASSES, plan.specialty)}
      <div class="choose-path"><b>${t('primary')}</b>
        <div class="paths">${FAMILIES.map(
          (k, i) =>
            `<div><small>${t(k)}</small>${PATHS.slice(i * 2, i * 2 + 2)
              .map(
                (
                  p,
                ) => `<button type="button" data-act="path" data-path="${p}" aria-pressed="${plan.path === p}" ${locked ? 'disabled' : ''}
          title="${detail(FINALS[PATHS.indexOf(p)])}"><i class="mark m-${p}"></i>${t(p)}</button>`,
              )
              .join('')}</div>`,
        ).join('')}</div>
        <p class="plan-preview">${t(FINALS[index])} → ${t(majorFor(plan.path))}</p>
      </div>
      ${select('secondary', options, plan.secondary, true)}
      <p class="tech-hint">${detail(TECHNIQUES[FAMILIES.indexOf(plan.secondary)])}</p>
      ${s.solo ? select('matchEvent', ['randomEvent', ...EVENTS], s.drill ?? 'randomEvent', true) : ''}
      <p class="plan-note">${t('presetTip')}</p>
    </section>`
}

export function lobby(s: Setup, auto: boolean) {
  const joined = s.linked === 'connected'
  const seat = (h: boolean) => {
    const me = h === s.host
    const label = h ? 'host' : 'guest'
    const status = h || joined ? (me ? 'you' : 'opponent') : 'waiting'
    return `<div class="seat ${h ? 'blue' : 'red'}"><span class="badge">${icon('people')}</span>
      <div><b>${t(status)}</b><small>${t(h ? 'blue' : 'red')} · ${t(label)}</small></div>
      ${h || s.ready ? icon('check') : ''}</div>`
  }
  const seatInfo = s.solo
    ? ''
    : `<div class="roomcode">
    <div><small>${t('roomCode')}</small><strong id="room-code">${s.code}</strong></div>
    ${small('copyCode', 'copy', 'copyCode')}
    <button class="link" data-act="copyLink">${t('copyLink')}</button></div>
    <div class="seats">${seat(true)}${seat(false)}</div>`
  const controls = s.host
    ? `<fieldset><legend>${t('size')}</legend><div class="segments">${ARMIES.map(
        (n) =>
          `<button type="button" data-act="size" data-n="${n}" aria-pressed="${n === s.size}">${n || t('duel')}</button>`,
      ).join('')}</div></fieldset>`
    : `<div class="fixed-size"><b>${t('size')}</b><strong>${s.size || t('duel')}</strong></div>`
  const go = s.host
    ? btn('start', 'start', true, !s.solo && (!joined || !s.ready))
    : btn('ready', s.ready ? 'unready' : 'readyUp', !s.ready)
  const hint = s.solo
    ? ''
    : s.host
      ? !joined
        ? t('share')
        : !s.ready
          ? t('waitReady')
          : ''
      : s.ready
        ? t('waitHost')
        : t('hostSize')
  return panel(
    s.solo ? 'solo' : 'private',
    `<div class="room-side">${seatInfo}
      ${controls}
      <div class="brief"><span class="badge">${icon(s.size ? 'create' : 'solo')}</span>
        <div><b>${t(s.size ? 'armyName' : 'duelName')} · ${t('arena')}</b>
        <p>${t(s.size ? 'objectiveArmy' : 'objectiveDuel')}</p>
        ${s.size ? `<p class="supply-rule">${supplyText(s.size)}</p>` : ''}
        <p>${t(s.size ? 'tipArmy' : 'tipDuel')}</p></div>
      </div>
      ${toggle('auto', auto)}
      ${hint ? `<p class="status" role="status">${hint}</p>` : ''}
      ${go}</div>${s.size ? fieldPlan(s) : ''}`,
    'home',
    s.size ? 'lobby basin-lobby' : 'lobby',
  )
}

export function guide() {
  const item = (label: string, key: Word) => `<div><dt>${label}</dt><dd>${t(key)}</dd></div>`
  const row = (label: Word, words: Word[]) =>
    `<article><h3>${t(label)}</h3>${words.map((w) => `<p>${t(w)}</p>`).join('')}</article>`
  return panel(
    'controls',
    `<div class="guide-layout">
    <div><h3>${t('keys')}</h3><dl>
      ${item('W A S D', 'walk')}${item('Shift + W A S D', 'march')}${item(t('mouse'), 'target')}
      ${item(t('leftClick') + ' / J', 'attackInfo')}${item(t('rightClick') + ' / K', 'blockInfo')}
      ${item(t('space'), 'dashInfo')}${item('Q', 'bashInfo')}${item('E', 'rushInfo')}${item('R', 'hornInfo')}
      ${item('F', 'auto')}${item('1 / 2 / 3', 'explainOrders')}${item('4', 'pinKey')}${item('T', 'tKey')}${item('G', 'use')}${item(t('scroll') + ' / ±', 'zoom')}${item('Esc', 'menu')}
    </dl><article class="order-guide"><h3>${t('orders')}</h3><p>${t('ordersTip')}</p></article></div>
    <div class="tips">${row('trackpad', ['moveTip', 'autoTip'])}${row('combat', ['guardTip', 'powerTip', 'axeTip'])}${row('army', ['campTip', 'respawnTip', 'winTip'])}${row('goals', ['dispatchTip', 'goalsTip', 'buildTip'])}${row('primary', ['pathTip', 'rankTip', 'worldTip'])}</div>
  </div>`,
    'closeHelp',
    'guide',
  )
}

export function pause(solo: boolean, settings: Settings, host: boolean) {
  return panel(
    solo ? 'paused' : 'menu',
    `${solo ? '' : `<p class="status">${t('unpaused')}</p>`}
   ${toggle('auto', settings.auto)}${toggle('reduced', settings.reduced)}
   ${btn('resume', 'resume', true)}${btn('help', 'controls')}
   ${host ? btn('change', solo ? 'changeSize' : 'backToLobby') : ''}
   <button type="button" class="link" data-act="leave">${t('leaveGame')}</button>`,
    'resume',
  )
}

export function confirmLeave(solo: boolean, reset: boolean) {
  return panel(
    'confirmLeave',
    `<p>${t(solo ? 'endSolo' : reset ? 'endRound' : 'endRoom')}</p>
    ${btn('cancel', 'cancel', true)}${reset ? btn('endRound', solo ? 'changeSize' : 'backToLobby') : btn('home', 'leaveGame')}`,
    'cancel',
  )
}

export function results(f: Frame, side: Side, solo: boolean, again: boolean, other: boolean, host: boolean) {
  const result = f.outcome === 'draw' ? 'draw' : f.outcome === side ? 'victory' : 'defeat'
  const detail: Word =
    f.tick >= duration(f.size) * 60
      ? 'timeUp'
      : result === 'draw'
        ? 'tied'
        : result === 'victory'
          ? f.size
            ? 'victoryArmy'
            : 'victoryDuel'
          : f.size
            ? 'defeatArmy'
            : 'defeatDuel'
  const stat = (text: Word, n: number | string) => `<div><b>${n}</b><small>${t(text)}</small></div>`
  const team = f.basin?.teams[side]
  return panel(
    result,
    `<p>${t(detail)}</p>
    <div class="stats">${f.size ? stat('kills', f.heroes[side].kills) : ''}${stat('time', clock(f.tick / 60))}${f.size ? stat('downs', f.heroes[side].downs) : ''}</div>
    ${
      team
        ? `<div class="stats recap">${stat('sitesTaken', team.captures)}${stat('rescued', team.rescues)}${stat('parries', team.parries)}
        ${stat('firstArchers', team.firstBow ? clock(team.firstBow / 60) : '—')}</div>
        ${
          team.captain >= 0
            ? `<p class="captain">${t('captain')} №${team.captain + 1} · ${t(f.armies[side][team.captain].kind ?? 'warrior')} · ${t('merit')} ${team.exploits}
        ${team.captainKills ? ' · ' + t('captainDowns') + ' ' + team.captainKills : ''}
        ${team.captainRescues ? ' · ' + t('rescued') + ' ' + team.captainRescues : ''}
        ${team.captainStands ? ' · ' + t('lastStand') : ''}</p>`
            : ''
        }`
        : ''
    }
    ${btn('again', solo ? 'againSolo' : again ? 'awaitAgain' : other ? 'accept' : 'again', true, again)}
    ${host ? btn('change', solo ? 'changeSize' : 'backToLobby') : ''}
    <button class="link" data-act="home">${t(solo ? 'home' : 'leave')}</button>`,
    '',
    'results ' + result,
  )
}
