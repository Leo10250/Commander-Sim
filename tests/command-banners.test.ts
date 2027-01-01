import assert from 'node:assert/strict'
import test from 'node:test'
import type { Frame, Side } from '../src/game/model'
import { bannerArt } from '../src/view/bannerArt'
import { otherCommandHint, pennant, squadSeat, standard } from '../src/view/standards'
import { playerColor } from '../src/view/playerColors'

function view(seat:Side,mode?:'peace'|'war'){
  return {
    visiting:!!seat, partner:{}, heroes:[{x:50,y:50}],
    armies:[[{group:1},{group:mode?1:2}]],
    basin:{frontier:{towns:[]},journey:{
      partnerCompany:[seat?0:1], realms:mode?{mode,captain:seat}:undefined,
      banners:{posts:[{town:-1,stationed:3}],marching:0},
    }},
  } as unknown as Frame
}

test('Both perspectives agree on the commander of a shared squad, even when a kingdom has its own numbering',()=>{
  for(const seat of [0,1] as const){
    const shared=view(seat)
    assert.equal(squadSeat(shared,1),0)
    assert.equal(squadSeat(shared,2),1)
    for(const mode of ['peace','war'] as const){
      const f=view(seat,mode)
      assert.equal(squadSeat(f,1),seat)
      for(const flags of [false,true]){
        const hint=otherCommandHint(f,flags)
        assert.match(hint,seat?/1P/:/2P/)
        assert.match(hint,seat?/blue|蓝/:/yellow|黄/)
      }
    }
  }
  assert.equal(squadSeat({} as Frame,1),undefined)
})

test('The tab, planted standard and garrison badge share each captain’s colour and stripe count',t=>{
  for(const [key,value] of Object.entries({innerWidth:900,innerHeight:600,Path2D:class {}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>old?void Object.defineProperty(globalThis,key,old):void Reflect.deleteProperty(globalThis,key))
  }
  // Sample a horizontal row through the stripes before the crest is drawn.
  let row=0
  const pixels=new Map<number,string>(),paint=new Set<string>()
  const brush={
    save(){},restore(){},translate(){},scale(){},fill(){},fillText(){},
    measureText(){return {width:20}},fillStyle:'',
    fillRect(this:{fillStyle:string},x:number,y:number,w:number,h:number){
      paint.add(this.fillStyle)
      if(y<=row&&y+h>row)for(let i=x;i<x+w;i++)pixels.set(i,this.fillStyle)
    },
  } as unknown as CanvasRenderingContext2D
  const stripes=(white:string)=>[...pixels].filter(([x,c])=>c===white&&pixels.get(x-1)!==white).length
  for(const seat of [0,1] as const){
    const c=playerColor(seat)
    for(const id of [0,1,2,3]){
      assert.ok(pennant(id,seat).includes(c.base))
      assert.ok(!pennant(id).includes(c.base))
      pixels.clear();paint.clear();row=-36
      standard(brush,{x:0,y:0},id,0,true,seat)
      assert.ok(paint.has(c.base))
      assert.equal(stripes('#fffdf2'),seat+1)
    }
    pixels.clear();paint.clear();row=9
    bannerArt(brush,view(seat),()=>({x:410,y:210}),1,true,false)
    assert.ok(paint.has(c.base))
    assert.ok(!paint.has(playerColor(1-seat).base))
    assert.equal(stripes('#fff6cf'),seat+1)
  }
})
