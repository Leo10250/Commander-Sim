// node --import tsx bench/fieldCareers.ts [--stay]
// A regular solo opening. The route knows where the southern settlement
// is, but it cannot grant vision, recruit soldiers or award experience.
import { Battle } from '../src/game/battle'
import { defaultPlan, kindIndex } from '../src/game/content'
import { traditions } from '../src/game/founding'
import { dist2, neutral } from '../src/game/model'
import { requestPledge } from '../src/game/sharedDecision'

const stay=process.argv.includes('--stay')
const game=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,borderlands:true,
  plans:[defaultPlan(),defaultPlan()]},true)
const b=game.basin!,j=b.journey!,f=b.frontier!,opening=j.opening!,h=game.heroes[0]
const [first,second]=f.towns
const events:{second:number;event:string;living:number}[]=[]
const note=(event:string)=>events.push({second:game.tick/60,event,living:b.units(0).filter(u=>u.hp).length})
let banner=false
for(let i=0;i<6;i++)game.advance()
note('start')
while(game.tick<252*60&&game.outcome===null){
  const escape=f.view.escape,rescue=f.view.rescue
  const band=b.creatures.filter(m=>m.hp&&escape?.foes.includes(m.id)).sort((a,c)=>dist2(a,h)-dist2(c,h))[0]
  if(rescue?.phase==='waiting'&&f.roadsfolk!.acceptEscort())note('accepted escort')
  if(j.ready){
    const choice=j.town===j.seat&&j.seat>=0?kindIndex[traditions(j.founding!)[0]]:-1
    const town=j.town
    if(requestPledge(b,town,choice))note(j.founded?'crowned':'pledge '+town)
  }
  const offer=opening.offers.find(o=>o.town===j.seat&&!o.reason)
  if(!opening.project&&offer&&opening.build(offer.kind,offer.town))note('build '+offer.kind)
  const home=!j.escort&&rescue?.phase!=='missed'?second:first.owner!==0||j.seat===0&&!opening.result?
    first:second.owner!==0?second:f.towns[j.seat]??first
  const threat=b.creatures.filter(m=>m.hp&&!m.militia?.friendly&&dist2(m,h)<260**2&&
    (m.militia||m.kind==='invader'||m.kind==='raider')).sort((a,c)=>dist2(a,h)-dist2(c,h))[0]
  if(!stay&&game.tick===160*60&&j.banners?.order({action:'all'}))note('call army')
  const dest=!stay&&game.tick>178*60?f.towns[12]:undefined
  const goal=band??(escape&&dist2(h,escape.wagon)>100**2?escape.wagon:threat??dest??home)
  const target=dest?b.navigation.walk(h,goal,0):goal
  const d=Math.sqrt(dist2(h,target))
  const move=d>(dest?2:38)?{dx:(target.x-h.x)/d,dy:(target.y-h.y)/d}:{}
  game.input(0,{...neutral(),...move,auto:true})
  game.advance(true)
  game.fx.length=0
  const l=j.legion.view
  if(!banner&&l){
    banner=true
    note(l.name+' raised a standard · '+l.cause)
  }
  const c=l?.companies?.[0]
  if(c){
    note(c.captain?.name+' formed a company of '+c.members.length)
    break
  }
}
note('end')
console.table(events)
