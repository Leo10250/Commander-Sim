import { canvas, oval, random, rect } from './art'

export type StreetHome = 'hall' | 'home' | 'herbs'

const ink='#24203a', night='#19162e', bronze='#783923', rust='#ac5523'
const gold='#ffb72e', honey='#ffdc72', white='#fffbe0'
const stone=['#554967','#847990','#afa2a5','#d9c9b9','#f6e5c9',white]
const wood=['#3e2330','#63332b','#90482a','#c57234','#f49e48','#ffdb88']
const tiles=['#192555','#1c3978','#2657a4','#3578cd','#589de5','#93d4ff']
const glass=['#1f183f','#442982','#7444d6','#c964ff','#ffc5ff','#fffff1']
const round=Math.round
const pi=Math.PI

// The local origin is the foot of the steps. Only the building is cached,
// allowing the street to sort it against the actual party every frame.
function facade(g:CanvasRenderingContext2D,kind:StreetHome){
  const rng=random(kind==='hall'?841:339)
  const roll=(n:number)=>Math.floor(rng()*n)
  const box=(c:string,x:number,y:number,w=1,h=1)=>rect(g,c,x,y,w,h)
  const disk=(c:string,x:number,y:number,w:number,h:number)=>oval(g,c,x,y,w,h)
  function line(c:string,x:number,y:number,a:number,b:number,w=1,h=1){
    const steps=Math.max(1,Math.ceil(Math.max(Math.abs(x-a),Math.abs(y-b))))
    for(let i=0;i<=steps;i++)box(c,x+(a-x)*i/steps,y+(b-y)*i/steps,w,h)
  }
  function brick(x:number,y:number,w:number,h:number,lit:number){
    box(stone[lit],x,y,w,h)
    box(stone[lit+1],x,y,w)
    box(stone[lit-1],x+w-1,y+1,1,h-1)
    if(w>=5&&h>=3)box(stone[lit-1],x+roll(w-3),y+h-1,2)
  }
  function post(x:number,y:number,w:number,h:number){
    box(ink,x,y,w,h)
    box(wood[2],x+1,y,w-2,h)
    box(wood[3],x+1,y,2,h)
    box(wood[4],x+1,y,1,h)
    for(let j=4;j<h-2;j+=9)box(wood[1],x+2,y+j,1,3)
  }
  function pot(x:number,y:number,bloom:boolean){
    disk(ink,x,y-2,5,2)
    box(ink,x-4,y-7,9,6)
    for(let i=0;i<7;i++)box(wood[[2,4,3,3,2,2,1][i]],x-3+i,y-5,1,5)
    box(ink,x-5,y-7,11,3)
    box(wood[3],x-4,y-6,9)
    box(wood[5],x-3,y-6,3)
    disk('#1b3540',x,y-9,5,3)
    for(let j=0;j<14;j++){
      const a=x+roll(9)-4,b=y-7-roll(4)-round((4-Math.abs(a-x))*.7)
      box('#276148',a,b,2,3)
      box(a<=x?'#89be43':'#519730',a,b,2)
      if(j%3===0){
        box(bloom?'#cb66d8':'#c1e753',a,b-1,2,2)
        box(bloom?'#fff5d3':'#f6dc66',a,b-2)
      }
    }
  }
  function lantern(x:number,y:number){
    box(ink,x,y-5,1,10)
    box(ink,x-3,y-3,7,7)
    box(rust,x-2,y-2,5,5)
    box(gold,x-2,y-2,4,4)
    box(white,x-1,y-2,2,3)
    box(bronze,x-2,y-4,5)
    box(honey,x-2,y-4,3)
    box(gold,x,y+4)
  }
  function ivy(x:number,y:number,n:number){
    for(let i=0;i<n;i+=2){
      const h=2+roll(6)
      box('#21403b',x+i,y,2,h+1)
      box('#599138',x+i,y-1,2,h)
      box('#adc544',x+i,y-1,1,2)
      if(roll(3)===0)box('#93bb48',x+i-1,y+h-3,2,2)
    }
  }

  function cottage(herbs:boolean){
    // White gable, then the receding side wall. Each upright sits on its
    // own sill, aligned with the slope of the roof and the foundation.
    for(let x=-36;x<=36;x++){
      const m=herbs?-x:x
      const y=m<4?-3:-3-round((m-4)/6)
      const top=m<4?-33-round((20-Math.abs(m+16))*1.33):y-30
      const face=m<4
      box(ink,x,top,1,y-top+1)
      if(Math.abs(m)===36)continue
      box(face?(herbs?'#ffe1ac':'#fff2cf'):herbs?'#e9c497':'#c19578',x,top+2,1,y-top-4)
      box(face?'#dcc19d':'#876864',x,top+2,1,6)
      box(face?'#f8d7a4':'#a37d6c',x,y-10,1,5)
      box(wood[1],x,y-5,1,3)
      box(stone[1],x,y-3,1,3)
      box(stone[m%6===0?1:face?3:2],x,y-3,1,2)
    }
    const direction=herbs?-1:1
    for(const i of [-34,4,19,34]){
      const base=i<=4?-5:-5-round((i-4)/6)
      post(i*direction-2,base-29,5,29)
      box(wood[0],i*direction-2,base-4,5)
      box(wood[4],i*direction-1,base-3,3)
    }
    const cx=-16*direction
    for(const d of [-1,1]){
      line(wood[0],cx+d*16-1,-34,cx+d*6-1,-23,3,3)
      line(wood[3],cx+d*16,-34,cx+d*6,-23)
    }
    box(wood[0],cx-18,-35,36,5)
    box(wood[3],cx-17,-34,34,2)
    box(wood[4],cx-17,-34,14)
    for(const i of [-8,0,8])post(cx+i-1,-54+Math.abs(i),3,20-Math.abs(i))
    box(wood[0],cx-11,-44,23,3)
    box(wood[3],cx-11,-43,23)
    function window(x:number,y:number,r:number){
      box(wood[0],x-r-2,y-2,2*r+5,14)
      box(wood[3],x-r-1,y-1,2*r+3,12)
      box(ink,x-r,y,2*r+1,10)
      for(const dx of [-1,1])for(const dy of [1,5]){
        const j=x+(dx<0?-r+1:1)
        box('#f68a29',j,y+dy,r-1,dy===1?3:4)
        box(honey,j,y+dy,r-1,2)
        box(white,j,y+dy,2,dy===1?2:1)
      }
      box(wood[1],x-r-3,y+11,2*r+7,2)
      box(wood[5],x-r-2,y+11,2*r+4)
    }
    function door(x:number,y:number){
      box(wood[0],x-8,y-24,17,24)
      box(wood[3],x-7,y-23,15,21)
      box(ink,x-6,y-22,13,21)
      for(let i=-5;i<=5;i++){
        box(wood[(i+5)%3===0?1:i<0?3:2],x+i,y-17,1,16)
        box(wood[i%4===0?1:4],x+i,y-21,1,3)
      }
      for(let i=0;i<3;i++){
        box(ink,x-6,y-4-i*6,6)
        box(wood[4],x-5,y-5-i*6,4)
      }
      box(ink,x+2,y-11,3,4)
      box(gold,x+3,y-10,2,2)
      box(white,x+3,y-10)
      box(ink,x-10,y-2,21,4)
      brick(x-9,y-2,19,2,3)
    }
    if(herbs){
      door(15,-4)
      window(-13,-31,4)
      window(-27,-33,4)
      lantern(30,-21)
    }else{
      for(const d of [-1,1]){
        const x=-18+d*10
        post(x,-26,5,13)
        box(wood[1],x,-24,5)
        box(wood[1],x,-16,5)
        box(wood[4],x+1,-23,3)
      }
      window(-16,-25,6)
      door(13,-7)
      lantern(27,-24)
    }
    // Staggered blue shingle courses. Narrow dark edges face down the pitch.
    for(let row=0;row<=30;row++){
      const start=-16+row*.74
      for(let u=0;u<44;u++){
        const x=(start+u*.84)*direction,y=-59+row-u*.16
        const step=(u+Math.floor(row/5)%2*4)%9
        const light=(u<14||herbs?1:0)+(step===1?1:0)
        const tone=row%5===4?0:step===0?1:row%5===0?3+light:2+light
        box(tiles[tone],x,y,2,2)
      }
    }
    for(let j=0;j<34;j++){
      const u=j*.7
      box(ink,(20+u)*direction,-66+j,2)
      box(tiles[3],(19+u)*direction,-66+j,1)
    }
    line(ink,6*direction,-29,43*direction,-35,1,4)
    line(wood[3],6*direction,-29,43*direction,-35,1,1)
    line(ink,cx,-61,20*direction,-67,1,4)
    line(tiles[4],cx,-60,20*direction,-66)
    line(tiles[2],cx,-59,20*direction,-65)
    for(const d of [-1,1]){
      line(ink,cx-2,-61,cx+d*25-2,-29,5,5)
      line(wood[3],cx-1,-60,cx+d*25-1,-28,3,2)
      line(wood[5],cx,-60,cx+d*25,-28)
      box(wood[1],cx+d*25-1,-28,3,3)
      box(wood[4],cx+d*25-1,-28,2,2)
    }
    box(ink,cx-2,-62,5,5)
    box(gold,cx-1,-61,3,3)
    box(white,cx-1,-61,2)
    if(!herbs){
      box(ink,14,-69,10,19)
      for(let i=0;i<4;i++)brick(15,-68+4*i,8,4,3)
      box(stone[1],21,-68,2,16)
      box(stone[1],19,-68,1,4)
      box(stone[1],17,-60,1,4)
      box(ink,12,-72,14,6)
      brick(13,-71,12,4,3)
      box(ink,15,-71,8)
      box(tiles[1],13,-52,12,2)
      ivy(-34,-32,7)
      box(ink,-23,-13,15,4)
      box(wood[3],-22,-12,13,2)
      for(let i=-22;i<-9;i+=2){
        box('#294e3a',i,-14,2,2)
        box(i%4?'#ed903f':'#a7c844',i,-15,2,2)
        box(white,i,-15)
      }
      pot(-29,-2,false)
      pot(33,-5,true)
    }else{
      // Apothecary sign and bunches of drying herbs hung under the eaves.
      box(wood[0],8,-49,15,16)
      box(gold,9,-48,13,14)
      box('#225042',10,-47,11,12)
      line(white,12,-37,18,-44)
      for(let i=0;i<3;i++){
        box('#92d35c',12+i*2,-41-i*2,2,3)
        box('#daef77',14+i*2,-38-i*2,3,2)
      }
      for(let i=0;i<5;i++){
        const x=-34+i*6,y=-21+round(i*.65)
        box(wood[0],x,y-3,1,8)
        for(let d=-2;d<=2;d++){
          line(i%2?'#386f37':'#68316a',x,y,x+d,y+7+roll(3))
          line(i%2?'#94bd38':'#da6bd7',x,y+2,x+d,y+6)
        }
        box(honey,x-1,y,3)
      }
      ivy(29,-32,8)
      pot(-35,-5,true)
      pot(0,-4,false)
      pot(32,-2,true)
    }
  }
  function gem(x:number,y:number,r:number){
    for(let j=-r*2;j<=r*2;j++){
      const w=r-Math.ceil(Math.abs(j)/2)
      box(ink,x-w-1,y+j,w*2+3)
      box(glass[2],x-w,y+j,w*2+1)
      box(glass[3],x-w,y+j,w+1)
      if(j<=0)box(glass[4],x-w,y+j)
      if(w>1&&j<r)box(glass[5],x,y+j)
    }
  }
  function pillar(x:number,y:number,h:number,w=7){
    const a=x-(w>>1)
    box(ink,a-1,y-h,w+2,h)
    for(let i=0;i<w;i++)box(stone[i===0?5:i===w-1?1:i>w*.55?2:4],a+i,y-h,1,h)
    for(let j=4;j<h-4;j+=7)box(stone[2],a,y-j,w-1)
    for(const j of [y-h,y-6]){
      box(ink,a-2,j,w+4,6)
      brick(a-1,j+1,w+2,4,3)
      box(bronze,a-1,j+3,w+2,2)
      box(gold,a-1,j+3,w+1)
      box(honey,a-1,j+3,w>>1)
    }
  }
  function arch(x:number,y:number,w:number,h:number){
    for(let i=-w;i<=w;i++){
      const top=y-h-round(Math.sqrt(w*w-i*i)*1.23)
      box(ink,x+i,top,1,y-top+1)
      if(Math.abs(i)>=w-1)continue
      box(stone[i<0?4:3],x+i,top+1,1,y-top-1)
      box(i<0?white:stone[4],x+i,top+1,1,2)
      if(i%4===1)box(stone[2],x+i,top+3,1,3)
      if(Math.abs(i)>=w-4)continue
      const t=top+5+round(Math.abs(i)/w*2)
      box(bronze,x+i,t,1,y-t)
      box(gold,x+i,t+1)
      box(night,x+i,t+2,1,y-t-2)
    }
  }
  function flag(x:number,y:number){
    for(let i=-6;i<=6;i++){
      const h=25-Math.abs(i)
      box(ink,x+i,y,1,h+1)
      if(Math.abs(i)<6){
        box(Math.abs(i)===5?gold:i<0?'#325bce':'#233883',x+i,y,1,h-1)
        box(gold,x+i,y+h-1)
      }
    }
    box(ink,x-8,y-1,17,3)
    box(gold,x-7,y,15)
    box(honey,x,y+5,1,12)
    box(honey,x-4,y+10,9)
    for(const d of [-1,1])line(gold,x-2,y+10-2*d,x+2,y+10+2*d)
    box(white,x-1,y+9,3,3)
  }
  function wings(){
    for(const d of [-1,1]){
      const cx=d*73
      // Return walls climb in two shallow tiers behind the rotunda.
      for(let i=0;i<3;i++){
        const a=(51+11*i)*d
        arch(a,-55,8,16)
        pillar(a+6*d,-55,24,3)
        box(ink,a-6,-84,14,5)
        brick(a-6,-83,14,3,3)
      }
      for(let j=0;j<4;j++)brick(cx-17,-43+j*6,34,6,2)
      box(ink,cx-19,-20,39,7)
      brick(cx-18,-19,37,5,3)
      arch(cx,-20,18,24)
      for(const dir of [-1,1])pillar(cx+14*dir,-18,28,7)
      for(let i=-15;i<=15;i++){
        const y=-45-round(Math.sqrt(225-i*i)*1.25)
        box('#0f385a',cx+i,y,1,4)
        box('#248499',cx+i,y,1,2)
        box(honey,cx+i,y+3)
      }
      box(gold,cx,-59,1,13)
      box(white,cx-1,-49,3)
      disk('#362054',cx,-39,7,11)
      disk('#652995',cx,-39,5,9)
      gem(cx,-39,4)
      // A small chased crescent crowns either end of the gallery.
      for(let j=-6;j<=6;j++)for(let i=-6;i<=6;i++){
        if(i*i+j*j>38||i*i+(j+3)**2<25)continue
        box(i*i+j*j>26?bronze:j<2?gold:honey,cx+i,-70+j)
      }
      for(let j=0;j<4;j++){
        box(ink,cx-10-j,-20+2*j,21+2*j,3)
        box(stone[4],cx-9-j,-20+2*j,19+2*j)
        box(stone[2],cx-9-j,-19+2*j,19+2*j)
      }
      pot(cx+15*d,-13,true)
    }
  }
  function rotunda(){
    for(let x=-58;x<=58;x++){
      const lift=round((1-Math.sqrt(1-(x/58)**2))*14)
      const y=-11-lift
      box(ink,x,y-49,1,50)
      if(Math.abs(x)===58)continue
      const tone=x<-48?3:x<-8?4:x<31?3:2
      box(stone[tone],x,y-48,1,48)
      for(let j=0;j<6;j++){
        const a=y-7-j*7
        box(stone[tone-1],x,a)
        if((x+j*6)%12===0)box(stone[tone-1],x,a-6,1,6)
      }
      box('#32243855',x,y-48,1,10)
      box(stone[1],x,y-5,1,5)
      box(stone[tone],x,y-4,1,3)
      box(stone[tone+1],x,y-4)
      box(stone[5],x,y-42,1,2)
    }
    for(const d of [-1,1]){
      for(const a of [27,50]){
        const x=d*a,y=a===27?-18:-23
        arch(x,y,8,18)
        for(let i=-2;i<=2;i++){
          box(i<=0?'#418adf':'#8f63df',x+i,y-18+Math.abs(i),1,16-Math.abs(i))
          box(i<0?white:gold,x+i,y-18+Math.abs(i),1,4)
        }
        box(ink,x,y-18,1,15)
        for(let i=0;i<3;i++)box(ink,x-3,y-5-i*5,7)
        brick(x-6,y,13,3,3)
      }
      pillar(d*56,-19,44,5)
      pillar(d*38,-14,43,7)
      flag(d*38,-52)
    }
    // Upstage rim behind the cutaway dome, then the polished star basin.
    const roof:[string,number,number,number][]=[
      [ink,-65,61,16],[bronze,-66,60,16],[gold,-67,60,16],[honey,-68,59,16],
      ['#164568',-68,57,15],['#116e89',-70,56,15],[gold,-71,52,14],[night,-71,51,13],
    ]
    for(const [c,y,w,h] of roof)disk(c,0,y,w,h)
    for(let i=0;i<5;i++)disk(['#292458','#3d287a','#56339e','#a455d0','#eca2f9'][i],-5,-69,44-i*9,10-i*2)
    for(let j=0;j<64;j++){
      const x=roll(81)-40,y=roll(19)-9
      if((x/42)**2+(y/10)**2<1)box(roll(3)?'#cb9cfe':white,x,y-70)
    }
    // Double doors, the deep stone porch and the front steps.
    arch(0,-12,20,22)
    disk('#371c51',0,-45,7,8)
    disk('#612688',0,-45,4,7)
    for(let x=-11;x<=11;x++){
      const y=-40+Math.abs(x)
      box(ink,x,y,1,-12-y)
      if(Math.abs(x)>9)continue
      box(x%3===0?wood[1]:wood[x<0?3:2],x,y+1,1,-13-y)
      box(x===0?bronze:gold,x,y+1,1,3)
      box(glass[2],x,-16,1,3)
      if(Math.abs(x)<8)box(glass[3],x,-15,1,2)
      if(Math.abs(x)<4)box(glass[4],x,-14)
    }
    for(const d of [-1,1]){
      box(ink,d*3-1,-24,3,5)
      box(gold,d*3,-23,2,3)
      box(white,d*3,-23)
      pillar(d*16,-12,23,7)
      pot(d*24,-10,false)
      lantern(d*19,-30)
    }
    gem(0,-46,3)
    for(let j=0;j<6;j++){
      box(ink,-14-j,-12+2*j,29+2*j,3)
      box(stone[5],-13-j,-12+2*j,27+2*j)
      box(stone[2],-13-j,-11+2*j,27+2*j)
      box(stone[3],j%2?-9:5,-12+2*j,1,2)
      for(const d of [-1,1]){
        box(ink,d*(16+j)-3,-14+2*j,7,5)
        brick(d*(16+j)-2,-14+2*j,5,3,d>0?3:4)
      }
    }
  }
  function moon(){
    const teal=['#102748','#135172','#13748d','#2299ad','#4dcbd0','#99eff0','#deffef']
    // The front brass lip and far shell separate in a crescent, revealing
    // the sky map inside. Meridians converge on the tip above the opening.
    for(let j=1;j<64;j++){
      const y=j-120,u=Math.sqrt(1-(1-j/64)**2)
      const left=4-round(65*u)
      const inner=4-round(Math.sqrt(1-((j-32)/32)**2)*33)
      const right=4-round(Math.sqrt(1-((j-32)/32)**2)*19)
      for(let i=left;i<=right;i++){
        const t=(i-left)/Math.max(1,inner-left)
        const base=y+round((t-1)*8*j/64)
        const top=base-round((1-u)*4)
        if(i>inner){
          if(j>44||j<2)continue
          box(i>=right-1?ink:'#241a48',i,y,1,2)
          if(roll(9)===0)box('#49318a',i,y)
          continue
        }
        const rib=Math.abs(t*4-round(t*4))<.065
        const level=round(5-2*t-3*j/64)+(j%10===0?1:0)
        const shade=rib||j%10===9?1:Math.max(1,Math.min(level,6))
        box(i===left?ink:teal[shade],i,top,1,2)
        if(rib)box(teal[Math.min(5,shade+2)],i+1,top,1,2)
      }
    }
    // Thick curved band around the opening and its inset rivets.
    for(let i=0;i<=120;i++){
      const a=i*pi/120
      const x=1-round(29*Math.sin(a)),y=-88-round(32*Math.cos(a))
      box(ink,x-4,y-2,10,5)
    }
    for(let i=0;i<=120;i++){
      const a=i*pi/120
      const x=1-round(29*Math.sin(a)),y=-88-round(32*Math.cos(a))
      box(bronze,x-3,y-1,8,4)
      box(gold,x-3,y-1,6,3)
      box(honey,x-3,y-1,3,2)
    }
    for(let i=0;i<10;i++){
      const a=(i+.5)*pi/10,x=1-round(29*Math.sin(a)),y=-88-round(32*Math.cos(a))
      box(rust,x,y,2,2)
      box(white,x,y)
    }
  }
  function orrery(){
    const x=27,y=-96
    line(ink,12,-71,40,-116,4,3)
    line(gold,13,-71,41,-116,2)
    disk(bronze,14,-71,6,2)
    disk(gold,14,-72,5,1)
    disk(ink,x,y,9,9)
    disk('#165485',x,y,8,8)
    disk('#26a6c1',x-2,y-2,6,6)
    disk('#9dedf0',x-4,y-4,3,2)
    for(const [r,h,a] of [[23,15,-.27],[19,7,.35],[18,6,-1.1]]){
      for(const width of [4,2,1]){
        for(let i=0;i<=160;i++){
          const u=2*pi*i/160,dx=Math.cos(u)*r,dy=Math.sin(u)*h
          const px=x+Math.cos(a)*dx-Math.sin(a)*dy,py=y+Math.cos(a)*dy+Math.sin(a)*dx
          box(width===4?ink:width===2?gold:i<90?rust:white,px-(width>>1),py-(width>>1),width,width)
        }
      }
    }
    for(const [a,b] of [[42,-115],[7,-87],[45,-92]]){
      disk(ink,a,b,3,3)
      disk(gold,a,b,2,2)
      box(white,a-1,b-1,2)
    }
  }
  if(kind==='hall'){
    wings()
    rotunda()
    moon()
    orrery()
  }else cottage(kind==='herbs')
}

const sheets=new Map<StreetHome,HTMLCanvasElement>()

export function streetHome(g:CanvasRenderingContext2D,kind:StreetHome,x:number,y:number,time:number):void {
  const radius=kind==='hall'?96:46,h=kind==='hall'?126:74
  let sheet=sheets.get(kind)
  if(!sheet){
    const art=canvas(2*radius,h+1)
    art.translate(radius,h)
    facade(art,kind)
    sheet=art.canvas
    sheets.set(kind,sheet)
  }
  x=round(x)
  y=round(y)
  g.drawImage(sheet,x-radius,y-h)
  if(kind==='hall'){
    for(const [dx,dy] of [[-7,-70],[-15,-76],[9,-67],[73,-39],[-73,-39]]){
      const r=1+round(1.5+1.5*Math.cos(time*3+dx))
      rect(g,'#ffcdf9',x+dx-r,y+dy,2*r+1,1)
      rect(g,'#ffcdf9',x+dx,y+dy-r,1,2*r+1)
      rect(g,'#ffffef',x+dx-1,y+dy-1,3,3)
    }
  }else if(kind==='home'){
    for(let i=0;i<5;i++){
      const u=(time*.45+i*.2)%1
      const r=round(2+u*3)
      oval(g,['#fff8e4b0','#efe1deb0','#faf1ec88','#ede1d84c','#ffeee81b'][Math.floor(u*5)],
        x+19+u*8+Math.sin(u*7+time)*2,y-73-u*15,r,r-1)
    }
  }
}
