import type { Frame } from '../game/model'

// The council and world view share only the selected subject. Normal play
// always follows the ruler. A completed route falls back to its destination.
export const networkCamera:{town:number,trip?:number}={town:0}

// Leave the northern wall and incoming siege units visible above the schools.
export function schoolScale(f:Frame,town:number){
  return f.basin?.starAge?.forts?.towns.some(t=>t.id===town&&t.role!=='seat')?1.25:2
}
