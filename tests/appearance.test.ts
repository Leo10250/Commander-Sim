import assert from 'node:assert/strict'
import test from 'node:test'
import { encodeLook, lookKeys, lookOptions, lookSwatches, readLook, validLook } from '../src/game/appearance'
import { Battle } from '../src/game/battle'
import { defaultPlan, type Scenario } from '../src/game/content'
import { pack, unpack, unpackExpedition } from '../src/game/wire'

test('Appearance indices round-trip through one integer with strict palette bounds', () => {
  for (const k of lookKeys) for (let n=0;n<lookOptions[k];n++) {
    const look = { ...readLook(), [k]:n }
    assert.deepEqual(readLook(encodeLook(look)),look)
    if (k !== 'gender' && k !== 'hair') assert.match(lookSwatches[k][n],/^#[0-9a-f]{6}$/)
  }
  const max = Object.values(lookOptions).reduce<number>((n,k)=>n*k,1)-1
  assert.equal(encodeLook(readLook(max)),max)
  for (const bad of [max+1,1.5,-1,'0',null,NaN,Infinity]) assert.equal(validLook(bad),false)
})

test('Duel, army and separate or shared kingdoms retain the correct look for each seat', () => {
  const setup:Scenario={seed:351,plans:[defaultPlan(),defaultPlan()],look:0,otherLook:781}
  for (const size of [0,40] as const) {
    const game = new Battle(size,1,setup)
    const f=unpack(pack(game))
    assert.deepEqual(f.heroes.map(h=>h.look),[0,781])
  }
  for (const kingdoms of [undefined,'peace','war'] as const) {
    const game = new Battle(40,1,{...setup,growth:true,opening:true,adventure:true,expedition:true,kingdoms},true)
    for (const id of [0,1] as const) game.asCaptain(id,()=>{
      const f=unpackExpedition(pack(game))
      assert.deepEqual([f.heroes[0].look,f.partner?.look,f.heroes[1].look],id?[781,0,undefined]:[0,781,undefined])
    })
  }
})
