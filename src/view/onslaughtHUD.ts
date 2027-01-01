import type { BattleSwitch } from '../game/onslaught'
import type { Frame } from '../game/model'
import { flight } from '../game/skirmish'
import { say } from '../i18n'
import './onslaughtHUD.css'

export function updateOnslaught(hud:HTMLElement,f:Frame,toggle:(action:BattleSwitch)=>void){
  const v=f.basin!,state=v.onslaught!
  let panel=hud.querySelector<HTMLElement>('#onslaught')
  if(!panel){
    panel=document.createElement('section')
    panel.id='onslaught'
    panel.className='ui-card'
    panel.innerHTML=`<header><b></b><em></em></header>
      <div><strong></strong><strong></strong><strong></strong></div>
      <nav><button class="ui-button" data-key="auto"></button><button class="ui-button" data-key="simple"></button><button class="ui-button" data-key="full"></button></nav>
      <footer><button class="ui-button" data-key="swap"></button><button class="ui-button" data-key="slow"></button><button class="ui-button" data-key="frozen"></button></footer>`
    panel.onpointerdown=e=>e.stopPropagation()
    panel.onclick=e=>{
      const button=(e.target as Element).closest('button')
      if(!button)return
      button.blur()
      toggle(button.dataset.key as BattleSwitch)
    }
    hud.querySelector('#road-hud')!.append(panel)
  }
  let red=0,blue=0,wards=Number(v.teams[0].ward>0)
  const under=state.threats??0
  for(const z of v.zones){
    if(flight(z.kind))continue
    if(z.kind==='ward'){
      if(!z.owner)wards++
    }else if(!z.owner)blue++
    else red++
  }
  const key=[red,blue,wards,under,...f.count,state.slow,state.mode,state.focus,state.frozen,say('en','zh')].join()
  if(panel.dataset.key===key)return
  panel.dataset.key=key
  panel.querySelector('b')!.textContent=f.count[0]+' vs '+f.count[1]
  panel.querySelector('em')!.textContent=under?say(under+(under===1?' threat':' threats'),under+' 处威胁'):say('Clear','暂无威胁')
  panel.dataset.danger=String(!!under)
  panel.dataset.focus=String(state.focus)
  const stats=panel.querySelectorAll('strong')
  stats[0].textContent=red+say(' hostile',' 敌袭')
  stats[1].textContent=blue+say(' allied',' 友军')
  stats[2].textContent=wards+say(wards===1?' ward':' wards',' 结界')
  const [auto,simple,full,swap,slow,freeze]=panel.querySelectorAll('button')
  auto.textContent=say('Auto Focus','自动聚焦')
  auto.title=say('Focus when two or more attacks cover you','两处及以上攻击重叠时自动聚焦')
  simple.textContent=say('Simple','简洁')
  simple.title=say('Solid enemy edges, dashed allied edges','敌方实线，友军虚线')
  full.textContent=say('Full','完整')
  full.title=say('Original effects without dodge guidance','原版特效，无翻滚落点提示')
  for(const button of [auto,simple,full])button.setAttribute('aria-pressed',String(state.mode===button.dataset.key))
  swap.textContent='[ '+say('Swap','切换')
  swap.title=say('Compare Auto Focus and Simple','切换自动聚焦和简洁模式')
  slow.textContent='] ¼×'
  slow.title=say('Toggle quarter speed','切换四分之一速度')
  slow.setAttribute('aria-pressed',String(state.slow))
  freeze.textContent='\\ '+(state.frozen?say('Resume','继续'):say('Freeze','暂停'))
  freeze.setAttribute('aria-pressed',String(state.frozen))
}
