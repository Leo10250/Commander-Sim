import { Button, FIELD, clamp, dist2, type Fighter, type Input, type Vec } from './model'
import { maxStamina } from './vitals'
import type { Basin } from './basin'
import type { WildheartView } from './wildheart'

// Flight uses the existing hero position so vision, orders and pursuits
// follow the rider. On landing, only then resolve ground collisions.
export const FLIGHT_SPEED=365
export const BURST_SPEED=722

export class DragonRider {
  private next=0
  private boost=0
  private bearing=0
  private soar=0
  private cooled=0
  constructor(private b:Basin,private v:WildheartView){}

  toggle(){
    const {b,v}=this,h=b.game.heroes[0],sky=b.journey!.sky,w=v.ally
    if(b.game.seatId!==b.journey!.roost.owner)return
    if(!w||v.stage!=='grown'||!h.hp||h.back||h.slot>=0||sky.held(h))return
    if(v.mounted){this.land();return}
    sky.cancel(w)
    sky.emit('ride',w,w,h,0,27,15,74)
    delete v.breath
    v.mounted=true
    v.boarded=b.game.tick
    h.invuln=Math.max(.48,h.invuln)
    h.act='idle'
    h.time=0
    w.x=h.x;w.y=h.y;w.dir=h.dir
  }

  land(){
    const {b,v}=this,h=b.game.heroes[0]
    if(!v.mounted||b.game.seatId!==b.journey!.roost.owner)return
    delete v.mounted
    delete v.jet
    delete v.boost
    b.constrain(h,0)
    b.journey!.sky.emit('gust',v.ally!,h,h,0,21,9,124)
    h.invuln=Math.max(h.invuln,.4)
    this.boost=0
  }

  control(h:Fighter,cmd:Input){
    const {b,v}=this,now=b.game.tick,w=v.ally!,sky=b.journey!.sky
    if(!v.mounted||h!==b.game.captain(b.journey!.roost.owner))return
    const move=Math.hypot(cmd.dx,cmd.dy)
    const dir=move?Math.atan2(cmd.dy,cmd.dx):h.dir
    const aim=cmd.aim??dir
    if((cmd.press&(Button.dash|Button.rush)) && !h.dash){
      this.boost=now+26;this.bearing=move?dir:aim
      v.boost=this.boost
      h.invuln=.45;h.dash=1.45
      this.soar=0
    }
    const fast=now<this.boost
    const direction=fast?this.bearing:dir
    const speed=(fast?BURST_SPEED:FLIGHT_SPEED)/60
    h.moving=fast || move>0
    if(h.moving){
      h.x=clamp(h.x+Math.cos(direction)*speed,35,FIELD.width-35)
      h.y=clamp(h.y+Math.sin(direction)*speed,35,FIELD.height-35)
    }
    const point=(a:number,d:number):Vec=>({x:h.x+Math.cos(a)*d,y:h.y+Math.sin(a)*d})
    if(fast && now>=this.soar){
      sky.emit('soar',w,h,point(direction,speed*12),0,12,5,32)
      this.soar=now+12
    }
    if((cmd.press&Button.bash) && !h.bash){
      h.bash=3
      sky.emit('gust',w,h,h,0,25,16,176)
      sky.burn(w,h,176,82,true,new Set())
      for(const m of b.creatures)if(m.hp && dist2(m,h)<176**2 && m.max<900)sky.carry(m,point(Math.atan2(m.y-h.y,m.x-h.x),195))
    }
    const firing=!!((cmd.press|cmd.held)&Button.attack) && now>=this.cooled
    if(firing && now>=this.next){
      const r=cmd.ground?clamp(Math.sqrt(dist2(h,cmd.ground)),80,339):300
      const to=point(aim,r),hit=new Set<object>()
      this.next=now+6
      v.jet={...to,at:now}
      sky.emit('breath',w,h,to,0,8,0,43)
      // Sweep the cursor to paint a line of flame. Near misses beside
      // the muzzle don't burn someone standing behind the rider.
      for(let d=24;d<r;d+=29)sky.burn(w,point(aim,d),26+13*d/r,42,true,hit)
      sky.burn(w,to,50,55,true,hit)
      h.stamina=Math.max(0,h.stamina-3)
      if(!h.stamina)this.cooled=now+90
    }
    if(v.jet && now-v.jet.at>=8)delete v.jet
    if(!firing)h.stamina=Math.min(maxStamina(h),h.stamina+.4)
    h.dir=v.jet?aim:h.moving?direction:aim
    h.act='idle';h.time=0
    w.x=h.x;w.y=h.y;w.dir=h.dir
  }
}
