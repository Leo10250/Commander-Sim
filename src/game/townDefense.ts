import type { Infantry } from './army'
import type { Basin } from './basin'
import type { BannerPost } from './bannerRules'
import { TYPES } from './content'
import type { FrontierTown } from './frontier'
import { SITE_RADIUS } from './map'
import { dist2, type Vec } from './model'
import { CLAIM_RADIUS } from './wilderness'

// A compact spiral puts small watches inside the actual flag circle. The
// outer ranks can intercept an attack, without pulling the last sentry away.
export function townPost(index:number,count:number,home:Vec,alarm?:Vec){
  const radius=Math.min(180,16*Math.sqrt(index+3))
  const angle=index*2.39996
  const post={x:home.x+Math.cos(angle)*radius,y:home.y+Math.sin(angle)*radius}
  if(!alarm)return post
  const limit=index<Math.ceil(count/3)?68:146
  const scale=Math.min(.85,limit/Math.max(1,Math.sqrt(dist2(alarm,home))))
  post.x=home.x+(alarm.x-home.x)*scale+(post.x-home.x)*.19
  post.y=home.y+(alarm.y-home.y)*scale+(post.y-home.y)*.19
  return post
}

export const watchRadius=205
export function countGuard(b:Basin,p:BannerPost,u:Infantry,home:Vec){
  const town=b.frontier!.towns[p.town]
  const distance=dist2(u,home)
  if(distance>(town?watchRadius:380)**2 || (town&&b.navigation.cuts(u,home,0))){
    const r=p.returning??={x:0,y:0,count:0}
    r.x+=u.x;r.y+=u.y;r.count++
  }else if(town&&!TYPES[u.kind].air&&distance<=(town.wild>=0?CLAIM_RADIUS:SITE_RADIUS)**2){
    p.atFlag=(p.atFlag??0)+1
  }
}

export function countWardens(b:Basin,t:FrontierTown,radius=watchRadius){
  let count=0
  for(const u of b.frontier?.view.folk??[])if(u.posted&&u.hp&&u.home===t.id&&
    dist2(u,t)<=radius**2&&!b.navigation.cuts(u,t,0))count++
  return count
}

export function wardensHere(b:Basin,t:FrontierTown,radius=watchRadius){
  return countWardens(b,t,radius)>0
}

// Completed buildings slow occupation after the square has fallen.
// Only live defenders can interrupt the occupier altogether.
export function siegeSeconds(b:Basin,t:FrontierTown,base:number){
  if(!b.journey?.opening||t.owner!==0)return base
  const duration=()=>{
    let total=base
    for(const p of b.journey!.opening!.works)if(p.town===t.id&&p.done<=b.game.tick&&p.paused===undefined)
      total+=p.level?3:2
    return total
  }
  const owner=b.realms?.owner(t)
  return owner===undefined?duration():b.game.asCaptain(owner,duration)
}
