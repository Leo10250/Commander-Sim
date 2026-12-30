import assert from 'node:assert/strict'
import test from 'node:test'
import {CROSSINGS} from '../src/game/atlas'
import {Battle} from '../src/game/battle'
import {defaultPlan} from '../src/game/content'
import {deployTrial} from '../src/game/warTrial'
import {pack,unpackSolo} from '../src/game/wire'
import {say} from '../src/i18n'
import {watchHint} from '../src/view/patrolBook'

function crossing(){
  const g=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[{...defaultPlan(),armor:'lightArmor'},defaultPlan()]},true)
  deployTrial(g,'away')
  const b=g.basin!,p=b.journey!.patrol
  const step=(n:number)=>{for(let i=0;i<n;i++)g.advance()}
  step(120)
  assert.ok(p.dispatch())
  const w=p.view.watch!
  function visit(offset:number,y=w.y){
    Object.assign(g.heroes[0],{x:w.x+offset,y})
    b.survey[0].refresh(b,0)
    step(18)
  }
  function read(){
    const frame=unpackSolo(pack(g)),posting=frame.basin!.journey!.posting!
    const site=posting.sites!.find(s=>s.y===w.y)!,hint=watchHint(frame)
    return {posting,site,hint,text:hint?.lines.join(' ')??''}
  }
  return {b,p,w,step,visit,read}
}

test('Two rides back to the same crossing show Mara wounded, then the families her survivors sheltered',()=>{
  const {b,w,step,visit,read}=crossing()
  visit(1350)
  b.units(0)[w.captain].hp=0
  step(36)
  assert.equal(read().site.revisited,undefined)
  visit(165)
  const first=read()
  assert.ok(first.site.revisited&&first.site.wounded&&!first.site.returned)
  assert.equal(first.site.casualties,1)
  assert.ok(first.text.includes(say('Mara wounded','玛拉负伤')))
  visit(1350)
  step(1040)
  const away=read()
  assert.equal(away.site.revisited,first.site.revisited)
  assert.ok(!away.text.includes(say('4 sheltered','4 人获救')))
  visit(165)
  const next=read()
  assert.ok(next.site.revisited!>first.site.revisited&&next.site.returned)
  assert.ok(next.text.includes(say('4 sheltered','4 人获救')))
  assert.ok(next.text.includes(say('Thief escaped','盗贼逃脱')))
  assert.ok(next.text.includes(say('Mara rejoined you','玛拉已归队')))
})

test('A fallen watch takes precedence over a fresh offer and stays at its own bridge after another dispatch',()=>{
  const {b,p,w,step,visit,read}=crossing()
  visit(1350)
  for(const u of b.units(0))if(u.group===w.id)u.hp=0
  step(766)
  const away=read()
  assert.equal(away.site.casualties,w.start)
  assert.ok(away.site.returned&&!away.site.revisited&&!away.hint?.lost)
  visit(165)
  const back=read()
  assert.ok(back.posting.offer&&back.hint?.lost&&!back.hint.send)
  assert.ok(back.text.includes(say('Watch lost','守卫队覆灭')))
  assert.ok(back.text.includes('0/'+w.start))
  const other=CROSSINGS.find(y=>Math.abs(w.y-y)>850)!
  visit(165,other)
  assert.ok(p.dispatch())
  assert.ok(!read().hint?.lost)
  visit(165)
  const again=read()
  assert.equal(again.posting.watch?.y,other)
  assert.equal(again.site.since,w.since)
  assert.ok(again.hint?.lost&&!again.hint.send)
})
