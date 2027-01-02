import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { CampaignSave } from '../src/game/campaignSave'
import { defaultPlan, kindIndex, type Scenario } from '../src/game/content'
import { advanceCompanies, companyOf, foundCompany, passVictory } from '../src/game/companies'
import { volunteer } from '../src/game/frontierRule'
import { traditions } from '../src/game/founding'
import { type Kingdoms, type Side } from '../src/game/model'
import { advanceRivalEconomy } from '../src/game/rivalEconomy'
import { requestPledge, answerDecision, decisionView } from '../src/game/sharedDecision'
import { advanceTide } from '../src/game/tide'
import { disband } from '../src/game/squads'
import { deployTrial } from '../src/game/warTrial'
import { pack, unpackExpedition } from '../src/game/wire'

const client={intel:{},feed:{}}
const seatOrder=[1,0] as const

// Coronations follow the normal order path, including the other ruler's
// consent. Stage experienced troops to avoid waiting for two full careers.
function commanders(kingdoms?:Kingdoms,size=56){
  const scene:Scenario={seed:351,adventure:true,growth:true,opening:true,expedition:true,kingdoms,
    plans:[defaultPlan(),defaultPlan()],look:981,otherLook:756}
  const g=new Battle(40,1,scene,true),b=g.basin!,j=b.journey!,towns=b.frontier!.towns
  const save=new CampaignSave(g,scene)
  if(b.realms){
    for(const seat of seatOrder)g.asCaptain(seat,()=>{
      for(const id of seat?[3,4]:[0,2]){
        const t=towns[id]
        assert.ok(t.wild>=0)
        Object.assign(b.wilderness[t.wild],{owner:0,guards:0})
        b.realms!.occupiedWild(t.wild,seat)
        t.danger=false
      }
      const home=towns[j.seat]
      Object.assign(g.heroes[0],{x:home.x,y:home.y})
      assert.ok(requestPledge(b,j.seat,kindIndex[traditions(j.founding!)[0]]))
    })
  }else{
    deployTrial(g,'council')
    assert.ok(requestPledge(b,j.seat,kindIndex[traditions(j.founding!)[0]]))
    assert.ok(g.withPartner(()=>answerDecision(b,decisionView(b)!.id,true)))
  }
  for(const id of [12,13,14]){
    const t=towns[id]
    Object.assign(t,{owner:1,orcs:false,danger:false})
    b.sites[t.site].owner=1
  }
  for(const seat of seatOrder)g.asCaptain(seat,()=>{
    const team=b.teams[0],h=g.heroes[0]
    team.era=2
    const from=team.muster!.entered
    for(let n=0;n<size;n++)assert.ok(j.join(h,n%6?'shield':'archer'))
    const row=b.units(0).slice(from,from+size)
    assert.ok(row.every(u=>u.captain===seat))
    j.legion.feat(row[0],'rush')
    const flag=j.legion.view!
    assert.equal(flag.captain,row[0].slot)
    foundCompany(b,flag.color,j.seat,row[0],flag.name,row.slice(1,16))
    foundCompany(b,(flag.color+1)%4,j.seat,row[16],seat?'Bryn':'Jun',row.slice(17,24))
  })
  g.army.refreshRoster(b)
  j.banners!.refresh()
  g.asCaptain(1,()=>advanceRivalEconomy(b))
  const v=j.conquest!.rival!
  for(const s of v.sources)s.known=true
  // Commanders inspect new objectives on the next full second.
  while(g.tick%60)g.advance()
  g.asCaptain(1,()=>advanceRivalEconomy(b))
  return {g,b,j,v,save,towns}
}

function command(g:Battle,id:Side,plan:'screen'|'reinforce'|'cancel'){
  return g.asCaptain(id,()=>{
    const j=g.basin!.journey!,o=j.conquest!.rival!.offensive!
    return j.banners!.order({action:'offensive',plan,main:o.main,flank:o.flank})
  })
}
function view(g:Battle,id:Side){
  return g.asCaptain(id,()=>unpackExpedition(pack(g))).basin!.journey!
}
for(const mode of [undefined,'peace','war'] as const){
  test((mode??'shared')+' · an heir can rebuild in exile without changing the roll or recruiting the other captain’s soldiers',()=>{
    const {g,b,j,towns}=commanders(mode)
    g.withPartner(()=>{
      const l=j.legion.view!,c=l.companies![0],home=towns[c.home]
      const birthplace=towns[j.pledged.find(id=>id!==home.id)!]
      const units=b.units(0),leader=units[l.captain]
      const reserves=units.filter(u=>u.hp&&u.captain===1&&u.serial>c.members.at(-1)!.serial&&!companyOf(l,u))
      const [local,more,original]=reserves
      for(const u of [leader,local,more])j.legion.enlist(u,birthplace)
      const row=c.members.slice(-2).map(m=>units[m.slot])
      for(const u of row)g.fallen(Object.assign(u,{hp:0}))
      const count=c.members.length
      const gate=new Set(c.members.slice(0,3).map(m=>m.slot))
      passVictory(b,gate)
      assert.equal(c.honours.at(-1)!.served,3)
      assert.equal(c.victories,1)
      assert.equal(l.companies![1].victories,0)
      const other=units.find(u=>u.captain===0&&u.hp&&!u.group)!
      Object.assign(other,{x:leader.x,y:leader.y})
      const initialHome=c.home
      home.owner=1
      advanceCompanies(b,l)
      assert.equal(c.rebuildingFrom,birthplace.id)
      assert.equal(companyOf(l,local),c)
      assert.equal(companyOf(l,other),undefined)
      assert.equal(c.members.length,count+1)
      home.owner=0
      advanceCompanies(b,l)
      assert.equal(c.rebuildingFrom,undefined)
      assert.equal(companyOf(l,more),undefined)
      j.legion.enlist(original,home)
      advanceCompanies(b,l)
      assert.equal(companyOf(l,original),c)
      assert.equal(c.home,initialHome)
      assert.equal(c.joined,c.lost+c.members.length)
      assert.equal(c.honours.at(-1)!.battle,'pass')
    })
  })

  test((mode??'shared')+' · a thirty-soldier offensive reserves 12 for each front and 6 for relief',()=>{
    // In separate kingdoms, securing the starting towns supplied three volunteers.
    const {g,b,j}=commanders(mode,mode?27:30)
    g.withPartner(()=>{
      const v=j.conquest!.rival!,o=v.offensive!
      assert.deepEqual([o.mainCount,o.leadCount,o.supportCount,o.reason],[12,12,6,undefined])
      const roster=b.units(0),last=roster.filter(u=>u.captain===1&&u.hp).at(-1)!
      // A new guard order in the same second must not strand the main force.
      last.guard=true
      assert.equal(j.banners!.order({action:'offensive',plan:'screen',main:o.main,flank:o.flank}),false)
      assert.ok(b.teams[0].squads.every(q=>!q))
      last.guard=false
      assert.ok(j.banners!.order({action:'offensive',plan:'screen',main:o.main,flank:o.flank}))
      const op=j.operation!,columns=[op.main,v.siege!.active!.ranks,op.wing.ranks]
      assert.deepEqual(columns.map(c=>c.length),[12,12,6])
      assert.equal(new Set(columns.flat().map(m=>m.slot)).size,30)
      assert.ok(columns.flat().every(m=>roster[m.slot].captain===1))
    })
  })

  test((mode??'shared')+' · the guest commands both wings and keeps the order across a save',async()=>{
    const {g,j,b,save}=commanders(mode)
    for(const id of seatOrder){
      const f=view(g,id)
      assert.equal(f.conquest!.rival!.offensive?.phase,'ready')
      assert.ok(f.standard!.companies!.every(c=>c.members.every(m=>f.company!.includes(m.slot))))
      assert.equal(!!f.partnerLegion,!mode)
    }
    assert.ok(command(g,1,'screen'))
    assert.equal(j.operation,undefined)
    assert.equal(command(g,0,'cancel'),false)
    const manifest=g.withPartner(()=>j.operation!.wing.ranks)
    assert.ok(manifest.every(m=>b.units(0)[m.slot].captain===1))
    assert.ok(command(g,0,'reinforce'))
    for(let i=0;i<60;i++)g.advance()
    const bytes=await save.write(client,'expedition')
    const loaded=(await CampaignSave.read(bytes,false,'expedition')).save.battle
    assert.equal(view(loaded,1).conquest!.rival!.offensive?.plan,'screen')
    assert.deepEqual(loaded.withPartner(()=>loaded.basin!.journey!.operation!.wing.ranks),manifest)
    assert.ok(command(loaded,1,'reinforce'))
    assert.ok(command(loaded,1,'cancel'))
    assert.equal(view(loaded,1).conquest!.rival!.offensive?.result,'cancelled')
    assert.equal(view(loaded,0).conquest!.rival!.offensive?.phase,'active')
    assert.ok(command(loaded,0,'cancel'))
  })

  test((mode??'shared')+' · two fallen flags trigger one recovery, both captains can independently post a company',async()=>{
    const {g,j,b,save,v,towns}=commanders(mode)
    // Two recent losses are counted on the same enemy ledger even when
    // the towns are captured by different kingdoms.
    for(const id of seatOrder)g.asCaptain(id,()=>{
      const town=towns[id+12]
      b.land.occupy(town.site,0)
      if(b.realms)b.realms.occupiedSite(town.site,id)
      town.owner=0
    })
    const base=towns[14]
    b.teams[1].era=2
    for(let n=0;n<28;n++){
      const u=volunteer(b,base,1,true)!
      assert.ok(u)
      b.train(u,'pike')
      u.guard=false
    }
    for(const id of [1,2,3])disband(b,1,id)
    v.food=25
    advanceRivalEconomy(b)
    assert.equal(v.sources.filter(s=>s.lostAt===g.tick).length,2)
    advanceTide(b,v)
    assert.equal(v.tide?.phase,'rally')
    const order=(id:Side,town:number)=>g.asCaptain(id,()=>j.banners!.order({action:'tide',town}))
    for(const id of seatOrder){
      if(mode)assert.equal(order(id,13-id),false)
      assert.ok(order(id,12+id))
      const tide=view(g,id).conquest!.rival!.tide!
      assert.equal(tide.post,12+id)
      assert.ok(tide.detachment!.ranks.every(m=>b.units(0)[m.slot].captain===id))
    }
    const wave=v.wave
    const loaded=(await CampaignSave.read(await save.write(client,'expedition'),false,'expedition')).save.battle
    const updated=loaded.basin!.journey!
    assert.equal(view(loaded,1).conquest!.rival!.tide!.post,13)
    assert.equal(loaded.withPartner(()=>updated.banners!.order({action:'tide',town:-1})),true)
    assert.equal(view(loaded,1).conquest!.rival!.tide!.post,undefined)
    assert.equal(view(loaded,0).conquest!.rival!.tide!.post,12)
    for(let i=0;i<60*70;i++)loaded.advance()
    assert.equal(updated.conquest!.rival!.wave,wave+1)
    assert.equal(updated.conquest!.rival!.tide!.phase,'march')
    assert.equal(loaded.withPartner(()=>updated.conquest!.rival!.tide!.phase),'march')
  })
}
