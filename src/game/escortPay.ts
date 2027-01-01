import { dist2, type Vec } from './model'

export const ESCORT_FEE=2
export const ESCORT_SHARE=75
export const PASS_MEETING_RADIUS=250
export type EscortProgress=Vec & {distance:number;guarded:number;beside?:boolean}

// Measure the wagon's movement on the home map. Waiting for the cart to
// leave or fighting beside a stationary wagon cannot inflate the share.
export function recordEscort(log:EscortProgress,cart:Vec,beside:boolean){
  const step=Math.sqrt(dist2(log,cart))
  log.distance+=step
  // At 200 units/s even the fastest cart covers at most 20 per sample.
  // A sudden relocation counts as missed ground even when both jump.
  if(log.beside&&beside&&step<=25)log.guarded+=step
  log.x=cart.x
  log.y=cart.y
  log.beside=beside
}
export function escortPercent(log?:EscortProgress){
  return log?.distance?Math.floor(log.guarded/log.distance*100+1e-8):0
}
