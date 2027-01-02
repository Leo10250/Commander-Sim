import { buildSeconds } from './buildCosts'
import type { Vec } from './model'
import { canWalk, clearWalk, inside, plot, streetPath } from './streetMap'

export const workSeconds=buildSeconds.tower
export const phases=[0,.18,.38,.6,.8,1]
export type StreetActor=Vec & {
  role:'king'|'guard'|'mage'|'worker'|'farmer'|'raider'
  face:'left'|'right'|'up'|'down'
  stride:number
  walking:boolean
  swing:number
  work:boolean
  path:Vec[]
  delay:number
  hp:number
}
function actor(role:StreetActor['role'],x:number,y:number,face:StreetActor['face']='down'):StreetActor{
  return {role,x,y,face,stride:0,walking:false,swing:0,work:false,path:[],delay:0,hp:2}
}

export type Shot = { origin:Vec; target:StreetActor; time:number; flight:number }
export type StreetEffect = Vec & { kind:'dust'|'stars'|'spark'|'slash'; start:number }
const dist=(a:Vec,b:Vec)=>Math.hypot(b.x-a.x,b.y-a.y)
const places=[[483,381],[457,381],[431,381],[483,400],[457,400],[431,400]]
const trips=[
  [[432,311],[620,350],[865,348],[625,360],[512,312],[403,322],[388,244],[590,240],[605,332]],
  [[372,492],[448,472],[462,356],[303,319],[253,354],[251,453]],
  [[565,467],[547,403],[336,355],[241,413],[312,398],[478,363]],
  [[654,486],[695,406],[680,347],[895,352],[704,360],[705,476]],
  [[267,318],[242,353],[374,344],[512,353],[530,435],[408,409]],
]
function direction(a:StreetActor,dx:number,dy:number){
  if(Math.abs(dx)+Math.abs(dy)<.01)return
  a.face=Math.abs(dx)>Math.abs(dy) ? dx<0?'left':'right' : dy<0?'up':'down'
}

export class Street {
  time=0
  hero=actor('king',518,354,'right')
  guards=places.map(([x,y])=>actor('guard',x,y,'right'))
  people=trips.map((route,i)=>({
    person:actor(i===0?'mage':'farmer',route[0][0],route[0][1]),route,index:0,
  }))
  crew=[actor('worker',607,345),actor('worker',699,374)]
  foes:StreetActor[]=[]
  shots:Shot[]=[]
  effects:StreetEffect[]=[]
  follow=true
  started:number|undefined
  phase=-1
  lastShot=-1
  kills=0
  wave=0
  nextRaid=Infinity
  pending=0
  destination?:Vec
  private moved=false
  private trail:Vec[]=[{x:this.hero.x,y:this.hero.y}]
  get built(){return this.started!==undefined}
  get progress(){return this.started===undefined ? 0 : Math.min(1,(this.time-this.started)/workSeconds)}
  get finished(){return this.progress>=1}
  get fighting(){return this.foes.length>0||this.pending>0}
  get archer(){return {x:plot.x+13,y:plot.y-67}}
  get locals(){return [this.hero,...this.guards,...this.people.map(p=>p.person),...this.crew]}
  private effect(kind:StreetEffect['kind'],p:Vec){
    this.effects.push({x:p.x,y:p.y,kind,start:this.time})
  }
  go(p:Vec){
    this.hero.path=streetPath(this.hero,p,this.built)
    this.destination=this.hero.path.at(-1)
  }
  formation(){
    this.follow=!this.follow
    for(const a of this.guards){a.path=[];a.delay=0}
  }
  // The crew ropes off the plot when the order is placed. An occupied plot
  // waits for the player. Non-player actors step out and repath around it.
  build(){
    if(this.built||inside(this.hero.x,this.hero.y,plot,5))return false
    this.started=this.time
    for(const a of this.locals){
      if(inside(a.x,a.y,plot,5))a.y=plot.y+6
      a.path=[]
      a.delay=0
    }
    this.destination=undefined
    this.crew.forEach((a,i)=>{
      a.path=streetPath(a,{x:plot.x+(i?35:-35),y:plot.y+3},true)
    })
    return true
  }
  attack(){
    if(this.hero.swing>0)return
    this.strike(this.hero,40)
    this.effect('slash',this.hero)
  }
  private strike(a:StreetActor,range:number){
    a.swing=.36
    const near=this.foes.filter(f=>f.hp>0&&dist(f,a)<range&&clearWalk(a,f,this.built))
    if(near.length)direction(a,near[0].x-a.x,near[0].y-a.y)
    for(const f of near)this.hit(f)
  }
  raid(){
    if(!this.finished||this.fighting)return
    this.pending=4
    this.wave++
    this.nextRaid=this.time+.4
  }
  private hit(a:StreetActor){
    if(a.hp<=0)return
    this.effect('spark',{x:a.x,y:a.y-12})
    if(--a.hp<=0){
      this.kills++
      this.effect('dust',a)
    }
  }
  private move(a:StreetActor,dx:number,dy:number){
    const x=a.x,y=a.y
    if(canWalk(x+dx,y,this.built))a.x+=dx
    if(canWalk(a.x,y+dy,this.built))a.y+=dy
    const d=Math.hypot(a.x-x,a.y-y)
    if(d>.0001){
      a.walking=true
      a.stride+=d*Math.PI/10
      direction(a,a.x-x,a.y-y)
    }
  }
  private advance(a:StreetActor,amount:number){
    while(a.path.length&&dist(a,a.path[0])<.15)a.path.shift()
    if(!a.path.length)return
    const p=a.path[0],k=Math.min(1,amount/dist(a,p))
    const dx=(p.x-a.x)*k,dy=(p.y-a.y)*k
    if(canWalk(a.x+dx,a.y+dy,this.built)){
      a.x+=dx;a.y+=dy
      a.walking=true
      a.stride+=Math.hypot(dx,dy)*Math.PI/10
      direction(a,dx,dy)
    }else a.path=[]
  }
  private patrol(dt:number){
    for(const trip of this.people){
      const {person:a,route,index}=trip
      if(a.delay>0)continue
      if(!a.path.length){
        const [x,y]=route[(index+1)%route.length]
        a.path=streetPath(a,{x,y},this.built)
        trip.index=(index+1)%route.length
      }
      this.advance(a,(a.role==='mage'?23:18)*dt)
      if(!a.path.length){a.delay=1.6;a.face='down'}
    }
    const h=this.hero
    if(h.walking)this.moved=true
    if(dist(this.trail[0],h)>3){
      this.trail.unshift({x:h.x,y:h.y})
      this.trail.length=Math.min(55,this.trail.length)
    }
    this.guards.forEach((g,i)=>{
      if(g.swing>0)return
      if(this.foes.some(f=>f.hp>0&&dist(g,f)<24)){this.strike(g,24);return}
      if(!this.moved||!this.follow)return
      if(g.delay<=0){
        const marker=this.trail[Math.min(this.trail.length-1,8+Math.floor(i/2)*7)]
        const t={x:marker.x,y:marker.y}
        const horizontal=Math.abs(marker.x-h.x)>Math.abs(marker.y-h.y)
        if(horizontal)t.y+=i%2?10:-10
        else t.x+=i%2?12:-12
        // Start from a two-rank formation before there is enough travel history.
        if(this.trail.length<9+Math.floor(i/2)*7){
          t.x=places[i][0];t.y=places[i][1]
        }
        if(!canWalk(t.x,t.y,this.built)){t.x=marker.x;t.y=marker.y}
        g.path=dist(t,g)>3?streetPath(g,t,this.built):[]
        g.delay=.12+i*.012
      }
      this.advance(g,dt*91)
      if(!g.path.length)g.face=h.face
    })
  }
  private construction(dt:number){
    const progress=this.progress
    if(!this.built)return
    const stage=phases.findLastIndex(n=>n<=progress)
    if(stage!==this.phase){
      this.phase=stage
      this.effect('dust',plot)
      if(this.finished){
        this.raid()
        this.effect('stars',{x:plot.x,y:plot.y-77})
        this.crew.forEach((a,i)=>{
          a.path=streetPath(a,i?{x:707,y:412}:{x:601,y:335},true)
        })
      }
    }
    this.crew.forEach((a,i)=>{
      this.advance(a,dt*49)
      a.work=!this.finished&&!a.walking&&!a.path.length
      if(a.work){
        a.face=i?'left':'right'
        if(Math.floor((this.time+i*.21)*2.3)!==Math.floor((this.time+i*.21-dt)*2.3))
          this.effect('spark',{x:a.x+(i?-10:10),y:a.y-10})
      }
    })
  }
  private defense(dt:number){
    if(this.pending&&this.time>=this.nextRaid){
      const f=actor('raider',960,342+this.pending%2*15,'left')
      f.path=streetPath(f,{x:630,y:f.y},true)
      this.foes.push(f)
      this.nextRaid=this.time+1.1
      this.pending--
    }
    for(const f of this.foes){
      this.advance(f,dt*32)
      if(!f.path.length)f.face='up'
    }
    if(this.finished&&this.time-this.lastShot>.78){
      const target=this.foes.find(f=>f.hp>this.shots.filter(s=>s.target===f).length&&dist(f,this.archer)<184)
      if(target){
        this.shots.push({origin:this.archer,target,time:0,flight:dist(target,this.archer)/310})
        this.lastShot=this.time
      }
    }
    this.shots=this.shots.filter(s=>{
      s.time+=dt
      if(s.target.hp<=0)return false
      if(s.time<s.flight)return true
      this.hit(s.target)
      return false
    })
    this.foes=this.foes.filter(f=>f.hp>0)
  }
  step(dt:number,dx=0,dy=0){
    this.time+=dt
    for(const a of [...this.locals,...this.foes]){
      a.walking=false
      a.delay-=dt
      a.swing=Math.max(0,a.swing-dt)
    }
    const h=this.hero
    if(dx||dy){
      const k=dt*78/Math.max(1,Math.hypot(dx,dy))
      h.path=[]
      this.destination=undefined
      this.move(h,dx*k,dy*k)
    }else{
      this.advance(h,dt*78)
      if(!h.path.length)this.destination=undefined
    }
    this.patrol(dt)
    this.construction(dt)
    this.defense(dt)
    this.effects=this.effects.filter(e=>this.time-e.start<.7)
  }
}
