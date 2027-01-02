import { memorialSite, townMemorials } from '../game/memorial'
import { clamp, dist2, TILT, type Frame } from '../game/model'
import { visibility } from '../game/vision'
import { say } from '../i18n'
import { canvas, oval, rect, stamp, type Brush } from './art'
import { companyName, crest, silk } from './companyIdentity'
import { fieldLabels, labelFits } from './fieldLabels'

const ink='#221e36',shade='#414363',stone='#777f9d',edge='#b1c8dd',snow='#f0fbff'
const gold='#efac45',cream='#ffebad'
const monuments=new Map<number,HTMLCanvasElement>()
const portraits:string[]=[]

// The standard at half mast keeps the field device. A black ribbon
// hangs where the captain's honours would normally fly.
function colours(g:Brush,color:number){
  const p=silk[color],device=[crest.iron,crest.root,crest.mountain,crest.sky][color]
  rect(g,ink,13,9,4,47)
  rect(g,p.b,14,9,2,46)
  rect(g,p.y,14,9,1,43)
  stamp(g,['...#...','..#w#..','.#wyg#.','#wyygb#','.#ggb#.','..#b#..','.#####.','.#yyg#.'],11,3,p)
  rect(g,ink,1,17,28,4)
  rect(g,p.g,2,18,26,2)
  rect(g,p.y,2,18,25,1)
  for(let i=-10;i<=10;i++){
    const x=i+15, cut=Math.floor(Math.abs(i)*.6), height=30-cut
    rect(g,ink,x,20,1,height)
    if(Math.abs(i)===10)continue
    rect(g,Math.abs(i)>7?p.g:i===-6||i===5||i===6?p.d:p.c,x,21,1,height-3)
    rect(g,p.h,x,22,1,1)
    rect(g,p.g,x,17+height,1,2)
  }
  stamp(g,device,9,28,{w:p.d,g:p.d,y:p.d})
  stamp(g,device,9,27,p)
  stamp(g,['.##...##.','.#s###s#.','.##s#s##.','..#####..','..##.##..','.##..##..','.s#...s#.','##....##.','.#.....#.'],20,16,{'#':ink,s:shade})
}

function candle(g:Brush,x:number,y:number,phase:number){
  const lean=[0,1,0,-1][(phase+x)%4]
  rect(g,ink,x-2,y-2,5,7)
  rect(g,cream,x-1,y-1,3,5)
  rect(g,gold,x+1,y,1,4)
  oval(g,'#ff9d2633',x,y-4,6,6)
  oval(g,'#ff933580',x,y-4,3,3)
  rect(g,'#f7682b',x-1,y-6,3,4)
  rect(g,gold,x+lean,y-7,1,3)
  rect(g,'#fffbd1',x,y-5,1,4)
}

function flower(g:Brush,x:number,y:number,white=false){
  stamp(g,['....p....','...php...','..ppgpp..','..hppph..','ld..d..dl','.lllodd..','..odddo..'],x-4,y-2,
    {p:white?snow:'#ff4c56',h:white?edge:'#a52147',g:cream,l:'#72c968',d:'#20704d',o:'#13394a'})
}

function monument(color:number,visited:boolean,phase:number){
  const key=color*8+Number(visited)*4+phase
  const cached=monuments.get(key)
  if(cached)return cached
  const g=canvas(80,72)
  oval(g,'#241d3d59',40,58,39,10)
  oval(g,'#21172a83',40,57,33,8)
  colours(g,color)
  // Carved stone steps, lit on the left by the votives.
  const slab=(x:number,y:number,w:number,h:number)=>{
    rect(g,ink,x,y,w,h)
    rect(g,shade,x+1,y+1,w-2,h-2)
    rect(g,stone,x+1,y+1,w-5,h-3)
    rect(g,edge,x+2,y+1,w-6,2)
    rect(g,snow,x+2,y+1,w*.54,1)
    rect(g,edge,x+1,y+2,1,h-4)
  }
  slab(14,54,57,9)
  slab(20,48,45,8)
  slab(25,42,35,8)
  slab(30,24,25,21)
  slab(27,20,31,7)
  // A point-down sword with a jewel the colour of the company.
  stamp(g,[
    '......###......','.....#wyb#.....','.....#ycb#.....','.....#bb#......',
    '.....#yg#......','.....#gb#......','.....#yg#......','.....#gb#......',
    '.##..#####..##.','#yy##gwybg##yy#','#gyyywhccyyygb#','.##gggygbggg##.',
    '...##esld##....','....#esld#.....','....#esld#.....','....#esld#.....',
    '....#esld#.....','....#esld#.....','....#esld#.....','....#esld#.....',
    '.....#sl#......','......##.......'
  ],35,1,{...silk[color],s:snow,l:edge,e:stone,d:shade})
  // The bronze roll of names is framed by two laurel branches.
  rect(g,ink,33,28,18,14)
  rect(g,gold,34,29,16,12)
  rect(g,'#684044',35,30,14,10)
  stamp(g,['.gggggggggg.','............','ww.ww..w.www','............','w.www..ww.ww',
    '............','wwww...w.ww.','............','..gggggggg..'],36,31,{g:gold,w:cream})
  for(const dir of [-1,1]){
    g.save()
    g.translate(42,22)
    g.scale(dir,1)
    for(let i=0;i<5;i++){
      const x=6+2*i,y=-i*2
      rect(g,ink,x,y-3,3,5)
      rect(g,gold,x+1,y-2,1,4)
      rect(g,cream,x,y-2,1,2)
      rect(g,gold,x+2,y,3,1)
    }
    g.restore()
  }
  for(const [x,y] of [[26,49],[21,53],[58,49],[64,52],[52,56]])candle(g,x,y,phase)
  for(const [x,y] of [[10,56],[16,59],[72,55],[68,60],[59,61],[27,61]])flower(g,x,y)
  // The player's offering remains after leaving the town and resuming.
  if(visited)for(const [x,y] of [[32,55],[48,55],[44,58],[36,58],[40,54]])flower(g,x,y,true)
  monuments.set(key,g.canvas)
  return g.canvas
}

export function memorialPortrait(color:number,visited:boolean){
  const key=color*2+Number(visited)
  if(portraits[key])return portraits[key]
  const g=canvas(160,144)
  g.drawImage(monument(color,visited,0),0,0,160,144)
  return portraits[key]=g.canvas.toDataURL()
}

export function drawMemorials(g:Brush,f:Frame,ox:number,oy:number,z:number,quiet:boolean,labels:boolean){
  const l=f.basin?.journey?.standard
  if(!l?.memorials?.length||!f.basin?.frontier)return
  const dpr=g.getTransform().a,w=g.canvas.width/dpr,h=g.canvas.height/dpr
  const hero=f.heroes[0],reserved=fieldLabels(g)
  g.save()
  g.imageSmoothingEnabled=false
  g.font='800 15px Barlow, "Microsoft YaHei", sans-serif'
  g.textAlign='center'
  g.textBaseline='middle'
  for(const town of f.basin.frontier.towns){
    const site=memorialSite(town),x=Math.round(ox+site.x*z),y=Math.round(oy+site.y*TILT*z)
    if(x< -70*z||x>w+70*z||y< -26*z||y>h+105*z)continue
    const m=townMemorials(l,town.id)[0]
    if(!m)continue
    const sight=visibility(f,0,site)
    if(!sight)continue
    const visited=m.visited!==undefined,phase=quiet||sight<2?0:Math.floor(f.tick/10)%4
    const art=monument(m.color,visited,phase)
    // Keep the stone visible over passing troops, but let the player
    // step through it without losing their silhouette or aiming cursor.
    const dx=Math.abs(hero.x-site.x),dy=(hero.y-site.y)*TILT
    g.save()
    if(hero.hp)g.globalAlpha*=clamp(Math.max(dx-60,-dy-90,dy-45)/32,.2,1)
    g.drawImage(art,Math.round(x-70*z),Math.round(y-102*z),Math.round(140*z),Math.round(126*z))
    g.restore()
    if(!labels||!reserved||sight<2||dist2(hero,site)>(visited?230:495)**2)continue
    const name=companyName(m.color)+say(' memorial','纪念碑'),newNames=!visited&&town.owner===0
    const half=Math.ceil(g.measureText(name).width/2)+13
    const center=clamp(x,half+4,w-half-4)
    for(const top of [y-Math.round(106*z)-24,y+Math.round(24*z)]){
      const box={left:center-half,right:center+half,top,bottom:top+24}
      if(top<4||box.bottom>h-4||!labelFits(reserved,box))continue
      reserved.push(box)
      rect(g,'#101a2df5',box.left,top,2*half,24)
      rect(g,silk[m.color].h,box.left,top,3,24)
      g.fillStyle=newNames?cream:snow
      g.fillText(name,center+2,top+12)
      if(newNames)stamp(g,['..#..','.###.','#####','.###.','..#..'],box.left+6,top+10,{'#':gold})
      break
    }
  }
  g.restore()
}
