import { say } from '../i18n'
import { dayNumber } from '../game/campaignTime'
import type { HomeDuty, HomeLetter } from '../game/passLetters'
import type { MountainPass } from '../game/mountainPass'
import type { Frame } from '../game/model'
import { townName } from './frontierText'
import { letterArt } from './letterArt'

export const envelope='<svg aria-hidden="true" viewBox="0 0 24 18" shape-rendering="crispEdges"><path fill="#3a1d32" d="M0 0h24v18H0z"/><path fill="#efad5a" d="M1 1h22v15H1z"/><path fill="#fff1ad" d="M1 1h22v3h-3v2h-3v2h-3v2h-4V8H7V6H4V4H1z"/><path fill="#ffda82" d="M2 15v-2h3v-2h3V9h8v2h3v2h3v2z"/><path fill="#942e40" d="M9 7h6v7H9zM8 8h8v5H8z"/><path fill="#ff5240" d="M9 8h6v4H9z"/><path fill="#ffce64" d="M10 8h2v2h-2z"/></svg>'
const town=(f:Frame,l:HomeDuty)=>townName(f.basin!.frontier!.towns[l.town])
const role=(l:HomeDuty)=>l.role==='captain'?say('Captain','队长'):l.role==='successor'?say('Successor','传人'):say('Resident','居民')
const subject=(l:HomeLetter)=>l.scene==='watch'?
  (l.win?say('We held the gate','我们守住了城门'):say('They broke the barricade','路障被冲破了')):
  (l.win?say('A bed for everyone','人人都有了床铺'):say('We ran out of beds','床铺用完了'))

export function homeAction(d:HomeDuty){
  if(d.scene==='refuge')return d.name+say(' is making room for travelers',' 正在安置旅人')
  return d.name+(d.gift==='volley'?say(' is setting an ambush',' 正在布置埋伏'):
    d.gift==='storm'?say(' is calling down lightning',' 正在召唤闪电'):
    d.role==='resident'?say(' is moving families to cover',' 正在疏散居民'):say(' is barricading the road',' 正在封锁道路'))
}

export function onDuty(f:Frame,s:MountainPass){
  const d=s.duty
  if(!d)return ''
  const action=d.scene==='watch'?say('Seven riders are chasing six travelers.','七名骑兵正追赶六名旅人。'):
    say(s.letters![0].people+' people need shelter.','有 '+s.letters![0].people+' 人需要住处。')
  return '<div class="pass-duty"><b>'+town(f,d)+' · '+homeAction(d)+say('.','。')+'</b> '+action+'</div>'
}

function message(f:Frame,s:MountainPass,l:HomeLetter){
  if(l.scene==='watch'){
    if(!l.win)return l.guards?
      say('Seven riders came down the pass. I pulled the watch back and hid three travelers in the mill. The rest took the ridge. We lost the carts, but the town is ours.',
        '七名骑兵从山上冲了下来。我撤回守军，把三名旅人藏进磨坊。其他人改走了山脊。货车丢了，城还在。'):
      say('There was no watch to ring the bell. I hid three travelers in the mill while seven riders emptied the carts. The others took the ridge. We still have the town.',
        '守军都走了，没人敲警钟。七名骑兵洗劫了货车，我把三名旅人藏进磨坊。其他人绕上山脊。城还在我们手里。')
    const tactic=l.gift==='volley'?say('I let all seven riders into the lane before I called the volley.','七名骑兵全进了窄巷，我才下令齐射。'):
      l.gift==='storm'?say('I struck the road ahead of the seven riders. Their horses bolted.','七名骑兵冲来，我让闪电劈在马前。马群四散而逃。'):
      say('I tipped a cart across the lane. The watch turned all seven riders back.','我推翻货车堵住窄巷，守军逼退了七名骑兵。')
    return tactic+say(' Six travelers got through. The smallest left a blue mitten on the gate. I sent it on with the others.',
      '六名旅人都过了关。最小的孩子把一只蓝手套落在门上，我托人捎过去了。')
  }
  const first=s.letters![0]
  const sent=first.town===l.town?say('They made it in from the gate. ','他们从城门那边过来了。'):
    say('They made it here from ','他们从')+town(f,first)+say('. ','赶来了。')
  const arrival=first.win?say('The blue mitten found its owner. She wouldn’t take it off, even to sleep.',
    '蓝手套找到主人了。那孩子连睡觉都不肯摘。'):
    say('All three kept looking back for the others.','三个人一直回头张望着其他人的身影。')
  const care=!l.win?say(' I gave up my bed. The last few went on down the valley to find shelter.','我让出了自己的床，还是有人得沿山谷继续找住处。'):
    l.pupil?say(' '+l.pupil+' had the beds ready before I could ask. We’ve taken them all in.','还没等我开口，'+l.pupil+' 就铺好了床。我们收留了所有人。'):
    l.gift==='oath'?say(' I moved my desk outside and put cots by the fire. They’ve asked to stay.','我把书桌搬到屋外，在炉边摆上小床。他们想留下来。'):
    say(' We moved the tables and brought out every blanket. They’re staying with us.','我们搬开桌子，拿出所有毯子。他们决定留下来。')
  return sent+arrival+care
}

function result(l:HomeLetter){
  if(l.scene==='refuge')return '+'+l.people+say(' residents',' 人口')+' · '+(l.win?say('Travelers settled','旅人安家'):say('Shelter full','住处已满'))
  const count=l.guards+say(' defenders',' 名守军')
  return l.win?count+say(' · +2 merit each',' · 各获 2 功勋'):
    count+(l.loss?' · −'+l.loss+say(' prosperity',' 繁荣度'):say(' · Carts lost',' · 货车被劫'))
}

export function mail(f:Frame,s:MountainPass){
  if(s.reading===undefined)return ''
  const letters=s.letters!,l=letters[s.reading]
  const tabs=letters.length>1?'<nav>'+letters.map((q,i)=>
    '<button data-pass="letter/'+i+'" aria-pressed="'+(i===s.reading)+'">'+envelope+
    '<span>'+q.name+' · '+town(f,q)+(q.read?'':say(' · New',' · 新'))+'</span><kbd>'+(i+1)+'</kbd></button>').join('')+'</nav>':''
  const when=say('Day ','第 ')+dayNumber(l.at)+say('',' 天')
  const evidence=l.scene==='watch'?(l.win?
    say('The sentries still call the bend in the road “Mitten Lane.”','哨兵至今还管这段弯路叫“手套巷”。'):
    say('The broken cart wheels have been nailed across the gap in the fence.','破损的车轮被钉在围墙的缺口上。')):
    s.letters![0].win?say('A pair of tiny blue mittens hangs outside the tent.','帐篷外挂着一双小小的蓝手套。'):
      say('The travelers still keep a lamp burning for those who took the ridge.','旅人们仍为走山脊的同伴留着一盏灯。')
  return '<div class="pass-mail">'+tabs+'<article><div class="pass-print">'+letterArt(l.scene,l.win)+
    '<div><strong>'+l.name+'</strong><span>'+role(l)+' · '+town(f,l)+' · '+when+'</span></div></div>'+
    '<div class="pass-page"><h3>'+subject(l)+'</h3><p>'+message(f,s,l)+'</p><strong>'+result(l)+'</strong></div></article></div>'+
    (s.panel==='archive'?'<p>'+town(f,l)+' · '+evidence+'</p>':'')
}

export function returnMail(f:Frame,s:MountainPass){
  if(!s.letters?.length)return ''
  const unread=s.letters.findIndex(q=>!q.read)
  const lines=s.letters.map(q=>'<span><b>'+q.name+' · '+town(f,q)+'</b>　'+
    (q.scene==='watch'?(q.win?say('Gate held','守住城门'):say('Gate breached','路障失守'))+' · ':'')+result(q)+'</span>').join('')
  return '<button class="pass-archive" data-pass="letter/'+Math.max(0,unread)+'">'+envelope+'<span>'+lines+
    '<small>'+say('Read letters here or press F by the envelope signs in town.','在此读信，也可在城里的信封路牌旁按 F。')+'</small></span><kbd>L</kbd></button>'
}
