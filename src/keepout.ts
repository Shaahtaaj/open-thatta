/** Where nothing is planted: the grounds of landmarks, the bus lanes and flyovers. All plain data, so the worker can have it. */
import type { World } from './world.ts'

export type Ring = [right: number, forward: number][]
export type Shape = { kind: 'campus'; edge: Ring } | { kind: 'box'; halfX: number; halfZ: number }
/** The grounds of a landmark: where they are, the way it faces as a direction one metre long, and their shape. */
export interface Plot { x: number; z: number; facing: [x: number, z: number]; shape: Shape }
/** Kept-clear lane points for each square of ground. */
export interface Lanes { x: Float64Array; z: Float64Array; near: Map<number, number[]> }

export function inside(ring: Ring, right: number, forward: number): boolean {
  let found = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i]
    const [bx, by] = ring[j]
    if (ay > forward !== by > forward && right < ((bx - ax) * (forward - ay)) / (by - ay) + ax) found = !found
  }
  return found
}

/** Whether a place, in metres right and forward, is in the grounds. */
export function covers(shape: Shape, right: number, forward: number): boolean {
  switch (shape.kind) {
    case 'campus':
      return inside(shape.edge, right, forward)
    case 'box':
      return Math.abs(right) < shape.halfX && Math.abs(forward) < shape.halfZ
  }
}

export function local({ x: px, z: pz, facing: [fx, fz] }: Plot, x: number, z: number): [right: number, forward: number] {
  const [dx, dz] = [x - px, z - pz]
  return [dz * fx - dx * fz, dx * fx + dz * fz]
}

export const within = (plots: Plot[], x: number, z: number) => plots.some((it) => covers(it.shape, ...local(it, x, z)))

export const square = (x: number, z: number) => Math.floor(x / 16) * 65536 + Math.floor(z / 16)

/** Whether a bus going by would pass over a point. */
export function passes({ x: lx, z: lz, near }: Lanes, x: number, z: number): boolean {
  for (const i of near.get(square(x, z)) ?? []) {
    const j = (i + 1) % lx.length
    const [dx, dz] = [lx[j] - lx[i], lz[j] - lz[i]]
    const t = Math.min(Math.max(((x - lx[i]) * dx + (z - lz[i]) * dz) / (dx * dx + dz * dz), 0), 1)
    if (Math.hypot(x - lx[i] - dx * t, z - lz[i] - dz * t) < 1.6) return true
  }
  return false
}

/** Whether to plant nothing at a place. */
export const keptClear = (world: World, plots: Plot[], lanes: Lanes) => (x: number, z: number) =>
  within(plots, x, z) || passes(lanes, x, z) || world.flyovers.some((it) => it.within(x, z, 0.5))
