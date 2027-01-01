import type { FrontierTown } from '../game/frontier'
import { FIELD_REACH, materials } from '../game/estateRules'
import { GIFT_SECONDS, royalGift } from '../game/royalGifts'
import { dist2, type Frame, type Vec } from '../game/model'
import { projectHelp } from '../game/settlementTypes'
import { foreignResidence,visitBlock } from '../game/residentVisits'
import {
  ADULT_AGE,DATING_FAVOR,FAVOR_REWARD,GIFT_TICKS,GROW_TICKS,MARRY_FAVOR,MAX_CHILDREN,MAX_REQUESTS,
  PROPOSAL_TICKS,VISIT_TICKS,adults,bond,childAge,deliveryOffer,favorite,governorCraft,governorIncome,isRoyal,nextRequest,
  progress,requestTarget,roadNeed,routeQuote,specialists,stockFull,surveyTarget,type Adult,type PeopleOrder,type Request,
} from '../game/peopleRules'
import { say,t as unit } from '../i18n'
import type { FieldAction } from './fieldActions'
import type { Plan } from './townDesk'
import { townName } from './frontierText'
import { goodName } from './wealthNames'
import { introduction,marriage,marriageDetails,occupation,payout,projectPreview,proposal,requestLine,rescueLine,royalGiftLabel,royalHouse,service,task,title } from './peopleText'
import { guildPortrait,peoplePortrait,royalPortrait } from './peopleArt'
import { workerPortrait } from './settlementArt'
import { canMeet,collectTarget,gatheringDelay,meetingDelay,visitTarget } from './peopleRoad'
import { requestSupply } from './supplyRoutes'
import './peopleDesk.css'

type Command<T=PeopleOrder>=T extends PeopleOrder?Omit<T,'serial'>:never
const seconds=(ticks:number)=>Math.max(0,Math.ceil(ticks/60))+say('s',' 秒')
const track=(target:string,label:string):FieldAction=>({id:'track',track:target,label})
function send(f:Frame,label:string,cmd:Command,context?:string):FieldAction{
  const serial=f.basin!.journey!.people!.family?.serial??0
  return {id:'people/'+cmd.action,label,message:{type:'people',round:f.round,order:{...cmd,serial}},
    ...(context?{context,confirm:label}:{})}
}

// Partners and merchants can change a quote without touching this
// captain’s household. Ignore unrelated simulation ticks and animations.
export function residentOffer(f:Frame,town:number,confirming?:number){
  const t=f.basin!.frontier!.towns[town],j=f.basin!.journey!,stock=j.wealth?.stores[town].stock
  const foreign=foreignResidence(f.basin!,t),life=foreign?undefined:t.life
  // While reviewing a delivery only changes to this resident's terms should
  // interrupt confirmation. A passing wagon or another resident can wait.
  if(confirming!==undefined){
    const q=j.people?.family?.requests.find(q=>q.person===confirming&&q.town===town)
    const r=j.people&&adults(t,j.people.specialists).find(r=>r.id===confirming)
    if(!q||!r||q.stage!==0)return
    const help=foreign?undefined:projectHelp(t,r.role==='local'?r.craft:undefined)
    return [canMeet(f,t),q.good,q.count,q.offer,deliveryOffer(foreign,help),!help&&life?.backing,
      stock?.[q.good]??0,j.opening?.estate?.pack[q.good]??0].join('/')
  }
  const help=foreign?undefined:projectHelp(t)
  return [canMeet(f,t),foreign,j.people?.otherSpouse,life?.backing,life?.projects.length,t.life?.residents.length,help?.kind,help?.seconds,
    j.opening?.estate?.serial,...materials.map(g=>stock?.[g]),
    foreign?undefined:routeQuote(roadNeed(town,f.basin!.frontier!.wagons,j.opening?.estate?.crews,j.banners?.support)),
    j.people?.family?.requests.filter(q=>q.arrived).length].join('/')
}
type Encounter=FieldAction & {spot:Vec}
export function encounterPeople(f:Frame):Encounter[]{
  const b=f.basin!,j=b.journey!,v=j.people,h=f.heroes[0]
  if(!v||!j.wealth||j.pass?.expedition)return []
  const actions:Encounter[]=[],fields=j.wealth.riches.fields
  for(const q of v.family?.requests??[])if(q.stage===1&&!q.surveyed&&dist2(h,fields[q.field])<=FIELD_REACH**2){
    const label=say('Mark the work site','标记采集点')
    actions.push({...send(f,label,{action:'survey',person:q.person}),id:surveyTarget(q.person),spot:fields[q.field],
      detail:task(1)+' · '+townName(b.frontier!.towns[q.town])})
  }
  const p=v.specialists.find(p=>p.town===undefined&&p.seat===v.seat)
  if(p){
    const town=b.frontier!.towns.find(t=>j.pledged.includes(t.id)&&canMeet(f,t))
    if(town){
      const who=specialists[p.id],label=say('Welcome ','安置 ')+who.name
      actions.push({...send(f,label,{action:'welcome',specialist:p.id,town:town.id},
        say('“I’m ready to work here.”','“我愿意留在这里工作。”')+' '+townName(town)+' · '+occupation(who.craft)),
        warning:true,id:'welcome/'+p.id,spot:town,detail:title(who)+' · '+townName(town)})
    }
  }else for(const p of v.specialists){
    const field=fields[p.field]
    if(p.seat!==undefined||dist2(h,field)>FIELD_REACH**2)continue
    const who=specialists[p.id],good=field.good,label=say('Rescue ','营救 ')+who.name
    const have=!!j.opening?.estate?.pack[good]
    const text='“'+rescueLine(who.role)+'” '+goodName(good)+' ×1 · '+(have?say('Clear the area, then escort to a town you hold.','清理周围的敌人，再护送到你的城镇。'):
      gatheringDelay(f,field)??say('Gather here first, then return.','先在这里采集，再回来施救。'))
    actions.push({...(have?send(f,label,{action:'free',specialist:p.id},text):{label,context:text,confirm:say('Back','返回')}),
      warning:true,id:'free/'+p.id,spot:field,detail:title(who)+' · '+(have?occupation(who.craft):say('Need ','需要 ')+goodName(good))})
  }
  return actions
}

export function focusPerson(f:Frame,t:FrontierTown,preferred?:number){
  const j=f.basin!.journey!,v=j.people,a=v?.family
  if(v&&preferred!==undefined&&Math.floor(preferred/100)===t.id)return adults(t,v.specialists).find(r=>r.id===preferred)
  if(!v||!a)return
  const id=a.dating?.proposal&&Math.floor(a.dating.person/100)===t.id?a.dating.person:
    a.requests.find(q=>q.town===t.id&&!stockFull(q,j.wealth!.stores[t.id])&&progress(q,j.opening?.estate?.pack,f.heroes[0].kills)>=q.count)?.person??
    a.requests.find(q=>q.town===t.id)?.person??(a.dating&&Math.floor(a.dating.person/100)===t.id?a.dating.person:undefined)
  if(id!==undefined)return adults(t,v.specialists).find(r=>r.id===id)
}

const keys=['F','T','D','Y','N','J','K','L']
export function peopleKey(index:number){return keys[index]}
function buttons(links:FieldAction[]){
  return (a:FieldAction,disabled=false)=>{
    const i=disabled?-1:links.push(a)-1,hot=keys[i]
    return '<button type="button" data-person-action="'+a.id.split('/').at(-1)+'" '+
      (disabled?'disabled':'data-link="'+i+'"')+'>'+(hot?'<kbd>'+hot+'</kbd>':'')+a.label+'</button>'
  }
}
type Button=ReturnType<typeof buttons>
function card(heading:string,summary:string,body:string,actions:string,portrait=''){
  return '<div class="people-card">'+portrait+'<div class="people-title"><strong>'+heading+'</strong><span>'+summary+
    '</span></div><div>'+body+'</div>'+(actions?'<div class="people-actions">'+actions+'</div>':'')+'</div>'
}
function quest(f:Frame,t:FrontierTown,r:Adult,q:Request,active:boolean,button:Button){
  const j=f.basin!.journey!,a=j.people!.family,person=r.id,inside=canMeet(f,t),foreign=foreignResidence(f.basin!,t)
  const n=progress(q,j.opening!.estate?.pack,f.heroes[0].kills),ready=n>=q.count
  const status=q.stage===0?goodName(q.good):q.stage===1?say('Mark with F','到场按 F 标记'):
    q.road?q.road.kind==='patrol'?say('Road clear','道路畅通'):say('Delivered','到货'):say('Personal kills','亲手击败敌人')
  const have=j.opening!.estate?.pack[q.good]??0
  const cost=q.stage!==0?status+' · '+n+'/'+q.count:
    (ready?status:'<b class="people-short">'+say('Missing ','还缺')+status+' ×'+(q.count-have)+'</b>')+
    say(' · Pack ',' · 行囊 ')+have+'/'+q.count
  const full=(a?.requests.length??0)>=MAX_REQUESTS,store=j.wealth!.stores[t.id]
  const blocked=stockFull(q,store),goods=q.stage===0?q.good:undefined
  const help=goods&&!foreign?projectHelp(t,r.role==='local'?r.craft:undefined):undefined
  const offer=goods?deliveryOffer(foreign,help):undefined
  const changed=offer!==q.offer
  let supply=''
  if(goods){
    const count=store.stock[goods]??0
    if(blocked)supply=foreign?say('Keep the goods and return later.','物资仍在行囊中，稍后再来。'):
      say('Use some of the town’s stock or abandon this request. You keep the goods.','可先用掉库存，或放弃委托。物资仍在行囊中。')
    else supply=goodName(goods)+(foreign?'':say(' in town ',' 城内库存 ')+count+'/9 → '+(count+1)+'/9')+
      projectPreview(q,help,t.life?.backing,foreign)
  }
  const source=goods&&!ready&&!blocked?requestSupply(f,goods):undefined
  const find=()=>source?.path?button({id:'people/findSupply',label:source.label,track:active?requestTarget(person):collectTarget(q)}):''
  let action=''
  if(active){
    if(blocked)action+=button({id:'submit',label:foreign?say('Try again later','暂时无法交付'):say('Warehouse full','仓库已满')},true)
    else if(source)action+=find()
    else if(ready&&inside){
      const submit=send(f,say('Turn in','提交委托'),{action:'submit',person,...(offer?{offer}:{})})
      if(changed){
        submit.label=say('Review change','核对变更')
        submit.context=supply+'<br>'+say('Spend ','仍交付 ')+goodName(q.good)+' ×'+q.count+say('? The reward is unchanged.','？委托报酬不变。')
        submit.confirm=say('Turn in anyway','仍然交付')
      }
      action+=button(submit)
    }
    else action+=button(track(requestTarget(person),ready?say('Return to ','回到')+townName(t):say('Track','追踪委托')))
    action+=button(send(f,say('Abandon','放弃'),{action:'abandon',person},say('You can accept this request again.','放弃后可重新接取。')))
  }else if(!inside)action+=button(track(visitTarget(person),say('Visit ','前往拜访 ')+r.name))
  else action+=button(send(f,full?say('Finish another request first','已有 3 个委托'):say('Accept request','接受委托'),
    {action:'accept',person,...(goods?{good:goods,offer}:q.stage===2?{route:routeQuote(q.road)}:{})}),full)
  if(!active)action+=find()
  const increase=Math.min(FAVOR_REWARD,100-bond(a,person).favor)
  return card(task(q.stage,q.road)+(active?say(' · Accepted',' · 已接取'):''),cost,
    '“'+requestLine(q,r,foreign)+'”'+(source&&!source.path?'<small class="people-short">'+source.label+'</small>':'')+
    (supply?'<small>'+supply+'</small>':'')+'<small>'+payout(q.coins,q.points)+(increase?say(' · Affection +',' · 好感 +')+increase:'')+'</small>',action)
}
const townsperson=(r:Adult)=>!isRoyal(r.role)&&r.role!=='guild'
const ageLabel=(r:Adult)=>r.age+say(' years',' 岁')
function figure(f:Frame,r:Adult){
  return r.role==='local'?workerPortrait(r.craft):peoplePortrait(r.role,r.id,f.basin?.worldSeed)
}
function portrait(f:Frame,r:Adult){
  if(townsperson(r))return '<div class="court-portrait resident-portrait">'+figure(f,r)+'</div>'
  const seed=f.basin?.worldSeed
  return r.role==='guild'?guildPortrait(r.id,seed):royalPortrait(r.role,seed)
}
function marriageInfo(f:Frame,r:Adult,married=false,record=''){
  const benefit=(married?'':say('After marriage · ','婚后 · '))+marriage(r)
  const lines=marriageDetails(r)
  const spouse=married?f.basin?.journey?.people?.family?.spouse:undefined
  let summary=''
  if(townsperson(r)){
    const b=f.basin!,j=b.journey!,towns=b.frontier!.towns
    // Construction offers are available for every held town, even when all
    // buildings are complete. They exclude an ally's and a fallen capital.
    const held=(t:FrontierTown)=>j.opening!.offers.some(o=>o.town===t.id)
    const seat=towns[j.seat],post=seat&&held(seat)?seat:towns.find(held)
    const where=post?townName(post):say('Needs a town','需有城镇')
    summary='<small class="spouse-town">'+say('Workplace · ','工作地点 · ')+where+'</small>'
    if(spouse)summary+='<small class="spouse-service">'+say('Total · ','累计 · ')+service(r.craft,Math.round(spouse.service))+'</small>'
  }else if(isRoyal(r.role)){
    const grant=spouse?.grant
    const kind=grant?.kind??royalGift(f.basin?.worldSeed??0,r.role)
    const when=married?say('Every '+GIFT_SECONDS+'s','每 '+GIFT_SECONDS+' 秒'):
      say('At marriage and every '+GIFT_SECONDS+'s','成婚时及之后每 '+GIFT_SECONDS+' 秒')
    summary='<div class="royal-gift" data-grant="'+kind+'">'+when+' · '+royalGiftLabel(kind)+'</div>'
    const materials=kind==='building'||kind==='rare'
    lines.unshift(say('Later gifts wait for a safe capital. If it falls, another town you hold takes over.',
      '后续赠礼在首城安全时送达。首城失守后，改由你的其他城镇接收。')+
      (materials?say(' Materials go straight to your pack.','物资直接放入行囊。'):''))
    if(grant?.deliveries)record+='<small>'+say('Gifts received · ','累计获赠 · ')+royalGiftLabel(kind,grant.deliveries)+'</small>'
  }
  const more=townsperson(r)?say('Work details','工作详情'):r.role==='guild'?say('Payment details','分红详情'):say('Alliance details','支援详情')
  return '<div class="marriage-benefit">'+benefit+'</div>'+summary+'<details class="marriage-details"><summary>'+more+
    '</summary>'+lines.map(text=>'<div>'+text+'</div>').join('')+record+'</details>'
}
function romance(f:Frame,t:FrontierTown,r:Adult,button:Button,travel?:()=>string){
  const j=f.basin!.journey!,v=j.people!,a=v.family,person=r.id
  const {favor,gift,visit}=bond(a,person),dated=a?.dating?.person===person,proposed=dated&&a.dating!.proposal
  const inside=canMeet(f,t),spouse=a?.spouse?.person.id===person
  const amount=say('Affection ','好感 ')+favor+'/100'
  const bar='<progress max="100" value="'+favor+'" aria-label="'+amount+'"></progress>'
  const age=r.name+' · '+(townsperson(r)?title(r)+' · ':'')+ageLabel(r)
  const profile=(summary:string,body:string,actions:string)=>card(age,summary,body,actions,portrait(f,r))
  if(spouse)return profile(say('Spouse','伴侣'),marriageInfo(f,r,true),'<button data-desk="family">'+say('Family','家庭')+'</button>')
  if(v.otherSpouse===person)return profile(say('Married','已婚'),say('“Good to see you, friend.”','“老朋友，很高兴见到你。”'),'')
  const friends=!!a?.spouse||!!a?.dating&&!dated
  let line=proposed?proposal(r.role):
    dated?favor>=MARRY_FAVOR?say('“When you’re ready, so am I.”','“如果你准备好了，我也愿意。”'):
    say('Dating · 75 affection to propose','交往中 · 好感 75 可求婚'):
    favor>=DATING_FAVOR?say('“I kept a seat for you by the fire.”','“我给你在炉边留了个位子。”'):say('Talk or help with a request.','交谈或完成委托能增进好感。')
  if(!friends&&!dated&&favor<DATING_FAVOR)line+=say(' Start dating at 40.','好感 40 可交往。')
  if(!friends)line+=marriageInfo(f,r)
  if(!inside&&!proposed)return profile(amount,bar+line,travel?.()??'')
  let controls=''
  if(dated){
    if(inside&&favor>=MARRY_FAVOR)controls+=button(send(f,proposed?say('Accept proposal','答应求婚'):say('Propose','求婚'),
      {action:proposed?'yes':'propose',person},say('Marry ','与 ')+r.name+say(' for life?','结为终身伴侣？')+marriageInfo(f,r)))
    else if(proposed)controls+=button(track(visitTarget(person),say('Visit ','拜访 ')+r.name))
    else controls+=button({id:'propose',label:say('Propose at 75','好感 75 可求婚')},true)
    if(inside&&favor>=MARRY_FAVOR&&!proposed){
      const until=a.dating!.since+PROPOSAL_TICKS-f.tick
      line+='<small>'+(until>0?say('Or let them propose in ','也可等对方向你求婚 · ')+seconds(until):
        say('They have something to ask when you leave.','交谈后，对方有话想问你。'))+'</small>'
    }
    controls+=button(send(f,proposed?say('Decline','婉拒'):say('Stay friends','做回朋友'),
      {action:proposed?'decline':'separate',person},say('End the courtship and stay friends?','结束交往，做回朋友？')))
  }else if(!friends&&favor>=DATING_FAVOR){
    controls+=button(send(f,say('Start dating','提出交往'),{action:'date',person},r.name+say(' would like to date you. You can still stay friends.','也想和你交往。你也可以继续做朋友。')+
      (townsperson(r)?marriageInfo(f,r):'')))
  }
  if(inside&&favor<100&&!proposed){
    const talk=(visit??-VISIT_TICKS)+VISIT_TICKS-f.tick,wait=(gift??-GIFT_TICKS)+GIFT_TICKS-f.tick
    const good=favorite[r.craft],stock=j.opening?.estate?.pack[good]??0
    controls+=button(send(f,say('Talk','交谈')+(talk>0?' · '+seconds(talk):' +'+Math.min(20,100-favor)),{action:'visit',person}),talk>0)
    if(!friends)controls+=button(send(f,say('Give ','赠 ')+goodName(good)+(wait>0?' · '+seconds(wait):' ×1 +'+Math.min(35,100-favor))+
      (!stock?say(' · None',' · 缺货'):''),{action:'gift',person}),wait>0||!stock)
  }
  return profile(amount,bar+line,controls)
}

export function conversation(f:Frame,t:FrontierTown,r:Adult,original?:Plan){
  const j=f.basin!.journey!,v=j.people!,a=v.family,person=r.id,heart=bond(a,person)
  const foreign=foreignResidence(f.basin!,t),idle=foreign?say('No requests','暂无委托'):say('Well stocked','库存充足')
  const road=heart.done===2&&!foreign?roadNeed(t.id,f.basin!.frontier!.wagons,j.opening?.estate?.crews,j.banners?.support):undefined
  const current=a?.requests.find(q=>q.person===person),q=current??nextRequest(r,heart.done,j.wealth!.riches.fields,t,f.heroes[0].kills,j.wealth!.stores[t.id],road,foreign)
  const ready=current&&!stockFull(current,j.wealth!.stores[t.id])&&progress(current,j.opening?.estate?.pack,f.heroes[0].kills)>=current.count
  const ask=a?.dating?.person===person&&a.dating.proposal
  const links:FieldAction[]=[],button=buttons(links)
  let body=''
  if(ask)body+=romance(f,t,r,button)
  if(q)body+=quest(f,t,r,q,!!current,button)
  else if(heart.done===0)body+=card(idle,'',foreign?say('“Please check back later.”','“过段时间再来看看吧。”'):
    say('“No supplies needed right now. Please check back later.”','“暂时不缺物资，过段时间再来看看吧。”'),'')
  else body+=card(say('Requests complete','委托已完成'),'3/3',say('“You’ve done so much for us. Thank you.”','“你帮了我们不少忙。谢谢。”'),'')
  if(!ask)body+=romance(f,t,r,button)
  const expert=v.specialists.find(p=>p.town===t.id&&t.id*100+80+p.id===person)
  if(expert&&!foreign)body+=card(title(r),service(r.craft,expert.service),occupation(r.craft),'')
  const localStatus=foreign||original?.status===say('Local idea','居民设想')?undefined:original?.status
  const status=ask?say('Proposal','求婚中'):ready?say('Turn in','可提交'):current?say('In progress','委托中'):
    a?.spouse?.person.id===person?say('Spouse','伴侣'):a?.dating?.person===person?say('Dating','交往中'):
    heart.favor?say('Affection ','好感 ')+heart.favor:q?localStatus||say('Request','可接委托'):heart.done?say('Complete','已完成'):idle
  const story=foreign&&original?'':original?.preview??'<div class="resident-speech">“'+introduction(r)+'”</div>'
  const preview='<div class="people-content people-dialogue">'+body+'</div>'+story
  return {label:r.name,person:r.id,craft:r.craft,description:title(r),status,info:'',art:original?.art??figure(f,r),
    preview,links,action:links[0],priority:ask?9:ready?8:current?7:a?.dating?.person===person?6:0}
}

export function familyTowns(f:Frame){
  return f.basin!.frontier!.towns.filter(t=>{
    const block=visitBlock(f.basin!,t)
    return !block||block==='danger'
  })
}
export function familyPlans(f:Frame,t:FrontierTown,locals=false):Plan[]{
  const b=f.basin!,j=b.journey!,v=j.people!,a=v.family,towns=b.frontier!.towns,spouse=a?.spouse,town=t.id
  const links:FieldAction[]=[],button=buttons(links)
  if(!spouse||!a){
    const visitors=locals?adults(t,v.specialists).filter(townsperson):
      towns.flatMap(p=>adults(p,v.specialists)).filter(r=>!townsperson(r)||r.id===a?.dating?.person)
    visitors.sort((x,y)=>Number(y.id===a?.dating?.person)-Number(x.id===a?.dating?.person)||Number(y.town===town)-Number(x.town===town))
    return visitors.map(r=>{
      const host=towns[r.town],dating=a?.dating?.person===r.id
      const pending=dating&&a.dating?.proposal,links:FieldAction[]=[],btn=buttons(links)
      const visit=()=>canMeet(f,host)?'<button data-visit="'+r.id+'"><kbd>F</kbd>'+say('Talk to ','交谈 · ')+r.name+'</button>':
        btn(track(visitTarget(r.id),say('Visit ','前往')+townName(host)))
      const ally=foreignResidence(b,host)&&j.realms?.mode==='peace'
      const place=(ally?say('Ally · ','盟友 · '):'')+townName(host)
      const affection=say('Affection ','好感 ')+bond(a,r.id).favor+'/100'
      const available=v.otherSpouse!==r.id
      const note=!available?say('Married','已婚'):affection
      const heading=r.name+' · '+title(r)+(locals?' · '+ageLabel(r):'')
      let detail=dating?romance(f,host,r,btn,visit):card(heading,place+' · '+note,
        '“'+introduction(r)+'”'+(available?marriageInfo(f,r):''),visit(),portrait(f,r))
      const delay=meetingDelay(f,host)
      const tip=delay??(available&&(!a?.dating||dating)?
        say('Likes ','喜欢')+goodName(favorite[r.craft])+say(' · Date at 40 affection · Propose at 75',' · 好感 40 可交往，75 可求婚'):'')
      if(tip)detail+='<div class="people-help">'+tip+'</div>'
      const status=pending?say('Proposal','待答复'):dating?say('Dating','交往中'):v.otherSpouse===r.id?say('Married','已婚'):locals?affection:townName(host)
      return {label:r.name,person:r.id,craft:r.craft,art:figure(f,r),description:title(r),info:'',status,links,
        action:links[0]??{id:'visit/'+r.id,label:''},preview:'<div class="people-content">'+detail+'</div>'}
    })
  }
  const r=spouse.person,own=j.pledged.includes(town),present=own&&canMeet(f,t)
  const earned=r.troop?say('Joined your army · '+spouse.service,'累计入队 '+spouse.service+' 人'):
    r.role==='guild'?say('Total paid · '+spouse.service+' coins','累计分红 '+spouse.service+' 金币'):''
  let spouseStatus=title(r)
  let record=earned?'<small>'+earned+'</small>':''
  const relief=spouse.relief
  if(relief){
    const post=towns[relief.town]
    const active=post.danger&&j.pledged.includes(post.id)&&f.tick<relief.until
    if(active)spouseStatus=say('Defending ','正在支援')+townName(post)
    record+='<small>'+royalHouse(r.role)+' · '+
      say('Deployments ','出援 ')+relief.sorties+say(' · Damage ',' · 伤害 ')+relief.damage+
      (relief.healed?say(' · Healed ',' · 治疗 ')+relief.healed:'')+'</small>'
  }
  const plans:Plan[]=[]
  let options=''
  const expecting=a.children.find(c=>c.born>f.tick)
  if(expecting)options=say('Welcoming ','迎接 ')+expecting.name+' · '+seconds(expecting.born-f.tick)
  else if(a.children.length<MAX_CHILDREN){
    if(present){
      const growth=say(' Arrives in 20s. An adult after another 90s.','20 秒后到家，再过 90 秒成年。')
      options=button(send(f,say('Have a child','生育孩子'),{action:'birth',town},
        say('“I’d love to raise a child together. Shall we?”','“我想和你一起抚养孩子。我们准备好了吗？”')+growth))+
        button(send(f,say('Adopt','收养孩子'),{action:'adopt',town},
          say('“I’d love to give a child a home. Shall we adopt?”','“我们给孩子一个家吧。你愿意一起收养吗？”')+growth))
    }else options=say('Return to one of your safe towns to raise a child.','在自己的安全城镇里可商量生育或收养。')
  }
  plans.push({label:r.name,person:r.id,craft:r.craft,description:title(r),status:say('Spouse','伴侣'),info:'',art:figure(f,r),links,action:links[0],
    preview:card(r.name,spouseStatus,marriageInfo(f,r,true,record),options,portrait(f,r))})
  a.children.forEach((c,child)=>{
    const age=childAge(c,f.tick),links:FieldAction[]=[],button=buttons(links),adult=age>=ADULT_AGE
    const place=c.town===undefined?undefined:towns[c.town]
    const line=age<0?seconds(c.born-f.tick)+say(' until arrival',' 后到家'):age+say(' years',' 岁')
    const status=place?townName(place)+(j.pledged.includes(place.id)?'':say(' · Lost',' · 失守')):adult?say('At home','在家'):line
    const n=governorIncome(c),earn=say('Every 30s · ','每 30 秒 · ')+'+'+n+say(' prosperity and civilization',' 繁荣与文明点')
    let choices=''
    if(adult){
      if(place)choices+=button(send(f,say('Recall','召回'),{action:'recall',child,town:place.id}))
      const taken=a.children.some(v=>v.town===town)||v.otherGovernors?.includes(town)
      if(own&&place!==t)choices+=button(send(f,t.danger?say('Defend this town first','先守住城镇'):taken?say('Governor in office','已有城主'):say('Govern ','管理')+townName(t),
        {action:'govern',town,child}),!!taken||t.danger)
    }else choices=seconds(c.born+ADULT_AGE*GROW_TICKS-f.tick)+say(' to adulthood · 1 year every 5s',' 后成年 · 每 5 秒长大一岁')
    const body=say('You · ','你 · ')+unit(c.weapon)+' · '+occupation(governorCraft(c))+'<br>'+r.name+' · '+occupation(c.craft)+
      '<small>'+earn+' · '+say('Earned ','已获得 ')+c.points+'</small>'
    plans.push({label:c.name,description:adult?say('Adult','已成年'):say('Child','孩子'),status,art:peoplePortrait(adult?'governor':'child',child+1,b.worldSeed),
      info:'',links,action:links[0],preview:card(say('Inherited skills','继承能力'),line,body,choices)})
  })
  return plans
}
