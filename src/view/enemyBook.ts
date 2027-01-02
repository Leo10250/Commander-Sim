import type { EnemyReport, EnemySighting } from '../game/enemyCompanies'
import type { Frame, Vec } from '../game/model'
import { dist2 } from '../game/model'
import { visibility } from '../game/vision'
import { say } from '../i18n'
import { enemyBadge,enemyName } from './enemyHeraldry'
import { postName } from './reinforcementText'
import type { Notice } from './roadReports'

export function enemyNotice(f:Frame,e:EnemyReport):Notice{
  const unit=enemyName(e.color),art=enemyBadge(e.color)
  const place=e.town<0?say('In the field','野外'):postName(f,e.town)
  const captain=e.name??say('Unknown captain','队长未知')
  switch(e.event){
    case 'sighted':return {art,title:unit,detail:say('Captain ','队长 ')+captain,extra:say('Remember this banner · P → Rival','记住这面战旗 · P → 敌情')}
    case 'recognized':return {art,title:say(captain+' has returned','再次遇见 '+captain),detail:unit+' · '+say('The same captain still leads them','仍由上次见到的队长领军')}
    case 'slain':return {art,tone:'danger',title:say('The '+unit+' killed '+e.victim,unit+' 击杀了 '+e.victim),
      detail:place+' · '+captain,extra:say('Remember this banner · P → Rival','记住这面战旗 · P → 敌情')}
    case 'inherited':return {art,title:say(captain+' took the banner',captain+' 接过战旗'),detail:unit+' · '+e.previous+' → '+captain}
    case 'returned':return {art,tone:'danger',title:say('The '+unit+' are back',unit+' 卷土重来'),
      detail:say(captain+' leads the company that killed '+e.victim,captain+' 正率领杀死 '+e.victim+' 的战团')}
    case 'won':return {art,title:say('The '+unit+' prevailed',unit+' 获胜'),detail:place}
    case 'lost':return {art,title:say('The '+unit+' were beaten',unit+' 战败'),detail:place}
  }
}

const veterans=(c:EnemySighting)=>say(c.veterans+(c.veterans===1?' veteran recognized':' veterans recognized'),'认出 '+c.veterans+' 名老兵')
const doctrine=(color:number)=>[
  say('Town watch · Regroup outside the flag before a counterattack.','城镇守军 · 反攻前会在城外重整队形。'),
  say('Field army · Frontier patrols and royal invasions.','野战军 · 争夺边境，也随敌王出征。'),
  say('Road escort · Guard the iron wagons.','道路护卫 · 保护运铁车队。')
][color]

export function enemyFiles(f:Frame,linked=false){
  const files=f.basin?.journey?.conquest?.rival?.companies
  if(!files?.length)return ''
  return files.filter(c=>!linked||c.feud).map(c=>{
    const latest=c.captain?.name??say('Unknown captain','队长未知')
    const place=c.home!==undefined?postName(f,c.home):say('Home unknown','驻地未知')
    const count=c.losses?say(c.losses+' confirmed losses','确认损失 '+c.losses+' 人'):''
    const chain=c.history.filter(e=>e.event==='inherited'||e.event==='sighted').map(e=>e.name).join(' → ')
    const lost=c.feud?.victim
    const detail=lost?say('Killed '+lost+' at ','击杀 '+lost+' · ')+(c.feud!.town<0?say('the front','前线'):postName(f,c.feud!.town)):doctrine(c.color)
    const caption=c.visible.some(m=>m.captain)?say('In sight','视野内'):say('Last seen','上次目击')
    return `<article class="enemy-file">
      <div>${enemyBadge(c.color)}<strong>${enemyName(c.color)}</strong><span>${place}</span></div>
      <p>${detail}${c.veterans?' · '+veterans(c):''}</p>
      <div>${chain||latest}<span>${caption}</span></div>
      <details data-entry="enemy/${c.color}"><summary>${say('Scout reports','侦察记录')} · ${c.history.length}</summary>
        ${lost?'<p>'+doctrine(c.color)+'</p>':''}
        ${c.lieutenant?'<p>'+say('Lieutenant ','副队长 ')+c.lieutenant.name+'</p>':''}
        ${count?'<p>'+count+'</p>':''}
        ${[...c.history].reverse().map(e=>{
          const n=enemyNotice(f,e)
          return '<p>'+n.title+' · '+n.detail+'</p>'
        }).join('')}
      </details>
    </article>`
  }).join('')
}

// A short recognition cue stays on screen through a fast handoff.
// Remembered facts may linger, but the camera never follows a hidden foe.
export function enemyRibbon(f:Frame,point:Vec,color?:number){
  const v=f.basin?.journey?.conquest?.rival
  if(!v?.companies?.length)return ''
  for(const c of v.companies){
    const near=c.visible.some(m=>{
      const u=f.armies[1][m.slot]
      return u?.hp&&dist2(point,u)<560**2&&visibility(f,0,u)===2
    })
    const feud=c.feud?.color===color?c.feud:undefined
    const home=feud&&feud.town>=0&&f.basin!.frontier!.towns[feud.town]
    const here=home&&dist2(point,home)<600**2
    const returning=feud&&c.returned&&f.tick-c.returned<16*60
    const incident=feud&&f.tick-feud.at<15*60
    if(!near&&!(here&&(returning||incident)))continue
    let title=enemyName(c.color),line=c.captain?.name??say('Enemy standard','敌军战旗')
    if(returning){
      const leader=c.history.findLast(e=>e.event==='returned')?.name??line
      title+=say(' return',' 归来')
      line=say(leader+' leads '+feud.victim+'’s killers',leader+' 率领杀死 '+feud.victim+' 的战团')
      if(c.veterans>0&&f.tick-c.returned!>4*60){
        const handoff=c.captain&&c.captain.name!==leader
        if(handoff)title=enemyName(c.color)+' · '+leader+' → '+c.captain!.name
        line=handoff?veterans(c):leader+' · '+veterans(c)
      }
    }else if(incident){
      if(c.previous&&f.tick-feud.at>=5*60)line=c.previous+' → '+c.captain?.name+say(' · Banner passed',' · 战旗传承')
      else line=say('Killed '+feud.victim+' at ','击杀 '+feud.victim+' · ')+(home?postName(f,feud.town):say('the front','前线'))
    }else if(c.captain)line=say('Captain ','队长 ')+line
    return enemyBadge(c.color)+'<div><b>'+title+'</b><span>'+line+'</span></div>'
  }
  return ''
}
