import assert from 'node:assert/strict'
import test from 'node:test'
import type { BannerPost, BannersView } from '../src/game/bannerRules'
import { liveBannerReceipt, mountBannerOrders, newMuster } from '../src/view/bannerOrders'
import { say } from '../src/i18n'

// An innerHTML replacement invalidates every old click target. The count
// strip, button labels and controls have separate lifetimes.
class ElementStub {
  private children=new Map<string,ElementStub>()
  textContent=''
  disabled=false
  hidden=false
  set innerHTML(_html:string){this.children.clear()}
  querySelector(key:string){
    if(!this.children.has(key))this.children.set(key,new ElementStub())
    return this.children.get(key)!
  }
}

function menu(){
  const panel=new ElementStub(),render=mountBannerOrders(panel as unknown as HTMLElement)
  const button=(key:string)=>panel.querySelector('[data-banner="'+key+'"]')
  const post:BannerPost={town:0,role:'shield',slots:[0,1],stationed:2,guards:1,marching:0,joined:0,
    drill:0,nextBatch:1,seconds:10,center:{x:0,y:0}}
  const view:BannersView={posts:[post],detached:[],party:1,assigned:0,available:1,marching:0,joined:0,active:false,all:false}
  render(view,false,true)
  return {render,button,post,view}
}

test('Live troop counts change without replacing either muster button or its pressed label',()=>{
  const {render,button,post,view}=menu()
  const call=button('call'),label=call.querySelector('b'),home=button('home')
  assert.ok(!call.disabled&&home.disabled)
  post.stationed++
  view.available++
  render(view,false,true)
  assert.equal(button('call'),call)
  assert.equal(button('call').querySelector('b'),label)
  assert.match(label.textContent,/\+2$/)
  view.active=true
  view.available=0
  post.stationed=1
  for(let i=0;i<=2;i++){
    view.joined=post.joined=i
    view.marching=post.marching=2-i
    render(view,false,true)
    assert.equal(button('home'),home)
    assert.ok(call.disabled&&!home.disabled)
  }
})

test('Only deployed garrison ranks and mobile summons unlock regrouping when all regulars are on guard',()=>{
  const {render,button,post,view}=menu()
  view.available=0
  view.assigned=1
  post.stationed=post.guards
  render(view,false,true)
  assert.ok(button('call').disabled)
  post.deployed=1
  render(view,false,false)
  assert.ok(button('call').disabled)
  render(view,false,true)
  assert.ok(!button('call').disabled)
  post.deployed=0
  view.summons={count:3,home:false,returning:0}
  render(view,false,true)
  assert.ok(!button('call').disabled&&!button('home').disabled)
  view.summons.home=true
  render(view,false,true)
  assert.ok(!button('call').disabled&&button('home').disabled)
})

test('Live receipts distinguish the full army from a post, without old counts or pause instructions',()=>{
  for(const action of ['call','home'] as const){
    const message=liveBannerReceipt({action})!
    assert.ok(message)
    assert.doesNotMatch(message,/\d|Tab/)
    assert.notEqual(message,liveBannerReceipt({action,town:0}))
  }
  assert.equal(liveBannerReceipt({action:'rally',point:{x:30,y:50}}),say('Rally flag set','已设置集结旗'))
})

test('A live change of course can follow a pending order without duplicating it',()=>{
  assert.equal(newMuster({action:'call'},{action:'call'}),false)
  assert.equal(newMuster({action:'home'},{action:'home'}),false)
  assert.equal(newMuster({action:'home'},{action:'call'}),true)
  assert.equal(newMuster({action:'call'},{action:'home'}),true)
  assert.equal(newMuster({action:'call'},{action:'call',town:0}),true)
  assert.equal(newMuster({action:'home',town:0},{action:'call'}),false)
  assert.equal(newMuster({action:'all'},{action:'call'}),false)
})
