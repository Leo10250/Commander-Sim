import assert from 'node:assert/strict'
import test from 'node:test'
import type { Brush } from '../src/view/art'
import { EnemyRanks } from '../src/view/enemyHealth'
import { beginFieldLabels, fieldLabels, finishFieldLabels, originalMasks, quietLabel } from '../src/view/fieldLabels'
import { demoView } from '../src/view/titanDemo'

test('all demos use the updated fixed sizes by default, including previous resizing links',()=>{
  for(const query of ['', '?ranks=fixed', '?ranks=smooth', '?ranks=instant']){
    assert.equal(demoView(query),'fixed')
  }
  assert.equal(demoView('?world=titanRelief&ranks=original'),'original')
})

test('a wound has priority over a packed line of healthy troops and never covers the player', () => {
  const strips:number[]=[]
  const g={save(){},restore(){},scale(){},fillRect(x:number,_y:number,w:number,h:number){
    if(h===8 && w>=19)strips.push(x)
  }} as unknown as Brush
  const ranks=new EnemyRanks(1,{ox:0,oy:0,w:512,h:512},1)
  for(let i=0;i<12;i++)ranks.add({x:110+i*5,y:140},30,1)
  ranks.add({x:130,y:140},30,.35)
  ranks.add({x:300,y:140},30,.4)
  ranks.draw(g,{x:300,y:120})
  assert.deepEqual(strips,[118])
})

test('a trader yields to a later warning and reappears on the first clear frame',()=>{
  const g={} as Brush, drawn:string[]=[]
  const box={left:20,right:130,top:20,bottom:40}
  for(const blocked of [true,false]){
    const used=beginFieldLabels(g)
    quietLabel(g,box,()=>drawn.push('trader'))
    if(blocked)used.push({...box,left:123})
    finishFieldLabels(g)
    assert.equal(drawn.length,blocked?0:1)
  }
})

test('original labels paint on their own layers, with no stale reservations on switching back',()=>{
  const g={} as Brush, paint:string[]=[]
  const box={left:40,right:110,top:12,bottom:28}
  for(const original of [false,true,false]){
    const used=beginFieldLabels(g,[],original)
    assert.equal(fieldLabels(g),original?undefined:used)
    used.push(box)
    quietLabel(g,box,()=>paint.push(original?'original':'updated'))
    finishFieldLabels(g)
    assert.equal(originalMasks(g),undefined)
  }
  assert.deepEqual(paint,['original'])
})

test('original Titan view counts health marks per grid cell and draws every overflow point, even over the hero',()=>{
  function marks(original:boolean){
    let bars=0, dots=0
    const g={save(){},restore(){},scale(){},fillRect(_x:number,_y:number,w:number,h:number){
      if(h===8)bars++
      if(w===6&&h===4)dots++
    }} as unknown as Brush
    const ranks=new EnemyRanks(1,{ox:0,oy:0,w:512,h:512},1,original)
    // Two half-ranks split by the 128px cell edge, plus a full cell.
    for(const x of [112,117,122,132,137,142,360,361,362,363,364])ranks.add({x,y:140},30,1)
    ranks.add({x:270,y:140},30,.4)
    ranks.draw(g,{x:270,y:120})
    return {bars,dots}
  }
  assert.deepEqual(marks(true),{bars:3,dots:9})
  assert.deepEqual(marks(false),{bars:0,dots:3})
})
