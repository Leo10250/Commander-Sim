// Canvas maps share a frame even when the terrain comes from different renderers.
// Clip the painting, not the navigable world or the hit-test coordinates.
export function mapFrame(g:CanvasRenderingContext2D,w:number,h:number) {
  const edge=new Path2D()
  edge.roundRect(0,0,w,h,Math.min(12,w*.08))
  g.clip(edge)
  return edge
}

export function finishMap(g:CanvasRenderingContext2D,edge:Path2D) {
  g.strokeStyle='#ffffff30'
  g.lineWidth=2
  g.stroke(edge)
}
