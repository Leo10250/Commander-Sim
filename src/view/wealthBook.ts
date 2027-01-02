import type {Frame,Vec} from '../game/model'
import {visibility} from '../game/vision'
import {linkRoad} from '../game/kingsRoad'
import {goods,needs,stock,type Good,MOUNTAIN_SOURCE} from '../game/wealth'
import {tribute,type Decree} from '../game/charters'
import {harborName} from '../game/princes'
import {say} from '../i18n'
import {townName,townOwner} from './frontierText'
import {localSeat,playerColor} from './playerColors'
import {cartPins,chartPartner,chartTownColor,heroPin,mapText,otherPin,strokeRoad,townPin} from './mapPlayers'
import {tradeAccess,townTradeSummary} from './marketLedger'
import {goodColor,goodName} from './wealthNames'
import {label} from './standards'
import {rushName} from './goldrushArt'
import {cityBook,cityRoutes} from './cityDiplomacy'
import './wealth.css'

const coin=(k:Good,n?:number)=>'<span style="--gem:'+goodColor(k)+'">'+goodName(k)+(n===undefined?'':' × '+n)+'</span>'
const ship=(label:string,what:string)=>'<div class="trade-entry"><b>'+label+'</b><div>'+what+'</div></div>'
const ports=['','浮码头','花灯港','黄金港','万旗之城']
const rendered=new WeakMap<HTMLElement,string>()
export function wealthBook(page:HTMLElement,f:Frame,pinned?:string,review?:string){
  const b=f.basin!,j=b.journey!,v=j.wealth!,c=v.crown,{towns,wagons}=b.frontier!
  const known=(p:Vec)=>visibility(f,0,p)>0
  const access=towns.map(t=>tradeAccess(f,t))
  const open=towns.filter(t=>access[t.id]!=='unknown').sort((a,d)=>
    Number(d.id===j.seat)-Number(a.id===j.seat)||Number(access[d.id]==='owned')-Number(access[a.id]==='owned'))
  const gate=c.gate
  const heading=(title:string,note:string)=>'<div class="trade-heading"><b>'+title+'</b><div>'+note+'</div></div>'
  const cash=j.founded?say('Treasury · ','国库 · ')+c.coins+say(c.coins===1?' coin':' coins',' 金币'):say('The Wealth of Nations','国富论')
  let html=heading(cash,j.founded?say('One charter attracts merchants. One patrol guards a route.','特许一城招揽商人，派一队骑兵护卫商路。'):
    j.opening?say('Press F beside a merchant to escort them. Stay close until they deliver their goods.','在商人旁按 F 接下护送委托，随行直到交货。'):
    say('Meet merchants on the road. Press Enter beside a caravan to sign on.','在商队旁按回车，接下护送委托。'))
  const cities=cityBook(f,pinned,review)
  html+=cities
  const incoming=wagons.filter(w=>w.cargo&&w.load&&(visibility(f,0,w)===2||access[w.to]==='owned'||w.blue&&j.hoard.found.includes('glacier')))
  const blue=v.frost.convoy
  if(blue)html+=ship(say('Winterglass convoy','冰箭车队'),blue.stolen?
    say('Stolen · Hunt the red marker before the thief reaches home','冰箭被劫 · 追上红色标记，别让劫匪归营'):
    coin('quiver')+' → '+townName(towns[blue.to]))
  else if(v.frost.stores.some(s=>s.thief!==undefined))html+=ship(goodName('quiver'),say('Raiders have armed their camp with the stolen arrows.','劫匪已将冰箭运回营地。'))
  const mission=c.expedition
  if(mission)html+=ship(mission.load?say('Riders returning','骑手正在返程'):say('Expedition','远征采购'),coin(mission.good)+' → '+townName(towns[mission.town]))
  if(gate){
    const q=v.stores[gate.town],waiting=tribute.filter(g=>!stock(q,g))
    html+=ship(say('Sun Gate · ','太阳之门 · ')+townName(towns[gate.town]),gate.lit===undefined?
      waiting.length?say('Awaiting ','等待 ')+waiting.map(g=>coin(g)).join(' '):say('Materials ready · Resume to build','物资就绪 · 继续游戏后建成'):
      access[gate.town]==='owned'?say('Sunfire defends the town','太阳之火守护城镇'):say('Retake the town to relight it','收复城镇后重新点燃'))
  }
  if(c.event?.kind==='failed'&&f.tick-c.event.at<300)html+=ship(say('Expedition failed','采购失败'),say('The road closed or another buyer got there first.','道路封锁或货物已被抢先买下。'))
  const merchants=v.princes.merchants.filter(w=>w.known||known(w))
  const markets=v.princes.markets.filter(p=>p.known||known(p))
  const sites=v.rush.sites.filter(s=>s.known||known(s))
  if(!j.founded&&j.relic?.bow.holder==='you'&&!v.stores.some(q=>q.teacher!==undefined))
    html+=ship(say('Winterglass','冰川长弓'),say(`Teach an orchard fletcher with ${j.opening?'F':'Enter'}. You keep the bow.`,`在果园村按${j.opening?' F ':'回车'}传授冰箭技艺。你会保留长弓。`))
  if(!cities&&!open.length&&!markets.length&&!merchants.length&&!sites.length&&!blue)
    html+=ship(say('A blank chart','未绘制的商路'),say('Follow a wagon to discover its home. Local goods, workshops and markets appear here as you explore.','跟随马车寻找其故乡。探索各地，发现特产、工坊与集市。'))
  for(const t of open){
    const id=t.id,q=v.stores[id],house=j.diaspora?.houses.find(h=>h.town===id&&h.known)
    const focus=c.charter===id,protect=c.patrol?.town===id,shut=c.embargo===id
    const btn=(cmd:Decree,label:string,on=false,disabled=false)=>
      '<button type="button" data-decree="'+cmd+'" data-town="'+id+'" aria-pressed="'+on+'" '+(disabled?'disabled':'')+'>'+label+'</button>'
    const local=j.founded&&access[id]==='owned'
    const orders=local?btn('charter',say('Charter','贸易特许'),focus)+btn('guard',say('Patrol','骑兵护送'),protect)+
      btn('sponsor',say('Expedition · 3','派遣采购 · 3'),false,c.coins<3||!!mission||shut)+
      (!gate?btn('wonder',say('Build Sun Gate','建造太阳之门')):''):''
    const controls=j.founded?'<div class="trade-orders">'+orders+btn('embargo',shut?say('Reopen','开放贸易'):say('Embargo','封锁'),shut)+'</div>':''
    if(access[id]==='charted'){
      html+=ship(townName(t)+'<em>'+townOwner(t,j)+'</em>',goodName(q.specialty)+controls)
      continue
    }
    const mark=shut?say('Closed','封锁'):t.danger?say('Under attack','遇袭'):focus?say('Chartered','特许贸易'):t.owner===0?say('Crown','王领'):goodName(q.specialty)
    const demand=house?.established&&house.made>=2&&!stock(q,needs[house.unit])?needs[house.unit]:undefined
    const economy=j.opening&&access[id]==='owned'?'<small>'+townTradeSummary(f,t)+'</small>':
      demand?'<small>'+say('Workshop needs ','工坊需要 ')+coin(demand,1)+'</small>':''
    const stockpile=goods.filter(g=>stock(q,g)).map(g=>coin(g,stock(q,g))).join(' ')||say('Stores empty','仓库已空')
    const arrows=v.frost.stores.filter(s=>s.town===id&&s.thief===undefined).length
    const last=q.last,origin=last&&towns[last.from]
    const source=last?.from===MOUNTAIN_SOURCE?say('Frosthaven','霜港村'):last&&origin&&known(origin)?townName(origin):last&&last.from<0?say('Gatherers','采集队'):say('Caravan','商队')
    const history=last?'<small>'+source+' → '+coin(last.good)+'</small>':''
    const more=incoming.filter(w=>w.to===id&&!w.blue).map(w=>coin(w.cargo!))
    const note=local&&!gate?'<small>'+say('Sun Gate needs ','太阳之门需要 ')+tribute.map(g=>goodName(g)).join(' · ')+'</small>':''
    html+=ship(townName(t)+'<em>'+mark+'</em>',stockpile+(arrows?' '+coin('quiver',arrows):'')+
      economy+
      (more.length?'<small>'+say('Inbound ','运来 ')+more.join(' ')+'</small>':history)+
      (q.teacher!==undefined?'<small>'+say('Winterglass school · Each crystal makes one quiver','冰箭学堂 · 每块霜晶制作一袋冰箭')+'</small>':'')+controls+note)
  }
  for(const m of markets)html+=ship(say(harborName[m.rank],ports[m.rank]),
    m.voyages+say(m.voyages===1?' crossing · ':' crossings · ',' 次渡河 · ')+m.quarters.length+say(m.quarters.length===1?' quarter':' quarters',' 个街区'))
  for(const w of merchants)html+=ship(w.name+(w.contract!==undefined?say(' · Under escort',' · 护送中'):''),
    (w.good?coin(w.good)+' · ':'')+w.sales+say(w.sales===1?' delivery · ':' deliveries · ',' 次送货 · ')+w.guards.length+say(w.guards.length===1?' guard':' guards',' 名护卫'))
  for(const s of sites)html+=ship(rushName(s),coin(s.kind==='dragon'?'scale':s.kind==='wreck'?'scrap':'storm',s.stock)+
    (s.claimed?say(' · Claimed',' · 已占领'):''))
  if(rendered.get(page)===html&&page.firstElementChild?.classList.contains('trade-roll'))return
  rendered.set(page,html)
  page.innerHTML='<div class="trade-roll">'+html+'</div>'
}

export function wealthMap(g:CanvasRenderingContext2D,f:Frame,x:(p:Vec)=>number,y:(p:Vec)=>number){
  const b=f.basin!,j=b.journey!,v=j.wealth!,a=b.frontier!
  const own=playerColor(localSeat(f)).base
  g.save()
  const tag=(p:Vec,c:string,r:number)=>{
    g.fillStyle='#121630';g.fillRect(x(p)-r-2,y(p)-r-2,r*2+4,r*2+4)
    g.fillStyle=c;g.fillRect(x(p)-r,y(p)-r,r*2,r*2)
  }
  const visible=(p:Vec)=>visibility(f,0,p)>0
  for(const [start,end] of a.roads){
    if(!visible(a.towns[start])||!visible(a.towns[end]))continue
    g.beginPath()
    for(const p of linkRoad(start,end,j.walking?.breaches))g.lineTo(x(p),y(p))
    g.lineWidth=3
    strokeRoad(g,f,a.towns[start],a.towns[end],'#ffcc6b',v.crown.embargo===end||v.crown.embargo===start)
  }
  for(const s of v.riches.fields)if(visible(s))tag(s,goodColor(s.good),4)
  for(const p of v.princes.markets)if(p.known||visible(p))tag(p,'#ffd255',8)
  for(const s of v.rush.sites)if(s.known||visible(s))tag(s,'#ff815c',6)
  for(const p of [v.crown.patrol,v.crown.expedition])if(p)tag(p,own,5)
  const blue=v.frost.convoy
  if(blue)tag(blue,blue.stolen?'#ff5148':'#62fbff',8)
  cartPins(g,f,g.canvas.width,g.canvas.height,'trade',wagon=>wagon.cargo&&goodColor(wagon.cargo))
  const used:Vec[]=[]
  const note=(p:Vec,text:string,color:string)=>{
    const xx=Math.max(65,Math.min(g.canvas.width-65,x(p)))
    for(const d of [-29,30,-58,59]){
      const yy=y(p)+d
      if(yy<18||yy>g.canvas.height-18||used.some(k=>Math.abs(k.x-xx)<123&&Math.abs(k.y-yy)<30))continue
      used.push({x:xx,y:yy})
      label(g,{x:xx,y:yy},text,color)
      break
    }
  }
  if(blue)note(blue,blue.stolen?say('Thief','劫匪'):goodName('quiver'),blue.stolen?'#ff9088':'#62fbff')
  const knownCities=cityRoutes(f).map(route=>route.place)
  for(const t of a.towns)if(visible(t)||knownCities.includes(t)){
    townPin(g,f,t,x(t),y(t),6)
    note(t,townName(t),mapText(chartTownColor(f,t)))
  }
  for(const p of v.princes.markets)if(p.known||visible(p))note(p,say(harborName[p.rank],ports[p.rank]),'#fff7ab')
  for(const s of v.rush.sites)if(s.known||visible(s))note(s,rushName(s),'#ffa97e')
  for(const w of v.princes.merchants)if(visibility(f,0,w)===2||w.contract!==undefined)note(w,w.name,'#fff5b8')
  for(const s of v.riches.fields)if(visible(s))note(s,goodName(s.good),goodColor(s.good))
  const hero=f.heroes[0], partner=chartPartner(f)
  if(partner)otherPin(g,f,{x:x(partner),y:y(partner)},{x:x(hero),y:y(hero)})
  heroPin(g,x(hero),y(hero),own)
  g.restore()
}
