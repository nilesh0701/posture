import type { NormalizedLandmark } from "@mediapipe/tasks-vision";

export type Framing = { ok: boolean; message: string };

/** Every landmark in `ids` must be visible and at least `margin` away from the frame edge. */
export function checkFraming(
  lm: NormalizedLandmark[],
  ids: readonly number[],
  margin = 0.03,
  minVisibility = 0.5,
): Framing {
  for (const i of ids) {
    const p = lm[i];
    if ((p.visibility ?? 0) < minVisibility)
      return { ok: false, message: "Can't see your legs clearly. Step back or add light." };
    if (p.x < margin || p.x > 1 - margin || p.y < margin || p.y > 1 - margin)
      return { ok: false, message: "Move back until your hips, knees and ankles are inside the frame." };
  }
  return { ok: true, message: "" };
}