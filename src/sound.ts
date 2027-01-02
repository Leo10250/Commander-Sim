import { alliedZone } from './view/playerColors'
import {TYPES, type Kind, type WorldEvent} from './game/content'
import {affected} from './game/skirmish'
import {SKILLS} from './game/skillRules'
import { clamp, dist2, type Frame, type Release, type Side, type Vec } from './game/model'
import type { SkyKind } from './game/dragonFlight'
import type { StandKind } from './game/stand'
import type { Rite } from './game/afterlife'
import type { Pulse } from './game/harvesters'
import type { Omen } from './game/forgotten'
import type { Salvo } from './game/sorties'
import { LEAF_BREAK } from './game/guardians'
import { visibility } from './game/vision'
import { ReleaseCursor, shotStyle } from './view/releaseFeed'
import type { Defeat } from './view/legendMoments'

// Optional output selection is not declared in this project's DOM types.
type SilentSink = { type: 'none' }
type OutputContext = AudioContext & {
  readonly sinkId?: string | SilentSink
  setSinkId?(id: string): Promise<void>
}

// Short, procedural combat cues. No external audio files or music are required.
export class Sound {
  private on=true
  get enabled(){return this.on}
  set enabled(value:boolean){
    this.on=value
    if (!this.master || !this.ctx) return
    const level = value ? 0.42 : 0
    if (this.connecting) this.master.gain.value = level
    else this.master.gain.setTargetAtTime(level, this.ctx.currentTime, .008)
  }
  private connecting = false
  private directOutput = false
  private ctx?: AudioContext
  private master?: GainNode
  private noise?: AudioBuffer
  private nextFall = 0
  private nextTroop = 0
  private pulse = 0
  private skyReady:Partial<Record<SkyKind,number>> = {}
  private standReady:Partial<Record<StandKind,number>> = {}
  private deadReady:Partial<Record<Rite,number>> = {}
  private harvestReady:Partial<Record<Pulse['kind'],number>> = {}
  private godReady:Partial<Record<Omen['kind'],number>> = {}
  private kinReady:Partial<Record<Salvo['action']|Salvo['kind'],number>> = {}
  private deckVolley = -1
  private rubbleReady:Partial<Record<'wind'|'throw'|'impact',number>> = {}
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
    this.pulse = 0
    this.skyReady = {}
    this.standReady = {}
    this.deadReady = {}
    this.harvestReady = {}
    this.godReady = {}
    this.kinReady = {}
    this.deckVolley = -1
    this.rubbleReady = {}
  }

  unlock() {
    if (!this.enabled || !window.AudioContext || this.connecting) return
    if (!this.ctx || this.ctx.state === 'closed') void this.open()
    else if (this.ctx.state === 'suspended') void this.ctx.resume().catch(() => {})
  }

  private async open() {
    // Opening the default device in the constructor can block the first input
    // for hundreds of milliseconds. Create the context inside the gesture,
    // then connect the default device asynchronously where supported.
    const options: AudioContextOptions & { sinkId?: SilentSink } = { latencyHint: 'interactive' }
    let c: OutputContext | undefined
    try {
      if (!this.directOutput && 'setSinkId' in window.AudioContext.prototype) options.sinkId = { type: 'none' }
      c = new window.AudioContext(options)
      const master = c.createGain()
      master.gain.value = 0.42
      master.connect(c.destination)
      const noise = c.createBuffer(1, c.sampleRate, c.sampleRate)
      const channel = noise.getChannelData(0)
      for (let i = 0; i < channel.length; i++) channel[i] = Math.random() * 2 - 1
      this.master = master
      this.noise = noise
      this.ctx = c
      if (typeof c.sinkId === 'object' && c.sinkId?.type === 'none' && c.setSinkId) {
        // Keep the first click queued while the output device comes online.
        this.connecting = true
        await c.suspend()
        await c.setSinkId('')
      }
      if (c.state === 'suspended') void c.resume().catch(() => {})
    } catch {
      // Audio is optional. Retry the normal device on the next gesture.
      this.directOutput = true
      this.ctx = undefined
      this.master = undefined
      this.noise = undefined
      void c?.close().catch(() => {})
    } finally {
      this.connecting = false
    }
  }

  private sweep(
    f: number,
    end: number,
    duration: number,
    volume: number,
    type: OscillatorType | 'noise' = 'sine',
    delay = 0,
    output: AudioNode = this.master!,
  ) {
    if (!this.enabled || !this.ctx || document.hidden) return
    const ctx = this.ctx
    const now = ctx.currentTime + delay
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.0001, now)
    env.gain.exponentialRampToValueAtTime(volume, now + Math.min(duration / 6, 0.014))
    env.gain.exponentialRampToValueAtTime(0.0001, now + duration)
    env.connect(output)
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

  private howl(delay:number,pitch:number,strength:number) {
    const ctx=this.ctx!, start=ctx.currentTime+delay
    const voice=ctx.createOscillator(),env=ctx.createGain()
    voice.type='triangle'
    voice.frequency.setValueCurveAtTime(Float32Array.from(
      [213,273,358,403,422,431,438,433,432,418,399,355,275,230],v=>v*pitch),start,.82)
    env.gain.setValueAtTime(.0001,start)
    env.gain.linearRampToValueAtTime(strength,start+.17)
    env.gain.linearRampToValueAtTime(strength*.68,start+.48)
    env.gain.exponentialRampToValueAtTime(.0001,start+.86)
    voice.connect(env).connect(this.master!)
    voice.start(start)
    voice.stop(start+.88)
  }

  private warSounds(f:Frame,side:Side,since:number) {
    const cues=f.basin?.journey?.warCues
    if(!cues)return
    const heard=new Set<string>()
    for(const c of cues) {
      // Emit separate beats on simulation time. Pausing or breaking the
      // charge silences the rest of the roll.
      const at=c.kind==='orcDrum'?c.at+Math.floor((f.tick-c.at)/18)*18:c.at
      if(at<=since || heard.has(c.kind) || dist2(f.heroes[side],c)>650**2 || visibility(f,side,c)!==2)continue
      heard.add(c.kind)
      switch(c.kind){
        case 'wolfHowl':
          this.howl(0,1,.16)
          this.howl(.17,1.31,.062)
          break
        case 'wolfLeap':
          this.sweep(520,2450,.18,.19,'noise')
          break
        case 'wolfFangs':
          this.sweep(910,75,.17,.52,'noise')
          this.sweep(110,53,.19,.18,'triangle')
          break
        case 'raidSmoke':
          this.sweep(1760,260,.51,.39,'noise')
          break
        case 'raidTrigger':
          this.sweep(1900,2180,.16,.15,'triangle')
          this.sweep(3400,3120,.14,.08,'sine',.06)
          break
        case 'raidSnap':
          this.sweep(4500,220,.14,.64,'noise')
          this.sweep(2240,1110,.2,.16,'triangle')
          break
        case 'raidFlare':
          this.sweep(490,1790,.41,.28,'noise')
          this.sweep(520,1540,.32,.09,'sine')
          break
        case 'raidBullet':
          this.sweep(2400,340,.14,.27,'noise')
          this.sweep(240,83,.1,.14,'triangle')
          break
        case 'orcDrum':
          this.sweep(156,54,.44,.61)
          this.sweep(341,111,.28,.33,'triangle')
          this.sweep(1300,175,.21,.38,'noise')
          break
        case 'orcRush':
          this.sweep(140,64,.33,.36,'triangle')
          this.sweep(950,179,.39,.44,'noise')
          break
        case 'orcBrace':
        case 'orcBreak':
          this.sweep(790,125,.31,.58,'noise')
          this.sweep(116,38,.42,.54)
          break
      }
    }
  }

  // A rasping voice through a resonant throat. The same call breaks
  // into a much deeper register as the hatchling grows.
  private cry(hz:number,level:number,seconds:number) {
    const ctx=this.ctx!, now=ctx.currentTime
    const voice=ctx.createOscillator(), throat=ctx.createBiquadFilter(), gain=ctx.createGain()
    voice.type='sawtooth'
    const bend=Float32Array.from({length:72},(_,i)=>{
      const t=i/71
      return hz*(.69+.59*Math.sin(Math.PI*t**.55)+.058*Math.sin(i*1.9)+.043*Math.cos(i*.7))
    })
    voice.frequency.setValueCurveAtTime(bend,now,seconds)
    throat.type='lowpass'
    throat.frequency.setValueAtTime(hz*3,now)
    throat.frequency.exponentialRampToValueAtTime(hz*8,now+seconds*.22)
    throat.frequency.exponentialRampToValueAtTime(hz*2,now+seconds)
    throat.Q.value=2.2
    gain.gain.setValueCurveAtTime(Float32Array.from([0,.72,1,.92,.69,.76,.54,.28,0],x=>x*level),now,seconds)
    voice.connect(throat).connect(gain).connect(this.master!)
    voice.start(now)
    voice.stop(now+seconds)
    this.sweep(1750,185,seconds,level*1.6,'noise')
  }

  private funeralSounds(f:Frame,side:Side,since:number){
    const v=f.basin?.journey?.afterlife
    if(!v)return
    const nearby=(p:{x:number;y:number})=>dist2(f.heroes[side],p)<550**2&&visibility(f,side,p)===2
    const bell=(hz:number,level:number)=>{
      this.sweep(hz,hz*.97,1.83,level)
      this.sweep(hz*2.04,hz*2.01,1.31,level*.52)
      this.sweep(hz*3.66,hz*3.62,.85,level*.31)
      this.sweep(1210,135,.29,level*.6,'noise')
    }
    // The toll comes from an actual tower, never from another player's fog.
    if(Math.floor(f.tick/384)>Math.floor(since/384)&&v.bells.some(b=>b.state==='black'&&nearby(b)))
      bell(127,.17)
    for(const q of v.cues){
      const k=q.kind,impact=q.at+q.wind
      const wind=f.tick<impact,at=wind?q.at:impact
      if(at<=since||(this.deadReady[k]??0)>at||(!nearby(q)&&!nearby({x:q.tx,y:q.ty})))continue
      this.deadReady[k]=at+(wind?Math.min(11,q.wind):k==='fall'?13:9)
      if(wind){
        if(k==='beam')this.cry(85,.21,.89)
        if(k==='raise'||k==='build'||k==='curse'){
          this.sweep(150,1180,.81,.21,'noise')
          this.sweep(73,278,.71,.09,'triangle')
        }
        if(k==='crush'||k==='shock')this.sweep(84,228,.49,.13,'triangle')
        continue
      }
      switch(k){
        case 'return':case 'crown':case 'bind':case 'claim':case 'build':
          bell(q.ally?311:104,.29)
          this.sweep(108,41,1.1,.34,'triangle')
          this.sweep(134,1960,.95,.28,'noise')
          break
        case 'beam':
          this.sweep(1720,82,q.wind?.82:.26,.39,'noise')
          this.sweep(268,56,.46,.14,'triangle')
          break
        case 'crush':case 'shock':
          this.sweep(128,36,.45,.43)
          this.sweep(792,80,.48,.47,'noise')
          break
        case 'raise':case 'call':case 'recall':case 'ward':case 'purify':
          this.sweep(318,q.ally?1450:91,.52,.085,'triangle')
          this.sweep(265,1070,.47,.17,'noise')
          if(q.radius>100)bell(q.ally?469:162,.17)
          break
        case 'fall':case 'sever':case 'burn':
          if(q.radius>100){bell(92,.35);this.cry(57,.27,1.32)}
          for(let i=0;i<3;i++){
            this.sweep(1540+i*471,330,.095,.19,'noise',i*.049)
            this.sweep(320+i*92,78,.115,.081,'triangle',i*.049)
          }
          break
        case 'siphon':case 'curse':
          this.sweep(872,148,.48,.1,'triangle')
          this.sweep(1730,138,.43,.22,'noise')
          break
        case 'bite':case 'grasp':
          this.sweep(1210,175,.116,.19,'noise')
          this.sweep(173,49,.12,.11,'triangle')
          break
        case 'volley':case 'sweep':
          this.sweep(1660,213,.164,.18,'noise')
          break
      }
    }
  }

  // All layers of a sound share a stereo position. Follow a projectile
  // across the field only when the listener can also see its destination.
  private spatial(f:Frame,side:Side){
    const h=f.heroes[side],ctx=this.ctx!
    const pan=(p:Vec)=>clamp((p.x-h.x)/430,-.8,.8)
    return (p:Vec,to?:Vec,duration=0)=>{
      const d=dist2(h,p)
      if(d>720**2 || visibility(f,side,p)!==2)return
      const level=1-Math.sqrt(d)/805
      const bus=ctx.createStereoPanner?.()
      if(bus){
        bus.connect(this.master!)
        bus.pan.setValueAtTime(pan(p),ctx.currentTime)
        if(to && visibility(f,side,to)===2)bus.pan.linearRampToValueAtTime(pan(to),ctx.currentTime+duration)
      }
      return (hz:number,end:number,time:number,volume:number,type:OscillatorType|'noise'='sine',delay=0)=>
        this.sweep(hz,end,time,volume*level,type,delay,bus)
    }
  }

  private bridgeBell(f:Frame,side:Side,since:number){
    for(const house of f.basin?.journey?.road?.bells??[]){
      if(house.lit===undefined||house.lit<=since||house.lit>f.tick)continue
      const ring=this.spatial(f,side)(house)
      if(!ring)continue
      // One bronze strike, heard at the tower when the runner sets out.
      ring(1960,340,.07,.14,'noise')
      ring(374,371,1.58,.23)
      ring(907,899,1.08,.14)
      ring(1574,1568,.45,.09)
    }
  }
  private walkingSounds(f:Frame,side:Side,since:number){
    const v=f.basin?.journey?.walking
    if(!v)return
    const voice=this.spatial(f,side),now=f.tick
    // Match the half-cycle of the two boots in walkingRealmArt.
    const stride=Math.floor(now/24)
    if(v.hp && v.moving && !v.knee && stride>Math.floor(since/24)){
      const foot=stride%2,step=voice({x:v.x+(foot?40:-40),y:v.y})
      if(step){
        // Even at walking speed the city settles twice, heel then rubble.
        step(foot?104:95,36,.46,v.aboard?.14:.21)
        step(545,87,.27,.22,'noise',.037)
        if(v.legs[foot])step(1430,1100,.26,.046,'triangle',.064)
      }
    }
    // The same welcome bell sounds softly when the families return a favor.
    for(const p of v.refuges){
      if(!p.target || p.aid===undefined || p.aid<=since || p.aid>now)continue
      const aid=voice(p.target)
      if(!aid)continue
      aid(745,726,.82,.066)
      aid(1767,1733,.55,.031)
      break
    }
    for(const c of v.cues){
      const k=c.kind,release=c.at+c.wind,wind=now<release
      if(!c.live || c.at>now || (wind?c.at:release)<=since)continue
      const volley=k==='bolt'||k==='flame'
      // Resolve emits a separate break where the strike really hit. A
      // broken limb can interrupt the windup and silence the whole blow.
      if(wind ? volley : k==='club'||k==='stomp'||k==='fall')continue
      if(volley && c.ally && c.at===this.deckVolley)continue
      // Group volleys of boulders, but always hear a shackle or arm give way.
      const rock=k==='throw'?(wind?'wind':'throw'):k==='break'&&!c.breakKind?'impact':undefined
      if(rock && (this.rubbleReady[rock]??0)>now)continue
      const flight=!wind && (k==='throw'||k==='cast'||k==='sail'||k==='ferry')
      const impact=k==='break' || (volley && !c.ally) || k==='mend'
      const play=voice(impact?c.to:c.from,flight?c.to:undefined,c.live/60)
      if(!play)continue
      if(rock)this.rubbleReady[rock]=now+6
      if(wind){
        const time=(release-now)/60
        if(k==='fall'){
          play(329,64,time,.19,'triangle')
          play(1650,105,time,.41,'noise')
          play(680,510,time,.072)
        }else{
          play(k==='stomp'?63:112,k==='cast'?621:264,time,.139,'triangle')
          play(k==='club'?2300:180,872,time,.24,'noise')
        }
        continue
      }
      if(volley && c.ally)this.deckVolley=c.at
      switch(k){
        case 'throw':case 'cast':
          play(1560,83,.55,.37,'noise')
          if(k==='cast')play(782,191,.49,.096,'triangle')
          else play(194,52,.28,.18,'triangle')
          break
        case 'break':{
          if(c.breakKind==='chain'){
            play(4860,476,.19,.52,'noise')
            for(const delay of [0,.054,.159])play(1856-3210*delay,740,.36,.12,'triangle',delay)
            play(131,36,.68,.26,'sine',.11)
            break
          }
          const fall=c.breakKind==='collapse',arm=c.breakKind==='arm'
          const mass=fall?1:arm?.65:clamp(c.radius/211,.36,.73)
          play(133,33,fall?1.29:.56,.65*mass)
          play(arm?3400:1230,83,.58,.65*mass,'noise')
          if(arm||fall)for(const t of (fall?[.11,.24,.42,.67]:[.056,.14])){
            play(2705-t*2300,196,.27,.31,'noise',t)
            play(190-t*93,45,.35,.23,'triangle',t)
          }
          break
        }
        case 'rise':
          if(c.radius>=240){
            // The keep answers the player's horn in a lower register.
            play(94,71,.86,.17,'triangle',.22)
            play(195,151,.79,.078,'sine',.22)
            break
          }
          if(v.rescued===c.at){
            play(62,151,1.27,.2,'triangle')
            play(174,2190,.93,.27,'noise')
          }
          play(413,406,1.52,.14,'sine',.13)
          play(1001,978,.97,.073,'sine',.13)
          break
        case 'sail':{
          const up=v.pilot===c.at
          play(up?262:1870,up?1870:262,c.live/60,.28,'noise')
          play(up?604:199,85,.19,.13,'triangle',up?.38:.27)
          break
        }
        case 'ferry':
          // Many little boots on the ramp. The destination rings its
          // welcome bell only for a family that made it to safety.
          for(const t of (c.seat===undefined?[0,.08,.19,.31]:[0,.065]))
            play(360+430*t,102,.137,.096,'triangle',t)
          if(c.seat===undefined && v.saved===c.at){
            play(745,726,1.26,.132,'sine',.21)
            play(1767,1733,.75,.067,'sine',.215)
          }
          break
        case 'bolt':
          if(!c.ally){
            play(271,69,.19,.146,'triangle')
            play(2650,378,.13,.17,'noise')
          }else if(v.culture==='machine'||v.culture==='forge'){
            for(const t of [0,.071])play(3800,168,.149,.258,'noise',t)
            play(214,65,.22,.139)
          }else play(2620,367,.24,.196,'noise')
          break
        case 'flame':
          play(1860,169,.49,.34,'noise')
          play(148,44,.34,.132,'triangle')
          break
        case 'mend':
          play(683,1430,.21,.047)
          break
      }
    }
  }

  private harvestSounds(f:Frame,side:Side,since:number){
    const v=f.basin?.journey?.harvest
    if(!v || (!v.effects.length && v.flight===undefined))return
    const voice=this.spatial(f,side),now=f.tick
    // Only the passenger hears this close, beating pair of tractor coils.
    if(side===0 && v.flight!==undefined && Math.floor(now/23)>Math.floor(since/23)){
      const ship=v.machines.find(m=>m.id===v.flight && m.hp)
      const hum=ship && voice(ship)
      if(hum){
        hum(142,93,.52,.088)
        hum(151,99,.49,.078)
      }
    }
    let minor=0
    for(const c of v.effects){
      const k=c.kind,release=c.at+c.wind,wind=now<release
      const wreck=k==='pulse' && !c.wind
      if(!c.life || now<c.at || (!wreck && now<(this.harvestReady[k]??0)))continue
      // A lock turns into a lift only on contact. The actual lift has its
      // own cue, so stepping clear never produces a false capture sound.
      if(!wind && (k==='lock'||k==='lift') && c.wind)continue
      const repeat=wind && (k==='lock'||k==='fuse'||k==='build')
      if(!repeat && (wind?c.at:release)<=since)continue
      const small=k==='shot'||k==='spark'||k==='mend'||k==='guard'||k==='scan'
      if(small && minor>=3)continue
      // Stamping is even. A failing reactor or narrowing beam accelerates.
      // Each beat requires a live cue so an interruption cuts the rest.
      let n=0
      if(repeat){
        const beat=(tick:number)=>Math.floor((k==='build'?5:6)*((tick-c.at)/c.wind)**(k==='build'?1:1.65))
        n=beat(now)
        if(since>=c.at && n===beat(since))continue
      }
      const aimed=k==='shot'||k==='scan'||k==='reflect'||k==='recall'
      const impact=!wind && (aimed||k==='shock'||k==='scorch'||k==='pulse'||k==='build')
      const target=k==='lift'||k==='lock'||k==='sever'||k==='fuse'||impact
      const play=voice(target?c.to:c,k==='lift'?c:wind&&aimed?c.to:undefined,Math.max(1,release-now)/60)
      if(!play)continue
      if(small)minor++
      this.harvestReady[k]=wind?Math.min(now+5,release):now+(small?12:8)
      const mill=c.role==='forge'
      if(wind){
        switch(k){
          case 'lock':
            play(367+n*105,691+n*124,.186,.125)
            play(376+n*106,744+n*123,.165,.084)
            break
          case 'lift':
            play(141,1790,.57,.155,'triangle')
            play(266,2930,.56,.31,'noise')
            break
          case 'build':
            play(n%2?297:176,61,.23,.205,'triangle')
            play(n%2?2500:910,198,.18,.26,'noise')
            if(n===3)play(880,4300,.41,.18,'noise',.072)
            break
          case 'fuse':
            play(2140,500,.087,.18,'noise')
            play(420+n*108,375+n*99,.15,.13,'triangle')
            break
          case 'pulse':case 'scorch':
            play(73,391,.75,.174,'triangle')
            play(k==='pulse'?86:2640,489,.82,.15,k==='pulse'?'sine':'noise')
            break
          case 'shock':
            play(260,760,.42,.112,'triangle')
            play(572,2900,.36,.193,'noise')
            break
          case 'reflect':
            play(3550,720,.13,.33,'noise')
            play(218,3040,.21,.132,'triangle')
            play(2500,168,.26,.1,'sine',.07)
            break
          default:
            play(1330,2460,.29,.064)
        }
        continue
      }
      switch(k){
        case 'scan':
          play(2290,676,.164,.078)
          break
        case 'sever':
          play(4310,316,.15,.37,'noise')
          play(1457,82,.32,.165,'triangle')
          break
        case 'guard':
          play(mill?1460:2924,mill?1410:1512,.32,.105)
          play(mill?650:133,390,.15,.155,'triangle')
          break
        case 'reflect':
          play(1910,270,.15,.245,'noise')
          play(251,63,.23,.133,'triangle')
          break
        case 'shot':
          play(1460,229,.164,.11,'triangle')
          break
        case 'recall':
          // The command switch, the horn's answer and each orbital strike.
          if(c.wind){
            play(2670,119,.27,.32,'noise')
            play(176,42,.34,.25)
          }else if(c.r<100){
            play(2470,495,.137,.172,'noise')
            play(556,v.mode==='hunt'?1750:v.mode==='guard'?117:764,.27,.116,'triangle')
          }else{
            play(161,1310,.74,.155)
            play(171,1280,.73,.092)
            play(2370,130,.45,.27,'noise',.16)
          }
          break
        case 'shock':case 'fuse':case 'scorch':case 'pulse':{
          const heavy=wreck||k==='fuse'
          play(147,31,heavy?.92:.48,heavy?.49:.31)
          play(k==='scorch'?3700:1290,113,heavy?.88:.53,heavy?.54:.38,'noise')
          if(k==='pulse' && !mill){
            play(683,74,wreck?1.32:.55,.158,'triangle')
            play(699,70,wreck?1.28:.54,.113)
          }else if(heavy){
            for(const t of [.11,.25,.46])play(2250-t*2300,169,.24,.294,'noise',t)
          }
          break
        }
        case 'mend':
          // Clamp on the wreck, then dump it into the forge.
          play(2390,540,.119,.214,'noise')
          play(mill?287:1350,mill?76:740,mill?.32:.16,mill?.174:.091,'triangle',.052)
          break
        case 'build':
          if(c.wind){
            play(136,39,.47,.32)
            play(1730,186,.49,.38,'noise')
            play(c.product==='wyrm'?1420:378,102,.58,.133,'triangle',.069)
          }else{
            play(730,98,.58,.18,'triangle')
            play(3380,231,.16,.28,'noise',.08)
          }
          break
        case 'freedom':
          if(mill||c.role==='walker'||c.role==='wyrm'||c.role==='drone'){
            play(229,63,.45,mill?.268:.11,'triangle')
            play(984,927,.98,mill?.118:.075,'sine',.113)
          }else{
            play(4160,1886,.173,.225,'noise')
            play(382,1720,.33,.126,'triangle')
            play(1603,1580,.84,.087,'sine',.123)
          }
          break
        case 'split':
          for(const t of [0,.084])play(2290,95,.26,.246,'noise',t)
          break
        case 'spark':
          play(3350,339,.162,.217,'noise')
          if(c.role==='cage'||c.role==='relay')play(938,79,.48,.148,'triangle')
          break
      }
    }
  }

  private godSounds(f:Frame,side:Side,since:number){
    const signs=f.basin?.journey?.forgotten?.signs
    if(!signs?.length)return
    const voice=this.spatial(f,side),now=f.tick
    for(const c of signs){
      const k=c.kind,release=c.at+c.wind,charging=now<release
      if(now<c.at||now<(this.godReady[k]??0))continue
      // The draw of the eclipse, gathering static and grinding masonry
      // stop on the exact simulation frame of a stun or interruption.
      let beat=0
      if(charging && (k==='eclipse'||k==='thunder'||k==='rebuild')){
        const n=(tick:number)=>Math.floor((k==='eclipse'?8:5)*((tick-c.at)/c.wind)**1.6)
        beat=n(now)
        if(since>=c.at && beat===n(since))continue
      }else if((charging?c.at:release)<=since)continue
      // Only sweep across the stereo field on travel. A distant blast
      // is heard at its actual point of impact, not at the caster.
      const travels=k==='veil'||k==='bolt'||k==='bind'||(charging&&k!=='echo')
      const target=!charging && !!c.wind && k!=='echo'
      const play=voice(target?c.to:c,travels?c.to:undefined,charging?.33:.16)
      if(!play)continue
      // Several towers, illusions, meteor marks or jumps of a single
      // lightning chain may fire together. Merge them into one sound.
      this.godReady[k]=charging?Math.min(now+6,release):now+(k==='meteor'?7:10)
      if(charging){
        switch(k){
          case 'echo':
            play(2160,2970,.28,c.ally?.035:.078)
            play(403,3300,.3,c.ally?.09:.185,'noise')
            break
          case 'thunder':
            play(2350+beat*600,670,.16,.24,'noise')
            play(460+beat*140,1660,.21,.063,'triangle')
            break
          case 'rise':case 'rebuild':
            play(370+beat*90,103,.36,.28,'noise')
            play(93,60,.24,.16,'triangle',.054)
            break
          case 'eclipse':
            play(92+beat*5,31,.46,.23)
            play(48,82+beat*12,.47,.114,'triangle')
            if(!beat)play(1040,144,1,.188,'noise')
            break
          case 'meteor':
            play(2300,336,.54,.088,'triangle')
            play(3400,950,.57,.21,'noise')
            break
          case 'crack':
            play(163,749,.44,.09,'triangle')
            play(133,2200,.43,.19,'noise')
            break
        }
        continue
      }
      const tone={mirror:893,architect:148,storm:623,sorcerer:370,overlord:83}[c.god]
      switch(k){
        case 'wake':case 'fall':{
          const wake=k==='wake'
          play(wake?51:168,wake?137:34,1.05,.34,'triangle')
          play(wake?389:2280,wake?1640:167,.92,.48,'noise')
          play(tone,wake?tone*1.19:tone*.38,1.26,.156)
          play(tone*1.06,wake?tone*1.21:tone*.31,1.17,.096,'sine',.073)
          break
        }
        case 'ascend':
          play(294,3570,.74,.28,'noise')
          play(tone,887,.88,.14,'triangle')
          play(932,910,1.45,.111,'sine',.14)
          play(1724,1713,1.25,.056,'sine',.19)
          break
        case 'guide':
          play(1630,1815,.39,.069)
          play(547,1300,.48,.097,'noise')
          break
        case 'shatter':
          play(4250,245,.25,.32,'noise')
          if(c.ally)play(204,54,.47,.29)
          for(const t of [0,.08,.154])play(tone+1880-4300*t,397,.27,.063,'triangle',t)
          break
        case 'echo':
          play(3970,609,.162,c.ally?.17:.33,'noise')
          play(c.weapon==='bow'?1642:920,93,.23,c.ally?.058:.118,'triangle')
          break
        case 'rise':case 'rebuild':
          play(179,48,.49,.262)
          for(const t of [0,.06,.137])play(1580-t*4201,123,.25,.32,'noise',t)
          break
        case 'thunder':
          play(5580,162,.21,.54,'noise')
          play(352,57,.87,.45,'noise',.058)
          play(139,34,.83,.318,'triangle',.07)
          break
        case 'bolt':
          if(c.god==='storm'){
            for(const t of [0,.05,.083])play(4680,913,.087,.245,'noise',t)
          }else play(tone*4,111,.208,.092,'triangle')
          break
        case 'veil':case 'decoy':
          play(1470,384,.24,.219,'noise')
          play(368,1890,.31,.175,'noise',.132)
          play(tone,tone*.54,.42,.082)
          break
        case 'bind':case 'release':
          // A taut wire winds tight or snaps loose.
          play(k==='bind'?201:1340,k==='bind'?970:275,.31,.124,'triangle')
          play(3200,171,.162,.204,'noise')
          break
        case 'eclipse':case 'crack':case 'meteor':{
          const eclipse=k==='eclipse'
          play(157,32,eclipse?1.31:.48,eclipse?.41:.203)
          play(2430,123,eclipse?1:.33,eclipse?.51:.34,'noise')
          if(eclipse)play(385,58,.89,.19,'triangle',.093)
          break
        }
      }
    }
  }

  private kinSounds(f:Frame,side:Side,since:number){
    const list=f.basin?.journey?.diaspora?.salvos
    if(!list?.length||!this.enabled)return
    const now=f.tick,voice=this.spatial(f,side)
    // A dozen companies can release on one horn. Let the combined strike
    // through first, then give two nearby techniques and one detail room.
    let techniques=2,details=1
    for(let pass=0;pass<3;pass++)for(const q of list){
      const a=q.action,k=q.kind
      const big=a==='chorus'||a==='rise'||a==='school'
      const spell=a==='spell'
      if(pass!==(big?0:spell?1:2)||(!big&&!(spell?techniques:details)))continue
      const release=q.at+q.wind,wind=now<release
      const key=spell?k:a
      if(q.at>now||(wind?q.at:release)<=since||now<(this.kinReady[key]??0))continue
      const launch=wind||a==='link'||a==='charge'||(spell&&k==='ironwing')
      const play=voice(launch?q:q.to,launch?q.to:undefined,wind?q.wind/60:.2)
      if(!play)continue
      this.kinReady[key]=wind?Math.min(release,now+8):now+(big?20:spell?13:9)
      if(!big){
        if(spell)techniques--
        else details--
      }
      if(wind){
        if(a==='chorus'){
          play(49,203,.98,.215,'triangle')
          play(230,2380,.97,.24,'noise')
          play(520,199,.91,.061,'sine',.08)
        }else{
          const metal=k==='steam'||k==='ironwolf'||k==='warden'||k==='skyaxe'
          play(metal?2020:256,metal?568:1710,Math.min(.46,q.wind/60),q.ally?.07:.15,'noise')
          if(!q.ally)play(metal?124:386,metal?227:810,.32,.06,'triangle')
        }
        continue
      }
      switch(a){
        case 'chorus':
          play(173,32,.97,.49,'triangle')
          play(3370,135,.76,.55,'noise')
          play(69,39,1.24,.36,'sine',.07)
          play(736,113,1.2,.34,'noise',.15)
          play(1120,886,1.44,.074,'sine',.12)
          break
        case 'school':
          play(623,221,.18,.209,'noise')
          play(937,902,.79,.099,'sine',.042)
          play(1497,1475,.69,.044,'sine',.053)
          break
        case 'rise':
          play(480,3340,.72,.256,'noise')
          play(205,923,.77,.104,'triangle')
          play(1274,1190,.81,.048,'sine',.13)
          break
        case 'link':
          play(k==='thunder'?4820:1920,429,.192,.152,'noise')
          play(923,237,.19,.046,'triangle')
          break
        case 'guard':
          play(1390,275,.23,.19,'noise')
          play(415,388,.73,.085)
          break
        case 'pulse':case 'strike':case 'charge':
          play(a==='charge'?1990:560,103,.21,.176,'noise')
          play(114,52,.23,.106)
          break
        case 'spell':switch(k){
          case 'skyaxe':
            for(const t of [0,.062,.128])play(1941,261,.22,.18,'noise',t)
            play(354,78,.29,.123,'triangle',.135)
            break
          case 'ironwolf':
            play(170,64,.28,.185,'triangle')
            play(1390,418,.21,.25,'noise',.03)
            play(1472,841,.27,.055,'sine',.089)
            break
          case 'mercy':
            play(1281,1256,.74,.074)
            play(632,613,.91,.097)
            play(360,1608,.48,.105,'noise',.09)
            break
          case 'blink':
            play(1070,109,.145,.124,'triangle')
            play(146,1381,.17,.084,'triangle',.086)
            play(173,2390,.23,.149,'noise')
            break
          case 'ironwing':
            play(3060,161,.2,.21,'triangle')
            play(3890,225,.28,.35,'noise')
            play(192,50,.42,.146,'sine',.05)
            break
          case 'steam':
            play(134,45,.36,.286,'triangle')
            play(470,77,.44,.35,'noise')
            play(1860,443,.5,.164,'noise',.11)
            break
          case 'relic':
            for(const pitch of [174,179,419,715])play(pitch,pitch*.98,.94,pitch<200?.103:.048)
            play(971,144,.19,.16,'noise')
            break
          case 'warden':
            play(92,58,.34,.193)
            play(1760,197,.32,.277,'noise')
            play(482,452,.46,.076,'triangle')
            break
          case 'garden':
            for(const t of [0,.087,.164])play(212+t*537,1080,.38,.159,'noise',t)
            play(349,603,.58,.083)
            break
          case 'thunder':
            for(const t of [0,.032,.09])play(5170,548,.125,.216,'noise',t)
            play(146,37,.46,.219,'triangle',.063)
            break
          case 'glass':
            for(const t of [0,.092]){
              play(3820,840,.17,.168,'noise',t)
              play(1891+t*820,1643,.37,.061,'sine',t+.03)
            }
            break
          case 'bolt':
            play(1780,326,.296,.159,'triangle')
            play(2560,338,.35,.214,'noise')
            play(153,43,.36,.173,'sine',.061)
            break
        }
      }
    }
  }

  private dragonSounds(f:Frame,side:Side,since:number) {
    const j=f.basin?.journey
    if(!j)return
    const d=j.dragon, h=f.heroes[side], now=f.tick
    if(d.stage==='carried' && d.heat>.2 && now>=this.pulse){
      // Two muffled heartbeats accelerate as cracks appear in the shell.
      this.pulse=now+Math.round(69-42*d.heat)
      this.sweep(135,57,.17,.14+.11*d.heat)
      this.sweep(104,55,.14,.15,'sine',.14)
      if(d.heat>.77)this.sweep(3210,405,.094,.14,'noise',.09)
    }
    if(d.breath && d.breath.at>since && dist2(h,d.breath)<490**2){
      this.cry(512,.07,.16)
      this.sweep(3250,246,.35,.36,'noise',.05)
    }
    if(d.mounted && Math.floor(now/42)>Math.floor(since/42)){
      this.sweep(612,88,.44,.25,'noise')
      this.sweep(74,40,.34,.12)
    }
    if(!j.skyCues)return
    let voices=0
    for(const c of j.skyCues){
      const kind=c.kind, impact=c.at+c.wind
      if(impact<=since || (c.at<=since && impact>now) || (this.skyReady[kind]??0)>now)continue
      const distance=Math.sqrt(dist2(h,c))
      if(distance>675 || visibility(f,side,c)!==2)continue
      const k=1-distance/890
      this.skyReady[kind]=now<impact?Math.min(impact,now+10):now+(kind==='soar'?28:10)
      // Windup and strike are heard only when their own frame arrives.
      // A broken wing can actually silence the fire it interrupted.
      if(now<impact){
        this.sweep(123,840,.55,.32*k,'noise')
        this.sweep(78,166,.42,.12*k,'triangle')
      }else switch(kind){
        case 'spark': this.cry(701,.055*k,.14); break
        case 'molt':
          if(c.source!==-1){
            this.sweep(3860,545,.08,.31*k,'noise')
            this.sweep(158,73,.19,.28*k,'triangle',.065)
          }else{
            this.cry(d.stage==='hatched'?228:97,.22*k,.83)
            this.sweep(121,38,.86,.43*k)
          }
          break
        case 'roar':
        case 'ride':
          this.cry(c.source===-1?97:68,.22*k,.83)
          this.sweep(121,38,.86,.43*k)
          break
        case 'breath':
        case 'strafe':
        case 'sweep':
          if(kind!=='breath')this.cry(79,.14*k,.59)
          this.sweep(2220,202,.57,.47*k,'noise')
          this.sweep(155,53,.43,.26*k,'triangle',.06)
          this.sweep(1330,190,.49,.38*k,'noise',.12)
          break
        case 'snatch':
        case 'rescue':
        case 'soar':
        case 'fall':
          this.sweep(222,1950,.42,.42*k,'noise')
          this.sweep(1830,92,.6,.46*k,'noise',.15)
          if(kind==='rescue')this.cry(176,.17*k,.51)
          break
        case 'tail':
        case 'gust':
          this.sweep(960,73,.46,.57*k,'noise')
          this.sweep(129,51,.33,.3*k)
          break
        case 'slam':
        case 'burst':
        case 'stagger':
          this.sweep(142,33,.61,.58*k)
          this.sweep(1710,86,.58,.66*k,'noise')
          if(kind==='stagger')this.cry(152,.14*k,.45)
          break
        case 'hoard':
          this.sweep(3270,2480,.32,.11*k,'triangle')
          this.sweep(1830,1800,.54,.1*k,'sine',.06)
          break
      }
      if(++voices>=3)break
    }
  }

  private standardSounds(f:Frame,side:Side,since:number) {
    const v=f.basin?.journey?.standard
    if(!v)return
    for(const e of v.sparks){
      if(e.at<=since || visibility(f,side,e)!==2)continue
      const d=Math.sqrt(dist2(f.heroes[side],e))
      if(d>710)continue
      const k=1-d/840
      switch(e.kind){
        case 'rise':case 'heir':
          // A staff driven into earth, two snaps of silk, a brass finial.
          this.sweep(170,39,.29,.4*k,'triangle')
          this.sweep(550,3020,.26,.32*k,'noise',.07)
          this.sweep(1760,570,.43,.29*k,'noise',.21)
          this.sweep(1572,1510,.89,.11*k,'sine',.32)
          if(e.kind==='heir')this.sweep(379,163,.91,.093*k,'triangle',.34)
          break
        case 'fall':
          this.sweep(1280,195,.36,.31*k,'noise')
          this.sweep(232,50,.26,.27*k,'triangle',.19)
          this.sweep(448,407,1.43,.119*k,'sine',.24)
          this.sweep(1024,953,.76,.068*k,'sine',.26)
          break
        case 'learn':case 'teach':
          // The tiny metallic snap of another honor hung on the hem.
          this.sweep(4650,1010,.13,.26*k,'noise')
          this.sweep(1820,1754,.63,.092*k)
          if(e.kind==='teach')this.sweep(750,693,1.26,.114*k,'sine',.09)
          break
        case 'anchor':
          this.sweep(320,41,.62,.58*k,'noise')
          for(const t of [0,.052,.114,.156])this.sweep(130+t*190,37,.25,.21*k,'triangle',t)
          break
        case 'last':case 'rally':
          this.sweep(140,46,.67,.43*k)
          this.sweep(130,1960,.67,.21*k,'noise')
          for(let i=0;i<5;i++){
            const t=i*.093
            this.sweep(171+i*11,62,.19,.15*k,'triangle',t)
            this.sweep(1270,170,.25,.21*k,'noise',t)
          }
          if(e.kind==='rally')this.sweep(640,120,1.34,.14*k,'triangle',.25)
          break
      }
    }
  }

  private formationSounds(f:Frame,side:Side,since:number) {
    const cues=f.basin?.journey?.stands
    if(!cues)return
    const h=f.heroes[side], now=f.tick
    let voices=0
    for(const c of cues){
      const kind=c.kind, launch=c.at+c.wind
      const draw=kind==='salvo' && now<launch
      const at=draw?c.at:launch
      if(at<=since || at>now)continue
      const d=Math.sqrt(dist2(h,c))
      if(d>600 || visibility(f,side,c)!==2)continue
      const k=1-d/730
      const ready=this.standReady[kind]??0
      // Shield and pike poses renew while locked. Only the first contact
      // clinks, even with a dozen overlapping front ranks on screen.
      if(kind==='lock' || kind==='brace')this.standReady[kind]=now+21
      else if(ready<=now)this.standReady[kind]=draw?Math.min(launch,now+16):now+(kind==='deflect'?10:20)
      if(ready>now || voices>=3)continue
      voices++
      switch(kind){
        case 'lock':
          this.sweep(315,79,.16,.13*k,'triangle')
          this.sweep(3010,790,.083,.32*k,'noise')
          this.sweep(1540,1420,.23,.055*k,'sine',.036)
          break
        case 'brace':
          this.sweep(770,106,.13,.24*k,'noise',.04)
          this.sweep(238,106,.09,.084*k,'triangle',.06)
          break
        case 'deflect':
          if(c.radius===LEAF_BREAK){
            this.sweep(2900,163,.23,.31*k,'noise')
            this.sweep(410,122,.095,.113*k,'triangle')
            this.sweep(1480,5270,.14,.18*k,'noise',.04)
            break
          }
          this.sweep(5350,780,.08,.33*k,'noise')
          this.sweep(2360,2040,.23,.066*k)
          this.sweep(1362,1320,.19,.04*k,'sine',.012)
          break
        case 'salvo':
          // The release only sounds if the bowmen survive the draw.
          if(c.flavor==='rifle'){
            if(draw)this.sweep(2150,810,.075,.2*k,'noise')
            else{
              this.sweep(6200,870,.115,.46*k,'noise')
              this.sweep(175,45,.23,.265*k,'triangle')
              this.sweep(1850,247,.22,.14*k,'noise',.073)
            }
          }else if(c.flavor==='sky'){
            this.sweep(draw?435:2150,draw?1750:610,draw?.12:.3,.089*k,'triangle')
            if(!draw)this.sweep(4000,185,.24,.27*k,'noise')
          }else if(draw){
            this.sweep(461,1680,.47,.19*k,'noise')
            this.sweep(297,603,.33,.044*k,'triangle',.08)
          }else{
            if(c.flavor==='flame')this.sweep(2400,91,.48,.31*k,'noise',.2)
            for(const delay of [0,.036,.082]){
              this.sweep(680-delay*1860,176,.14,.096*k,'triangle',delay)
              this.sweep(5600,640,.24,.188*k,'noise',delay)
            }
          }
          break
        case 'beat':
          this.sweep(179,57,.34,.31*k)
          this.sweep(1060,120,.18,.33*k,'noise')
          this.sweep(132,61,.25,.16*k,'triangle',.122)
          break
        case 'rush':
          this.sweep(1260,211,.46,.34*k,'noise')
          for(const delay of [0,.115,.192,.292])
            this.sweep(139+delay*88,49,.19,.146*k,'triangle',delay)
          break
        case 'thorns':
          this.sweep(132,2890,.52,.38*k,'noise')
          for(const delay of [0,.064,.147,.193])
            this.sweep(530+delay*5200,127,.094,.081*k,'triangle',delay)
          break
        case 'thornshot':
          this.sweep(750,240,.12,.078*k,'triangle')
          this.sweep(3480,665,.17,.18*k,'noise')
          break
        case 'shelter':
          this.sweep(375,927,.26,.076*k)
          this.sweep(460,3200,.36,.13*k,'noise')
          break
        case 'drag':
          this.sweep(1460,270,.38,.22*k,'noise')
          this.sweep(340,83,.11,.082*k,'triangle')
          this.sweep(1900,395,.35,.134*k,'noise',.19)
          break
        case 'mend':
          this.sweep(690,1450,.25,.093*k)
          this.sweep(2370,2097,.43,.046*k,'sine',.09)
          break
        case 'evacuate':
          // A cart creaks into motion under a small warning bell.
          this.sweep(1382,1354,.64,.093*k)
          this.sweep(395,165,.31,.079*k,'triangle',.093)
          this.sweep(752,108,.49,.29*k,'noise',.16)
          break
        case 'pledge':
          this.sweep(290,69,.34,.22*k,'triangle')
          this.sweep(470,2860,.47,.25*k,'noise')
          this.sweep(837,821,.86,.106*k,'sine',.098)
          this.sweep(2070,2025,.62,.052*k,'sine',.11)
          break
      }
    }
  }

  click() {
    this.sweep(680, 288, 0.08, 0.28, 'triangle')
    this.sweep(5300, 700, 0.07, 0.12, 'noise')
  }
  passStrike(kind:'swing'|'hurt'|'dash'|'clash'){
    if(kind==='hurt'){
      this.sweep(190,39,.21,.38)
      this.sweep(2200,140,.16,.31,'noise')
    }else if(kind==='dash')this.sweep(1100,135,.24,.3,'noise')
    else if(kind==='clash'){
      this.sweep(2200,310,.08,.13,'noise')
      this.sweep(1250,860,.12,.045,'triangle')
    }else{
      this.sweep(3300,220,.2,.25,'noise')
      this.sweep(310,62,.14,.14,'triangle')
    }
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
  defeat(kind: Defeat) {
    if (kind === 'veyr' || kind === 'nyx') {
      this.sweep(3280, 140, .62, .26, 'noise')
      this.sweep(1240, 107, .77, .16, 'triangle')
      for (const delay of [.2, .31, .46]) this.sweep(2520, 1990, .21, .095, 'sine', delay)
      return
    }
    const city = kind === 'mountain', landing = city ? .62 : .54
    this.sweep(city ? 171 : 372, 51, .74, .26, 'sawtooth')
    this.sweep(city ? 710 : 1510, 120, .65, .38, 'noise')
    this.sweep(143, 29, .79, .68, 'triangle', landing)
    this.sweep(1610, 63, .93, .48, 'noise', landing)
    if (city) for (const delay of [1.03, 1.18, 1.33]) {
      this.sweep(3600, 210, .33, .22, 'noise', delay)
      this.sweep(186, 42, .36, .32, 'triangle', delay)
    }
  }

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
    // The shrine trials can wake a guardian on the opening frame.
    if ((!last || last.round!==f.round) && f.tick<20 && !document.hidden)this.godSounds(f,self,-1)
    if (last && teamNow && last.round === f.round && f.tick > last.tick && f.tick - last.tick < 65 && !document.hidden) {
      this.warSounds(f,self,last.tick)
      this.dragonSounds(f,self,last.tick)
      this.formationSounds(f,self,last.tick)
      this.funeralSounds(f,self,last.tick)
      this.walkingSounds(f,self,last.tick)
      this.bridgeBell(f,self,last.tick)
      this.harvestSounds(f,self,last.tick)
      this.godSounds(f,self,last.tick)
      this.kinSounds(f,self,last.tick)
      this.standardSounds(f,self,last.tick)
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
      const warning = b.zones.find(z=>!alliedZone(f,self,z) && z.trail&&TYPES[z.trail].major && z.kind===TYPES[z.trail].attack&&affected(z,me,110)) ?? b.zones.find(
        (z) =>
          !alliedZone(f,self,z) &&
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
          const v=alliedZone(f,self,shot)?.13:.09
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
    // One impact per beat, even if a single cut caught a whole formation.
    const hits = f.contacts
    if (hits?.length) {
      const c = hits.find(k => k.force === 'heavy') ?? hits.find(k => k.hard) ?? hits[0]
      const heavy = c.force === 'heavy', shaft = c.force === 'arrow'
      const metal = c.hard || c.force === 'shield' || c.force === 'blade'
      const v = heavy ? .53 : shaft ? .24 : .34
      this.sweep(shaft ? 327 : 204, heavy ? 39 : 67, heavy ? .21 : .105, v, 'triangle')
      this.sweep(metal ? 5300 : 1870, metal ? 850 : 163, shaft ? .052 : .086, v, 'noise')
      if (metal) this.sweep(c.force === 'blade' ? 3180 : 2360, 1840, .19, .12, 'sine', .011)
      if (heavy || c.killed) this.sweep(102, 32, .21, .24, 'sine', .031)
    }
    for (const fx of f.fx) {
      if (dist2(fx, me) > 520 ** 2) continue
      const v = fx.side === self ? 1 : 0.58
      if (fx.moment === 'egg') {
        this.sweep(2160, 236, .21, .21, 'noise')
        this.sweep(153, 73, .19, .36, 'triangle', .11)
        this.sweep(127, 64, .2, .31, 'triangle', .28)
        continue
      }
      if (fx.moment === 'hatched') {
        for (const delay of [0, .08, .21]) this.sweep(4120, 350, .085, .35, 'noise', delay)
        this.sweep(517, 1580, .19, .17, 'triangle', .24)
        this.sweep(1580, 630, .31, .13, 'triangle', .4)
        continue
      }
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
