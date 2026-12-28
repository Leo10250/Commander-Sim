import {TYPES, type Kind, type WorldEvent} from './game/content'
import {affected} from './game/skirmish'
import {SKILLS} from './game/skillRules'
import { dist2, type Frame, type Release, type Side } from './game/model'
import { ReleaseCursor, shotStyle } from './view/releaseFeed'

// Short, procedural combat cues. No external audio files or music are required.
export class Sound {
  private on=true
  get enabled(){return this.on}
  set enabled(value:boolean){
    this.on=value
    if(this.master&&this.ctx)this.master.gain.setTargetAtTime(value?.42:0,this.ctx.currentTime,.008)
  }
  private ctx?: AudioContext
  private master?: GainNode
  private noise?: AudioBuffer
  private nextFall = 0
  private nextTroop = 0
  private warning = ''
  private threat = ''
  private income = -1
  private stage?: { round:number; era:number; tick:number; world:number }
  private event = ''
  private shots = new ReleaseCursor()

  reset() {
    this.shots.clear()
    this.stage = undefined
    this.warning = this.threat = this.event = ''
    this.income = -1
    this.nextFall = this.nextTroop = 0
  }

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

  thunder() {
    this.sweep(5800, 480, .16, .55, 'noise')
    this.sweep(195, 29, .72, .88, 'triangle', .04)
    this.sweep(680, 68, .96, .72, 'noise', .08)
    this.sweep(170, 39, .86, .44, 'noise', .24)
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
  private atmosphere(world:WorldEvent,volume:number){
    // Short independently synthesized environmental cues. Delayed taps
    // pass through the same mute control as every other sound.
    const sweep=this.sweep.bind(this)
    const v=volume*(world.active?1:.78)
    switch(world.name){
      case 'blood':
        sweep(415,72,1.95,v*.84,'noise')
        sweep(91,45,1.23,v*.64,'triangle')
        sweep(519,187,1.35,v*.28,'noise',.3)
        break
      case 'orcs':
        for(const wait of [0,.21,.68]){
          sweep(180,43,.31,v,'triangle',wait)
          sweep(1040,99,.24,v*.9,'noise',wait)
        }
        break
      case 'migration':
        sweep(125,43,1.14,v*.44,'sawtooth')
        sweep(1250,173,1.37,v,'noise')
        sweep(870,109,.93,v*.65,'noise',.16)
        break
      case 'invasion':
        sweep(402,73,1.49,v*.68,'triangle')
        sweep(411,81,1.32,v*.58,'sine')
        sweep(2598,174,.43,v*.37,'noise',.48)
        break
      case 'storm':case 'eruption':case 'boss':
        sweep(612,45,1.18,v,'noise')
        sweep(97,35,.85,v*.73,'triangle',.14)
        break
      case 'freeze':
        sweep(3621,658,.7,v*.74,'noise')
        sweep(1720,98,.31,v*.48,'noise',.23)
        break
      default:sweep(240,80,.77,v*.73,'triangle')
    }
  }
  // Short envelopes built from the same procedural sources as our guard
  // and parry cues. A released attack keeps its timbre across a body change.
  private release(e: Release, own: boolean) {
    const v = own ? 1 : 0.61
    const style = shotStyle(e)
    switch (e.variant) {
      case 'arrow':
      case 'pierce':
        if (style === 'javelin') {
          this.sweep(860, 155, 0.23, v * 0.42, 'noise')
          this.sweep(580, 134, 0.125, v * 0.18, 'triangle')
        } else {
          const hard = e.variant === 'pierce'
          this.sweep(hard ? 420 : 650, hard ? 126 : 234, hard ? 0.25 : 0.165, v * 0.32, 'triangle')
          this.sweep(2800, 800, 0.047, v * 0.32, 'noise')
          this.sweep(6250, 1880, 0.145, v * 0.18, 'noise', 0.018)
          if (style === 'flame') this.sweep(670, 2800, 0.235, v * 0.19, 'noise')
        }
        break
      case 'shot':
        switch (style) {
          case 'laser':
            this.sweep(1890, 194, 0.19, v * 0.27, 'triangle')
            this.sweep(3120, 140, 0.12, v * 0.08)
            break
          case 'magic':
            this.sweep(320, 1730, 0.19, v * 0.21, 'sine')
            this.sweep(2540, 4100, 0.15, v * 0.13, 'noise')
            break
          case 'acid':
            this.sweep(590, 74, 0.21, v * 0.26)
            this.sweep(1160, 183, 0.13, v * 0.38, 'noise')
            break
          default:
            this.sweep(4270, 230, 0.098, v * 0.64, 'noise')
            this.sweep(244, 51, 0.137, v * 0.41)
            if (e.kind === 'gunner') this.sweep(3100, 510, 0.06, v * 0.32, 'noise', 0.044)
        }
        break
      case 'shell':
        this.sweep(174, 53, 0.34, v * 0.42)
        if (style === 'laser' || style === 'magic') this.sweep(305, 1780, 0.36, v * 0.21, 'triangle')
        else if (e.kind === 'catapult') {
          this.sweep(270, 59, 0.17, v * 0.42, 'triangle')
          this.sweep(1120, 270, 0.16, v * 0.47, 'noise', 0.013)
        } else this.sweep(2660, 95, 0.385, v * 0.65, 'noise')
        break
      case 'slam':
      case 'charge':
      case 'spell':
        if (e.kind) this.major(e.kind, v * 0.21)
        break
      case 'impact':
        this.sweep(132, 30, 0.37, v * 0.62)
        this.sweep(1125, 63, 0.29, v * 0.56, 'noise')
        this.sweep(840, 163, 0.16, v * 0.19, 'noise', 0.12)
        break
      case 'ram':
      case 'shove':
        this.sweep(420, 97, 0.135, v * 0.43, 'noise')
        this.sweep(162, 64, 0.17, v * 0.31, 'triangle')
        break
      case 'heal':
        this.sweep(560, 1270, 0.21, v * 0.24)
        this.sweep(1130, 2260, 0.29, v * 0.09, 'triangle', 0.03)
        break
      case 'thrust':
        this.sweep(1740, 270, 0.144, v * 0.37, 'noise')
        this.sweep(510, 174, 0.125, v * 0.18, 'triangle')
        break
      case 'slash':
        this.sweep(3300, 220, 0.2, v * 0.52, 'noise')
        this.sweep(310, 62, 0.14, v * 0.28, 'triangle')
        break
    }
    if (e.outcome === 'wall') {
      this.sweep(225, 52, 0.24, v * 0.4, 'triangle')
      this.sweep(830, 139, 0.159, v * 0.41, 'noise')
    }
  }

  frame(f: Frame, self: Side) {
    const teamNow=f.basin?.teams[self]
    const last=this.stage
    this.stage=teamNow ? {round:f.round, era:teamNow.era, tick:f.tick,world:f.basin!.stage} : undefined
    const me = f.heroes[self]
    const live = this.shots.accept(f, (e) => {
      // Advance the cursor even if muted. Unmuting cannot replay history.
      if (!this.enabled || !this.ctx || document.hidden) return
      if (
        e.side !== self &&
        dist2(me, e) > 520 ** 2 &&
        (me.x - e.endX) ** 2 + (me.y - e.endY) ** 2 > 220 ** 2
      )
        return
      this.release(e, e.side === self)
      this.nextTroop = this.ctx.currentTime + 0.18
    })
    if (!this.enabled || !this.ctx) return
    if (last && last.round===f.round && teamNow && teamNow.era>last.era && f.tick-last.tick<90 && f.tick-teamNow.advanceAt<40) {
      // A rising metallic shimmer, distinct from the single reward bell.
      this.sweep(260,1810,0.48,0.16,'triangle')
      this.sweep(620,3600,0.44,0.12,'noise')
      this.sweep(1270,1240,0.67,0.11,'sine',0.22)
    }
    if(last&&teamNow&&last.round===f.round&&f.tick>last.tick&&f.tick-last.tick<90&&f.basin!.stage>last.world){
      // A bronze bell with a short rush of wind. Leave space for the
      // personal era sound on simultaneous transitions.
      const delay=teamNow.era>last.era?1.15:0
      this.sweep(598,558,.93,.16,'sine',delay)
      this.sweep(1260,1190,.6,.073,'sine',delay)
      this.sweep(970,167,1.1,.115,'noise',delay+.21)
    }
    if (last && teamNow && last.round === f.round && f.tick > last.tick && f.tick - last.tick < 65 && !document.hidden) {
      const { relic, legend, crown } = teamNow
      if (crown && crown.at > last.tick) {
        // The chest snaps open and the blades draw out one by one.
        this.sweep(247, 54, .28, .38, 'triangle')
        this.sweep(390, 3790, .47, .26, 'noise', .06)
        for (let i = 0; i < 3; i++) {
          this.sweep(790, 2370, .32, .18, 'triangle', .12 + i * .113)
          this.sweep(1810 + i * 11, 1805, .86, .10, 'sine', .21 + i * .113)
        }
      }
      if (crown?.volley && crown.volley.at > last.tick) {
        const heavy = crown.volley.heavy
        this.sweep(520, 4400, .16, .23, 'noise')
        this.sweep(2610, 470, heavy ? .42 : .25, .13, 'triangle', .06)
        if (heavy) this.sweep(190, 40, .44, .46, 'triangle', .07)
      }
      if (teamNow.chosenAt && teamNow.chosenAt > last.tick) {
        const tone = teamNow.primary === 'arcane' ? 1120 : teamNow.primary === 'industry' ? 490 : 185
        this.sweep(160, 43, .45, .17, 'triangle')
        this.sweep(170, tone * 2, .59, .13, 'noise')
        this.sweep(tone * 1.5, tone, .64, .09, 'sine', .09)
      }
      if (relic && relic.since > last.tick) {
        this.sweep(940, 2480, .34, .11, 'sine')
        this.sweep(3100, 1680, .48, .1, 'noise', .13)
      }
      if (legend && legend.since > last.tick) {
        this.sweep(131, 52, .62, .21, 'triangle')
        this.sweep(320, 4400, .82, .18, 'noise')
        this.sweep(1380, 1355, .71, .095, 'sine', .31)
      }
      if (legend && legend.cast > last.tick) {
        const impact = { phoenix: 200, storm: 3250, grave: 95, frost: 1500 }[legend.id]
        this.sweep(impact, impact * .2, .45, .19, 'triangle')
        this.sweep(legend.id === 'grave' ? 210 : 4400, impact, .68, .16, 'noise')
      }
    }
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
      if(key && key!==this.threat && !warning?.player && warning?.trail && TYPES[warning.trail].major)this.major(warning.trail,.16)
      else if (key && key !== this.threat) {
        this.sweep(128, 390, 0.29, 0.13, 'triangle')
        this.sweep(3800, 1900, 0.19, 0.1, 'noise')
      }
      this.threat = key
      // Sample one nearby attack. Leave cue space for a parry or major attack.
      const now=this.ctx.currentTime
      if(!warning&&now>this.nextTroop&&!document.hidden) {
        const shot=b.zones.find(z=>!z.player&&z.trail&&z.total-z.left<=.09&&dist2(me,z)<295**2)
        if(shot){
          this.nextTroop=now+.27
          const v=shot.owner===self?.13:.09
          switch(shot.trail){
            case 'rifle': case 'gunner': case 'artillery':
              this.sweep(2600,160,.115,v,'noise')
              if(shot.trail==='gunner')this.sweep(1950,195,.09,v,'noise',.064)
              break
            case 'stormRay':case 'laser':case 'interceptor':case 'aegisDrone':case 'plasma':
              this.sweep(1360,130,.17,v*.58,'triangle')
              break
            case 'tempest':case 'mage':case 'spellblade':case 'siegeMage':
              this.sweep(280,1230,.16,v*.54,'sine')
              break
            case 'sunwing':case 'fireBow':case 'fireDrake':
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
      const current=b.event
      const event=current?[f.round,current.serial,current.name,current.active].join('/'):''
      if(current && event!==this.event && (current.active?current.duration:current.warning)-current.left<1.1)
        this.atmosphere(current,.31)
      this.event=event
      if (live && team.gain && this.income !== team.gainAt && f.tick - team.gainAt < 15) this.bell()
      this.income = team.gainAt
    }
    if (!live) return
    for (const fx of f.fx) {
      if (dist2(fx, me) > 520 ** 2) continue
      const v = fx.side === self ? 1 : 0.58
      switch (fx.kind) {
        case 'dash':
          this.sweep(1100, 135, 0.24, v * 0.57, 'noise')
          break
        case 'cleave': {
          const spin = fx.amount === SKILLS.whirlwindReach
          this.sweep(4300, 300, spin ? .34 : .19, v * .56, 'noise')
          this.sweep(1800, 480, .18, v * .17, 'triangle', .025)
          if (spin) this.sweep(2400, 98, .28, v * .42, 'noise', .105)
          break
        }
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
