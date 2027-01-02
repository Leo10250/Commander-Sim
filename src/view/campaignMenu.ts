import type { SaveInfo } from '../campaignStore'
import { dayNumber } from '../game/campaignTime'
import { clock } from '../game/model'
import { say, zh } from '../i18n'
import { miniFigure } from './basinArt'
import { icon } from './icons'
import { eraName } from './reference'
import { thumbnail } from './scenery'
import './campaignMenu.css'

// Town names, journal entries and error messages are plain text.
const escapeText=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const problemLine=(s:string)=>`<div class="campaign-problem" role="alert">${escapeText(s)}</div>`
function elapsed(tick:number){
  const seconds=Math.floor(tick/60)
  return seconds<3600 ? clock(seconds) : Math.floor(seconds/3600)+':'+clock(seconds%3600).padStart(5,'0')
}
export function progress(m:SaveInfo){
  const day=dayNumber(m.tick)
  const home=m.home||say(m.towns?'Your kingdom':'On the road',m.towns?'你的王国':'旅途中')
  return escapeText(home)+' · '+say('Day '+day,'第 '+day+' 天')+' · '+elapsed(m.tick)
}
export function stamp(meta:SaveInfo){
  const date=new Date(meta.savedAt)
  if(!Number.isFinite(date.getTime()))return ''
  const time=date.toLocaleTimeString(zh?'zh-CN':'en-US',{hour:'numeric',minute:'2-digit',second:'2-digit'})
  if(date.toDateString()===new Date().toDateString())return time
  return date.toLocaleDateString(zh?'zh-CN':'en-US',{month:'short',day:'numeric'})+' · '+time
}

export function expeditionLabel(mode:SaveInfo['expedition']){
  return mode==='war'?say('Rival kingdoms · PvP','两国交战 · 玩家对战'):
    mode==='peace'?say('Allied kingdoms','两国结盟'):say('One shared kingdom','共同治国')
}

export function campaignContinue(meta?:SaveInfo,pending=false,problem=''){
  const alert=problem?problemLine(problem):''
  if(!meta)return alert||(pending?`<div class="campaign-loading" role="status">${say('Checking for a save…','正在查找存档…')}</div>`:'')
  const era=Math.min(3,Math.max(0,meta.era))
  const summary=eraName(era)+' · '+say(meta.towns+(meta.towns===1?' town':' towns'),meta.towns+' 座城镇')
  const art=meta.towns?thumbnail('capital',0,era):miniFigure('knight',0)
  const together=!!meta.expedition
  const story=together?expeditionLabel(meta.expedition):meta.story?escapeText(meta.story):summary
  const title=together?say('Continue co-op','继续双人征程'):say('Continue kingdom','继续征程')
  const saved=say(meta.manual?'Saved':'Autosaved',meta.manual?'已保存':'自动保存')+' · '+stamp(meta)
  return `<button type="button" data-act="${together?'continueExpedition':'continueKingdom'}" class="campaign-continue ui-button" ${pending?'disabled aria-busy="true"':''}
      title="${[progress(meta),summary,together?expeditionLabel(meta.expedition):meta.story&&story,saved].filter(Boolean).join('&#10;')}">
    ${art}
    <span class="campaign-record">
      <strong>${pending?say('Opening save…','正在读取存档…'):title}</strong>
      <span>${progress(meta)}</span>
      <span class="campaign-story">${story}</span>
    </span>
    ${meta.story?`<span class="campaign-era">${summary}</span>`:''}
    ${icon('arrow')}
  </button>${alert}`
}

export function campaignPause(meta?:SaveInfo,pending=false,problem='',replacing=false,together=false,reset=false){
  const protectedRun=replacing&&meta
  const label=pending?say('Saving…','正在保存…'):
    protectedRun&&together?say('Another co-op adventure is saved','已有另一场双人征程的存档'):
    protectedRun?say('Another kingdom is saved','已有其他王国的存档'):
    meta?say(meta.manual?'Saved':'Autosaved',meta.manual?'已保存':'自动保存')+' · '+stamp(meta):
    say('No save yet','尚未保存')
  const detail=meta?(meta.expedition?expeditionLabel(meta.expedition)+' · ':'')+progress(meta):''
  const hint=protectedRun&&together?
    say('Autosave is off. A manual save replaces only this co-op adventure.','已暂停自动保存。手动保存只会覆盖这份双人存档。'):
    together?say('Both heroes autosave here every minute. Choose Continue co-op to invite your partner back.',
      '每分钟在本机保存双方进度。下次选择「继续双人征程」，邀请同伴加入新房间。'):
    protectedRun?
    say('Autosave is off. Saving will replace this kingdom.','已暂停自动保存。手动保存将覆盖这个王国的存档。'):
    say('Autosaves every minute in this browser.','每分钟自动保存到此浏览器。')
  const disabled=pending?'disabled':''
  return `<div class="campaign-save ui-card${protectedRun?' is-protected':''}">
    <div class="campaign-status" role="status" aria-atomic="true">
      <b>${meta&&!pending&&!protectedRun&&!problem?icon('check'):icon('book')}${label}</b>
      ${detail?`<span>${detail}</span>`:''}
    </div>
    <div class="campaign-save-actions">
      <button type="button" data-act="${together?'saveExpedition':'saveKingdom'}" class="btn ui-button" ${disabled}><span>${say('Save now','立即保存')}</span></button>
      <button type="button" data-act="${together?'saveExpeditionLeave':'saveLeave'}" class="btn ui-button" ${disabled}><span>${together&&reset?say('Save &amp; lobby','保存并返回大厅'):say('Save &amp; leave','保存并离开')}</span></button>
    </div>
    ${problem?problemLine(problem):`<div class="campaign-hint">${hint}</div>`}
  </div>`
}
