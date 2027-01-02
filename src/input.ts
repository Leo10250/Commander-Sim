import { tactics } from './tactics'
import {
  Button,
  MARCH_SPEED,
  FIELD,
  ORDERS,
  RUN_SPEED,
  clamp,
  neutral,
  type Input,
  type Order,
  type Vec,
} from './game/model'

type Bindings = {
  active: () => boolean
  idleHeartbeat?: () => void
  planning: () => boolean
  counting: () => boolean
  auto: () => boolean
  fieldOrder?:(order:Order)=>boolean
  escape: () => void
  panelKey:(key:string,repeat?:boolean,backwards?:boolean)=>boolean
  closePanels:()=>void
  skillKey:(key:string)=>boolean
  closeSkills:()=>void
  supply:()=>void
  closeSupply:()=>boolean
  review: () => Input['expect']
  edit: () => void
  editing: () => boolean
  zoom: (by: number) => void
  aim: (x: number, y: number) => number
  point: (x: number, y: number) => Vec | undefined
  send: (cmd: Input, clear?: boolean) => void
  blur: () => void
}
const keys: Record<string, number> = {
  KeyJ: Button.attack,
  KeyK: Button.block,
  Space: Button.dash,
  KeyQ: Button.bash,
  KeyE: Button.rush,
  KeyR: Button.horn,
}
const directions = [
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'ArrowUp',
  'ArrowLeft',
  'ArrowDown',
  'ArrowRight',
  'ShiftLeft',
  'ShiftRight',
]
const axis = (held: Set<string>, a: string, b: string) => (held.has(a) || held.has(b) ? 1 : 0)
const RECALL_MS = 480
export class Controls {
  private keys = new Set<string>()
  private buttons = new Map<string, number>()
  private callbacks: Bindings
  private mouse?: { x: number; y: number }
  private stick?: { id: number; x: number; y: number; root: HTMLElement }
  private dx = 0
  private dy = 0
  private queuedOrder?: Order
  private interactKey: 'up' | 'pending' = 'up'
  private reviewed?: Input['expect']
  private pointer?:Vec
  private recall?: { source: string | number; started: number; timer: number; button: HTMLElement | null }
  private wheelTime=0
  constructor(field: HTMLElement, bindings: Bindings) {
    this.callbacks = bindings
    window.addEventListener('keydown', (e) => {
      // Planning keeps keyboard access to the cards while the battlefield,
      // pointer attacks and the regular control heartbeat are suspended.
      if (bindings.planning()) {
        // A submitted modal can temporarily lose focus when its button
        // disables. Let the dialog handle Escape even on that frame.
        if(document.querySelector('#kingdom-recruitment[open]'))return
        if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return
        // Let the disclosure toggle without confirming the town's current order.
        if ((e.key === 'Enter' || e.code === 'Space') && e.target instanceof HTMLElement &&
            e.target.matches('#road-modal details > summary')) return
        if (bindings.panelKey(e.code, e.repeat, e.shiftKey) ||
            (e.code === 'Space' && !(e.target instanceof HTMLButtonElement))) e.preventDefault()
        return
      }
      if (e.code === 'Escape' && !e.repeat) {
        if (tactics.active) tactics.cancel()
        else if (this.interactKey !== 'up') this.endInteraction()
        else if(bindings.active()&&(bindings.panelKey(e.code)||bindings.closeSupply()||bindings.skillKey(e.code))) return
        else if(bindings.active()&&bindings.editing()) bindings.edit()
        else bindings.escape()
        return
      }
      if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.matches('input,select,textarea'))) return
      if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return
      const key = e.code
      const orderKey = /^(Digit|Numpad)[123]$/.test(key)
      if (!bindings.active() && !(bindings.counting() && (directions.includes(key) || orderKey))) return
      if (key === 'KeyM' && bindings.active()) {
        if (!e.repeat) bindings.panelKey(key)
        e.preventDefault()
        return
      }
      if(!tactics.active&&bindings.active()&&this.interactKey==='up'){
        if(key==='KeyB'||key==='KeyV'||key==='KeyL'||key==='KeyC'){
          bindings.closeSkills()
          bindings.closeSupply()
          this.cancelRecall()
          for(const arrow of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'])this.keys.delete(arrow)
        }
        if(bindings.panelKey(key,e.repeat,e.shiftKey)){e.preventDefault();return}
      }
      if(key==='KeyT'){
        e.preventDefault()
        if(e.repeat||this.interactKey!=='up'||!bindings.active()||bindings.editing())return
        bindings.closeSkills();bindings.closeSupply()
        this.cancelRecall()
        if(tactics.sticky)this.finish(tactics.commit())
        else {
          for(const key of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'])this.keys.delete(key)
          tactics.begin(this.pointer&&bindings.point(this.pointer.x,this.pointer.y))
        }
        return
      }
      if(tactics.active){
        if (key === 'Enter' || key === 'NumpadEnter') {
          e.preventDefault()
          if (!e.repeat) this.finish(tactics.commit())
          return
        }
        if(e.repeat&&/^(?:Arrow|Digit|Numpad|Minus|Equal)/.test(key)){e.preventDefault();return}
        if(['KeyF','KeyX','KeyI','KeyZ'].includes(key))tactics.cancel()
        else if(!e.repeat&&tactics.key(key)){e.preventDefault();return}
      }
      if(key==='KeyZ'&&!e.repeat){bindings.closeSkills();bindings.supply();return}
      if(key==='KeyI'||key==='KeyF')bindings.closeSupply()
      if (bindings.active() && ['KeyI','ArrowLeft','ArrowRight','ArrowUp','ArrowDown','PageUp','PageDown','Enter','NumpadEnter'].includes(key) &&
          !e.repeat && bindings.skillKey(key)) {
        e.preventDefault()
        if (key === 'KeyI') {
          let released = false
          for (const direction of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'])
            if (this.keys.delete(direction)) released = true
          if (released) this.send()
        }
        return
      }
      if (directions.includes(key)) {
        e.preventDefault()
        if (e.repeat) return
        this.keys.add(key)
        this.send()
      } else if (key in keys) {
        e.preventDefault()
        if (e.repeat) return
        if (key === 'KeyJ' || key === 'KeyK') this.mouse = undefined
        this.down(key, keys[key])
      } else if (['KeyF', 'Digit4', 'Numpad4'].includes(key) && !e.repeat) {
        e.preventDefault()
        if (key === 'KeyF') {
          this.cancelRecall()
          if (this.interactKey !== 'up') return
          bindings.closeSkills()
          this.reviewed=bindings.review()
          this.interactKey = 'pending'
        } else if(this.interactKey==='up')this.action({ pin: true })
      } else if (key==='KeyX' && !e.repeat) {
        e.preventDefault()
        bindings.edit()
      } else if (orderKey && !e.repeat) {
        const order = ORDERS[Number(key.at(-1)) - 1]
        if (this.interactKey === 'up') this.giveOrder(order, key, e.timeStamp)
      } else if (key === 'Equal' || key === 'Minus') bindings.zoom(key === 'Equal' ? 0.13 : -0.13)
    })
    window.addEventListener('keyup', (e) => {
      if (e.code === 'KeyF') {
        const tap = this.interactKey === 'pending' && bindings.active()
        const expect=this.reviewed
        this.endInteraction()
        if (tap&&expect) this.action({interact:true,expect})
      }
      if (e.code === 'KeyT')this.finish(tactics.release())
      if (this.recall?.source === e.code) this.finishRecall(e.timeStamp)
      if (this.keys.delete(e.code) || this.buttons.delete(e.code)) this.send()
    })
    field.addEventListener('contextmenu', (e) => e.preventDefault())
    field.addEventListener(
      'wheel',
      (e) => {
        if (!bindings.active()) return
        e.preventDefault()
        if(tactics.active){
          if(e.deltaY&&performance.now()-this.wheelTime>115){
            this.wheelTime=performance.now()
            tactics.adjust(-e.deltaY)
          }
          return
        }
        bindings.zoom(clamp(-e.deltaY * (e.deltaMode ? 0.04 : 0.0016), -0.22, 0.22))
      },
      { passive: false },
    )
    window.addEventListener('pointerdown', (e) => {
      if (!bindings.active()) return
      const target = e.target as HTMLElement
      if (e.button===0 && target.closest('#hud.campaign [data-order=follow]')) {
        if (!bindings.planning() && !this.choosing) this.giveOrder('follow', e.pointerId, e.timeStamp)
        return
      }
      const action = target.closest<HTMLElement>('[data-skill],[data-deck]')
      if (action && action.getAttribute('aria-disabled')!=='true') {
        e.preventDefault()
        if (e.pointerType === 'touch') {
          this.mouse = undefined
          // A live cooldown or skill icon can replace the original touch target.
          if (e.isTrusted) action.setPointerCapture(e.pointerId)
        }
        this.down('skill' + e.pointerId, Button[(action.dataset.skill??action.dataset.deck) as keyof typeof Button])
        return
      }
      const stick = target.closest<HTMLElement>('.stick')
      if (stick) {
        e.preventDefault()
        if (this.stick) return
        if (e.pointerType === 'touch' && e.isTrusted) stick.setPointerCapture(e.pointerId)
        const bounds = stick.getBoundingClientRect()
        this.stick = {
          id: e.pointerId,
          x: bounds.left + bounds.width / 2,
          y: bounds.top + bounds.height / 2,
          root: stick,
        }
        this.drive(e)
        return
      }
    })
    // Browsers only emit pointerdown for the first button in a chord. Listen
    // for every mouse button so right click can cancel a held left click.
    field.addEventListener('mousedown', (e) => {
      if (!bindings.active()) return
      e.preventDefault()
      if (e.button !== 0 && e.button !== 2) return
      this.mouse = { x: e.clientX, y: e.clientY }
      this.down('mouse' + e.button, e.button === 0 ? Button.attack : Button.block)
    })
    window.addEventListener('pointermove', (e) => {
      if (!bindings.active() && !bindings.counting()) return
      if (this.stick?.id === e.pointerId) {
        this.drive(e)
        return
      }
      if (e.pointerType !== 'mouse' || !field.contains(e.target as Node)) return
      this.pointer={x:e.clientX,y:e.clientY}
      if(tactics.active){
        const point=bindings.point(e.clientX,e.clientY)
        if(point)tactics.change(point)
      }
      // A trackpad brushing the pointer must not override keyboard-only auto aim.
      if ((!tactics.active && !bindings.auto()) || this.buttons.has('mouse0') || this.buttons.has('mouse2')) {
        this.mouse = { x: e.clientX, y: e.clientY }
      }
      if (this.buttons.has('mouse0') && !(e.buttons & 1)) this.buttons.delete('mouse0')
      if (this.buttons.has('mouse2') && !(e.buttons & 2)) this.buttons.delete('mouse2')
    })
    const release = (e: PointerEvent) => {
      if (this.recall?.source === e.pointerId) {
        if (e.type === 'pointerup') this.finishRecall(e.timeStamp)
        else this.cancelRecall()
      }
      if (this.stick?.id === e.pointerId) this.releaseStick()
      const skill = this.buttons.delete('skill' + e.pointerId)
      if (e.pointerType !== 'touch') {
        if (!(e.buttons & 1)) this.buttons.delete('mouse0')
        if (!(e.buttons & 2)) this.buttons.delete('mouse2')
        if (bindings.auto() && !(e.buttons & 3)) this.mouse = undefined
      }
      if (skill || bindings.active()) this.send()
    }
    window.addEventListener('pointerup', release)
    window.addEventListener('pointercancel', release)
    window.addEventListener('lostpointercapture', (e) => {
      if (e.pointerType === 'touch' && (this.stick?.id === e.pointerId ||
          this.buttons.has('skill' + e.pointerId) || this.recall?.source === e.pointerId)) release(e)
    })
    window.addEventListener('mouseup', (e) => {
      if (this.buttons.delete('mouse' + e.button)) this.send()
    })
    const interrupt = () => {
      this.reset()
      bindings.blur()
    }
    window.addEventListener('blur', interrupt)
    window.addEventListener('pagehide', interrupt)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) interrupt()
    })
    // Send edges immediately and a heartbeat for aim, movement and stale input expiry.
    window.setInterval(() => {
      if (document.hidden) return
      if (bindings.active()) this.send()
      else bindings.idleHeartbeat?.()
    }, 1000 / 30)
  }

  private endInteraction() {
    this.reviewed=undefined
    this.interactKey = 'up'
  }

  private down(id: string, flag: number) {
    this.buttons.set(id, flag)
    this.send(flag)
  }

  private drive(e: PointerEvent) {
    const s = this.stick!
    const dx = e.clientX - s.x,
      dy = e.clientY - s.y,
      length = Math.hypot(dx, dy)
    this.dx = length < 5 ? 0 : dx / Math.max(length, 24)
    this.dy = length < 5 ? 0 : dy / Math.max(length, 24)
    s.root.style.setProperty('--x', this.dx * 28 + 'px')
    s.root.style.setProperty('--y', this.dy * 28 + 'px')
    this.mouse = undefined
    this.send()
  }

  private releaseStick() {
    this.stick?.root.removeAttribute('style')
    this.stick = undefined
    this.dx = this.dy = 0
  }

  snapshot(): Input {
    const dx = this.stick ? this.dx : axis(this.keys, 'KeyD', 'ArrowRight') - axis(this.keys, 'KeyA', 'ArrowLeft')
    const dy = this.stick ? this.dy : axis(this.keys, 'KeyS', 'ArrowDown') - axis(this.keys, 'KeyW', 'ArrowUp')
    let held = 0
    for (const bit of this.buttons.values()) held |= bit
    const point=this.mouse && this.callbacks.point(this.mouse.x,this.mouse.y)
    const march = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
    const scale = march ? MARCH_SPEED / RUN_SPEED / Math.max(1, Math.hypot(dx, dy)) : 1
    return {
      dx: dx * scale,
      dy: dy * scale,
      ...(point?{ground:{x:clamp(Math.round(point.x),0,FIELD.width),y:clamp(Math.round(point.y),0,FIELD.height)}}:{}),
      aim: this.mouse ? this.callbacks.aim(this.mouse.x, this.mouse.y) : null,
      held: held & 3,
      press: 0,
      auto: this.callbacks.auto(),
    }
  }

  send(press = 0, order?: Order) {
    if (this.callbacks.counting() && order) this.queuedOrder = order
    if (this.callbacks.active()) {
      this.callbacks.send({ ...this.snapshot(), press, order: order ?? this.queuedOrder })
      this.queuedOrder = undefined
    }
  }

  action(action: Pick<Input, 'style' | 'discover' | 'awaken' | 'invoke' | 'interact' | 'works' | 'project' | 'lineage' | 'expect' | 'edit' | 'editSerial' | 'pin' | 'dispatch'>) {
    if (this.callbacks.active()) this.callbacks.send({ ...this.snapshot(), ...action })
  }
  private finish(dispatch?:Input['dispatch']){
    if(dispatch && !document.hidden && this.interactKey==='up' && this.callbacks.active())this.action({dispatch})
  }
  private giveOrder(order: Order, source: string | number, started: number) {
    this.cancelRecall()
    if (this.callbacks.active() && this.callbacks.fieldOrder?.(order)) return
    this.send(0, order)
    if (order !== 'follow' || !tactics.hasSquads || !this.callbacks.active()) return
    const button = document.querySelector<HTMLElement>('#hud.campaign [data-order=follow]')
    button?.classList.add('calling')
    const timer = window.setTimeout(() => this.finishRecall(), RECALL_MS)
    this.recall = { source, started, timer, button }
  }
  private finishRecall(released?: number) {
    const pending = this.recall
    if (!pending) return
    this.cancelRecall()
    // A busy renderer can deliver both input edges before the timer runs.
    // Use their timestamps so a queued tap stays a tap and a hold still recalls.
    if (released !== undefined && released - pending.started < RECALL_MS) return
    if (this.callbacks.active() && !document.hidden)
      this.callbacks.send({ ...this.snapshot(), order: 'follow', recallAll: true })
  }
  private cancelRecall() {
    if (!this.recall) return
    window.clearTimeout(this.recall.timer)
    this.recall.button?.classList.remove('calling')
    this.recall = undefined
  }
  dispatch(target?:Vec,slot?:number){
    if(this.interactKey!=='up'||!this.callbacks.active()||this.callbacks.editing())return
    this.callbacks.closePanels()
    this.callbacks.closeSupply()
    this.callbacks.closeSkills()
    this.cancelRecall()
    if(target)this.finish(tactics.click(target))
    else if(slot&&tactics.active)tactics.slot(slot)
    else if(tactics.active)this.finish(tactics.commit())
    else tactics.begin(undefined,true,slot)
  }
  disarmNavigation() {
    this.endInteraction()
    this.cancelRecall()
    tactics.cancel()
    this.queuedOrder=undefined
    for(const key of ['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'])this.keys.delete(key)
  }
  get choosing(){return this.interactKey!=='up'}
  keyboardAim() {
    this.mouse = undefined
    this.send()
  }
  // Direction can be held through a handover. Re-arm physical buttons and
  // cancel any preview that could act on a different body or nearby plot.
  transfer() {
    this.pointer = undefined
    this.buttons.clear()
    this.mouse = undefined
    this.endInteraction()
    this.cancelRecall()
    // Inspection is read-only. Its card follows the new body, including
    // when the pointer stays over the same slot through the switch.
    this.callbacks.closePanels()
    tactics.cancel()
  }
  reset() {
    this.callbacks.closePanels()
    this.callbacks.closeSkills()
    this.releaseField()
    this.callbacks.send(neutral(), true)
  }
  releaseField() {
    this.endInteraction()
    this.releaseStick()
    this.cancelRecall()
    tactics.cancel()
    this.pointer=undefined
    this.keys.clear()
    this.buttons.clear()
    this.mouse = undefined
    this.queuedOrder = undefined
  }
}
