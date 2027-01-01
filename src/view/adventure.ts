import { TYPES } from '../game/content'
import { PASS_REACH } from '../game/mountainPass'
import { LETTER_REACH } from '../game/passLetters'
import { deliveryCount, roadStatus } from './mountainRoadText'
import { veteranOffer, veteranPrompt, veteranStatus } from './veteran'
import { atCaptainPost } from '../game/stewards'
import { Council } from './council'
import { moonAlert } from './moonText'
import { battleAlert, campaignCard } from './conquestText'
import { invading } from '../game/rivalCampaign'
import { capture } from './invasion'
import { captainAlarm, Spotlight } from './roadFeed'
import { roadFind } from '../game/map'
import { CAMPS, dist2, type Frame } from '../game/model'
import { visibility } from '../game/vision'
import { GREETING_RADIUS } from '../game/roadfolk'
import { REFUGE_RADIUS } from '../game/roadCombat'
import { fieldHealth, maxHealth } from '../game/vitals'
import { say } from '../i18n'
import { miniFigure } from './basinArt'
import { fieldActions, type FieldAction as Choice } from './fieldActions'
import { TownDesk } from './townDesk'
import { MEMORIAL_REACH, memorialSite, townMemorials } from '../game/memorial'
import { MemorialDesk } from './memorialDesk'
import { lossNames } from './memorialText'
import { nearResidents, residentFocus } from '../game/settlementTypes'
import { roleName, workName } from './settlementText'
import { captainTask, hallName } from './stewardText'
import './townDesk.css'
import { townName } from './frontierText'
import { icon } from './icons'
import { building, dispatchNotice, levySummary, notice, noticeBody, roadFeed } from './roadReports'
import type { Tale } from './trails'
import { itemIcon } from './treasureArt'
import { offensiveHud } from './offensiveBook'
import { currentTide, tideHud } from './tideBook'
import './adventure.css'

function pledge(f:Frame):Choice {
  const b=f.basin!,j=b.journey!,p=b.frontier!.towns[j.town],town=townName(p)
  if(j.town===j.seat)return {id:'council',label:say('Convene the council','召集议会'),
    detail:town+say(' · Compare founding traditions',' · 比较立国传统')}
  const message={type:'pledge' as const,round:f.round,town:j.town,banner:-1}
  const first=j.seat<0&&!j.opening!.project
  const reclaim=j.opening?.town===p.id && j.opening.result==='lost'
  const count=new Set([...j.pledged,p.id]).size
  return {id:'pledge',message,label:reclaim?say('Reclaim ','收复')+town:
      say(`Accept ${town}’s pledge`,`接受${town}的效忠`),
    detail:first?say('Funds a building','出资建造首座建筑')+(f.basin!.teams[0].adventurer && !reclaim?say(' · +1 deed',' · +1 功绩'):''):
      say(`Under your banner · ${count} towns`,`归于麾下 · 共 ${count} 座城镇`),
    context:(reclaim?say('Restore the town and its defenses.','恢复城镇与防御设施。'):
      first?say('Raise your flag here. Choose a defense before the orcs return.','在此升旗。兽人来袭前选择一项防御工事。'):
      say('Defend your first town and hold two towns to summon the council. Without a special deed, you can found the Free Towns.','守住首城并控制两座城镇，召集议会。若没有特殊壮举，仍可建立自由城邦。'))+
      (p.orcs&&!j.schools.includes('orcHunter')?say(' Learn to train Orc Hunters.',' 学会训练兽人猎手。'):''),
    confirm:say('Raise your flag','升起旗帜')}
}

export function nearby(f:Frame,path?:Tale) {
  const b=f.basin!, j=b.journey!, h=f.heroes[0], {towns,rescue:r}=b.frontier!
  const actions=fieldActions(f), local=actions.filter(a=>!a.remote), remote=actions.filter(a=>a.remote||a.id==='citadel:recall')
  if (h.hp && !h.back && h.slot===-1 && !j.dragon.mounted && !j.walking?.aboard && j.harvest?.flight===undefined) {
    const find=roadFind(b,h)
    if (find) local.push({id:'find',label:say('Collect spoils','拾取战利品'),
      pickup:{action:find.kind,target:find.id,raised:0,serial:0}})
    const halls=j.stewards
    if(halls && b.frontier!.fellowship?.length){
      const t=towns.find(t=>(atCaptainPost(h,t,halls.find(q=>q.town===t.id)) ||
        j.memory?.town===t.id && (atCaptainPost(h,t,j.memory.lodge) || j.memory.districts.some(d=>dist2(h,d)<120**2)))
        && j.opening!.offers.some(a=>a.town===t.id))
      if(t){
        const c=halls.find(q=>q.town===t.id && q.slot!==undefined)
        const successor=j.memory?.town===t.id && j.memory.successor
        local.unshift({id:'captain',town:t.id,
          label:c?say('Captain ','队长 · ')+c.name:successor?say('Visit ','拜访')+successor:say('Appoint a captain','任命队长'),
          detail:townName(t)+' · '+(c?captainTask(c,j.memory):successor?say('Healing Lodge','疗愈所'):say('Leave a companion in charge','让一名伙伴留守城镇'))})
      }
    }
    const village=towns.find(t=>nearResidents(h,t,halls))
    if(village?.life && !j.memory?.trial && j.memory){
      const l=village.life,{resident,work,hall}=residentFocus(village,h,halls)
      const close=hall?dist2(h,hall)<=150**2:work&&dist2(h,work)<=145**2
      const visit:Choice={id:'residents',town:village.id,label:say('Talk to ','交谈 · ')+resident.name,
        detail:townName(village)+' · '+(hall?hallName(hall.gift):work?workName(work.kind):roleName(resident.craft))}
      // The town desk also offers Captain. Avoid two prompts for one door.
      const appointment=local.findIndex(a=>a.id==='captain'&&a.town===village.id)
      if(l.trial||close||l.successionTrial||work&&appointment>=0&&!halls?.some(v=>v.town===village.id)){
        if(appointment>=0)local.splice(appointment,1)
        local.unshift(visit)
      }else if(!village.danger && (resident.highland || work || hall || !local.length&&!b.teams[0].focus))local.push(visit)
    }
    if (j.ready) local.unshift(pledge(f))
    if(j.pass&&!j.pass.forge&&dist2(h,j.pass.gate)<=PASS_REACH**2)
      local.unshift({id:'pass',label:say('Beyond the Mountain Pass','越过山隘'),
        detail:j.pass.foothold?say('Regroup in Frosthaven','在霜港村集结'):say('Choose who travels with you','选择远征队伍'),message:{type:'pass',order:'prepare',round:f.round}})
    j.pass?.letters?.forEach((letter,i)=>{
      if(dist2(h,letter.site)<=LETTER_REACH**2)local.unshift({
        id:'letter/'+i,label:letter.scene==='watch'?say('Visit the barricade','查看路障'):say('Visit the travelers’ camp','探访旅人营地'),
        detail:townName(towns[letter.town])+say(' · Letter from ',' · 来信人 ')+letter.name,
        message:{type:'pass',order:{letter:i},round:f.round}})
    })
    const forge=j.pass?.forge,road=j.pass?.road
    if(forge&&(dist2(h,j.pass!.gate)<=PASS_REACH**2||towns[forge.town].owner===0&&dist2(h,forge)<145**2)){
      local.unshift({id:'pass',label:say('Visit Frosthaven','重返霜港村'),
        detail:road?roadStatus(road):say('Meet Liv · Open the trade route','找莉芙开通商路'),message:{type:'pass',order:'visit',round:f.round}})
    }
    if(road?.deliveries&&dist2(h,road.stall)<140**2){
      local.push({id:'forge',label:say('Frosthaven trading post','霜港商站'),detail:roadStatus(road),
        context:deliveryCount(road.deliveries)+say(' from Frosthaven. ','，来自霜港村。')+
          (road.settled!==undefined?road.guest+say(' lives here. B → Residents to talk. ',' 定居于此。按 B → 居民 交谈。'):'')+
          say('Visit Frosthaven from the forge or mountain pass.','从锻炉或山隘可重返霜港村。'),confirm:say('Back to the road','继续旅程')})
    }
    if (j.opening!.ready) local.unshift({id:'build',label:say('Choose your first building','选择第一座建筑'),
      detail:townName(towns[j.opening!.town])+say(' pays · Prepare for a raid','出资 · 准备抵御袭击')})
    if (r?.phase==='waiting' && dist2(h,r)<=GREETING_RADIUS**2)
      local.unshift({id:'meet',label:say('Talk to ','交谈 · ')+r.names.join(' & '),detail:say('Invite the guards you saved','邀请获救的护卫加入')})
    if(j.standard?.memorials?.length){
      const home=towns.find(t=>t.owner===0&&dist2(h,memorialSite(t))<=MEMORIAL_REACH**2)
      const stone=home&&townMemorials(j.standard,home.id)[0]
      if(home&&stone){
        const choice:Choice={id:'memorial',town:home.id,label:stone.visited===undefined?
          say('Read the names','阅读碑文'):say('Revisit the memorial','重访纪念碑'),
          detail:townName(home)+' · '+lossNames(stone)}
        if(stone.visited===undefined)local.unshift(choice)
        else local.push(choice)
      }
    }
  }
  const lead=path?.action??(j.wealth?.princes.merchants.some(w=>w.hiring)&&r?.phase==='company'&&j.seat<0?
    local.find(a=>a.id.startsWith('barter:escort:'))?.id:undefined)
  const waiting=j.diaspora?.wagons.find(w=>w.waiting)
  const index=lead?local.findIndex(a=>a.id===lead):
    waiting&&local[0]?.id!=='council'?local.findIndex(a=>a.id==='guilds:lead:'+waiting.id):-1
  if(index>0)local.unshift(...local.splice(index,1))
  return {local,remote}
}

function recovery(f:Frame){
  const h=f.heroes[0],b=f.basin!,j=b.journey!,id=j.opening!.rest
  if(!h.hp||h.back||h.slot!==-1||j.founded||h.hp>=maxHealth(h))return ''
  const town=id===undefined?undefined:b.frontier!.towns[id]
  if(town&&dist2(town,h)<=REFUGE_RADIUS**2)return say('Resting in ','正在休养 · ')+townName(town)
  const limit=fieldHealth(h)
  if(h.hp>limit)return ''
  return say(`Road recovery stops at ${limit} HP`,`野外最多恢复至 ${limit} 生命`)+
    (town?say(' · Rest in ',' · 前往休养 ')+townName(town):'')
}

const rendered=new WeakMap<HTMLElement,string>()
function put(el:HTMLElement, html:string) {
  if (rendered.get(el)===html) return
  rendered.set(el,html)
  el.innerHTML=html
}

export class AdventureHud {
  private f?:Frame
  private local:Choice[]=[]
  private remote:Choice[]=[]
  private options:Choice[]=[]
  private previous?:{options:Choice[]; index:number}
  private desk?:TownDesk|MemorialDesk
  private council?:Council
  private returnToCommand=false
  private index=0
  private goal!:HTMLElement
  private offensive!:HTMLElement
  private prompt!:HTMLButtonElement
  private vigil!:HTMLButtonElement
  private deferred=false
  private members!:HTMLElement
  private report!:HTMLElement
  private menu!:HTMLElement
  private nav!:HTMLElement
  private log!:HTMLElement
  private spotlight=new Spotlight()
  open=false

  constructor(private hud:HTMLElement, private pause:(open:boolean)=>boolean,
    private execute:(action:Choice)=>void) {}

  mount() {
    this.f=undefined
    this.deferred=false
    this.hud.classList.remove('adventuring','notice-open','invasion-live','invasion-small')
    this.spotlight=new Spotlight()
    const root=this.hud.querySelector('#field-orders')
    if (!root) return
    root.insertAdjacentHTML('beforeend',`<div id="road-hud" hidden>
      <button id="road-goal" data-road="journal"></button>
      <aside id="offensive-lines" hidden></aside>
      <button id="road-vigil" hidden></button>
      <button id="road-use" hidden></button>
      <aside id="road-log" hidden></aside>
      <aside id="road-receipt" role="status" hidden></aside>
      <div id="road-modal" role="dialog" aria-modal="true" aria-labelledby="road-title" hidden></div>
    </div>`)
    this.hud.querySelector('.orders')!.insertAdjacentHTML('afterbegin','<div id="road-members" hidden></div>')
    root.querySelector('#command-roster')!.insertAdjacentHTML('beforeend','<div id="road-nav" hidden></div>')
    this.goal=root.querySelector('#road-goal')!
    this.offensive=root.querySelector('#offensive-lines')!
    this.vigil=root.querySelector('#road-vigil')!
    this.prompt=root.querySelector('#road-use')!
    this.menu=root.querySelector('#road-modal')!
    this.log=root.querySelector('#road-log')!
    this.report=root.querySelector('#road-receipt')!
    this.members=this.hud.querySelector('#road-members')!
    this.nav=root.querySelector('#road-nav')!
    this.prompt.onclick=()=>this.interact()
    this.vigil.onclick=()=>{
      const f=this.f!,v=f.basin!.journey!.pass?.vigil
      this.execute(v?.phase==='offer'?veteranOffer(f,v):{id:'journal',label:''})
    }
    this.goal.onclick=()=>this.execute({id:this.goal.dataset.road!,label:''})
    this.nav.onclick=e=>{
      const id=(e.target as Element).closest('button')?.dataset.road
      if (!id) return
      const action=this.remote.find(a=>a.id===id)
      this.execute(action??{id,label:''})
    }
    this.menu.onclick=e=>{
      const btn=(e.target as Element).closest('button')
      if(e.target===this.menu || btn?.dataset.road==='close') this.back()
      else if(this.council && btn)this.council.click(btn)
      else if(this.desk && btn)this.desk.click(btn)
      else if(btn?.dataset.road==='confirm')this.confirm()
      else if(btn?.dataset.option)this.select(Number(btn.dataset.option))
    }
  }

  update(f:Frame,path?:Tale) {
    const b=f.basin,j=b?.journey,o=j?.opening
    if(!b || !j || !o) return
    const {rescue:r,towns,fellowship}=b.frontier!
    this.hud.classList.add('adventuring')
    this.goal.parentElement!.hidden=false
    this.f=f
    if(b.gauntlet){
      this.goal.hidden=this.prompt.hidden=this.members.hidden=this.vigil.hidden=true
      return
    }
    const {local,remote}=nearby(f,path)
    const v=j.pass?.vigil
    if(v?.phase!=='offer')this.deferred=false
    else if(j.pass?.panel==='veteran')this.deferred=true
    // The first F always hears the veteran. After Esc, the offer waits
    // alongside nearby actions, leaving the ordinary pickup key intact.
    const offer=v?.phase==='offer'?veteranOffer(f,v):undefined
    const priority=offer&&!this.deferred
    if(offer&&this.deferred&&local.length)local.push(offer)
    this.local=priority?[offer]:local
    this.remote=remote
    this.prompt.hidden=!this.local.length
    this.prompt.classList.toggle('veteran',!!priority)
    if(priority)put(this.prompt,veteranPrompt(offer))
    else if(local.length&&j.walking?.aboard){
      put(this.prompt,`<kbd>F</kbd><span>${say('Citadel orders','巨城指令')}<small>${say('Leave or send a rescue patrol','下城或派出救援队')}</small></span>`)
    }else if(local.length) {
      const first=local[0]
      const detail=first.detail
      const more=local.length>1?'<b>'+local.length+say(' choices',' 项选择')+'</b>':''
      put(this.prompt,`<kbd>F</kbd><span>${first.label}${detail?'<small>'+detail+'</small>':''}</span>${more}`)
    }
    const army=j.conquest?.invasion
    const status=v&&!priority?veteranStatus(f,v,!!local.length):''
    this.vigil.hidden=!status
    if(status&&v){
      if(this.vigil.dataset.phase!==v.phase)this.vigil.dataset.phase=v.phase
      put(this.vigil,status)
    }
    const operation=j.conquest?.rival?.offensive
    const tide=currentTide(f)
    const showTide=tide&&!priority&&!status&&!path?.urgent&&(!army||army.town===tide.target)
    const showOperation=operation&&!tide&&!army&&!path?.urgent&&!priority&&!status&&
      (operation.phase==='active'||operation.trial&&operation.phase==='ready'||f.tick-(operation.ended??-Infinity)<12*60)
    if(showTide)put(this.offensive,tideHud(f,tide,this.hud.dataset.liveCompany))
    else if(showOperation)put(this.offensive,offensiveHud(f,operation,this.hud.dataset.liveCompany))
    this.goal.hidden=!!showOperation || (!army&&(!!showTide||!path||!!status||!!priority)) || (j.founded&&!j.conquest)
    const marshal=j.conquest?.rival?.marshal
    const danger=!!(army&&capture(f,army))
    const action=army&&(!marshal?.trial||danger)?'command':'journal'
    if(this.goal.dataset.road!==action)this.goal.dataset.road=action
    this.goal.classList.toggle('invasion',!!army)
    this.goal.classList.toggle('held',!!army&&!invading(army)&&army.stage!=='captured')
    this.goal.classList.toggle('urgent',!!path?.urgent)
    if(j.conquest&&(path||army))put(this.goal,campaignCard(f,path))
    if(path && !j.founded) {
      const defended=o.result==='saved' && j.seat>=0
      const stage=defended ? (j.envoy?2:j.pledged.length>=2?1:0) : j.seat>=0?2:j.followers||fellowship?.length?1:0
      const steps=defended ? [say('Town','城镇'),say('Alliance','盟约'),say('Crown','王冠')] :
        [say('Solo','独行'),say('Party','队伍'),say('Town','城镇')]
      const markers=steps.map((name,i)=>`<i class="${i===stage?'now':i<stage?'done':''}">${name}</i>`).join(icon('arrow'))
      const hint=!f.heroes[0].hp?say('Wounded · Recovering on the road','受伤 · 正在恢复'):
        !path.urgent?path.hint||path.mark:path.kind==='escort'?path.mark:
          path.kind==='army'?say('Protect the teacher','保护工匠'):say('Protect the square · Prevent occupation','守住广场，阻止敌军占领')
      put(this.goal,`<span class="road-steps">${markers}</span><strong>${path.title}</strong><small>${hint}</small>`)
    }
    const names=fellowship?.slice(0,3)??[]
    this.members.hidden=!names.length||j.founded
    if(!this.members.hidden) put(this.members,names.map(c=>{
      const u=f.armies[0][c.index]
      const kind=u?.kind??(c.gift==='oath'?'knight':c.gift==='volley'?'horseBow':'mage')
      const hp=Math.min(100, Math.ceil(100*(u?.hp??0)/TYPES[kind].hp))
      const wait=Math.max(0,Math.ceil((c.down-f.tick)/60))
      const post=j.stewards?.find(q=>q.slot===c.index && q.state!=='away')
      const bar=wait?`<small>${say('Wounded','受伤')} · ${wait}s</small>`:
        post?`<small>${townName(towns[post.town])}</small>`:`<i><em style="width:${hp}%"></em></i>`
      const effect=!wait && b.teams[0].adventurer && c.cast ? c.gift==='oath'?
        c.cast.healed?'+'+c.cast.healed+say(' HP',' 生命'):say('Heal','治疗'):
        (c.gift==='volley'?say('Volley','齐射'):say('Bolt','闪电'))+' ×'+c.cast.targets.length : ''
      return `<span>${miniFigure(kind)}<b>${c.name}${effect?' <strong>'+effect+'</strong>':''}</b>${bar}</span>`
    }).join(''))
    if(this.hud.classList.contains('directing')) {
      this.nav.hidden=false
      const links=[{id:'towns',label:say('Towns','城镇')},{id:'journal',label:say('Journal','日志')},{id:'trade',label:say('Trade routes','商路')},
        {id:'gear',label:say('Equipment','装备')},...remote]
      put(this.nav,(path&&!j.conquest?`<strong>${path.title}</strong><small>${path.story}</small>`:'')+
        links.map(a=>`<button data-road="${a.id}">${a.label}${a.id==='towns'?'<kbd>B</kbd>':icon('arrow')}</button>`).join('')+
        (r?.joined?`<small>${r.names.join(' & ')}${say(' joined after you saved the wagon.','在你救下马车后加入。')}</small>`:'')+
        (o.project?`<small>${townName(towns[o.town])} · ${building(o.project.kind)}</small>`:''))
    }
    // One focal point. Direct dodge cues win, then a threatened camp or
    // flag. A live army stays on screen between phase announcements.
    const threat=!!this.hud.querySelector('#road-note.urgent:not([hidden])')
    const home=this.hud.querySelector<HTMLElement>('#warning.danger[data-office="protect"]:not([hidden])')
    const urgent=!!path?.urgent&&!threat&&!danger
    const moon=moonAlert(f)
    const captains=j.conquest?.rival?.initiative
    const alarm=captains&&captainAlarm(f.tick,j.reports??[])
    const warning=threat?undefined:
      home&&!f.exposed[0]?{title:say('Defend your camp','保卫主营'),detail:home.textContent??'',tone:'danger' as const,art:icon('hold')}:
      danger&&!f.exposed[0]?undefined:alarm&&!f.exposed[0]?notice(f,alarm):battleAlert(f)??moon
    const covered=threat||!!warning||urgent
    const paused=this.open||this.hud.classList.contains('directing')
    const key=army?[army.town,army.stage,army.since,Number(danger),Number(!!marshal?.broken)].join('/'):''
    const expanded=this.spotlight.update(f.round,f.tick,key,covered||paused)||danger
    const center=!!army&&!covered
    this.offensive.hidden=!showOperation&&(!showTide||!!army&&!center)
    this.hud.classList.toggle('invasion-live',center)
    this.hud.classList.toggle('invasion-small',center&&!expanded)
    this.goal.classList.toggle('falling',danger)
    if(this.goal.dataset.phase!==key)this.goal.dataset.phase=key
    const verdict=!!status&&(v?.phase==='held'||v?.phase==='lost')&&!covered&&!army
    this.vigil.classList.toggle('verdict',verdict)
    const blocked=paused||covered||expanded||verdict
    const camp=j.conquest && visibility(f,0,CAMPS[1])===2?f.exposed[1]:undefined
    const event=roadFeed.update(f.round,f.tick,j.reports??[],blocked,camp,army,j.banners?.support,captains)
    const atStone=this.local.some(a=>a.id==='memorial')
    const tribute=event?.kind==='memorial'&&event.event==='remembered'
    const noticeNow=event?notice(f,event):undefined
    const quiet=atStone&&path?.action==='memorial'&&!tribute&&noticeNow?.tone!=='danger'
    const note=warning??(urgent&&path?{title:path.title,detail:path.hint||path.mark,tone:'danger' as const,art:icon('hold')}:quiet?undefined:noticeNow)
    this.report.classList.toggle('tribute',!!tribute&&atStone&&!covered)
    if(tribute&&atStone&&!covered)this.prompt.hidden=true
    this.hud.classList.toggle('notice-open',covered||expanded||!!note||verdict)
    this.report.hidden=!note
    if(note){
      this.report.dataset.tone=note.tone??''
      this.report.classList.toggle('alarm',covered||event?.kind==='reinforce'&&event.state==='blocked')
      const defend=home&&warning?'<button data-office="protect">'+say('Defend','回防')+'</button>':''
      put(this.report,'<i>'+(note.art??icon(note.tone==='danger'?'x':'check'))+'</i><span>'+noticeBody(note)+'</span>'+defend)
    }
    const recent=roadFeed.routine
    const rest=recovery(f)
    const losses=this.hud.querySelector('#news.urgent:not([hidden])')?.textContent
    const routine=recent && f.tick-recent.at<270 && !blocked&&!losses?notice(f,recent):undefined
    this.log.classList.toggle('losses',!!losses)
    const summary=routine&&levySummary()
    const update=summary&&recent&&'town' in recent&&recent.town!==undefined&&towns[recent.town]?
      townName(towns[recent.town])+' · '+summary:routine?routine.title+' · '+routine.detail:''
    // A pinned siege already shows the live order directly above this log.
    const message=roadFeed.dispatch
    const pinned=message?.kind==='captainSiege'&&((showOperation&&operation.flank===message.town)||!this.goal.hidden&&
      this.goal.querySelector('[data-siege-front]')?.getAttribute('data-siege-front')===String(message.town))
    const dispatch=!paused&&!pinned&&message?dispatchNotice(f,message):undefined
    const lines=[losses||(!dispatch&&update),rest].filter(Boolean)
    this.log.hidden=!dispatch&&(!lines.length||!!(status&&army))
    if(!this.log.hidden){
      const card=dispatch?`<div class="dispatch" data-tone="${dispatch.tone??''}">${dispatch.art??''}<span>${noticeBody(dispatch)}</span></div>`:''
      put(this.log,card+lines.map(line=>'<small>'+line+'</small>').join(''))
    }
    if (f.outcome!==null) this.close()
  }

  interact(fallback=true) {
    if(this.open) return false
    if(!this.local.length) {
      if (!fallback) return false
      const v=this.f?.basin?.journey?.pass?.vigil
      if(v?.phase==='offer'){
        this.execute(veteranOffer(this.f!,v))
        return true
      }
      if (!this.remote.length) return false
      this.choose(say('Field orders','战场指令'),say('Choose an order','选择指令'),this.remote)
      return true
    }
    if (this.local.length===1||this.local[0].id==='council') this.present(this.local[0])
    else this.choose(say('Nearby','附近'),say('Choose an action','选择行动'),this.local)
    return true
  }

  private present(action:Choice) {
    const f=this.f!,b=f.basin!,o=b.journey!.opening!,r=b.frontier!.rescue
    const round=f.round
    if(action.id==='council') {
      if(!this.open&&!this.pause(true))return
      this.open=true
      this.menu.hidden=false
      this.menu.classList.remove('road-warning')
      this.hud.classList.add('conversing')
      this.council=new Council(this.menu,f,this.local.length>1,
        ()=>this.close(),()=>{
          this.council=undefined
          this.previous=undefined
          this.choose(say('Nearby','附近'),say('Choose an action','选择行动'),this.local)
        },choice=>{this.close();this.execute(choice)})
    } else if(action.id==='meet' && r) {
      const cast=r.names.map(name=>name==='Aldric'?`${miniFigure('knight')} Aldric · ${say('Knight · Heals wounds','骑士 · 治疗伤员')}`:
        `${miniFigure('horseBow')} Mara · ${say('Archer · Fires volleys','骑射手 · 齐射')}`).join('')
      this.choose(say('The guards of Redwake','赤帆营的护卫'),say('“You saved our families. Take us back to Redwake and we’ll fight for our home.”','“你救了我们的家人。带我们回赤帆营，我们会为家园而战。”'),
        [{id:'greet',message:{type:'greet',round},label:say('Form a party','组建队伍'),detail:say('1 Follow · 2 Hold · 3 Charge','1 跟随 · 2 坚守 · 3 冲锋')}],cast)
    } else if(action.id==='memorial'){
      if(!this.open&&!this.pause(true))return
      this.open=true
      this.hud.classList.add('conversing')
      this.menu.hidden=false
      this.menu.classList.remove('road-warning')
      this.desk=new MemorialDesk(this.menu,f,action.town!,choice=>{
        if(!choice)return this.back()
        this.execute(choice)
        this.close()
      })
    } else if(action.id==='residents') {
      this.towns(false,action.town,'residents')
    } else if(action.id==='captain') {
      this.towns(false,action.town,'captain')
    } else if(action.id==='build'||action.id==='stock') {
      this.towns(false,action.town??o.town,action.id==='stock')
    } else if(action.confirm) {
      this.choose(action.label,action.context??'', [action])
    } else {
      this.close()
      this.execute(action)
    }
  }

  towns(fromCommand:boolean,town?:number,workshop:boolean|'captain'|'residents'=false){
    if(!this.f || (!this.open&&!this.pause(true)))return
    this.open=true
    this.returnToCommand=fromCommand
    this.hud.classList.add('conversing')
    this.menu.hidden=false
    this.menu.classList.remove('road-warning')
    this.desk=new TownDesk(this.menu,this.f,action=>{
      if(!action)return this.back()
      // Field orders must reach the simulation while the desk is paused.
      if(action.message?.type==='field'){
        this.execute(action)
        this.close()
        return
      }
      this.close()
      this.execute(action)
    },town,workshop)
  }

  private choose(title:string, text:string, options:Choice[], portraits='') {
    if (!this.open && !this.pause(true)) return
    this.open=true
    this.options=options
    this.index=0
    this.hud.classList.add('conversing')
    this.menu.hidden=false
    const single=options.length===1
    this.menu.classList.toggle('road-warning',single&&!!options[0].warning)
    this.menu.innerHTML=`<section><header><h2 id="road-title">${title}</h2>
      <button data-road="close">${this.previous?say('Back','返回'):say('Later','稍后')}<kbd>Esc</kbd></button></header>
      ${portraits?'<div class="road-portraits">'+portraits+'</div>':''}${text?'<p>'+text+'</p>':''}
      ${options.map((a,i)=>{
        const art=a.art??(a.item?itemIcon(a.item):'')
        if(single)return a.detail?`<div class="road-summary">${art}<span>${a.detail}</span></div>`:''
        return `<button data-option="${i}" aria-pressed="${i===0}">${art}<span>${a.label}
          ${a.detail?'<small>'+a.detail+'</small>':''}</span><kbd>${i+1}</kbd></button>`
      }).join('')}
      <p class="road-context" hidden></p>
      <footer>${say('Paused','已暂停')}${single?'':say(' · ↑ ↓ Select',' · ↑ ↓ 选择')}<button data-road="confirm"></button></footer></section>`
    this.select(0)
  }

  private select(index:number) {
    this.index=index
    const choice=this.options[index]
    this.menu.querySelectorAll<HTMLElement>('[data-option]').forEach((btn,i)=>{
      btn.setAttribute('aria-pressed', String(i===index))
      if(i===index)btn.scrollIntoView({block:'nearest'})
    })
    const context=this.menu.querySelector<HTMLElement>('.road-context')!
    context.hidden=this.options.length===1 || !choice.context
    context.textContent=choice.context??''
    const next=this.opensDetail(choice)
    context.classList.toggle('danger',!!choice.warning)
    const action=next?say('Continue','继续'):choice.confirm??(
      this.options.length===1?choice.label:say('Confirm','确认'))
    this.menu.querySelector('[data-road="confirm"]')!.innerHTML='<kbd>F</kbd>'+action
  }

  private opensDetail(choice:Choice){
    return ['meet','build','stock','council','captain','residents','memorial'].includes(choice.id)||((choice.id==='forge'||choice.warning)&&this.options.length>1)
  }
  private confirm(){
    const choice=this.options[this.index]
    if(this.opensDetail(choice)){
      this.previous={options:this.options,index:this.index}
      this.present(choice)
    }
    else {
      this.close()
      this.execute(choice)
    }
  }

  key(code:string) {
    if(code==='Escape')return this.back()
    if(this.council)return this.council.key(code)
    if(this.desk)return this.desk.key(code)
    if(['Enter','NumpadEnter','KeyF'].includes(code))return this.confirm()
    if(/^(Digit|Numpad)[1-9]$/.test(code)) {
      const index=Number(code.slice(-1))-1
      if(this.options[index])this.select(index)
    }
    if(['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Tab'].includes(code)) {
      const offset=code==='ArrowUp'||code==='ArrowLeft'?-1:1
      this.select((this.index+offset+this.options.length)%this.options.length)
    }
  }
  private back() {
    if(this.council)return this.council.back()
    this.desk=undefined
    if(this.returnToCommand) {
      this.close()
      return this.execute({id:'command',label:''})
    }
    if(!this.previous)return this.close()
    const {options,index}=this.previous
    this.previous=undefined
    this.choose(say('Nearby','附近'),say('Choose an action','选择行动'),options)
    this.select(index)
  }
  close() {
    if(!this.open) return
    this.previous=undefined
    this.open=false
    this.council=undefined
    this.desk=undefined
    this.returnToCommand=false
    this.hud.classList.remove('conversing')
    this.menu.hidden=true
    this.pause(false)
  }
}
