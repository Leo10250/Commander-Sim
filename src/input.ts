import {
  Button,
  MARCH_SPEED,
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
  counting: () => boolean
  auto: () => boolean
  toggleAuto: () => void
  escape: () => void
  skillKey:(key:string)=>boolean
  closeSkills:()=>void
  supply:()=>void
  closeSupply:()=>boolean
  interact: () => void
  edit: () => void
  editing: () => boolean
  projects: (open: boolean) => void
  choose: (index: number) => void
  zoom: (by: number) => void
  aim: (x: number, y: number) => number
  point: (x: number, y: number) => Vec | undefined
  send: (cmd: Input) => void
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
export class Controls {
  private keys = new Set<string>()
  private buttons = new Map<string, number>()
  private callbacks: Bindings
  private mouse?: { x: number; y: number }
  private stick?: { id: number; x: number; y: number; root: HTMLElement }
  private dx = 0
  private dy = 0
  private queuedOrder?: Order
  private gKey: 'up' | 'pending' | 'open' | 'used' = 'up'
  private gTimer = 0
  private partyKey: 'up' | 'held' | 'commanded' = 'up'
  constructor(field: HTMLElement, bindings: Bindings) {
    this.callbacks = bindings
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' && !e.repeat) {
        if (this.gKey !== 'up') this.endG()
        else if(bindings.active()&&(bindings.closeSupply()||bindings.skillKey(e.code))) return
        else if(bindings.active()&&bindings.editing()) bindings.edit()
        else bindings.escape()
        return
      }
      if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing) return
      const key = e.code
      const orderKey = /^(Digit|Numpad)[123]$/.test(key)
      if (!bindings.active() && !(bindings.counting() && (directions.includes(key) || orderKey))) return
      if(key==='KeyZ'&&!e.repeat){bindings.closeSkills();bindings.supply();return}
      if(key==='KeyI'||key==='KeyG'||key==='KeyT')bindings.closeSupply()
      if(bindings.active() && (key==='KeyI'||key==='ArrowLeft'||key==='ArrowRight') && (!e.repeat || key!=='KeyI') && bindings.skillKey(key)) {
        e.preventDefault()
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
      } else if (['KeyG', 'KeyT', 'Digit4', 'Numpad4'].includes(key) && !e.repeat) {
        e.preventDefault()
        if (key === 'KeyT') this.partyKey = 'held'
        else if (key === 'KeyG') {
          if (this.gKey !== 'up') return
          bindings.closeSkills()
          this.gKey = 'pending'
          this.gTimer = window.setTimeout(() => {
            if (this.gKey === 'pending' && bindings.active()) {
              this.gKey = 'open'
              bindings.projects(true)
            }
          }, 260)
        } else this.action({ pin: true })
      } else if (key==='KeyX' && !e.repeat) {
        e.preventDefault()
        bindings.edit()
      } else if (key === 'KeyF' && !e.repeat) {
        bindings.toggleAuto()
      } else if (orderKey && !e.repeat) {
        const order = ORDERS[Number(key.at(-1)) - 1]
        if (this.partyKey !== 'up') {
          this.partyKey = 'commanded'
          this.action({ squadOrder: order })
        } else if (this.gKey === 'open') this.choose(Number(key.at(-1)) - 1)
        else this.send(0, order)
      } else if (key === 'Equal' || key === 'Minus') bindings.zoom(key === 'Equal' ? 0.13 : -0.13)
    })
    window.addEventListener('keyup', (e) => {
      if (e.code === 'KeyG') {
        const tap = this.gKey === 'pending' && bindings.active()
        this.endG()
        if (tap) bindings.interact()
      }
      if (e.code === 'KeyT') {
        if (this.partyKey === 'held') this.dispatch()
        this.partyKey = 'up'
      }
      if (this.keys.delete(e.code) || this.buttons.delete(e.code)) this.send()
    })
    field.addEventListener('contextmenu', (e) => e.preventDefault())
    field.addEventListener(
      'wheel',
      (e) => {
        if (!bindings.active()) return
        e.preventDefault()
        bindings.zoom(clamp(-e.deltaY * (e.deltaMode ? 0.04 : 0.0016), -0.22, 0.22))
      },
      { passive: false },
    )
    window.addEventListener('pointerdown', (e) => {
      if (!bindings.active()) return
      const target = e.target as HTMLElement
      const action = target.closest<HTMLElement>('[data-skill]')
      if (action && action.getAttribute('aria-disabled')!=='true') {
        e.preventDefault()
        if (e.pointerType === 'touch') this.mouse = undefined
        this.down('skill' + e.pointerId, Button[action.dataset.skill as keyof typeof Button])
        return
      }
      const stick = target.closest<HTMLElement>('.stick')
      if (stick) {
        e.preventDefault()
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
      // A trackpad brushing the pointer must not override keyboard-only auto aim.
      if (!bindings.auto() || this.buttons.has('mouse0') || this.buttons.has('mouse2')) {
        this.mouse = { x: e.clientX, y: e.clientY }
      }
      if (this.buttons.has('mouse0') && !(e.buttons & 1)) this.buttons.delete('mouse0')
      if (this.buttons.has('mouse2') && !(e.buttons & 2)) this.buttons.delete('mouse2')
    })
    const release = (e: PointerEvent) => {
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
    window.addEventListener('mouseup', (e) => {
      if (this.buttons.delete('mouse' + e.button)) this.send()
    })
    window.addEventListener('blur', () => {
      this.reset()
      bindings.blur()
    })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.reset()
        bindings.blur()
      }
    })
    // Send edges immediately and a heartbeat for aim, movement and stale input expiry.
    window.setInterval(() => {
      if (bindings.active() && !document.hidden) this.send()
    }, 1000 / 30)
  }

  private endG() {
    window.clearTimeout(this.gTimer)
    if (this.gKey === 'open') this.callbacks.projects(false)
    this.gKey = 'up'
  }

  choose(index: number) {
    if (this.gKey !== 'open' || !this.callbacks.active()) return
    this.callbacks.choose(index)
    this.callbacks.projects(false)
    this.gKey = 'used'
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
    const march = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')
    const scale = march ? MARCH_SPEED / RUN_SPEED / Math.max(1, Math.hypot(dx, dy)) : 1
    return {
      dx: dx * scale,
      dy: dy * scale,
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

  action(action: Pick<Input, 'interact' | 'project' | 'expect' | 'edit' | 'pin' | 'dispatch' | 'squadOrder'>) {
    if (this.callbacks.active()) this.callbacks.send({ ...this.snapshot(), ...action })
  }
  dispatch(target?: Vec) {
    const cursor = this.mouse && this.callbacks.point(this.mouse.x, this.mouse.y)
    this.action({ dispatch: target ?? cursor ?? true })
  }
  keyboardAim() {
    this.mouse = undefined
    this.send()
  }
  reset() {
    this.callbacks.closeSkills()
    this.endG()
    this.releaseStick()
    this.partyKey = 'up'
    this.keys.clear()
    this.buttons.clear()
    this.mouse = undefined
    this.queuedOrder = undefined
    this.callbacks.send(neutral())
  }
}
