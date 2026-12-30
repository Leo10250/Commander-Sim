import {say} from '../i18n'
import {dist2,type Frame} from '../game/model'
import type {Watch,DispatchNote} from '../game/patrol'
import {winch} from '../game/crossing'
import {visibility} from '../game/vision'
import {panorama} from './roadTrials'
import {bellHint} from './bellText'

export const watchSeal=`<svg class="story-seal" aria-hidden="true" viewBox="0 0 24 24" shape-rendering="crispEdges">
  <path fill="#ffd577" d="M2 1H22V15H20V18H18V20H15V22H13V23H11V22H9V20H6V18H4V15H2Z"/>
  <path fill="#17676c" d="M4 3H20V14H18V17H16V18H14V20H10V18H8V17H6V14H4Z"/>
  <path fill="#142f49" d="M12 3H20V14H18V17H16V18H14V20H12Z"/>
  <path fill="#ffcf70" d="M6 5H11V6H14V8H16V11H17V16H15V12H14V9H12V8H10V7H6Z"/>
  <path fill="#fff1ba" d="M7 14H9V12H11V10H13V8H15V6H18V9H16V10H14V12H12V14H10V16H7Z"/>
</svg>`

function status(w:Watch){
  if(w.ended!==undefined)return w.duty==='lost'?say('Watch lost','守卫队覆灭'):say('Relieved','已撤防')
  if(w.wounded)return say('Holding without Mara','余部坚守')
  if(w.duty==='escort')return say('Covering the wagon','护送马车')
  if(w.duty==='answer')return say('Riding to the stranded wagon','驰援受困的马车')
  if(w.duty==='chase')return say('Pursuing the thief','追击盗贼')
  if(w.duty==='recover')return say('Retrieving cargo','拾回货物')
  if(w.duty==='carry')return say('Returning the chest','送回宝箱')
  if(w.duty==='march')return say('Riding to the bridge','前往渡口')
  return say('Holding the bridge','守卫渡口')
}

// Read the scene only on the rider's return. A remote camera, remembered
// terrain or a new offer from a recovered captain can't stand in for it.
function homecoming(w:Watch){
  const lost=w.duty==='lost',relieved=w.duty==='relieved'
  const company=lost?say('Watch lost','守卫队覆灭')+' 0/'+w.start:relieved?say('Watch relieved','已撤防'):
    w.men+'/'+w.start+say(' on watch',' 人值守')
  const people=w.families?say(w.families+' sheltered',w.families+' 人获救'):
    w.raided?say(w.raided+' lost in the raid',w.raided+' 人遭劫失踪'):undefined
  const cargo=w.conclusion==='recovered'?say('Chest returned','宝箱送回马车'):
    w.conclusion==='saved'?say('Cargo protected','货物完好过桥'):
    w.conclusion==='escaped'?say('Thief escaped','盗贼逃脱'):
    w.notes.some(n=>n.kind==='quiver')?say('Quiver returned','箭袋已送回'):undefined
  const road=w.visits?say(w.visits+(w.visits===1?' caravan crossed':' caravans crossed'),w.visits+' 辆商车通过'):
    w.safe!==undefined?say('Road reopened','道路已畅通'):undefined
  const captain=w.returned?say('Mara rejoined you','玛拉已归队'):w.wounded?say('Mara wounded','玛拉负伤'):undefined
  const choice=w.escortedAt!==undefined&&w.pursuedAt!==undefined?
    w.escortedAt<w.pursuedAt?say('Escort, then pursuit','先护送，后追击'):say('Pursuit, then escort','先追击，后护送'):
    w.escortedAt!==undefined?say('Mara chose the families','玛拉选择护送平民'):
    w.pursuedAt!==undefined?say('Mara gave chase','玛拉出击追贼'):
    lost?say('Mara’s watch fell','玛拉的守卫队覆灭')+' · 0/'+w.start:
    w.duty==='hold'?say('Mara’s watch held','玛拉的队伍守住了渡口'):status(w)
  const aid=w.familyAid?say('Families sent help','获救平民驰援'):w.bellAt!==undefined?say('Bell House sent aid','钟楼驰援'):undefined
  const title=[choice,people??cargo??aid].filter(Boolean)
  const details=[lost&&w.pursuedAt===undefined&&w.escortedAt===undefined?undefined:company,
    captain,people?cargo:undefined,people&&w.familyAid?aid:road].filter(Boolean)
  return {lines:[title.join(' · '),details.join(' · ')||company],lost}
}

type Notice={lines:string[];send?:boolean;lost?:boolean}
export function watchHint(f:Frame):Notice|undefined{
  const v=f.basin!,j=v.journey!,p=j.posting,w=p?.watch,c=j.road?.cargo
  if(!p)return
  const lever=winch(f.heroes[0],v)
  if(lever&&j.road?.fuse)return
  if(c&&c.carrier===f.heroes[0].slot&&c.cart){
    const direction=c.cart.x>c.x?say('east','东'):say('west','西')
    return {lines:[say('You have the chest','你拿到了宝箱'),visibility(f,0,c.cart)?
      say('Return it to the wagon '+direction+' of you','把宝箱送回你'+direction+'边的马车'):
      say('Return it to the stranded wagon','把宝箱带回受困的马车')]}
  }
  const h=f.heroes[0]
  const site=h.hp&&!h.back&&p.sites?.find(s=>s.revisited!==undefined&&f.tick-s.revisited<540&&
    dist2(h,s)<440**2&&visibility(f,0,s)===2)
  if(site)return homecoming(site)
  const bell=bellHint(f)
  if(bell)return {lines:bell}
  if(p.offer){
    const key=p.trial||f.basin?.journey?.opening?'F':'Shift + F'
    const where=p.trial?say('King’s Crossing','王道桥'):lever?say('F   Bridge winch','F   桥梁绞盘'):say('Bridge watch','渡口守卫')
    return {send:true,lines:[say('Captain Mara','玛拉队长')+'  ·  '+where,
      key+say('   Send Mara + '+(p.offer.count-1)+' to guard the bridge','   派玛拉与 '+(p.offer.count-1)+' 名士兵守桥')]}
  }
  if(!w)return
  const latest=w.notes[0]
  if(f.tick-latest.at>360)return
  const title=latest.kind==='bell'?say('Help reached the watch','援兵已到达守卫队'):
    latest.kind==='trade'?say('Trade has returned','商队再次通行'):
    latest.kind==='arrive'?say('Sanctuary opened','庇护所已开放'):
    latest.kind==='witness'?say('Mara chose the civilians','玛拉选择保护平民'):
    latest.kind==='escaped'||latest.kind==='survivors'&&w.conclusion==='escaped'?say('The thief escaped','盗贼逃脱了'):
    latest.kind==='returned'?say('Mara returned','玛拉归队'):
    latest.kind==='wound'?say('Mara fell','玛拉负伤'):
    latest.kind==='peace'||latest.kind==='recovered'?w.conclusion==='recovered'?say('Cargo recovered','货物已追回'):say('The road is clear','道路已畅通'):
    say('Mara','玛拉')+'  ·  '+status(w)
  return {lines:[title,(p.trial&&f.tick-w.since<340?say('D   Ride east   ·   ','D   向东骑行   ·   '):'')+say('P   Mara’s report','P   玛拉的战报')]}
}

const words=(n:DispatchNote)=>say(n.en,n.zh)
const metric=(label:string,value:string)=>`<div><small>${label}</small><b>${value}</b></div>`
export function watchBook(f:Frame){
  const v=f.basin!,p=v.journey?.posting,w=p?.watch
  if(!w){
    if(!v.frontier?.fellowship?.some(c=>c.name==='Mara'&&c.rank===2))return ''
    return `<div class="watch-book watch-tip">${watchSeal}<div><b>${say('Captain Mara','玛拉队长')}</b><br>${
      say('At a bridge, press ','到达渡口后按 ')}<kbd>${p?.trial||v.journey?.opening?'F':'Shift + F'}</kbd> ${
      say('to send Mara with up to five free soldiers.','派玛拉带至多五名空闲的士兵守桥。')}</div></div>`
  }
  const has=(kind:DispatchNote['kind'])=>w.notes.find(n=>n.kind===kind)
  const chosen=has('witness')??has('escort')??has('chase')
  const last=has('returned')??has('lost')??has('relief')??has('wound')??has('arrive')??has('plunder')??has('trade')??has('recovered')??has('saved')??has('escaped')??w.notes[0]
  const line=[...new Set([chosen,has('arrive')??has('plunder'),last,has('survivors')])].filter((n):n is DispatchNote=>!!n).map(words).join(' ')
  const cargo=w.conclusion==='saved'?say('Intact','完好'):w.conclusion==='recovered'?say('Recovered','已追回'):
    w.conclusion==='escaped'?say('Stolen','被盗'):has('quiver')?say('Quiver back','箭袋已归还'):
    w.duty==='carry'?say('In transit','运送中'):w.duty==='recover'?say('Dropped','掉落'):
    has('chase')||has('witness')?say('Unconfirmed','下落不明'):'—'
  const road=w.visits?w.visits+say(w.visits===1?' cart':' carts',' 辆车通过'):w.safe!==undefined?say('Reopened','已畅通'):say('—','—')
  const chronicle=w.notes.slice().reverse().map(n=>{
    const s=Math.floor((n.at-w.since)/60)
    return `<li><time>+${Math.floor(s/60)}:${String(s%60).padStart(2,'0')}</time><span>${words(n)}</span></li>`
  }).join('')
  const scene=panorama(has('escort')?'away':has('chase')?'pursuit':'crossing')
  return `<div class="watch-book">
    <div class="watch-picture"><img src="${scene}" alt=""><div>${watchSeal}<b>${say('Mara’s watch','玛拉的守卫队')}</b></div></div>
    <div class="watch-head"><b>${status(w)}</b><small>${w.returned?say('Mara returned','玛拉归队'):w.wounded?say('Mara wounded','玛拉负伤'):p?.trial?say('King’s Crossing','王道桥'):say('Field report','战地报告')}</small></div>
    <p>${line}</p>
    <div class="watch-tally">
      ${metric(say('On watch','值守'),w.men+' / '+w.start)}
      ${metric(say('Sheltered','获救'),w.families?String(w.families):'—')}
      ${metric(say('Cargo','货物'),cargo)}
      ${metric(say('Trade','贸易'),road)}
    </div>
    <details><summary><kbd>D</kbd>${say('Read the dispatches','阅读战报')} · ${w.notes.length}</summary><ol>${chronicle}</ol></details>
  </div>`
}
