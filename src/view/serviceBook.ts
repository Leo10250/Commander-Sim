import { wardPower } from '../game/companionGifts'
import { meritTiers, seniority } from '../game/merit'
import type { Frame } from '../game/model'
import { specialists } from '../game/peopleRules'
import { pieces } from '../game/relics'
import type { ServiceRow } from '../game/soldierService'
import { say, t } from '../i18n'
import { townName } from './frontierText'
import { rankBenefit } from './merit'
import { occupation, service, title } from './peopleText'
import { itemName } from './treasureText'

export const serviceId = ([slot,serial]:ServiceRow) => slot+'/'+serial

export function serviceName(f:Frame,row:ServiceRow) {
  const [slot,serial]=row,b=f.basin!,j=b.journey!
  return b.frontier!.comrades?.[slot] ?? (j.standard?.captain===slot?j.standard.name:undefined) ??
    j.standard?.companies?.flatMap(c=>c.members).find(m=>m.slot===slot&&m.serial===serial)?.name ??
    j.banners?.posts.find(p=>p.watchOfficer?.slot===slot&&p.watchOfficer.serial===serial)?.watchOfficer?.name ??
    j.diaspora?.members.find(k=>k.soldier===slot&&k.serial===serial&&!k.side)?.officer ??
    j.relic?.officers.find(u=>u.serial===serial)?.name ??
    (j.relic && pieces(j.relic).find(r=>r.holder==='captain'&&r.serial===serial)?.name) ?? '№'+serial
}

// Find the same life, even when it changes troop type or returns from a
// posting. A replacement in the old slot must never inherit the marker.
export function watchedSoldier(f:Frame,id:string) {
  const row=f.basin?.journey?.service?.find(r=>serviceId(r)===id)
  if(!row)return
  const h=f.heroes[0],unit=h.slot===row[0]?h:f.armies[0][row[0]]
  return {row,name:serviceName(f,row),point:unit?.hp?unit:undefined}
}

export function serviceProfile(f:Frame,row:ServiceRow) {
  const [slot,serial,merit,leaders,rescues,stands,wins,escorts,tested]=row
  const b=f.basin!,j=b.journey!,v=b.frontier!,u=f.armies[0][slot]
  const companion=v.fellowship?.find(c=>c.index===slot)
  const flag=j.standard?.captain===slot?j.standard:undefined
  const gear=j.relic?pieces(j.relic).filter(r=>r.holder==='captain'&&r.serial===serial):[]
  const armed=gear.some(r=>r.id!=='phoenix')
  const officer=j.convoyOfficers?.find(c=>c.slot===slot&&c.serial===serial)
  const rank=seniority({merit})
  const step=rank===2?undefined:meritTiers[rank+1].merit
  const tier=rank===2?t('elite'):rank?t('veteran'):''
  const progress=(tier?tier+' · ':'')+t('merit')+' '+merit+(step?' / '+step+' → '+(rank?t('elite'):t('veteran')):'')
  const post=j.banners?.posts.find(p=>p.captainSlot===slot)
  const group=u.group?b.teams[0].squads[u.group-1]:undefined
  const achievements=[
    tested&&say('Fought under fire · Counts toward a company','受击迎战 · 已具备组团资历'),
    wins&&say('Victories '+wins,'共同获胜 '+wins+' 次'),
    leaders&&say('Commanders defeated '+leaders,'击败统帅 '+leaders+' 次'),
    rescues&&say('Rescues '+rescues,'救援 '+rescues+' 次'),
    stands&&say('Stands '+stands,'坚守 '+stands+' 次'),
    escorts&&say('Convoys led home '+escorts,'带队护航成功 '+escorts+' 次'),
    companion?.trained&&say('Trained '+companion.trained,'训练 '+companion.trained+' 人'),
  ].filter(Boolean).join(' · ')
  const lines:string[]=[]
  if(companion){
    const saved=v.rescue?.phase==='company'&&v.rescue.names.includes(companion.name)
    const gift=companion.gift==='oath'?say('Ward · ','治疗守护 · ')+wardPower(companion,true).hero+say(' HP',' 生命'):
      (companion.gift==='volley'?say('Volley','箭雨'):say('Chain lightning','连锁闪电'))+
      say(' · up to ',' · 最多 ')+(companion.rank?6:3)+say(' targets',' 人')
    lines.push((saved?say('Rescued guard','获救护卫'):say('Companion','同伴'))+' · '+gift)
    const earned=companion.earnedRank??companion.rank
    if(earned)lines.push(say('Field promotion · Stronger gift','战场晋升 · 能力已强化'))
    else if(!post)lines.push(say('Clear a camp together to strengthen this gift.','一起攻下营地可强化能力。'))
    if(companion.returned!==undefined&&!companion.down)lines.push(say('Returned after injury','伤愈归队'))
  }
  if(flag)lines.push(say('Standard bearer · ','旗手 · ')+flag.drills.length+say(' drills',' 项战法'))
  if(achievements)lines.push(achievements)
  if(rank)lines.push(rankBenefit(rank))
  if(gear.length)lines.push(say('Entrusted · ','受托装备 · ')+gear.map(r=>itemName(r.id)).join(' · '))
  if(post){
    const site=j.stewards?.find(p=>p.slot===slot&&p.town===post.town)
    const impact=[
      site?.defenses&&say('Defenses '+site.defenses,'守城 '+site.defenses+' 次'),
      site?.residents&&say('Residents +','居民 +')+site.residents,
      site?.prosperity&&say('Prosperity +','繁荣 +')+site.prosperity,
    ].filter(Boolean)
    lines.push([townName(v.towns[post.town])+say(' captain','队长'),...impact].join(' · '))
  }
  const eligible=companion||flag||armed&&rank===2
  if(companion?.down||u.recovering)lines.push(say('Recovering from wounds','正在养伤'))
  else if(group?.convoy&&group.captain===slot)
    lines.push(group.mission==='return'?say('Returning with the escort','护卫队归队中'):say('Leading a convoy escort','正在带队护航'))
  else if(officer)lines.push(say('Choose as escort when shipping · '+officer.count+' troops','运货时可选为护航队长 · '+officer.count+' 人'))
  else if(!post&&eligible)lines.push(j.seat<0?say('Claim a town to lead escorts.','取得城镇后可带队护航。'):
    say('Escort needs a free squad and nearby troops on Follow.','护航需要空闲小队和身边跟随的士兵。'))
  else if(!eligible)lines.push(rank===2?
    say('Stand nearby and lend a weapon with U to lead escorts.','靠近后按 U 托付武器，即可带队护航。'):
    say('Earn merit in battle. Lend an elite a weapon to lead escorts.','参战立功。升为精锐后可托付武器，带队护航。'))
  const posts=j.banners?.posts.filter(p=>p.town>=0&&
    (p.captainSlot===undefined||!j.partnerCompany?.includes(p.captainSlot)))??[]
  const appointment=companion&&(j.stewards||companion.rank===2)?
    post??posts.find(p=>!p.captain)??posts[0]:undefined
  if(companion&&!appointment&&!post)lines.push(j.seat<0?
    say('Claim a town to appoint a captain.','取得城镇后可任命队长。'):
    !j.stewards&&companion.rank<2?say('Only captains can hold posts.','晋升队长后可驻守。'):
    say('No post available.','暂无可任命的驻地。'))
  return {progress,merit,lines,appointment:appointment&&{
    town:appointment.town,slot:post?-1:slot,
    label:townName(v.towns[appointment.town])+' · '+say('Captain options','队长任命')
  }}
}

export function rescueStories(f:Frame) {
  const v=f.basin!.frontier!,j=f.basin!.journey!,m=j.heart?.mira
  const out:string[]=[]
  if(m?.rescued!==undefined){
    const stage=m.stage==='wagon'?say('On the refugee wagon to ','随难民车前往')+townName(v.towns[m.town]):
      m.stage==='away'?say('Away from town','已离开驻地'):
      townName(v.towns[m.town])+' · '+(
        j.memory?.successor===m.name?say('Runs the healing lodge','接管疗愈所'):
        m.stage==='medic'?say('Field medic','随队医师'):
        m.trained!==undefined?say('Trained in orchard medicine','已学会制药'):
        say('Learning medicine','学习制药')+' '+m.lessons+'/2')
    out.push(say('Mira','米拉')+' · '+stage)
  }
  const people=j.people
  if(people)for(const p of people.specialists){
    if(p.seat!==people.seat)continue
    const r=specialists[p.id]
    const role=title(r)+' '+r.name
    if(p.town===undefined){
      out.push(role+say(' · F to settle in a friendly town',' · 到己方城镇按 F 安置'))
      continue
    }
    const effect=p.service?service(r.craft,Math.round(p.service)):occupation(r.craft)
    const state=j.pledged.includes(p.town)?'':say(' · Work paused',' · 停工')
    out.push(role+' · '+townName(v.towns[p.town])+' · '+effect+state)
  }
  return out
}
