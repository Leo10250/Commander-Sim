import { landingPost } from '../game/ferry'
import { tactics, type TacticalPreview } from '../tactics'
import { CAMPS, dist2, foe, type Frame, type Side } from '../game/model'
import { TYPES, type Dispatch, type Mission, type SquadNews } from '../game/content'
import { t } from '../i18n'
import { join, pct, rateChange, say, siteName, lossText } from './insight'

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
  raided: ['Barracks down', '已摧毁兵营'],
  sacked: ['Destroyed', '已摧毁'],
  cleared: ['Target gone', '目标已消失'],
  displaced: ['Orders updated', '任务已调整'],
  returned: ['Back in formation', '已归队'],
  overrun: ['Falling back', '损失过重，归队'],
  ordered: ['Orders received', '已接令'],
}
export function squadMarkup() {
  return `<div class="squad-tools">
   <div id="squad-note" hidden></div>
   <div id="groups">${[1, 2, 3].map((n) => `<button data-act="squadslot" data-squad="${n}" hidden><strong>${n}</strong><span></span><b></b></button>`).join('')}</div>
   <button data-act="dispatch" id="squad-button" title="${t('dispatchTip')}"><kbd>T</kbd><span></span></button>
  </div>
  <section id="tactical" hidden class="plate">
    <strong></strong><span></span><em></em><small></small>
  </section>`
}
function target(f: Frame, s: Side, q: TacticalPreview['goal']) {
  if (q.mission === 'return') return t('commander')
  if (q.site >= 0) return siteName(f.basin!, q.site)
  if (q.post >= 0) return t(f.basin!.buildings[q.post].kind)
  if (dist2(q, CAMPS[s]) < 70 ** 2) return say('Our camp', '己方主营')
  if (dist2(q, CAMPS[foe(s)]) < 70 ** 2) return say('Enemy camp', '敌方主营')
  return q.mission === 'attack' ? say('Enemy force', '敌军') : say('Ground', '区域')
}
function details(p: TacticalPreview) {
  const counts = new Map<string, number>()
  for (const u of p.units) if (u.kind) counts.set(u.kind, (counts.get(u.kind) ?? 0) + 1)
  const top = [...counts].sort((a, b) => b[1] - a[1])
  const total = top.slice(0, 3).reduce((n, d) => n + d[1], 0)
  return join(
    ...top.slice(0, 3).map(([k, n]) => t(k as keyof typeof TYPES) + ' ×' + n),
    total < p.units.length ? '+' + (p.units.length - total) : '',
    p.eta ? '~' + p.eta + t('sec') : '',
  )
}
const write = (e: Element, text: string) => {
  if (e.textContent !== text) e.textContent = text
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
  }
  update(f: Frame, s: Side) {
    const v = f.basin!,
      t1 = v.teams[s]
    tactics.refresh(f, s)
    const p = tactics.preview
    this.root.classList.toggle('commanding', !!p)
    this.preview.hidden = !p
    write(this.button, p ? say('Confirm', '确认命令') : say('Squads', '小队'))
    for (const [i, e] of this.status.entries()) {
      const q = t1.squads[i]
      e.hidden = !q && !p
      if (e.hidden) continue
      e.classList.toggle('chosen', p?.id === i + 1)
      e.classList.toggle('danger', q?.state === 'combat')
      const sailing = t1.sailing === i + 1
      const job = q && (sailing ? landingPost(v, s, q) : q.mission === 'raid' ? v.buildings[q.post] : undefined)
      const goal = job
        ? t(job.kind)
        : q && q.mission === 'guard' && dist2(q, CAMPS[s]) < 65 ** 2
          ? t('camp')
          : ''
      write(
        e.children[1],
        q
          ? sailing
            ? t1.ferry > 0
              ? t('ferry') + ' ' + Math.ceil(t1.ferry) + t('sec')
              : say('To the pier', '前往码头')
            : goal
              ? (q.state === 'combat' ? '⚔ ' : q.state === 'march' ? '→ ' : '◆ ') + goal
              : q.state === 'march'
                ? '→ ' + say(...names[q.mission])
                : q.state === 'combat'
                  ? '⚔ ' + say(...names[q.mission])
                  : say(...states[q.state]) +
                    (q.state === 'capturing' ? ' ' + pct(v.sites[q.site]?.progress ?? 0) : '')
          : say('New squad', '新小队'),
      )
      write(e.children[2], q ? q.left + '/' + q.start : '＋')
      e.title = q ? join(say(...names[q.mission]), goal || target(f, s, q), say(...states[q.state])) : ''
      e.setAttribute(
        'aria-label',
        t('squad') +
          ' ' +
          (i + 1) +
          (sailing
            ? ' ' + t('sail') + ' · ' + goal
            : q
              ? ' ' + say(...names[q.mission]) + ' ' + target(f, s, q)
              : ''),
      )
    }
    const news = t1.squadNews
    const raidReport = news && (news.event === 'sacked' || news.event === 'raided')
    this.note.hidden = !!p || !news || f.tick - news.at > (raidReport ? 290 : 195)
    if (!this.note.hidden && news) {
      const squad = t1.squads[news.id - 1]
      const event =
        news.event === 'ordered' && squad
          ? t1.sailing === news.id
            ? t1.ferry > 0
              ? say('Boarding · Hold ferry', '登船中 · 守住渡口')
              : join(say('To pier', '前往码头'), say('Party ', '小队 ') + squad.left)
            : join(say(...names[squad.mission]), target(f, s, squad))
          : say(...reports[news.event])
      write(
        this.note,
        join(
          t('squad') + ' ' + news.id,
          event + (news.event === 'sacked' && news.building ? ' ' + t(news.building) : ''),
          news.event === 'raided' && rateChange(f.size, news.from!, news.to!, true),
          news.event === 'sacked' && news.building && lossText(f, foe(s), news.building),
        ),
      )
    }
    if (!p) return
    const [main, composition, mode, keys] = this.preview.children
    const recall = p.goal.mission === 'return',
      increase = p.op === 'reinforce'
    const adding = !p.existing || increase
    const warn = p.ground < p.needed
    const title = increase ? say('Reinforce', '增援') : say(...names[p.goal.mission])
    write(
      main,
      join(
        t('squad') + ' ' + p.id,
        title + ' ' + target(f, s, p.goal),
        (increase ? '+' : '') +
          p.units.length +
          ' ' +
          say('troops', '人') +
          (adding ? ' (' + p.size + '%)' : ''),
      ),
    )
    write(composition, details(p) || t('noSquad'))
    mode.classList.toggle('short', warn)
    write(
      mode,
      join(
        warn && say('Need ground troops ', '地面兵不足 ') + p.ground + '/' + p.needed,
        adding && say('± or wheel changes size', '± 或滚轮调整人数'),
        p.existing && !recall && say('B reinforce · C recall', 'B 增援 · C 召回'),
      ),
    )
    write(
      keys,
      join(
        say('1–3 squad · ← → target', '1–3 选队 · ← → 目标'),
        tactics.sticky ? say('T confirm', 'T 确认') : say('Release T', '松开 T 确认'),
        say('Esc cancel', 'Esc 取消'),
      ),
    )
    this.preview.classList.toggle('recalling', recall)
  }
}
