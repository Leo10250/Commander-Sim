import assert from 'node:assert/strict'
import test from 'node:test'
import { Battle } from '../src/game/battle'
import { encodeLook, lookSwatches, readLook } from '../src/game/appearance'
import { defaultPlan } from '../src/game/content'
import { SIDES, type Fighter, type Frame } from '../src/game/model'
import { pack, unpackExpedition } from '../src/game/wire'
import { colors, type Brush } from '../src/view/art'
import { basinAtlas } from '../src/view/basinArt'
import { companyMark, companyPaint, militiaDye, soldierDye } from '../src/view/companyArt'
import { drawKin } from '../src/view/kinFigures'
import { standardSeat } from '../src/view/legionArt'
import { saddle } from '../src/view/dragonNest'
import { commanderPointer, commanderRing } from '../src/view/fieldMarks'
import { dragon } from '../src/view/greatDragon'
import { partnerMark } from '../src/view/partnerArt'
import { localSeat, partnerSeat, playerColor } from '../src/view/playerColors'
import { deadFigure } from '../src/view/unlivingFigures'
import { withEscorts } from './fieldParty'

test('company symbols remain distinct by silhouette without any health-like strip',()=>{
  const profile=(seat:0|1)=>{
    const pixels=new Set<string>()
    const g={fillStyle:'',fillRect(x:number,y:number,w:number,h:number){
      for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++)pixels.add(i+','+j)
    }}
    for(const foot of ['shield','fireDrake','graveKnight'])companyMark(g as unknown as Brush,seat,foot)
    assert.equal(pixels.size,0)
    companyMark(g as unknown as Brush,seat,'ram')
    const rows=Array.from({length:8},(_,y)=>[...pixels].filter(s=>s.endsWith(','+y)).length)
    assert.ok(Math.max(...rows)<=9)
    return rows
  }
  const diamond=profile(0),pennant=profile(1)
  assert.ok(diamond[1]<diamond[4]&&diamond[4]>diamond[7])
  assert.ok(pennant[1]>pennant[4]&&pennant[4]>pennant[7])
})

for (const kingdoms of [undefined,'peace','war'] as const) {
  test((kingdoms??'shared')+' · both clients render each company in its server seat colour',()=>{
    const game=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
      plans:[defaultPlan(),defaultPlan()],kingdoms},true)
    withEscorts(game)
    const troops=game.basin!.units(0).filter(u=>u.hp)
    assert.ok(SIDES.every(s=>troops.some(u=>u.captain===s)))
    for(const viewer of SIDES){
      const f=game.asCaptain(viewer,()=>unpackExpedition(pack(game)))
      if(viewer)f.visiting=true
      assert.equal(localSeat(f),viewer)
      assert.equal(partnerSeat(f),1-viewer)
      for(const u of troops)assert.equal(soldierDye(f,0,u.slot),u.captain)
      assert.equal(soldierDye(f,1,0),'enemy')
      const town=f.basin!.frontier!.towns[0],guard={town:town.id,slot:0,friendly:true}
      town.owner=-1
      assert.equal(militiaDye(f,guard),'neutral')
      assert.equal(militiaDye(f,{...guard,friendly:false}),'enemy')
      town.owner=0
      if(kingdoms)f.basin!.journey!.realms!.otherTowns=viewer?[]:[town.id]
      assert.equal(militiaDye(f,guard),kingdoms?1:'shared')
    }
  })
}

for(const kingdoms of [undefined,'war'] as const)test((kingdoms??'shared')+' · A dropped standard keeps the fallen captain’s seat after the last soldier dies',()=>{
  const game=new Battle(40,1,{seed:351,growth:true,adventure:true,opening:true,expedition:true,
    plans:[defaultPlan(),defaultPlan()],kingdoms},true)
  withEscorts(game)
  const b=game.basin!,l=b.journey!.legion,crew=b.units(0).filter(u=>u.hp&&u.captain===1)
  for(const u of crew)Object.assign(u,{x:400,y:400,duty:undefined})
  l.feat(crew[0],'rush')
  assert.ok(game.asCaptain(1,()=>b.journey!.legion.view))
  for(const u of crew)game.fallen(Object.assign(u,{hp:0}))
  for(const viewer of SIDES){
    const f=game.asCaptain(viewer,()=>unpackExpedition(pack(game)))
    const j=f.basin!.journey!
    if(!viewer&&kingdoms){
      assert.equal(j.partnerLegion,undefined)
      continue
    }
    const flag=viewer?j.standard!:j.partnerLegion!
    assert.equal(flag.captain,-1)
    assert.equal(flag.fallen?.seat,1)
    assert.equal(standardSeat(f,flag),1)
  }
})

// Capture the paint calls and atlas cache reuse without GPU or browser state.
class Paint {
  width=0
  height=0
  fillStyle=''
  strokeStyle=''
  fills:string[]=[]
  strokes:string[]=[]
  get canvas(){return this}
  getContext(){return this}
  fillRect(){this.fills.push(this.fillStyle)}
  fill(){this.fillRect()}
  stroke(){this.strokes.push(this.strokeStyle)}
  drawImage(src:Paint){this.fills.push(...src.fills)}
  clearRect(){this.fills=[]}
  save(){} restore(){} translate(){} rotate(){} scale(){} rect(){} clip(){}
  beginPath(){} closePath(){} moveTo(){} lineTo(){} ellipse(){} strokeRect(){}
  measureText(){return {width:94}}
  fillText(){}
}

test('Seat zero is coloured, cache keys separate captains, and solo keeps its own cloth',t=>{
  const dom={HTMLCanvasElement:Paint,document:{createElement:()=>new Paint()}}
  for(const [name,value] of Object.entries(dom)){
    const old=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{configurable:true,value})
    t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else Reflect.deleteProperty(globalThis,name)})
  }
  assert.equal(soldierDye({} as Frame,0,2),undefined)
  const atlas=basinAtlas()
  const look=encodeLook({...readLook(),top:2,hair:2})
  const blue='#2874ff',yellow='#ffe42b'
  const coat=lookSwatches.top[2]
  const unit=(seat?:0|1)=>atlas('warrior',0,false,'idle',false,false,0,undefined,undefined,0,seat)
  const original=unit()
  const sheet=original.source.resource as Paint
  assert.ok(sheet.fills.includes(colors[0]))
  for(const s of SIDES){
    const base=s?yellow:blue,other=s?blue:yellow
    assert.equal(playerColor(s).base,base)
    sheet.clearRect()
    const fighter=unit(s)
    assert.ok(fighter!==original && fighter===unit(s))
    assert.ok(sheet.fills.includes(base)&&!sheet.fills.includes(other))
    sheet.clearRect()
    const hero=atlas('sword',0,true,'idle',false,true,0,undefined,undefined,0,s,look)
    assert.ok(hero!==fighter)
    assert.ok(sheet.fills.includes(base)&&sheet.fills.includes(coat)&&!sheet.fills.includes(other))
    const g=new Paint()
    saddle(g as unknown as Brush,0,undefined,true,1.91,false,s,look)
    assert.ok(g.fills.includes(base)&&g.fills.includes(coat)&&!g.fills.includes(other))
    const dead=deadFigure('ghoul',0,{ally:true,captain:s},0,true,undefined,true) as unknown as Paint
    assert.ok(dead.fills.includes(base)&&!dead.fills.includes(other))
    const mount=dragon(true,0,false,false,false,s)
    const {fills}=mount as unknown as Paint
    assert.ok(fills.includes(base)&&!fills.includes(other))
    assert.ok(mount===dragon(true,12,false,false,false,s))
  }
  sheet.clearRect()
  assert.ok(unit(0)!==unit(1))
  assert.equal(sheet.fills.length,0)
  for(const dye of [0,1,'neutral','enemy','shared'] as const){
    const base=companyPaint(dye).base
    for(const k of ['frostColossus','stormRay','cavalry','wolfRider','spear'] as const){
      sheet.clearRect()
      atlas(k,dye==='enemy'?1:0,k==='spear','idle',false,false,0,undefined,undefined,0,dye)
      assert.ok(sheet.fills.includes(base),k+' '+dye)
      if(dye!==0&&dye!=='shared')assert.ok(!sheet.fills.some(c=>[blue,colors[0],'#5199e4','#395dc7'].includes(c)))
      if(dye==='shared')assert.ok(sheet.fills.includes(yellow))
    }
    for(const k of ['ironwing','skyaxe','thunder','ironwolf','mercy'] as const){
      const g=new Paint()
      drawKin(g as unknown as Brush,k,0,{dye,quiet:true})
      assert.ok(g.fills.includes(base),k+' '+dye)
      if(dye!==0&&dye!=='shared')assert.ok(!g.fills.some(c=>[blue,'#3056e1','#2c8fc9','#2fc7ff'].includes(c)))
    }
  }
  atlas.flush()
})

test('Local pointer, low-health partner and off-screen arrow retain the seat colour at war',()=>{
  for(const s of SIDES){
    const dye=playerColor(s),g=new Paint(),ctx=g as unknown as Brush
    commanderRing(ctx,1,dye.base)
    commanderPointer(ctx,0,0,dye)
    assert.ok(g.fills.includes(dye.base)&&g.strokes.includes(dye.base))
    for(const x of [200,2000]){
      const partner={x,y:300,kind:'warrior',hp:1} as Fighter
      g.clearRect()
      const pointer=partnerMark(ctx,partner,{x:400,y:300},0,0,1,800,600,[],false,'war',s,true)
      assert.equal(!!pointer,x===2000)
      assert.equal(g.fills.at(-1),dye.base)
    }
  }
})
