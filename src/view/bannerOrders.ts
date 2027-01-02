import { fieldSummons, headingHome, homeSummons, type BannerOrder, type BannersView } from '../game/bannerRules'
import type { Frame } from '../game/model'
import { say } from '../i18n'
import { icon } from './icons'

// A shared kingdom has one recruitment limit, even though each command
// panel selects only that captain's soldiers and mobile summons.
export function armyCapacity(f:Frame){
  const j=f.basin?.journey,ranks=j?.afterlife?.ranks
  if(!ranks||!j?.opening||(!ranks.summoned&&!j.founding?.undying))return ''
  const label=f.partner&&!j.realms?say('Shared army','王国共用兵额'):say('Army capacity','兵额')
  return label+' '+ranks.used+'/'+ranks.limit+' · '+say('Includes '+ranks.summoned+' summoned','含召唤亡军 '+ranks.summoned+' 人')
}

// These two orders need no coordinates, roster snapshot or selected slots.
// A different explicit order can follow on the same reliable room channel.
export function newMuster(order:BannerOrder,previous?:BannerOrder){
  const global=(o?:BannerOrder)=>(o?.action==='call'||o?.action==='home')&&o.town===undefined?o.action:undefined
  const action=global(order)
  return !!action&&action!==global(previous)
}

// Keep the actual click targets (including their labels) mounted. A live
// kingdom can receive several roster snapshots between press and release.
export function mountBannerOrders(panel:HTMLElement){
  panel.innerHTML=`<div class="banner-counts"></div>
    <div class="banner-actions">
      <button class="ui-button primary" type="button" data-banner="call">${icon('horn')}<span><b></b><small></small></span></button>
      <button class="ui-button" type="button" data-banner="rally">${icon('hold')}<span></span></button>
      <button class="ui-button" type="button" data-banner="home"></button>
      <button class="ui-button" type="button" data-banner="all">${icon('charge')}<span><b></b><small></small></span></button>
    </div>`
  const counts=panel.querySelector('.banner-counts')!
  const button=(key:string)=>panel.querySelector<HTMLButtonElement>('[data-banner="'+key+'"]')!
  const call=button('call'),rally=button('rally'),home=button('home'),all=button('all')
  const title=call.querySelector('b')!,hint=call.querySelector('small')!,flag=rally.querySelector('span')!
  const allTitle=all.querySelector('b')!,allHint=all.querySelector('small')!
  const write=(el:Element,text:string)=>{if(el.textContent!==text)el.textContent=text}
  const enable=(el:HTMLButtonElement,on:boolean)=>{if(el.disabled===on)el.disabled=!on}
  const tally=(label:string,n:number)=>'<div><b>'+n+'</b>'+label+'</div>'
  let previous=''
  return (v:BannersView,captains:boolean,live:boolean)=>{
    const early=!v.posts.length&&!!v.summons
    const summoned=fieldSummons(v),ready=v.available+homeSummons(v)
    const deployed=v.posts.reduce((n,p)=>n+(p.deployed??0),0)
    const away=v.marching+v.joined+deployed
    const returning=headingHome(v)
    const stationed=v.posts.reduce((n,p)=>n+p.stationed,homeSummons(v))
    const guard=v.posts.reduce((n,p)=>n+p.guards,0)
    const summary=tally(say('With you','同行'),v.party)+tally(say('Home','留守'),stationed-returning)+
      tally(say('Marching','行军'),v.marching+returning)+tally(v.rally?say('At flag','驻旗'):say('Joined','会合'),v.joined)+
      tally(say('Assigned','另有任务'),v.assigned)
    if(summary!==previous)counts.innerHTML=previous=summary

    enable(call,!!(ready||v.rally||summoned||live&&deployed))
    write(title,(early?say('Recall the undead','召回亡军'):say('Call the banners','召集各军'))+(ready?' · +'+ready:''))
    write(hint,early?say('The undead will follow you.','亡军将跟随你。'):
      live&&deployed?say('Regroup deployed troops · ','召回出征部队 · ')+guard+say(' on guard',' 人留守'):
      ready||v.rally?say('Join you · ','向你会合 · ')+guard+say(guard===1?' stays on guard':' stay on guard',' 人留守'):
      summoned?say('Regroup the undead. Guards stay home.','召回亡军，守军留守。'):
      away?say('All available soldiers called','可用部队均已召集'):
      guard?say('Only guards remain at home','驻地只剩守军'):say('Waiting for trained troops','等待新兵完成训练'))
    enable(rally,!!(v.available||away||v.summons))
    write(flag,v.rally?say('Move rally flag','移动集结旗'):say('Rally on map','地图集结'))
    const reinforcing=live&&v.posts.some(p=>p.resting===false)
    enable(home,!!(v.active||v.all||summoned||reinforcing))
    write(home,early?say('Return to camp','返回营地'):
      reinforcing?say('Send home · Stop reinforcements','归驻地 · 停止增援'):say('Send army home','全军归驻地'))
    const hide=early&&!v.assigned
    if(all.hidden!==hide)all.hidden=hide
    enable(all,!v.all&&!!(stationed||v.assigned||v.rally))
    write(allTitle,v.all?say('Everyone called','全军已召集'):say('Bring everyone','全军随我'))
    write(allHint,early?say('Recall squads too.','同时召回小队。'):
      captains?say('Your guards and captains join. Captain duties pause.','包括你的守军和队长，队长暂时停工。'):
      live?say('Recalls your squads and guards. Fewer defenders.','召回你的小队和守军，驻地防御减弱。'):
      say('Recalls squads and guards. Posts left exposed.','召回小队和守军，驻地将失去防御。'))
  }
}

// In a live room the acknowledgement may beat the next roster snapshot.
// Let the counters show the actual march instead of quoting old numbers.
export function liveBannerReceipt(o:BannerOrder){
  switch(o.action){
    case 'reinforce':return o.enabled?say('Spare troops will march when safe. Guards stay here.','驻地安全时持续派出援军，守军留守。'):
      say('Reinforcements off · Call troops manually','持续增援已关闭 · 仍可手动召集')
    case 'call':return o.town===undefined?say('Banners called · Your troops will join you','已发出召集令 · 你的部队向你会合'):
      say('This post has been called','已召集该驻地部队')
    case 'home':return o.town===undefined?say('Your army is returning to its posts','已下令让你的军队返回驻地'):
      say('These troops are returning to their post','已下令返回该驻地')
    case 'all':return say('All your troops called · Fewer defenders','你的全军已出征 · 驻地防御减弱')
    case 'rally':return say('Rally flag set','已设置集结旗')
  }
}
