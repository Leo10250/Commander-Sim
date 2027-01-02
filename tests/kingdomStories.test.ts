import assert from 'node:assert/strict'
import test from 'node:test'
import {Battle} from '../src/game/battle'
import {defaultPlan} from '../src/game/content'
import {deployTrial} from '../src/game/warTrial'
import {pack,unpackSolo} from '../src/game/wire'

function stage(mode:'mira'|'assembly'){
  const game=new Battle(40,1,{seed:351,growth:true,adventure:true,plans:[defaultPlan(),defaultPlan()]},true)
  deployTrial(game,mode)
  const b=game.basin!,j=b.journey!,c=j.chronicle,h=game.heroes[0]
  const step=(n:number)=>{for(let i=0;i<n;i++)game.advance()}
  const history=()=>unpackSolo(pack(game)).basin!.journey!.history!
  return {game,b,j,c,h,step,history}
}

test('Mira and the decisive rescue survive the rolling rumor list and the wire',()=>{
  const {h,c,step,history}=stage('mira')
  step(1140)
  const book=history().chapters!
  assert.deepEqual(book.map(a=>a.chapter),['lantern','medic','training','trophy','arrival'])
  assert.ok(book[2].heard>book[1].heard&&book[2].at<book[1].at)
  assert.match(book[0].en,/Sorrel.*Mira.*knight.*13\/81 HP.*Lantern Wolves/i)
  assert.match(book[0].zh,/米拉|Mira/)
  assert.match(book[0].zh,/骑士.*提灯狼骑/)
  for(let i=0;i<24;i++)c.tell(h,'Road news '+i,'见闻 '+i)
  const v=history()
  assert.equal(v.heard.length,18)
  assert.ok(!v.heard.some(a=>a.chapter))
  assert.deepEqual(v.chapters,book)
})

test('Only a known, friendly town can send a milestone directly to a distant ruler',()=>{
  const {b,j,c,h,step,history}=stage('assembly')
  const t=b.frontier!.towns[j.seat],p={x:25,y:25}
  Object.assign(h,{x:100,y:3600})
  step(12)
  assert.ok(b.survey[0].known(t)&&!b.survey[0].known(p))
  const other=b.frontier!.towns.find(a=>a.owner===1)!
  c.tell(p,'An unseen site','未知',{chapter:'trophy',town:t.id})
  c.tell(other,'At the rival court','敌方',{chapter:'visitor',town:other.id})
  c.tell(t,'Ordinary news','见闻')
  step(228)
  assert.ok(!history().chapters?.length)
  step(12)
  const [story,...rest]=history().chapters!
  assert.equal(story.source,'courier')
  assert.equal(story.chapter,'arrival')
  assert.match(story.en,/Mira/)
  assert.ok(story.heard-story.at>=240&&story.heard-story.at<252)
  assert.equal(rest.length,0)
  assert.ok(!history().heard.some(a=>a.en==='Ordinary news'))
  c.tell(h,'Another arrival','再次抵达',{chapter:'arrival',town:t.id})
  assert.equal(history().chapters?.length,1)
  assert.equal(history().chapters![0].en,story.en)
})
