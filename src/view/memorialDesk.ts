import { dayNumber } from '../game/campaignTime'
import { MEMORIAL_REACH, memorialId, memorialSite, townMemorials, type TownMemorial } from '../game/memorial'
import { dist2,type Frame } from '../game/model'
import { say,t } from '../i18n'
import { miniFigure } from './basinArt'
import { companyHue,companyName } from './companyIdentity'
import type { FieldAction } from './fieldActions'
import { townName } from './frontierText'
import { memorialPortrait } from './memorialArt'
import { battlePlace,honored,memoryLine } from './memorialText'
import { roleName } from './settlementText'
import './memorialDesk.css'

function letter(m:TownMemorial){
  const captain=m.fallen.find(r=>r.captain)
  if(!captain||!m.successor)return ''
  const words=m.victory==='capture'?
    say('“We took the square. I kept looking over my shoulder for '+captain.name+' to tell me what to do next.”',
      '“广场拿下了。我还一次次回头，等着 '+captain.name+' 给我下一道命令。”'):
    say('“When I picked up the standard, I could still hear '+captain.name+' calling us into line.”',
      '“我拾起军旗时，耳边仿佛还能听见 '+captain.name+' 在喊我们列队。”')
  return `<p class="memory-note">${words} <b>— ${m.successor}</b></p>`
}

export class MemorialDesk {
  private records:TownMemorial[]
  private page=0
  private row=0
  constructor(private menu:HTMLElement,private f:Frame,home:number,private finish:(action?:FieldAction)=>void){
    this.records=townMemorials(f.basin!.journey!.standard,home)
    this.show()
  }
  refresh(f:Frame){
    if(!f.partner)return
    const m=this.records[this.page],h=f.heroes[0]
    const town=f.basin!.frontier!.towns[m.home]
    if(!h.hp||h.back||town.owner!==0||dist2(h,memorialSite(town))>MEMORIAL_REACH**2)return this.finish()
    const records=townMemorials(f.basin!.journey!.standard,m.home)
    const page=records.findIndex(q=>memorialId(q)===memorialId(m))
    if(page<0)return this.finish()
    this.f=f
    const current=records[page]
    const redraw=page!==this.page||records.length!==this.records.length||current.visited!==m.visited||
      current.fallen.length!==m.fallen.length||current.honored!==m.honored
    this.page=page
    this.records=records
    if(redraw)this.show(m.fallen[this.row]?.serial)
  }
  private show(selected?:number){
    const m=this.records[this.page]
    if(!m)return this.finish()
    const home=townName(this.f.basin!.frontier!.towns[m.home]),w=m.witness
    const location=battlePlace(this.f,m),name=companyName(m.color)
    const offering=honored(m)
    const visit=m.visited!==undefined
    const witness=w?w.name+' · '+roleName(w.craft):home
    const n=m.fallen.length
    this.menu.innerHTML=`<section class="memory-stone ui-sheet" style="--silk:${companyHue(m.color)}">
      <header><div><small>${home} · ${say('Day '+dayNumber(m.at),'第 '+dayNumber(m.at)+' 天')}</small>
      <h2 id="road-title">${say('In Their Memory','铭记英魂')}</h2></div>
      <button class="ui-button" data-road="close">${say('Leave','离开')}<kbd class="ui-key">Esc</kbd></button></header>
      <div class="memory-main">
        <div class="memory-witness">
          <img class="memory-portrait" src="${memorialPortrait(m.color,visit)}" alt="">
          <strong>${witness}</strong><p>${memoryLine(this.f,m)}</p>${letter(m)}
        </div>
        <div class="memory-tablet ui-card">
          <h3>${name} · ${location}</h3>
          <div class="memory-count">${say(n+' fallen · '+m.survivors+(m.survivors===1?' soldier survived':' soldiers survived'),n+' 人阵亡 · '+m.survivors+' 名战士幸存')}</div>
          <div class="memory-names">${m.fallen.map((r,i)=>`<button class="ui-button" data-name="${i}" type="button">
            ${miniFigure(r.role,0,false,this.f.basin!.teams[0].era)}
            <span>${r.name}<small>${r.captain?say('Captain','队长'):t(r.role)}</small></span>
            ${offering===r?'<b>✿</b>':''}</button>`).join('')}</div>
          ${visit?'<div class="memory-flowers" role="status">'+(this.f.partner?
            offering?say('Flowers for '+offering.name+'.','献给 '+offering.name+' 的花。'):say('Flowers rest here.','碑前已有鲜花。'):
            offering?say('You left flowers for '+offering.name+'.','你为 '+offering.name+' 献了花。'):say('You left flowers here.','你在这里献了花。'))+'</div>':''}
        </div>
      </div>
      <footer>${this.records.length>1?`<div class="memory-pages"><button data-turn="-1" aria-label="${say('Previous memorial','上一座纪念碑')}">‹</button> ${this.page+1} / ${this.records.length} <button data-turn="1" aria-label="${say('Next memorial','下一座纪念碑')}">›</button></div>`:''}
        <span>${visit?say('The town keeps their names.','他们的名字将长留于此。'):say('Choose one name · ← ↑ ↓ →','选择一位战友 · ← ↑ ↓ →')}</span>
        <button class="ui-button primary" data-road="confirm"></button></footer>
    </section>`
    this.select(offering?m.fallen.indexOf(offering):Math.max(0,m.fallen.findIndex(r=>r.serial===selected)))
  }
  private select(i:number){
    const m=this.records[this.page]
    this.row=(i+m.fallen.length)%m.fallen.length
    this.menu.querySelectorAll<HTMLButtonElement>('[data-name]').forEach((el,k)=>{
      el.setAttribute('aria-pressed',String(k===this.row))
      if(k===this.row)el.scrollIntoView({block:'nearest'})
    })
    const name=m.fallen[this.row].name
    this.menu.querySelector('[data-road=confirm]')!.innerHTML='<kbd class="ui-key">F</kbd>'+(m.visited!==undefined?say('Leave','离开'):
      say('Lay flowers for '+name,'为 '+name+' 献花'))
  }
  private turn(dir:number){
    this.page=(this.page+dir+this.records.length)%this.records.length
    this.show()
  }
  private offer(){
    const m=this.records[this.page]
    if(m.visited!==undefined||!m.fallen[this.row])return this.finish()
    this.finish({id:'remember',label:'',message:{type:'remember',round:this.f.round,id:memorialId(m),serial:m.fallen[this.row].serial}})
  }
  click(button:HTMLButtonElement){
    if(button.dataset.road==='confirm')this.offer()
    else if(button.dataset.name!==undefined)this.select(Number(button.dataset.name))
    else if(button.dataset.turn)this.turn(Number(button.dataset.turn))
  }
  key(code:string){
    if(['Enter','NumpadEnter','KeyF'].includes(code))this.offer()
    if(code==='PageUp'||code==='PageDown')this.turn(code==='PageUp'?-1:1)
    const step=this.records[this.page].fallen.length>2?2:1
    if(code==='ArrowDown'||code==='ArrowUp')this.select(this.row+(code==='ArrowDown'?step:-step))
    if(code==='ArrowLeft'||code==='ArrowRight'||code==='Tab')this.select(this.row+(code==='ArrowLeft'?-1:1))
  }
}
