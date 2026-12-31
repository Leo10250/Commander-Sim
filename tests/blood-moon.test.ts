import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan, kindIndex, REWARDS } from '../src/game/content'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackSolo } from '../src/game/wire'
import { language, zh } from '../src/i18n'
import { moonAlert } from '../src/view/moonText'
import { eventNotice } from '../src/view/progress'

function start(trial:'council'|'bloodMoon'){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,staged:true,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(g,trial)
  const b=g.basin!,j=b.journey!,u=j.unliving,v=u.view,h=g.heroes[0]
  const [capital,orchard]=b.frontier!.towns
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  const frame=()=>unpackSolo(pack(g))
  const reports=()=>j.reports.filter(e=>e.kind==='moon').map(e=>e.state)
  return {g,b,j,u,v,h,capital,orchard,step,frame,reports}
}

test('First moon follows a real founding and outlives a skipped market. It never charts the hidden bell.',t=>{
  const {g,b,j,u,v,orchard,step,frame,reports}=start('council')
  const previous=zh
  Object.defineProperty(globalThis,'document',{value:{documentElement:{}},configurable:true})
  t.after(()=>{language(previous);Reflect.deleteProperty(globalThis,'document')})
  u.moon()
  assert.deepEqual(reports(),[])
  j.heart.trial=undefined
  assert.ok(j.found(kindIndex.healer))
  b.wild.schedule('merchant',1)
  step(41*60)
  assert.equal(frame().basin!.event?.name,'merchant')
  step(2*60)
  const q=v.moon!
  assert.equal(q.town,orchard.id)
  assert.equal(q.rises-q.at,14*60)
  assert.equal(v.discovered,false)
  assert.deepEqual(reports(),['warning'])
  const f=frame()
  assert.equal(f.basin!.event!.name,'blood')
  assert.equal(b.event?.name,'merchant')
  assert.deepEqual(f.basin!.event!.points,[{x:orchard.x,y:orchard.y}])
  assert.equal(v.bells[0].known,false)
  for(const chinese of [false,true]){
    language(chinese)
    assert.match(moonAlert(f)!.title,chinese?/血月.*灰木/:/Blood Moon.*Ashwick/)
    assert.match(eventNotice(f,0)!.hint,/Tab/)
  }
  step(q.rises-g.tick)
  assert.ok(q.remaining>=8)
  assert.equal(frame().basin!.event?.remaining,q.remaining)
  assert.equal(v.bells[0].known,false)
  assert.ok(v.blood)
  const points=b.teams[0].points
  const bell=v.bells.find(p=>p.town===orchard.id)!
  for(const m of u.hostiles)if(m.undead.home===bell.id)b.wild.damage(m,9999,0)
  step(2)
  assert.equal(v.moon,undefined)
  assert.equal(v.blood,undefined)
  assert.equal(b.teams[0].points,points+REWARDS.survived)
  assert.ok(b.teams[0].ward>14)
  assert.ok(!v.bells.includes(bell))
  assert.equal(frame().basin!.event?.name,'merchant')
  assert.deepEqual(reports(),['warning','held'])
})

test('Silenced bells abort a warning and cannot conjure a fake army or pay out twice',()=>{
  const {j,u,v,g,step,reports}=start('council')
  assert.ok(j.found(kindIndex.healer))
  u.moon(2,1)
  assert.ok(v.moon)
  for(const t of v.bells)t.state='free'
  step(4)
  assert.equal(v.moon,undefined)
  assert.equal(v.blood,undefined)
  assert.deepEqual(reports(),['warning','silent'])
  g.tick+=200*60
  u.moon()
  assert.deepEqual(reports(),['warning','silent'])
})

test('No black bell at the first warning acknowledges victory without starting a siege',()=>{
  const {g,j,u,v,frame,reports}=start('council')
  assert.ok(j.found(kindIndex.orcHunter))
  v.bells=[]
  g.tick=60*Math.ceil((g.tick+42*60)/60)
  u.advance()
  assert.equal(v.moon,undefined)
  assert.notEqual(frame().basin!.event?.name,'blood')
  assert.deepEqual(reports(),['silent'])
})

test('An empty square falls to the marked attackers. Clearing their garrison permits liberation.',()=>{
  const {g,b,j,u,v,h,capital,orchard,step,reports}=start('bloodMoon')
  const q=v.moon!
  step(q.rises-g.tick+6)
  const bell=v.bells.find(p=>p.town===orchard.id)!
  assert.equal(bell.state,'blight')
  Object.assign(h,{x:capital.x,y:capital.y})
  for(const m of b.units(0))if(m.hp)Object.assign(m,{x:capital.x,y:capital.y})
  for(const m of j.stand.guards(orchard.id))m.hp=0
  for(let i=0;i<60&&v.moon;i++)step(6)
  assert.equal(bell.state,'black')
  assert.equal(bell.known,true)
  assert.equal(orchard.owner,-1)
  assert.equal(v.moon,undefined)
  assert.equal(reports().at(-1),'fallen')
  Object.assign(h,{x:orchard.x,y:orchard.y})
  assert.equal(u.parish.choice(),undefined)
  for(const m of u.hostiles)if(m.undead.home===bell.id)b.wild.damage(m,9999,0)
  assert.equal(u.parish.choice(),bell)
  assert.ok(u.rite(true))
  assert.equal(orchard.owner,0)
  assert.equal(bell.state,'free')
  assert.equal(b.sites[orchard.site].owner,0)
})
