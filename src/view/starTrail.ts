import { TILT, type Frame, type Vec } from '../game/model'
import { outlet, reach } from '../game/starAge'
import { say } from '../i18n'
import { peopleSheets } from './starDistrict'

export function paintStarTrail(g:CanvasRenderingContext2D,f:Frame,z:number,reduced:boolean){
  const v=f.basin!.starAge!,q=v.quest,h=f.heroes[0],t=reduced?0:f.tick/60
  const gold='#ffdc7d',cyan='#94fff7'
  const point=(p:Vec)=>g.translate(p.x,p.y*TILT)
  const ring=(p:Vec,r:number,color:string)=>{
    g.save()
    point(p)
    g.beginPath()
    g.ellipse(0,0,r,r*TILT,0,0,Math.PI*2)
    g.fillStyle=color+'1f';g.fill()
    g.strokeStyle=color;g.lineWidth=2;g.stroke()
    g.restore()
  }
  const label=(p:Vec,title:string,offset=66)=>{
    g.save()
    point(p)
    g.scale(1/z,1/z)
    g.font='bold 14px system-ui'
    g.textAlign='center'
    const w=g.measureText(title).width+22,y=-offset*z
    g.fillStyle='#131831eb'
    g.beginPath();g.roundRect(-w/2,y-17,w,25,9);g.fill()
    g.fillStyle=gold;g.fillText(title,0,y)
    g.restore()
  }
  g.save()
  if(v.phase==='mentor'){
    const p=q.mentor
    ring(p,50+4*Math.sin(t*2),cyan)
    label(p,say('Esen · Sage','贤者 · 伊森'))
    g.save()
    point(p)
    if(peopleSheets[3]){
      g.imageSmoothingEnabled=true
      g.drawImage(peopleSheets[3],-27,-54,54,54)
    }else{
    g.scale(2,2)
    const colors:Record<string,string>={d:'#251f43',w:'#f8eed8',s:'#b8b3c3',g:gold,t:'#157375',a:cyan,f:'#ae664b'}
    const rows=[
      '     swwws     a ','    swwwwws   aga','    swffffs    g ','    swdfdfw    g ',
      '    ssfffss    d ','  ggtwswswtgg  g ',' gtttgwwwgtttg g ',' ttttdgsgdttttfg ',
      ' ttgtdtatdtgtt g ','  fttdgsgdttt  g ','   gtdtttdtg   g ','   tgdtttdgt   g ',
      '  tttdtttdttt  g ','  ggggggggggg  g ','   ddd   ddd   d ']
    rows.forEach((row,j)=>[...row].forEach((k,i)=>{
      if(k!==' '){g.fillStyle=colors[k];g.fillRect((i-7)*1.5,(j-15)*1.5,1.6,1.6)}
    }))
    }
    g.restore()
  }
  if(v.phase==='core'&&!q.carrier){
    const p=q.drop??q.stone
    ring(q.ruin,91,'#d7b1ff')
    if(q.drop){
      label(p,say('Core · Approach','晶核 · 靠近拾取'))
      g.save();point(p);g.translate(0,-29+Math.sin(t*4)*5);g.rotate(Math.PI/4)
      g.fillStyle='#6955be';g.fillRect(-13,-13,26,26)
      g.fillStyle=cyan;g.fillRect(-10,-10,20,20)
      g.fillStyle='#fff';g.fillRect(-10,-10,8,8)
      g.restore()
    }else label(p,say('Core guardian','遗迹守卫'),94)
  }
  if(q.group)label(q.group,q.group.name+(q.carrier==='group'?say(' · Core',' · 护送晶核'):say(' · Patrol',' · 远征队')),58)
  if(v.phase==='trial')label(outlet(v),matchMedia('(pointer:coarse)').matches?say('Cast here','在此施法'):say('Y · Channel','Y · 注入星力'))
  const target=v.phase==='mentor'?q.mentor:v.phase==='core'?(q.carrier==='hero'&&v.auto&&q.group?q.group:q.carrier?v:q.drop??q.stone):
    v.phase==='trial'?outlet(v):v.era===2?v:undefined
  if(target&&(!v.auto||q.carrier==='hero'||v.phase==='trial'||v.era===2)){
    const x=target.x-h.x,y=(target.y-h.y)*TILT,d=Math.hypot(x,y)
    if(d>90){
      g.save();point(h);g.rotate(Math.atan2(y,x))
      for(let i=1;i<7;i++){
        const a=44+i*21+(reduced?0:t*21%21)
        if(a>d-18)break
        g.fillStyle='#42283f';g.fillRect(a-2,-4,8,8)
        g.fillStyle=gold;g.fillRect(a,-2,4,4)
      }
      g.translate(Math.min(192,d-16),0)
      g.beginPath();g.moveTo(10,0);g.lineTo(-10,-10);g.lineTo(-6,0);g.lineTo(-10,10);g.closePath()
      g.lineWidth=4;g.strokeStyle='#472640';g.stroke();g.fillStyle=gold;g.fill()
      g.restore()
    }
  }
  const elapsed=f.tick-v.castAt
  if(v.flare&&elapsed<34){
    const r=reach(v)*(reduced?1:Math.min(1,(elapsed+4)/23))
    ring(v.flare,r,cyan)
    ring(v.flare,r*.84,'#aba5ff')
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6+t
      const x=v.flare.x+r*Math.cos(a),y=(v.flare.y+r*Math.sin(a))*TILT
      g.fillStyle=gold;g.fillRect(x-2,y-9,4,18);g.fillRect(x-7,y-2,14,4)
    }
  }
  if(v.raised&&!reduced&&f.tick-v.raised<600){
    for(let i=0;i<6;i++){
      const age=((f.tick-v.raised+i*37)%130)/130
      g.globalAlpha=1-age
      g.fillStyle=[cyan,gold,'#f1afff'][i%3]
      for(let j=0;j<24;j++){
        const a=j*Math.PI/12,r=95*age
        g.fillRect(v.x+i*106-277+r*Math.cos(a),v.y*TILT-148-62*(i%2)+r*Math.sin(a)+56*age*age,4,6)
      }
    }
  }
  g.restore()
}
