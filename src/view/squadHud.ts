import './expedition.css'
import { townName } from './frontierText'
import { requirementText } from './capture'
import { marchRequirement } from '../game/flagRules'
import { visibility } from '../game/vision'
import { CLAIM_RADIUS } from '../game/wilderness'
import { thumbnail } from './scenery'
import { localSeat, playerColor, postSeat, siteSeat, townSeat } from './playerColors'
import { squadSeat } from './standards'
import { fieldName, localActivity, reward, travel } from './expedition'
import { hasCamp } from '../game/map'
import { landingPost } from '../game/ferry'
import { tactics, type TacticalPreview } from '../tactics'
import { CAMPS, dist2, foe, type Frame, type Side } from '../game/model'
import { retreatAt, retreatWarning } from '../game/mission'
import { RAID_RETURN, SHARES, TYPES, type Dispatch, type Mission, type SquadNews } from '../game/content'
import { t } from '../i18n'
import { join, pct, rateChange, say, lossText } from './insight'

const names: Record<Mission, [string, string]> = {
  capture: ['Capture', '占领'],
  guard: ['Defend', '防守'],
  attack: ['Attack', '进攻'],
  raid: ['Raid', '袭击'],
  siege: ['Breach', '攻城'],
  return: ['Recall', '召回'],
}
const states: Record<Dispatch['state'], [string, string]> = {
  short: ['Need troops', '兵力不足'],
  march: ['Moving', '行军'],
  combat: ['Fighting', '交战'],
  capturing: ['Taking', '占领'],
  garrison: ['Holding', '驻守'],
  returning: ['Returning', '归队'],
  regroup: ['Regroup', '整队'],
}
const reports: Record<SquadNews['event'], [string, string]> = {
  engaged: ['Under fire', '遭遇敌军'],
  secured: ['Secured', '已占领'],
  lostSquad: ['Squad lost', '小队全灭'],
  raided: ['Training camp down', '已摧毁训练营'],
  sacked: ['Destroyed', '已摧毁'],
  cleared: ['Target gone', '目标已消失'],
  roadOpen: ['Storm lifted · Returning', '商路风暴解除，正在归队'],
  displaced: ['Orders updated', '任务已调整'],
  returned: ['Back in formation', '已归队'],
  overrun: ['Falling back', '损失过重，归队'],
  ordered: ['Orders received', '已接令'],
}
export const missionName = (mission: Mission) => say(...names[mission])
export const squadState = (state: Dispatch['state']) => say(...states[state])

export function squadMarkup() {
  return `<div class="squad-tools">
   <div id="squad-note" hidden></div>
   <div id="groups">${[1, 2, 3].map((n) => `<button data-act="squadslot" data-squad="${n}" hidden><strong>${n}</strong><span></span><b></b></button>`).join('')}</div>
   <button data-act="dispatch" id="squad-button" title="${t('dispatchTip')}"><kbd>T</kbd><span></span></button>
  </div>
  <section id="tactical" hidden class="plate" aria-label="${t('dispatchTip')}">
    <header><strong></strong><button data-tactic="Tab"><kbd>Tab</kbd>${say('More', '更多')}</button></header>
    <div class="tactic-target">
      <button data-tactic="ArrowLeft" aria-label="${say('Previous target', '上一个目标')}">←</button>
      <strong><i></i><span></span></strong>
      <button data-tactic="ArrowRight" aria-label="${say('Next target', '下一个目标')}">→</button>
    </div>
    <div class="tactic-size">
      <button data-tactic="Minus" aria-label="${say('Fewer troops', '减少兵力')}">−</button>
      <b></b>
      <button data-tactic="Equal" aria-label="${say('More troops', '增加兵力')}">＋</button>
    </div>
    <div class="tactic-effect"><span></span><b></b><em></em><small></small></div>
    <div class="tactic-options" hidden>
      <span>${say('1–3 squad · ± or wheel for size', '1–3 选队 · ± 或滚轮调整人数')}</span>
      <button data-tactic="KeyB"><kbd>B</kbd>${say('Reinforce', '增援')}</button>
      <button data-tactic="KeyC"><kbd>C</kbd>${say('Recall', '召回')}</button>
    </div>
    <div class="tactic-alert" role="status" hidden></div>
    <footer>
      <button data-tactic="confirm"></button>
      <button data-tactic="cancel"><kbd>Esc</kbd>${say('Cancel', '取消')}</button>
    </footer>
  </section>`
}
export function squadMission(f:Frame,s:Side,q:Dispatch) {
  const v=f.basin!
  return !s && q.mission!=='return' && marchRequirement(v,q.site,v.teams[s].ground)
    ? say('Rally','集结') : missionName(q.mission)
}
export function squadTarget(f: Frame, s: Side, q: TacticalPreview['goal']) {
  if (q.mission === 'return') return t('commander')
  if ('searching' in q && q.searching)return say('Market road','集市之路')
  const city=f.basin?.frontier?.towns.find(p=>dist2(q,p)<=CLAIM_RADIUS**2)
  if(city)return townName(city)
  if (!visibility(f, s, q)) return say('Uncharted', '未知区域')
  if (q.site >= 0) return fieldName(f.basin!, q.site)
  if (q.post >= 0) return t(f.basin!.buildings[q.post].kind)
  if (hasCamp(f.basin, s) && dist2(q, CAMPS[s]) < 70 ** 2) return say('Our camp', '己方主营')
  if (hasCamp(f.basin, foe(s)) && dist2(q, CAMPS[foe(s)]) < 70 ** 2) return say('Enemy camp', '敌方主营')
  return q.mission === 'attack' ? say('Enemy force', '敌军') : say('Ground', '区域')
}
function showTarget(el: Element, f: Frame, s: Side, p: TacticalPreview) {
  const { goal } = p,
    v = f.basin!
  const site = v.sites[goal.site],
    post = v.buildings[goal.post]
  const home = p.order.scout ? undefined : hasCamp(v, s) && dist2(goal, CAMPS[s]) < 70 ** 2 ? s :
    hasCamp(v, foe(s)) && dist2(goal, CAMPS[foe(s)]) < 70 ** 2 ? foe(s) : undefined
  const keep = p.order.scout || site || post ? undefined :
    v.frontier?.towns.find(t => t.royalCamp && dist2(t,goal) <= CLAIM_RADIUS ** 2)
  const art =
    goal.mission === 'return'
      ? undefined
      : site?.rescue
        ? 'releasedWagon'
        : (site?.name ?? post?.kind ?? (home !== undefined || keep ? 'capital' : undefined))
  const owner = site?.owner ?? post?.owner ?? keep?.owner ?? home ?? -1,
    side = f.partner && owner===0 && visibility(f,s,goal)!==2 ? -1 : owner,
    era = keep ? Math.min(3, keep.rank) : side === -1 ? 0 : v.teams[side].era
  const seat = !f.partner || side!==0 ? undefined :
    !v.journey?.realms ? 'shared' : site ? siteSeat(v,goal.site) : post ? postSeat(v,goal.post) :
    keep ? townSeat(keep,v.journey) : localSeat(f)
  const icon = el.children[0] as HTMLElement,
    key = art + '/' + side + '/' + era + '/' + seat
  if (icon.dataset.sprite !== key) {
    icon.dataset.sprite = key
    icon.hidden = !art
    icon.innerHTML = art ? thumbnail(art, side, era,null,seat) : ''
  }
  write(el.children[1], goal.mission === 'return' ? say('To commander', '返回统帅身边') : squadTarget(f, s, goal))
}
export function squadComposition(p: TacticalPreview) {
  const counts = new Map<string, number>()
  for (const u of p.units) if (u.kind) counts.set(u.kind, (counts.get(u.kind) ?? 0) + 1)
  const top = [...counts].sort((a, b) => b[1] - a[1])
  const total = top.slice(0, 3).reduce((n, d) => n + d[1], 0)
  return join(
    ...top.slice(0, 3).map(([k, n]) => t(k as keyof typeof TYPES) + ' ×' + n),
    total < p.units.length ? '+' + (p.units.length - total) : '',
  )
}
export function missionOutcome(p: TacticalPreview) {
  if (p.order.scout) return say('Scout for 4s · Flee on contact', '侦察 4 秒 · 遇敌撤回')
  if (p.goal.mission === 'return') return say('Rejoin your main force', '返回主力部队')
  if (p.goal.mission === 'raid') {
    const limit = RAID_RETURN.percent + '%', delay = RAID_RETURN.after / 60
    return say(
      'Return if target falls or ≤' + limit + ' after ' + delay + 's',
      '目标被毁或' + delay + '秒后兵力≤' + limit + '时归队',
    )
  }
  if (p.requirement) return requirementText(p.requirement)
  if (p.goal.site >= 0 && p.goal.mission !== 'guard')
    return say('Take the flag, then guard', '占领旗帜后驻守')
  if (p.goal.mission === 'siege') return say('Break the wall, then guard', '攻破后驻守')
  if (p.goal.mission === 'attack') return say('Attack, then hold ground', '进攻后驻守')
  return say('Guard until recalled', '驻守至召回')
}

export function squadNews(f: Frame, s: Side, news: SquadNews) {
  const team = f.basin!.teams[s], squad = team.squads[news.id - 1]
  const event =
    news.event === 'ordered' && squad
      ? squad.scout ? say('Scouts away', '侦察队已出发') : team.sailing === news.id
        ? team.ferry > 0
          ? say('Boarding · Hold ferry', '登船中 · 守住渡口')
          : join(say('To pier', '前往码头'), say('Party ', '小队 ') + squad.left)
        : join(squadMission(f,s,squad), squadTarget(f, s, squad))
      : news.event === 'overrun' && squad?.scout
        ? say('Scouts intercepted · Retreating', '侦察队遇袭 · 正在撤退')
        : say(...reports[news.event])
  return join(
    t('squad') + ' ' + news.id,
    event + (news.event === 'sacked' && news.building ? ' ' + t(news.building) : ''),
    news.event === 'raided' && rateChange(f.size, news.from!, news.to!, true),
    news.event === 'sacked' && news.building && lossText(f, foe(s), news.building),
  )
}

export function retreatText(q: Dispatch) {
  const count = retreatAt(q), delay = RAID_RETURN.after / 60
  return say('Return at ≤' + count + ' troops after ' + delay + 's', delay + '秒后兵力≤' + count + '人时归队')
}

const write = (e: Element, text: string) => {
  if (e.textContent !== text) e.textContent = text
}
function tintSquad(el:HTMLElement,seat?:Side){
  if(seat===undefined){
    if(el.dataset.squadSeat===undefined)return
    delete el.dataset.squadSeat
    el.style.removeProperty('--squad-ink')
    el.style.removeProperty('--squad-base')
    return
  }
  if(el.dataset.squadSeat===String(seat))return
  el.dataset.squadSeat=String(seat)
  el.style.setProperty('--squad-ink',playerColor(seat).ink)
  el.style.setProperty('--squad-base',playerColor(seat).base)
}
export class SquadHud {
  private status: HTMLElement[]
  private preview: HTMLElement
  private note: HTMLElement
  private button: HTMLElement
  constructor(private root: HTMLElement) {
    this.status = [...root.querySelectorAll<HTMLElement>('[data-squad]')]
    this.preview = root.querySelector('#tactical')!
    this.note = root.querySelector('#squad-note')!
    this.button = root.querySelector('#squad-button span')!
    this.preview.addEventListener('click', (e) => {
      const el = (e.target as Element).closest<HTMLButtonElement>('button[data-tactic]')
      if (!tactics.active || !el || el.disabled) return
      el.blur()
      const code = el.dataset.tactic!
      if (code === 'cancel') tactics.cancel()
      else if (code === 'confirm') this.button.parentElement!.click()
      else tactics.key(code)
    })
  }
  update(f: Frame, s: Side) {
    const v = f.basin!,
      t1 = v.teams[s]
    tactics.refresh(f, s)
    const p = tactics.preview
    this.root.classList.toggle('commanding', !!p)
    this.preview.toggleAttribute('hidden', !p)
    const aiming = !!p && !tactics.sticky
    this.preview.classList.toggle('aiming', aiming)
    ;(this.button.parentElement as HTMLButtonElement).disabled = !!p && !!tactics.blocked
    write(this.button, p ? say('Confirm', '确认命令') : say('Squads', '小队'))
    for (const [i, e] of this.status.entries()) {
      const q = t1.squads[i]
      e.toggleAttribute('hidden', !q && (!p || !tactics.more))
      if (e.hidden) continue
      tintSquad(e,squadSeat(f,i+1))
      e.classList.toggle('chosen', p?.id === i + 1)
      const low = q && retreatWarning(q, f.tick)
      e.classList.toggle('danger', !!low || q?.state === 'combat')
      const sailing = t1.sailing === i + 1
      const job =
        q && (sailing ? landingPost(v, s, q) : q.mission === 'raid' ? v.buildings[q.post] : undefined)
      const goal = job
        ? t(job.kind)
        : q && q.mission === 'guard' && hasCamp(v, s) && dist2(q, CAMPS[s]) < 65 ** 2
          ? t('camp')
          : ''
      write(
        e.children[1],
        q && low
          ? '! ' + say('Return ≤' + retreatAt(q), '≤' + retreatAt(q) + '人归队')
          : q
          ? q.scout ? join(say('Scouts', '侦察队'),squadState(q.state)) : sailing
            ? t1.ferry > 0
              ? t('ferry') + ' ' + Math.ceil(t1.ferry) + t('sec')
              : say('To the pier', '前往码头')
            : goal
              ? (q.state === 'combat' ? '⚔ ' : q.state === 'march' ? '→ ' : '◆ ') + goal
              : q.state === 'march'
                ? '→ ' + missionName(q.mission)
                : q.state === 'combat'
                  ? '⚔ ' + missionName(q.mission)
                  : squadState(q.state) +
                    (q.state === 'capturing' ? ' ' + pct(v.sites[q.site]?.progress ?? 0) : '')
          : say('New squad', '新小队'),
      )
      write(e.children[2], q ? q.left + '/' + q.start : '＋')
      const warning = q && low ? retreatText(q) : ''
      e.title = q ? join(q.scout ? say('Scouts', '侦察队') : squadMission(f,s,q), goal || squadTarget(f, s, q), squadState(q.state), warning) : ''
      e.setAttribute(
        'aria-label',
        t('squad') +
          ' ' +
          (i + 1) +
          (sailing
            ? ' ' + t('sail') + ' · ' + goal
            : q
              ? ' ' + (q.scout ? say('Scouts', '侦察队') : squadMission(f,s,q)) + ' ' + squadTarget(f, s, q)
              : '') +
          (warning ? ' · ' + warning : ''),
      )
    }
    const news = t1.squadNews
    const raidReport = news && (news.event === 'sacked' || news.event === 'raided')
    this.note.toggleAttribute('hidden', !!p || !news || f.tick - news.at > (raidReport ? 290 : 195))
    if (!this.note.hidden && news) {
      // A report outlives a disbanded squad. A recycled number does not
      // tell us who commanded the previous formation.
      const q=t1.squads[news.id-1]
      tintSquad(this.note,q&&q.ordered<=news.at?squadSeat(f,news.id):undefined)
      write(this.note, squadNews(f, s, news))
    }
    if (!p) return
    const [header, goal, size, effect, options, alert, footer] = this.preview.children
    tintSquad(this.preview,squadSeat(f,p.id))
    const recall = p.goal.mission === 'return',
      increase = p.op === 'reinforce'
    const adding = (!p.existing || increase) && !p.order.scout
    const warn = p.ground < p.needed
    const title = p.order.scout ? say('Scout', '侦察') : increase ? say('Reinforce', '增援') : p.requirement ? say('Rally','集结') : missionName(p.goal.mission)
    const selected = t1.squads[p.id - 1]
    const site = p.goal.site
    const block = tactics.blocked
    write(
      header.children[0],
      join(t('squad') + ' ' + p.id, title, !!selected && selected.left + '/' + selected.start),
    )
    header.children[1].setAttribute('aria-expanded', String(tactics.more))
    // A held T is a field gesture. Its labels are key hints, never
    // focusable click targets covering an aim point. Tap to pin the card.
    for (const e of [header.children[1], goal.children[0], goal.children[2], footer.children[1]])
      (e as HTMLButtonElement).disabled = aiming
    showTarget(goal.children[1], f, s, p)
    const [less, count, more] = size.children
    ;(less as HTMLButtonElement).hidden = (more as HTMLButtonElement).hidden = !adding
    ;(less as HTMLButtonElement).disabled = aiming || p.size === SHARES[0]
    ;(more as HTMLButtonElement).disabled = aiming || p.size === SHARES.at(-1)
    write(
      count,
      join((increase ? '+' : '') + p.units.length + ' ' + say('troops', '人'), adding && p.size + '%'),
    )
    const [composition, flight, job, hint] = effect.children
    write(composition, squadComposition(p) || t('noSquad'))
    write(flight, join(p.order.scout ? say('Wide vision', '广阔视野') : travel(p), p.remaining + say(' stay with main force', ' 人留在主力')))
    write(job, missionOutcome(p))
    const bonus = site >= 0 && visibility(f,s,p.goal) === 2 ? reward(f, s, site) : undefined
    const detail = bonus ? localActivity(f, s, site) || bonus.production || bonus.benefit : ''
    write(hint, detail)
    ;(hint as HTMLElement).hidden = !detail
    ;(options as HTMLElement).hidden = !tactics.more
    const [instruction, reinforce, back] = options.children
    write(
      instruction,
      join(say('1–3 squad', '1–3 选队'), adding && say('± or wheel for size', '± 或滚轮调整人数')),
    )
    ;(reinforce as HTMLButtonElement).hidden = (back as HTMLButtonElement).hidden =
      !p.existing || block === 'slot'
    ;(reinforce as HTMLButtonElement).disabled = aiming || selected?.mission === 'return'
    ;(back as HTMLButtonElement).disabled = aiming
    reinforce.setAttribute('aria-pressed', String(increase))
    back.setAttribute('aria-pressed', String(recall))
    const caution =
      block === 'slot'
        ? p.order.scout ? say('Scouts need a free squad', '侦察需要空闲小队') : say('Pick a squad to retarget · 1–3', '请先选队再更改目标 · 1–3')
        : block === 'changed'
          ? say('Changed · Choose a target or squad again', '情况有变 · 请重选目标或小队')
          : block === 'pending'
            ? say('Waiting for squad', '等待小队确认')
            : block === 'empty'
              ? say('No free troops', '暂无闲兵')
              : warn
                ? say('Need ground troops ', '地面兵不足 ') + p.ground + '/' + p.needed
                : p.existing && t1.sailing === p.id && !increase
                  ? say('Replaces ferry mission', '将替换渡河任务')
                  : ''
    ;(alert as HTMLElement).hidden = !caution
    write(alert, caution)
    const submit = footer.children[0] as HTMLButtonElement
    submit.disabled = aiming || !!block
    const action = tactics.releaseReady ? say('Release T', '松开 T') : say('Tap T again', '再按 T')
    write(submit, block ? say('Confirm', '确认命令') : join(title, action))
    this.preview.classList.toggle('recalling', recall)
  }
}
