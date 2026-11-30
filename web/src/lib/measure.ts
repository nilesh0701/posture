import type { NormalizedLandmark } from "@mediapipe/tasks-vision";
import type { ExerciseConfig, Side, Triplet } from "./exercises";
import { jointAngle } from "./geometry";

export type Measurement = { angle: number | null; visibility: number };

const meanVisibility = (lm: NormalizedLandmark[], ids: Triplet) =>
  ids.reduce((sum, i) => sum + (lm[i].visibility ?? 0), 0) / 3;

/** Use the leg the camera sees best; only switch sides if the other is clearly better. */
export function pickSide(lm: NormalizedLandmark[], cfg: ExerciseConfig, current: Side | null): Side {
  const l = meanVisibility(lm, cfg.joints.left);
  const r = meanVisibility(lm, cfg.joints.right);
  if (current === null) return l >= r ? "left" : "right";
  const cur = current === "left" ? l : r;
  const other = current === "left" ? r : l;
  if (other > cur + 0.15) return current === "left" ? "right" : "left";
  return current;
}

export function measure(
  lm: NormalizedLandmark[],
  cfg: ExerciseConfig,
  side: Side,
  width: number,
  height: number,
): Measurement {
  const ids = cfg.joints[side];
  const [a, b, c] = ids.map((i) => ({ x: lm[i].x * width, y: lm[i].y * height }));
  return { angle: jointAngle(a, b, c), visibility: meanVisibility(lm, ids) };
}