import type { Frame } from '../game/model'
import type { Control } from '../game/runner'
import type { SharedDecision } from '../game/sharedDecision'
import { say, zh } from '../i18n'
import { homeland, royalOrder } from './foundingText'
import { traditionName, townName } from './frontierText'
import { traditionSeal } from './kingdomStories'
import { localSeat } from './playerColors'
import { flagPreview } from './townFlags'
import './sharedDecision.css'

function resultText(result:NonNullable<SharedDecision['result']>){
  switch(result){
    case 'agreed':return say('Both rulers agreed','双方已同意')
    case 'declined':return say('Declined · no change','提议被拒绝，王国保持原状')
    case 'withdrawn':return say('Proposal withdrawn','提议已撤回')
    case 'changed':return say('Conditions changed. Return to the site and propose again.','条件已变。请回到原处重新提议。')
    case 'expired':return say('No answer. Propose again when ready.','未收到答复，准备好后可重新提议。')
  }
}

// Non-modal: a ruler fighting elsewhere keeps control. A click belongs to
// the exact proposal that created its button, even on a slow connection.
export class DecisionCard {
  private box=document.createElement('aside')
  private seen=''
  constructor(private root:HTMLElement,private send:(m:Control)=>void){
    this.box.id='co-rulers'
    this.box.className='ui-sheet'
    this.box.setAttribute('aria-live','polite')
  }
  update(f:Frame){
    const b=f.basin,d=b?.journey?.decision
    if(!f.partner||!b||!d||f.outcome!==null){
      this.box.remove()
      this.seen=''
      return
    }
    if(!this.box.isConnected)this.root.append(this.box)
    const mine=localSeat(f)===d.from
    const key=[f.round,d.id,d.result,mine,zh,!!f.heroes[0].hp&&!f.heroes[0].back].join('/')
    if(key!==this.seen){
      this.seen=key
      const founded=d.kind==='oath',kind=founded?d.oath:'graveKnight'
      const horn=royalOrder(kind)
      const heading=traditionName(kind)
      const title=d.result?resultText(d.result):mine?say('Awaiting your co-ruler','等待另一位统帅同意'):say('Your co-ruler proposes','共同执政者提议')
      const art=founded?`<img src="${flagPreview(d.flag,0,true)}" alt="${say('Shared flag','共同旗帜')}">`:traditionSeal('graveKnight')
      const costs=founded?townName(b.frontier!.towns[d.town])+' · '+homeland(kind):
        say('Both armies and your culture become undead permanently. Veterans keep their deeds. Summons use troop slots.',
          '双方军队与文化永久转为不死。保留战功，召唤占用兵额。')
      const wait=mine&&(founded||d.expect!=='throne')?say('Stay here while your co-ruler decides.','请留在原地等待答复。'):''
      const ready=f.heroes[0].hp&&!f.heroes[0].back
      this.box.innerHTML=`<header>${art}<div><small>${title}</small><strong>${heading}</strong></div><time aria-live="off"></time></header>
        ${d.result?'':`<div class="decision-terms"><p>${costs}</p><p><b>R · ${horn.name}</b> ${horn.effect}</p>
          <small>${wait||say('This changes the kingdom for both of you.','此决定将改变你们共同的王国。')}</small>
          </div><footer class="ui-group"><button class="ui-button" data-vote="no">${mine?say('Withdraw','撤回'):say('Decline','拒绝')}</button>
          ${mine?'':`<button class="ui-button primary" data-vote="yes" ${ready?'':'disabled'}>${ready?say('Agree','同意'):say('Recover first','等待复苏')}</button>`}</footer>`}`
      for(const btn of this.box.querySelectorAll<HTMLButtonElement>('button')){
        btn.onclick=()=>this.send({type:'vote',round:f.round,id:d.id,accept:btn.dataset.vote==='yes'})
      }
    }
    if(!d.result){
      const time=this.box.querySelector('time')!
      const left=Math.ceil((d.until-f.tick)/60)+'s'
      if(time.textContent!==left)time.textContent=left
    }
  }
}
