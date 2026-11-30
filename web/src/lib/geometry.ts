export type Point = { x: number; y: number };

/** Angle at vertex b between a-b and c-b, in degrees (0-180). Points must be in pixel space. */
export function jointAngle(a: Point, b: Point, c: Point): number | null {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  if (Math.hypot(v1x, v1y) < 1e-6 || Math.hypot(v2x, v2y) < 1e-6) return null;
  let deg = Math.abs(Math.atan2(v2y, v2x) - Math.atan2(v1y, v1x)) * (180 / Math.PI);
  if (deg > 180) deg = 360 - deg;
  return deg;
}