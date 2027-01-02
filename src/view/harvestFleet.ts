import { aqua, dark, deep, dusk, ice, iron, pearl, silver, snow, teal, type Enamel, type Pixels } from './harvestPixels'

const {sin,cos,PI,round}=Math,sides=[-1,1]

// Little pilots wear the same long cheek plates and forehead jewel as the
// sovereign. A dark glass surround separates their eyes from the running lights.
function pilot(b:Pixels,p:Enamel,a:number){
  b.plate(p.shade,-10,-2,-7,-7,-3,-9,4,-9,9,-5,10,0,5,8,-5,8)
  b.facet(p.base,-9,-1,-7,-7,-2,-9,3,-8,8,-5,3,5,-5,6)
  b.facet(p.rim,-8,-4,-4,-8,2,-8,-1,-5)
  b.plate(deep,-7,-2,0,-4,7,-2,5,4,0,8,-5,4)
  for(const s of sides)b.at(0,0,s,()=>{
    b.facet(silver,7,-5,10,-2,9,3,4,7,7,1)
    b.facet(pearl,8,-4,10,-2,8,2)
    if(sin(a*.7+1)>.995)b.line(aqua,1,2,2,6,0)
    else{
      b.facet(aqua,1,1,6,-1,5,2,2,4)
      b.block(ice,4,0,2,2)
    }
  })
  b.crystal(0,-5,2,3,p)
}

function sovereign(b:Pixels,p:Enamel,a:number){
  b.plate(p.shade,-22,14,-13,8,0,5,15,8,22,14,14,20,-13,20)
  b.plate(p.base,-17,-1,-14,-10,-9,-15,0,-17,10,-14,16,-7,17,2,9,10,0,16,-11,10)
  b.facet(p.rim,-16,-3,-11,-13,-2,-16,7,-14,-7,-10)
  b.plate(deep,-13,-2,-6,-6,0,-5,6,-6,13,-2,8,7,2,13,-3,13,-10,6)
  for(const s of sides)b.at(0,0,s,()=>{
    // A floating collar framing the taper of the face.
    const sway=round(2*sin(a+s))
    b.plate(p.shade,5,13,14,7,20,7+sway,14,15,3,18)
    b.facet(p.rim,5,13,14,7,20,7+sway,11,12)
    b.plate(dusk,9,-8,20,-18,18,-4,13,8,5,13,10,3)
    b.facet(pearl,10,-7,20,-18,16,-6,11,2)
    b.facet(silver,12,4,18,-7,15,2,8,10)
    b.facet(iron,11,5,11,8,6,12)
    b.facet(dark,1,-2,12,-5,10,3,5,7,2,4)
    if(sin(a*.73+1.3)>.995)b.line(aqua,1,3,3,11,-1)
    else{
      b.facet(teal,2,0,11,-3,10,3,6,6,3,4)
      b.facet(aqua,2,0,11,-3,9,2,6,4,4,3)
      b.line(ice,2,5,0,10,-2)
      b.line(deep,1,7,-1,6,3)
    }
    b.facet(iron,1,8,6,8,2,12)
    b.line(p.trim,1,6,-7,9,-10)
  })
  b.plate(iron,-6,-13,0,-20,6,-13,4,-7,0,-2,-4,-7)
  b.crystal(0,-11,4,7,p)
  b.block(aqua,-1,7,3)
}

// Orbiting portholes narrow on the curved sides of the saucer.
function windows(b:Pixels,p:Enamel,a:number,y:number,r:number,depth:number,count:number){
  for(let i=0;i<count;i++){
    const angle=i*PI*2/count+a
    if(sin(angle)<0)continue
    const w=round(1+sin(angle)*r*.065),x=round(cos(angle)*r)-round(w/2)
    b.block(i%4?p.lamp:p.trim,x,round(y+sin(angle)*depth),w,r>40?3:2)
  }
}

function cradle(b:Pixels,p:Enamel,a:number,charge:number,big:boolean){
  const r=big?31:13,y=big?-13:-8,h=big?8:4
  b.oval(dark,0,y,r+1,h+1)
  b.oval(iron,0,y,r,h)
  b.oval(p.base,0,y,r-2,h-1)
  b.oval(dark,0,y,r-4,h-2)
  b.oval(teal,0,y+1,r-6,h-2)
  b.oval(aqua,0,y+1,round((r-5)*(.45+charge*.48)),big?4:2)
  b.oval(ice,0,y+1,round((r-5)*.26),big?2:1)
  b.star(0,y+1,snow,round(2+charge*5))
  for(const s of sides)b.at(0,0,s,()=>{
    const u=r+round(charge*5),v=round(sin(a+s)*1.3)
    b.plate(iron,r-2,y-2,r+9,y-8,u+6,y+2,u-3,-2+v,u,-7)
    b.facet(silver,r,y-1,r+8,y-6,u+4,y+1,u-3,-2+v)
    b.line(p.trim,2,u+3,y+1,u-1,-4+v)
    if(big){
      b.plate(dusk,33,-24,54,-35,51,-20,41,-8+v,42,-17)
      b.facet(pearl,42,-17,54,-35,50,-20,41,-8+v)
      b.facet(p.base,34,-24,45,-29,40,-19)
      b.line(aqua,2,47,-20,44,-15)
    }
  })
}

export function harvester(b:Pixels,p:Enamel,a:number,charge:number){
  b.oval(dark,0,-16,29,9)
  b.oval(p.shade,0,-16,27,8)
  cradle(b,p,a,charge,false)
  b.oval(dark,0,-20,35,9)
  b.oval(iron,0,-22,34,8)
  b.oval(p.base,0,-23,31,7)
  b.oval(silver,0,-23,27,6)
  b.oval(p.shade,0,-23,22,5)
  b.oval(dark,0,-30,17,15)
  b.oval(dusk,0,-30,16,14)
  b.oval(aqua,0,-31,15,13)
  b.oval(deep,0,-30,14,13)
  b.oval(dark,0,-30,12,10)
  b.at(0,-31,1,()=>pilot(b,p,a))
  b.line(snow,2,-12,-37,-7,-41)
  b.block(ice,-12,-34,2)
  for(const s of sides)b.at(0,0,s,()=>{
    b.plate(dusk,0,-22,17,-25,25,-25,33,-21,26,-18,8,-17,0,-15)
    b.facet(silver,0,-22,17,-25,25,-25,30,-22,11,-20,2,-17)
    b.facet(pearl,6,-22,18,-25,25,-25,20,-23)
    b.facet(p.base,9,-21,21,-23,18,-20,7,-19)
    b.line(p.rim,1,13,-22,18,-23)
  })
  windows(b,p,a*.64,-20,31,7,22)
  b.plate(iron,-8,-21,0,-24,8,-21,5,-15,0,-12,-5,-15)
  b.crystal(0,-18,4,5,p)
}

function spire(b:Pixels,p:Enamel,a:number){
  const v=round(3*sin(a))
  b.plate(p.shade,34,-58,48,-68,55,-83,54,-95,63,-83,66,-72,61,-54,40,-45)
  b.facet(p.base,36,-58,51,-66,58,-82,61,-76,57,-59,44,-52)
  b.facet(p.rim,38,-58,53,-69,58,-84,55,-67,48,-59)
  b.plate(dusk,54,-95,64,-86,68,-76,68,-63,60,-49,52,-50,61,-71)
  b.facet(pearl,54,-95,64,-86,68,-76,66,-67,64,-77)
  b.facet(silver,61,-71,66,-66,59,-52,55,-53)
  b.facet(iron,67,-71,68,-64,62,-54,61,-59)
  b.facet(dark,56,-64,61,-72,59,-61,54,-56)
  b.line(aqua,2,59,-67,56,-60)
  b.crystal(46,-83+v,5,9,p)
  b.star(44,-85+v,ice,2)
}

export function mother(b:Pixels,p:Enamel,a:number,charge:number){
  for(const s of sides)b.at(0,0,s,()=>spire(b,p,a+s))
  // The lower drum is tucked behind the claws of the tractor.
  b.oval(dark,0,-32,58,19)
  b.oval(p.shade,0,-32,56,18)
  b.oval(p.base,0,-31,51,16)
  b.oval(iron,0,-30,48,14)
  b.oval(dark,0,-29,44,12)
  windows(b,p,-a*.76,-29,42,9,25)
  cradle(b,p,a,charge,true)
  b.oval(dark,0,-43,76,19)
  b.oval(dusk,0,-46,75,18)
  b.oval(dark,0,-46,72,17)
  b.oval(p.base,0,-49,69,17)
  b.oval(silver,0,-51,63,15)
  b.oval(p.shade,0,-52,56,14)
  windows(b,p,a*.44,-43,72,16,33)
  for(const s of sides)b.at(0,0,s,()=>{
    b.oval(dark,39,-58,14,13)
    b.oval(iron,39,-59,13,11)
    b.oval(deep,39,-58,12,11)
    b.at(39,-58,1,()=>pilot(b,p,a+s))
    b.plate(iron,47,-54,58,-61,74,-57,69,-49,53,-46)
    b.facet(pearl,48,-54,58,-61,74,-57,65,-55)
    b.facet(dusk,48,-54,65,-55,58,-50)
    b.line(p.trim,2,60,-52,68,-53)
  })
  // Three nested arcs form the cut-glass canopy and its armoured brow.
  b.oval(dark,0,-66,34,32)
  b.oval(dusk,0,-66,33,31)
  b.oval(silver,0,-68,32,29)
  b.oval(p.base,0,-66,30,29)
  b.oval(dark,0,-66,29,27)
  b.oval(teal,0,-66,27,26)
  b.oval(deep,0,-65,26,25)
  b.oval(dark,0,-64,23,22)
  b.at(0,-67,1,()=>sovereign(b,p,a))
  b.line(ice,2,-25,-76,-20,-83)
  b.line(snow,2,-23,-80,-19,-84)
  b.star(-26,-73,ice,3)
  for(const s of sides)b.at(0,0,s,()=>{
    b.plate(dusk,0,-97,9,-99,19,-96,28,-88,30,-78,25,-85,15,-91,0,-93)
    b.facet(pearl,0,-97,9,-99,19,-96,26,-89,16,-94)
    b.facet(p.rim,5,-94,18,-93,26,-86,16,-91)
    // Broad silver shoulder flares above a deep violet equatorial band.
    b.plate(iron,3,-46,29,-53,49,-53,65,-50,75,-44,68,-39,42,-34,6,-32)
    b.facet(dusk,4,-44,28,-52,51,-52,72,-44,45,-39,20,-37)
    b.facet(silver,8,-45,32,-53,49,-53,65,-48,47,-47,19,-40)
    b.facet(pearl,14,-46,29,-52,47,-52,35,-50)
    b.facet(snow,21,-48,30,-52,39,-52,31,-51)
    b.plate(p.shade,17,-39,47,-46,68,-44,59,-39,28,-33)
    b.facet(p.base,17,-39,47,-46,68,-44,45,-42,28,-35)
    b.line(p.rim,2,32,-41,47,-45)
    b.line(aqua,2,42,-39,55,-42)
    b.line(dark,2,28,-39,34,-34)
    b.plate(dusk,7,-31,19,-37,30,-36,20,-26,12,-22)
    b.facet(pearl,7,-31,19,-37,30,-36,16,-31)
    b.line(p.trim,2,13,-27,19,-30)
  })
  b.crystal(0,-94,6,7,p)
  b.plate(iron,-24,-43,-12,-48,0,-45,12,-48,24,-43,16,-33,0,-23,-16,-33)
  for(const s of sides)b.at(0,0,s,()=>{
    b.facet(silver,0,-44,13,-47,24,-43,11,-40,5,-29)
    b.facet(pearl,5,-44,13,-47,22,-43,9,-44)
    b.facet(p.base,8,-31,13,-39,20,-41,14,-34)
  })
  b.crystal(0,-37,8,12,p)
  b.star(-3,-40,ice,3+round(charge*4))
}

export function cage(b:Pixels,p:Enamel){
  b.oval(dark,0,-8,27,8)
  b.oval(iron,0,-9,26,7)
  b.oval(p.shade,0,-10,24,5)
  b.plate(dark,-21,-45,0,-51,21,-45,21,-13,0,-9,-21,-13)
  b.facet(deep,-17,-46,17,-46,17,-14,-17,-14)
  b.facet(iron,-17,-46,-10,-46,-17,-26)
  for(const s of sides)b.at(0,0,s,()=>{
    b.plate(iron,18,-49,24,-44,25,-36,22,-18,27,-9,16,-8)
    b.facet(dusk,18,-46,23,-44,22,-34,19,-21,17,-12)
    b.facet(pearl,19,-46,23,-44,19,-28)
    b.block(aqua,17,-42,1,26)
    b.plate(p.shade,0,-48,12,-55,26,-49,20,-41,5,-45)
    b.facet(p.base,0,-48,12,-55,26,-49,17,-47)
    b.facet(silver,13,-55,24,-51,26,-49,16,-50,8,-52)
    b.plate(dusk,4,-14,15,-12,24,-17,26,-11,20,-6,4,-4)
    b.facet(silver,5,-14,15,-12,24,-17,22,-12,13,-9)
    b.line(p.rim,2,7,-7,16,-9)
    b.block(p.lamp,21,-11,3,2)
  })
  b.plate(iron,-12,-50,0,-60,12,-50,5,-45,-5,-45)
  b.crystal(0,-54,5,8,p)
  b.plate(p.shade,-8,-12,0,-16,8,-12,7,-5,0,-1,-7,-5)
  b.oval(dark,0,-9,6)
  b.oval(aqua,0,-11,3)
  b.oval(dark,0,-11,2)
  b.block(aqua,-4,-10,9,6);b.block(ice,-3,-10,6)
  b.block(dark,-1,-8,3,2);b.block(dark,0,-7,1,3)
}
