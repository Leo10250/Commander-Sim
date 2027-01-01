import type { JourneyView } from '../game/journey'
import { say } from '../i18n'

// Use this captain's projected pledges. Both rulers' towns have owner 0
// in a split kingdom. Their councils meet immediately on the second flag.
export function coronationProgress(j:JourneyView) {
  const count=j.pledged.length, split=!!j.realms
  const stages=[
    {done:count>0,label:say('F · Claim your first town to become lord','F · 取得首城，成为领主')},
    ...(split?[]:[{done:j.opening?.result==='saved',label:say('Build and defend your first town','建设并守住首城')}]),
    {done:count>=2,label:say('Towns held ','控制城镇 ')+Math.min(2,count)+'/2'},
    ...(split?[]:[{done:!!j.envoy?.arrived,label:say('Envoy arrives','信使抵达')+
      (j.envoy&&!j.envoy.arrived?' '+Math.floor((j.founding?.progress??0)*100)+'%':'')}]),
    {done:j.founded,label:say('F · Swear in the capital square','F · 首都广场立誓建国')},
  ]
  const completed=stages.filter(s=>s.done).length
  return {stages,title:say('Road to the crown','加冕之路')+' · '+completed+'/'+stages.length}
}

export function coronationChecklist(j:JourneyView) {
  const {stages,title}=coronationProgress(j)
  const checks=stages.map(s=>'<i class="'+(s.done?'done':'pending')+'">'+(s.done?'✓ ':'○ ')+s.label+'</i>').join('')
  const benefit=say('No renown or deed requirement. Founding unlocks a royal building and refills your horn.',
    '无需声望或功绩。立国后获得专属建筑，号角充满。')
  return '<em class="crown-progress">'+title+'</em><em class="crown-checks">'+checks+'</em>'+benefit
}
