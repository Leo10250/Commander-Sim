import { clamp,dist2,TILT,type Frame,type Vec } from '../game/model'
import { say } from '../i18n'
import { companyBadge,companyHue,companyName } from './companyIdentity'
import { watchable, WatchTarget } from './watchTarget'
import { localSeat, partnerSeat, playerColor } from './playerColors'
import { visibility } from '../game/vision'
import { enemyRibbon } from './enemyBook'
import './watchView.css'

const markup=()=>`
  <div class="eyes-rival" role="status" hidden></div>
  <div class="eyes-heading">
    <div class="eyes-title ui-card"><span class="eyes-live">● ${say('LIVE','实况')}</span><span data-eyes="name"></span></div>
    <button class="ui-button" data-lens="switch"></button>
  </div>
  <div class="eyes-actions ui-group">
    <button class="ui-button" data-lens="pin">${say('Pin','固定小窗')}</button>
    <button class="ui-button" data-lens="command"><span>${say('Command','指挥')}</span> <kbd class="ui-key">Tab</kbd></button>
    <button class="ui-button primary" data-lens="back">${say('Return to hero','返回角色')} <kbd class="ui-key">Esc</kbd></button>
  </div>
  <div class="eyes-foot">
    <button class="ui-button" data-lens="relief" hidden></button>
    <div class="eyes-event ui-card" role="status"></div>
    <div class="eyes-bar ui-card">
      <button class="ui-button" data-lens="prev" aria-label="${say('Previous subject','上一个目标')}">◀</button>
      <div class="eyes-status"><strong></strong><span></span><i></i></div>
      <button class="ui-button" data-lens="next" aria-label="${say('Next subject','下一个目标')}">▶</button>
    </div>
    <small>${say('← →  Switch forces　·　Click an ally to follow　·　Wheel to zoom','← → 切换部队　·　点击友军跟随　·　滚轮缩放')}</small>
  </div>`

export class WatchView {
  subject?:WatchTarget
  pinned?:WatchTarget
  private camera?:Vec
  private framing=1
  private screen?:{ox:number;oy:number;z:number;f:Frame}
  private view:HTMLElement
  private lastTitle=''
  private lastRival=''
  private notice?:{text:string;until:number}
  private heirSide=0
  private f?:Frame
  constructor(private root:HTMLElement,private exit:()=>void,private command:(point:Vec,group:number,support?:boolean)=>void){
    this.view=document.createElement('section')
    this.view.className='eyes-view'
    this.view.innerHTML=markup()
    this.view.onclick=e=>{
      const button=(e.target as HTMLElement).closest('button')
      if(button)this.act(button.dataset.lens!)
      else if(e.target===this.view)this.pick(e)
    }
    root.append(this.view)
    root.addEventListener('click',e=>{if(e.target===root)this.pick(e)})
  }
  private el(selector:string){return this.view.querySelector<HTMLElement>(selector)!}
  open(f:Frame,subject:WatchTarget){
    this.subject=subject
    this.heirSide=0
    this.camera=undefined
    this.framing=1
    this.screen=undefined
    this.root.classList.add('through-eyes')
    this.refresh(f)
  }
  close(){
    this.subject=this.camera=this.screen=undefined
    this.notice=undefined
    this.root.classList.remove('through-eyes')
  }
  note(text:string){
    if(this.f)this.notice={text,until:this.f.tick+139}
  }
  private pick(e:MouseEvent){
    if(!this.screen||!this.f)return
    const {ox,oy,z,f}=this.screen
    let best=Infinity,slot=-1
    f.armies[0].forEach((u,i)=>{
      if(!watchable(f,i))return
      const score=(ox+u.x*z-e.clientX)**2+(oy+u.y*TILT*z-e.clientY-17*z)**2
      if(score<best&&score<Math.max(19,z*26)**2&&f.friendlyLives?.[i]===this.f!.friendlyLives?.[i]){
        best=score
        slot=i
      }
    })
    const choice=WatchTarget.unit(this.f,slot)
    if(choice)this.open(this.f,choice)
  }
  key(code:string){
    const a:Record<string,string>={ArrowLeft:'prev',KeyA:'prev',ArrowRight:'next',KeyD:'next',
      Tab:'command',Escape:'back',KeyN:'back',Space:'switch',KeyP:'pin'}
    if(a[code])this.act(a[code])
  }
  private act(key:string){
    const w=this.subject,f=this.f
    if(!w||!f)return
    if(key==='pin'){this.pinned=w;this.exit();return}
    if(key==='relief'){
      w.followRelief=!w.followRelief
      this.refresh(f)
      return
    }
    if(key==='back')return this.exit()
    if(key==='command'){
      this.exit()
      return this.command(w.point,w.partner?0:w.group,w.partner)
    }
    let target:WatchTarget|undefined
    if(key==='switch'){
      if(w.person&&w.color!==undefined)target=WatchTarget.standard(f,w.color)
      else if(!w.person&&w.slot!==undefined)target=WatchTarget.unit(f,w.slot)
    }else{
      const options=WatchTarget.options(f)
      const i=options.findIndex(t=>w.color!==undefined?t.color===w.color:t.slot===w.slot)
      target=options[(i+(key==='next'?1:-1)+options.length)%options.length]
    }
    if(target)this.open(f,target)
  }
  refresh(f:Frame){
    this.f=f
    const w=this.subject
    if(this.pinned&&this.pinned!==w)this.pinned.update(f)
    if(!w)return
    w.update(f)
    const challenger=w.followRelief?'':enemyRibbon(f,w.point,w.color)
    if(this.lastRival!==challenger){
      this.lastRival=challenger
      const badge=this.el('.eyes-rival')
      badge.innerHTML=challenger
      badge.hidden=!challenger
    }
    const name=w.followRelief?say('Relief column','增援队'):w.color!==undefined?companyName(w.color):''
    const seat=f.partner?w.partner?partnerSeat(f):localSeat(f):undefined
    const title=name+'/'+w.name+'/'+!!w.person+'/'+seat
    if(this.lastTitle!==title){
      this.lastTitle=title
      this.view.style.setProperty('--silk',seat!==undefined?playerColor(seat).ink:w.color===undefined?'#83e7e0':companyHue(w.color))
      const caption=this.el('[data-eyes=name]')
      caption.innerHTML=w.color===undefined||w.followRelief?'':companyBadge(w.color)
      if(seat!==undefined)caption.append((seat+1)+'P · ')
      caption.append(w.person?w.name:name+' · '+w.name)
      this.el('[data-lens=command] span').textContent=w.partner?say('Support','支援'):say('Command','指挥')
    }
    const toggle=this.el('[data-lens=switch]')
    toggle.hidden=!w.company||(!w.person&&w.fallen)
    const successor=w.person&&w.fallen&&w.leader
    toggle.textContent=successor?say('Follow ','跟随 ')+successor.name:
      w.person?say('Follow ','跟随 ')+name:say('Follow '+w.name+' only','只跟随 '+w.name)
    const event=this.el('.eyes-event')
    const relief=this.el('[data-lens=relief]')
    relief.hidden=!w.canFollowRelief
    if(!relief.hidden)relief.textContent=w.followRelief?say('Back to the flag','返回军旗'):say('Watch the recruits','跟随新兵')
    const news=this.notice&&this.notice.until>f.tick?this.notice.text:w.transfer||w.result?.action||w.dispatch
    if(event.textContent!==news)event.textContent=news
    event.hidden=!event.textContent
    this.el('.eyes-status strong').textContent=w.result&&w.transfer===''?w.name:w.action
    const strength=w.strength(f)
    this.el('.eyes-status span').textContent=w.transfer&&w.result?strength:
      [w.detail,w.result?'':strength].filter(Boolean).join(' · ')
    const meter=this.el('.eyes-status i')
    meter.hidden=w.progress===undefined
    meter.style.width=100*(w.progress??0)+'%'
    this.el('[data-lens=pin]').textContent=this.pinned===w?say('Keep pinned','保留小窗'):say('Pin view','固定小窗')
  }
  private challenger(f:Frame,w:WatchTarget){
    const o=f.basin?.journey?.conquest?.rival?.siege?.occupation,r=o?.counter
    if(!o||o.color!==w.color||o.recalled||o.outcome||!r||r.seen===undefined||f.tick-r.seen>12)return
    const u=f.armies[1][r.slot]
    if(u?.hp&&visibility(f,0,u)===2&&dist2(w.point,u)<750**2)return {u,name:r.name}
  }
  eye(f:Frame,dt:number,scale:number){
    const w=this.subject!
    const p=w.slot===undefined?w.point:f.armies[0][w.slot]
    const base=clamp(Math.min(innerHeight/550,innerWidth/930),.72,1.9)
    const o=f.basin?.journey?.conquest?.rival?.siege?.occupation,r=o?.counter
    // A few seconds of last-known ground keep the shot steady when the
    // banner crosses fog. Only a live sighting earns a label below.
    const foe=!w.person&&!w.followRelief&&o&&o.color===w.color&&!o.recalled&&!o.outcome&&
      r?.standard!==undefined&&r.lastSeen&&r.seen!==undefined&&f.tick-r.seen<3*60&&
      dist2(p,r.lastSeen)<750**2?r.lastSeen:undefined
    const fit=foe?Math.min(1,innerHeight*.48/((Math.abs(foe.y-p.y)*TILT+48)*base),
      innerWidth*.76/((Math.abs(foe.x-p.x)+100)*base)):1
    this.framing+=(fit-this.framing)*(1-Math.exp(-dt*(fit<this.framing?5:2)))
    const z=base*this.framing*scale
    const target={x:p.x,y:p.y+14/z}
    // Frame the opposing standards together while keeping personal
    // follow and the player's chosen zoom untouched.
    if(foe){
      target.x+=(foe.x-p.x)*.48
      target.y+=(foe.y-p.y)*.5
    }else if(!w.person&&!w.followRelief){
      const rival=this.challenger(f,w)
      if(rival){
        target.x+=(rival.u.x-p.x)*.44
        const room=innerHeight*.13/(z*TILT)
        target.y+=clamp((rival.u.y-p.y)*.5+35/z,-room,room)
      }
    }
    if(!this.camera||dist2(this.camera,target)>550**2)this.camera=target
    else{
      const k=1-Math.exp(-dt*9)
      this.camera.x+=(target.x-this.camera.x)*k
      this.camera.y+=(target.y-this.camera.y)*k
    }
    return {...this.camera,z}
  }
  field(f:Frame,ox:number,oy:number,z:number){
    this.screen={ox,oy,z,f}
  }
  draw(g:CanvasRenderingContext2D,f:Frame,ox:number,oy:number,z:number){
    const w=this.subject!,p=w.slot===undefined?w.point:f.armies[0][w.slot]
    const x=Math.round(ox+p.x*z),y=Math.round(oy+p.y*z*TILT)
    const ink=w.fallen?'#ffb791':'#ffe08d'
    g.save()
    g.beginPath()
    g.ellipse(x,y+2,22*z,10*z,0,0,2*Math.PI)
    g.strokeStyle='#141629';g.lineWidth=5;g.stroke()
    g.strokeStyle=ink;g.lineWidth=2;g.stroke()
    const top=Math.max(95,y-Math.round((w.fallen?69:w.leader?.slot===w.slot?112:67)*z)-16)
    g.fillStyle='#0c1528'
    g.font='800 16px Barlow, "Microsoft YaHei", sans-serif'
    const width=Math.ceil(g.measureText(w.name).width)+20
    g.fillRect(x-width/2,top-20,width,24)
    g.beginPath();g.moveTo(x-8,top+5);g.lineTo(x,top+13);g.lineTo(x+8,top+5);g.closePath()
    g.lineWidth=3;g.strokeStyle='#141629';g.stroke()
    g.fillStyle=ink;g.fill()
    g.textAlign='center';g.textBaseline='middle';g.fillText(w.name,x,top-8)
    // Keep the fallen standard in frame while the lieutenant reaches it.
    const heir=w.heir,unit=heir&&f.armies[0][heir.slot]
    if(!heir)this.heirSide=0
    if(heir&&unit?.hp&&f.friendlyLives?.[heir.slot]===heir.serial){
      const hx=Math.round(ox+unit.x*z),hy=Math.round(oy+unit.y*TILT*z)
      if(!this.heirSide||Math.abs(hx-x)>85)this.heirSide=hx<x?-1:1
      const dx=this.heirSide
      const tx=dx<0?Math.min(hx-36,x-100):Math.max(hx+36,x+100),ty=hy-Math.round(61*z)
      const width=Math.ceil(g.measureText(heir.name).width)+18
      g.beginPath();g.moveTo(tx,ty);g.lineTo(hx,hy-27*z)
      g.strokeStyle='#101c32';g.lineWidth=4;g.stroke()
      g.strokeStyle='#97f6de';g.lineWidth=2;g.stroke()
      g.fillStyle='#0c1528';g.fillRect(tx-width/2,ty-13,width,25)
      g.fillStyle='#97f6de';g.fillText(heir.name,tx,ty)
    }
    const rival=this.challenger(f,w)
    if(rival){
      const rx=Math.round(ox+rival.u.x*z),ry=Math.round(oy+rival.u.y*z*TILT)
      const dx=rx<x?-1:1,tx=rx+dx*62,ty=ry-48*z
      const width=Math.ceil(g.measureText(rival.name).width)+18
      g.beginPath();g.moveTo(tx,ty);g.lineTo(rx,ry-23*z)
      g.strokeStyle='#141629';g.lineWidth=5;g.stroke()
      g.strokeStyle='#ff906f';g.lineWidth=2;g.stroke()
      g.fillStyle='#311c27';g.fillRect(tx-width/2,ty-13,width,25)
      g.fillStyle='#ffa688';g.fillText(rival.name,tx,ty)
    }
    g.restore()
  }
}
