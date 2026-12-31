import { clamp, STEP } from '../game/model'
import type { PassActor, PassBattle } from '../game/passBattle'
import { sampleTime, soldierPosition } from './frontierMotion'

// The pass receives the same alternate-tick snapshots as the kingdom.
// Interpolate bodies and their attached marks together. An attack, hazard
// or objective always uses its actual position and simulation tick.
export class PassMotion {
  private current?:PassBattle
  private view?:PassBattle
  private started=0
  private duration=0
  private moving:{body:PassActor;from:PassActor;to:PassActor}[]=[]

  reset(){
    this.current=this.view=undefined
    this.moving.length=0
    this.started=0
  }

  draw(p:PassBattle,now:number,paused=false):PassBattle {
    if(paused||p.outcome){
      this.reset()
      return p
    }
    if(this.current!==p){
      const previous=this.current
      this.current=p
      this.view=undefined
      this.moving.length=0
      const ticks=previous?p.tick-previous.tick:0
      this.started=sampleTime(this.started,ticks,now)
      if(!previous||!!p.foundry!==!!previous.foundry||ticks<=0||ticks>4)return p
      this.duration=ticks*STEP*1000
      const track=<T extends PassActor>(to:T,from?:T):T=>{
        if(!from?.hp||!to.hp||from.x===to.x&&from.y===to.y)return to
        const body={...to}
        this.moving.push({body,from,to})
        return body
      }
      const troops=p.troops.map((u,i)=>{
        const before=previous.troops[i]
        return before?.slot===u.slot?track(u,before):u
      })
      const foes=p.foes.map((u,i)=>{
        const before=previous.foes[i]
        return before?.site===u.site&&before.kind===u.kind?track(u,before):u
      })
      const hero=track(p.hero,previous.hero)
      const boss=track(p.boss,previous.boss)
      let siege=p.siege
      const command=siege?.command
      if(siege&&command?.train?.phase==='moving'){
        const train=track(command.train,previous.siege?.command?.train)
        if(train!==command.train)siege={...siege,command:{...command,train}}
      }
      if(this.moving.length)this.view={...p,hero,boss,troops,foes,siege}
    }
    if(!this.view)return p
    const alpha=clamp((now-this.started)/this.duration,0,1)
    if(alpha===1)return p
    for(const {body,from,to} of this.moving){
      const pos=soldierPosition(to,from,alpha)
      body.x=pos.x
      body.y=pos.y
    }
    return this.view
  }
}
