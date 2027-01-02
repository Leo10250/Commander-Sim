import { TILT, clamp, type Frame, type Vec } from '../game/model'
import { escapeCue } from './attackCue'
import type { Brush } from './art'
import { dodgeLanding } from './dodgeLanding'

// Read the same strikes as the dodge clock, including melee and live fire.
// Keep the short release delay on the battle clock so freeze and ¼× agree.
export function prepareOnslaught(f:Frame,previous?:Frame){
  const state=f.basin?.onslaught
  if(!state)return
  const h=f.heroes[0],cue=escapeCue(f,0)
  const prev=previous?.round===f.round&&previous.heroes[0].life===h.life?
    previous.basin?.onslaught:undefined
  state.threats=cue?.threats??0
  state.lastOverlap=state.threats>=2?f.tick:prev?.lastOverlap
  state.focus=state.mode==='auto'&&state.lastOverlap!==undefined&&f.tick-state.lastOverlap<30
  // Keep the direction stable across comparisons, even when Full hides it.
  state.landing=undefined
  if(cue?.ready){
    const old=prev?.landing,from=previous?.heroes[0]
    const preferred=old&&from?{x:old.x-from.x,y:old.y-from.y}:undefined
    state.landing=dodgeLanding(f,0,preferred)
  }
}

export function focusStrength(f:Frame){
  const state=f.basin?.onslaught
  return state?.focus?clamp((30-f.tick+(state.lastOverlap??f.tick))/16,0,1):0
}

const boot=[
  '.....kkkkkkk...',
  '....kwwwwwwwk..',
  '....kogggggok..',
  'ww..kkwoookk...',
  'wmwwwkwggok....',
  '.mmwwkwggok....',
  '..wwmkwgggok...',
  '...mmkoggggwkk.',
  '.....kogggggwwk',
  '.....kgoooggggk',
  '.....kookoooook',
  '.....kkk.kkkkk.',
]
const tones:Record<string,string>={k:'#14132a',g:'#ffcc49',o:'#d76922',w:'#fffde0',m:'#64ffdf'}

// Show the actual end of one roll. The boot and matching chord are a
// movement suggestion, distinct from a shield or a permanent safe area.
export function landingMark(g:Brush,hero:Vec,end:Vec,scale:number,tick:number,quiet:boolean){
  const dx=end.x-hero.x,dy=end.y-hero.y
  const x=Math.round(dx*scale),y=Math.round(dy*TILT*scale)
  const length=Math.hypot(x,y)
  const pulse=quiet?1:Math.floor(tick/6)%3
  g.save()
  g.translate(x,y)
  // A dark stepped tile under the boot stays legible over a packed army.
  for(const [pad,color] of [[4,'#101529'],[2,'#fff7ae'],[0,'#113340']] as const){
    g.fillStyle=color
    for(let i=-7;i<=7;i++){
      const half=17-Math.max(0,Math.abs(i)-4)*2+pad
      g.fillRect(-half,2*i-1-pad,2*half,2+2*pad)
    }
  }
  for(let row=0;row<boot.length;row++)for(let col=0;col<boot[row].length;col++){
    const tone=tones[boot[row][col]]
    if(!tone)continue
    g.fillStyle=tone
    g.fillRect((dx<0?7-col:col-7)*2-1,row*2-12,2,2)
  }
  // Space the arrows between the captain and the boot, even at low zoom.
  g.rotate(Math.atan2(y,x))
  const count=length>98?3:length>79?2:length>60?1:0
  for(const pad of [2,0])for(let n=0;n<count;n++){
    const offset=-(31+12*n)+(pulse-1)*2
    g.fillStyle=pad?'#101529':n?'#ffcc49':'#ffffdd'
    for(let i=-3;i<=3;i++)g.fillRect(offset-Math.abs(i)*2-pad,2*i-1-pad,5+pad*2,2+pad*2)
  }
  g.restore()
  return [dy<0?'W':dy>0?'S':'',dx<0?'A':dx>0?'D':''].filter(Boolean).join(' + ')
}
