import type { Frame } from '../game/model'
import { victoryText } from './conquestText'
import { crown } from './icons'
import { discontinuity } from './rewardChanges'
import './victoryBanner.css'

// A saved kingdom and a rejoining player both start on a snapshot. Only
// animate a live change of government, never the first snapshot of peace.
export class VictoryBanner {
  private banner=document.createElement('div')
  private previous?:Frame
  private remaining=0

  constructor(private hud:HTMLElement) {
    this.banner.id='victory-banner'
    this.banner.hidden=true
    this.banner.setAttribute('role','status')
    this.banner.setAttribute('aria-atomic','true')
    hud.append(this.banner)
  }

  get active(){return this.remaining>0}

  update(f:Frame) {
    const prev=this.previous
    if(prev===f)return
    this.previous=f
    const j=f.basin?.journey
    if(!prev?.basin?.journey||discontinuity(prev,f)||j?.peaceAt===undefined||f.outcome!==null){
      if(this.active)this.clear()
      return
    }
    if(prev.basin.journey.peaceAt===undefined&&j.peaceAt>=prev.tick){
      const {title,detail}=victoryText(f,j.reports?.find(e=>e.kind==='victory'))
      this.banner.innerHTML=`<div aria-hidden="true">${crown}${'<i></i>'.repeat(10)}</div>
        <div><strong></strong><span></span></div>`
      this.banner.querySelector('strong')!.textContent=title
      this.banner.querySelector('span')!.textContent=detail
      this.remaining=270
    }
    if(!this.active)return
    // Co-op keeps running under dialogs. Give the player the same time to
    // read the result on returning to the field as after a solo victory.
    const covered=document.hidden||this.hud.inert||!!j.pass?.expedition||
      this.hud.matches('.directing,.conversing,.reading,.reading-now,.constructing,.studying,.mapping,.watching,[data-planning]')||
      !!document.querySelector('#fall-notice:not([hidden]),#road-note.urgent:not([hidden])')
    if(!covered&&this.hud.classList.contains('celebrating'))this.remaining-=f.tick-prev.tick
    if(this.remaining<=0)return this.clear()
    this.hud.classList.toggle('celebrating',!covered)
    if(!covered)this.banner.hidden=false
    this.banner.toggleAttribute('data-out',this.remaining<18)
  }

  private clear(){
    this.remaining=0
    this.banner.hidden=true
    this.banner.replaceChildren()
    this.hud.classList.remove('celebrating')
  }
}
