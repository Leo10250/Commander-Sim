// The whole fleet is painted on the same pixel grid, including moving parts.
// A single CPU sheet avoids thousands of tiny Canvas calls and antialiased
// seams between the lit face of a plate and its bevel.
const {abs,max,min,round}=Math

function ink(hex:string){
  const n=parseInt(hex.slice(1),16)
  // Native byte order, RGBA in the backing ImageData on either endianness.
  return new Uint32Array(new Uint8Array([n>>16,n>>8,n,255]).buffer)[0]
}

export const fleet={shade:'#372668',base:'#7043cf',rim:'#ae79ff',lamp:'#66ffde',trim:'#fc68b9'}
export const foundry={shade:'#73253b',base:'#cf4235',rim:'#ff8036',lamp:'#ffef89',trim:'#ffb642'}
export const royal={shade:'#1d3585',base:'#285cd8',rim:'#54afff',lamp:'#94ffff',trim:'#ffd058'}
export type Paint=typeof fleet

function enamel(p:Paint){
  return {shade:ink(p.shade),base:ink(p.base),rim:ink(p.rim),lamp:ink(p.lamp),trim:ink(p.trim)}
}
export type Enamel=ReturnType<typeof enamel>
export const paints=new Map([fleet,foundry,royal].map(p=>[p,enamel(p)]))
export const dark=ink('#120f2b'),deep=ink('#28234e'),iron=ink('#474372'),dusk=ink('#7473ae')
export const silver=ink('#afb4e5'),pearl=ink('#e4ebff'),snow=ink('#fffff4')
export const teal=ink('#087d95'),aqua=ink('#28edcf'),ice=ink('#a2fff3')
export const flame=ink('#ff583e'),sun=ink('#ffcc51')

export const width=192, height=168, anchor=148
export class Pixels {
  readonly image=new ImageData(width,height)
  private readonly data=new Uint32Array(this.image.data.buffer)
  private readonly left=new Int16Array(height)
  private readonly right=new Int16Array(height)
  private x=width/2
  private y=anchor
  private face=1

  clear(){this.data.fill(0)}

  // A mirrored mount still pivots about the same pixel as its parent.
  at(x:number,y:number,facing:number,draw:()=>void){
    const u=this.x,v=this.y,s=this.face
    this.x+=round(x)*s;this.y+=round(y);this.face*=facing
    draw()
    this.x=u;this.y=v;this.face=s
  }

  block(c:number,x:number,y:number,w=1,h=1){
    const start=this.x+this.face*round(x)-(this.face<0?w-1:0)
    let i=(this.y+round(y))*width+start
    for(let j=0;j<h;j++,i+=width)this.data.fill(c,i,i+w)
  }

  line(c:number,w:number,x:number,y:number,u:number,v:number){
    const dx=u-x,dy=v-y,n=max(1,round(max(abs(dx),abs(dy)))),r=w>>1
    for(let i=0;i<=n;i++)this.block(c,round(x+dx*i/n)-r,round(y+dy*i/n)-r,w,w)
  }

  oval(c:number,x:number,y:number,w:number,h=w){
    for(let i=-h;i<=h;i++){
      const d=round(w*Math.sqrt(1-(i/h)**2))
      this.block(c,x-d,y+i,d*2+1)
    }
  }

  // Each facet has one continuous span per row. Rasterize the edges first,
  // including horizontal endpoints so a sword tip can end in a single pixel.
  private span(c:number,edge:boolean,points:number[]){
    const left=this.left,right=this.right
    let x=this.x+round(points[points.length-2])*this.face,y=this.y+round(points[points.length-1])
    let top=y,bottom=y
    for(let j=1;j<points.length;j+=2){
      const v=this.y+round(points[j])
      top=min(top,v);bottom=max(bottom,v)
    }
    left.fill(width,top,bottom+1);right.fill(0,top,bottom+1)
    for(let j=0;j<points.length;j+=2){
      const u=this.x+round(points[j])*this.face,v=this.y+round(points[j+1])
      const n=max(1,abs(u-x),abs(v-y))
      for(let i=0;i<=n;i++){
        const row=y+round((v-y)*i/n),col=x+round((u-x)*i/n)
        left[row]=min(left[row],col);right[row]=max(right[row],col)
      }
      x=u;y=v
    }
    if(edge)for(let i=top;i<=bottom;i++){
      const lo=i*width+left[i]-1,hi=i*width+right[i]+2
      this.data.fill(dark,lo-width,hi-width)
      this.data.fill(dark,lo,hi)
      this.data.fill(dark,lo+width,hi+width)
    }
    for(let i=top;i<=bottom;i++)this.data.fill(c,i*width+left[i],i*width+right[i]+1)
  }

  facet(c:number,...points:number[]){this.span(c,false,points)}
  plate(c:number,...points:number[]){this.span(c,true,points)}

  // A rim catching the light above a recessed bearing.
  joint(x:number,y:number,r:number,light:number){
    this.oval(dark,x,y,r+1)
    this.oval(iron,x,y,r)
    this.oval(silver,x-1,y-1,r-1)
    this.oval(dark,x,y,r-1)
    this.oval(light,x,y,r-3)
    this.block(snow,x-1,y-1,2)
  }

  star(x:number,y:number,c:number,r:number){
    this.block(c,x-r,y,r*2+1);this.block(c,x,y-r,1,r*2+1)
    this.block(snow,x-1,y,3);this.block(snow,x,y-1,1,3)
  }

  crystal(x:number,y:number,w:number,h:number,p:Enamel){
    this.plate(p.shade,x,y-h,x+w,y+1,x,y+h,x-w,y)
    this.facet(p.rim,x,y-h,x+w,y,x,y+h-2,x-w,y)
    this.facet(p.lamp,x,y-h,x,y+h-3,x-w,y)
    this.facet(snow,x,y-h,x-1,y,x-w+1,y)
    this.facet(p.base,x+1,y+1,x+w,y,x,y+h-2)
  }
}
