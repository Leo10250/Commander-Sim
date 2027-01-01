import { TILT, type Frame } from '../game/model'
import { blockadeTicks, type RoadVigil } from '../game/roadVigil'
import { say, t } from '../i18n'
import { canvas, oval, random, rect } from './art'
import { miniFigure, sprite } from './basinArt'
import type { FieldAction } from './fieldActions'
import { townName } from './frontierText'
import { icon } from './icons'
import { bannerDeed } from './legionBook'
import { drawMountainCart } from './mountainTradeArt'
import { vigilBadge, vigilSeal } from './roadVigilArt'
import { distance, road } from './trails'

const raiders=(v:RoadVigil)=>v.foes+say(v.foes===1?' raider':' raiders',' 名劫掠者')
const roadName=()=>say('Frosthaven road','霜港商路')
const blockade=(v:RoadVigil)=>say('Blockade in ','距商路封锁 ')+Math.ceil((blockadeTicks-v.occupied)/60)+say('s',' 秒')

export function veteranOffer(f:Frame,v:RoadVigil):FieldAction{
  const team=f.basin!.teams[0]
  return {id:'veteran',label:v.fallen?say('Choose a defense','选择防御方案'):v.name+say(' asks for command',' 请命出战'),
    art:miniFigure(v.kind,0,false,team.era,false,undefined,0,team),
    detail:(v.occupied?blockade(v):roadName())+' · '+raiders(v),
    message:{type:'pass',round:f.round,order:'council'}}
}

export function veteranPrompt(offer:FieldAction){
  return '<kbd>F</kbd>'+offer.art+'<span>'+offer.label+'<small>'+offer.detail+'</small></span>'+vigilSeal
}

// Follow the same bridge as the map. The bearing points to the next
// crossing and the distance covers the whole ride.
function bearing(f:Frame,v:RoadVigil){
  const h=f.heroes[0],b=f.basin!,path=road(h,v,b.freeze,b.journey?.walking?.breaches)
  const d=distance(path)
  if(d<12)return say('Here','已抵达')
  const to=path[1],a=Math.atan2((to.y-h.y)*TILT,to.x-h.x)
  return ['→','↘','↓','↙','←','↖','↑','↗'][(Math.round(4*a/Math.PI)+8)%8]+' '+d
}

function statusTitle(v:RoadVigil){
  if(v.keeper)return v.name+say(' · Keeper of the Pass',' · 守隘者')
  if(v.fallen&&(v.sent||v.phase==='offer'))return v.name+say(' fell',' 阵亡')
  if(v.phase==='lost')return say('Trade halted','贸易中断')
  if(v.phase==='held'){
    if(v.sent&&v.tactic==='withdraw')return v.name+say(' withdrew',' 已撤退')
    if(v.sent&&v.assisted&&v.contact)return say('You fought alongside '+v.name,'你与 '+v.name+' 并肩作战')
    return say('The raiders retreated','劫掠者已撤退')
  }
  if(v.phase==='offer')return v.name+say(' awaits orders',' 等候命令')
  if(v.order==='lead')return say('You lead','你亲自带队')
  if(v.order==='stay')return say('No escort','未派护卫')
  return v.name+' · '+(v.tactic==='hold'?say('Holding','坚守'):v.tactic==='intercept'?say('Intercepting','拦截'):
    v.tactic==='withdraw'?say('Withdrawing','撤退'):say('Rallying','集结'))
}

export function veteranStatus(f:Frame,v:RoadVigil,nearby:boolean){
  if(v.cleared!==undefined||v.ended!==undefined&&f.tick-v.ended>=60*11)return ''
  const lost=v.phase==='lost',held=v.phase==='held'
  const head=lost?say('Frosthaven cut off','霜港商路受阻'):held?say('Frosthaven road held','守住了霜港商路'):
    v.occupied?blockade(v):roadName()
  const count=v.left+'/'+v.sent
  const detail=v.phase==='offer'?(nearby?say('F · Nearby','F · 附近'):f.basin!.teams[0].focus?
    say('View plan','查看计划'):say('F · Council','F · 军议')):
    v.sent?count+(held||lost?say(' survived',' 人幸存'):say(' troops',' 人')):
    lost?say('Clear the road','清理商路'):held?say('Trade can resume','商路已畅通'):
    v.order==='stay'?say('Trade at risk','商路告急'):say('Defend the wagon','保卫商车')
  const end=held?(v.keeper?say(' · '+v.startFoes+' raiders repelled',' · 击退 '+v.startFoes+' 名敌兵'):
    v.sent?say(' · Wagon safe',' · 商车安全了'):''):' · <b>'+raiders(v)+'</b>'
  return '<span class="vigil-head">'+vigilSeal+head+(held?'':'<b>'+bearing(f,v)+'</b>')+'</span>'+
    '<strong>'+statusTitle(v)+'</strong><small>'+detail+end+'</small>'
}

// A moment on the pass, with the soldier in their own colors above
// the actual wagon and passenger. Only painted when the council opens.
function scene(f:Frame,v:RoadVigil){
  const b=f.basin!,team=b.teams[0],cart=b.journey!.pass!.road
  const g=canvas(144,80),rand=random(73)
  const sky=g.createLinearGradient(0,0,0,54)
  sky.addColorStop(0,'#273b74')
  sky.addColorStop(.56,'#cd8299')
  sky.addColorStop(1,'#ffd58a')
  g.fillStyle=sky
  g.fillRect(0,0,144,80)
  for(let i=0;i<34;i++)rect(g,'#ffede69c',144*rand(),23*rand(),i%5?1:10,1)
  oval(g,'#ffc17355',106,23,19,19)
  oval(g,'#fff2ba',106,23,12,12)
  for(let x=0;x<144;x++){
    const y=26+Math.min(Math.abs(x-33),Math.abs(x-84),Math.abs(x-137))*.82+rand()*3
    rect(g,'#695584',x,y,1,40)
    if(y<35+rand()*6)rect(g,'#ffdcbd',x,y,1,3+rand()*6)
    rect(g,'#344270',x,44+Math.sin(x*.09)*6+rand()*3,1,23)
  }
  rect(g,'#8896bd',0,59,144,21)
  rect(g,'#f1c3ac',0,61,144,3)
  if(cart){
    g.save()
    g.translate(86,61)
    g.scale(.78,.78)
    drawMountainCart(g,cart,0,0,true)
    g.restore()
  }
  oval(g,'#151e38',38,81,84,15)
  oval(g,'#526894',31,70,37,4)
  rect(g,'#151e38',13,8,3,61)
  g.drawImage(vigilBadge(),5,9)
  g.translate(45,69)
  g.scale(2,2)
  sprite(g,v.kind,0,'idle',false,false,team.era,team)
  return '<img alt="" src="'+g.canvas.toDataURL()+'">'
}

function history(f:Frame,v:RoadVigil){
  if(v.deed==='pass')return say('Fought beside you at the Frozen Citadel','曾与你并肩攻打冰封要塞')+
    (v.kills?' · '+v.kills+say(v.kills===1?' kill':' kills',' 击杀'):'')
  const flag=f.basin!.journey?.standard
  if(flag?.name!==v.name)return say('Carried your banner in battle','曾在战场上为你举旗')
  const last=flag.previous.at(-1)
  return last?say('Took up '+last+'’s banner','接过了 '+last+' 的军旗'):
    v.name+' '+bannerDeed(flag.cause)+say(' and raised your banner.','，举起了你的军旗。')
}

function unavailable(v:RoadVigil){
  if(v.fallen)return v.name+say(' has fallen.',' 已阵亡。')
  if(v.reason==='busy')return say('Unavailable while wounded or on another assignment.','负伤或另有任务，暂时无法领队。')
  if(v.reason==='squad')return say('Recall a squad to free a command slot.','请召回一支分队，腾出指挥名额。')
  if(v.reason==='few')return say('Need 6 available soldiers · '+v.available+' ready','需 6 名可用士兵 · 已有 '+v.available+' 人')
}

export function veteranCouncil(f:Frame,v:RoadVigil){
  const town=townName(f.basin!.frontier!.towns[v.town])
  const choice=(id:string,key:string,label:string,detail:string,art:string,disabled=false)=>
    '<button class="ui-button" data-pass="'+id+'"'+(disabled?' disabled':'')+'>'+art+'<span><b>'+label+'</b><small>'+detail+'</small></span><kbd class="ui-key">'+key+'</kbd></button>'
  const route=f.basin!.journey!.pass!.road
  const quote=v.fallen?say('The banner has fallen. The wagon needs a defender.','军旗已倒。商车还需要人保护。'):
    v.deed==='pass'&&route?.guest&&route.settled!==undefined?
      say('“I mapped the road that brought '+route.guest+' here. Let me keep it open.”','“'+route.guest+' 就是沿着我探出的路来的。让我去守住它。”'):
    v.deed==='pass'?say('“I mapped that road after the siege. I can stop them at the bend.”','“攻城后是我探的路。我能在转弯处拦住他们。”'):
    say('“The others know my banner. Give the word and they’ll follow me.”','“将士们认得我的旗。只等你下令，我就带他们出发。”')
  return '<section class="veteran-council ui-sheet" role="dialog" aria-modal="true" aria-labelledby="veteran-name">'+
    '<header>'+scene(f,v)+'<div><em>'+roadName()+' · '+town+'</em><h2 id="veteran-name">'+v.name+' · '+t(v.kind)+'</h2>'+
    '<small>'+history(f,v)+'</small><p>'+quote+'</p></div></header>'+
    '<p class="vigil-threat">'+icon('solo')+(v.occupied?blockade(v)+' · ':'')+say(v.foes+' rival soldiers threaten the wagon to '+town+'.',
      v.foes+' 名敌兵正威胁着前往'+town+'的商车。')+'</p>'+
    '<div class="pass-options">'+
    choice('delegate','1',say('Give '+v.name+' command','交给 '+v.name+' 指挥'),
      unavailable(v)??say('Send '+v.available+' soldiers, including '+v.name+'. Only survivors return to duty.',
        '派出包括 '+v.name+' 在内的 '+v.available+' 名士兵。幸存者将返回原岗位。'),vigilSeal,!!v.reason)+
    choice('lead','2',say('Ride there myself','亲自驰援')+'　'+bearing(f,v),
      say('Lead your current force. No separate patrol sets out.','率领身边的部队出发，不另派巡逻队。'),icon('charge'))+
    choice('stay','3',say('Keep the army here','按兵不动'),
      say('Risk a blockade. The wagon waits until the road is clear.','商路可能受阻。道路恢复畅通前，商车会停运。'),icon('hold'))+
    '</div><footer><button class="ui-button" data-pass="cancel">'+say('Later','稍后决定')+'<kbd class="ui-key">Esc</kbd></button><small>'+
    say('Paused · The raiders keep moving when you leave.','已暂停 · 离开后敌军将继续前进。')+'</small></footer></section>'
}
