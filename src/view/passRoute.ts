import { mapFrame, finishMap } from './mapSurface'
import { INFIRMARY, PASS_HEIGHT, PASS_ROAD, PASS_WIDTH, RIVER, SITES, type PassSite } from '../game/passRegion'
import { TRAILS, type Trail } from '../game/passExplore'
import type { PassBattle } from '../game/passBattle'
import { passGoal } from '../game/passBattle'
import { mountainCart } from '../game/mountainRoad'
import { dist2, type Frame, type Vec } from '../game/model'
import { localSeat, mountainSeat, partnerSeat, playerColor } from './playerColors'
import { otherPin } from './mapPlayers'
import { passMarkerVisible } from './passActor'
import { say } from '../i18n'
import { trailName } from './passDiscover'
import { orderIcon, skadiMarkers } from './skadiArt'
import { drawPassGround, siegeRoads, siegeSites, wildRoads } from './passTerrain'
import { canvas, random, type Brush } from './art'

export const siteName=(key:PassSite)=>({
  camp:say('Base camp','大本营'),outpost:say('Beacon outpost','烽火前哨'),village:say('Frosthaven','霜港村'),
  west:say('West tower','西塔'),east:say('East tower','东塔'),boss:say('The Last Forgemaster','最后的铸造大师'),
  mine:say('Ember Mine','余烬矿场'),ridge:say('Signal Ridge','烽火岭'),
  line:say('Muster field','集结地'),gate:say('Citadel Gate','要塞大门'),
  bridge:say('Shattered Bridge','断桥'),ford:say('Ice crossing','冰渡口'),pen:say('Prison camp','囚营'),ruins:say('Glacier ruins','冰川遗迹')
})[key]
export function peaceName(k:PassSite){
  switch(k){
    case 'camp':return say('Road home','归乡路')
    case 'bridge':return say('Merchant bridge','商旅桥')
    case 'pen':return say('Caravan lodge','商旅驿站')
    case 'village':return say('Frosthaven market','霜港市集')
    case 'line':return say('Peace square','和平广场')
    case 'gate':return say('Open gates','敞开的城门')
    case 'boss':return say('Forgeheart memorial','熔炉之心纪念碑')
    default:return siteName(k)
  }
}
export const sites=Object.keys(SITES) as PassSite[]
export function cleared(p:PassBattle,k:PassSite){
  if(p.peace)return true
  if(k==='west'||k==='east')return !!(p.siege&&(p.siege.ridge||!p.siege.gate.hp))||!p.towers.find(q=>q.site===k)?.hp
  if(k==='gate')return !p.siege||!p.siege.gate.hp&&p.siege.fallen!==undefined
  if(k==='line')return !p.siege||p.siege.started!==undefined
  if(k==='mine'||k==='ridge')return !p.siege||p.siege[k]
  if(k==='boss')return !p.boss.hp
  if(k==='ford'||k==='camp')return k==='camp'||p.bridge
  return p[k]
}
export function objective(p:PassBattle,north?:boolean):PassSite{
  if(p.peace)return 'village'
  if(p.sally&&!p.sally.won&&!p.boss.active)return 'village'
  const main=passGoal(p)
  if(p.boss.active)return 'boss'
  if(p.explore?.road)return p.bridge?'outpost':'bridge'
  if(!p.ruins&&dist2(p.hero,SITES.ruins)<510**2)return 'ruins'
  if(main==='bridge'&&p.hero.x<RIVER.x+RIVER.half){
    if(north&&!p.ruins&&p.hero.x<RIVER.x-RIVER.half-140)return 'ruins'
    if(north||p.hero.y<2150)return 'ford'
  }
  return main
}

let atlas:{siege:boolean;explore:boolean;peace:boolean;image:HTMLCanvasElement}|undefined
function relief(siege:boolean,explore:boolean,peace:boolean){
  if(atlas?.siege!==siege||atlas.explore!==explore||atlas.peace!==peace){
    const g=canvas(1200,780)
    g.scale(1200/PASS_WIDTH,780/PASS_HEIGHT)
    g.imageSmoothingEnabled=true
    g.imageSmoothingQuality='high'
    drawPassGround(g,{x:0,y:0,width:PASS_WIDTH,height:PASS_HEIGHT},0,siege,explore,peace)
    atlas={siege,explore,peace,image:g.canvas}
  }
  return atlas.image
}

// Stamp the discovered cells onto a single sheet of mist. Upsampling this
// tiny mask feathers the edges without a blur or one draw call per cell.
function winterMist(){
  const cols=PASS_WIDTH/200,rows=PASS_HEIGHT/200
  const mask=canvas(cols,rows),sheet=canvas(cols*12,rows*12)
  const sky=canvas(sheet.canvas.width,sheet.canvas.height),{width,height}=sky.canvas
  const blue=sky.createLinearGradient(0,0,0,height)
  blue.addColorStop(0,'#233e59')
  blue.addColorStop(1,'#0b1c32')
  sky.fillStyle=blue
  sky.fillRect(0,0,width,height)
  const dice=random(832)
  for(let i=0;i<135;i++){
    const x=dice()*width,y=dice()*height
    sky.fillStyle=i%2?'#a3c6df0b':'#04152d17'
    for(let j=0;j<3;j++)sky.fillRect(x-30+j*10,y+j*3,12+dice()*57,3)
  }
  sky.fillStyle='#bfd9ff25'
  for(let x=24;x<width;x+=48)for(let y=24;y<height;y+=48){
    sky.fillRect(x-2,y,5,1)
    sky.fillRect(x,y-2,1,5)
  }
  // A small compass rose in the margin gives the empty first chart a
  // bearing. It fades with the mist if the player explores the northwest.
  sky.translate(35,42)
  sky.strokeStyle='#99b9cf88'
  sky.beginPath()
  sky.arc(0,0,16,0,Math.PI*2)
  sky.stroke()
  sky.fillStyle='#d1e0ef'
  sky.textAlign='center'
  sky.font='bold 10px sans-serif'
  sky.fillText('N',0,-24)
  for(let i=0;i<8;i++){
    const reach=i%2?11:21
    sky.fillStyle=i===0?'#f9de9e':i%2?'#6f91ae':'#abc7dc'
    sky.beginPath()
    sky.moveTo(-3,-2);sky.lineTo(0,-reach);sky.lineTo(3,-2);sky.lineTo(0,0)
    sky.fill()
    sky.rotate(Math.PI/4)
  }
  sheet.imageSmoothingEnabled=true
  const last=new Int8Array(cols*rows).fill(-1)
  return (charted:number[])=>{
    let dirty=false
    for(let i=0;i<last.length;i++){
      const value=charted[i]||0
      if(last[i]===value)continue
      last[i]=value
      dirty=true
      if(value)mask.fillRect(i%cols,Math.floor(i/cols),1,1)
      else mask.clearRect(i%cols,Math.floor(i/cols),1,1)
    }
    if(dirty){
      sheet.globalCompositeOperation='source-over'
      sheet.drawImage(sky.canvas,0,0)
      sheet.globalCompositeOperation='destination-out'
      sheet.drawImage(mask.canvas,0,0,width,height)
    }
    return sheet.canvas
  }
}
let mist:ReturnType<typeof winterMist>|undefined

// Mark Frosthaven once. Individual residents are found in the square.
type Place=PassSite|Trail
const places:Place[]=[...sites,'refuge','ferry','landing','chapel','lake']
const location={...SITES,...TRAILS}
const isTrail=(k:Place):k is Trail=>k in TRAILS
const hut=wildRoads.refuge.indexOf(TRAILS.refuge)
const links:[from:Place,to:Place,path?:readonly Vec[]][]=[
  ['camp','outpost'],['outpost','bridge',PASS_ROAD.slice(1,4)],['bridge','pen'],['pen','village'],
  ['outpost','ruins'],['ruins','ford'],['ford','bridge',[SITES.ford,{x:3730,y:RIVER.ford},{x:3980,y:2810},SITES.bridge]],
  ['village','mine',siegeRoads.mine.slice(0,-1)],['mine','line'],['village','ridge',siegeRoads.ridge.slice(0,3)],
  ['ridge','line',siegeRoads.ridge.slice(2)],['village','line',siegeRoads.line],['line','gate'],['gate','boss'],
  ['camp','refuge',wildRoads.refuge.slice(0,hut+1)],['refuge','ferry',wildRoads.refuge.slice(hut)],
  ['ferry','landing'],['landing','pen',wildRoads.landing],['ruins','chapel',wildRoads.chapel],['village','lake',wildRoads.lake],
]

// Offset the paired sites to leave a clear lane for the moving fronts.
const tags:Partial<Record<Place,[number,number]>>={
  west:[-68,-33],east:[21,-33],boss:[0,-36],gate:[0,-33],mine:[0,44],
  ridge:[0,52],line:[-119,82],ford:[-29,-34],village:[8,-35],
  bridge:[-40,52],pen:[6,52],refuge:[0,-38],ferry:[36,-34],landing:[-36,-34],
}

// One surveyed landscape for the corner map and the route planning table.
export function surveyPass(g:Brush,f:Frame,p:PassBattle,north:boolean,where:Vec,w:number,large=false){
  const z=w/PASS_WIDTH,h=PASS_HEIGHT*z,ink='#07172c',gold='#ffdb79',mint='#66ffda'
  const company=playerColor(localSeat(f)),ally=company.base
  const owner=p.peace&&mountainSeat(f,p.peace)
  const trade=owner===undefined ? mint : playerColor(owner).base
  g.save()
  g.translate(where.x,where.y)
  const edge=mapFrame(g,w,h)
  g.imageSmoothingEnabled=true
  const e=p.explore
  const peace=!!p.peace,cart=p.peace&&mountainCart(p.peace)
  g.drawImage(relief(!!p.siege||peace,!!e,peace),0,0,w,h)
  g.fillStyle=large?'#10273864':'#102738b8'
  g.fillRect(0,0,w,h)
  const main=objective(p,north)
  const track=e?.track
  const highlight=track==='edda'||track==='sella'||track==='orrin'?'village':track??main
  const dock=!!(e&&(e.used.ferry||e.used.landing||e.seen.ferry||e.seen.landing))
  const known=(k:Place)=>!e||k===main||k===highlight||e.seen[k]||e.hints[k]||
    peace&&(k==='camp'||k==='outpost'||k==='bridge'||k==='gate'||k==='boss')||
    (isTrail(k)&&e.used[k])||(dock&&(k==='ferry'||k==='landing'))
  const done=(k:Place)=>isTrail(k)?!!e?.used[k]:!!cleared(p,k)
  const clue=(k:Place)=>!!e?.hints[k]&&!e.seen[k]&&!done(k)
  function road(points:readonly Vec[],color:string,solid=false){
    g.beginPath()
    for(const v of points)g.lineTo(v.x*z,v.y*z)
    g.setLineDash(solid?[]:large?[8,5]:[3,2])
    g.lineWidth=large?7:3.5
    g.strokeStyle='#102337ad'
    g.stroke()
    g.lineWidth=large?3:1.6
    g.strokeStyle=color
    g.stroke()
    g.setLineDash([])
  }
  const s=SITES
  if(e){
    g.drawImage((mist??=winterMist())(e.charted),0,0,w,h)
    // Several approaches can meet at one marker. Trace only one in gold.
    let approach:Place|undefined
    if(highlight==='bridge')approach=north?'ford':'outpost'
    if(highlight==='pen')approach=e.east?'landing':'bridge'
    if(highlight==='line'){
      approach=p.siege?.ridge?'ridge':'village'
      if(p.siege?.mine&&(!p.siege.ridge||dist2(p.hero,s.mine)<dist2(p.hero,s.ridge)))approach='mine'
    }
    for(const [from,to,path] of links){
      if(peace&&(from==='camp'&&to==='outpost'||to==='bridge'&&from==='outpost'||from==='bridge'&&to==='pen'))continue
      if(!known(from)||!known(to)||from==='ferry'&&!dock)continue
      const open=done(from)&&done(to)
      const active=to===highlight&&(!approach||from===approach)
      road(path??[location[from],location[to]],active?gold:open?mint:clue(to)?'#859eaf':'#c3d9ed',open)
    }
    if(peace)road([...PASS_ROAD,s.village],trade,true)
  }else{
    road(PASS_ROAD,p.bridge?mint:north?'#eeecdd':gold,p.bridge)
    road([s.outpost,s.ruins,s.ford,{x:3730,y:RIVER.ford},{x:3980,y:2810},s.bridge],north&&!p.bridge?gold:'#e0f2fd')
    if(p.siege){
      road([s.bridge,s.pen,s.village],p.village?mint:'#f6dcc5',p.village)
      const selected=p.siege.built==='ram'?'mine':p.siege.built==='mortar'?'ridge':'line'
      for(const k of ['mine','ridge','boss','gate','line'] as const){
        const secured=cleared(p,k)
        const active=highlight==='line'?selected===k:k===highlight
        road(siegeRoads[k],active?gold:secured?'#78d9c7':'#d9deed',secured)
      }
    }else road([s.bridge,s.pen,s.village,s.west,s.boss,s.east,s.village],'#f6dcc5')
  }
  // An announced order remains actionable on the unexplored part of the
  // chart. Only the detached soldiers reveal themselves, never the garrison.
  const labels:{x:number;y:number;half:number}[]=[]
  const orders=skadiMarkers(p)
  for(const {at,color,route} of orders){
    const path=[at,...route]
    road(path,color)
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i]
      if(dist2(a,b)*z*z<(large?51:16)**2)continue
      const x=(a.x+b.x)*z/2,y=(a.y+b.y)*z/2
      if(large)labels.push({x,y,half:12})
      g.save()
      g.translate(x,y)
      g.rotate(Math.atan2(b.y-a.y,b.x-a.x))
      if(large)g.scale(2.4,2.4)
      g.beginPath()
      g.moveTo(-3,-4)
      g.lineTo(5,0)
      g.lineTo(-3,4)
      g.lineTo(-1,0)
      g.closePath()
      g.strokeStyle=ink
      g.lineWidth=2
      g.stroke()
      g.fillStyle=color
      g.fill()
      g.restore()
    }
  }
  const point=(v:Vec,c:string,r:number)=>{
    const x=Math.round(v.x*z),y=Math.round(v.y*z)
    g.fillStyle=ink
    g.fillRect(x-r-1,y-r-1,2*r+2,2*r+2)
    g.fillStyle=c
    g.fillRect(x-r,y-r,2*r,2*r)
  }
  const hostile='#ff6e60',engine='#70f2e9',skadi='#ff3960'
  const battle=p.siege&&p.village
  const intel=!e||e.seen.gate||e.hints.gate
  const marshal=battle&&intel?p.foes.find(u=>u.hp&&u.marshal):undefined
  const machine=p.siege?.engine
  // Outlined dots at the real positions reveal a flanking column or a
  // detached group on Hold. Draw stationary labels on top of the ranks.
  for(const u of p.foes)if(u.hp){
    const visible=e?(u.pack?e.seen.lake:u.site==='gate'?intel:e.seen[u.site]):u.sortie||battle&&u.x>RIVER.x+RIVER.half
    if(visible||u.detached)point(u,hostile,large?3:1)
  }
  const group=p.companion,other=playerColor(partnerSeat(f)),peer=group?.hero
  const seen=peer?.hp&&passMarkerVisible(p,peer)?peer:undefined
  if(e||!large||battle||group){
    if(group)for(const u of group.troops)if(u.hp&&!u.below&&passMarkerVisible(p,u))point(u,other.base,large?3:1)
    for(const u of p.troops)if(u.hp&&!u.below)point(u,u.local?mint:ally,large?3:1)
  }
  const marks=peace?places.filter(k=>k!=='west'&&k!=='east'&&k!=='line'):e?places:sites
  if(large){
    for(const v of [p.hero,seen,marshal,machine,p.village?INFIRMARY:undefined,p.support,cart,...marks.filter(known).map(k=>location[k])])if(v)
      labels.push({x:v.x*z,y:v.y*z,half:17})
    for(const {at} of orders)labels.push({x:at.x*z,y:at.y*z,half:17})
  }
  const dockLabel=track==='landing'||!known('ferry')?'landing':'ferry'
  for(const k of marks){
    if(!known(k)||!p.siege&&!peace&&!isTrail(k)&&siegeSites.includes(k))continue
    const pursuit=k==='gate'&&p.siege?.breach!==undefined&&marshal
    const q=pursuit||location[k],rumor=clue(k)&&k!==main&&k!==highlight
    const color=k===highlight?gold:k===main?'#ffe4aa':rumor?'#adbed7':done(k)?mint:
      isTrail(k)||k==='ruins'||k==='ford'?'#bcdfff':'#ff9080'
    if(k===highlight){
      const d=large?16:6
      g.lineWidth=large?3:1
      g.strokeStyle=gold
      g.strokeRect(q.x*z-d,q.y*z-d,2*d,2*d)
    }
    point(q,color,large?9:k===highlight?4:2.5)
    if(rumor)point(q,ink,large?5:1)
    if(!large||(k==='ferry'||k==='landing')&&k!==dockLabel)continue
    const stairs=k==='mine'&&p.siege?.mine&&!p.siege.ember&&p.siege.started===undefined
    const line=(rumor?'?  ':'')+(stairs?say('Foundry stairs','地下熔炉入口'):pursuit?say('Skadi','斯卡蒂'):isTrail(k)?trailName(k):peace?peaceName(k):siteName(k))
    const offset:[number,number]|undefined=peace&&k==='village'?[120,-42]:peace&&k==='pen'?[-60,57]:tags[k]
    caption(q,line,color,offset,k===highlight)
  }
  function caption(q:Vec,line:string,color:string,offset:[number,number]=[0,-34],focus=false){
    g.font='800 23px Barlow,sans-serif'
    const half=Math.ceil(g.measureText(line).width/2+10)
    // Keep the hero and named combatants legible even directly underneath
    // a landmark caption. This is only evaluated on the paused chart.
    const options=[offset,[0,-37],[0,52],[-half-26,7],[half+26,7],[0,-79],[0,94],
      [-half-26,-42],[half+26,-42],[-half-26,56],[half+26,56],[0,-125],[0,139]]
    const boxes=options.map(([dx,dy])=>({
      x:Math.max(half+6,Math.min(w-half-6,q.x*z+dx)),y:q.y*z+dy-7,half,
    }))
    const box=boxes.find(b=>b.y>18&&b.y<h-75&&
      labels.every(a=>Math.abs(a.x-b.x)>a.half+half+6||Math.abs(a.y-b.y)>39))??boxes[0]
    labels.push(box)
    const {x,y}=box
    if(Math.abs(x-q.x*z)>44||Math.abs(y-q.y*z)>55){
      g.beginPath()
      g.moveTo(q.x*z,q.y*z)
      g.lineTo(x,y)
      g.strokeStyle=color
      g.lineWidth=2
      g.stroke()
    }
    g.fillStyle=focus?gold:ink
    g.fillRect(Math.round(x-half),Math.round(y-16),2*half,32)
    g.textAlign='center'
    g.fillStyle=focus?ink:color
    g.fillText(line,x,y+7)
  }
  if(p.village)point(INFIRMARY,'#84ff9b',large?5:2)
  if(p.support?.phase==='march'){
    const c=p.support
    point(c,mint,large?11:5)
    point(c,'#ffffff',large?6:2)
  }
  if(battle||e&&large){
    const diamond=(x:number,y:number,c:string)=>{
      g.save()
      g.translate(Math.round(x),Math.round(y))
      g.rotate(Math.PI/4)
      const r=large?10:4
      g.fillStyle=c
      g.strokeStyle=ink
      g.lineWidth=large?4:2
      g.fillRect(-r,-r,2*r,2*r)
      g.strokeRect(-r,-r,2*r,2*r)
      g.restore()
    }
    if(large){
      const entries:[string,string,boolean][]=[[ally,say('Your army','远征军'),false]]
      if(group)entries.push([other.base,group.rival?say('Rival player','敌对玩家'):say('Partner','队友'),true])
      if(battle&&(!e||p.troops.some(u=>u.local)))entries.push([mint,say('Militia','民兵'),false])
      if(peace)entries.push([trade,say('Trade road','商路'),false])
      else entries.push([hostile,say('Enemy','敌军'),false])
      if(machine?.hp)entries.push([engine,machine.kind==='ram'?say('Ram','攻城锤'):say('Mortar','臼炮'),true])
      if(marshal)entries.push([skadi,say('Skadi','斯卡蒂'),true])
      g.font='800 '+(entries.length>5?20:24)+'px Barlow,sans-serif'
      const size=entries.reduce((n,[,name])=>n+g.measureText(name).width+69,0)
      g.fillStyle=ink
      g.fillRect(w-size-16,h-71,size,52)
      let x=w-size+16
      for(const [c,name,unique] of entries){
        if(unique)diamond(x,h-45,c)
        else point({x:x/z,y:(h-45)/z},c,7)
        g.fillStyle='#f3f8ff'
        g.textAlign='left'
        g.fillText(name,x+21,h-37)
        x+=g.measureText(name).width+69
      }
    }
    if(machine?.hp)diamond(machine.x*z,machine.y*z,engine)
    if(marshal)diamond(marshal.x*z,marshal.y*z,skadi)
  }
  for(const {at,line,color,wagon,route} of orders){
    if(large)caption(at,line,color,[0,route[0]?.y>at.y?-40:54])
    g.save()
    g.translate(Math.round(at.x*z),Math.round(at.y*z))
    if(large)g.scale(2,2)
    orderIcon(g,0,0,!!wagon)
    g.restore()
  }
  if(cart){
    if(large)caption(cart,say('Caravan','商队'),owner===undefined?mint:playerColor(owner).ink,[0,-44])
    point(cart,trade,large?10:5)
    point(cart,ink,large?7:3)
    point(cart,gold,large?4:2)
  }
  if(seen)otherPin(g,f,{x:seen.x*z,y:seen.y*z},{x:p.hero.x*z,y:p.hero.y*z},large?12:6)
  g.save()
  g.translate(Math.round(p.hero.x*z),Math.round(p.hero.y*z))
  g.rotate(p.hero.dir)
  g.scale(large?1.8:1,large?1.8:1)
  g.fillStyle=ally
  g.strokeStyle=ink
  g.lineWidth=4
  g.beginPath()
  g.moveTo(9,0);g.lineTo(-6,6);g.lineTo(-3,0);g.lineTo(-6,-6);g.closePath()
  g.stroke();g.fill()
  g.lineWidth=1.4;g.strokeStyle='white';g.stroke()
  g.restore()
  finishMap(g,edge)
  g.restore()
}
