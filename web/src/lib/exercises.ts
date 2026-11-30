export type Side = "left" | "right";
export type Triplet = readonly [number, number, number];

export type ExerciseConfig = {
  id: string;
  label: string;
  joints: Record<Side, Triplet>; // [proximal, vertex, distal] landmark indices
  restAngle: number; // standing angle (deg)
  targetAngle: number; // reach at or below this to count as deep enough
  hysteresis: number;
  minRepMs: number;
  maxRepMs: number;
  viewWindow: readonly [number, number]; // allowed camera yaw (deg): 0 = frontal, 90 = side-on
};

// MediaPipe indices: hip 23/24, knee 25/26, ankle 27/28.
// Initial values: tune them from a side view.
export const SQUAT: ExerciseConfig = {
  id: "squat",
  label: "Knee angle",
  joints: { left: [23, 25, 27], right: [24, 26, 28] },
  restAngle: 160,
  targetAngle: 110,
  hysteresis: 5,
  minRepMs: 800,
  maxRepMs: 10000,
  viewWindow: [50, 90],
};