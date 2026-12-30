import { dist2, type Frame, type Vec } from '../game/model'
import type { FrontierTown } from '../game/frontier'
import type { ProjectKind, TownOffer } from '../game/opening'
import { goods, needs, stock, type Good } from '../game/wealth'
import { say } from '../i18n'
import { missingMaterial, type FieldAction } from './fieldActions'
import { projectArt } from './firstTown'
import { teacherArt } from './diasporaArt'
import { trainingLine } from './lessonTowns'
import { cultureName, townName, townRank } from './frontierText'
import { icon } from './icons'
import { kinArt } from './kinFigures'
import { kinName, kinSkill, lessonName, teacherName } from './kinNames'
import { building } from './roadReports'
import { supplyRoute } from './supplyRoutes'
import { goodColor, goodName } from './wealthNames'

type Plan={art:string;label:string;description:string;status:string;info:string;action?:FieldAction;site?:Vec;missing?:boolean}
const purpose=(kind:ProjectKind,free:boolean)=>({
  tower:say('Arrows cover the square.','箭雨掩护广场。')+(free?say(' An archer joins after victory.','守住后，弓手加入。'):''),
  barracks:say('Two wardens stay to guard the town.','两名卫士留守城镇。')+(free?say(' A shield bearer joins after victory.','守住后，盾兵加入。'):''),
  infirmary:say('Heals nearby allies every 3s.','每 3 秒治疗附近友军。')+(free?say(' A healer joins after victory.','守住后，医师加入。'):'')
})[kind]
const at=(town:Vec,p:Vec)=>[
  say('East','东'),say('Southeast','东南'),say('South','南'),say('Southwest','西南'),
  say('West','西'),say('Northwest','西北'),say('North','北'),say('Northeast','东北')
][(Math.round(Math.atan2(p.y-town.y,p.x-town.x)*4/Math.PI)+8)%8]
const watch=(track:string,label:string):FieldAction=>({id:'track',track,label})

function delivery(f:Frame,town:number,cargo:Good):Pick<Plan,'action'|'info'>{
  const {path,source,available}=supplyRoute(f,town,cargo)
  if(source)return {info:path.story,action:{id:'shipment',
    label:say('Request ','请求')+goodName(cargo),message:{type:'shipment',round:f.round,from:source.id,town,cargo}}}
  return {info:path.story,action:available?watch(path.target!,say('Track supply','追踪补给')):
    {id:'trade',label:say('View trade routes','查看商路')}}
}

export function buildPlan(f:Frame,o:TownOffer):Plan{
  const {kind,site,town,cost,project,reason}=o
  const label=building(kind), name=cost?goodName(cost):''
  const time=o.seconds+say('s','秒')
  const plan:Plan={art:projectArt(kind),label,site,description:purpose(kind,!cost&&!project),
    status:cost?say('1 ','1 ')+name+say(' · Stock ',' · 库存 ')+o.stock+' · '+time:say('Town funded · ','城镇出资 · ')+time,info:''}
  if(project){
    const left=Math.max(0,Math.ceil((project.done-f.tick)/60))
    plan.status=left?say('Building · ','施工中 · ')+left+say('s left','秒'):say('Built','已建成')
    plan.info=left?say('The crew is on site. Return to watch them work.','工匠正在施工，返回查看进展。'):
      say('Active while you hold the town.','控制城镇时生效。')
  }else if(reason==='stock'&&cost){
    plan.missing=true
    plan.status=say('Need 1 ','缺少 1 ')+name+say(' · Stock 0 · ',' · 库存 0 · ')+time
    Object.assign(plan,delivery(f,town,cost))
  }else if(reason){
    plan.info={
      first:say('Commission your first defense in the capital first.','请先在首城修建防御工事。'),
      site:say('No clear plot here.','没有可用空地。'),
      danger:say('Clear the square before starting construction.','开工前先清理广场。'),
      reserved:say('Supplies reserved for the Sun Gate.','物资已预留给太阳门。'),
      busy:say('The crew is finishing another building.','工匠正在修建其他建筑。'),
      built:'',stock:''
    }[reason]
    if(reason==='site')plan.site=undefined
  }else{
    plan.info=cost?say('The crew will use 1 ','工匠将消耗 1 ')+name+say(' from this town.','，取自本地库存。'):
      say('The town pays for one defense. Prepare for a counterattack.','城镇出资建造一项防御工事。准备迎击反攻。')
    plan.action={id:kind,label:say('Build ','建造')+label,message:{type:'commission',town,kind,round:f.round,cost,site:{x:site.x,y:site.y}}}
  }
  return plan
}

function workshopPlans(f:Frame,t:FrontierTown){
  const j=f.basin!.journey!,v=j.diaspora!, q=v.houses.find(q=>q.town===t.id)
  const rows:Plan[]=[]
  for(const w of v.wagons.filter(w=>w.known&&(w.to===t.id||w.from===t.id||w.guided))){
    const name=townName(f.basin!.frontier!.towns[w.to])
    rows.push({art:teacherArt(w.craft),label:[w.leader,teacherName(w.craft)].filter(Boolean).join(' · '),description:lessonName(w.craft)+' → '+name,
      status:w.guided?say('Following you','跟随你'):w.held||w.waiting?say('Waiting for you','等待引导'):say('On the road','旅途中'),
      info:say('Civilian teacher · Guide the wagon with F. Compare destinations in P → Workshops.','平民工匠 · 按 F 引导马车。按 P 在工坊比较目的地。'),
      action:watch('caravan/'+w.id+'/'+w.to,say('Track teacher','追踪工匠'))})
  }
  if(q){
    const missing=missingMaterial(f,q)
    const plan:Plan={art:kinArt(q.unit),label:kinName(q.unit),description:kinSkill(q.unit,j.afterlife?.crown.stage??0),
      status:trainingLine(t,q),
      info:t.danger?say('Clear the square before recruiting.','先肃清广场，再招募士兵。'):!q.established?say('Workshop under construction.','工坊建设中。'):say('F in the square to recruit. ','在广场按 F 招募。')+
        (q.made>=2?say('Costs 1 ','消耗 1 ')+goodName(needs[q.unit]):say('No cost.','免费。')),
      action:watch('workshop/'+t.id,say('Track workshop','追踪工坊'))}
    if(!t.danger&&missing&&q.established){
      plan.missing=true
      if(stock(j.wealth!.stores[t.id],needs[q.unit])){
        plan.info=missing+say(' reserved for the Sun Gate.','已预留给太阳门。')
      }else{
        const route=delivery(f,t.id,needs[q.unit])
        plan.info=say('Missing ','缺少')+missing+' · '+route.info
        plan.action=route.action
      }
    }
    if(!missing&&!t.danger&&q.established&&(q.call??0)>f.tick)plan.info=say('Next recruit in ','可再次招募还需 ')+Math.ceil((q.call!-f.tick)/60)+say('s',' 秒')
    rows.unshift(plan)
  }
  if(!rows.length)rows.push({label:say('No workshop yet','尚未建立工坊'),art:icon('book'),
    status:cultureName(t),description:say('Bring a teacher here to train a new kind of soldier.','将工匠带到此处，训练新兵种。'),
    info:say('Look for civilian wagons. A teacher offers a craft, a merchant offers pay.','寻找平民马车。工匠传授技艺，商人支付报酬。'),
    action:j.discoveries.includes('army')?{id:'workshops',label:say('View workshops','查看工坊')}:undefined})
  return rows
}

// The field prompt and remote order share this paused preview and quote.
export class TownDesk {
  private index=0
  private selected=0
  private towns:FrontierTown[]
  private plans:Plan[]=[]
  private workshop=false
  constructor(private host:HTMLElement,private f:Frame,private done:(action?:FieldAction)=>void,town?:number,workshop=false){
    const b=f.basin!,o=b.journey!.opening!,h=f.heroes[0]
    this.towns=b.frontier!.towns.filter(t=>o.offers.some(x=>x.town===t.id))
      .sort((a,b)=>dist2(a,h)-dist2(b,h))
    this.index=Math.max(0,this.towns.findIndex(t=>t.id===(town??(!o.project?o.town:undefined))))
    this.workshop=workshop
    this.render()
  }
  key(key:string){
    if(key==='Escape')return this.done()
    if(!this.towns.length)return
    if(key==='KeyB'||key==='KeyA'||key==='Tab')return this.tab(key==='Tab'?!this.workshop:key==='KeyA')
    if(key==='ArrowLeft'||key==='ArrowRight')return this.change(this.index+(key==='ArrowRight'?1:-1))
    if(key==='ArrowUp'||key==='ArrowDown')return this.pick(this.selected+(key==='ArrowDown'?1:-1))
    if(/^(Digit|Numpad)[1-9]$/.test(key)){
      const i=Number(key.slice(-1))-1
      if(this.plans[i])this.pick(i)
    }
    if(['KeyF','Enter','NumpadEnter'].includes(key))this.confirm()
  }
  click(button:HTMLButtonElement){
    const {town,plan,desk}=button.dataset
    if(town!==undefined)return this.change(+town)
    if(plan!==undefined)return this.pick(+plan)
    if(desk==='confirm')return this.confirm()
    if(desk==='office')return this.done({id:'office',town:this.towns[this.index].site,label:''})
    if(desk==='build'||desk==='workshop')this.tab(desk==='workshop')
  }
  private confirm(){
    const a=this.plans[this.selected]?.action
    if(a)this.done(a)
  }
  private tab(workshop:boolean){this.workshop=workshop;this.selected=0;this.render()}
  private change(i:number){this.index=(i+this.towns.length)%this.towns.length;this.selected=0;this.render()}
  private pick(i:number){
    this.selected=(i+this.plans.length)%this.plans.length
    const p=this.plans[this.selected], t=this.towns[this.index]
    const buttons=this.host.querySelectorAll<HTMLButtonElement>('[data-plan]')
    buttons.forEach((b,k)=>b.setAttribute('aria-pressed',String(this.selected===k)))
    buttons[this.selected].scrollIntoView({block:'nearest'})
    const diagram=this.host.querySelector<HTMLElement>('.town-site')!
    diagram.hidden=!p.site
    if(p.site){
      const x=50+(p.site.x-t.x)*.12,y=50+(p.site.y-t.y)*.1
      diagram.innerHTML='<i style="left:'+x+'%;top:'+y+'%">'+p.art+'</i><b>'+icon('hold')+'</b>'
    }
    this.host.querySelector('.town-info')!.textContent=p.info
    this.host.querySelector('.town-location')!.textContent=p.site?say('Site · ','选址 · ')+at(t,p.site)+say(' of the flag','，相对旗帜'):''
    const b=this.host.querySelector<HTMLButtonElement>('[data-desk=confirm]')!
    b.disabled=!p.action
    b.innerHTML=p.action?'<kbd>F</kbd>'+p.action.label:say('Unavailable','不可用')
    b.hidden=!p.action
  }
  private render(){
    const f=this.f,b=f.basin!,j=b.journey!,o=j.opening!,t=this.towns[this.index]
    const title=say('Towns','城镇')
    const head='<header><h2 id="road-title">'+icon('hold')+title+'</h2><button data-road="close">'+say('Back','返回')+' <kbd>Esc</kbd></button></header>'
    if(!t){
      this.host.innerHTML='<section>'+head+'<p>'+say('Accept a town’s pledge at its flag to commission your first building.','在旗帜旁接受城镇效忠，即可建造首座建筑。')+'</p></section>'
      return
    }
    const store=j.wealth!.stores[t.id], guard=b.frontier!.folk?.filter(u=>u.posted&&u.hp&&u.home===t.id).length??0
    this.plans=this.workshop?workshopPlans(f,t):o.offers.filter(x=>x.town===t.id).map(x=>buildPlan(f,x))
    const stockpile=goods.filter(g=>stock(store,g)||store.specialty===g)
      .map(g=>'<span style="color:'+goodColor(g)+'">'+goodName(g)+' × '+stock(store,g)+'</span>').join('')
    const office=j.founded?'<button data-desk="office">'+say('Royal works','王国建设')+icon('arrow')+'</button>':''
    this.host.innerHTML=`<section class="town-desk">${head}
      <div class="town-layout">
        <aside><strong>${say('Your banner','我方城镇')} · ${this.towns.length}</strong>
        <nav>${this.towns.map((a,i)=>`<button data-town="${i}" aria-pressed="${i===this.index}"><span>${townName(a)}<small>${a.danger?say('In danger','战斗中'):townRank(a)+' · '+cultureName(a)}</small></span></button>`).join('')}</nav>
          <div class="town-produce"><strong>${say('Local produce','本地物产')}</strong>
            <b style="color:${goodColor(store.specialty)}">${goodName(store.specialty)}</b>
            ${store.last?'<small>'+say('Last delivery','上次送达')+' · '+goodName(store.last.good)+(store.last.from>=0&&store.last.from!==t.id?' · '+townName(b.frontier!.towns[store.last.from]):'')+'</small>':''}
          </div>${office}</aside>
        <article>
          <div class="town-heading"><strong>${townName(t)}</strong><span>${t.population} ${say('residents','居民')} · ${guard} ${say('posted wardens','驻防卫士')}</span></div>
          <div class="town-stock"><b>${say('Stores','库存')}</b>${stockpile}</div>
          <nav><button data-desk="build" aria-pressed="${!this.workshop}">${say('Build','建造')}<kbd>B</kbd></button>
            <button data-desk="workshop" aria-pressed="${this.workshop}">${say('Workshop','工坊')}<kbd>A</kbd></button></nav>
          <div class="town-plans">${this.plans.map((p,i)=>`<button data-plan="${i}" data-missing="${!!p.missing}">${p.art}<span>${p.label}<small>${p.description}</small><em>${p.status}</em></span><kbd>${i+1}</kbd></button>`).join('')}</div>
          <div class="town-preview"><div class="town-site"></div><div><strong class="town-location"></strong><div class="town-info"></div></div></div>
        </article>
      </div>
      <footer>${say('Paused · ← → Town · ↑ ↓ Select','已暂停 · ← → 城镇 · ↑ ↓ 选择')}<button data-desk="confirm"></button></footer>
    </section>`
    this.host.querySelector<HTMLElement>('[data-town][aria-pressed=true]')!.scrollIntoView({block:'nearest'})
    this.pick(this.selected)
  }
}
