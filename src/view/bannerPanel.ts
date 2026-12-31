import { headingHome, rosterSize, type BannerOrder, type BannerPost, type BannersView } from '../game/bannerRules'
import { MILESTONES } from '../game/content'
import { eraSeconds } from '../game/campaignTime'
import { HOME_SHARE } from '../game/homeGuard'
import type { Frame, Vec } from '../game/model'
import { say } from '../i18n'
import { miniFigure } from './basinArt'
import { postName, supplyNote, unitSummary } from './reinforcementText'
import { icon } from './icons'
import { candidates, captainFigure, captainTask, hallName } from './stewardText'
import { duration } from './memoryText'
import './bannerPanel.css'

function drill(p:BannerPost,f:Frame){
  const team=f.basin!.teams[0],next=MILESTONES[team.era+1]
  const wait=f.basin!.journey!.memory?eraSeconds(team,f.tick):0
  switch(p.paused){
    case 'danger':return say('Training halted · Under attack','训练暂停 · 遭到攻击')
    case 'full':return !f.basin!.journey!.founded?say('Crown a ruler to train more','加冕后可继续训练'):
      next&&wait?say('Next era · ','下一时代 · ')+duration(wait)+(team.points<next?' · '+team.points+'/'+next:''):
      next?say('Hold towns to grow · ','守住城镇以扩军 · ')+team.points+'/'+next:say('Ranks full','兵员已满')
    case 'population':return say('Waiting for more residents','等待人口增长')
    case 'defense':return say('Defend your first town to start training','完成首次守城以开始训练')
    default:return say('Training +','训练 +')+p.nextBatch+' · '+Math.ceil(p.seconds)+say('s','秒')
  }
}

export function armySummary(v:BannersView){
  if(v.support?.blocks.some(r=>!r.patrol))return say('Road blocked','道路受阻')
  const returning=headingHome(v)
  const home=v.posts.reduce((n,p)=>n+p.stationed,0)
  if(!v.mode)return v.all?say('All called','全军已召集'):
    returning?returning+say(' returning',' 人回防中'):
    v.rally?v.joined+say(' at flag',' 人驻旗'):home+say(' home',' 人驻守')+
      (v.available?' · '+v.available+say(' ready',' 人待命'):'')
  if(returning)return returning+say(' returning',' 人回防中')
  if(v.marching)return v.marching+say(' on the way',' 人行军中')
  if(v.support?.blocks.length)return say('Patrol out','巡逻中')
  if(v.rally)return v.joined+say(' at flag',' 人驻旗')
  if(v.all)return say('All called','全军已召集')
  const waiting=v.posts.reduce((n,p)=>p.reason==='gathering'?n+p.stationed-p.guards:n,0)
  return waiting?waiting+say(' gathering',' 人集结中'):home+say(' at home',' 人驻守')
}

function standingOrders(v:BannersView){
  const returning=headingHome(v)
  const home=v.posts.reduce((n,p)=>n+p.stationed,0)-returning
  const local=v.posts.filter(p=>v.mode==='lead'?p.resting===true:p.resting===false).length
  const tally=(label:string,n:number)=>'<div><b>'+n+'</b>'+label+'</div>'
  const option=(order:'call'|'home'|'all',glyph:'horn'|'people'|'charge',active:boolean,title:string,hint:string)=>
    `<button type="button" data-banner="${order}" aria-pressed="${active}">
      ${icon(glyph)}<span><b>${title}</b><small>${hint}</small></span>${active?icon('check'):''}
    </button>`
  return `<div class="banner-counts">
    ${v.rally?tally(say('With you','同行'),v.party)+tally(say('At flag','驻旗'),v.joined):
      tally(say('With you','同行'),v.party+v.joined)}
    ${tally(say('Joining','增援中'),v.marching)}
    ${returning?tally(say('Returning','回防中'),returning):''}
    ${tally(say('At home','驻守'),home)}
    ${tally(say('Assigned','另有任务'),v.assigned)}
  </div>
  <div class="standing-orders" role="group" aria-label="${say('Standing orders','常驻军令')}">
    ${option('call','horn',v.mode==='lead',say('Send reinforcements','持续增援'),
      v.rally?say('Recruits march to the flag. Click to regroup.','新兵前往集结旗。点击改为向你会合。'):
      v.mode==='lead'&&local?say('Recruits join you. '+local+(local===1?' post stays home.':' posts stay home.'),'新兵自动增援，'+local+' 处驻地全员留守。'):
        say('Spare troops keep joining you. Guards stay.','各地持续派出援军，守军和队长留守。'))}
    ${option('home','people',v.mode==='party',say('Keep troops home','留守驻地'),
      v.mode==='party'&&local?say(local+(local===1?' post still sends troops.':' posts still send troops.')+' Click to stop.',local+' 处驻地仍在增援，点击停止。'):
        say('Troops return home. Companions and your own recruits stay with you.','军队返回驻地。同伴和亲自招募的士兵仍跟随你。'))}
    ${option('all','charge',v.mode==='all',say('Bring everyone','全军随我'),
      say('Guards and captains join you. Their duties pause.','守军和队长也会随行，暂停驻地工作。'))}
    <button type="button" data-banner="rally">${icon('hold')}
      ${v.rally?say('Move rally flag','移动集结旗'):say('Rally on map','地图集结')}
    </button>
  </div>`
}

function support(f:Frame,v:BannersView){
  if(!v.mode)return ''
  const locate=(key:string)=>`<button type="button" data-banner="${key}">${icon('globe')}${say('Show on map','查看地图')}</button>`
  const roads=(v.support?.blocks??[]).map((r,i)=>{
    const name=postName(f,r.town)
    const patrol=say('Dispatch patrol','派出巡逻队')+(r.patrolSize?' · '+r.patrolSize:'')
    const status=r.patrol?say(r.patrol+' on patrol',r.patrol+' 人巡逻中'):
      r.canPatrol?say('Guards stay home','守军留守'):say('No patrol available','暂无人可巡逻')
    return `<article class="army-road">
      <b>${icon('solo')}${say(name+' · Road blocked',name+' · 道路受阻')}</b>
      <div>${r.count+say(' waiting',' 人等待')} · ${status}</div>
      <div class="army-route-actions">
        ${!r.patrol&&r.canPatrol?`<button type="button" data-banner="patrol/${r.town}">${patrol}</button>`:''}
        ${locate('road/'+i)}
      </div>
    </article>`
  })
  const columns=v.support?.columns??[]
  const groups=columns.map((c,i)=>{
    const name=postName(f,c.town)
    const note=supplyNote(c)
    return `<article class="army-column">
      <b>${icon('horn')}${say(c.count+' from '+name,name+' · '+c.count+' 人增援')}<em>~${duration(c.eta)}</em></b>
      <div>${unitSummary(c.units)}</div>
      <div class="army-route-actions">${note}${locate('column/'+i)}</div>
    </article>`
  })
  // Returning squads and troops called away from their guard posts have
  // no shipment. Include them in the marching count without inventing cargo.
  for(const p of v.posts){
    const n=p.marching-columns.reduce((sum,c)=>c.town===p.town?sum+c.count:sum,0)
    if(n<=0)continue
    const name=postName(f,p.town)
    groups.push(`<article class="army-column">
      <b>${icon('horn')}${say(n+' from '+name,name+' · '+n+' 人增援')}</b>
      <div class="army-route-actions">${v.rally?say('To the flag','前往集结旗'):say('Marching to you','向你会合')}${locate('march/'+p.town)}</div>
    </article>`)
  }
  return roads.join('')+groups.join('')
}

function commands(v:BannersView,captains:boolean){
  if(v.mode)return standingOrders(v)
  const away=v.marching+v.joined+v.posts.reduce((n,p)=>n+(p.deployed??0),0)
  const returning=headingHome(v)
  const home=v.posts.reduce((n,p)=>n+p.stationed,0)
  const guard=v.posts.reduce((n,p)=>n+p.guards,0)
  const callHint=v.available||v.rally?say('Join you · ','向你会合 · ')+guard+say(guard===1?' stays on guard':' stay on guard',' 人留守'):
    away?say('All available soldiers called','可用部队均已召集'):
    guard?say('Only guards remain at home','驻地只剩守军'):say('Waiting for trained troops','等待新兵完成训练')
  const tally=(label:string,n:number)=>'<div><b>'+n+'</b>'+label+'</div>'
  return `<div class="banner-counts">
    ${tally(say('With you','同行'),v.party)}
    ${tally(say('Home','留守'),home-returning)}
    ${tally(say('Marching','行军'),v.marching+returning)}
    ${tally(v.rally?say('At flag','驻旗'):say('Joined','会合'),v.joined)}
    ${tally(say('Assigned','另有任务'),v.assigned)}
  </div>
  <div class="banner-actions">
    <button type="button" data-banner="call" ${v.available||v.rally?'':'disabled'}>
      ${icon('horn')}<span><b>${say('Call the banners','召集各军')}${v.available?' · +'+v.available:''}</b>
      <small>${callHint}</small></span>
    </button>
    <button type="button" data-banner="rally" ${v.available||away?'':'disabled'}>
      ${icon('hold')}${v.rally?say('Move rally flag','移动集结旗'):say('Rally on map','地图集结')}
    </button>
    <button type="button" data-banner="home" ${v.active||v.all?'':'disabled'}>${say('Send army home','全军归驻地')}</button>
    <button type="button" data-banner="all" ${v.all||!(home||v.assigned||v.rally)?'disabled':''}>
      ${icon('charge')}<span><b>${v.all?say('Everyone called','全军已召集'):say('Bring everyone','全军随我')}</b>
      <small>${captains?say('Includes captains and guards. Captain duties pause.','包括队长和守军，队长暂时停工。'):
        say('Recalls squads and guards. Posts left exposed.','召回小队和守军，驻地将失去防御。')}</small></span>
    </button>
  </div>`
}

function captainChoices(f:Frame,v:BannersView,p:BannerPost){
  const j=f.basin!.journey!
  if(j.stewards){
    const local=j.memory?.town===p.town?j.memory:undefined
    const choices=candidates(f,p.town)
    const hint=!choices.length?say('Rescue a traveler to gain a companion.','救助旅人，让他们成为同伴。'):
      local?.successor?say(local.successor+' keeps the lodge running with or without a captain.',local.successor+'已能独立管理疗愈所。'):
      local?.lodge&&p.captain===local.founder?say('Recall pauses lessons. The lodge still provides basic care.','召回将暂停教学，疗愈所提供基础治疗。'):
      j.memory&&p.captain?say('Changing captains preserves each building. Unstaffed projects pause.','更换队长会保留每栋建筑。无人管理的项目暂停。'):
      p.captain?say('Recall pauses the hall. A new captain keeps town progress.','召回会让设施停工。新队长沿用现有进度。'):
      say('A captain stays here to develop and defend this town.','队长将留在本地管理和守卫城镇。')
    const options=choices.map(c=>{
      const summary=c.serving?say('Leave post','离开驻地'):hallName(c.companion.gift)
      const detail=c.blocked??(c.origin?c.origin+' → '+summary:summary)
      return `<button type="button" data-banner="appoint/${p.town}/${c.serving?-1:c.companion.index}" ${c.blocked?'disabled':''}>
        ${captainFigure(c.companion.gift)}<span>${c.action}<small>${detail}</small></span>
      </button>`
    })
    return '<div class="banner-choice steward-choice">'+hint+options.join('')+'</div>'
  }
  const options:string[]=[]
  if(p.captain){
    options.push(`<button type="button" data-banner="appoint/${p.town}/-1">${say('Recall ','召回')+p.captain}</button>`)
  }
  for(const c of f.basin!.frontier!.fellowship??[]){
    if(c.rank!==2||c.down||v.posts.some(post=>post.captainSlot===c.index))continue
    const u=f.armies[0][c.index]
    if(!u?.hp||u.group||u.busy||u.recovering)continue
    options.push(`<button type="button" data-banner="appoint/${p.town}/${c.index}">${icon('people')}${c.name}</button>`)
  }
  const hint=options.length?say('A captain stays here to lead these troops.','队长将留在本地，率领这里的部队。'):
    say('No free captain. Win fights with a companion and claim a town.','暂无空闲队长。与同伴赢得战斗，再取得城镇。')
  return '<div class="banner-choice">'+hint+options.join('')+'</div>'
}

function company(f:Frame,v:BannersView,p:BannerPost,picking:boolean){
  const name=postName(f,p.town)
  const j=f.basin!.journey!,site=j.stewards?.find(s=>s.town===p.town&&!s.persisted)
  const local=j.memory?.town===p.town?j.memory:undefined
  const duty=!p.captain&&local?.successor?say(local.successor+' runs the lodge',local.successor+'管理疗愈所'):
    site?captainTask(site,local):''
  const tradition=p.town<0?say('Royal guard','王室卫队'):
    p.role==='outrider'?say('Cavalry & raiders','骑兵与突袭者'):
    p.role==='healer'?say('Healers & archers','医师与弓手'):
    p.role==='knight'?say('Knights & siege crews','骑士与攻城队'):say('Giants & orcs','巨人与兽人')
  const free=Math.max(0,p.stationed-p.guards)
  const sent=p.joined+p.marching+(p.deployed??0)
  const total=sent+p.stationed
  const units=p.returning?
    [(p.stationed-p.returning.count)+say(' home',' 人驻守'),p.returning.count+say(' returning',' 人回防中')]:
    [p.guards+say(p.guards===1?' guard':' guards',' 名守军')]
  if(free&&!p.returning)units.push(free+(p.reason==='blocked'||p.reason==='danger'?say(' held back',' 人待命'):say(' ready',' 人待命')))
  if(p.marching)units.push(p.marching+say(' marching',' 人行军'))
  if(p.deployed)units.push(p.deployed+say(' deployed',' 人出征'))
  if(p.joined)units.push(p.joined+(v.rally?say(' at flag',' 人驻旗'):say(' joined',' 人会合')))
  const auto=p.resting===undefined?v.mode!=='party':!p.resting
  const action=(v.mode?auto:sent)?'home':'call'
  const label=v.mode?(auto?(sent?say('Send home','归驻地'):say('Keep here','全员留守')):say('Reinforce','增援')):
    sent?say('Send home','归驻地'):free?say('Call ','召集 ')+free:total?say('On guard','驻守'):say('Empty','空缺')
  const reason=!v.mode?'':!auto?say('Recruits stay home','新兵留守'):
    p.reason==='danger'?say('Defending town · Reinforcements paused','守城中 · 暂停增援'):
    p.reason==='blocked'?say('Reinforcements await a clear road','等待道路畅通后增援'):
    p.reason==='orders'?say('Waiting for your Follow order','等待你下达跟随命令'):
    p.departIn!==undefined?say(free+(free===1?' leaves in ':' leave in ')+duration(p.departIn),free+' 人将在 '+duration(p.departIn)+'后出发'):
    p.reason==='gathering'?say('Gathering reinforcements','援军正在集结'):
    v.rally?say('Reinforcements go to the flag','自动增援至集结旗'):say('Reinforcements join you','自动增援至身边')
  return `<article data-post="${p.town}">
    <div class="banner-post">
      ${miniFigure(p.role==='outrider'?'horseBow':p.role)}
      <div><b>${name} · ${total}</b><div>${tradition}</div></div>
      <button type="button" data-banner="${action}/${p.town}" ${v.mode||sent||free?'':'disabled'} aria-label="${label} · ${name}">${label}</button>
    </div>
    ${total?'<div class="banner-distribution">'+units.join(' · ')+'</div>':''}
    ${reason?`<div class="banner-policy">${reason}</div>`:''}
    ${p.town<0?'<div class="banner-training">'+say('Camp watch · ','王营留守 · ')+HOME_SHARE[f.basin!.teams[0].policy??1]+say('% · G to change in field','% · 战场按 G 切换')+'</div>':`
      <div class="banner-training ${p.paused?'stopped':''}"><i><i style="width:${Math.round(p.drill*100)}%"></i></i>${drill(p,f)}</div>
      <button type="button" data-banner="captains/${p.town}" aria-expanded="${picking}" aria-label="${say('Captain','队长')} · ${name}">
        ${icon('people')}<span>${p.captain?say('Captain ','队长 ')+p.captain:say('Assign a captain','任命队长')}
          ${duty?'<small>'+duty+'</small>':''}</span>${icon('arrow')}
      </button>
      ${picking?captainChoices(f,v,p):''}`}
  </article>`
}

// These controls live in the existing paused roster. Unit orders and town
// calls stay separate so a map selection can't silently change a whole army.
export class BannerPanel {
  private tabs:HTMLElement
  private panel:HTMLElement
  private frame?:Frame
  private picking?:number
  private html=''
  constructor(private root:HTMLElement,private send:(o:BannerOrder)=>void,private aim:()=>void,private changed:(army:boolean)=>void,
    private locate:(point:Vec)=>void){
    const roster=root.querySelector('#command-roster')!
    this.tabs=document.createElement('nav')
    this.tabs.className='banner-tabs'
    this.tabs.hidden=true
    this.tabs.innerHTML=`<button type="button" data-banner="orders" aria-pressed="true">${icon('hold')}${say('Orders','军令')}</button>
      <button type="button" data-banner="army" aria-pressed="false">${icon('follow')}${say('Army','军队')}<b></b></button>`
    this.panel=document.createElement('div')
    this.panel.id='banner-panel'
    this.panel.hidden=true
    roster.prepend(this.tabs,this.panel)
    this.tabs.onclick=this.panel.onclick=e=>{
      const button=(e.target as Element).closest<HTMLButtonElement>('[data-banner]')
      if(!button||button.disabled)return
      e.stopPropagation()
      button.blur()
      const [action,town,slot]=button.dataset.banner!.split('/')
      switch(action){
        case 'orders':return this.close()
        case 'army':return this.show()
        case 'rally':return this.aim()
        case 'patrol':return this.send({action,town:Number(town)})
        case 'road':case 'column':case 'march':{
          const v=this.frame?.basin?.journey?.banners
          const point=action==='march'?v?.posts.find(p=>p.town===Number(town))?.center:
            (action==='road'?v?.support?.blocks:v?.support?.columns)?.[Number(town)]
          if(point)this.locate(point)
          return
        }
        case 'captains':
          this.picking=this.picking===Number(town)?undefined:Number(town)
          this.draw()
          this.panel.querySelector('.banner-choice')?.scrollIntoView({block:'nearest'})
          return
        case 'appoint':
          this.picking=undefined
          return this.send({action:'captain',town:Number(town),slot:Number(slot)})
        case 'home':case 'call':
          return this.send(town===undefined?{action}:{action,town:Number(town)})
        case 'all':return this.send({action})
      }
    }
  }

  update(f:Frame,open:boolean){
    const v=f.basin?.journey?.banners
    if(!open||!v){
      if(!this.tabs.hidden){
        this.close()
        this.tabs.hidden=true
      }
      this.frame=undefined
      return
    }
    this.tabs.hidden=false
    this.tabs.classList.toggle('road-blocked',!!v.support?.blocks.some(r=>!r.patrol))
    const count=this.tabs.querySelector('b')!, total=String(rosterSize(v))
    if(count.textContent!==total)count.textContent=total
    if(this.frame===f)return
    this.frame=f
    if(!this.panel.hidden)this.draw()
  }

  private select(active:boolean){
    const changed=this.panel.hidden===active
    this.root.classList.toggle('banner-open',active)
    this.panel.hidden=!active
    this.tabs.children[0].setAttribute('aria-pressed',String(!active))
    this.tabs.children[1].setAttribute('aria-pressed',String(active))
    if(changed)this.changed(active)
  }

  close(){
    this.picking=undefined
    this.select(false)
  }
  show(){
    if(!this.frame)return
    this.select(true)
    this.draw()
    const list=this.panel.querySelector('.banner-list')
    if(list)list.scrollTop=0
  }
  private draw(){
    const f=this.frame!,v=f.basin!.journey!.banners!
    const body=v.posts.length?
      v.posts.map(p=>company(f,v,p,p.town===this.picking)).join(''):
      '<p>'+say('Earn a town’s trust to raise soldiers there.','赢得城镇的信任，在当地招募部队。')+'</p>'
    const html=commands(v,!!f.basin!.journey!.stewards&&v.posts.some(p=>!!p.captain))+'<div class="banner-list">'+support(f,v)+body+'</div>'
    if(html===this.html)return
    const scroll=this.panel.querySelector('.banner-list')?.scrollTop??0
    this.panel.innerHTML=this.html=html
    this.panel.querySelector('.banner-list')!.scrollTop=scroll
  }
}
