import { clamp } from '../game/model'

// Both layers draw onto the same screen. Reserve the head and the nameplate
// before placing a nearby town's ownership text, including at camera edges.
export function citadelLayout(x:number,y:number,z:number,heroX:number,w:number,h:number) {
  const radius=116*z, top=y-245*z, width=254, height=49
  const center=clamp(x,width/2+6,w-width/2-6)
  const above=top-height>=184
  const right=x+radius+width+16<=w,left=x-radius-width-16>=0
  const side=above?0:right&&(!left||x>=heroX)?1:left?-1:0
  const cx=side?x+side*(radius+width/2+10):center
  const cy=above?top-height/2:side?clamp(y-110*z,210,h-145):y+height/2+24
  return {x,y,top,radius,cx,cy,width,height}
}

export function townLabelX(city:ReturnType<typeof citadelLayout>,x:number,y:number,half:number,w:number){
  const overlap=y>city.top-44 && y<city.y+30
  const plate=Math.abs(y+14-city.cy)<city.height/2+30
  const edge=half+8
  if(!overlap&&!plate)return x
  const left=Math.min(overlap?city.x-city.radius:Infinity,plate?city.cx-city.width/2:Infinity)-edge
  const right=Math.max(overlap?city.x+city.radius:-Infinity,plate?city.cx+city.width/2:-Infinity)+edge
  if(x<=left||x>=right)return x
  return clamp(left>=edge&&(right>w-edge||x-left<=right-x)?left:right,edge,w-edge)
}
