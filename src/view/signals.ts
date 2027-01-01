import { type Frame, type Side } from '../game/model'
import { rescuedBy } from '../game/expedition'
import { wildPlaces } from '../game/wilderness'
import { settlementRank } from '../game/kingdom'
import { availableRecruits, rankedName, riskColor, wildRewardText } from './wildGuide'
import { wildArt } from './wildArt'
import { synergyLabel } from '../game/combinations'
import { FAMILIES, TECHNIQUES, majorFor, type BasinView, type Rescue, type WorldEvent, type Kind } from '../game/content'
import { localEncounter } from '../game/calendar'
import { t, detail, zh } from '../i18n'
import { say, join, siteName } from './insight'
import { rival } from '../game/rivals'
import { progressText, worldNames } from './basinFX'
import { portrait, omen } from './weather'
import { miniFigure } from './basinArt'
import { thumbnail } from './scenery'
import { canLeap } from '../game/thunderstep'
import { company } from './standards'
import { otherTown, townName, townTrait, townRole } from './frontierText'

export const sky = (stage: number) => t(worldNames[stage])
export function phaseIcon(canvas: HTMLCanvasElement, stage: number, blood=false) {
  const sky=blood?'blood':String(stage)
  if (canvas.dataset.sky === sky) return
  canvas.dataset.sky = sky
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 32, 24)
  const block = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  const sun = blood?'#ff7845':['#ffd173', '#ffeb91', '#ff9646', '#e5fdff'][stage],
    night = stage === 3 && !blood,
    a = blood?'#320f2d':['#86c6dd', '#66afd6', '#995580', '#283658'][stage],
    b = blood?'#e34a46':['#f6c381', '#cfe6df', '#e78963', '#485886'][stage]
  block(0, 0, 32, 16, a)
  block(0, 14, 32, 10, b)
  block(0, 11, 32, 3, b + '8c')
  const sy = blood?8:[13, 9, 14, 8][stage]
  for (let i = -6; i <= 6; i++) {
    const l = Math.round(Math.sqrt(36 - i * i))
    block(16 - l, sy + i, 2 * l + 1, 1, sun)
  }
  if(blood){
    block(20,7,8,2,'#9b2340')
    block(23,6,4,1,'#9b2340')
    block(5,10,14,2,'#7c1f37')
    block(9,9,5,1,'#7c1f37')
    for(const [x,y] of [[4,4],[21,11],[24,2],[28,8]])block(x,y,1,1,'#fff4b5')
  } else if (night) {
    for (let i = -5; i <= 5; i++) {
      const l = Math.round(Math.sqrt(25 - i * i))
      block(19 - l, 6 + i, 2 * l + 1, 1, a)
    }
    for (const [x, y] of [
      [3, 4],
      [8, 12],
      [26, 6],
      [24, 2],
      [27, 13],
    ])
      block(x, y, 1, 1, '#ffe798')
  } else {
    block(1, 7, 7, 2, '#fff4d7')
    block(4, 6, 3, 1, '#fff4d7')
    block(23, 11, 7, 1, '#fff4d7')
  }
  for (let i = 0; i < 32; i += 2) {
    const y = 12 + Math.min(i, 32 - i) * 0.58
    block(i, Math.floor(y), 2, 14, blood?'#762141':['#568795', '#449489', '#684963', '#334266'][stage])
    block(i, Math.floor(17 + Math.min(i, 32 - i) * 0.32), 2, 7, '#192c41')
  }
  block(0, 23, 32, 1, '#142137')
}
type Card = { kind: 'era' | 'rank' | 'civilization' | 'world' | 'event' | 'home' | 'relief'; image?:string; color?:string; house?: 'wagon' | 'ashwick'; stage: number; title: string; line: string; event?: WorldEvent; enemyCamp?: true }
export function wagonCard(v: BasinView, s: Side, claim: Rescue): Card | undefined {
  if (!rescuedBy(v, s, claim)) return
  const n = claim.riders.length
  return {
    kind: 'home',
    stage: v.stage,
    house: 'wagon',
    title: n ? say('Family safe · ', '家人获救 · ') + n + say(' became riders', ' 人转训为骑兵')
      : say('Family safe · No eligible riders', '家人获救 · 无合适骑兵人选'),
    line: join(claim.fought && say('You fought the guards', '你参加了清剿'),
      !!claim.veteran && say('Veteran №', '老兵 №') + claim.veteran,
      say('New home at camp', '主营亮起新灯')),
  }
}

const shifts = [
  () => say('Gather the army', '集结军队'),
  () => say('Watch both roads for raids', '留意南北两路的袭击'),
  () => say('Heavier raids · Fortify production', '来袭敌军更强，保护产兵点'),
  () => say('Stronger hordes · Watch for disasters', '尸群增强，警惕灾变'),
]
export class Signals {
  private stack: Card[] = []
  private end = 0
  private active?: Card
  private wrap: HTMLElement
  private illustrated: HTMLElement
  private sky: HTMLCanvasElement
  private info: HTMLElement
  constructor(
    private root: HTMLElement,
    private s: Side,
  ) {
    this.wrap = root.querySelector('#advance')!
    this.illustrated = this.wrap.querySelector('i')!
    this.sky = root.querySelector('.sky')!
    this.info = root.querySelector('.world-time')!
  }
  update(f: Frame, prev: Frame | undefined, next: string) {
    const v = f.basin!,
      stage = v.stage,
      team = v.teams[this.s],
      e = v.event
    const blood=!!v.journey?.afterlife?.moon,phase=blood?'blood':String(stage)
    if (this.info.dataset.phase !== phase) {
      this.info.dataset.phase = phase
      phaseIcon(this.sky, stage,blood)
    }
    const last = prev?.basin
    if (!last || !prev || prev.round !== f.round || f.tick < prev.tick || f.tick - prev.tick > 90) {
      this.stack = []
      this.end = 0
      this.active = undefined
      this.wrap.hidden = true
      return
    }
    if (f.tick === prev.tick) return
    // The road HUD owns the central slot while a live alert or a reward
    // is visible. Hold progression cards until the player can read them.
    if(v.journey?.opening && this.active && this.root.classList.contains('notice-open') &&
      ['era','civilization','relief'].includes(this.active.kind))this.end+=f.tick-prev.tick
    const empire = v.empire
    if (!v.journey && empire && empire.towns > 0 && !last.empire?.towns) {
      const dynasty = rival(v.worldSeed ?? 0)
      this.stack.push({ kind: 'home', stage, color: '#ffb58a',
        image: thumbnail('outpost', 1, 2, v.teams[1].primary),
        title: join(dynasty.name[zh ? 1 : 0], say('First walled town', '首座城镇')),
        line: say('M · Raid bases fly red flags. Capture one to cut their supply.', 'M · 夺取红旗城镇可切断敌方突袭补给。') })
    }
    const raid = empire?.raid
    if (raid && raid.since !== last.empire?.raid?.since && ['broken', 'sacked', 'repelled'].includes(raid.stage)) {
      const lost = raid.stage === 'sacked'
      this.stack.push({ kind:'home', stage, color: lost ? '#ffb18b' : '#9cf1b4',
        image: thumbnail(raid.target < 0 ? 'capital' : v.sites[raid.target].name, this.s, team.era, team.primary),
        title: join(siteName(v, raid.target), lost ? say('Raid succeeded','敌军突袭得手') : say('Raid stopped','敌军突袭受阻')),
        line: lost ? say('B · Check damage and control', 'B · 检查损失与归属') :
          raid.stage === 'broken' ? say('The enemy lost its staging base', '敌方集结据点已失效') :
            say('Their raiding party broke before taking its objective', '敌方突袭部队未能完成目标') })
    }
    for (const [i, site] of v.sites.entries()) {
      const rank = settlementRank(site)
      if (site.owner === this.s && (rank === 2 || rank === 4) && last.sites[i]?.owner === this.s &&
          settlementRank(last.sites[i]) < rank) {
        const city = rank === 4
        this.stack.push({
          kind: 'home', stage, color: '#9cf1b4',
          image: thumbnail(city ? 'citadel' : site.name, this.s, city ? 3 : rank, team.primary),
          title: join(siteName(v, i), city ? say('Citadel', '要塞城') : say('Town', '城镇')),
          line: city ? say('Wounded troops recover here', '附近受伤士兵会自动恢复') :
            v.empire ? say('2nd ram from Era II · Your flag is visible to the enemy', 'II 起可增训冲车 · 敌方已可看到城旗') :
            say('Walls raised · Keep building for a bastion', '城墙竣工 · 继续发展以解锁堡垒'),
        })
      }
      if (site.rescue && !last.sites[i]?.rescue) {
        const card = wagonCard(v, this.s, site.rescue)
        if (card) this.stack.push(card)
      }
    }
    if (team.marketAt !== undefined && last.teams[this.s].marketAt === undefined) {
      const i = team.squads.findIndex(q => q?.banner && q.site >= 0 &&
        v.sites[q.site].owner === this.s && last.sites[q.site].owner !== this.s)
      const q = team.squads[i]
      this.stack.push({ kind: 'home', stage, house: 'ashwick',
        title: q ? company(i+1) + say(' took ', '占领了') + siteName(v, q.site) : say('Village secured', '村庄已占领'),
        line: q && v.journey?.leap!==false && canLeap(f.heroes[this.s], q) ?
          say('Click ', '点击') + company(i+1) + say(' then Space to join them', '，再按空格降临军旗处') :
          say('Market open at camp · Safe flag stages troops', '主营开市 · 增援可在安全村庄集结') })
    }
    if (team.era > last.teams[this.s].era) {
      this.stack.unshift({
        kind: 'era',
        stage: team.era,
        title: join(t('nextEra'), progressText(v, this.s)),
        line: next,
      })
    }
    if (v.journey?.memory && stage!==last.stage && (stage===0||stage===3) &&
        team.era===last.teams[this.s].era && !blood && !e) {
      this.stack.push({kind:'world',stage,title:sky(stage),
        line:stage===3?say('Town growth slows until dawn','夜间城镇成长放缓'):
          say('Town growth returns to full speed','天亮了，城镇恢复正常成长速度')})
    } else if (!v.journey?.memory && stage > last.stage) {
      this.stack.push({
        kind: 'world',
        stage,
        title: join(say('World ', '世界阶段 ') + (stage + 1), sky(stage)),
        line: shifts[stage](),
      })
    }
    const crisis=e?.name==='blood'||e?.name==='giants'
    if (e && !v.journey?.afterlife?.moon && (last.event?.serial !== e.serial || last.event.active !== e.active)) {
      const local = localEncounter(e.name)
      if (!local || (!e.active && !this.stack.length && !this.active)) {
        this.stack = this.stack.filter((k) => k.kind !== 'event')
        const warning = {
          kind: 'event' as const,
          stage,
          event: e,
          title: join(e.active ? say('Underway', '事件爆发') : say('Incoming', '预警'), t(e.name)),
          line:e.storm?e.active?say('Trade paused · M → lightning · Hold 4s for Stormstone','商车暂缓 · 按 M 点闪电，驻守 4 秒得雷石'):
            say('Trade still open · M → lightning to prepare','商路仍可通行 · 按 M 点闪电，提前派兵'):
            e.name==='giants' ? e.active
            ? say('Dodge the slam, then flank together', '避开重砸，两军从侧面反击')
            : say('1 Regroup · Pull back from the bridge', '按 1 集结 · 撤离中央桥')
            : e.name==='blood' && e.active
              ? say('Bitten troops turn in 5s · Kill the callers','被咬后 5 秒尸变 · 击杀召尸者救人')
              : detail(e.name),
        }
        if(crisis && this.active && ['home','world'].includes(this.active.kind)) this.end=f.tick
        if (e.active||crisis) this.stack.unshift(warning)
        else this.stack.push(warning)
      }
    }
    const before=last.teams[this.s]
    const places=v.wilderness && wildPlaces(v)
    for(const [i,d] of (v.wilderness??[]).entries()){
      const p=places?.[i]
      // A newly created royal town has its own victory banner.
      if(!p || !last.wilderness?.[i] || d.owner!==this.s || last.wilderness[i].owner===this.s || d.at<=prev.tick)continue
      if(!this.s && v.journey?.realms?.otherWild.includes(i))continue
      const town=v.frontier?.towns.find(t=>t.wild===i)
      if(town){
        if(otherTown(town,v.journey))continue
        const waiting=f.soloGrowth && this.s===0 ? availableRecruits(f,p.kind)-(last.wilderness?.[i]?.trained??0) : 0
        this.stack.unshift({kind:'home',stage,color:'#8fe6ff',image:'<img alt="" src="'+wildArt(p.kind).toDataURL()+'">',
          title:townName(town)+say(' pledged to you','向你效忠'),
          line:join(townRole(town)+(waiting>0?' × '+waiting:''),townTrait(town))})
        continue
      }
      if (p.kind === 'cache' && (team.crown||v.journey)) continue
      this.stack.unshift({
        kind:'home',stage,color:riskColor(p.kind),
        image:'<img alt="" src="'+wildArt(p.kind).toDataURL()+'">',
        title:join(rankedName(p.kind),say('Secured','已获得')),
        line:wildRewardText(f,this.s,p.kind,this.s===0 && f.soloGrowth ? undefined : d.trained,
          team.relic?.since===d.at || team.legend?.since===d.at),
      })
    }
    if(team.fires!==before.fires)
      this.stack.push({kind:'home',stage,image:thumbnail('tower',this.s,1),color:'#ffc365',
        title:say('Watchfire lit','烽火台已点燃'),line:say('Permanent vision · +6 progress','永久提供视野 · 文明进度 +6')})
    let found=(team.surveyed??0)&~(before.surveyed??0)
    if(found) for(const q of team.squads) if(q?.banner && q.site>=0) found &= ~(1<<q.site)
    if(found){
      const index=Math.floor(Math.log2(found)), site=v.sites[index]
      const relic=(site.name==='ruins'||site.name==='shrine')&&!site.spent&&!team.relic&&!team.legend
      this.stack.push({kind:'home',stage,image:thumbnail(site.name,this.s,0), color:relic?'#ffe182':'#94fce0',
        title:join(say('Discovered','新发现'),siteName(v, index)),
        line:relic?say('Capture this site to claim a relic','占领此地获得奇珍'):
          f.soloGrowth ? say('+8 progress · Tab to send troops','文明进度 +8 · 按 Tab 派兵') :
            say('+8 progress · M to send troops','文明进度 +8 · 按 M 派兵')})
    }
    if(!v.journey?.conquest&&team.sightedAt!==undefined && before.sightedAt===undefined)
      this.stack.unshift({kind:'home',stage,enemyCamp:true,image:thumbnail('capital',this.s?0:1,1),color:'#ffb483',
        title:say('Enemy camp located','发现敌方主营'),line:say('Breach the camp or destroy its bastion to halt volleys','突入主营或摧毁堡垒，阻止齐射')})
    const report=team.aftermath
    if(report?.name==='giants' && before.aftermath?.at!==report.at) {
      const reward=report.cleared && !!report.giants
      this.stack.unshift({
        kind:'relief',stage,
        title:report.cleared ? say('Both giants defeated','两名巨人已被击败') : say('Giants withdrew','巨人已撤离'),
        line:join(reward && say('25s ward earned','获得 25 秒结界'),say('Retake the bridge and keep','夺回中央桥与要塞')),
        image:miniFigure('colossus',this.s,true),
        color:reward?'#85ffcf':'#ffce77',
      })
    }
    if(!v.journey?.opening&&team.mastery>before.mastery) {
      const rank=team.mastery
      const ability=[
        '',say('Dash slash','冲刺斩'),say('Double dash','二段冲刺'),say('Whirlwind','旋风斩')
      ][rank]
      const hint=[
        '',say('Space · Slash nearby foes as you land','空格冲刺，落地斩击身边敌人'),
        say('Tap Space again within 1s for a free dash','1 秒内再按空格，免费冲刺一次'),
        say('Space · Finish each dash with a wider, stronger slash','空格冲刺，落地释放大范围强力旋风斩')
      ][rank]
      this.stack.unshift({
        kind:'rank',stage,title:join(say('Commander ','统帅晋升 ')+['I','II','III','IV'][rank],ability),
        image:miniFigure(team.plan.weapon,this.s,false,team.era,true,team.plan,rank,team,this.s ? undefined : f.basin?.journey?.hoard.worn,f.heroes[this.s].look),
        line:hint,color:'#ffda70'
      })
    }
    if(team.phase>before.phase && team.primary){
      const i=FAMILIES.indexOf(team.primary)
      const technique=team.phase===3 && team.secondary ? TECHNIQUES[FAMILIES.indexOf(team.secondary)] : undefined
      const name=technique?t(technique):team.path?t(team.path):t(team.primary)
      const unit:Kind=team.path?majorFor(team.path):(['knight','mage','beast'] as const)[i]
      const bonus=team.legend&&team.phase===1 ? 'H + '+synergyLabel(team.primary,zh) : ''
      const line=technique?detail(technique):team.path?join(say('Army transformed','全军转型'),'IV · '+t(unit)):[
        say('Knights & riflemen','骑士与火枪手'),say('Mages & healers','法师与治疗师'),say('Orcs & beasts','兽人与战兽')
      ][i]
      // Confirmation must supersede the "choose" cue while the army changes.
      this.stack = this.stack.filter(k=>k.kind!=='era'&&k.kind!=='civilization')
      this.end=f.tick
      this.stack.unshift({
        kind:'civilization',stage,title:join(say('Unlocked','已解锁'),name),
        image:miniFigure(technique ? team.plan.weapon : unit,this.s,false,team.era,!!technique,team.plan,team.mastery,team,
          technique&&!this.s?f.basin?.journey?.hoard.worn:undefined,technique?f.heroes[this.s].look:undefined),
        line:join(line,bonus),color:['#ffc071','#7dfcf4','#ff9c76'][i],
      })
    }
    if(this.active && ['home','world'].includes(this.active.kind) &&
      (team.phase>before.phase || team.era>before.era || team.mastery>before.mastery)) this.end=f.tick
    const valid = (card: Card) =>
      (!card.enemyCamp || v.journey?.peaceAt===undefined) &&
      (!card.event || (card.event.serial === e?.serial && card.event.active === e.active))
    if (this.active && (this.end <= f.tick || !valid(this.active))) {
      this.active = undefined
      this.wrap.hidden = true
    }
    if (!this.active) {
      this.stack = this.stack.filter(valid)
      const a = this.stack.shift()
      if (!a) return
      this.active = a
      this.end = f.tick + (a.kind === 'era' ? (v.journey?.memory?420:215) : a.kind === 'world' ? 180 : a.image ? 204 : 158)
      this.wrap.dataset.kind = a.kind
      this.wrap.dataset.crisis=String(a.event?.name==='blood'||a.event?.name==='giants'||a.kind==='relief')
      this.wrap.style.setProperty('--flare', a.color ?? (a.event ? omen(a.event) : a.kind === 'era' ? '#ffce77' : '#98d8f5'))
      this.wrap.querySelector('b')!.textContent = a.title
      this.wrap.querySelector('span')!.textContent = a.line
      if(a.image) {
        this.illustrated.innerHTML = a.image
      } else if (a.house) {
        this.illustrated.innerHTML = thumbnail(a.house, this.s, a.stage)
      } else if (a.kind === 'era') {
        this.illustrated.innerHTML = thumbnail('capital', this.s, a.stage)
      } else {
        const c = document.createElement('canvas')
        c.width = a.event ? 28 : 32
        c.height = a.event ? 28 : 24
        if (a.event) portrait(c, a.event)
        else phaseIcon(c, a.stage)
        this.illustrated.replaceChildren(c)
      }
      this.wrap.hidden = false
      this.root.dataset.cue = a.kind
    }
  }
}
