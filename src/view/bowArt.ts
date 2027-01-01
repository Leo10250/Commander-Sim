import { rect, stamp, type Brush, type Pose } from './art'

// All bows pivot at the centre of the riser, including when the string is
// drawn. Only the nock travels back. The arrow leaves on the release frame.
export const bowDraw = 5
export const brace = 7
export function bowPixels(g:Brush,pose:Pose,n:number,p:{k:string;h:string;m:string;d:string;w:string},ice=false){
  const pull=pose==='lift'?bowDraw:0
  for(let y=-n;y<=n;y++){
    const x=-Math.round(y*y*brace/(n*n))
    const string=-brace-Math.round((n-Math.abs(y))*pull/n)
    rect(g,p.k,string-1,y,2,1)
    rect(g,p.h,string,y,1,1)
    rect(g,p.k,x-2,y,5,1)
    rect(g,p.d,x-1,y,3,1)
    rect(g,p.m,x,y,2,1)
    rect(g,p.h,x+1,y,1,1)
  }
  if(ice)for(const dir of [-1,1]){
    g.save();g.scale(1,dir)
    stamp(g,['......k','....khk','..kkhwk','.kmhmdk','kmmdkk.','khkk...'],-brace,-n-1,p)
    g.restore()
  }
  if(pose==='cut'||pose==='follow')return
  rect(g,p.k,-brace-pull,-1,15,3)
  rect(g,p.h,-brace-pull,0,15,1)
  stamp(g,['kk...','khkk.','kwhmk','kmkk.','kk...'],6-pull,-2,p)
}
