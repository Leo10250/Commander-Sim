import { headingHome, rosterSize, type BannerOrder, type BannerPost, type BannersView } from '../game/bannerRules'
import { MILESTONES } from '../game/content'
import { HOME_SHARE } from '../game/homeGuard'
import type { Frame } from '../game/model'
import { say } from '../i18n'
import { miniFigure } from './basinArt'
import { townName } from './frontierText'
import { icon } from './icons'
import './bannerPanel.css'

function drill(p:BannerPost,f:Frame){
  const team=f.basin!.teams[0],next=MILESTONES[team.era+1]
  switch(p.paused){
    case 'danger':return say('Training halted · Under attack','训练暂停 · 遭到攻击')
    case 'full':return !f.basin!.journey!.founded?say('Crown a ruler to train more','加冕后可继续训练'):
      next?say('Hold towns to grow · ','守住城镇以扩军 · ')+team.points+'/'+next:say('Ranks full','兵员已满')
    case 'population':return say('Waiting for more residents','等待人口增长')
    case 'defense':return say('Defend your first town to start training','完成首次守城以开始训练')
    default:return say('Training +','训练 +')+p.nextBatch+' · '+Math.ceil(p.seconds)+say('s','秒')
  }
}

function commands(v:BannersView){
  const away=v.marching+v.joined+v.posts.reduce((n,p)=>n+(p.deployed??0),0)
  const returning=headingHome(v)
  const home=v.posts.reduce((n,p)=>n+p.stationed,0)
  const guard=v.posts.reduce((n,p)=>n+p.guards,0)
  const callHint=v.available||v.rally?say('Join you · ','向你会合 · ')+guard+say(guard===1?' stays on guard':' stay on guard',' 人留守'):
    away?say('All available soldiers called','可用部队均已召集'):
    guard?say('Only guards remain at home','驻地只剩守军'):say('Waiting for trained troops','等待新兵完成训练')
  const tally=(label:string,n:number)=>'<div><b>'+n+'</b>'+label+'</div>'
  return `<div class="banner-counts">
    ${tally(say('Party','同行'),v.party)}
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
      <small>${say('Recalls squads and guards. Posts left exposed.','召回小队和守军，驻地将失去防御。')}</small></span>
    </button>
  </div>`
}

function captainChoices(f:Frame,v:BannersView,p:BannerPost){
  const options:string[]=[]
  if(p.captain){
    options.push(`<button type="button" data-banner="appoint/${p.town}/-1">${say('Return ','召回')+p.captain+say(' to party','至队伍')}</button>`)
  }
  for(const c of f.basin!.frontier!.fellowship??[]){
    if(c.rank!==2||c.down||v.posts.some(post=>post.captainSlot===c.index))continue
    const u=f.armies[0][c.index]
    if(!u?.hp||u.group||u.busy||u.recovering)continue
    options.push(`<button type="button" data-banner="appoint/${p.town}/${c.index}">${icon('people')}${c.name}</button>`)
  }
  const hint=options.length?say('A captain leaves your party to lead these troops.','队长将离开队伍，率领这里的部队。'):
    say('No free captain. Win fights with a companion and claim a town.','暂无空闲队长。与同伴赢得战斗，再取得城镇。')
  return '<div class="banner-choice">'+hint+options.join('')+'</div>'
}

function company(f:Frame,v:BannersView,p:BannerPost,picking:boolean){
  const name=p.town<0?say('Royal camp','王营'):townName(f.basin!.frontier!.towns[p.town])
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
  if(free&&!p.returning)units.push(free+say(' ready',' 人待命'))
  if(p.marching)units.push(p.marching+say(' marching',' 人行军'))
  if(p.deployed)units.push(p.deployed+say(' deployed',' 人出征'))
  if(p.joined)units.push(p.joined+(v.rally?say(' at flag',' 人驻旗'):say(' joined',' 人会合')))
  const action=sent?'home':'call'
  const label=sent?say('Send home','归驻地'):free?say('Call ','召集 ')+free:total?say('On guard','驻守'):say('Empty','空缺')
  return `<article data-post="${p.town}">
    <div class="banner-post">
      ${miniFigure(p.role==='outrider'?'horseBow':p.role)}
      <div><b>${name} · ${total}</b><div>${tradition}</div></div>
      <button type="button" data-banner="${action}/${p.town}" ${sent||free?'':'disabled'} aria-label="${label} · ${name}">${label}</button>
    </div>
    ${total?'<div class="banner-distribution">'+units.join(' · ')+'</div>':''}
    ${p.town<0?'<div class="banner-training">'+say('Camp watch · ','王营留守 · ')+HOME_SHARE[f.basin!.teams[0].policy??1]+say('% · G to change in field','% · 战场按 G 切换')+'</div>':`
      <div class="banner-training ${p.paused?'stopped':''}"><i><i style="width:${Math.round(p.drill*100)}%"></i></i>${drill(p,f)}</div>
      <button type="button" data-banner="captains/${p.town}" aria-expanded="${picking}" aria-label="${say('Captain','队长')} · ${name}">
        ${icon('people')}${p.captain?say('Captain ','队长 ')+p.captain:say('Assign a captain','任命队长')}${icon('arrow')}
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
  constructor(private root:HTMLElement,private send:(o:BannerOrder)=>void,private aim:()=>void,private changed:(army:boolean)=>void){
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
  }
  private draw(){
    const f=this.frame!,v=f.basin!.journey!.banners!
    const body=v.posts.length?
      v.posts.map(p=>company(f,v,p,p.town===this.picking)).join(''):
      '<p>'+say('Earn a town’s trust to raise soldiers there.','赢得城镇的信任，在当地招募部队。')+'</p>'
    const html=commands(v)+'<div class="banner-list">'+body+'</div>'
    if(html===this.html)return
    const scroll=this.panel.querySelector('.banner-list')?.scrollTop??0
    this.panel.innerHTML=this.html=html
    this.panel.querySelector('.banner-list')!.scrollTop=scroll
  }
}
