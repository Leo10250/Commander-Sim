import { details as legendDetails } from './view/legendDetails'
import { fordLobby, fordResult } from './view/fordLobby'
import { attackShape } from './game/weapons'
import { armoring, recoverRate } from './game/skillRules'
import { thumbnail } from './view/scenery'
import { miniFigure } from './view/basinArt'
import { join, say, pct, rateChange, siteName } from './view/insight'
import { seniority } from './game/doctrine'
import { eraName } from './view/reference'
import { growthRecap, growthRule } from './view/growth'
import { CAMP_HP, ARMIES, clock, type Army, type Frame, type Side } from './game/model'
import { ARMORS, CLASSES, EVENTS, WEAPONS, duration, type Loadout, type EventName } from './game/content'
import { detail, supplyText, t, zh, type Word } from './i18n'
import type { LinkState } from './room'
import {worldTrial} from './game/worldTrial'
import {worldLobby} from './view/worldTrials'
import {heartTrial} from './game/heart'
import {heartLobby} from './view/heartTrials'
import {wealthTrial} from './game/wealth'
import {wealthLobby} from './view/wealthTrials'
import {roadTrial} from './game/crossing'
import {roadLobby} from './view/roadTrials'
import {armyTrial,deadTrial,formationTrial,godTrial,harvestTrial,walkingTrial,type Trial} from './game/warTrial'
import { armyLobby } from './view/armyTrials'
import { godLobby } from './view/godTrials'
import { harvestLobby } from './view/harvestTrials'
import { walkingLobby } from './view/walkingTrials'
import { unlivingLobby } from './view/unlivingTrials'
import { formationStart } from './view/formationTrials'
import { dragonStart } from './view/dragonTrials'
import { library, libraryTitle } from './view/library'
import { guidance } from './view/guidance'
import { icon, crown, sigil, type Glyph } from './view/icons'

export type Settings = { auto: boolean; reduced: boolean; audio: boolean }
export type Setup = {
  plan: Loadout
  drill?: EventName | 'intro' | 'crisis'
  solo: boolean
  host: boolean
  size: Army
  growth?: true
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

export function title(campaign='') {
  const entry = (
    id: 'create' | 'join' | 'solo',
  ) => `<button type="button" class="btn entry ${id === 'solo' ? 'gold' : ''}" data-act="${id}">
    ${icon(id)}<span>${t(id)}</span>${icon('arrow')}</button>`
  return `<div class="title-wrap">
    <h1 class="logo" aria-label="${t('title')}">${crown}
      ${zh ? '<strong class="cn">军团统帅</strong>' : '<strong>COMMANDER</strong><em><i></i>SIM<i></i></em>'}
    </h1>
    <div class="playtest-name"><i></i> ${t('playtest')} <i></i></div>
    <nav class="entries">${campaign}${entry('solo')}${import.meta.env.DEV||import.meta.env.MODE==='war'?
      '<button type="button" class="btn entry" data-act="ford">'+icon('solo')+'<span>'+say('Kingsford · 120 vs 120','王渡桥 · 120 对 120')+'</span>'+icon('arrow')+'</button>':''}${entry('create')}${entry('join')}</nav>
    <div class="help-links"><button type="button" data-act="help" class="help">${icon('solo')}${t('controls')}</button>
    <button type="button" data-act="library" class="help">${icon('book')}${libraryTitle()}</button></div>
  </div>`
}

export function panel(heading: Word, contents: string, exit = 'home', style = '') {
  return `<section class="panel ${style}" aria-labelledby="panel-heading" role="dialog" aria-modal="true">
   <div class="head"><h2 id="panel-heading">${t(heading)}</h2>${exit ? small(exit, 'x', 'close') : ''}</div>
   <div class="content">${contents}</div></section>`
}

export function toggle(id: 'auto' | 'reduced', checked: boolean) {
  return `<button type="button" class="toggle" data-act="${id}" role="switch" aria-checked="${checked}">
    <span><b>${t(id)}${id === 'auto' ? ' <kbd>O</kbd>' : ''}</b>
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

function pick(label: Word, values: readonly Word[], key: Word, locked = false) {
  return `<label class="pick"><span>${t(label)}</span><select data-pick="${label}" ${locked ? 'disabled' : ''}>${values
    .map((v) => `<option value="${v}" ${key === v ? 'selected' : ''}>${t(v)}</option>`)
    .join('')}</select></label>`
}
function fieldPlan(s: Setup) {
  const { plan } = s
  const locked = s.ready && !s.host
  const side = s.host ? 0 : 1
  const { weapon, armor, specialty } = plan
  const base = attackShape({ weapon, back: 0 }, 'light')
  const metric = (label: string, value: number | string) =>
    `<div><strong>${value}</strong><small>${label}</small></div>`
  const take = Math.round((armoring(armor) - 1) * 100)
  const rate = Number((base.recovery * recoverRate(armor)).toFixed(2))
  const skill = {
    berserker: 'attack',
    warlord: 'horn',
    guardian: 'bash',
    assassin: 'dash',
    ranger: 'rush',
  } as const
  return `<section class="loadout ${s.host ? 'blue' : 'red'}">
    <div class="armory">
      <div class="mannequin" aria-hidden="true"><div></div>${miniFigure(weapon, side, false, 0, true, plan)}</div>
      <div class="profile">
        <h3>${s.solo && s.growth && !s.drill?say('Adventurer equipment','冒险者装备'):t('outfit')}</h3>
        <div class="kit-stats">${metric(say('Light hit', '轻击伤害'), Math.round(base.damage))}${metric(say('Reach', '攻击距离'), base.reach)}${metric(say('Recovery', '收招'), rate + t('sec'))}</div>
      </div>
    </div>
    <div class="armory-options">
     <div>${sigil(weapon === 'bow' ? 'shot' : 'attack')}<div>${pick('weapon', WEAPONS, weapon, locked)}<small>${detail(weapon)}</small></div></div>
     <div>${sigil('block')}<div>${pick('armor', ARMORS, armor, locked)}<small>${join(detail(armor), take !== 0 && say('Damage taken ', '受到伤害 ') + (take > 0 ? '+' : '') + take + '%')}</small></div></div>
     <div>${sigil(skill[specialty])}<div>${pick('specialty', CLASSES, specialty, locked)}<small>${detail(specialty)}</small></div></div>
    </div>
    <div class="plan-note"><div aria-hidden="true">${miniFigure('knight', side)}${miniFigure('mage', side)}${miniFigure('orc', side)}</div><span>${t('choiceTip')}</span></div>
   </section>`
}

export function warLobby(trial:Trial,campaign='') {
  if(trial==='ford')return fordLobby()
  if(worldTrial(trial))return panel('solo',campaign+worldLobby(trial)+btn('start','start',true),'home','lobby war-lobby dragon-lobby legion-lobby world-lobby')
  if(heartTrial(trial))return panel('solo',heartLobby(trial)+btn('start','start',true),'home','lobby war-lobby dragon-lobby legion-lobby')
  if(wealthTrial(trial))return panel('solo',wealthLobby(trial)+btn('start','start',true),'home','lobby war-lobby dragon-lobby legion-lobby')
  if(roadTrial(trial))return panel('solo',roadLobby(trial)+btn('start','start',true),'home','lobby war-lobby dragon-lobby legion-lobby')
  if(armyTrial(trial))return panel('solo',armyLobby(trial)+btn('start','start',true),'home','lobby war-lobby dragon-lobby legion-lobby')
    .replace('>'+t('solo')+'</h2>','>'+say('The Impossible Army','不可能的军团')+'</h2>')
  if(godTrial(trial))return panel('solo',godLobby(trial)+btn('start','start',true),'home','lobby war-lobby dragon-lobby legion-lobby')
    .replace('>'+t('solo')+'</h2>','>'+say('The Forgotten Gods','被遗忘的诸神')+'</h2>')
  if(harvestTrial(trial))return panel('solo',harvestLobby(trial)+btn('start','start',true),'home','lobby war-lobby dragon-lobby legion-lobby')
    .replace('>'+t('solo')+'</h2>','>'+say('The Harvesters','收割者')+'</h2>')
  if(walkingTrial(trial))return panel('solo',walkingLobby(trial)+btn('start','start',true),'home','lobby war-lobby dragon-lobby legion-lobby')
    .replace('>'+t('solo')+'</h2>','>'+say('The Walking Kingdoms','行走的王国')+'</h2>')
  if(deadTrial(trial))return panel('solo',unlivingLobby(trial)+btn('start','start',true),'home','lobby war-lobby dragon-lobby legion-lobby')
    .replace('>'+t('solo')+'</h2>','>'+say('Kingdoms of the Unliving','不死诸国')+'</h2>')
  if(formationTrial(trial))return panel('solo',formationStart(trial)+btn('start','start',true),'home','lobby war-lobby dragon-lobby legion-lobby')
    .replace('>'+t('solo')+'</h2>','>'+say('The Living Legion','不朽军团')+'</h2>')
  if(trial!=='den' && trial!=='camp' && trial!=='stockade' && trial!=='company'){
    return panel('solo',dragonStart(trial)+btn('start','start',true),'home','lobby war-lobby dragon-lobby')
      .replace('>'+t('solo')+'</h2>','>'+say('The Age of Dragons','巨龙时代')+'</h2>')
  }
  const names = {
    den:say('Wolf Den','狼穴'), camp:say('Raider Camp','流寇营地'),
    stockade:say('Orc Stockade','兽人战寨'), company:say('Your Company','混编战团')
  }
  const {title,hint} = {
    den:{title:say('The hunt','月下围猎'),
      hint:say('You are alone. Turn as the wolves crouch. Clear the den and stand inside to recruit four wolf riders.',
        '孤身迎战。狼群伏低时转向闪避。消灭守卫后留在圈内，四名狼骑兵将加入队伍。')},
    camp:{title:say('Into the smoke','烟中伏击'),
      hint:say('Watch for iron jaws in the smoke. Dodge as they open. Defeat the raiders and press F in the square to recruit motor raiders.',
        '烟中藏着捕兽夹。铁齿张开时闪避。击败流寇后在广场按 F，招募机动突击兵。')},
    stockade:{title:say('The third beat','三声战鼓'),
      hint:say('Four knights ride with you. Get to the drummer or step out of the charge. Clear the square and press F to recruit giants.',
        '四名骑士与你并肩作战。打断战鼓或侧移躲开冲锋。夺下广场后按 F 招募巨人。')},
    company:{title:say('Turn their tactics against them','以彼之道'),
      hint:say('Lead wolf riders, motor raiders and giants against the stockade. Watch where the giants throw their prey when a trap is nearby.',
        '率领狼骑兵、机动突击兵和巨人攻打兽人战寨。附近有捕兽夹时，看看巨人会把猎物扔到哪里。')}
  }[trial]
  const actors = {
    den:['wolf','wolf','wolf'], camp:['raider','raiderBow','raider'],
    stockade:['invader','warDrummer','chief'], company:['wolfRider','giant','outrider']
  } as const
  const choices=Object.entries(names).map(([id,name])=>
    `<button type="button" data-act="trial" data-trial="${id}" aria-pressed="${id===trial}">${name}</button>`).join('')
  return panel('solo',`<div class="segments">${choices}</div>
    <div class="war-scene" data-scene="${trial}">${actors[trial].map(id=>miniFigure(id,0,trial!=='company')).join('')}</div>
    <div class="brief"><div><b>${say('The Art of War','兵法')} · ${title}</b><p>${hint}</p></div></div>
    <p>${say('WASD move · Click attack · Space dodge · Tab command','WASD 移动 · 点击攻击 · 空格闪避 · Tab 指挥')}</p>
    ${btn('start','start',true)}`,'home','lobby war-lobby')
}

export function lobby(s: Setup, auto: boolean, campaign='') {
  const joined = s.linked === 'connected'
  const soloGrowth = s.solo && s.growth && !s.drill
  const seat = (h: boolean) => {
    const me = h === s.host
    const label = h ? 'host' : 'guest'
    const status = h || joined ? (me ? 'you' : 'opponent') : 'waiting'
    return `<div class="seat ${h ? 'blue' : 'red'}"><span class="seat-portrait">${miniFigure('warrior', h ? 0 : 1)}</span>
      <div><b>${t(status)}</b><small>${t(h ? 'blue' : 'red')} · ${t(label)}</small></div>
      ${h || s.ready ? '<span class="seat-ready" title="' + t('ready') + '">' + icon('check') + '</span>' : '<i></i>'}</div>`
  }
  const seatInfo = s.solo
    ? ''
    : `<div class="roomcode">
    <div><small>${t('roomCode')}</small><strong id="room-code">${s.code}</strong></div>
    ${small('copyCode', 'copy', 'copyCode')}
    <button class="link" data-act="copyLink">${t('copyLink')}</button></div>
    <div class="seats two-seats">${seat(true)}${seat(false)}</div>`
  const controls = s.host
    ? `<fieldset><legend>${t('size')}</legend><div class="segments">${ARMIES.map(
        (n) =>
          `<button type="button" data-act="size" data-n="${n}" aria-pressed="${!s.growth && n === s.size}">${n || t('duel')}</button>`,
      ).join('')}<button type="button" data-act="size" data-n="growth" aria-pressed="${!!s.growth}">${t('growthTrial')}</button></div></fieldset>`
    : `<div class="fixed-size"><b>${t('size')}</b><strong>${s.growth ? t('growthTrial') : s.size || t('duel')}</strong></div>`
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
    `<div class="room-side">${s.solo ? campaign : seatInfo}
      <div class="brief"><span class="arena-art">${s.size ? thumbnail('capital', 1, 2) : miniFigure('sword', 1, false, 0, true)}</span>
        <div><b>${soloGrowth ? t('playtest') : join(t(s.size ? 'armyName' : 'duelName'), t('arena'))}</b>
        <p>${t(soloGrowth ? 'objectiveSoloGrowth' : s.size ? 'objectiveArmy' : 'objectiveDuel')}</p>
        ${s.size ? '' : `<p>${t('tipDuel')}</p>`}</div>
      </div>
      <div class="setup-size">${controls}${soloGrowth ? `<p class="supply-rule growth-rule"><b>${say('Start alone · Form a company · Unite the frontier','孤身启程 · 结交伙伴 · 统一边境')}</b>${say('Choose a specific first event to start with an army.','指定首个事件即可率军开局。')}</p>` : s.growth ? growthRule() : s.size ? `<p class="supply-rule">${supplyText(s.size)}</p>` : ''}</div>
      ${s.solo && s.size ? `<div class="drill">${pick('matchEvent', ['randomEvent', 'crisis', 'giants', 'blood', 'intro', ...EVENTS.filter(k=>k!=='blood'&&k!=='giants')], s.drill ?? 'randomEvent')}</div>` : ''}
      ${soloGrowth ? `<p class="relic-hint"><b>◆ ${say('WASD to move. Click to strike.', 'WASD 移动，点击攻击。')}</b> ${t('fieldCommandTip')}</p>` :
        s.size ? `<p class="relic-hint"><b>◆ ${say('Living Kingdoms', '生长的王国')}</b> ${say('B builds your kingdom. G sets the home guard. M sends scouts. Look for relics in ruins and dragon territory. Crises persist until resolved.', '按 B 建造，G 分配守军，M 派斥候。遗迹、圣坛和巨龙领地可获得奇珍。危机持续至解决。')}</p>` : ''}
      ${toggle('auto', auto)}
      <div class="go">${hint ? `<p class="status" role="status">${hint}</p>` : ''}
      ${go}</div></div>${s.size ? fieldPlan(s) : ''}`,
    'home',
    s.size ? 'lobby basin-lobby' : 'lobby',
  )
}

export function guide() {
  const item = (label: string, key: Word) => `<div><dt><kbd>${label}</kbd></dt><dd>${t(key)}</dd></div>`
  const row = (label: string, words: Word[]) =>
    `<article><h3>${label}</h3>${words.map((w) => `<p>${t(w)}</p>`).join('')}</article>`
  const entry = (image: string, label: string, short: string) =>
    `<li>${image}<div><b>${label}</b><span>${short}</span></div></li>`
  const samples = (...examples: string[]) => `<ul class="manual-examples">${examples.join('')}</ul>`
  const pages = [
    {
      label: t('combat'),
      art: miniFigure('sword', 0, false, 0, true),
      keys: [
        item('W A S D', 'walk'),
        item(t('mouse'), 'target'),
        item(t('leftClick') + ' / J', 'attackInfo'),
        item(t('rightClick') + ' / K', 'blockInfo'),
        item(t('space'), 'dashInfo'),
        item('Q', 'bashInfo'),
        item('E', 'rushInfo'),
        item('R', 'hornInfo'),
        item('F', 'adventureUse'),
        item('I', 'inspectSkills'),
        item('O', 'auto'),
        item(t('scroll') + ' / ±', 'zoom'),
        item('Esc', 'menu'),
      ],
      advice:
        row(t('trackpad'), ['moveTip', 'autoTip']) +
        row(say('Read the attack', '看准出手时机'), ['guardTip', 'powerTip', 'axeTip']),
    },
    {
      label: t('army'),
      aside: row(t('dispatch'), ['fieldCommandTip', 'mapGuide', 'dispatchTip']),
      art: miniFigure('archer'),
      keys: [
        item('Shift + W A S D', 'march'),
        item('Tab', 'fieldCommandKey'),
        item('1 / 2 / 3', 'explainOrders'),
        item('4', 'pinKey'),
        item('M', 'mKey'),
        item('T', 'tKey'),
        item('Z', 'supplyKey'),
      ],
      advice:
        row(t('orders'), ['ordersTip']) +
        row(say('Hold your camp', '守住主营'), ['campTip', 'respawnTip', 'winTip']),
    },
    {
      label: say('Building', '建造'),
      aside: samples(
        entry(thumbnail('barracks', 0, 0), t('barracks'), say('Protect nearby soldiers', '强化附近部队攻防')),
        entry(thumbnail('training', 0, 0), t('training'), say('Raise a larger army', '招募更多士兵')),
        entry(thumbnail('smith', 0, 0), t('smith'), say('Equip the whole army', '全军换装')),
        entry(thumbnail('tower', 0, 0), t('tower'), say('Automatic fire near the site', '自动攻击附近敌人')),
        entry(
          thumbnail('ferry', 0, 0),
          t('ferry'),
          say('B → Ferry raid · Cross in 4s after gathering', '按 B 选渡河突袭，集结后 4 秒渡河'),
        ),
      ),
      art: thumbnail('castle', 0, 2),
      keys: [item('B', 'buildingAction'), item('F', 'use'), item('X', 'editKey'), item('Z', 'supplyKey')],
      advice:
        row(t('goals'), ['goalsTip', 'buildingGuide', 'buildTip']) +
        row(say('From bastion to castle', '从堡垒到城堡'), ['upgradeGuide', 'editTip']),
    },
    {
      label: say('Eras & events', '时代与事件'),
      aside: samples(
        entry(miniFigure('knight'), t('industry'), say('Tank or UFO · Siege burst', '坦克或飞碟 · 破城炮击')),
        entry(miniFigure('mage'), t('arcane'), say('Wizard or dragon · Echo', '巫师或巨龙 · 奥术回响')),
        entry(miniFigure('orc'), t('savage'), say('Troll or titan · War cry', '巨魔或泰坦 · 战吼')),
      ),
      art: miniFigure('dragon'),
      keys: [
        item('C', 'lineageAction'),
        item('H', 'relicAction'),
        item('V', 'salvageAction'),
        item('L', 'bookAction'),
      ],
      advice:
        row(t('primary'), ['pathTip', 'rankTip']) +
        row(say('Watch the sky', '留意天色'), ['worldTip', 'moonGuide', 'discoveryGuide']),
    },
  ]
  return panel(
    'controls',
    `<nav class="manual-choices" aria-label="${t('controls')}">
    ${pages.map(({ label, art }, i) => `<button type="button" data-manual="${i}" aria-controls="manual-${i}" aria-pressed="${i === 0}">${art}${label}</button>`).join('')}
  </nav><div class="manual-body">${pages.map(({ keys, advice, aside }, i) => `<section class="guide-layout" id="manual-${i}" ${i ? 'hidden' : ''}><div><h3>${t('keys')}</h3><dl>${keys.join('')}</dl>${aside ?? ''}</div><div class="tips">${advice}</div></section>`).join('')}</div>`,
    'closeHelp',
    'guide',
  )
}
export function readGuide(button: HTMLButtonElement) {
  const root = button.closest('.guide')
  if (!root) return
  for (const key of root.querySelectorAll('[data-manual]'))
    key.setAttribute('aria-pressed', String(key === button))
  for (const sheet of root.querySelectorAll<HTMLElement>('.guide-layout'))
    sheet.hidden = sheet.id !== button.getAttribute('aria-controls')
  root.querySelector('.manual-body')?.scrollTo(0, 0)
}

export function pause(solo: boolean, settings: Settings, host: boolean, campaign='') {
  return panel(
    solo ? 'paused' : 'menu',
    `${solo ? '' : `<p class="status">${t('unpaused')}</p>`}
   ${toggle('auto', settings.auto)}${toggle('reduced', settings.reduced)}
   <div class="tip-controls"><button class="link" data-act="guidance" role="switch" aria-checked="${guidance.enabled}">${t('guidance')} · ${t(guidance.enabled ? 'on' : 'off')}</button>
   <button class="link" data-act="resetTips">${t('resetTips')}</button></div>
   ${btn('resume', 'resume', true)}${solo ? campaign : ''}${btn('help', 'controls')}
   ${host ? btn('change', solo ? 'changeSize' : 'backToLobby') : ''}
   <button type="button" class="link" data-act="leave">${t('leaveGame')}</button>`,
    'resume',
  )
}

export function confirmLeave(solo: boolean, reset: boolean, campaign='') {
  if (solo && campaign) return panel(
    'confirmLeave',
    `<p>${say('Save before leaving your kingdom?', '离开前要保存王国进度吗？')}</p>
    ${campaign}${btn('cancel', 'cancel', true)}
    <button type="button" class="link" data-act="${reset?'endRound':'home'}">${reset?
      say('Change setup without saving','不保存，调整设置'):say('Leave without saving','不保存，直接离开')}</button>`,
    'cancel',
  )
  return panel(
    'confirmLeave',
    `<p>${t(solo ? 'endSolo' : reset ? 'endRound' : 'endRoom')}</p>
    ${btn('cancel', 'cancel', true)}${reset ? btn('endRound', solo ? 'changeSize' : 'backToLobby') : btn('home', 'leaveGame')}`,
    'cancel',
  )
}

function honor(f: Frame, s: Side) {
  const team = f.basin!.teams[s]
  const slot = team.captain
  const unit = f.armies[s][slot]
  if (slot < 0 || !unit || !team.exploits) return ''
  const kind = unit.kind ?? 'warrior'
  const level = seniority({ merit: team.exploits })
  const rank = level ? t(level === 2 ? 'elite' : 'veteran') : say('Soldier', '士兵')
  const achievements = join(
    team.captainKills > 0 && t('captainDowns') + ' ' + team.captainKills,
    team.captainRescues > 0 && t('rescued') + ' ' + team.captainRescues,
    team.captainStands > 0 && t('lastStand'),
  )
  return `<div class="captain">
    <i>${miniFigure(kind, s)}</i>
    <div><small>${t('captain')} · №${team.captainSerial}</small>
     <strong>${t(kind)} · ${rank}</strong>
     ${achievements ? '<span>' + achievements + '</span>' : ''}
    </div>
    <div class="service"><strong>${team.exploits}</strong><span>${t('merit')}</span></div>
    <small>${say('4 Veteran · 10 Elite · Honors last one battle', '4 点老兵 · 10 点精锐 · 荣誉仅限本局')}</small>
  </div>`
}
function turningPoints(f: Frame, s: Side) {
  const v = f.basin
  if (!v?.record) return ''
  const e = s ? 0 : 1,
    team = v.record[s],
    rival = v.record[e]
  const home = !!team.breach
  const hit = team.breach ?? rival.breach,
    loss = team.setback
  const lines: { at: number; what: string; detail: string }[] = []
  for (const side of [s, e] as const) {
    const { legend: legacy, primary, path, chosenAt } = v.teams[side]
    if (primary && chosenAt) lines.push({
      at: chosenAt,
      what: side === s ? say('Your civilization', '我方文明') : say('Enemy civilization', '敌方文明'),
      detail: join(t(primary), !!path && t(path)),
    })
    if (legacy) lines.push({
      at: legacy.since,
      what: side === s ? say('Your relic', '我方奇珍') : say('Enemy relic', '敌方奇珍'),
      detail: legendDetails(legacy.id).name,
    })
  }
  if (hit)
    lines.push({
      at: hit.at,
      what: home ? say('Home first hit', '我方主营首次受创') : say('Enemy camp first hit', '敌方主营首次受创'),
      detail: join(
        say('Ground', '地面兵力') +
          ' ' +
          (home ? hit.ground : hit.attackers) +
          ' / ' +
          (home ? hit.attackers : hit.ground),
        !hit.posts && say('Posts lost', '外防全失'),
      ),
    })
  if (team.empty !== undefined)
    lines.push({
      at: team.empty,
      what: say('First empty reserve', '预备兵首次耗尽'),
      detail: say('Recruited', '累计征募') + ' +' + v.teams[s].supply.produced + say(' total', ''),
    })
  if (loss)
    lines.push({
      at: loss.at,
      what: join(
        loss.site === -2 ? say('Several sites', '多处据点') : siteName(v, loss.site),
        say('Training camp offline', '训练营停产'),
      ),
      detail: rateChange(f.size, loss.from, loss.to, true),
    })
  const ledger = f.growth ? growthRecap(f, s)
    : `<header><b>${say('Army losses', '军队阵亡')}</b><strong>${say('You', '我方')} ${team.losses} / ${say('Enemy', '敌方')} ${rival.losses}</strong></header>`
  return `<div class="turning">${ledger}${lines
    .sort((a, b) => a.at - b.at)
    .map(
      (line) => `<div><time>${clock(line.at / 60)}</time><span>${line.what}</span><b>${line.detail}</b></div>`,
    )
    .join('')}</div>`
}
export function results(f: Frame, side: Side, solo: boolean, again: boolean, other: boolean, host: boolean) {
  if(f.basin?.ford)return fordResult(f)
  const result = f.outcome === 'draw' ? 'draw' : f.outcome === side ? 'victory' : 'defeat'
  const detail: Word =
    !(solo && f.growth) && f.tick >= duration(f.size) * 60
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
    ${
      team
        ? `<div class="verdict"><span>${join(eraName(team.era), team.phase >= 2 && team.path ? t(team.path) : team.phase >= 1 && team.primary ? t(team.primary) : '')}</span>
       <span>${say('Camp', '主营')} ${pct(f.camps[side] / CAMP_HP)} · ${say('Enemy', '敌方')} ${pct(f.camps[side ? 0 : 1] / CAMP_HP)}</span></div>`
        : ''
    }
    <div class="stats">${f.size ? stat('kills', f.heroes[side].kills) : ''}${stat('time', clock(f.tick / 60))}${f.size ? stat('downs', f.heroes[side].downs) : ''}</div>
    ${
      team
        ? `<div class="stats recap">${stat('sitesTaken', team.captures)}${stat('rescued', team.rescues)}${stat('parries', team.parries)}
        ${stat('firstArchers', team.firstBow ? clock(team.firstBow / 60) : '—')}</div>
        ${turningPoints(f, side)}
        ${honor(f, side)}
        <button type="button" class="recap-book" data-act="library">${icon('book')} ${libraryTitle()}${library.acquired ? ' +' + library.acquired : ''} ${icon('arrow')}</button>`
        : ''
    }
    <div class="result-actions">
    ${btn('again', solo ? 'againSolo' : again ? 'awaitAgain' : other ? 'accept' : 'again', true, again)}
    ${host ? btn('change', solo ? 'changeSize' : 'backToLobby') : ''}
    </div><button class="link" data-act="home">${t(solo ? 'home' : 'leave')}</button>`,
    '',
    'results ' + result,
  )
}
