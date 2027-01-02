import type { Deed, Drill, LegionView } from '../game/legion'
import { dist2, type Frame } from '../game/model'
import { say } from './insight'
import { townName } from './frontierText'
import { sprite } from './basinArt'
import { canvas, oval, rect, random } from './art'
import { crest, standard, standardSeat } from './legionArt'
import { companyCloth, soldierDye } from './companyArt'
import { initiativeNotice } from './initiativeText'
import { roadFeed } from './roadReports'
import { companyBook } from './companyBook'

const drills=()=>({
  iron:[say('Iron Hedge','铁枪林'),say('Braced pikes sweep through charging ranks.','枪兵在盾后横扫，截断敌人的冲锋。')],
  root:[say('Green Passage','绿荫之路'),say('Healers shield the retreat while archers cover it.','撤退时医师掩护伤兵，弓手齐射断后。')],
  sky:[say('Sky Hunters','猎龙阵'),say('Archers intercept a second dive before the next volley.','齐射间隙，弓手仍可拦截俯冲的飞龙。')],
  mountain:[say('Stone Roots','磐石阵'),say('Close ranks around a shield to withstand a giant’s impact.','在盾兵身旁结阵，抵御巨兽的践踏。')],
  oath:[say('Last Stand','背水之誓'),say('A captain facing death can rally the guard once.','队长濒死时可激励近卫，背水一战。')]
})
const title=(l:LegionView)=>[
  say('The Iron Guard','铁卫军团'),say('The Green Watch','绿荫卫队'),
  say('The Mountain Guard','山岳卫队'),say('The Star Hunters','猎星军团')
][l.color]
const call=(d:Drill)=>({
  iron:say('Guard the charge','护卫冲锋'),sky:say('Rain arrows','召唤箭雨'),
  mountain:say('Shake the ground','震地'),root:say('Shelter the wounded','庇护伤兵'),oath:say('Last stand','背水一战')
})[d]
export function legionNews(f:Frame){
  const j=f.basin?.journey,l=j?.standard
  if(j?.carryingPartnerStandard&&j.partnerLegion&&!j.realms)return [
    say('You carry your co-ruler’s banner','你正扛着队友的军旗'),
    say('Find one of their soldiers to raise it','靠近队友的士兵传下军旗')]
  if(!l)return
  const latest=l.story.at(-1)
  if(latest?.kind==='stolen'&&f.tick-latest.at<300&&!l.carried&&!j?.partnerStandard)
    return [latest.name+say(' now fights for the dead',' 已在黑旗下复生'),
      l.fallen?say('P · Find the fallen banner','P · 寻找遗落的军旗'):say('P · Legion record','P · 查看军团战史')]
  if(l.fallen){
    if(j?.partnerStandard)return [title(l),say('Your partner carries the banner','队友正扛着军旗')]
    const v=f.basin?.journey?.conquest?.rival
    if(v?.siege?.active?.handoff!==undefined||v?.raid?.handoff!==undefined)return
    if(l.carried)return [say('You carry the banner','你正扛着军旗'),say('Find a soldier to raise it','靠近一名士兵传下军旗')]
    if(dist2(l.fallen,f.heroes[0])<540**2)
      return [l.name+say(' fell',' 阵亡'),say('Run to the fallen banner','上前拾起军旗')]
    if(f.tick-l.fallen.at<390)return [title(l),say('P · Find the fallen banner','P · 寻找遗落的军旗')]
    return
  }
  const e=l.story.findLast(s=>(s.kind==='rise'||s.kind==='heir')&&f.tick-s.at<180)??l.story.at(-1)
  if(!e || f.tick-e.at>235)return
  if(e.kind==='heir'&&e.mentor)return
  if(e.kind==='heir' && (l.sounded??-1)<e.at && f.basin!.teams[0].horn>=100 && !f.heroes[0].horn)
    return [e.name+say(' took the banner',' 接过军旗'),say('R · Call the fallen','R · 召唤英魂')]
  if(e.kind==='heir')return [title(l),e.name+say(' carries the banner',' 举起军旗')]
  if(e.kind==='last')return [e.name+say(' holds the line',' 死守战线'),say('Protect your captain!','保护队长！')]
  if(e.kind==='teach')return [townName(f.basin!.frontier!.towns[e.town!]),say('Recruits learn your drills','新兵继承了军团战法')]
  if(e.kind==='learn')return [drills()[e.drill!][0],say('P · New legion drill','P · 习得军团战法')]
  if(e.kind==='rise')return [e.name+say(' raised the banner',' 升起军旗'),f.basin!.teams[0].horn>=100?'R · '+call(l.first):say('P · Read the legion record','P · 查看军团战史')]
}

function companyScene(f:Frame,l:LegionView){
  const g=canvas(296,77),rand=random(46),night=l.previous.length>0
  const sky=g.createLinearGradient(0,0,0,66)
  sky.addColorStop(0,night?'#101733':'#7a4263')
  sky.addColorStop(.75,night?'#684577':'#ff9a64')
  sky.addColorStop(1,night?'#fa926a':'#ffe6a5')
  g.fillStyle=sky;g.fillRect(0,0,296,77)
  for(let i=0;i<44;i++)rect(g,'#ffe5b2',rand()*296,rand()*52,i%6?1:14,1)
  oval(g,'#ffecab40',205,38,31,31)
  oval(g,'#fff1c1',205,38,22,22)
  for(let k=0;k<3;k++)for(let x=0;x<296;x++){
    const y=44+k*10+Math.cos(x*.044+k)*8+Math.sin(x*.143+k)*4+rand()*3
    rect(g,['#764565','#442d55','#201b38'][k],x,y,1,77-y)
  }
  for(let i=0;i<27;i++){
    const x=i*11+rand()*3,h=7+rand()*20
    rect(g,'#191731',x,66-h,1,h)
    rect(g,'#191731',x-1,68-h,3,4)
    rect(g,'#e4b588',x,65-h,1,2)
  }
  rect(g,'#11192c',0,68,296,9)
  const people=l.members.filter(s=>s!==l.captain && f.armies[0][s]?.hp).slice(0,8)
  function draw(slot:number,x:number,y:number,scale:number){
    const unit=f.armies[0][slot]
    if(!unit)return
    g.save();g.translate(x,y);g.scale(scale,scale)
    const dye=soldierDye(f,0,slot)
    g.palette=dye===undefined?undefined:companyCloth[dye]
    sprite(g,unit.kind??'shield',0,'idle',false,false,0)
    g.palette=undefined
    g.restore()
  }
  people.forEach((s,i)=>draw(s,i%2?182+Math.floor(i/2)*31:92-Math.floor(i/2)*27,i%3?69:74,1.12))
  if(l.captain>=0)draw(l.captain,138,76,1.68)
  g.save();g.translate(120,71)
  if(l.fallen)g.rotate(-.55)
  standard(g,l,7,1,!!l.fallen,standardSeat(f,l))
  g.restore()
  return g.canvas.toDataURL()
}
const icon=(d:Drill)=>'<svg viewBox="0 0 13 11" shape-rendering="crispEdges" aria-hidden="true">'+
  crest[d].map((row,y)=>row.split('').map((c,x)=>c==='.'?'':'<rect x="'+x+'" y="'+y+'" width="1" height="1" fill="'+(c==='w'?'#fff8ce':c==='y'?'currentColor':'#ffbe4e')+'"/>').join('')).join('')+'</svg>'

export const bannerDeed=(cause:Deed)=>({
    line:say('held the line under fire','迎击强敌，稳住战线'),
    impale:say('broke a charge','击退冲锋'),block:say('caught the blows on a shield','举盾迎击'),
    rush:say('led the countercharge','率部反冲锋'),sky:say('struck a diving dragon','击中俯冲的飞龙'),
    giant:say('stood against a giant','迎战巨兽'),rescue:say('carried a soldier to safety','从战场救回伤兵')
})[cause]

export function firstStandard(f:Frame){
  const j=f.basin!.journey!
  const posts=j.banners?.posts.filter(p=>p.watchOfficer)??[]
  return `<div class="company-book"><div class="company-caption">${say('The first standard','第一面军旗')}</div>
    <p>${say('Keep a pair of ground soldiers together. If both fight under fire, one can raise the banner. A rescue or a shield stand can also earn it.',
      '让两名普通地面士兵并肩作战。两人都在受击时出手，就有人能举起军旗。救回伤兵或举盾迎击也能立功。')}</p>
    <p>${say('Once crowned, gather six soldiers including the captain and a second proven fighter. They can form a company at home or in the field.',
      '立国后，队长、另一名有实战资历的士兵和四名战友可在驻地或野外组建战团。')}</p>
    ${posts.map(p=>'<p>'+townName(f.basin!.frontier!.towns[p.town])+' · '+p.watchOfficer!.name+say(' leads the watch',' 率军守备')+'</p>').join('')}
  </div>`
}

export function chronicle(f:Frame,l:LegionView,peer=false,pinned?:string){
  const towns=f.basin!.frontier!.towns
  const lore=drills()
  const master=l.fallen?l.name+say(' fell',' 阵亡'):say('Captain ','队长 ')+l.name
  const hand=l.fallen&&f.basin!.journey?.partnerStandard?say('Your co-ruler carries your banner. Bring a survivor to them.','队友扛着你的军旗。带一名幸存者到队友身边接旗。'):
    l.fallen?say('Recover the banner. A nearby survivor can inherit it.','拾起军旗，交给幸存的战友。'):
    l.previous.length?say('Sound the horn beside the banner to summon the fallen.','在军旗旁吹响号角，召唤英魂。'):
    say('Bring the captain home in peacetime to teach the next recruits.','带队长回到安全的城镇，向新兵传授战法。')
  const story=l.story.map(e=>{
    switch(e.kind){
      case 'rise':return e.name+' '+bannerDeed(l.cause)+say(' and raised the banner.','，升起军旗。')
      case 'fall':return e.name+say(' fell in battle.',' 战死沙场。')
      case 'stolen':return e.name+say(' returned under the black standard.',' 在黑旗下复生。')
      case 'returned':return e.name+say(' answered the call and rides with us again.',' 响应召唤，再次与我们并肩作战。')
      case 'released':return e.name+say(' was laid to rest.',' 得以安息。')
      case 'heir':{
        if(!e.mentor)return e.name+say(' took up the fallen banner.',' 接过了军旗。')
        const place=e.town===undefined?say('On the road','商道'):townName(towns[e.town])
        const choice=e.decision==='withdraw'?say('led the retreat','率部撤退'):
          e.decision==='regroup'?say('regrouped the survivors','重整了队形'):say('pressed the attack','继续进攻')
        return place+' · '+say(e.name+' took up '+e.mentor+'’s banner and '+choice+'.',e.name+' 接过 '+e.mentor+' 的军旗，'+choice+'。')
      }
      case 'last':return e.name+say(' rallied the guard at death’s door.',' 濒死之际重振队伍。')
      case 'teach':return e.name+say(' taught the guard at ',' 传授战法于')+townName(towns[e.town!])
      case 'learn':return say('Learned ','习得')+lore[e.drill!][0]
    }
  }).filter(Boolean).reverse()
  const v=peer?undefined:f.basin!.journey?.pass?.vigil
  if(v?.ended!==undefined&&v.sent){
    const deed=v.keeper?say(v.name+' earned the title Keeper of the Pass, defending Frosthaven’s trade without you.',
      v.name+' 独自率军守住霜港商道，获封「守隘者」。'):
      v.fallen?say(v.name+' fell on the Frosthaven road.',v.name+' 在霜港商道上阵亡。'):
      v.phase==='lost'?say(v.name+' led the watch when the road fell.',v.name+' 领兵迎战，商道失守。'):
      say(v.name+' led the watch on the Frosthaven road.',v.name+' 率军守卫霜港商道。')
    story.unshift(deed+say(' '+v.left+' of '+v.sent+' survived.',' 出战 '+v.sent+' 人，生还 '+v.left+' 人。'))
  }
  const rival=peer?undefined:f.basin!.journey?.conquest?.rival
  const deputy=l.lieutenant
  const rank=deputy&&!l.fallen?say('Lieutenant '+deputy.name+' · Next in command','副队长 '+deputy.name+' · 下一任指挥官'):''
  const heir=rival?.siege?.active??rival?.raid
  const raids=rival?.raidHistory
  if(raids)story.unshift(say(`${raids.name} · Road raids · ${raids.victories} independent victories, ${raids.iron} iron seized, ${raids.losses} fallen. Enemy drafts lost ${raids.denied} knights.`,
    `${raids.name} · 商道伏击 · 独立获胜 ${raids.victories} 次，缴获 ${raids.iron} 铁料，阵亡 ${raids.losses} 人。敌军少征 ${raids.denied} 名骑士。`))
  const relief=rival?.initiative?.history.filter(e=>!e.side&&
    ['held','lost','withdraw','recalled','overridden','wounded','fallen'].includes(e.event)).reverse()
  if(relief?.length)story.unshift(...relief.map(e=>{
    const n=initiativeNotice(f,e,roadFeed.consequence(e))
    return [n.title,n.detail,n.extra].filter(Boolean).join(' · ')
  }))
  return `${companyBook(f,l,lore,peer,pinned)}<img src="${companyScene(f,l)}" alt=""><div class="roll">
    <strong>${l.companies?.length?say('Legion drills','全军战法'):title(l)}</strong><b>${master} · ${l.members.length} ${say('sworn','名近卫')}</b>
    ${rank?'<p><b>'+rank+'</b></p>':''}
    ${peer?'<p class="cry">'+say('Co-ruler’s horn · ','共治者号角 · ')+call(l.first)+'</p>':
      '<p>'+(heir?.handoff!==undefined?say(heir.lieutenant?.name+' is trying to recover the banner.',heir.lieutenant?.name+' 正试图拾起军旗。'):hand)+'</p>'+
      '<p class="cry"><kbd>R</kbd> '+call(l.first)+' · '+say('Full horn near the captain','号角充满后在队长身边使用')+'</p>'}
    ${l.drills.map(d=>`<div class="stitch" data-drill="${d}">${icon(d)}<div><b>${lore[d][0]}</b><br>${lore[d][1]}</div></div>`).join('')}
    <h4>${say('Legion history','军团战史')}</h4>
    ${story.map(s=>'<p>◆　'+s+'</p>').join('')}
  </div>`
}
