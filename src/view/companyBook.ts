import type { MilitaryCompany } from '../game/companies'
import { machine } from '../game/content'
import { memorialId, rankName, townMemorials } from '../game/memorial'
import type { Drill, LegionView } from '../game/legion'
import type { Frame } from '../game/model'
import { say,t } from '../i18n'
import { battlePlace,honored,lossNames } from './memorialText'
import { miniFigure } from './basinArt'
import { companyBadge,companyHue,companyName } from './companyIdentity'
import { supportRoutes, supportTarget } from './legionSupport'
import { townName } from './frontierText'
import { defenseOrders } from './occupationText'
import { enemyFiles } from './enemyBook'
import { enemyBadge } from './enemyHeraldry'
import { offensiveBook } from './offensiveBook'
import { tideDebrief, tideBook } from './tideBook'

function colours(f:Frame,l:LegionView,c:MilitaryCompany,drill:string[],briefing:boolean,peer=false){
  const town=(i:number)=>i<0?say('In the field','野外'):townName(f.basin!.frontier!.towns[i])
  const generation=c.lineage.length,last=c.lineage.at(-1)!,mentor=c.lineage.at(-2)
  const old=c.members.filter(m=>m.generation<generation).length
  const status=!c.members.length?say('No survivors','无人生还'):!c.captain?say('Banner down','军旗倒下'):
    c.primary&&l.lieutenant?say('Lieutenant ','副队长 ')+l.lieutenant.name:
    mentor?say(old+' served under '+mentor.name,old+' 人曾追随 '+mentor.name):say('Founding captain','首任队长')
  const record=(e:MilitaryCompany['honours'][number])=>{
    const victory=e.battle==='pass'?say('Held Frosthaven','守住霜港村'):
      e.battle==='convoy'?say('Ambush on the '+town(e.town)+' road','伏击车队 · '+town(e.town)):
      (e.battle==='capture'?say('Took ','攻占'):say('Defended ','守住'))+(e.town<0?say('home camp','主营'):town(e.town))
    return victory+' · '+(e.captain?e.captain+' · '+say(e.served+' present',e.served+' 人在场'):
      say(e.served+' fought without a captain',e.served+' 人在队长倒下后奋战'))
  }
  const entries=c.honours.slice().reverse()
  const recordHome=townMemorials(l,c.home).filter(m=>m.color===c.color)
  const ranks=c.members.flatMap(m=>{
    const role=f.armies[0][m.slot]?.kind
    if(!role||machine(role))return []
    const name=c.captain?.serial===m.serial?c.captain.name:l.lieutenant?.serial===m.serial?l.lieutenant.name:m.name??rankName(m.serial)
    const text=name+' · '+t(role)
    return [briefing?text:'<button type="button" data-observe="'+c.color+'" data-soldier="'+m.slot+'">'+text+'</button>']
  })
  const engines=c.members.length-ranks.length
  const serving=engines?say(ranks.length+' soldiers · '+engines+(engines===1?' engine':' engines'),ranks.length+' 名战士 · '+engines+' 台器械'):
    say(ranks.length+' serving',ranks.length+' 人在役')
  return `<article class="company-roll" style="--silk:${companyHue(c.color)}" data-roll="${c.color}">
    <div class="company-title">${companyBadge(c.color)}<b>${companyName(c.color)}</b><span>${town(c.home)}</span>
    ${!briefing&&c.members.length&&(c.captain||c.fallen)?'<button type="button" data-observe="'+c.color+'">'+say('Watch','观战')+'</button>':''}</div>
    <div class="company-officer">${miniFigure(last.role,0,false,f.basin!.teams[0].era)}
      <b>${mentor?mentor.name+' → ':''}${last.name}</b><span>${status}</span></div>
    <div class="company-muster">${serving}　${say(c.lost+' lost','损失 '+c.lost)}　${say(c.victories+(c.victories===1?' victory':' victories'),c.victories+' 胜')}</div>
    ${c.rebuildingFrom===undefined?'':'<p>'+say(town(c.home)+' fell. Until it is retaken, nearby soldiers from '+town(c.rebuildingFrom)+' can also join their captain.',
      town(c.home)+'失守。收复前，队长的同乡也能就近补入战团。补员地 · '+town(c.rebuildingFrom))+'</p>'}
    ${recordHome.map(m=>`<details data-entry="${memorialId(m)}"><summary>${town(m.home)} · ${honored(m)?say('Flowers for ','献花 · ')+honored(m)!.name:say('Memorial · ','纪念碑 · ')+lossNames(m)}</summary>
      <p>${battlePlace(f,m)} · ${m.fallen.map(r=>r.name).join(' · ')}</p>
      <p>${peer?m.visited!==undefined?say('Your co-ruler left flowers.','共治者已献花。'):say('Your co-ruler can lay flowers here.','共治者可前来献花。'):
        m.visited!==undefined?say('You visited the memorial.','你曾到此祭奠。'):say('Visit the lowered banner south of town.','前往镇南的半旗处祭奠。')}</p></details>`).join('')}
    <details data-entry="roster/${c.color}"><summary>${say('Roster','名册')} · ${entries.length?record(entries[0]):say('Awaiting first victory','尚无战功')}</summary>
      ${briefing?'<p>'+ranks.join('　')+'</p>':ranks.length?'<p>'+say('Choose a soldier to watch','选择战士并跟随视角')+'</p><div class="watch-ranks">'+ranks.join('')+'</div>':''}
      <p><b>${drill[0]}</b> · ${drill[1]}</p>
      <p>${say('Victories by captain','历任队长胜场')} · ${c.lineage.map(o=>o.name+' ('+o.victories+')').join(' → ')}</p>
      ${mentor&&l.lieutenant&&c.primary?'<p>'+say(old+' survivors from '+mentor.name+'’s command.',old+' 人曾在 '+mentor.name+' 麾下作战。')+'</p>':''}
      ${entries.slice(1).map(e=>'<p>'+record(e)+'</p>').join('')}
    </details>
  </article>`
}

function sharedBook(f:Frame,l:LegionView,drills:Record<Drill,string[]>,pinned?:string){
  const routes=supportRoutes(f)
  const track=(color:number)=>{
    const route=routes.find(r=>r.target===supportTarget(color))
    if(!route)return '<small>'+say('No position on the kingdom map','王国地图上暂无位置')+'</small>'
    const selected=pinned===route.target
    const key=routes.indexOf(route)+1
    return `<button type="button" data-support="${route.target}" aria-pressed="${selected}" aria-keyshortcuts="${key}">
      <kbd>${key}</kbd> ${route.hint} · ${selected?say('Untrack','取消追踪'):say('Track for support','追踪驰援')}</button>`
  }
  return `<div class="company-book partner-companies">
    <div class="company-caption">${say('Your co-ruler’s companies','共治者的战团')}</div>
    <p>${say('Track the fighting on your map. Bring help or command your own troops with Tab.','追踪战团接战的位置。可亲自驰援，或按 Tab 向自己的部队下令。')}</p>
    ${l.companies?.length?l.companies.map(c=>colours(f,l,c,drills[c.drill],true,true)+track(c.color)).join(''):track(l.color)}
    </div>`
}

function musterHint(l:LegionView){
  const m=l.muster
  if(m?.waiting==='flag')return say('Recover the standard or let the captain finish the current order.','找回军旗，或等队长完成当前任务。')
  const first=!l.companies?.length
  const progress=m&&(first||m.veteran)?' · '+Math.min(m.present,6)+'/6':''
  const where=first?say('Gather the captain, a second proven fighter and four more soldiers.','首队需队长、另一名有实战资历的士兵和四名战友。'):
    say('Gather six unassigned soldiers including a proven fighter.','下支战团需六名未编团士兵，其中一人要有实战资历。')
  const win=m?.waiting==='win'?say('Win a battle with the newest company first. ','先让最新战团赢下一仗。'):''
  const next=m&&!m.veteran?say(' A soldier who fights back under fire qualifies.','受击时出手即可获得资历，无需击杀敌人。'):''
  return win+where+progress+next
}

export function companyBook(f:Frame,l:LegionView,drills:Record<Drill,string[]>,peer=false,pinned?:string){
  if(peer)return sharedBook(f,l,drills,pinned)
  const j=f.basin!.journey!,rival=j.conquest?.rival,siege=rival?.siege
  const tide=tideDebrief(f)
  const campaign=j.founded&&j.opening&&!rival?.trial
  if(!l.companies?.length)return campaign?`<div class="company-book">${musterHint(l)}</div>`:''
  const hint=!campaign||l.fallen||tide||rival?.offensive||siege?.active||siege?.occupation&&!siege.occupation.outcome?'':
    j.peaceAt!==undefined?say('The rival has fallen. Your companies can still defend towns and roads.','敌国已败，战团仍可守城和保护商路。'):
    !siege?.towns.length?say('Scout a rival supply town on M to plan a siege.','按 M 侦察敌方补给城，寻找独立攻城的目标。'):
    l.companies.length>1&&siege.towns.length<2?say('Scout a second rival supplier to plan a two-front attack.','再侦察一座敌方补给城，筹划双线进攻。'):
    say('Tab → Army · Send a captain with 12 troops, including the captain.','Tab → 军队 · 集结含队长在内的 12 人，可独立攻城。')
  const opening=!tide&&!rival?.offensive&&siege?.brothers&&!siege.last&&!siege.active&&f.tick-l.companies[0].founded<30
  const order=opening&&siege.eyes?`<div class="company-brief">
    ${siege.stags?enemyBadge(0)+' '+say('Rurik’s Black Stags hold Westforge. Noll is badly wounded. Remember the antlers on the enemy banner if it changes hands.',
      'Rurik 的黑鹿卫队镇守西炉城。Noll 已身负重伤。即使对方换了队长，也请认准战旗上的鹿角。'):
      siege.price?say('Noll is wounded. If he falls, Cedric must rally the survivors and hold Westforge. Ashwick can send aid. Rurik may return.',
      'Noll 已经负伤。如果他倒下，Cedric 必须集结幸存者，守住西炉城。灰木村可以派出援军。小心 Rurik 反攻。'):
      say('Noll leads 23 soldiers and three rams into Westforge. Follow the red standard. If he falls, the view stays with whoever takes command.',
      'Noll 率领 23 名战士和三辆攻城锤进攻西炉城。跟随红色军旗。若他倒下，镜头将跟随接任者。')}
    <div><button data-siege="now" data-town="${siege.target}" data-observe="${l.companies[0].color}" data-company-choice="1" aria-keyshortcuts="1"><kbd>1</kbd>${say('Send & watch','出兵并观战')}</button>
    <button data-siege="now" data-town="${siege.target}" data-company-choice="2" aria-keyshortcuts="2"><kbd>2</kbd>${say('Send only','仅派兵')}</button></div>
    <small>${siege.price?say('Stay through the counterattack or press Esc and ride east with Iris.','留下观看反攻，或按 Esc 与 Iris 一起东进增援。'):say('The battle stays live. Esc returns to your hero.','战斗实时进行。按 Esc 返回角色。')}</small>
  </div>`:opening?`<div class="company-brief">
    ${siege.remembrance?say('Ashwick sent 23 soldiers and three rams to Westforge. Noll is wounded. Cedric has promised to bring every name home.',
      '灰木村派出 23 名战士和三辆攻城锤进攻西炉城。Noll 已负伤，Cedric 答应把每个人的名字都带回家。'):
      say('Noll is wounded. If he falls, Cedric can save the banner. Will you send the Guard ahead or ride with them?', 'Noll 已负伤。若他倒下，Cedric 可以救回军旗。派山岳卫队先行，还是亲率两军？')}
    <div><button data-siege="now" data-town="${siege.target}" data-company-choice="1" aria-keyshortcuts="1"><kbd>1</kbd>${say('Send the Guard','派卫队先行')}</button>
    <button data-company-ride data-company-choice="2" aria-keyshortcuts="2"><kbd>2</kbd>${say('Lead both','亲率两军')}</button></div>
    <small>${siege.remembrance?say('After the siege, ride north to Ashwick with W.', '战后按 W 北上，返回灰木村。'):say('D · Ride east to Westforge　 3 · Charge','D · 向东前往西炉城　 3 · 冲锋')}</small>
  </div>`:''
  return `<div class="company-book">
    ${tide?tideBook(f,tide):rival?.offensive?offensiveBook(f,rival.offensive):''}
    <div class="company-caption">${opening?siege.stags?say('Banners of the Enemy','敌军战旗'):siege.price?say('The Price of Victory','胜利的代价'):siege.eyes?say('Through Their Eyes','身临其境'):siege.remembrance?say('In Their Memory','铭记英魂'):say('Brothers in Arms','并肩作战'):say('Company records','战团名册')}</div>
    ${order}
    ${hint?'<p>'+hint+'</p>':''}
    ${siege?.occupation?defenseOrders(f,siege.occupation):''}
    ${enemyFiles(f,true)}
    ${l.companies.map(c=>colours(f,l,c,drills[c.drill],!!opening||!!rival?.offensive?.trial&&rival.offensive.phase==='ready')).join('')}
    <div class="company-key">${say('All troops → Choose a company　 0 · Select all','全军 → 选择战团　 0 · 全选')}<br>
      ${say('White stitches mark new captains. Gold studs mark victories.', '白线纪念传旗，金钉铭记胜利。')}
      ${campaign&&l.companies.length<4?'<p>'+musterHint(l)+'</p>':''}</div>
  </div>`
}
