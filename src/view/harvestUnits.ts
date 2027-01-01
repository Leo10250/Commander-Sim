import { aqua, dark, deep, dusk, flame, ice, iron, pearl, silver, snow, sun, teal, type Enamel, type Pixels } from './harvestPixels'

const {sin,cos,PI,round,max}=Math, sides=[-1,1]

// The far pair stays in the chassis shadow. Opposite knees take the load
// together, and all four feet plant before the shock attack.
function strut(b:Pixels,p:Enamel,a:number,far:boolean,brace:number){
  const lift=round(max(0,cos(a))*5*(1-brace)),stride=round(sin(a)*4*(1-brace))
  const foot=(far?15:29)+stride+round(brace*2),floor=(far?-4:-1)-lift
  const knee=(far?19:31)+round(stride*.55),y=(far?-22:-21)-round(lift*.5)+round(brace*2)
  const ankle=foot-3,shin=floor-8
  b.line(dark,9,9,-19,knee,y)
  b.line(iron,5,9,-19,knee,y)
  b.line(dark,9,knee,y,ankle,shin)
  b.line(far?deep:iron,6,knee,y,ankle,shin)
  b.line(far?dusk:silver,2,knee-1,y,ankle-1,shin)
  b.plate(far?deep:iron,ankle-3,shin-1,foot+2,shin,foot+7,floor-2,foot+7,floor,foot-6,floor,foot-6,floor-3)
  b.facet(far?iron:silver,ankle-2,shin,foot+1,shin+1,foot+5,floor-2,foot-2,floor-2)
  b.line(dark,1,foot+1,floor-5,foot+3,floor-1)
  b.block(far?dusk:pearl,foot-4,floor-3,2,2)
  b.block(far?iron:pearl,foot+5,floor-2,2,2)
  if(far)return
  // Shingled greave above an exposed chrome piston.
  b.plate(dusk,knee-4,y-3,knee+3,y-2,knee+6,y+3,ankle+4,shin,ankle,shin-3,knee-3,y+6)
  b.facet(pearl,knee+1,y-1,knee+5,y+3,ankle+4,shin-2,ankle+2,shin-5)
  b.facet(iron,knee-3,y+3,knee+1,y+6,ankle+1,shin-4,ankle-1,shin-5)
  b.plate(p.shade,knee-9,y-7,knee-4,y-9,knee+4,y-7,knee+7,y,knee-1,y+5,knee-7,y+2)
  b.facet(p.base,knee-9,y-7,knee-4,y-9,knee+3,y-7,knee+5,y-2,knee-3,y+2)
  b.line(p.rim,2,knee-6,y-7,knee+2,y-6)
  b.joint(knee-2,y-2,5,p.lamp)
}

function cannon(b:Pixels,p:Enamel,charge:number){
  // Forked accelerator. The two rails part to reveal the hot inner bore.
  const gap=round(charge*2),muzzle=35+round(charge*2)
  b.plate(iron,-16,0,-9,-6,5,-6,11,-1,10,9,-13,11)
  b.plate(deep,0,-3,muzzle,-3,muzzle+2,0,muzzle,5,2,6)
  b.block(teal,9,0,muzzle-10,3)
  b.block(aqua,11,1,round((muzzle-12)*charge)+6,1)
  for(const s of sides)b.at(0,s*gap,1,()=>{
    const upper=s<0,y=upper?-2:4
    b.plate(upper?silver:iron,7,y,12,y+3*s,muzzle-8,y+3*s,muzzle-4,y+5*s,muzzle,y+5*s,muzzle-2,y)
    b.line(upper?snow:dusk,1,13,y+3*s,muzzle-8,y+3*s)
    b.line(upper?pearl:silver,1,muzzle-5,y+4*s,muzzle-1,y+4*s)
    b.line(p.rim,2,muzzle-8,y+2*s,muzzle-6,y)
  })
  b.plate(p.shade,-21,-2,-15,-7,2,-7,7,-4,3,4,-18,4)
  b.facet(p.base,-20,-2,-14,-6,3,-6,0,1,-15,2)
  b.facet(p.rim,-17,-4,-14,-6,1,-6,-3,-4)
  for(let i=0;i<3;i++)b.line(dark,2,-13+i*4,1,-11+i*4,-3)
  b.block(p.lamp,1,-4,2,3)
  if(charge>0)b.star(muzzle,1,aqua,round(2+charge*5))
}

export function walker(b:Pixels,p:Enamel,a:number,charge:number,broken:boolean){
  const brace=broken?0:charge,step=a*2+(broken?sin(a)*.8:0)
  const y=-31+round(sin(step*2)+brace*3)
  for(const s of sides)b.at(0,0,s,()=>strut(b,p,step-s*PI/2,true,brace))
  b.at(0,y,1,()=>{
    b.plate(deep,-24,-5,-17,-13,13,-11,23,-4,21,8,11,15,-15,14,-24,8)
    b.facet(iron,-15,8,15,8,9,13,-13,12)
    for(let i=0;i<4;i++)b.line(dark,2,-6+i*4,9,-8+i*4,13)
    // Twin swept heat sinks behind the armoured cowl.
    b.plate(iron,-28,-21,-20,-19,-8,-6,-21,-5)
    b.facet(pearl,-28,-21,-21,-18,-15,-11,-22,-14)
    b.plate(p.shade,-35,-16,-21,-13,-17,-3,-26,-5)
    b.facet(p.rim,-35,-16,-22,-13,-23,-10,-30,-12)
    if(!broken)b.at(0,-19+round(brace*2),1,()=>cannon(b,p,brace))
    else{
      b.plate(iron,-16,-7,-10,-20,-6,-16,-1,-19,2,-8)
      b.line(flame,2,-8,-16,0,-14)
      for(let j=0;j<7;j++){
        const t=(j/7+a*.55)%1
        b.block(j%2?flame:sun,round(sin(j*3.4)*7+t*7),-15-round(t*18),2,3)
      }
    }
    // A low sloping brow, deep-set visor, and two underhung jaw plates.
    b.plate(iron,-12,-14,9,-16,21,-12,27,-3,22,7,11,12,-6,8,-19,0)
    b.facet(dark,4,-7,21,-8,26,-3,22,5,10,8,4,4)
    b.facet(broken?flame:teal,6,-6,23,-5,20,1,11,4,8,1)
    b.facet(broken?sun:aqua,7,-5,22,-4,19,0,13,1)
    b.facet(snow,11,-4,21,-4,18,-2,14,-2)
    b.plate(silver,-9,-12,2,-17,14,-15,23,-10,28,-4,14,-5,6,-7,-3,-5)
    b.facet(pearl,-8,-12,2,-17,13,-15,21,-10,5,-12)
    b.facet(snow,3,-16,13,-15,18,-12,8,-14)
    b.facet(dusk,5,-10,19,-9,26,-5,13,-6)
    b.facet(p.base,-5,-10,2,-15,6,-15,2,-10,-3,-7)
    b.plate(dusk,10,6,19,3,24,0,21,7,16,11,9,11)
    b.facet(pearl,11,6,21,3,18,6,11,8)
    b.block(dark,14,8,3,2)
    // Layered shoulder reflects the bearing underneath it.
    b.plate(dusk,-28,-7,-19,-15,-9,-16,2,-11,7,-5,3,6,-9,10,-21,7)
    b.facet(silver,-27,-7,-19,-14,-8,-15,1,-10,5,-5,-13,-6,-22,-3)
    b.facet(pearl,-25,-8,-18,-14,-8,-14,-3,-11,-16,-11)
    b.facet(snow,-20,-12,-16,-14,-9,-14,-13,-13)
    b.facet(iron,-15,5,4,-3,1,5,-8,8)
    b.plate(p.shade,-24,-1,-19,-8,-8,-10,0,-5,-2,4,-13,8,-22,4)
    b.facet(p.base,-23,-2,-18,-8,-8,-9,0,-5,-10,-3,-15,5,-21,2)
    b.line(p.rim,2,-18,-7,-10,-8)
    b.joint(-10,-1,8,broken?flame:teal)
    b.oval(broken?sun:aqua,-10,-1,3)
    b.facet(snow,-11,-4,-9,-3,-10,-1,-13,-1)
    if(broken){
      b.line(dark,4,0,-14,-5,-8);b.line(dark,3,-5,-8,-1,-3)
      b.line(flame,2,0,-14,-5,-8);b.line(sun,1,-5,-8,-1,-3)
      b.star(-10,-1,sun,round(4+3*charge))
    }else if(brace>.2)b.star(-10,-1,aqua,round(3+brace*5))
  })
  for(const s of sides)b.at(0,0,s,()=>strut(b,p,step+s*PI/2,false,brace))
}

// The long leading spar pulls the feathers up first. The tips trail the
// shoulder on the downstroke, leaving daylight between the trailing blades.
function wing(b:Pixels,p:Enamel,a:number,far:boolean){
  const lift=sin(a),lag=sin(a-.74)
  const x=far?10:-11,y=(far?-67:-59)+round(lift*(far?4:8))
  const root=far?7:-5,tip=(far?-24:-60)+round(lift*2)
  const end=(far?-69:-46)+round(lag*(far?7:11))
  const bevel=far?iron:silver,upper=far?dusk:pearl
  b.plate(far?deep:iron,root-4,-27,x-6,y+8,x,y,x+5,y+3,root+6,-31)
  b.facet(bevel,root,-31,x+1,y+3,x+4,y+4,root+4,-33)
  b.line(dark,3,root-3,-32,x-2,y+5)
  b.line(far?p.shade:p.rim,1,root-3,-32,x-2,y+5)
  const hub=x-7,edge=y-6
  for(let i=0;i<4;i++){
    const u=hub-i*(far?4:6),v=edge+i*(far?1:3)
    const h=end+(far?13:22)-i*3-round(lag*5)
    const tx=tip+2+(3-i)*(far?7:10)
    b.plate(far?deep:p.shade,u+4,v+1,u+3,v+10,tx+6,h-3,tx,h,u-8,v+3)
    b.facet(far?p.shade:p.base,u,v+3,u+1,v+9,tx+2,h-4,tx,h-1,u-5,v+3)
    b.facet(far?p.base:p.rim,u-3,v+4,u-2,v+9,tx,h-1)
    if(!far){
      b.line(dark,2,u+3,v+8,tx+6,h-4)
      b.line(silver,1,u+3,v+8,tx+6,h-4)
      b.block(p.lamp,tx+2,h-4,2,2)
    }
  }
  b.plate(far?iron:dusk,x+1,y-2,x-10,y-10,tip+11,end-7,tip,end,tip+12,end-1,x-12,y+1)
  b.facet(upper,x-5,y-5,x-10,y-10,tip+11,end-7,tip,end,tip+12,end-3)
  b.facet(bevel,x-10,y-9,tip+12,end-6,tip+8,end-3,x-10,y-4)
  b.line(far?deep:iron,2,x-14,y-3,tip+12,end-1)
  b.plate(far?iron:dusk,x-8,y-5,x-2,y-14,x+1,y-4,x-2,y+2)
  b.facet(upper,x-7,y-6,x-2,y-14,x-3,y-6)
  b.joint(x,y,5,far?p.rim:aqua)
}

function tail(b:Pixels,p:Enamel,a:number){
  const curve=(i:number)=>-24+round(13*sin(i*.405)+4*sin(a+i*.48))
  const tip=curve(0)
  b.plate(dusk,-61,tip-5,-49,tip+1,-48,tip+6,-57,tip+5)
  b.facet(pearl,-61,tip-5,-49,tip+1,-56,tip+1)
  b.facet(aqua,-57,tip+2,-51,tip+3,-51,tip+5)
  for(let i=0;i<8;i++){
    const x=-50+i*5,r=3+(i>>1)
    b.line(dark,r*2+1,x-5,curve(i),x,curve(i+1))
    b.line(iron,r*2-2,x-5,curve(i),x,curve(i+1))
  }
  for(let i=0;i<8;i++){
    const x=-50+i*5,y=curve(i+1),back=curve(i),r=3+(i>>1)
    b.plate(i%2?p.shade:deep,x-5,back-1,x-2,y-r,x+4,y-r+1,x+5,y+2,x,y+r-1)
    b.facet(i%2?p.base:dusk,x-6,back-r,x+1,y-r+1,x+2,y-1,x-3,back)
    b.line(i%2?p.rim:silver,1,x-6,back-r,x,y-r+1)
    if(i%2){
      b.facet(p.rim,x-5,back-r-4,x+1,y-r,x-1,y-r+3)
      b.block(p.lamp,x-1,y,2,2)
    }else b.line(pearl,1,x-3,back+1,x,y+r-2)
  }
}

function talon(b:Pixels,p:Enamel,x:number,y:number,fore:boolean){
  b.at(x,y,1,()=>{
    const heel=fore?4:-6
    b.line(dark,7,0,0,heel,7)
    b.line(dusk,4,0,0,heel,7)
    b.plate(iron,heel-4,5,heel+1,5,heel+5,10,heel+3,13,heel-3,11)
    b.facet(silver,heel-4,5,heel,5,heel+3,9,heel-1,9)
    b.line(p.rim,2,heel-2,9,heel+1,10)
    for(let j=0;j<2;j++){
      const u=heel+j*5
      b.plate(dusk,u-2,11,u+1,11,u+4,15,u+1,15,u-2,13)
      b.facet(pearl,u,11,u+1,11,u+4,15,u+1,14)
    }
  })
}

function skull(b:Pixels,p:Enamel,charge:number){
  // Long backswept horns, then the lower jaw with its own hinge.
  b.plate(dusk,-1,-6,-16,-22,-9,-20,3,-13,6,-7)
  b.facet(pearl,-16,-22,-9,-20,3,-13,0,-13)
  b.plate(p.shade,2,-6,-1,-24,5,-12,9,-5)
  b.facet(p.rim,-1,-24,4,-11,3,-6)
  const drop=3+round(5*charge)
  b.plate(deep,0,2,9,3,24,9+drop,28,9+drop,26,13+drop,14,13+drop,4,9)
  b.facet(iron,5,6,19,10+drop,26,10+drop,23,13+drop,14,12+drop)
  b.facet(silver,10,10,19,12+drop,26,11+drop,23,13+drop,16,13+drop)
  b.line(charge>.4?p.lamp:p.base,2,7,5,22,9+drop)
  for(let j=0;j<3;j++)b.facet(snow,12+j*5,7+drop,14+j*5,10+drop,11+j*5,10+drop)
  b.plate(iron,-9,-6,-3,-12,8,-11,14,-5,17,-1,27,0,29,4,25,7,13,5,4,10,-4,7)
  b.facet(deep,-7,-3,4,-8,15,-3,18,2,11,5,4,7)
  b.facet(dark,-1,-7,15,-3,12,3,3,3)
  b.facet(aqua,0,-6,13,-2,10,1,5,0)
  b.facet(snow,5,-4,12,-2,8,-1)
  b.plate(silver,-9,-8,-4,-13,7,-11,17,-3,11,-4,4,-7,-1,-7,-4,-4)
  b.facet(pearl,-6,-10,-4,-13,7,-11,13,-6,4,-10)
  b.facet(snow,-3,-12,6,-11,3,-10)
  b.facet(p.base,-7,-9,-3,-11,2,-10,-4,-7)
  b.plate(dusk,14,0,19,-2,27,0,30,4,28,8,20,5,14,4)
  b.facet(pearl,14,0,19,-2,27,0,29,3,20,1)
  b.facet(silver,15,1,24,2,24,5,16,4)
  b.line(dark,2,25,3,27,4)
  for(const x of [15,22])b.facet(snow,x,5,x+3,6,x+1,10)
  b.plate(p.shade,-4,3,-16,-5,-10,-4,0,-1,6,4,-1,9)
  b.facet(p.rim,-16,-5,-10,-4,0,-1,-3,2)
  b.joint(-1,4,5,p.lamp)
  if(charge>0){
    b.oval(p.rim,26,9+round(drop/2),round(2+4*charge))
    b.star(27,9+round(drop/2),p.lamp,round(3+charge*6))
  }
}

export function wyrm(b:Pixels,p:Enamel,a:number,charge:number){
  const bob=round(sin(a)*2)
  wing(b,p,a-.31,true)
  tail(b,p,a)
  talon(b,p,-16,-20+bob,false)
  const headX=29+round(3*charge),headY=-46+round(3*sin(a+.5))-round(charge*3)
  b.at(0,bob,1,()=>{
    b.plate(iron,-22,-24,-13,-35,4,-38,18,-30,18,-21,5,-14,-9,-15)
    b.facet(dusk,-18,-23,-3,-26,17,-24,10,-17,3,-15,-8,-16)
    for(let j=0;j<3;j++){
      const u=j*7-14
      b.plate(j===2?dusk:iron,u,-31,u+8,-32,u+11,-24,u+7,-17,u+2,-21)
      b.line(silver,2,u+8,-25,u+6,-20)
    }
    b.plate(p.shade,-25,-26,-15,-35,-5,-34,-12,-24,-19,-21)
    b.facet(p.base,-25,-26,-16,-34,-8,-34,-15,-28)
    b.line(p.rim,2,-22,-28,-14,-33)
  })
  // An unbroken silver throat beneath overlapping dorsal scales.
  b.line(dark,16,11,-27+bob,headX-2,headY)
  b.line(dusk,13,11,-27+bob,headX-2,headY)
  b.line(pearl,5,16,-24+bob,headX+1,headY+3)
  for(let i=0;i<3;i++){
    const x=12+i*4,y=-27-i*6+bob
    b.plate(iron,x-9,y-10,x+2,y-5,x+6,y+1,x,y+5,x-6,y+1)
    b.facet(silver,x-9,y-10,x+2,y-5,x+5,y,x-2,y-3)
    b.facet(p.base,x-7,y-6,x-2,y-3,x+2,y+1,x-3,y)
    b.line(p.rim,1,x-6,y-5,x-2,y-3)
    b.line(iron,1,x+7,y+3,x+9,y+5)
  }
  talon(b,p,7,-20+round(2*sin(a+.8)),true)
  wing(b,p,a,false)
  b.plate(dusk,-18,-29,-12,-39,-4,-41,6,-35,6,-25,-3,-18,-13,-21)
  b.facet(pearl,-18,-29,-12,-39,-4,-41,4,-36,-5,-37,-11,-33)
  b.facet(iron,-10,-23,5,-31,5,-25,-3,-19)
  b.joint(-6,-30,8,teal)
  b.oval(aqua,-6,-30,3);b.star(-7,-31,ice,3)
  b.at(headX,headY,1,()=>skull(b,p,charge))
}

// The sentinel has its own shield face. A copied skill replaces the boss
// of the shield, leaving its sight line and weapon visible in either pose.
export function sentinel(b:Pixels,p:Enamel,a:number,charge:number,learned?:string){
  const gait=sin(a*2)*(1-charge),bob=round(gait)+round(charge)
  for(const s of sides){
    const u=round(s*(9+gait*3)),y=round(max(0,s*cos(a*2))*-3*(1-charge))
    b.line(dark,8,3*s,-19,u,y-6)
    b.line(iron,4,3*s,-19,u,y-6)
    b.at(u,y,1,()=>{
      b.plate(deep,-4,-11,3,-12,5,-5,8,-2,8,-1,-5,-1)
      b.facet(s===1?dusk:silver,-4,-10,3,-11,2,-5,6,-3,-3,-3)
      b.facet(s===1?iron:dusk,-4,-9,-2,-8,0,-3,-4,-3)
      b.line(s===1?dusk:pearl,2,0,-5,5,-3)
      b.block(p.rim,0,-10,3,2)
    })
  }
  b.at(0,bob,1,()=>{
    const sway=round(2*sin(a))
    b.plate(p.shade,-10,-36,-15,-26,-24,-14+sway,-13,-16+sway,-7,-13,0,-28)
    b.facet(p.base,-12,-31,-15,-25,-24,-14+sway,-14,-20+sway)
    b.line(p.rim,1,-20,-17+sway,-13,-23+sway)
    b.plate(iron,-12,-27,-6,-35,7,-34,13,-28,7,-18,10,-14,-1,-16,-10,-14,-7,-21)
    b.facet(silver,-5,-32,7,-32,11,-27,4,-23,-3,-25)
    b.facet(dusk,-3,-20,5,-21,9,-15,1,-17)
    b.plate(p.shade,-9,-33,-7,-43,-16,-52,-4,-48,3,-40,-1,-32)
    b.facet(p.rim,-16,-52,-6,-48,-2,-41,-7,-45)
    b.plate(iron,-11,-39,-6,-47,4,-48,11,-42,13,-36,9,-31,8,-28,2,-27,-6,-31)
    b.facet(dark,-4,-39,12,-39,10,-32,5,-30,-2,-33)
    b.facet(aqua,0,-38,11,-36,9,-33,5,-33)
    b.line(ice,1,5,-36,10,-35)
    b.plate(silver,-12,-40,-6,-47,4,-48,12,-42,15,-38,3,-39,-5,-41,-8,-38)
    b.facet(pearl,-10,-42,-5,-47,4,-48,10,-43,1,-45)
    b.facet(snow,-6,-45,-4,-47,4,-47,0,-46)
    b.facet(p.base,-2,-46,2,-47,10,-41,6,-41)
    b.plate(dusk,-13,-46,-5,-40,0,-33,-4,-29,-10,-34)
    b.facet(pearl,-13,-46,-6,-40,-4,-36,-10,-39)
    b.block(p.lamp,-6,-35,3,2)
    b.facet(silver,2,-31,9,-31,8,-28,5,-28)
    // Forward piston extends from its socket as the bolt charges.
    b.at(round(charge*3),-22-round(charge*2),1,()=>{
      b.line(dark,10,4,-3,16,1)
      b.plate(iron,8,-4,14,-5,20,-4,23,0,19,5,9,4)
      b.facet(silver,8,-4,14,-5,20,-4,19,-2,11,-1)
      b.plate(deep,12,-1,22,-3,23,2,14,3)
      b.block(aqua,16,0,6,1)
      b.plate(dusk,19,-5,22,-5,23,-2,23,4,20,5)
      b.block(pearl,20,-4,2,3)
      b.block(aqua,23,-2,1,5)
      if(charge)b.star(24,0,aqua,round(2+charge*4))
    })
    b.plate(dusk,-19,-28,-11,-35,-4,-34,1,-28,-3,-22,-17,-21)
    b.facet(pearl,-19,-28,-12,-35,-5,-34,0,-29,-10,-32)
    b.plate(silver,-19,-25,-11,-29,-1,-26,0,-19,-4,-12,-9,-9,-15,-13,-19,-19)
    b.facet(pearl,-19,-25,-11,-29,-7,-27,-16,-23,-15,-17)
    b.facet(iron,-10,-10,-3,-16,-1,-25,0,-18,-4,-12)
    b.plate(p.shade,-16,-23,-10,-26,-3,-24,-4,-17,-9,-12,-15,-17)
    b.facet(p.base,-16,-23,-10,-26,-4,-24,-9,-15,-15,-18)
    b.facet(p.rim,-16,-23,-11,-25,-14,-19)
    if(learned==='repair'||learned==='shield'){
      b.oval(dark,-10,-20,6)
      if(learned==='repair'){
        b.block(aqua,-14,-21,9,3);b.block(aqua,-11,-24,3,9);b.block(snow,-11,-21,3,3)
      }else{
        b.facet(sun,-14,-23,-6,-23,-7,-19,-10,-16,-13,-19)
        b.facet(dark,-12,-22,-8,-22,-8,-20,-10,-18,-12,-20)
      }
    }else b.crystal(-10,-20,3,5,p)
  })
}

export function drone(b:Pixels,p:Enamel,a:number,loaded:boolean){
  for(const s of sides)b.at(0,0,s,()=>{
    const tip=-30+round(sin(a*4)*4)
    b.plate(iron,7,-17,9,-24,16,tip,21,tip,20,tip+6,14,-17)
    b.facet(silver,9,-23,16,tip,21,tip,19,tip+3,11,-20)
    b.line(pearl,1,12,-25,17,tip)
    b.plate(dusk,11,-17,18,-21,21,-20,19,-15,14,-13)
    b.block(aqua,16,-17,3)
    const elbow=loaded?10:13,claw=loaded?5:12
    b.line(dark,5,6,-14,elbow,-7)
    b.line(iron,3,6,-14,elbow,-7)
    b.plate(silver,elbow-1,-8,elbow+2,-7,elbow+1,-4,claw,-1,claw+1,-4)
    b.line(pearl,1,elbow+1,-5,claw,-1)
    b.oval(dark,elbow,-8,3);b.oval(p.base,elbow,-8,2)
    b.block(p.lamp,elbow-1,-9,2,2)
    b.line(dark,3,3,-23,6,-29)
    b.block(p.rim,5,-30,3,2)
  })
  b.plate(p.shade,-10,-22,-5,-27,5,-27,10,-22,9,-15,4,-10,-4,-10,-9,-15)
  b.facet(p.base,-10,-22,-5,-27,5,-27,9,-22,5,-15,-6,-16)
  b.facet(p.rim,-8,-23,-5,-26,3,-26,-2,-23)
  b.plate(iron,-9,-19,0,-22,9,-19,8,-13,4,-10,-4,-10,-8,-13)
  b.facet(silver,-9,-19,0,-22,9,-19,7,-17,-6,-17)
  b.facet(dark,-8,-17,8,-17,6,-13,-5,-13)
  const eye=round(sin(a)*2)
  b.facet(aqua,eye-5,-16,eye+5,-16,eye+3,-14,eye-3,-14)
  b.block(snow,eye-1,-16,2,2)
  b.block(loaded?p.lamp:pearl,-2,-12,5,2)
}

export function probe(b:Pixels,p:Enamel,a:number,charge:number){
  for(const s of sides)b.at(0,0,s,()=>{
    const drift=round(sin(a*2+s)*2)
    b.at(round(charge*2),-17+drift,1,()=>{
      b.plate(p.shade,9,-7,16,-13,15,-7,18,-1,14,9,9,13,12,3)
      b.facet(p.base,10,-5,15,-11,15,-5,17,-1,12,7)
      b.plate(silver,10,-6,16,-13,14,-5,16,0,12,6,9,0)
      b.facet(pearl,10,-6,16,-13,12,-4,12,0)
      b.facet(iron,13,-2,16,0,12,6)
      b.line(p.trim,1,14,6,10,11)
      b.block(aqua,15,0,2,2)
    })
  })
  b.oval(dark,0,-17,13)
  b.oval(dusk,0,-17,12)
  b.oval(silver,-1,-19,11,10)
  b.oval(pearl,-2,-21,8,7)
  b.oval(deep,1,-16,11,10)
  b.oval(dark,1,-16,9)
  b.plate(p.base,-7,-25,-1,-32,3,-31,8,-25,2,-23)
  b.facet(p.rim,-7,-25,-1,-32,3,-31,-2,-26)
  b.block(p.lamp,-1,-28,3,3)
  const x=2+round(2*sin(a)),y=-16+round(cos(a*2))
  b.oval(teal,x,y,7);b.oval(aqua,x,y,6)
  b.oval(ice,x-1,y-1,5,4)
  b.oval(dark,x+1,y,3,5)
  b.block(aqua,x+1,y-2,1,4)
  b.star(x-3,y-3,snow,1+round(charge*5))
  b.plate(iron,-7,-9,1,-6,7,-9,5,-5,0,-2,-5,-5)
  b.facet(silver,-7,-9,1,-6,0,-3,-4,-5)
  b.block(p.trim,0,-6,2,2)
}
