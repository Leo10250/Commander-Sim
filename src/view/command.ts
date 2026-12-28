import { FIELD, TILT, clamp, dist2, type Frame, type Vec } from '../game/model'
import type { Control, FieldReply } from '../game/runner'
import type { Destination } from '../game/content'
import { fieldGoal, fieldRoster } from '../game/fieldCommand'
import { canLeap } from '../game/thunderstep'
import { visibility } from '../game/vision'
import { t } from '../i18n'
import { say } from './insight'
import { squadState, squadTarget } from './squadHud'
import { icon } from './icons'
import { Front } from './front'
import { apron } from './terrain'
import { company, inks, label, lightning, pennant, ring, standard, trail } from './standards'
import './command.css'

type Action = Extract<Control, {type: 'field'}>['order']
type Drag = { id: number; start: Vec; last: Vec; pan: boolean; moved: boolean; add: boolean }
const point = (e: MouseEvent) => ({x:e.clientX, y:e.clientY})
const write = (el: Element, text: string) => {
  if (el.textContent !== text) el.textContent = text
}

function markup() {
  return `<div id="field-orders">
    <button type="button" id="command-key" data-direct="open">
      ${pennant(0)}<span>${say('Command','指挥')}<small></small></span><kbd>Tab</kbd>
    </button>
    <div id="command-view">
      <div class="command-surface"></div>
      <header><b>${t('playtest')}</b><span>${say('Paused','已暂停')}</span></header>
      <button class="battle-key" data-direct="close">${icon('solo')}${say('Resume','继续战斗')}<kbd>Tab</kbd></button>
      <nav>
        <button data-direct="home">${icon('people')}${t('commander')}<kbd>0</kbd></button>
        <button data-direct="minus" aria-label="${say('Zoom out','缩小')}">−</button>
        <button data-direct="plus" aria-label="${say('Zoom in','放大')}">+</button>
      </nav>
      <div class="command-sites"></div>
      <div class="command-strip">
        <div class="command-receipt" role="status"></div>
        <div class="command-detail">
          <div class="selection-total">${icon('follow')}<strong></strong>${say('selected','人已选')}</div>
          <button data-direct="half">${say('Half column','主力一半')}</button>
          <button data-direct="all">${say('Full column','全部主力')}</button>
          <button data-direct="recall">${say('Rejoin','归队')}<kbd>R</kbd></button>
          <button data-direct="leap" hidden>${icon('bolt')}${say('Thunderstep','雷霆降临')}<kbd>Space</kbd></button>
        </div>
        <div class="command-tips">${say('Drag to select  ·  Click to order  ·  WASD to pan  ·  Wheel to zoom','拖选士兵　·　点击下令　·　WASD 移动视角　·　滚轮缩放')}</div>
      </div>
    </div>
    <div id="companies">${[1,2,3].map(i=>`<button data-direct="${i}" style="--color:${inks[i]}" hidden>
      ${pennant(i)}<span><b></b><small></small></span><kbd>${i}</kbd></button>`).join('')}</div>
  </div>`
}

export class Command {
  private root!: HTMLElement
  private buttons: HTMLButtonElement[] = []
  private sites: HTMLButtonElement[] = []
  private f?: Frame
  private slots: number[] = []
  private selected = new Set<number>()
  private keys = new Set<string>()
  private drag?: Drag
  private hover?: Vec
  private site = -1
  private pending = false
  private receipt = ''
  private struck?: Vec & {at: number}
  private camera = {x:0,y:0,z:1}
  front?: Front
  open = false

  constructor(
    private hud: HTMLElement,
    private pause: (open: boolean) => boolean,
    private issue: (order: Action) => void,
    private chime: (special: boolean) => void,
  ) {
    window.addEventListener('keyup', e => this.keys.delete(e.code))
  }

  mount(enabled: boolean) {
    this.hud.classList.toggle('campaign',enabled)
    this.f = this.struck = undefined
    this.sites = []
    this.pending = false
    this.front = undefined
    if (!enabled) return
    this.hud.insertAdjacentHTML('beforeend',markup())
    this.root = this.hud.querySelector('#field-orders')!
    this.buttons = [...this.root.querySelectorAll<HTMLButtonElement>('#companies button')]
    this.front = new Front(this.hud, id=>this.launch(id))
    this.root.onclick = e => {
      const button = (e.target as Element).closest('button')
      if (!button || button.disabled || !this.f) return
      button.blur()
      if (button.dataset.site) {
        this.send(this.siteGoal(Number(button.dataset.site)))
      } else if (button.dataset.direct) this.action(button.dataset.direct)
    }
    const surface = this.find('.command-surface')
    surface.oncontextmenu = e => e.preventDefault()
    surface.onpointerdown = e => {
      if (this.drag) return
      e.preventDefault()
      surface.setPointerCapture(e.pointerId)
      this.drag = { id:e.pointerId, start:point(e), last:point(e), pan:e.button!==0 || e.altKey, moved:false, add:e.shiftKey }
    }
    surface.onpointermove = e => {
      const d = this.drag
      if (!d) {
        this.hover = point(e)
        return
      }
      if (e.pointerId !== d.id) return
      const p = point(e)
      d.moved ||= dist2(d.start,p)>16
      if (d.pan && d.moved) this.pan(d.last.x-p.x,d.last.y-p.y)
      d.last = p
    }
    surface.onpointerup = e => {
      const d = this.drag
      if (!d || e.pointerId!==d.id) return
      this.drag = this.hover = undefined
      const p = point(e)
      if (d.moved) {
        if (!d.pan) this.choose(this.box(d.start,p),d.add)
      } else {
        const unit = this.hit(p)
        if (!d.pan && unit!==undefined) this.choose([unit],d.add)
        else if (!this.selected.size) this.tell(say('Drag across your soldiers first','请先拖选士兵'))
        else this.send(this.goal(p))
      }
    }
    surface.onpointercancel = () => { this.drag = undefined }
    surface.onpointerleave = () => { this.hover = undefined }
    surface.addEventListener('wheel', e => {
      e.preventDefault()
      this.zoom(clamp(-e.deltaY*(e.deltaMode ? .045 : .002),-.35,.35),point(e))
    },{passive:false})
  }

  private find(selector: string) { return this.root.querySelector<HTMLElement>(selector)! }

  update(f: Frame) {
    if (!f.soloGrowth || !f.basin) return
    this.f = f
    const v=f.basin, team=v.teams[0]
    if (f.outcome!==null) this.close()
    if (this.open) {
      this.slots = fieldRoster(f,0)
      for (const i of this.selected) if (!this.slots.includes(i)) this.selected.delete(i)
      if (!this.sites.length) {
        const host=this.find('.command-sites')
        this.sites = v.sites.map((p,i)=>{
          const button=document.createElement('button')
          button.dataset.site=String(i)
          button.onpointerenter=()=>{this.site=i}
          button.onpointerleave=()=>{this.site=-1}
          button.innerHTML=icon('hold')+'<span>'+t(p.name)+'</span><small></small>'
          host.append(button)
          return button
        })
      }
      this.sites.forEach((button,i)=>{
        const p=v.sites[i]
        button.hidden=!visibility(f,0,p)
        if (button.hidden) return
        button.style.setProperty('--color',p.owner===0?inks[1]:p.owner===1?'#ff9677':inks[0])
        write(button.lastElementChild!,p.owner===0?say('Defend','驻守'):say('Take & hold','占领并驻守'))
      })
    }
    write(this.find('#command-key small'), f.count[0]+say(' troops',' 士兵'))
    this.buttons.forEach((button,i)=>{
      const q=team.squads[i]
      button.hidden=!q
      if (!q) return
      const ready=canLeap(f.heroes[0],q)
      button.classList.toggle('fighting',q.state==='combat')
      button.classList.toggle('charged',ready)
      button.title=ready ? say('Select to ride the lightning to this banner','选中后可化身雷霆降临军旗处') : say('Focus company','查看小队')
      write(button.querySelector('b')!,company(i+1)+' · '+q.left)
      write(button.querySelector('small')!,squadState(q.state)+' · '+squadTarget(f,0,q))
    })
    this.root.classList.toggle('deployed',team.squads.some(Boolean))
    this.front?.update(f,this.open)
    if(this.open) this.refresh()
  }

  private group() {
    const groups = new Set([...this.selected].map(i=>this.f!.armies[0][i].group))
    return groups.size===1 ? [...groups][0] ?? 0 : 0
  }

  private column() {
    return this.slots.filter(i=>{
      const u=this.f!.armies[0][i]
      return !u.group && !u.guard && !u.busy && !u.recovering
    })
  }

  private choose(slots: number[], add=false) {
    if(!add) this.selected.clear()
    for(const i of slots) {
      if(add && this.selected.has(i)) this.selected.delete(i)
      else this.selected.add(i)
    }
    this.tell('')
    this.refresh()
  }
  private tell(text: string) {
    this.receipt=text
    write(this.find('.command-receipt'),text)
  }
  private refresh() {
    const f=this.f!, id=this.group(), q=f.basin!.teams[0].squads[id-1]
    write(this.find('.selection-total strong'), String(this.selected.size))
    this.buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(id===i+1)))
    const leap=this.find('[data-direct=leap]')
    leap.hidden=!canLeap(f.heroes[0],q)
    this.find('[data-direct=recall]').hidden=![...this.selected].some(i=>f.armies[0][i].group || f.armies[0][i].guard)
    if(!this.receipt) write(this.find('.command-receipt'),
      !leap.hidden ? say('Teleport here and blast nearby enemies','传送到军旗处，雷击周围的敌人') :
      !this.selected.size ? say('Drag over soldiers or choose a company','拖选士兵或选择小队') :
      (!id && !f.basin!.teams[0].squads.some(Boolean) && f.basin!.sites[0].owner!==0 && dist2(f.heroes[0],f.basin!.sites[0])<1900**2 ?
        say('Click Ashwick to take and hold the village','点击灰木村，占领并驻守') : ''))
  }

  launch(id=0) {
    const f=this.f
    if (!f || this.open || !this.pause(true)) return
    this.open=true
    this.hud.classList.add('directing')
    this.selected.clear()
    this.tell('')
    this.update(f)
    this.focus(f.heroes[0], f.basin!.sites[0].owner!==0 ? f.basin!.sites[0] : undefined)
    if(id) this.action(String(id))
    else this.action('half')
  }
  close() {
    if(!this.open) return
    this.open=false
    this.drag=this.hover=undefined
    this.site=-1
    this.keys.clear()
    this.hud.classList.remove('directing')
    this.pause(false)
  }

  key(code:string, repeat=false) {
    if (/^(Key[WASD]|Arrow(Left|Right|Up|Down))$/.test(code)) this.keys.add(code)
    if (repeat) return
    if (['Tab','Escape','Enter'].includes(code)) this.close()
    if (/^(Digit|Numpad)[0-3]$/.test(code)) this.action(code.endsWith('0')?'home':code.slice(-1))
    if (code==='KeyR') this.action('recall')
    if (code==='Space') this.action('leap')
    if (code==='Equal'||code==='Minus') this.action(code==='Equal'?'plus':'minus')
  }

  private action(key:string) {
    const f=this.f!
    const id=Number(key)
    if(!this.open) return this.launch(id || 0)
    if(key==='close') return this.close()
    if(key==='home') this.focus(f.heroes[0])
    if(key==='plus'||key==='minus') this.zoom(key==='plus'?.25:-.25)
    if (key==='half'||key==='all') {
      const column=this.column()
      if(this.group()) this.focus(f.heroes[0])
      this.choose(key==='all' ? column : column.filter((_,i)=>!(i%2)))
      if(!column.length) this.tell(say('No free troops · Drag to select from a post','主力已派出 · 可拖选驻军'))
    }
    if (id) {
      const q=f.basin!.teams[0].squads[id-1]
      if (!q) return
      this.choose(this.slots.filter(i=>f.armies[0][i].group===id))
      this.focus(q.center,q)
    }
    if (key==='recall') {
      const {x,y}=f.heroes[0]
      this.send({x,y,mission:'return',post:-1,site:-1})
    }
    if (key==='leap' && !this.pending) {
      const group=this.group()
      if (canLeap(f.heroes[0],f.basin!.teams[0].squads[group-1])) {
        this.pending=true
        this.issue({leap:group})
      }
    }
  }

  private send(goal:Destination) {
    if(this.pending) return
    if(!this.selected.size) return this.tell(say('Select soldiers first','请先选择士兵'))
    this.pending=true
    this.issue({slots:[...this.selected],goal})
  }
  receive(result:FieldReply['result']) {
    this.pending=false
    const f=this.f!
    if(result==='leap') {
      this.struck={...f.heroes[0],at:performance.now()}
      this.chime(true)
      return this.close()
    }
    if(!this.open) return
    if(result==='full') return this.tell(say('Three banners in use · Rejoin or move a company','三面军旗已用完 · 可召回或调遣小队'))
    if(typeof result!=='number') return this.tell(say('Select another company','请重选小队'))
    this.chime(false)
    this.choose([])
    const q=f.basin!.teams[0].squads[result-1]
    this.tell(q ? company(result)+' · '+q.left+'  →  '+squadTarget(f,0,q)+say('   ·   Tab to march','　·　Tab 出发') :
      say('Rejoining the main force','正在返回主力'))
  }

  private focus(a:Vec, b=a) {
    // In the opening shot, fit both the player and the first known village.
    if(dist2(a,b)>1900**2) b=a
    const z=Math.min(1.2,innerWidth/(Math.abs(a.x-b.x)+640),
      Math.max(230,innerHeight-205)/(Math.abs(a.y-b.y)*TILT+360))
    this.camera={x:(a.x+b.x)/2, y:(a.y+b.y)/2, z}
  }
  private pan(x:number,y:number) {
    const c=this.camera
    const pad=apron(false)
    const mx=clamp(innerWidth/2/c.z-pad.x,0,FIELD.width/2)
    const my=clamp((innerHeight/2/c.z-pad.y)/TILT,0,FIELD.height/2)
    c.x=clamp(c.x+x/c.z,mx,FIELD.width-mx)
    c.y=clamp(c.y+y/c.z/TILT,my,FIELD.height-my)
  }
  private zoom(amount:number,p={x:innerWidth/2,y:innerHeight/2}) {
    const anchor=this.world(p), c=this.camera
    c.z=clamp(c.z*Math.exp(amount),Math.max(innerWidth/FIELD.width,innerHeight/(FIELD.height*TILT)),2.4)
    const after=this.world(p)
    this.pan((anchor.x-after.x)*c.z,(anchor.y-after.y)*TILT*c.z)
  }
  view(dt:number) {
    const down=(key:string,arrow:string)=>Number(this.keys.has('Key'+key)||this.keys.has('Arrow'+arrow))
    this.pan((down('D','Right')-down('A','Left'))*dt*810,(down('S','Down')-down('W','Up'))*dt*810)
    return this.camera
  }
  private world({x,y}:Vec) {
    const c=this.camera
    return {x:c.x+(x-innerWidth/2)/c.z,y:c.y+(y-innerHeight/2)/c.z/TILT}
  }
  private screen=({x,y}:Vec)=>{
    const c=this.camera
    return {x:innerWidth/2+(x-c.x)*c.z,y:innerHeight/2+(y-c.y)*c.z*TILT}
  }
  private feet(slot:number) { return this.screen(this.f!.armies[0][slot]) }
  private body(slot:number) {
    const p=this.feet(slot)
    return {x:p.x,y:p.y-10*this.camera.z}
  }
  private hit(p:Vec) {
    let slot:number|undefined, best=Math.max(8,12*this.camera.z)**2
    for (const i of this.slots) {
      const d=dist2(this.body(i),p)
      if(d<best){slot=i;best=d}
    }
    return slot
  }
  private box(a:Vec,b:Vec) {
    return this.slots.filter(i=>{
      const p = this.body(i)
      return (p.x-a.x)*(p.x-b.x)<=0 && (p.y-a.y)*(p.y-b.y)<=0
    })
  }
  private goal(p:Vec) {
    return fieldGoal(this.f!,0,this.world(p))
  }
  private siteGoal(site:number): Destination {
    const {x,y,owner}=this.f!.basin!.sites[site]
    return {x,y,site,post:-1,mission:owner===0?'guard':owner===1?'attack':'capture'}
  }
  draw(g:CanvasRenderingContext2D,f:Frame,ox:number,oy:number,z:number,now:number,reduced:boolean) {
    const screen = (p:Vec)=>({x:ox+p.x*z,y:oy+p.y*TILT*z})
    const time=reduced?0:now
    if(this.struck) lightning(g,screen(this.struck),z,(now-this.struck.at)/870,reduced)
    f.basin!.teams[0].squads.forEach((q,i)=>{
      if (!q?.banner || q.mission==='return') return
      const p=screen(q)
      if(this.open && dist2(q.center,q)>105**2) trail(g,f,q.center,q,screen,inks[i+1],time)
      if(this.open || q.banner.planted!==undefined) {
        const dx=q.site>=0?54*z:0
        standard(g,{x:p.x+dx,y:p.y},i+1,time,q.banner.planted!==undefined)
      }
    })
    if(!this.open) return
    this.sites.forEach((button,i)=>{
      if(button.hidden) return
      const p=screen(f.basin!.sites[i])
      button.style.left=Math.round(p.x)+'px'
      button.style.top=Math.round(p.y-68*z-8)+'px'
    })
    const d=this.drag, p=this.hover
    const over=p && !d ? this.hit(p) : undefined
    const box=d && !d.pan && d.moved ? new Set(this.box(d.start,d.last)) : undefined
    for(const i of this.slots) {
      const chosen = box ? (box.has(i)!==(d!.add && this.selected.has(i))) : this.selected.has(i)
      const pos=this.feet(i)
      if (chosen || i===over) ring(g,pos,Math.max(6,13*z),i===over?'#fff':inks[0],true)
      else {
        const group=f.armies[0][i].group
        g.fillStyle=group ? inks[group] : '#e1efff'
        g.fillRect(Math.round(pos.x)-2,Math.round(pos.y)+2,5,3)
      }
    }
    if (box && d) {
      const w=d.last.x-d.start.x,h=d.last.y-d.start.y
      g.fillStyle='#ffda692e'
      g.fillRect(d.start.x,d.start.y,w,h)
      g.strokeStyle=inks[0]
      g.lineWidth=2
      g.strokeRect(d.start.x,d.start.y,w,h)
      label(g,{x:d.last.x,y:d.last.y-23},String(box.size),inks[0])
      return
    }
    if(!this.selected.size || d) return
    const goal=this.site>=0 ? this.siteGoal(this.site) : p && over===undefined ? this.goal(p) : undefined
    if(!goal) return
    const origin={x:0,y:0}
    for (const i of this.selected) {
      const u=f.armies[0][i]
      origin.x+=u.x/this.selected.size
      origin.y+=u.y/this.selected.size
    }
    const end=screen(goal)
    const color=goal.mission==='siege'||goal.mission==='attack'?'#ff9972':inks[0]
    if (dist2(origin,goal)>70**2) trail(g,f,origin,goal,screen,color,time)
    ring(g,end,Math.max(19,z*(goal.site>=0?90:40)),color,true)
    const action=goal.site>=0 && goal.mission!=='guard'?say('Take & hold','占领并驻守'):
      goal.mission==='guard'?say('Hold','驻守'):goal.mission==='return'?say('Rejoin','归队'):
      goal.mission==='siege'?say('Breach','破城'):say('Attack','进攻')
    label(g,{x:end.x,y:end.y+Math.max(42,68*z)},action+' · '+this.selected.size,color)
  }
}
