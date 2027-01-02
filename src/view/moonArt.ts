import { canvas, type Brush } from './art'

// Coordinates measured on the original alpha atlases. Preserve the full
// resolution and aspect ratio up to the GPU. The base of the stairs is the
// registration point for both drawing and collision.
const halls=[[58,584,651,412],[826,554,666,441],[21,14,1493,523]]
const shops=[[76,132,378,351],[558,117,405,367],[1064,45,415,441],
  [50,627,404,327],[523,582,439,372],[1028,550,466,408]]
const watch=[[69,4,358,1009],[576,4,352,1009],[1031,81,456,438],[1038,586,426,404]]
const beds=[[787,44,724,268],[787,361,724,270],[787,678,724,300]]
// Only the low gate and front rail can cover boots. All three crops are
// walkable terrain, including the tall purple flowers at maturity.
const railHeight=38
// The deck is split from the near rail so the same hero can stand on
// the boards, behind the balusters. Row 0/1/2 = timber/stone/crystal.
const river=[
  [24,42,738,106],[24,348,738,136],[24,672,738,143],
  [24,148,738,56],[24,484,738,40],[24,815,738,23],
  [24,204,738,110],[24,524,738,117],[24,838,738,142],
  ...beds.map(([x,y,w,h])=>[x,y,w,h-railHeight]),
  ...beds.map(([x,y,w,h])=>[x,y+h-railHeight,w,railHeight]),
]
const paving=[[59,42,416,424],[58,527,416,405],[541,27,455,454],
  [541,511,455,455],[1169,6,218,479],[1205,501,146,484]]
// Academy, barracks and shrine. Both ages share a foundation per site.
const works=[[65,29,392,426],[555,85,438,370],[1069,34,424,423],
  [27,518,460,465],[539,541,458,439],[1042,518,475,464]]
const regions={halls,homes:shops,watch,river,paving,works}
// The source photo strip above the near balustrade includes a few rows
// of paving. Only the projecting posts belong in front of a pedestrian.
const capRows=[
  {top:25,centers:[55,215,374,536,693],width:49},
  {top:36,centers:[80,373,666],width:47},
  {top:51,centers:[80,373,666],width:48},
]
type Sheet=keyof typeof regions
const sheets:Partial<Record<Sheet,HTMLImageElement>>={}
const buildings=new Map<string,HTMLCanvasElement>()
export function farmLayers(stage:number){
  const bed=crop('river',9+stage),rail=crop('river',12+stage)
  if(bed&&rail)return {bed,rail,width:141}
}
export function loadMoonwell(){
  for(const key of Object.keys(regions) as Sheet[]){
    if(sheets[key])continue
    const im=new Image()
    im.src=import.meta.env.BASE_URL+'star-age/moon-'+key+'.png'
    sheets[key]=im
  }
}
export function crop(name:Sheet,index:number){
  const im=sheets[name]
  if(!im?.naturalWidth)return
  const key=name+index
  let asset=buildings.get(key)
  if(!asset){
    const [x,y,w,h]=regions[name][index]
    const g=canvas(w,h)
    if(name==='river'&&index>=6&&index<=8){
      const cap=capRows[index-6]
      g.drawImage(im,x,y+cap.top,w,h-cap.top,0,cap.top,w,h-cap.top)
      for(const center of cap.centers){
        const u=center-Math.floor(cap.width/2)
        g.drawImage(im,x+u,y,cap.width,cap.top,u,0,cap.width,cap.top)
      }
    }else g.drawImage(im,x,y,w,h,0,0,w,h)
    asset=g.canvas
    buildings.set(key,asset)
  }
  return asset
}

// The bridge and the building crew share their chestnut planks and lashings.
export function scaffold(g:Brush,progress:number,started:boolean){
  const timber=crop('river',0)
  if(!timber)return false
  const beam=(x:number,y:number,u:number,v:number)=>{
    g.save()
    g.translate(x,y)
    g.rotate(Math.atan2(v-y,u-x))
    g.drawImage(timber,238,27,108,27,0,-2,Math.hypot(v-y,u-x),4)
    g.restore()
  }
  const post=(x:number,y:number)=>g.drawImage(timber,192,4,51,96,x-4,y-12,8,14)
  if(!started){
    const base=crop('paving',0)
    if(base){
      g.globalAlpha=.65
      g.drawImage(base,0,0,base.width,245,-27,-24,54,24)
      g.globalAlpha=1
    }
    for(const d of [-27,27]){
      post(d,-24)
      beam(d,-20,d,-3)
      post(d,0)
    }
    for(let i=0;i<3;i++)beam(8+i,5-4*i,32+i,5-4*i)
    return true
  }
  const tiers=Math.ceil(Math.min(1,progress*3,(1-progress)*8)*4)
  for(let i=1;i<=tiers;i++){
    const y=-22*i
    for(const d of [-29,29]){
      beam(d,y,d,y+23)
      beam(d,y+21,0,y)
    }
    beam(-32,y,32,y)
    for(const d of [-29,29])post(d,y+7)
  }
  return true
}
