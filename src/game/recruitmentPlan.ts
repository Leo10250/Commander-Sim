import type { Kind } from './content'
import type { Hybrid } from './diaspora'
import type { Culture } from './frontier'
import type { Side } from './model'
import { GROWTH_SLOTS } from './muster'
import { needs, type Good } from './wealth'
import { roles } from './workshop'

// Preserve the frequency as well as the identity of each local levy.
export const ranks = {
  orchard: ['healer', 'archer', 'pike', 'archer', 'shield', 'archer'],
  forge: ['knight', 'shield', 'pike', 'armored', 'knight', 'catapult'],
  raider: ['outrider', 'cavalry', 'horseBow', 'outrider', 'hunter', 'cavalry'],
  orc: ['giant', 'orc', 'thrower', 'shield', 'orc', 'pike'],
} as const satisfies Record<Culture, readonly Kind[]>
export type Regular = typeof ranks[Culture][number]
export type RecruitRole = Regular | Hybrid
export type RecruitGoal = {role:RecruitRole;count:number}
export const regulars = [...new Set(Object.values(ranks).flat())]
export const specialist = (role:RecruitRole):role is Hybrid => roles.some(r=>r===role)
const catalog:readonly string[] = [...regulars,...roles]

export function validGoals(input:unknown):input is RecruitGoal[]{
  if(!Array.isArray(input)||input.length>catalog.length)return false
  const unique=new Set<string>()
  for(const g of input){
    if(!g||typeof g!=='object'||Object.keys(g).length!==2||!catalog.includes(g.role)||unique.has(g.role)||
       !Number.isInteger(g.count)||g.count<1||g.count>GROWTH_SLOTS)return false
    unique.add(g.role)
  }
  return true
}

export type RecruitmentPost = {
  town:number; culture:Culture; quarter?:Culture; forge?:boolean
  seconds:number; size:number; paused?:'danger'|'population'|'defense'|'full'|'space'
  // Undefined until a workshop opens. The first two commissions and
  // surviving local guards use the normal workshop's free equipment.
  free?:number; stock?:Partial<Record<Good,number>>; guards?:Hybrid[]
  local?:Hybrid; firstSeat?:Side
}
export type RecruitCompany = {
  seat:Side; goals:RecruitGoal[]; serving:Partial<Record<RecruitRole,number>>
}
export type RecruitmentView = {
  seat:Side; next:Side; founded:boolean; places:number
  companies:RecruitCompany[]; posts:RecruitmentPost[]
}
export type Placement = {seat:Side;role?:RecruitRole}
export function teaches(post:RecruitmentPost,role:RecruitRole){
  if(specialist(role))return post.free!==undefined
  return !!(ranks[post.culture].some(r=>r===role)||post.quarter&&ranks[post.quarter].some(r=>r===role)||
    post.forge&&role==='armored')
}
export function equipped(p:RecruitmentPost,role:Hybrid){
  return !!(p.free||p.guards?.includes(role)||p.stock?.[needs[role]])
}
const tradition:Record<Hybrid,Culture>={
  thunder:'raider',blink:'raider',glass:'raider',ironwolf:'forge',ironwing:'forge',bolt:'forge',
  skyaxe:'orc',steam:'orc',relic:'orc',warden:'orc',garden:'orchard',mercy:'orchard'
}
export const deficit=(c:RecruitCompany,g:RecruitGoal)=>Math.max(0,g.count-(c.serving[g.role]??0))

// Plan one class per post in departure order. Only the preview spends
// virtual supplies. The drill commits a place after a body actually spawns.
export function planRecruitment(view:RecruitmentView){
  const companies=view.companies.map(c=>({...c,serving:{...c.serving}}))
  const classes=new Map<number,Placement[]>()
  let next=view.next
  const localOnly=companies.every(c=>!c.goals.length)
  let requested=0
  for(const source of [...view.posts].sort((a,b)=>a.seconds-b.seconds||a.town-b.town)){
    if(source.paused)continue
    if(localOnly&&source.firstSeat!==undefined)next=source.firstSeat
    const p={...source,stock:{...source.stock},guards:[...source.guards??[]]}
    const batch:Placement[]=[]
    for(let i=0;i<p.size;i++){
      const choices=companies.map(c=>{
        let best:RecruitGoal|undefined,score=0
        for(const g of c.goals){
          const gap=deficit(c,g),role=g.role
          if(!gap||!teaches(p,role)||specialist(role)&&(!view.founded||!equipped(p,role)))continue
          const familiar=specialist(role)?tradition[role]===p.culture:ranks[p.culture].some(r=>r===role)
          const priority=gap/g.count+(familiar ? .5 : 0)
          if(priority>score){score=priority;best=g}
        }
        return {c,role:best?.role}
      })
      const turn=choices.find(x=>x.c.seat===next)??choices[0]
      // A captain using the default policy still receives their turn.
      const {c,role}=turn.role||!turn.c.goals.length?turn:choices.find(x=>x.role)??turn
      batch.push({seat:c.seat,role})
      if(role){
        requested++
        c.serving[role]=(c.serving[role]??0)+1
        if(specialist(role)){
          const guard=p.guards.indexOf(role)
          if(guard>=0)p.guards.splice(guard,1)
          else if(!p.free){
            const good=needs[role]
            p.stock[good]=(p.stock[good]??0)-1
          }
          if(p.free)p.free--
        }
      }
      next=c.seat?0:1
    }
    classes.set(p.town,batch)
  }
  // Protect the last place for a feasible order even when a different
  // town's local levy finishes first. Never hold it for a besieged post.
  let space=view.places
  for(const [id,batch] of classes){
    classes.set(id,batch.filter(a=>{
      if(!space||!a.role&&space<=requested)return false
      if(a.role)requested--
      space--
      return true
    }))
  }
  return classes
}

// Price the outstanding specialist requests together, including the other
// captain. A free commission or a single item can cover only one request.
export function equippedGoals(view:RecruitmentView){
  const companies=view.companies.map(c=>({...c,goals:c.goals.filter(g=>specialist(g.role))}))
  const posts=view.posts.map(p=>{
    const supplies=Object.values(p.stock??{}).reduce((n,v)=>n+v,0)
    return {...p,size:(supplies+(p.free??0)+(p.guards?.length??0))*companies.length}
  })
  const result:Partial<Record<RecruitRole,number>>={}
  for(const batch of planRecruitment({...view,companies,posts,places:Infinity}).values()){
    for(const {seat,role} of batch)if(role&&seat===view.seat)result[role]=(result[role]??0)+1
  }
  return result
}
