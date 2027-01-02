import { watchfires, IGNITE } from '../game/beacons'
import { visibility } from '../game/vision'
import { TILT, type Frame, type Side } from '../game/model'
import { say } from './insight'

// Coursed stone, copper brazier and embers share the field's two-pixel grid.
export function drawFires(g: CanvasRenderingContext2D,f:Frame,s:Side,z:number,reduced:boolean){
  const t=f.basin!.teams[s]
  for(const [i,p] of watchfires().entries()) {
    if(!visibility(f,s,p))continue
    const on=!!((t.fires??0)&(1<<i))
    const time=reduced?0:f.tick/60
    g.save()
    g.translate(Math.round(p.x),Math.round(p.y*TILT))
    const stroke=on?'#7ff4e2':'#ffc469'
    if(!on){
      g.strokeStyle='#ffda85ba'
      g.lineWidth=2/z
      g.setLineDash([7,6])
      g.beginPath()
      g.ellipse(0,0,IGNITE,IGNITE*TILT,0,0,2*Math.PI)
      g.stroke()
      g.setLineDash([])
    }
    const r=(x:number,y:number,w:number,h:number,c:string)=>{g.fillStyle=c;g.fillRect(x,y,w,h)}
    const ink='#1a243a'
    r(-28,-3,58,8,'#12203d5d')
    r(-21,-13,42,16,ink)
    r(-15,-42,30,39,ink)
    for(let j=0;j<5;j++) {
      const x=j%2?3:-5
      r(-13,-39+7*j,26,6,'#7c8295')
      r(-13,-39+7*j,8,5,'#cbc8bb')
      r(x,-39+7*j,2,6,'#3e445c')
    }
    r(-19,-9,38,9,'#60687c')
    r(-19,-10,38,3,'#e4dbc3')
    r(-22,-48,44,13,ink)
    r(-20,-46,40,8,'#bc6539')
    r(-20,-46,40,3,'#ffd97f')
    r(-5,-33,10,18,ink)
    r(-3,-31,6,13,stroke)
    const glow=g.createRadialGradient(0,-54,1,0,-54,on?66:30)
    glow.addColorStop(0,on?'#89fffdcc':'#fff4ad91')
    glow.addColorStop(1,'#fff2a500')
    g.fillStyle=glow
    g.fillRect(-66,-120,132,132)
    if(on){
      for(let j=-3;j<=3;j++){
        const height=Math.round(20-Math.abs(j)*4+5*Math.sin(10*time+j*2))
        r(4*j-2,-46-height,4,height,'#04bfb5')
        r(4*j-2,-46-height*.63,4,height*.63,'#bbfff6')
      }
      for(let j=0;j<7;j++) r(Math.sin(j*5+time)*14,-50-((j*16+time*21)%44),3,4,'#e1fff6')
    }else{
      g.translate(0,-63+Math.round(3*Math.sin(3*time)))
      g.rotate(Math.PI/4)
      r(-7,-7,14,14,ink)
      r(-5,-5,10,10,stroke)
      r(-2,-2,4,4,'#fffbd7')
    }
    g.restore()
    if(!on) {
      g.save()
      g.translate(p.x,p.y*TILT+23)
      g.scale(1/z,1/z)
      g.font='bold 14px system-ui'
      g.textAlign='center'
      const label=say('Watchfire · Enter to light','烽火台 · 进入点燃')
      const width=g.measureText(label).width+16
      g.fillStyle='#102134ee'
      g.fillRect(-width/2,-14,width,22)
      g.fillStyle='#ffdc91'
      g.fillText(label,0,2)
      g.restore()
    }
  }
}
