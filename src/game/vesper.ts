import type { Basin } from './basin'
import type { Mob } from './content'
import type { SkyCue } from './dragonFlight'
import { clamp, FIELD, dist2, facing, type Side, type Vec } from './model'
import type { WildheartView } from './wildheart'

const along=(p:Vec,a:number,d:number)=>({
  x:clamp(p.x+d*Math.cos(a),39,FIELD.width-39),
  y:clamp(p.y+d*Math.sin(a),39,FIELD.height-39)
})

/** The nest is a place in the world. A hunt, a theft and a battle can
 * run into each other, with no transition to a separate boss arena. */
export class Vesper {
  private ready=0
  private pass=0
  private previous:number
  private brittle=0
  private grounded=0
  private chase=0
  private called=0
  private caller:Side=0
  private greeting=0
  private action?:SkyCue
  private struck=new Set<object>()
  private prey?:Mob
  constructor(private b:Basin,private m:Mob,private v:WildheartView){
    this.previous=m.hp
  }
  private get now(){return this.b.game.tick}
  private get sky(){return this.b.journey!.sky}

  private fly(p:Vec,speed:number){
    const m=this.m,d=Math.sqrt(dist2(m,p))
    if(d<1)return
    m.dir=facing(m,p)
    Object.assign(m,along(m,m.dir,Math.min(speed,d)))
  }
  private start(kind:SkyCue['kind'],to:Vec,wind:number,live:number,linger:number,radius:number){
    this.struck.clear()
    this.action=this.sky.emit(kind,this.m,this.m,to,wind,live,linger,radius,this.prey)
    this.m.dir=facing(this.m,to)+(kind==='tail'?Math.PI:0)
  }
  private flame(p:Vec,r:number,power:number){
    const {m,v}=this
    this.sky.burn(m,p,r,v.warden?184:power,!!v.warden,this.struck)
    if(v.stage==='carried' && !this.struck.has(v) && dist2(v.egg,p)<(r+20)**2){
      this.struck.add(v)
      v.heat=Math.min(1,v.heat+.4)
      this.sky.emit('molt',m,v.egg,v.egg,0,14,12,22)
    }
  }
  private knock(at:Vec,r:number,power:number){
    const {m,b,sky}=this
    sky.emit('slam',m,at,at,0,22,12,r)
    sky.burn(m,at,r,power,false,new Set())
    b.game.army.nearby(at,r,u=>sky.carry(u,along(u,facing(at,u),32)))
    for(const h of b.game.fighters)
      if(!h.side && h.hp && h.act!=='dash' && dist2(h,at)<r*r)sky.carry(h,along(h,facing(at,h),26))
  }
  private act(c:SkyCue){
    const {m,now}=this,age=now-c.at-c.wind
    const end={x:c.tx,y:c.ty},theta=facing(c,end)
    if(age<0)return
    const t=Math.min(1,age/c.live)
    if(c.kind==='sweep'||c.kind==='tail'){
      const arc=c.kind==='tail'?Math.PI:Math.PI*2/3
      const a=theta+(t-.5)*arc
      m.dir=a+(c.kind==='tail'?Math.PI:0)
      for(let r=25;r<=c.radius;r+=28)this.flame(along(m,a,r),c.kind==='tail'?27:39,c.kind==='tail'?51:86)
    }else{
      const k=c.kind==='fall'?t*t:t
      m.x=c.x+(end.x-c.x)*k
      m.y=c.y+(end.y-c.y)*k
      if(c.kind==='strafe')this.flame(m,c.radius,89)
      if(c.kind==='snatch' && this.prey?.hp)this.sky.carry(this.prey,m)
    }
    if(t<1)return
    if(c.kind==='fall')this.knock(m,c.radius,64)
    if(c.kind==='snatch' && this.prey?.hp){
      this.b.wild.clash(this.prey,175)
      this.sky.emit('slam',m,m,m,0,18,10,65)
    }
    this.prey=undefined
    this.action=undefined
    this.ready=now+(c.kind==='fall'?70:47)
  }
  private interrupt(){
    const {m,sky}=this
    sky.cancel(m)
    this.action=this.prey=undefined
    this.brittle=0
    this.grounded=this.now+126
    this.ready=this.grounded+32
    sky.emit('stagger',m,m,m,0,126,0,69)
    sky.emit('slam',m,m,m,0,21,14,86)
  }

  // On the first hatching the mother leaves the hostile roster. Turn
  // the old body out like a departed traveller so cached targets release it.
  accept(){
    const {m,v,sky}=this
    if(!m.hp || v.warden)return
    this.action=this.prey=undefined
    sky.cancel(m)
    this.m={...m}
    m.hp=0
    v.warden=this.m
    v.hunting=false
    this.greeting=this.now+130
    this.b.teams[0].horn=100
    sky.emit('roar',this.m,this.m,v.egg,0,30,18,88)
  }

  call(){
    if(!this.v.warden)return
    this.caller=this.b.game.seatId
    this.called=this.now+930
    this.greeting=0
    const w=this.v.ally!
    this.sky.emit('roar',w,w,w,0,30,15,100)
  }

  private watch(){
    const {v,m,b,now}=this,h=b.game.captain(this.caller)
    if(this.action)return this.act(this.action)
    if(now<this.called && h.hp){
      // She has to cross the real map. Even an unanswered call brings
      // her overhead to circle until she spots a target.
      if(dist2(h,m)>373**2){
        this.fly(h,49)
        return
      }
      let target:Vec|undefined,best=386**2
      const consider=(p:Vec & {hp:number})=>{
        const d=dist2(h,p)
        if(p.hp && d<best){best=d;target=p}
      }
      b.game.army.nearby(h,386,consider,1)
      consider(b.game.heroes[1])
      if (b.game.kingdoms==='war' && b.game.partner) {
        consider(b.game.partner)
        b.game.army.nearby(h,386,u=>{ if ((u.captain??0)!==this.caller) consider(u) },0)
      }
      for(const mob of b.creatures)consider(mob)
      if(target){
        this.start('strafe',along(m,facing(m,target),Math.sqrt(dist2(m,target))+195),21,54,72,95)
        this.called=0
      }else this.fly(along(h,now/86,195),15)
    }else if(now<this.greeting){
      const wing=v.ally!
      if(dist2(m,wing)>173**2)this.fly(wing,22)
      else m.dir=facing(m,wing)
    }else this.fly(along(v.nest,now/171,262),16)
  }

  advance(){
    const {m,v,b,now,sky}=this
    const theft=v.stage==='carried',home=v.stage==='lost'?v.egg:v.nest
    const h=theft?b.game.heroes[0]:b.game.nearestHero(0,m)
    const finder=b.game.nearestHero(0,v.gold)
    if(v.plundered===undefined && finder.hp && !finder.back && dist2(finder,v.gold)<54**2){
      v.plundered=now
      b.game.asCaptain(b.game.ownerOf(finder),()=>b.journey!.treasures.plunder(v.gold))
      sky.emit('hoard',m,v.gold,v.gold,0,54,26,80)
      this.chase=now+710
    }
    if(v.warden)return this.watch()
    if(!m.hp){
      if(v.mother!==undefined){
        delete v.mother
        this.action=undefined
        sky.cancel(m)
        v.hunting=false
      }
      return
    }
    const wounds=this.previous-m.hp
    this.previous=m.hp
    // On a living road other hunters can wound Vesper before the player
    // even sees her. Don't send her across the map to punish a stranger.
    if(wounds>0 && (!b.journey?.opening || now<this.chase || dist2(h,m)<700**2))
      this.chase=Math.max(this.chase,now+340)
    if(now<this.grounded)return
    this.brittle=Math.max(0,this.brittle-.55)+wounds
    if(this.brittle>=195 || !b.wild.free(m))return this.interrupt()
    if(now===this.grounded)sky.emit('gust',m,m,m,0,24,8,125)
    if(this.action)return this.act(this.action)
    const pursuit=theft || now<this.chase
    v.hunting=!pursuit && now%1380<556
    if(v.hunting){
      const a=now/191
      const q=b.creatures.find(u=>u.hp && (u.kind==='wolf'||u.kind==='raider'||u.kind==='invader') && dist2(m,u)<176**2)
      if(!q || now<this.ready){
        this.fly(along(home,a,535),10)
      }else if(dist2(q,m)>32**2)this.fly(q,17)
      else{
        this.prey=q
        this.start('snatch',along(m,facing(m,home),208),0,48,10,41)
      }
      return
    }
    if(!h.hp || (!pursuit && dist2(h,home)>332**2)){
      this.fly(along(home,now/169,133),9)
      return
    }
    const d=Math.sqrt(dist2(m,h)),a=facing(m,h)
    if(d>269){this.fly(h,pursuit?18:12);return}
    if(now<this.ready)return
    // Passes cut the escape route. The sweep punishes circling the same
    // way forever. A grab or wing break can interrupt either commitment.
    const phase=this.pass++%4
    if((theft && (phase===0 || phase===2)) || (!theft && phase===2)){
      this.start('strafe',along(m,a,d+197),34,46,84,59)
    }else if(phase===3 && d<95){
      this.start('tail',h,24,24,11,123)
    }else if((!theft && phase===0) || phase===3){
      this.start('fall',h,37,22,7,97)
    }else this.start('sweep',h,39,62,18,301)
  }
}
