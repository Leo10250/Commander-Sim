import { aqua, dark, deep, dusk, flame, ice, iron, pearl, silver, snow, sun, type Enamel, type Pixels } from './harvestPixels'

const {sin,cos,PI,round,abs}=Math,sides=[-1,1]

// The forge and its field workshop share the same port, with a bank of
// coals underneath the travelling hammer.
function hearth(b:Pixels,p:Enamel,a:number){
  b.plate(iron,-24,-9,-24,-31,-15,-40,15,-40,24,-31,24,-9)
  b.facet(dark,-21,-10,-21,-30,-14,-37,14,-37,21,-30,21,-10)
  b.facet(p.shade,-19,-11,-19,-24,-11,-32,11,-32,19,-24,19,-11)
  for(let i=-9;i<=9;i++){
    const h=round(15-abs(i)*.75+sin(a*3+i*.92)*4)
    b.block(flame,i*2-1,-11-h,2,h)
    b.block(sun,i*2-1,-11-round(h*.7),2,round(h*.7))
    b.block(snow,i*2-1,-11-round(h*.4),2,round(h*.4))
  }
  for(let i=-2;i<=2;i++)b.block(dark,i*8-1,-32,3,22)
  b.line(sun,2,-18,-11,18,-11)
  b.plate(iron,-27,-10,27,-10,32,-4,28,-1,-28,-1,-32,-4)
  b.facet(silver,-27,-10,27,-10,29,-8,-25,-8)
  b.facet(deep,-18,-7,18,-7,15,-2,-15,-2)
}

function chimney(b:Pixels,p:Enamel,a:number){
  b.plate(iron,-10,40,-8,0,9,0,11,40)
  b.facet(dusk,-7,33,-7,4,-4,4,-4,32)
  b.facet(deep,-3,30,-3,5,6,5,7,31)
  for(let i=0;i<3;i++)b.line(p.rim,2,-1,12+i*6,4,10+i*6)
  b.plate(p.shade,-10,-2,-6,-5,10,-5,8,5,-7,8)
  b.facet(p.base,-10,-2,-6,-5,10,-5,4,1,-7,4)
  b.line(p.trim,2,-5,4,7,1)
  b.line(p.lamp,2,-5,-4,7,-4)
  b.plate(dusk,5,7,10,-12,12,6,8,27,4,32)
  b.facet(pearl,5,7,10,-12,9,6,6,16)
  for(let j=0;j<4;j++){
    const d=(j/4+a*.26)%1
    b.block(j%2?p.trim:sun,round(3*sin(j+a)+d*6)-3,-8-round(d*15),2,2)
  }
}

function pressArm(b:Pixels,p:Enamel,a:number,active:boolean){
  const x=(active?58:61)+round(2*sin(a)),y=-44+round(3*cos(a))
  const tip=active?32:43,drop=active?round(-30+9*sin(a*3)):-34
  b.line(dark,11,51,-17,x,y)
  b.line(iron,7,51,-17,x,y)
  b.line(silver,2,50,-17,x-1,y)
  b.plate(iron,45,-17,52,-32,61,-31,59,-17,50,-11)
  b.facet(silver,52,-30,61,-31,58,-25,49,-18)
  b.line(p.rim,2,54,-28,57,-28)
  b.joint(50,-16,8,p.lamp)
  b.line(dark,10,x,y,tip,drop-10)
  b.line(iron,7,x,y,tip,drop-10)
  b.line(dusk,2,x,y-2,tip,drop-12)
  b.plate(dusk,tip-4,drop-12,tip+4,drop-12,tip+6,drop-6,tip+3,drop-2,tip-4,drop-2)
  b.facet(pearl,tip-4,drop-12,tip,drop-12,tip-2,drop-2,tip-4,drop-2)
  b.block(p.lamp,tip-4,drop-2,8,2)
  b.joint(x,y,6,p.rim)
  if(active)b.star(tip,drop+1,p.lamp,5)
}

function sunWheel(b:Pixels,p:Enamel,a:number,active:boolean){
  b.oval(dark,0,0,26);b.oval(iron,0,0,24)
  b.oval(silver,-1,-1,23);b.oval(dusk,0,1,22)
  b.oval(dark,0,0,20)
  for(let i=0;i<12;i++){
    const u=i*PI/6+a*.42,v=u+PI/15
    b.line(p.base,4,round(17*cos(u)),round(17*sin(u)),round(18*cos(v)),round(18*sin(v)))
    b.line(p.trim,2,round(16*cos(u)),round(16*sin(u)),round(17*cos(v)),round(17*sin(v)))
  }
  b.oval(p.shade,0,0,14);b.oval(flame,0,0,12)
  b.oval(sun,0,0,round(9+sin(a*2)))
  b.facet(snow,0,-11,8,0,0,11,-8,0)
  b.facet(active?aqua:flame,0,-6,4,0,0,7,-4,0)
  b.facet(active?ice:sun,0,-6,0,4,-4,0)
  b.star(-5,-5,snow,2)
}

export function forge(b:Pixels,p:Enamel,a:number,active:boolean,level:number){
  for(const s of sides)b.at(0,0,s,()=>{
    if(level>=2)b.at(27,-89,1,()=>chimney(b,p,a+2+s))
    b.at(46,-79,1,()=>chimney(b,p,a+2-s))
    b.plate(iron,0,-73,26,-68,43,-59,57,-54,61,-41,64,-14,61,-6,12,-6)
    b.facet(dusk,19,-66,41,-58,55,-53,58,-47,36,-56)
    b.facet(deep,22,-56,51,-48,57,-25,50,-11,12,-11)
    b.plate(p.shade,0,-58,23,-61,40,-50,37,-28,17,-25,11,-38)
    b.facet(p.base,9,-58,23,-61,40,-50,31,-45,21,-47)
    b.line(p.rim,2,23,-58,36,-50)
    b.plate(dusk,19,-60,27,-79,37,-69,29,-47,24,-33,17,-36)
    b.facet(silver,22,-59,27,-79,34,-70,26,-54)
    b.facet(pearl,24,-64,27,-79,31,-71)
    b.facet(iron,29,-59,36,-68,31,-54,24,-38)
    b.plate(dusk,22,-22,38,-21,56,-13,63,-8,61,-3,21,-3)
    b.facet(silver,22,-22,38,-21,57,-12,31,-14)
    b.facet(iron,30,-10,54,-12,60,-4,27,-4)
    b.line(p.trim,2,31,-7,42,-7)
  })
  hearth(b,p,a)
  const ram=active?round(-33+7*(sin(a*3)+1)):-33+round(sin(a))
  b.block(dusk,-9,-40,19,ram+41)
  b.plate(iron,-17,ram-3,17,ram-3,15,ram+3,-15,ram+3)
  b.block(silver,-16,ram-2,32,2)
  b.block(p.trim,-15,ram+2,31)
  for(const s of sides)b.at(0,0,s,()=>{
    b.plate(p.shade,15,-38,24,-48,31,-35,27,-13,21,-8,20,-29)
    b.facet(p.base,17,-37,24,-47,29,-35,24,-17,22,-30)
    b.facet(p.rim,17,-37,24,-47,24,-39,20,-33)
    b.line(p.lamp,2,24,-33,24,-21)
    pressArm(b,p,a+2+s*.45,active)
    b.plate(p.shade,4,-79,15,-94,15,-77,12,-70)
    b.facet(p.rim,6,-80,15,-94,12,-79)
  })
  b.at(0,-61,1,()=>sunWheel(b,p,a,active))
  if(level>=3){
    b.crystal(0,-96+round(2*sin(a)),7,10,p)
    b.star(-2,-98+round(2*sin(a)),p.lamp,3)
  }
  for(let i=-1;i<=1;i++)b.block(level>=i+2?p.lamp:iron,i*8-2,-6,5,4)
}

export function yard(b:Pixels,p:Enamel,a:number,active:boolean){
  b.at(-36,-60,1,()=>chimney(b,p,a))
  for(const s of sides)b.at(0,0,s,()=>{
    b.plate(iron,21,-64,38,-69,46,-55,51,-12,44,-4,24,-4,28,-27,31,-48)
    b.facet(deep,28,-56,38,-54,44,-20,27,-10,31,-38)
    b.plate(dusk,35,-54,42,-58,49,-30,43,-15,33,-26)
    b.facet(silver,35,-54,42,-58,43,-39,35,-29)
    b.facet(pearl,35,-54,41,-57,37,-39)
    b.facet(p.shade,38,-30,46,-42,48,-27,42,-18)
    b.line(p.trim,2,43,-32,43,-25)
    b.plate(p.shade,16,-22,44,-22,53,-13,50,-5,22,-5)
    b.facet(p.base,20,-21,43,-21,51,-13,28,-14)
    b.line(p.rim,2,26,-20,44,-19)
    b.joint(39,-12,8,p.lamp)
  })
  hearth(b,p,a)
  // A gantry visible above an open shop floor. The moving arc welds
  // the hot ingot only when a real build is pending.
  b.plate(deep,-44,-59,-31,-68,31,-68,44,-59,29,-52,-29,-52)
  for(const s of sides)b.at(0,0,s,()=>{
    b.plate(p.shade,5,-68,26,-73,39,-69,51,-57,30,-56,4,-59)
    b.facet(p.base,5,-68,26,-73,39,-69,45,-62,31,-64,8,-62)
    b.facet(silver,10,-69,26,-73,39,-69,44,-64,28,-69)
    b.facet(pearl,20,-71,26,-73,38,-69,28,-71)
    b.line(p.trim,2,19,-61,30,-62)
  })
  b.line(silver,2,-28,-55,28,-55)
  const x=round(19*sin(a)),y=active?round(-35+4*cos(a*3)):-42
  b.line(dark,8,x,-56,x,y)
  b.line(dusk,5,x,-56,x,y)
  b.line(silver,1,x-1,-56,x-1,y)
  b.joint(x,-54,6,p.lamp)
  b.plate(iron,x-5,y-5,x+5,y-5,x+2,y+2,x-2,y+2)
  b.block(p.trim,x-2,y+1,5,2)
  if(active){
    b.line(aqua,2,x,y+3,x-2,-23)
    b.star(x,-24,ice,6)
  }
  b.plate(iron,-13,-68,0,-77,13,-68,9,-61,-9,-61)
  b.crystal(0,-69,6,9,p)
}

export function relay(b:Pixels,p:Enamel,a:number){
  b.plate(iron,-18,-2,-14,-12,-9,-28,9,-28,14,-12,18,-2)
  b.facet(deep,-9,-5,-7,-24,7,-24,9,-5)
  for(const s of sides)b.at(0,0,s,()=>{
    b.plate(dusk,2,-11,10,-19,19,-10,19,-5,10,-1,0,-1)
    b.facet(silver,3,-11,10,-19,16,-13,9,-8)
    b.facet(iron,4,-7,12,-9,19,-6,11,-2,1,-2)
    b.line(p.trim,2,8,-5,13,-6)
    b.plate(p.shade,0,-18,3,-30,15,-34,11,-20,5,-13)
    b.facet(p.base,1,-21,3,-30,15,-34,8,-23)
    b.facet(p.rim,1,-22,3,-30,11,-33,4,-26)
    b.plate(iron,6,-29,13,-43,11,-59,18,-51,20,-40,16,-30,9,-23)
    b.facet(silver,11,-59,18,-51,19,-41,13,-31,15,-43)
    b.facet(pearl,11,-59,18,-51,18,-46,15,-50)
    b.facet(dusk,10,-33,13,-42,13,-34,8,-27)
    b.line(p.lamp,1,14,-48,7,-46+round(2*sin(a)))
    b.line(p.lamp,2,17,-42,15,-36)
  })
  b.crystal(0,-45+round(3*sin(a)),8,14,p)
  b.star(-3,-47+round(3*sin(a)),snow,3+round(sin(a*2)))
  b.crystal(0,-19,4,7,p)
}
