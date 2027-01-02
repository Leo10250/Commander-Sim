// node --import tsx bench/rivalPressure.ts 4248142895 shared
// Same three-minute head start as the integration investigation. This
// deliberately bypasses coronation. No orders or top-ups afterwards.
import { Battle } from '../src/game/battle'
import { CampaignDiagnostics } from '../src/game/campaignDiagnostics'
import { defaultPlan } from '../src/game/content'
import { dist2 } from '../src/game/model'

const seed=Number(process.argv[2]??4248142895),mode=process.argv[3]??'shared'
if(!Number.isInteger(seed)||!['shared','solo'].includes(mode))throw Error('Expected a seed and shared or solo')
const g=new Battle(40,1,{seed,growth:true,adventure:true,opening:true,
  plans:[defaultPlan(),defaultPlan()],borderlands:true,expedition:mode==='shared'?true:undefined},true)
const b=g.basin!,j=b.journey!,towns=b.frontier!.towns,log=new CampaignDiagnostics(g)
const minutes=seed===4248142895?32:30
const rows:{second:number;stage:string;town:number;alive:number;near:number}[]=[]
let peak=0,stage:string|undefined,near=0
while(g.tick<minutes*3600&&g.outcome===null){
  if(g.tick===180*60){
    const [port,home]=towns
    b.land.occupy(home.site,0)
    home.owner=port.owner=0
    Object.assign(b.wilderness[port.wild],{guards:0,owner:0,at:g.tick,progress:1})
    Object.assign(j,{founded:true,foundedAt:g.tick,seat:1,escort:true})
    b.raiseCamp(0)
    b.teams[0].available=true
    g.army.reserves[0]=20
    j.beginCampaign()
    b.navigation.refresh()
    for(let k=b.units(0).filter(u=>u.hp).length;k<32;k++)
      j.join({x:home.x+k*2,y:home.y+30},(['shield','archer','warrior'] as const)[k%3])
    b.survey[0].refresh(b,0)
  }
  g.advance(true)
  g.fx.length=0
  if(g.tick%60)continue
  if(g.tick%120===0)peak=Math.max(peak,b.units(1).filter(u=>u.hp).length)
  const r=j.conquest?.invasion
  if(r){
    if(r.stage==='muster')near=0
    const here=b.units(1).filter(u=>u.hp&&u.group===3&&dist2(u,towns[r.town])<565**2).length
    near=Math.max(near,here)
    if(stage!==r.stage)rows.push({second:g.tick/60,stage:r.stage,town:r.town,alive:r.count,near})
    else if(r.stage==='battle')rows.at(-1)!.near=near
  }
  stage=r?.stage
}
console.log(JSON.stringify({seed,mode,seconds:g.tick/60,peak,outcome:g.outcome,blocked:log.exportLog().blocked,rows}))
