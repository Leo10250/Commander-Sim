// Small woodcuts for the expedition post. A shared evening skyline sits behind
// each scene. Grouping the final scanlines by ink keeps the SVG tree shallow.
export function letterArt(scene:'watch'|'refuge',win:boolean):string{
  const watch=scene==='watch',ink='#191936',plum='#392844',wood='#88475a'
  const gold='#ffbd53',fire='#ff672e',cream='#fff6b3',snow='#dafbff',ice='#83c6df'
  const pixels=Array.from({length:40},()=>Array<string>(100))
  function box(x:number,y:number,w:number,h:number,color:string){
    for(let i=Math.max(0,y);i<Math.min(40,y+h);i++)
      pixels[i].fill(color,Math.max(0,x),Math.min(100,x+w))
  }
  function stamp(x:number,y:number,rows:string[],colors:Record<string,string>){
    rows.forEach((line,i)=>{
      for(let j=0;j<line.length;j++)if(colors[line[j]])box(x+j,y+i,1,1,colors[line[j]])
    })
  }
  function disk(x:number,y:number,r:number,color:string){
    for(let i=-r;i<=r;i++){
      const w=Math.round(Math.sqrt((r+.25)**2-i*i))
      box(x-w,y+i,2*w+1,1,color)
    }
  }
  const sky=watch?['#623d77','#9a4579','#d45668','#f68357','#ffb457']:
    ['#18295b','#194981','#216a9e','#3496bb','#61c5d0']
  sky.forEach((c,i)=>box(0,4*i,100,24,c))
  for(const x of [4,19,33,47,50,73,82,95])box(x,x*19%9,1,1,cream)
  if(watch){
    disk(66,15,8,gold)
    disk(66,15,6,cream)
    box(40,13,23,1,'#ffad65')
    box(76,10,18,1,'#ff9961')
    box(81,9,9,1,'#ff9961')
    box(69,17,11,1,gold)
  }else{
    disk(24,8,5,snow)
    disk(26,6,4,sky[1])
    for(const x of [13,40,62,89]){
      box(x-1,5,3,1,ice)
      box(x,4,1,3,snow)
    }
  }
  for(const [x,y] of [[5,15],[23,20],[39,10],[58,19],[69,22],[87,12],[104,18]]){
    for(let i=0;i<16;i++){
      const w=Math.floor(i*1.35)
      box(x-w,y+i,2*w+1,1,watch?'#b74d63':i<4?snow:'#5175af')
      box(x,y+i,w+1,1,watch?'#873c5c':i<4?ice:'#355587')
    }
  }
  function pine(x:number,y:number,h:number,c:string){
    for(let i=0;i<h;i++){
      const w=Math.floor(i*.23+i%5*.42)
      box(x-w,y+i,2*w+1,1,c)
    }
  }
  for(let x=0;x<104;x+=3){
    const y=(watch?23:19)+(x*11)%7
    pine(x,y,31-y,watch?'#613355':'#243c69')
  }
  box(0,30,100,10,watch?'#cb5656':ice)
  if(watch){
    // Riders under the low sun.
    for(let x=52;x<100;x++){
      const y=32-Math.floor(x*x/820)
      box(x,y-2,1,8,'#cd606a')
      box(x,y+1,1,4,'#fe9859')
    }
    for(const [x,y] of [[79,15],[60,19]]){
      box(x+9,y-9,1,17,ink)
      box(x+10,y-8,9,5,ink)
      box(x+10,y-7,8,3,'#ac213b')
      box(x+10,y-7,8,1,'#ff7431')
      box(x+11,y-6,2,1,cream)
      stamp(x,y,[
        '.......gg........','......gkkk.......','......kwk........',
        '...g..kkkkrr.....','..gkkkkkkkkrrr...','.gkwakkkkkkkgrrr.',
        'gkk.kkkkkkkkkkka.','....akkkrkkak.kk.','...akk.k...kk...k',
        '..k...k....k.k...','..k..k....k...kk.','.k...k....k.....k',
      ],{a:wood,g:'#fe995b',w:cream,r:'#f73728',k:ink})
    }
    for(let x=0;x<100;x++){
      const y=36-Math.floor(x*x/910)-x%2
      box(x,y,1,40-y,ink)
      if(x%9<7)box(x,y+1,1,1,plum)
    }
    // Gatehouse, signal flag, and sentries in royal blue.
    box(8,2,1,16,ink)
    box(8,1,1,2,gold)
    box(0,3,8,6,'#3064df')
    box(0,3,8,1,ice)
    box(2,5,5,2,cream)
    box(3,7,3,1,gold)
    for(const [x,y] of [[11,4],[28,12]]){
      stamp(x,y,[
        '.........w.','...kkkk..wk','..kwwwhk.g.','..khhhdk.k.',
        '..kddkkk.k.','..khkkwk.k.','.kkdkmkk.k.','kbbhwwdkgk.',
        'kmbbdgdkkk.','kmbkbbdk.k.','kbbkkkkk.k.',
      ],{w:snow,h:ice,d:'#607096',k:ink,g:gold,b:'#2255b5',m:'#408fff'})
    }
    for(const [x,y,w] of [[19,20,23],[0,12,23]]){
      box(x,y+4,w,29,ink)
      for(let j=0;j<w;j+=8){
        box(x+j,y,6,5,ink)
        box(x+j+1,y+1,4,3,'#575075')
        box(x+j+1,y+1,4,1,'#efa270')
      }
      box(x,y+5,w,1,'#b07978')
      for(let j=0;j<22;j+=4)for(let i=1;i<w-6;i+=7){
        box(x+i+j%8,y+7+j,6,3,j%8?plum:'#453457')
        box(x+i+j%8,y+7+j,6,1,j%8?'#5a3f5c':'#595478')
      }
      box(x+7,y+9,4,9,ink)
      box(x+8,y+10,2,6,gold)
    }
    function flame(x:number,y:number){
      stamp(x,y,['...r..','..rr..','r.gr.r','rgwgrr','rgwwgr','.gggg.'],{r:fire,g:gold,w:cream})
    }
    for(const [x,y] of [[17,14],[36,22]]){
      box(x+2,y+5,2,7,ink)
      flame(x,y)
    }
    for(let x=41;x<60;x+=4){
      const y=win?29:30+x%7
      box(x,y,4,12,ink)
      box(x+1,y-1,3,11,win?wood:plum)
      box(x+1,y,1,10,win?'#b86744':wood)
      box(x+1,y-1,2,1,gold)
    }
    if(win){
      box(41,34,20,2,ink)
      box(41,34,20,1,gold)
    }
    else for(const x of [42,47,51,55])flame(x,25+x%6)
  }else{
    // Snowbound timber lodge. Warm light spills out onto the road.
    const light=win?cream:'#4d648a'
    box(0,30,100,3,snow)
    for(let i=0;i<9;i++)box(70-i*4,31+i,8+i*2,1,win?i<4?gold:cream:'#568cb8')
    box(50,15,43,18,ink)
    box(51,16,40,15,wood)
    for(let i=0;i<4;i++)box(51,19+i*3,40,1,plum)
    box(80,6,6,11,ink)
    box(79,5,8,2,snow)
    if(win){
      box(82,2,4,2,ice)
      box(85,0,8,2,ice)
    }
    for(let i=0;i<14;i++){
      const x=69-i*2
      box(x,6+i,6+i*4,1,ink)
      box(x+2,6+i,2+i*4,1,i%3?'#234d75':'#316693')
      for(const u of [x,73+i*2])box(u,5+i,4,2,snow)
    }
    box(45,19,53,2,ink)
    for(const x of [54,81]){
      box(x-1,21,8,9,ink)
      box(x,22,6,6,win?'#fd8a37':plum)
      box(x,23,6,4,light)
      box(x+2,22,1,6,wood)
      box(x,24,6,1,wood)
      box(x-1,29,8,1,snow)
    }
    box(65,20,13,13,ink)
    box(67,21,9,11,win?fire:plum)
    if(win){
      box(68,22,7,10,gold)
      box(69,25,5,7,cream)
    }else box(74,27,1,1,gold)
    box(64,8,15,2,ink)
    box(65,9,13,12,ink)
    box(66,9,11,11,'#fff8dd')
    box(70,11,3,7,'#cb2849')
    box(68,13,7,3,'#cb2849')
    for(const x of [3,97])pine(x,7,31,ink)
    for(const x of [15,46]){
      box(x,19,1,15,ink)
      box(x,19,6,1,ink)
      box(x+2,20,5,7,ink)
      box(x+3,21,3,5,gold)
      box(x+4,22,1,3,cream)
    }
    // A family on foot, wrapped in traveling cloaks.
    for(const [x,y,c] of [[42,26,'#2463ad'],[23,25,'#ba3743']] as const){
      box(x-1,y+12,14,1,'#426497')
      stamp(x,y,[
        '...kkkk...','..kggcck..','.kgccccck.','.kcccgggk.',
        'kwwkckgkk.','kwdkcckk..','kddkggggkk','kddkcccckg',
        '.kkcckck.k','.kcckcck.k','kkkkkkkk.k','..kk..kk.k',
      ],{k:ink,g:gold,w:snow,d:'#6987af',c})
    }
    if(!win){
      for(let i=0;i<8;i++)box(88-i,30+i,2+i*2,1,i<2?snow:'#455e86')
      box(87,34,4,4,ink)
    }
  }
  const paths=new Map<string,string>()
  pixels.forEach((row,y)=>{
    for(let start=0,x=0;x<row.length;start=x){
      const color=row[start]
      while(x<row.length&&row[x]===color)x++
      paths.set(color,(paths.get(color)??'')+`M${start} ${y}h${x-start}v1H${start}Z`)
    }
  })
  const layers=Array.from(paths,([c,d])=>`<path fill="${c}" d="${d}"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 40" width="100%" preserveAspectRatio="none" shape-rendering="crispEdges" aria-hidden="true">${layers}</svg>`
}
