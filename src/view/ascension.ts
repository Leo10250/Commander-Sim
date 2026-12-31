import { CAMPS, SIDES, TILT, type Frame, type Vec } from '../game/model'
import { rankLabel } from './combatCard'
import type { Brush } from './art'
import { materials } from './legendArt'
import { invoke } from './legendFX'

// The wave follows living slots, including when an army is split across the map.
export class Ascension {
  private dress = [-999, -999]
  private rank = [-999, -999]
  accept(f:Frame, prev?:Frame) {
    if (!prev?.basin || !f.basin || prev.round!==f.round || f.tick<prev.tick || f.tick-prev.tick>90) {
      this.dress.fill(-999)
      this.rank.fill(-999)
      return
    }
    for(const s of SIDES) {
      const a=prev.basin.teams[s], b=f.basin.teams[s]
      if(b.era>a.era || b.phase>a.phase) this.dress[s]=f.tick
      if(b.mastery>a.mastery) this.rank[s]=f.tick
    }
  }
  draw(g:Brush, f:Frame, scale:number, quiet:boolean) {
    if(!f.basin) return
    for(const s of SIDES) {
      const t=f.basin.teams[s], h=f.heroes[s]
      if(t.legend) invoke(g,f,s,t.legend,scale,quiet)
      const awakening=t.legend ? f.tick-t.legend.since : Infinity
      const age=Math.min(f.tick-this.dress[s],awakening), rank=f.tick-this.rank[s]
      if(age>104 && rank>104) continue
      const tint=t.legend && awakening < 104 ? materials[t.legend.id].h : t.phase && t.primary==='arcane'?'#72ffff':t.phase && t.primary==='savage'?'#ff8a42':'#ffda6a'
      g.save()
      const pulse=(p:Vec, time:number, radius:number, color:string)=>{
        if(time<0 || time>=1) return
        const x=p.x,y=p.y*TILT
        const a=1-time
        const spread=quiet?radius:radius*(1-a**3)
        g.globalAlpha=.86*a
        g.strokeStyle=color
        g.lineWidth=Math.max(2/scale,4*a)
        g.beginPath()
        g.ellipse(x,y,spread,spread*TILT,0,0,Math.PI*2)
        g.stroke()
        if(quiet)return
        g.globalAlpha=.23*a
        g.fillStyle=color
        g.fillRect(x-5,y-110,10,108)
        for(let i=0;i<13;i++) {
          const angle=i*2.4
          const dx=x+Math.cos(angle)*spread*.75
          const dy=y+Math.sin(angle)*spread*TILT*.7-time*(45+i%4*22)
          g.globalAlpha=a
          g.fillStyle=i%2?color:'#fffce6'
          g.fillRect(dx-1.4,dy,2.8,6+i%3*4)
        }
      }
      if(age<104) {
        if (t.chosenAt && f.tick-t.chosenAt<104) {
          const elapsed = f.tick - t.chosenAt
          pulse(CAMPS[s],elapsed/104,154,tint)
          if (!h.back && h.hp) pulse(h,elapsed/104,170,tint)
        }
        if(t.legend && awakening<104){
          const p=materials[t.legend.id]
          pulse(CAMPS[s],awakening/103,157,p.a)
          if(!h.back && h.hp) {
            pulse(h,awakening/104,185,p.h)
            if(!quiet)pulse(h,(awakening-9)/90,161,p.a)
          }
        }
        for(const post of f.basin.buildings)
          if(post.owner===s && post.hp && !post.vacant && post.span===undefined)
            pulse(post,age/82,46,tint)
        g.fillStyle=tint
        for(let i=0;i<f.armies[s].length;i++) {
          const u=f.armies[s][i]
          if(!u.hp)continue
          const progress=(age-(quiet?0:i*13%28))/62
          if(progress<0 || progress>=1) continue
          const x=u.x, y=u.y*TILT-23-(quiet?0:progress*28)
          g.globalAlpha=1-progress
          g.fillRect(x-4,y-1,8,2)
          g.fillRect(x-1,y-6,2,12)
          if(!quiet && progress<.4) {
            g.globalAlpha=.4-progress
            g.fillRect(x-4,y+2,8,20)
          }
        }
      }
      if(h.hp && !h.back){
        pulse(h,age/81,85,tint)
        pulse(h,rank/74,60,'#ffcb44')
        if(!quiet) pulse(h,(rank-17)/68,78,'#fff6c8')
        if(rank<96 && t.adventurer){
          // Keep the new rank readable at army zoom. The player's crown is
          // earned separately in the world and means something else there.
          g.translate(h.x, h.y*TILT-48)
          g.scale(1/scale, 1/scale)
          g.globalAlpha=Math.min(1,(96-rank)/24)
          const y=-20-(quiet?0:Math.min(20,rank*.5))
          const label='↑ '+rankLabel(t.mastery)
          g.font='900 19px Barlow,"Microsoft YaHei",sans-serif'
          g.textAlign='center'
          g.lineJoin='round'
          g.strokeStyle='#121427'
          g.lineWidth=5
          g.strokeText(label,0,y)
          g.fillStyle='#ffdf78'
          g.fillText(label,0,y)
        }else if(rank<96){
          const y=h.y*TILT-64-(quiet?0:rank*.16)
          g.globalAlpha=Math.min(1,(96-rank)/24)
          g.fillStyle='#ffe68b'
          g.strokeStyle='#5a341f'
          g.lineWidth=2
          g.beginPath()
          g.moveTo(h.x-10,y)
          for(const [dx,dy] of [[-13,-14],[-5,-8],[0,-17],[5,-8],[13,-14],[10,0]])g.lineTo(h.x+dx,y+dy)
          g.closePath()
          g.stroke()
          g.fill()
        }
      }
      g.restore()
    }
  }
}
