import {TYPES, type Kind} from './game/content'
import {affected} from './game/skirmish'
import { dist2, type Frame, type Side } from './game/model'

// Short, procedural combat cues. No external audio files or music are required.
export class Sound {
  enabled = true
  private ctx?: AudioContext
  private master?: GainNode
  private noise?: AudioBuffer
  private nextFall = 0
  private nextTroop = 0
  private warning = ''
  private threat = ''
  private income = -1
  private stage?: { round:number; era:number; tick:number }
  private event = ''
  unlock() {
    if (!this.enabled || !window.AudioContext) return
    if (!this.ctx) {
      const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' }))
      this.master = c.createGain()
      this.master.gain.value = 0.42
      this.master.connect(c.destination)
      this.noise = c.createBuffer(1, c.sampleRate, c.sampleRate)
      const channel = this.noise.getChannelData(0)
      for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
  }

  private sweep(
    f: number,
    end: number,
    duration: number,
    volume: number,
    type: OscillatorType | 'noise' = 'sine',
    delay = 0,
  ) {
    if (!this.enabled || !this.ctx || document.hidden) return
    const ctx = this.ctx
    const now = ctx.currentTime + delay
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, now)
    env.gain.exponentialRampToValueAtTime(volume, now + Math.min(duration / 6, 0.014))
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    env.connect(this.master!)
    let source: OscillatorNode | AudioBufferSourceNode, frequency: AudioParam
    if (type === 'noise') {
      const filter = ctx.createBiquadFilter()
      filter.type = 'bandpass'
      filter.Q.value = 0.8
      filter.connect(env)
      source = ctx.createBufferSource()
      source.buffer = this.noise!
      source.connect(filter)
      frequency = filter.frequency
    } else {
      source = ctx.createOscillator()
      source.type = type
      source.connect(env)
      frequency = source.frequency
    }
    frequency.setValueAtTime(f, now)
    frequency.exponentialRampToValueAtTime(end, now + duration * 0.86)
    source.start(now)
    source.stop(now + duration)
  }

  click() {
    this.sweep(680, 288, 0.08, 0.28, 'triangle')
    this.sweep(5300, 700, 0.07, 0.12, 'noise')
  }
  bell() {
    this.sweep(1080, 1030, 0.38, 0.18)
    this.sweep(1760, 1680, 0.18, 0.08)
  }

  private major(k:Kind, volume:number){
    switch(k){
      case 'tank':
        for(let j=0;j<3;j++)this.sweep(420,73,.16,volume,'noise',j*.073)
        this.sweep(88,195,.39,.69*volume,'sawtooth')
        break
      case 'dragon':
        this.sweep(125,62,.66,volume,'sawtooth')
        this.sweep(1270,218,.58,volume,'noise')
        break
      case 'wizard':
        this.sweep(414,1960,.53,volume,'sine')
        this.sweep(472,1948,.57,volume*.52,'triangle')
        break
      case 'ufo':
        this.sweep(1460,180,.41,volume,'triangle')
        this.sweep(985,420,.18,volume,'triangle',.21)
        break
      case 'troll': this.sweep(380,122,.42,volume,'noise');this.sweep(120,57,.3,volume,'triangle',.16);break
      case 'titan': this.sweep(86,47,.57,volume,'sawtooth');this.sweep(760,83,.44,volume,'noise');break
    }
  }
  frame(f: Frame, self: Side) {
    const teamNow=f.basin?.teams[self]
    const last=this.stage
    this.stage=teamNow ? {round:f.round, era:teamNow.era, tick:f.tick} : undefined
    if (!this.enabled || !this.ctx) return
    if (last && last.round===f.round && teamNow && teamNow.era>last.era && f.tick-last.tick<90 && f.tick-teamNow.advanceAt<40) {
      // A rising metallic shimmer, distinct from the single reward bell.
      this.sweep(260,1810,0.48,0.16,'triangle')
      this.sweep(620,3600,0.44,0.12,'noise')
      this.sweep(1270,1240,0.67,0.11,'sine',0.22)
    }
    const me = f.heroes[self]
    const enemy = f.heroes[1 - self]
    const signal = enemy.act === 'heavy' || enemy.act === 'rush' ? enemy.act : ''
    if (signal && signal !== this.warning && dist2(me, enemy) < 300 ** 2) {
      this.sweep(170, 650, 0.33, 0.12, 'triangle')
      this.sweep(1800, 5500, 0.38, 0.18, 'noise')
    }
    this.warning = signal
    if (f.basin) {
      const b = f.basin,
        team = b.teams[self]
      const warning = b.zones.find(z=>z.owner!==self && z.trail&&TYPES[z.trail].major && z.kind===TYPES[z.trail].attack&&affected(z,me,110)) ?? b.zones.find(
        (z) =>
          z.owner !== self &&
          z.total > 0.5 &&
          z.kind !== 'fire' &&
          z.kind !== 'ward' &&
          z.kind !== 'trap' &&
          (z.tx - me.x) ** 2 + (z.ty - me.y) ** 2 < (z.radius + 110) ** 2,
      )
      const key = warning ? warning.kind + warning.owner + '/' + warning.source : ''
      if(last&&last.round===f.round&&f.tick-last.tick<65 && !warning) {
        for(const s of [self,(1-self) as Side]){
          const q=b.teams[s],unit=f.armies[s][q.major]
          if(unit?.kind&&q.majorState.deployed>last.tick&&q.majorState.deployed<=f.tick){
            this.major(unit.kind,.072)
            break
          }
        }
      }
      if(key && key!==this.threat && warning?.trail && TYPES[warning.trail].major)this.major(warning.trail,.16)
      else if (key && key !== this.threat) {
        this.sweep(128, 390, 0.29, 0.13, 'triangle')
        this.sweep(3800, 1900, 0.19, 0.1, 'noise')
      }
      this.threat = key
      // Sample one nearby attack. Leave cue space for a parry or major attack.
      const now=this.ctx.currentTime
      if(!warning&&now>this.nextTroop&&!document.hidden) {
        const shot=b.zones.find(z=>z.trail&&z.total-z.left<=.09&&dist2(me,z)<295**2)
        if(shot){
          this.nextTroop=now+.27
          const v=shot.owner===self?.13:.09
          switch(shot.trail){
            case 'rifle': case 'gunner': case 'artillery':
              this.sweep(2600,160,.115,v,'noise')
              if(shot.trail==='gunner')this.sweep(1950,195,.09,v,'noise',.064)
              break
            case 'laser':case 'interceptor':case 'aegisDrone':case 'plasma':
              this.sweep(1360,130,.17,v*.58,'triangle')
              break
            case 'tempest':case 'mage':case 'spellblade':case 'siegeMage':
              this.sweep(280,1230,.16,v*.54,'sine')
              break
            case 'fireBow':case 'fireDrake':
              this.sweep(535,2250,.245,v,'noise')
              break
            case 'orcHunter':case 'thrower':
              this.sweep(760,200,.126,v*.7,'triangle')
              break
            case 'spitter':
              this.sweep(430,88,.19,v,'sine')
              this.sweep(800,185,.14,v*.64,'noise')
              break
          }
        }
      }
      const event = b.event?.name ?? ''
      if (event && event !== this.event) this.sweep(240, 80, 0.77, 0.17, 'sawtooth')
      this.event = event
      if (team.gain && this.income !== team.gainAt && f.tick - team.gainAt < 15) this.bell()
      this.income = team.gainAt
    }
    for (const fx of f.fx) {
      if (dist2(fx, me) > 520 ** 2) continue
      const v = fx.side === self ? 1 : 0.58
      switch (fx.kind) {
        case 'dash':
          this.sweep(1100, 135, 0.24, v * 0.57, 'noise')
          break
        case 'light':
        case 'heavy':
        case 'bash':
        case 'rush':
        case 'chop': {
          const big = fx.kind === 'heavy' || fx.kind === 'rush'
          this.sweep(big ? 1550 : 3300, 220, big ? 0.31 : 0.2, v * 0.52, 'noise')
          this.sweep(big ? 175 : 310, 62, 0.14, v * 0.28, 'triangle')
          break
        }
        case 'guard':
        case 'parry':
        case 'interrupt':
          this.sweep(3870, 820, 0.09, v * 0.45, 'noise')
          this.sweep(1080, 710, 0.16, v * 0.14, 'triangle')
          if (fx.kind === 'parry') this.bell()
          break
        case 'hit':
        case 'break':
        case 'siege':
          this.sweep(190, 39, 0.22, v * 0.72)
          this.sweep(2200, 140, 0.19, v * 0.64, 'noise')
          break
        case 'fall':
          if (this.ctx.currentTime > this.nextFall) {
            this.nextFall = this.ctx.currentTime + 0.11
            const close = dist2(me, fx) < 115 ** 2
            this.sweep(1350, 115, 0.15, close ? 0.39 : 0.095, 'noise')
            this.sweep(145, 46, 0.09, close ? 0.32 : 0.065)
          }
          break
        case 'horn':
          this.sweep(130, 194, 0.92, v * 0.19, 'sawtooth')
          this.sweep(132, 196, 0.93, v * 0.19, 'triangle')
          break
        case 'return':
        case 'perfect':
          this.bell()
          break
        case 'defeat':
          this.sweep(209, 28, 0.86, v * 0.65, 'triangle')
          this.sweep(1020, 150, 0.66, v * 0.48, 'noise')
      }
    }
  }
}
