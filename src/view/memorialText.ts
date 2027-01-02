import { MEMORIAL_REACH, memorialId, memorialSite, townMemorials, type TownMemorial } from '../game/memorial'
import { dist2, type Frame } from '../game/model'
import { say } from '../i18n'
import { companyName } from './companyIdentity'
import { townName } from './frontierText'
import type { Tale } from './trails'

export const honored=(m:TownMemorial)=>m.fallen.find(r=>r.serial===m.honored)
export const battlePlace=(f:Frame,m:TownMemorial)=>m.town<0?say('On the road','行军途中'):townName(f.basin!.frontier!.towns[m.town])
export function lossNames(m:TownMemorial){
  const name=m.fallen.find(r=>r.captain)?.name,n=m.fallen.length
  if(!name)return say(n+' fallen',n+' 人阵亡')
  if(n===1)return name
  return say(name+' and '+(n-1)+(n===2?' other':' others'),name+' 和另外 '+(n-1)+' 人')
}

export function memoryLine(f:Frame,m:TownMemorial){
  const lost=honored(m)?.name??m.fallen[0].name
  if(m.visited!==undefined)return say('“I saw you leave flowers for '+lost+'. I keep fresh ones there now.”',
    '“我看见你为 '+lost+' 献了花。如今，每当花谢了，我都会换上新的。”')
  const place=battlePlace(f,m)
  if(m.town<0)return say('“There was no time to say goodbye to '+lost+'. Now we have a place to do it.”',
    '“当初来不及和 '+lost+' 道别。现在总算有个地方可以说了。”')
  return m.witness?.craft==='watch'?say('“I used to call the roll at this gate. After '+place+', I couldn’t bring myself to skip '+lost+'.”',
    '“以前我就在这道门前点名。'+place+'一战后，我还是舍不得跳过 '+lost+' 的名字。”'):
    say('“Everyone asks me about '+place+'. I want to tell them about '+lost+'.”',
      '“大伙儿都在问'+place+'那场仗。我更想跟他们讲讲 '+lost+'。”')
}

export function memoryTrail(f:Frame,m:TownMemorial):Tale{
  const t=f.basin!.frontier!.towns[m.home],place=memorialSite(t),h=f.heroes[0],mark=townName(t)
  const near=dist2(h,place)<=MEMORIAL_REACH**2
  const hint=near?say('F · Read the names','F · 阅读碑文'):
    Math.abs(h.x-place.x)<190&&h.y>place.y?say('W · Ride north to the memorial','W · 北上前往纪念碑'):
      say('Find the lowered banner south of town','寻找镇南的半旗')
  return {kind:'kingdom',target:memorialId(m),action:'memorial',title:say('Return to ','返回')+mark,place,
    hint,mark,status:companyName(m.color)+' · '+lossNames(m),radius:MEMORIAL_REACH,
    story:companyName(m.color)+' · '+battlePlace(f,m)+' · '+lossNames(m)+'. '+hint}
}

export function memorialTrails(f:Frame){
  const l=f.basin?.journey?.standard
  if(!l?.memorials?.length)return []
  return f.basin!.frontier!.towns.flatMap(t=>{
    if(t.owner!==0)return []
    const m=townMemorials(l,t.id)[0]
    return m&&m.visited===undefined?[memoryTrail(f,m)]:[]
  })
}
