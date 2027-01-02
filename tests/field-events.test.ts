import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { defaultPlan } from '../src/game/content'
import { pack, unpackExpedition, unpackSolo } from '../src/game/wire'
import { crownProgress } from '../src/view/crownChoices'
import { fieldActions } from '../src/view/fieldActions'
import { fieldGroups, fieldMenu, isRite, moveFieldSelection } from '../src/view/fieldEvents'
import { RoadFeed } from '../src/view/roadFeed'
import { notice } from '../src/view/roadReports'
import { unliving } from '../src/view/unlivingSigns'
import { goodName } from '../src/view/wealthNames'

function road(coop=false){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:coop||undefined,
    plans:[defaultPlan(),defaultPlan()]},true)
  const b=g.basin!,j=b.journey!,u=j.unliving,h=g.heroes[0]
  u.view.graves.length=0
  const frame=()=>coop?unpackExpedition(pack(g)):unpackSolo(pack(g))
  return {g,b,j,u,h,frame}
}

test('Rites stay together among unrelated actions and preview their distinct, exact targets',()=>{
  const {u,h,frame}=road()
  u.crown.take(h)
  assert.ok(u.rite(false,'throne'))
  const named=u.remember(h,'pike',{name:'Rowan'})
  const f=frame(), lone=fieldGroups(f,fieldActions(f).filter(isRite))
  assert.equal(lone.length,1)
  assert.ok(lone[0].title)
  const sole=fieldMenu(f,lone[0].items)
  assert.equal(sole.initial,-1)
  assert.equal(sole.single,false)
  assert.match(sole.rows,/data-option="0"/)
  assert.match(lone[0].items[0].context!,/Rowan.*III/)
  const soldier=u.remember(h,'archer')
  const now=frame(), [raise,heal]=fieldActions(now).filter(isRite)
  const other={id:'towns',label:'Towns'}
  const groups=fieldGroups(now,[raise,other,heal])
  assert.equal(groups.length,2)
  const menu=fieldMenu(now,[raise,other,heal])
  assert.equal(menu.initial,-1)
  assert.equal(menu.choices[menu.initial],undefined)
  assert.equal(menu.choices[moveFieldSelection(menu.initial,1,3)],raise)
  assert.equal(menu.choices[moveFieldSelection(0,1,3)],heal)
  assert.equal(menu.choices[moveFieldSelection(menu.initial,-1,3)],other)
  assert.equal(menu.choices[moveFieldSelection(2,1,3)],raise)
  assert.equal((menu.rows.match(/role="group"/g)??[]).length,1)
  assert.match(menu.rows,/data-option="1".*<kbd>2<\/kbd>/s)
  assert.equal(fieldMenu(now,[other]).single,true)
  assert.equal(fieldMenu(now,[other,raise,heal]).initial,0)
  assert.deepEqual(groups[0].items,[raise,heal])
  assert.equal(groups[1].items[0],other)
  assert.match(groups[0].intro!,/0\/1/)
  assert.deepEqual(raise.message,{type:'rite',round:now.round,expect:'crown',mercy:false,graves:[soldier.id]})
  assert.deepEqual(heal.message,{type:'rite',round:now.round,expect:'crown',mercy:true,graves:[named.id]})
  assert.equal(u.view.graves.length,2)
  assert.equal(u.crown.view.cooldown,0)
})

test('A stale rite cannot consume a replacement grave or turn an empty wall into a summon',()=>{
  const {u,h}=road()
  u.crown.take(h)
  assert.ok(u.rite(false,'throne'))
  const old=u.remember(h,'pike')
  u.bury(old)
  const next=u.remember(h,'pike')
  assert.equal(u.rite(false,'crown',[old.id]),false)
  u.crown.view.stage=4
  assert.equal(u.rite(false,'crown',[]),false)
  assert.equal(u.view.allies.length,0)
  assert.deepEqual(u.view.graves,[next])
  assert.equal(u.crown.view.cooldown,0)
  assert.equal(u.rite(false,'crown',[next.id]),true)
  assert.equal(u.view.allies[0].undead.memory?.id,next.id)
})

test('Bell choice, unlock source and next rank agree with the chosen branch',()=>{
  for(const mercy of [false,true]){
    const {b,u,h,j,frame}=road()
    const t=b.frontier!.towns[1],bell=u.parish.bell(t,t.id)
    bell.state='black'
    bell.known=true
    Object.assign(h,{x:t.x,y:t.y})
    const f=frame(), [group]=fieldGroups(f,fieldActions(f).filter(isRite))
    assert.ok(group.title)
    assert.equal(group.items.length,2)
    assert.match(group.items[0].detail!,/summoner|召唤师/)
    assert.match(group.items[1].context!,/unnamed|无名/)
    assert.equal(u.rite(mercy,bell.id,undefined,!mercy),true)
    const event=j.reports.find(r=>r.kind==='crown')
    assert.ok(event?.kind==='crown')
    assert.equal(event.origin,mercy?'free':'bound')
    assert.match(notice(frame(),event).extra!,/P/)
    assert.match(unliving(frame()).title,/3\/5/)
    assert.equal(u.view.allies.length,mercy?0:4)
  }
})

test('A shared kingdom only announces the unlock and first rite to their owner',()=>{
  const {g,j,u,frame}=road(true)
  g.asCaptain(1,()=>{
    const h=g.heroes[0]
    u.crown.take(h)
    assert.ok(u.rite(false,'throne',undefined,undefined,true))
    const grave=u.remember(h,'archer')
    assert.ok(u.rite(true,'crown',[grave.id]))
    g.tick=u.crown.view.cooldown
    u.remember(h,'axe')
    assert.ok(u.rite(false,'crown'))
    assert.equal(j.reports.filter(r=>r.kind==='firstRite').length,1)
    const feed=new RoadFeed(),f=frame(),records=f.basin!.journey!.reports!
    const first=feed.update(g.round,g.tick,records,false)
    assert.ok(first?.kind==='crown'&&first.origin==='king')
    const choice=feed.update(g.round,g.tick+361,records,false)
    assert.equal(choice?.kind,'immortal')
    const next=feed.update(g.round,g.tick+722,records,false)
    assert.ok(next?.kind==='firstRite'&&next.mercy&&!next.assisted)
    assert.match(notice(f,next).extra!,/No undead|没有亡者/)
    assert.match(crownProgress(u.crown.view),/2\/5/)
  })
  assert.ok(!j.reports.some(r=>r.kind==='crown'||r.kind==='firstRite'))
  assert.equal(u.crown.view.stage,0)
})

test('An automatic first raising names the ally action, and the empty wall spends no souls',()=>{
  const {u,j,h,frame,g}=road()
  u.crown.take(h)
  assert.ok(u.rite(false,'throne'))
  u.crown.view.stage=4
  assert.ok(u.rite(false,'crown',[]))
  assert.ok(!j.reports.some(e=>e.kind==='firstRite'))
  g.tick=u.crown.view.cooldown
  assert.ok(u.crown.assist([u.remember(h,'archer')],1,-1))
  const event=j.reports.find(e=>e.kind==='firstRite')
  assert.ok(event?.kind==='firstRite'&&event.assisted)
  assert.match(notice(frame(),event).title,/Ally|友军/)
})

test('One recruit entry shows the Forgewing shortage and opens the town roster',()=>{
  const {b,h,j,frame}=road()
  const t=b.frontier!.towns.find(t=>t.site===4)!
  b.land.occupy(t.site,0)
  t.owner=0
  Object.assign(h,{x:t.x,y:t.y})
  const q=j.guilds.open(t)!
  q.unit='ironwing'
  j.guilds.view.observed=['ironwing']
  q.made=2
  delete j.nations.view.stores[t.id].stock.scrap
  const actions=fieldActions(frame())
  const stock=actions.filter(a=>a.id==='stock'&&a.town===t.id)
  assert.equal(stock.length,1)
  assert.ok(stock[0].detail!.includes('1 '+goodName('scrap')))
  assert.match(stock[0].context!,/B/)
  assert.ok(!actions.some(a=>a.id.startsWith('guilds:')))
})
