import { TYPES } from '../game/content'
import { wares, type Ware } from '../game/estateRules'
import { replaceTarget } from '../game/recruitExchange'
import { isRequestOrder } from '../game/peopleRules'
import type { Protection } from '../game/convoy'
import type { Control } from '../game/runner'
import { PASS_REACH } from '../game/mountainPass'
import { escortOffer } from './convoyText'
import { LETTER_REACH } from '../game/passLetters'
import { deliveryCount, roadStatus } from './mountainRoadText'
import { veteranOffer, veteranPrompt, veteranStatus } from './veteran'
import { atCaptainPost } from '../game/stewards'
import { Council } from './council'
import { moonAlert } from './moonText'
import { battleAlert, campaignCard } from './conquestText'
import { invading } from '../game/rivalCampaign'
import { capture } from './invasion'
import { rememberTarget } from './roadTarget'
import { captainAlarm, Spotlight } from './roadFeed'
import { roadFind } from '../game/map'
import { CAMPS, dist2, type Frame } from '../game/model'
import { visibility } from '../game/vision'
import { GREETING_RADIUS } from '../game/roadfolk'
import { REFUGE_RADIUS } from '../game/roadCombat'
import { fieldHealth, maxHealth } from '../game/vitals'
import { say, t } from '../i18n'
import { miniFigure } from './basinArt'
import { fieldActions, type FieldAction } from './fieldActions'
import { fieldMenu, moveFieldSelection, isRite, riteTitle } from './fieldEvents'
import './fieldEvents.css'
import { TownDesk, type TownPage } from './townDesk'
import type { Office } from './office'
import { encounterPeople, focusPerson } from './peopleDesk'
import { canMeet } from './peopleRoad'
import { combineNearbyHarvest, includePlot, nearbyWork } from './nearbyWork'
import { marketTown } from './estatePlans'
import { goodName } from './wealthNames'
import { MEMORIAL_REACH, memorialSite, townMemorials } from '../game/memorial'
import { MemorialDesk } from './memorialDesk'
import { lossNames } from './memorialText'
import { residentFocus } from '../game/settlementTypes'
import { roleName, workName } from './settlementText'
import { captainTask, hallName } from './stewardText'
import './townDesk.css'
import './buildQueueDesk.css'
import { townName } from './frontierText'
import { icon } from './icons'
import { building, dispatchNotice, levySummary, notice, noticeBody, roadFeed } from './roadReports'
import { realmGoal, type Tale } from './trails'
import { coronationProgress } from './coronation'
import { bearing, type FieldReports } from './fieldReports'
import { claimChoices } from './highwayChoices'
import { caravanPrompt } from './merchantChoices'
import { offensiveHud } from './offensiveBook'
import { currentTide, tideHud } from './tideBook'
import './adventure.css'
import './veteran.css'

type Choice=FieldAction & {focusWare?:Ware}
const touch=globalThis.matchMedia?.('(pointer:coarse)')

function pledge(f:Frame):Choice {
  const b=f.basin!,j=b.journey!,p=b.frontier!.towns[j.town],town=townName(p)
  if(j.town===j.seat&&p.owner===0)return {id:'council',label:say('Convene the council','召集议会'),
    detail:town+say(' · Compare founding traditions',' · 比较立国传统')}
  const message={type:'pledge' as const,round:f.round,town:j.town,banner:-1}
  if (j.realms) {
    const capture = j.realms.otherTowns.includes(p.id)
    return {id:'pledge',message,
      label:(capture?say('Capture ','夺取'):p.city&&p.orcs?say('Reclaim ','收复'):say('Claim ','占领'))+town,
      detail:capture ? say('Transfer the town and its stores','接管城镇和物资') :
        say('Your towns','你的城镇')+' · '+(j.pledged.length+1),
      context:capture ? say('The other ruler loses this town, its workshops and its recruits.',
        '对方将失去这座城镇、工坊和兵源。') :
        say('The town will train your soldiers. Hold two towns and return to your first to choose a crown.',
          '城镇将为你训练士兵。拥有两城后，回到首城选择立国传统。'),
      confirm:say('Raise your flag','升起旗帜')}
  }
  const first=j.seat<0&&!j.opening!.project
  const reclaim=p.city&&p.orcs||j.opening?.town===p.id && j.opening.result==='lost'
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

function singleTown(local:Choice[]){
  const town=local[0]?.town
  return town!==undefined&&local.every(a=>a.town===town&&
    (a.id==='captain'||a.id==='stock'||a.id==='build'))
}

export function nearby(f:Frame,path?:Tale) {
  const b=f.basin!, j=b.journey!, h=f.heroes[0], {towns,rescue:r}=b.frontier!
  const aboard=j.dragon.mounted||j.walking?.aboard||j.harvest?.flight!==undefined
  if(!aboard&&b.teams[0].editing>=0)return {local:[],remote:[]}
  const actions=fieldActions(f), local:Choice[]=actions.filter(a=>!a.remote), remote=actions.filter(a=>a.remote||a.id==='citadel:recall')
  if (h.hp && !h.back && h.slot===-1 && !aboard) {
    const find=roadFind(b,h)
    if (find) {
      const charge=f.partner && (find.kind==='relic'||find.kind==='emitter'||find.kind==='device')
      const pickup:Choice={id:'find',spot:find,label:charge?say('Collect ','拾取')+t(find.kind):say('Collect spoils','拾取战利品'),
        detail:charge?say('E · Rush to use one charge','E · 突进时消耗一件'):undefined,
        pickup:{action:find.kind,target:find.id,raised:0,serial:0}}
      if(charge)local.unshift(pickup)
      else local.push(pickup)
    }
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
    const village=towns.find(t=>canMeet(f,t))
    if(village?.life && !j.memory?.trial && j.memory){
      const l=village.life,{resident,work,hall}=residentFocus(village,h,halls)
      const close=hall?dist2(h,hall)<=150**2:work&&dist2(h,work)<=145**2
      const contact=focusPerson(f,village,path?.action==='residents'?path.request?.person:undefined)
      const visit:Choice={id:'residents',spot:hall??work??village,town:village.id,label:say('Talk to ','交谈 · ')+(contact??resident).name,
        detail:townName(village)+' · '+(contact?say('Waiting for you','等你答复'):hall?hallName(hall.gift):work?workName(work.kind):roleName(resident.craft))}
      // The town desk also offers Captain. Avoid two prompts for one door.
      const appointment=local.findIndex(a=>a.id==='captain'&&a.town===village.id)
      if(l.trial||close||l.successionTrial||work&&appointment>=0&&!halls?.some(v=>v.town===village.id)){
        if(appointment>=0)local.splice(appointment,1)
        local.unshift(visit)
      }else local.push(visit)
    }
    if (j.ready) local.unshift(pledge(f))
    if(j.pass&&!j.pass.forge&&dist2(h,j.pass.gate)<=PASS_REACH**2)
      local.unshift({id:'pass',spot:j.pass.gate,label:j.pass.tradeOnly?say('Choose a trading post','选择商站'):say('Beyond the Mountain Pass','越过山隘'),
        detail:j.pass.tradeOnly?say('Link one town to Frosthaven','让一座城镇与霜港村通商'):j.pass.foothold?say('Regroup in Frosthaven','在霜港村集结'):say('Choose who travels with you','选择远征队伍'),message:{type:'pass',order:'prepare',round:f.round}})
    j.pass?.letters?.forEach((letter,i)=>{
      if(dist2(h,letter.site)<=LETTER_REACH**2)local.unshift({
        id:'letter/'+i,spot:letter.site,label:letter.scene==='watch'?say('Visit the barricade','查看路障'):say('Visit the travelers’ camp','探访旅人营地'),
        detail:townName(towns[letter.town])+say(' · Letter from ',' · 来信人 ')+letter.name,
        message:{type:'pass',order:{letter:i},round:f.round}})
    })
    const forge=j.pass?.forge,road=j.pass?.road
    if(forge&&(!f.partner||j.pledged.includes(forge.town)&&!towns[forge.town].orcs)&&
      (dist2(h,j.pass!.gate)<=PASS_REACH**2||towns[forge.town].owner===0&&dist2(h,forge)<145**2)){
      local.unshift({id:'pass',spot:dist2(h,j.pass!.gate)<=PASS_REACH**2?j.pass!.gate:forge,label:say('Visit Frosthaven','重返霜港村'),
        detail:road?roadStatus(road):say('Meet Liv · Open the trade route','找莉芙开通商路'),message:{type:'pass',order:'visit',round:f.round}})
    }
    if(road?.deliveries&&dist2(h,road.stall)<140**2){
      local.push({id:'forge',label:say('Frosthaven trading post','霜港商站'),detail:roadStatus(road),
        context:deliveryCount(road.deliveries)+say(' from Frosthaven. ','，来自霜港村。')+
          (road.settled!==undefined?road.guest+say(' lives here. B → Residents to talk. ',' 定居于此。按 B → 居民 交谈。'):'')+
          (j.pass?.tradeOnly?say('Visit Frosthaven from the trading post or mountain pass.','从商站或山隘可重返霜港村。'):
            say('Visit Frosthaven from the forge or mountain pass.','从锻炉或山隘可重返霜港村。')),confirm:say('Back to the road','继续旅程')})
    }
    local.push(...encounterPeople(f))
    nearbyWork(f,local,path?.action)
    includePlot(f,local)
    if (r?.phase==='waiting' && dist2(h,r)<=GREETING_RADIUS**2)
      local.unshift({id:'meet',label:say('Talk to ','交谈 · ')+r.names.join(' & '),detail:say('Invite the guards you saved','邀请获救的护卫加入')})
    if(j.standard?.memorials?.length){
      const home=towns.find(t=>t.owner===0&&dist2(h,memorialSite(t))<=MEMORIAL_REACH**2)
      const stone=home&&townMemorials(j.standard,home.id)[0]
      if(home&&stone){
        const choice:Choice={id:'memorial',town:home.id,spot:memorialSite(home),label:stone.visited===undefined?
          say('Read the names','阅读碑文'):say('Revisit the memorial','重访纪念碑'),
          detail:townName(home)+' · '+lossNames(stone)}
        if(stone.visited===undefined)local.unshift(choice)
        else local.push(choice)
      }
    }
  }
  // Don't preselect a declaration of war while visiting a merchant.
  // A tracked city, like other tracked tasks, still takes priority below.
  const first=local[0]?.message
  if(first?.type==='diplomacy'&&first.order.action==='declare'){
    const peaceful=local.findIndex(a=>!a.warning&&!a.unavailable)
    if(peaceful>0)local.unshift(...local.splice(peaceful,1))
  }
  const lead=path?.action??(j.wealth?.princes.merchants.some(w=>w.hiring)&&r?.phase==='company'&&j.seat<0?
    local.find(a=>a.id.startsWith('barter:escort:'))?.id:undefined)
  // A pinned task takes priority. At the workshop door put recruitment
  // before routine town visits, without hiding the other nearby actions.
  const index=lead?local.findIndex(a=>a.id===lead&&(!['stock','supplies'].includes(lead)||a.town!==undefined&&path?.place===towns[a.town])):
    ['captain','residents','build'].includes(local[0]?.id)?
      local.findIndex(a=>a.id==='stock'&&a.spot&&dist2(a.spot,h)<82**2):-1
  // A shipment can change a resident's request while Nearby is open.
  // Keep the displayed ware on this choice, never the price or buy order.
  if(index>=0&&path?.action==='supplies'){
    const ware=path.request?.good??(path.target?.startsWith('supply/shop/')?wares.find(g=>g===path.target!.split('/')[3]):undefined)
    if(ware){
      const choice=local[index]
      choice.focusWare=ware
      choice.detail=goodName(ware)+(choice.detail?' · '+choice.detail:'')
    }
  }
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
  reports?:FieldReports
  private objective!:HTMLButtonElement
  private f?:Frame
  private route?:Tale
  private local:Choice[]=[]
  private remote:Choice[]=[]
  private options:Choice[]=[]
  private previous?:{options:Choice[]; index:number}
  private desk?:TownDesk|MemorialDesk
  private office?:Office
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
    private execute:(action:Choice)=>void,private changed:()=>void=()=>{}) {}

  mount(office?:Office) {
    this.office=office
    if(office)office.constructionDesk=site=>{
      const b=this.f?.basin,j=b?.journey
      if(!b||!j?.opening||!j.founded||!j.wealth)return
      if(!this.open){
        const owned=b.frontier!.towns.filter(t=>t.owner===0&&j.opening!.offers.some(x=>x.town===t.id))
        if(!owned.length)return
        this.towns(false,(owned.find(t=>site>=0&&t.site===site)??owned[0]).id)
      }
      const element=this.menu.querySelector<HTMLElement>('.construction-header')?.parentElement
      if(this.open&&this.desk&&element)return {element,leave:()=>this.close()}
    }
    this.f=undefined
    this.local=[]
    this.remote=[]
    this.deferred=false
    this.hud.classList.remove('adventuring','notice-open','invasion-live','invasion-small')
    this.spotlight=new Spotlight()
    const root=this.hud.querySelector('#field-orders')
    if (!root) return
    root.insertAdjacentHTML('beforeend',`<div id="road-hud" hidden>
      <button id="road-goal" data-road="journal"></button>
      <button id="road-objective" hidden></button>
      <button id="town-key" data-office="open" aria-controls="road-modal"><kbd>B</kbd>${say('Build','建设')}</button>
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
    this.objective=root.querySelector('#road-objective')!
    this.objective.onclick=()=>this.execute({id:'journal',label:''})
    this.report.onclick=e=>{
      const key=(e.target as Element).closest<HTMLElement>('[data-track-alarm]')?.dataset.trackAlarm
      if(key)this.reports?.track(key)
    }
    this.members=this.hud.querySelector('#road-members')!
    this.nav=root.querySelector('#road-nav')!
    // Movement and live co-op can replace the prompt under a finger. Do not
    // commit a new target between pointerdown and click.
    const signature=()=>JSON.stringify(this.local.map(a=>[a.id,a.town,a.slot,a.pickup,a.message,a.track,a.focusWare]))
    let pressed:string|undefined
    this.prompt.onpointerdown=()=>{pressed=signature()}
    this.prompt.onpointercancel=()=>{pressed=undefined}
    this.prompt.onclick=e=>{
      const valid=!e.detail||pressed===undefined||pressed===signature()
      pressed=undefined
      if(!valid||!this.interact(false))this.changed()
    }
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
      if(btn?.dataset.localOrder&&e.detail>1)return
      if(e.target===this.menu || btn?.dataset.road==='close') this.back()
      else if(this.office?.embedded){
        if(btn?.dataset.desk==='town')this.returnToTown()
      }
      else if(this.council && btn)this.council.click(btn)
      else if(this.desk && btn)this.desk.click(btn)
      else if(btn?.dataset.road==='confirm')this.confirm()
      else if(btn?.dataset.option){
        this.select(Number(btn.dataset.option))
        if(this.options[this.index]?.id==='stock')this.confirm()
      }
    }
  }

  update(f:Frame,path?:Tale,objective?:Tale) {
    this.route=path
    const b=f.basin,j=b?.journey,o=j?.opening
    if(!b || !j || !this.goal) return
    if(!o){
      // Standalone checkpoints retain their original number keys. Offer the
      // same F choices as a campaign, without the campaign's town screens.
      this.f=f
      this.goal.hidden=true
      // Flying over a pledge or building plot must still offer landing.
      const aboard=j.dragon.mounted||j.walking?.aboard||j.harvest?.flight!==undefined
      this.local=b.gauntlet||b.onslaught||b.ford||(!aboard&&(j.ready||b.teams[0].editing>=0))?[]:
        fieldActions(f).filter(a=>!a.remote&&a.message&&a.message.type!=='invite')
      if(!aboard&&this.local.length)includePlot(f,this.local)
      this.goal.parentElement!.hidden=!this.local.length&&!this.open
      this.showPrompt(f)
      rememberTarget(f,this.markedChoice())
      return
    }
    if(!this.office?.embedded)this.desk?.refresh(f)
    const {rescue:r,towns,fellowship}=b.frontier!
    this.hud.classList.toggle('adventuring',true)
    this.goal.parentElement!.toggleAttribute('hidden',false)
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
    this.local=priority?[offer]:combineNearbyHarvest(f,local)
    this.remote=remote
    if(f.partner&&this.open&&!this.desk&&!this.council)this.refreshCityOffers(local)
    this.prompt.classList.toggle('veteran',!!priority)
    if(priority){
      this.prompt.hidden=false
      put(this.prompt,veteranPrompt(offer))
    }else this.showPrompt(f)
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
    const title=say('Journal','日志')
    const journal=j.founded?'':`<span class="journal-key" role="img" title="${title}" aria-label="${title} P">${icon('book')}<kbd>P</kbd></span>`
    if(j.conquest&&(army||path&&(!j.realms||path.target!=='conquest'||j.conquest.rival?.trial))||j.realms&&path?.target==='pass') {
      put(this.goal,campaignCard(f,path))
      if(!army&&path?.target==='pass'&&!priority&&!status&&!showTide&&!showOperation)this.goal.hidden=false
    } else if (j.realms) {
      this.goal.hidden=!!(priority||status||showOperation||showTide)
      this.goal.classList.remove('urgent')
      const war=j.realms.mode==='war'
      const relation=war?say('PvP on','玩家对战开启'):say('Allied kingdoms','结盟王国')
      const head=j.founded?relation:coronationProgress(j).title+' · '+relation
      const route=path?.kind==='people'||path?.kind==='kingdom'&&!j.founded?path:realmGoal(f)
      const h=f.heroes[0],target=route.place
      const direction=target ? ['→','↘','↓','↙','←','↖','↑','↗'][
        (Math.round(Math.atan2(target.y-h.y,target.x-h.x)*4/Math.PI)+8)%8] : ''
      const hint=!h.hp?'':target ? direction+' '+(route.action==='council'?'':route.mark+' ')+
        Math.round(Math.sqrt(dist2(h,target)))+' · '+route.hint : route.hint
      put(this.goal,`<span class="road-steps"><i class="now">${head}</i></span><strong>${route.title}</strong>${journal}${hint?'<small>'+hint+'</small>':''}`)
    } else if(path && !j.founded) {
      const markers=`<i class="now">${coronationProgress(j).title}</i>`
      const hint=!f.heroes[0].hp?'':
        !path.urgent?path.hint||path.mark:path.kind==='escort'?path.mark:
          say('Protect the square · Prevent occupation','守住广场，阻止敌军占领')
      put(this.goal,`<span class="road-steps">${markers}</span><strong>${path.title}</strong>${journal}${hint?'<small>'+hint+'</small>':''}`)
    }
    const task=objective??path
    this.objective.hidden=!task||!(this.goal.hidden||army||path?.urgent&&task!==path)
    if(task&&!this.objective.hidden){
      const progress=j.founded?'':coronationProgress(j).title
      put(this.objective,(progress?'<i>'+progress+'</i>':'')+'<strong>'+task.title+'</strong><small>'+(task.hint||task.mark)+'</small>')
    }
    const names=fellowship?.filter(c=>!j.company || j.company.includes(c.index)).slice(0,3)??[]
    this.members.toggleAttribute('hidden',!names.length||j.founded)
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
      const orders=remote.filter(a=>!isRite(a))
      if(remote.some(isRite))orders.push({id:'crownOrders',label:say('Eternal Crown','永恒王冠')})
      const links=[{id:'towns',label:say('Towns','城镇')},{id:'journal',label:say('Journal','日志')},{id:'trade',label:say('Trade routes','商路')},
        {id:'gear',label:say('Equipment','装备')},...orders]
      const alone=!j.founded&&!j.followers&&!j.banners?.posts.length&&!j.banners?.summons?.count
      const rescue=alone&&!j.realms&&path?.kind==='kingdom'&&r&&r.phase!=='company'&&r.phase!=='missed'
      const route=path&&!j.conquest?`<strong>${path.title}</strong><small>${path.story}</small>`:''
      const guide=alone?`<aside class="first-party">
        <b>${say('Find your first companion','寻找第一位同伴')}</b>
        ${rescue?route:'<small>'+say('Help travelers in battle. Survivors may join you.','帮旅人击退敌人，获救者可能会加入队伍。')+'</small>'}
        ${rescue&&path.hint?'<small>'+(touch?.matches?say('Back to battle','返回战场'):say('Tab to return','按 Tab 返回战场'))+' · '+path.hint+'</small>':''}
      </aside>`:''
      put(this.nav,guide+(rescue?'':route)+
        links.map(a=>`<button data-road="${a.id}">${a.label}${!touch?.matches&&(a.id==='towns'||a.id==='journal')?'<kbd>'+(a.id==='towns'?'B':'P')+'</kbd>':icon('arrow')}</button>`).join('')+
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
    const paused=this.open||this.hud.classList.contains('directing')||this.hud.classList.contains('celebrating')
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
    // A weapon comparison occupies the receipt space on compact screens.
    // Hold ordinary reports in the feed while urgent field alerts stay live.
    const blocked=paused||covered||expanded||verdict||!!j.hoard.offer
    const camp=j.conquest && j.peaceAt===undefined && visibility(f,0,CAMPS[1])===2?f.exposed[1]:undefined
    const event=roadFeed.update(f.round,f.tick,j.reports??[],blocked,camp,army,j.banners?.support,captains)
    const atStone=this.local.some(a=>a.id==='memorial')
    const tribute=event?.kind==='memorial'&&event.event==='remembered'
    const noticeNow=event?notice(f,event):undefined
    const quiet=atStone&&path?.action==='memorial'&&!tribute&&noticeNow?.tone!=='danger'
    const alert=this.reports?.alert
    const showAlert=alert&&!paused&&!threat&&!home&&!alarm&&!f.exposed[0]&&
      (!noticeNow||urgent||!!warning||!!this.reports?.current)&&(!urgent||!!o.raid)
    const note=showAlert?{title:alert.title,detail:alert.detail,tone:'danger' as const,art:icon('hold')}:
      warning??(urgent&&path?{title:path.title,detail:path.hint||path.mark,tone:'danger' as const,art:icon('hold')}:quiet?undefined:noticeNow)
    this.report.classList.toggle('tribute',!!tribute&&atStone&&!covered)
    if(tribute&&atStone&&!covered)this.prompt.hidden=true
    this.hud.classList.toggle('notice-open',covered||expanded||!!note||verdict)
    this.report.hidden=!note
    if(note){
      const tone=note.tone??''
      if(this.report.dataset.tone!==tone)this.report.dataset.tone=tone
      this.report.classList.toggle('alarm',!!showAlert||covered||event?.kind==='reinforce'&&event.state==='blocked')
      const defend=home&&warning?'<button data-office="protect">'+say('Defend','回防')+'</button>':''
      if(showAlert){
        const tracked=this.reports?.tracked?.key===alert.key
        // Keep the hit target stable while the distance or attacker count changes.
        put(this.report,'<button data-track-alarm="'+alert.key+'"><i>'+icon('hold')+'</i><span><b></b><small></small></span><em></em></button>')
        const btn=this.report.querySelector('button')!
        const set=(tag:string,value:string)=>{
          const el=btn.querySelector(tag)!
          if(el.textContent!==value)el.textContent=value
        }
        const direction=bearing(f.heroes[0],alert.destination)
        set('b',center&&alert.key==='rival/'+army?.town?direction:alert.title+' · '+direction)
        const front=j.conquest?.fronts.find(a=>a.town===alert.town&&a.route!==undefined&&alert.key.startsWith(a.foe+'/'))
        const route=front?.route===undefined||alert.town===undefined||alert.town<0?'':' · '+townName(towns[front.route])+' ↔ '+townName(towns[alert.town])
        set('small',alert.detail+route)
        set('em',this.reports?.replayable(alert.key)?say('Live ↗','重看实况 ↗'):
          tracked?say('✓ M Map','✓ M 地图'):say('Track ↗','追踪 ↗'))
        btn.title=tracked?say('M · Open map. Click again to stop tracking.','按 M 打开地图，再点取消追踪'):say('Track on the map','在地图上追踪')
        btn.setAttribute('aria-pressed',String(tracked))
      }else put(this.report,'<i>'+(note.art??icon(note.tone==='danger'?'x':'check'))+'</i><span>'+noticeBody(note)+'</span>'+defend)
    }
    const recent=roadFeed.routine
    const rest=recovery(f)
    const losses=this.hud.querySelector('#news.urgent:not([hidden])')?.textContent
    const routine=recent && f.tick-recent.at<270 && !blocked&&!losses?notice(f,recent):undefined
    this.log.classList.toggle('losses',!!losses)
    rememberTarget(f,this.markedChoice(),event??(routine?recent:undefined))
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

  // The open list can outlive its original frame in co-op. Follow the
  // selected object only while it is still an available local action.
  private markedChoice(){
    if(!this.open || this.desk || this.council)return this.local[0]
    const pick=this.options[this.index]
    if(pick && !pick.remote)return this.local.find(a=>a.id===pick.id && a.town===pick.town &&
      a.slot===pick.slot && a.track===pick.track && a.pickup?.target===pick.pickup?.target)
  }

  private showPrompt(f:Frame){
    const local=this.local,j=f.basin!.journey!
    this.prompt.toggleAttribute('hidden',!local.length)
    if(local.length&&j.walking?.aboard){
      put(this.prompt,`<kbd>F</kbd><span>${say('Citadel orders','巨城指令')}<small>${say('Leave or send a rescue patrol','下城或派出救援队')}</small></span>`)
    }else if(local.length) {
      const first=local[0]
      const rite=isRite(first),caravan=caravanPrompt(local)
      const detail=rite?local.filter(isRite).map(a=>a.label).join(' / '):caravan?.detail??first.detail
      const desk=local.length>1&&singleTown(local)
      const more=desk?'<b>'+local[1].label+'</b>':local.length>1?'<b>'+local.length+say(' choices',' 项选择')+'</b>':''
      put(this.prompt,`<kbd>F</kbd><span>${rite?riteTitle(first):caravan?.label??first.label}${detail?'<small>'+detail+'</small>':''}</span>${more}`)
    }
  }

  crownOrders(){
    const choices=this.remote.filter(isRite)
    if(choices.length)this.choose(riteTitle(choices[0]),'',choices)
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
    const first=this.local[0]
    const instant=this.f?.partner && first.pickup && ['relic','emitter','device'].includes(first.pickup.action)
    // Recruiting and appointing a captain are already tabs on the same
    // town desk. Do not ask for a second confirmation just to open it.
    if (this.local.length===1||first.id==='council'||instant||singleTown(this.local)) this.present(first)
    else this.choose(say('Nearby','附近'),say('Choose an action','选择行动'),this.local)
    return true
  }

  private present(action:Choice) {
    const f=this.f!,b=f.basin!,o=b.journey!.opening!,r=b.frontier!.rescue
    const site=action.exchange
    if(site!==undefined){
      const choices:Choice[]=(b.journey!.replacements??[]).map(c=>{
        const target=replaceTarget(site,c), id='№'+c.serial
        const rank=c.rank===2?t('elite'):c.rank===1?t('veteran'):say('Regular','普通兵')
        const label=t(c.kind)+' '+id
        return {id:target,replacement:true,slot:c.slot,art:miniFigure(c.kind),label,
          detail:rank+' · '+t('merit')+' '+c.merit+' · '+c.hp+say(' HP',' 生命'),
          context:label+say(' leaves permanently. ',' 将永久离队。')+t(c.role)+say(' joins in their place.',' 加入队伍。'),
          confirm:say('Replace ','替换 ')+id,message:{type:'barter',round:f.round,target,intent:target}}
      })
      if(!choices.length){this.close();return this.changed()}
      return this.choose(action.label,say('Army full. Choose one regular to leave, or return later.',
        '部队已满。选择一人离队，或稍后再来。'),choices)
    }
    const round=f.round
    if(action.id.startsWith('claim/')){
      const claim=claimChoices(f,Number(action.id.slice(6)))
      if(!claim){this.close();this.changed();return}
      return this.choose(claim.title,claim.text,claim.options)
    }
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
      const cast=r.names.map(name=>{
        const knight=name==='Aldric'
        const role=knight?say('Knight · Heals wounds','骑士 · 治疗伤员'):say('Archer · Fires volleys','骑射手 · 齐射')
        return `<div class="ui-card">${miniFigure(knight?'knight':'horseBow')}<span><b>${knight?'Aldric':'Mara'}</b><small>${role}</small></span></div>`
      }).join('')
      this.choose(say('The guards of Redwake','赤帆营的护卫'),say('“You saved our families. Take us back to Redwake and we’ll fight for our home.”','“你救了我们的家人。带我们回赤帆营，我们会为家园而战。”'),
        [{id:'greet',message:{type:'greet',round},label:say('Form a party','组建队伍'),detail:say('1 Follow · 2 Hold · 3 Charge','1 跟随 · 2 坚守 · 3 冲锋')}],cast)
    } else if(action.id==='farm'||action.id==='supplies') {
      // A lost town or out-of-reach market must not fall back to another shop.
      if(action.id==='supplies'&&!o.offers.some(a=>a.town===action.town)&&marketTown(f)?.id!==action.town){
        this.close()
        return this.changed()
      }
      this.towns(false,action.town,action.id,action.focusWare)
    } else if(action.id==='memorial'){
      if(!townMemorials(f.basin!.journey!.standard,action.town!).length){this.close();return this.changed()}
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

  towns(fromCommand:boolean,town?:number,workshop:TownPage=false,ware?:Ware){
    if(!this.f || (!this.open&&!this.pause(true)))return
    this.open=true
    this.returnToCommand=fromCommand
    this.hud.classList.add('conversing')
    this.menu.hidden=false
    this.menu.classList.remove('road-warning')
    const path=this.route
    const focus=workshop==='residents'&&path?.action===workshop&&town!==undefined&&path.place===this.f.basin!.frontier!.towns[town]?
      path.request?.person:ware
    this.desk=new TownDesk(this.menu,this.f,action=>{
      if(!action)return this.back()
      if(action.id==='office')return this.office?.kingdom(action.town)
      const m=action.message
      // Local work never sends the player out of town. Wait for the worker's
      // updated quote here so the next order can use the new balance.
      if(m?.type==='guilds'&&m.target?.startsWith('guilds:train:')||
        m?.type==='townQueue'||m?.type==='commission'||m?.type==='estate'&&'town' in m.order||
        m?.type==='people'&&isRequestOrder(m.order))
        return this.execute(action)
      if(m?.type==='shipment'){
        this.desk=undefined
        return this.chooseEscort(m)
      }
      // Field orders must reach the simulation while the desk is paused.
      if(action.message?.type==='field'){
        this.execute(action)
        this.close()
        return
      }
      this.close()
      this.execute(action)
    },town,workshop,focus,this.office)
  }

  private chooseEscort(m:Extract<Control,{type:'shipment'}>){
    const f=this.f!,towns=f.basin!.frontier!.towns,j=f.basin!.journey!
    const route=townName(towns[m.from])+' → '+townName(towns[m.town])+' · '+goodName(m.cargo)+' ×1'
    const protect=(protection:Protection):Control=>({...m,protection})
    const options:Choice[]=[{id:'shipment',label:say('Send unguarded','不派护卫'),
      detail:say('Risk one load. Strike the town the raiders left.','可能损失一车货物，可趁敌军出动袭城。'),
      message:protect('none')}]
    const h=f.heroes[0]
    if(h.hp&&!h.back&&h.slot===-1)options.push({id:'shipment',label:say('Ride with the wagon','亲自护航'),
      detail:say('Meet within 30s. ','30 秒内与商车会合。')+escortOffer(),
      message:protect('ride')})
    for(const {name,kind,count,slot,serial} of j.convoyOfficers??[])options.push({
      id:'shipment',art:miniFigure(kind),label:name+' · '+t(kind),
      detail:say('Send '+count+' including the captain. Survivors return.','派出队长在内共 '+count+' 人，任务结束后归队。'),
      message:protect({slot,serial})})
    this.choose(say('Choose an escort','谁来护航？'),route,options)
  }

  private choose(title:string, text:string, options:Choice[], portraits='') {
    if (!options.length)return this.close()
    if (!this.open && !this.pause(true)) return
    this.open=true
    const menu=fieldMenu(this.f!,options)
    const {single,rows}=menu
    this.options=menu.choices
    this.hud.classList.add('conversing')
    this.menu.hidden=false
    this.menu.classList.toggle('road-warning',single&&!!options[0].warning)
    this.menu.innerHTML=`<section class="road-dialog ui-sheet">
      <header><h2 id="road-title">${menu.title??title}</h2>
        <button class="ui-button" data-road="close">${this.previous?say('Back','返回'):say('Later','稍后')}<kbd class="ui-key">Esc</kbd></button></header>
      <div class="road-options">
        ${portraits?'<div class="road-portraits">'+portraits+'</div>':''}${text&&!menu.title?'<p>'+text+'</p>':''}
        ${rows}
      </div>
      <div class="road-decision">
        <p class="road-context" aria-live="polite" hidden></p>
        <footer><span>${this.f?.partner ? say('Live','实时') : say('Paused','已暂停')}${single?'':'<span class="road-keys">'+say(' · ↑ ↓ Select',' · ↑ ↓ 选择')+'</span>'}</span>
          <button class="ui-button primary" data-road="confirm"></button></footer>
      </div></section>`
    this.select(menu.initial)
  }

  // A co-ruler can settle the claim while this menu is open. Keep each
  // response in its original slot, including through the countdown.
  private refreshCityOffers(local:Choice[]){
    this.options.forEach((old,index)=>{
      if(!old.id.startsWith('diplomacy/'))return
      const current=local.find(action=>action.id===old.id)
      const next=current??{...old,unavailable:true,message:undefined,context:'',
        detail:say('Terms changed. Check Trade in your journal.','交涉条件已变。请打开日志的商路页核对。')}
      if(next.detail===old.detail&&next.unavailable===old.unavailable&&next.context===old.context)return
      this.options[index]=next
      const single=this.options.length===1
      const text=this.menu.querySelector(single?'.road-summary span':'[data-option="'+index+'"] small')
      if(text)text.textContent=next.detail??''
      if(single){
        const context=this.menu.querySelector('.road-options>p')
        if(context)context.textContent=next.context??''
      }
      if(index===this.index&&(old.unavailable!==next.unavailable||next.context!==old.context))this.select(index)
    })
  }
  private select(index:number) {
    this.index=index
    const choice=this.options[index]
    if(this.f)rememberTarget(this.f,this.markedChoice())
    const buttons=this.menu.querySelectorAll<HTMLElement>('[data-option]')
    buttons.forEach((btn,i)=>btn.setAttribute('aria-pressed',String(i===index)))
    const confirm=this.menu.querySelector<HTMLButtonElement>('[data-road="confirm"]')!
    confirm.disabled=!choice||!!choice.unavailable
    if(!choice){
      confirm.textContent=say('Select first','先选择')
      return
    }
    const context=this.menu.querySelector<HTMLElement>('.road-context')!
    // A long list may scroll, but the consequences stay with Confirm.
    context.scrollTop=0
    context.hidden=!buttons.length || !choice.context
    context.textContent=choice.context??''
    const next=this.opensDetail(choice)
    context.classList.toggle('danger',!!choice.warning)
    const action=choice.id==='stock'?say('Choose unit','选择兵种'):next?say('Continue','继续'):choice.confirm??(
      this.options.length===1?choice.label:say('Confirm','确认'))
    confirm.innerHTML='<kbd class="ui-key">F</kbd>'+action
    buttons[index]?.scrollIntoView({block:'nearest'})
  }

  private opensDetail(choice:Choice){
    if(choice.exchange!==undefined||choice.id.startsWith('claim/'))return true
    return ['meet','build','stock','council','captain','residents','farm','supplies','memorial'].includes(choice.id)||((choice.id==='forge'||choice.warning)&&this.options.length>1)
  }
  private confirm(){
    const choice=this.options[this.index]
    if(!choice||choice.unavailable)return
    if(this.opensDetail(choice)){
      this.previous={options:this.options,index:this.index}
      this.present(choice)
    }
    else {
      this.close()
      this.execute(choice)
    }
  }

  private returnToTown(){
    this.office?.close()
    if(this.desk instanceof TownDesk)this.desk.refresh(this.f!,true)
  }
  key(code:string) {
    if(this.office?.embedded){
      if(code==='KeyB')return this.returnToTown()
      this.office.key(code)
      if(this.open&&!this.office.embedded)this.back()
      return
    }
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
      this.select(moveFieldSelection(this.index,offset,this.options.length))
    }
  }
  private back() {
    if(this.office?.embedded)this.office.close()
    if(this.desk instanceof TownDesk&&this.desk.cancel())return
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
    if(this.office?.embedded)this.office.close()
    this.previous=undefined
    this.open=false
    this.council=undefined
    this.desk=undefined
    this.returnToCommand=false
    if(this.f)rememberTarget(this.f,this.local[0])
    this.hud.classList.remove('conversing')
    this.menu.hidden=true
    this.pause(false)
  }
}
