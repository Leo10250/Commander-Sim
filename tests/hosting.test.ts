import test from 'node:test'
import assert from 'node:assert/strict'
import { analyticsMode, campaignSite, supportLink } from '../src/hosting'

test('Only the published game and its beta opt into aggregate visits by default',()=>{
  const mode=(url:string,setting?:string)=>analyticsMode(new URL(url),setting)
  for (const suffix of ['', 'unknown-world/', 'progression-v1/?source=hidden#join=ABC234','two-player-coop/']) {
    const page='https://leo10250.github.io/Commander-Sim/'+suffix
    assert.equal(mode(page),'pages')
    assert.equal(mode(page,'1'),'pages')
    assert.equal(mode(page,'off'),undefined)
    assert.equal(mode(page,'0'),undefined)
  }
  assert.equal(mode('https://leo10250.github.io/unrelated/','1'),undefined)
  assert.equal(mode(campaignSite.betaOrigin),'vercel')
  assert.equal(mode(campaignSite.betaOrigin,'0'),undefined)
  for (const url of ['https://leo10250.github.io/','https://leo10250.github.io/Commander-Sim-Other/',
    'https://leo10250.github.io/Commander-Sim/../private','https://leo10250.github.io.example.com/Commander-Sim/',
    'https://leo10250.github.io:4040/Commander-Sim/','https://example.net/Commander-Sim/']) {
    assert.equal(mode(url),undefined)
  }
  assert.equal(mode('http://localhost:4314/','1'),undefined)
  assert.equal(mode('https://own.example/','1'),'vercel')
  const support=new URL(supportLink)
  assert.equal(support.origin,'https://buy.stripe.com')
  assert.equal(support.search+support.hash+support.username+support.password,'')
})
