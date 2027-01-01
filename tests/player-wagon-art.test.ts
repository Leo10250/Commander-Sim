import assert from 'node:assert/strict'
import test, { type TestContext } from 'node:test'
import type { Brush } from '../src/view/art'
import type { Frame } from '../src/game/model'
import type { FrontierWagon } from '../src/game/frontier'
import { playerColor, wagonBanner } from '../src/view/playerColors'
import { wagonCloth, wagonClothTexture } from '../src/view/playerWagon'

// Sample the same pixel sheet used by both canvas merchants and Pixi wagons.
class Sheet {
  width=0
  height=0
  pixels=new Map<number,string>()
  getContext(){
    let left=0,top=0,sign=1
    const stack:[number,number,number][]=[]
    const canvas=this
    const put=(x:number,y:number,color?:string)=>{
      if(!color)return
      const i=left+(sign===1?x:-x-1),j=top+y
      assert.ok(i>=0&&i<canvas.width&&j>=0&&j<canvas.height)
      canvas.pixels.set(j*canvas.width+i,color)
    }
    return {canvas,fillStyle:'',
      save(){stack.push([left,top,sign])},
      restore(){[left,top,sign]=stack.pop()!},
      scale(x:number){sign*=x},
      translate(x:number,y:number){left+=x*sign;top+=y},
      drawImage(src:Sheet,sx:number,sy:number,w:number,h:number,x:number,y:number){
        for(let i=0;i<w;i++)for(let j=0;j<h;j++)put(x+i,y+j,src.pixels.get((sy+j)*src.width+sx+i))
      },
      fillRect(x:number,y:number,w:number,h:number){
        for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++)put(i,j,this.fillStyle)
      }}
  }
  pixel(x:number,y:number){return this.pixels.get((y+this.height*.75)*this.width+this.width/2+x)}
  stripes(x:number,y:number){
    let count=0
    for(let i=x-6;i<=x+6;i++)
      if(this.pixel(i,y)==='#fffef3'&&this.pixel(i-1,y)!=='#fffef3')count++
    return count
  }
}

function installCanvas(t:TestContext){
  for(const [key,value] of Object.entries({HTMLCanvasElement:Sheet,document:{createElement:()=>new Sheet()}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>old?void Object.defineProperty(globalThis,key,old):void Reflect.deleteProperty(globalThis,key))
  }
}

test('Both renderers keep each captain’s flag, stripes and cargo window when turning',t=>{
  installCanvas(t)
  for(const seat of [0,1] as const)for(const view of [0,1,-1]){
    const texture=wagonClothTexture(seat,view)
    const sheet=texture.source.resource as unknown as Sheet
    const g={drawImage:(image:Sheet,x:number,y:number)=>{
      assert.equal(image,sheet)
      assert.equal(x,-sheet.width/2)
      assert.equal(y,-sheet.height*.75)
    }} as unknown as Brush
    wagonCloth(g,seat,view)
    assert.equal(sheet.pixel(8,-35),playerColor(seat).base)
    assert.equal(sheet.stripes(0,-35),seat+1)
    assert.equal(sheet.stripes(view?-28:-33,-45),seat+1)
    assert.equal(sheet.pixel(0,-20),undefined)
    const mission=wagonClothTexture(seat,view,'signal').source.resource as unknown as Sheet
    assert.equal(mission.pixel(-28,-45),undefined)
    assert.equal(mission.stripes(0,-35),seat+1)
  }
})

test('Custom banners follow the design, preserving the wing direction and each player’s roof',t=>{
  installCanvas(t)
  const wing={shape:1,pattern:1,emblem:3}
  for(const seat of [0,1] as const){
    const get=(design=wing,flip=false)=>wagonClothTexture(seat,0,'ordinary',design,flip).source.resource as unknown as Sheet
    const right=get(),left=get(wing,true)
    assert.ok(right===get({...wing}))
    for(const design of [{...wing,shape:2},{...wing,pattern:2},{...wing,emblem:4}])
      assert.notDeepEqual(get(design).pixels,right.pixels)
    // Count the wing's ivory pixels per column, ignoring the fabric's wave.
    const columns=(sheet:Sheet)=>Array.from({length:13},(_,i)=>{
      let n=0
      for(let y=-55;y<-29;y++)if(sheet.pixel(i-46,y)==='#fffbe7')n++
      return n
    })
    assert.notDeepEqual(columns(left),columns(right))
    assert.deepEqual(columns(left).reverse(),columns(right))
    for(const sheet of [left,right]){
      assert.equal(sheet.stripes(0,-35),seat+1)
      assert.equal(sheet.pixel(8,-35),playerColor(seat).base)
      assert.ok(![...sheet.pixels.values()].includes(playerColor(1-seat).base))
    }
    assert.ok(wagonClothTexture(seat,0,'signal',wing)===wagonClothTexture(seat,0,'signal'))
  }
})

test('Wagon banners follow the supplier, including returns, Winterglass and shared towns',t=>{
  installCanvas(t)
  const towns=[0,0,1,-1].map((owner,id)=>({id,owner}))
  const cart:FrontierWagon={kind:'trade',from:0,to:1,dir:0,x:0,y:0,load:1}
  for(const captain of [0,1]){
    const realms={captain,otherTowns:[1-captain]}
    const f={partner:{},basin:{frontier:{towns},journey:{realms}}} as unknown as Frame
    const banner=(fields:Partial<FrontierWagon>)=>wagonBanner(f,{...cart,...fields})
    assert.equal(banner({}),0)
    assert.equal(banner({returning:true}),1)
    assert.equal(banner({from:2}), 'enemy')
    assert.equal(banner({from:3,blue:true}),undefined)
    assert.equal(banner({from:1,blue:true}),1)
    assert.equal(banner({kind:'refugees'}),undefined)
    assert.equal(banner({from:3,bannerSeat:1}),1)
    delete f.basin!.journey!.realms
    assert.equal(banner({}), 'shared')
    assert.equal(banner({requestedBy:0}),0)
    assert.equal(banner({requestedBy:1}),1)
  }
  for(const banner of ['shared','enemy'] as const){
    const sheet=wagonClothTexture(banner,0).source.resource as unknown as Sheet
    const pixels=new Set(sheet.pixels.values())
    assert.equal(pixels.has('#f5483d'),banner==='enemy')
    for(const seat of [0,1])assert.equal(pixels.has(playerColor(seat).base),banner==='shared')
  }
})
