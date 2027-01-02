import { machine,TYPES } from '../game/content'
import { dist2,type Frame, type Unit } from '../game/model'
import { say } from '../i18n'
import { companyName } from './companyIdentity'
import type { Tale } from './trails'

// Always resolve by the partner's own roster. The same colour can be in
// use on both sides of a co-ruling pair, and soldiers can change slots.
export function sharedLegion(f:Frame){
  const j=f.basin?.journey
  return f.partner&&!j?.realms?j?.partnerLegion:undefined
}

export const supportTarget=(color:number)=>'partner-company/'+color

export function supportRoutes(f:Frame):Tale[]{
  const l=sharedLegion(f)
  if(!l)return []
  const j=f.basin!.journey!,roster=j.partnerCompany??[]
  const soldier=(slot:number):Unit|undefined=>{
    const u=f.armies[0][slot]
    return u?.hp&&!u.offline&&roster.includes(slot)?u:undefined
  }
  const companies=l.companies?.length?l.companies:[undefined]
  return companies.flatMap(c=>{
    const primary=!c||c.primary
    const slot=primary?l.captain:c.captain?.slot
    const flag=primary?l.fallen:c.fallen
    const ranks=c?c.members.map(m=>m.slot):l.members
    const captain=slot!==undefined&&slot>=0?soldier(slot):undefined
    const body=ranks.map(soldier).filter((u):u is Unit=>!!u)
    // The first soldier in contact makes a better destination than a
    // captain held in reserve. Fallen banners move with whoever carries them.
    const engaged=body.find(u=>u.hurt>0||u.swing>0)
    const carrying=primary&&j.carryingPartnerStandard&&flag
    const recipient=()=>{
      const others=new Set(l.companies?.flatMap(q=>q.primary?[]:q.members.map(m=>m.slot)))
      return roster.flatMap(slot=>{
        const u=soldier(slot)
        return !others.has(slot)&&u?.kind&&!u.busy&&!u.recovering&&!TYPES[u.kind].air&&!TYPES[u.kind].major&&!machine(u.kind)?[u]:[]
      }).sort((a,b)=>dist2(a,f.heroes[0])-dist2(b,f.heroes[0]))[0]
    }
    const place=carrying?recipient():flag??engaged??captain??body[0]
    if(!place)return []
    const name=c?companyName(c.color):l.name
    const hint=carrying?say('Pass the banner','传下军旗'):flag?(primary&&l.carried?say('Banner carried','军旗转移中'):say('Banner down','军旗倒下')):
      engaged?say('In combat','正在交战'):say('On the field','在野外')
    const target=supportTarget(c?.color??l.color)
    return [{kind:'front' as const,target,title:say('Support ','驰援')+name,
      mark:name,place:{x:place.x,y:place.y},hint,radius:132,
      story:carrying?say('Bring the banner to a soldier of your co-ruler.','把军旗带到共治者的士兵身边。'):
        say('Track the company. Bring your own troops or use Tab to issue orders.','追踪战团位置。可亲自率军前往，或按 Tab 向自己的部队下令。')}]
  })
}
