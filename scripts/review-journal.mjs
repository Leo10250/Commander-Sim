import {readFileSync} from 'node:fs'

const time=t=>Number.isFinite(t)&&t>=0?Math.floor(t/3600)+':'+String(Math.floor(t/60)%60).padStart(2,'0'):'—'
const reasons={cooldown:'重整中',occupied:'指挥位占用',alarm:'本土警报',exposed:'主营暴露',operation:'其他行动',
  kingDown:'统帅倒下',exercise:'演练条件',era:'时代',season:'战争季未到',night:'夜间',moon:'血月',
  capital:'主营停产',food:'粮食',ranks:'可调兵力',reserve:'预备队',otherFront:'其他战线',noTarget:'没有合适目标'}
const stages={muster:'集结',march:'出发',battle:'抵近',repelled:'击退',captured:'夺城',withdraw:'撤退'}
const views={shared:'共治房主',solo:'单人',host:'分国房主',guest:'客人所见',view:'本机所见'}
function review(file){
  const r=JSON.parse(readFileSync(file,'utf8').replace(/^\uFEFF/,''))
  if(r?.format!=='commander-sim-journal-v1'||!Array.isArray(r.journal))throw Error('需要游戏导出的战役日志')
  const d=r.diagnostics,w=d?.current?.world,now=d?.current?.tick??r.tick
  console.log('\n版本',r.build,'· 种子',r.worldSeed,'·',views[d?.scope]??r.mode,'· 导出',time(now))
  const peace=w?.peaceAt??r.company?.peaceAt
  if(Number.isFinite(peace))console.log('敌国主营陷落',time(peace),'· 战后已过',time(now-peace))
  if(d?.version!==1){
    console.log('旧版仅保留最近',r.journal.length,'条，最早',time(r.journal[0]?.tick),'· 无法推断此前的敌军行动')
    return
  }
  console.log('记录范围',time(d.startTick),'至',time(now),'· 采样间隔',time(d.intervalTicks),
    d.startTick>0?'· 此前没有连续记录':'')
  if(Object.values(d.dropped).some(Boolean))console.log('已替换的明细',d.dropped,'· 以下明细可能不全')
  if(w){
    console.log('地图',w.width+' × '+w.height,'· 敌军现有 / 峰值',w.army,'/',w.peakArmy,'· 敌城',w.rivalTowns,
      '· 外商 / 可劫商队',w.foreign,'/',w.raidable)
    const drafts=d.events.filter(e=>e.kind==='draft')
    const sum=k=>drafts.reduce((n,e)=>n+e[k],0)
    console.log('保留征兵批次',drafts.length,'· 计划 / 实征',sum('planned'),'/',sum('count'))
    const blocked=Object.entries(d.blocked).sort((a,b)=>b[1]-a[1])
    if(blocked.length)console.log('动员首个未满足条件（次数）',blocked.map(([k,n])=>reasons[k]+' '+n).join('，'))
    for(const e of d.events.filter(e=>e.kind==='invasion'))
      console.log(time(e.tick),'敌军',stages[e.state],e.count,'人 · 城镇',e.town)
  }else console.log('本机视角没有全局敌军统计')
  for(const p of d.current.players){
    console.log(p.seat+'P · 在册',p.troops,'· 可增召',p.available??'—','· 驻守',p.stationed??'—','· 行军',p.marching??'—')
    if(w){
      console.log('  主世界存活采样',p.seconds,'秒 · 敌军在附近',p.rivalSeconds,'秒 · 首次接近',time(p.firstRival),
        '· 可劫商队在附近',p.nearRaidSeconds,'秒')
      if(p.wolfHuntSeconds!==undefined)console.log('  480 范围内出现巡猎狼群',p.wolfHuntSeconds,'秒 · 巡猎飞龙',p.drakeHuntSeconds,'秒')
      console.log('  首次记录交手',time(p.firstContact),'· 最长未记录交手',time(p.longestQuiet),
        '· 名册进 / 出',p.rosterIn,'/',p.rosterOut)
      console.log('  山隘关键目标伤害 · 英雄 / 士兵',p.personalDamage,'/',p.troopDamage)
    }
  }
  if(r.liveReports)console.log('本机实况战报出现',r.liveReports.openings,'次 · 从',time(r.liveReports.startTick),'开始观察')
  for(const e of d.milestones.filter(e=>['founded','victory','pass','immortal','company','scene'].includes(e.kind)))
    console.log(time(e.tick),e.seat+'P',e.kind,e.region??'',e.state??'',e.passArmy??'')
}
const files=process.argv.slice(2)
if(!files.length){console.error('用法  node scripts/review-journal.mjs 第一局.json [第二局.json]');process.exitCode=1}
for(const file of files)try{review(file)}catch(error){console.error('无法读取',file,error.message);process.exitCode=1}
