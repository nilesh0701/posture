import { describe, expect, it } from "vitest";
import { checkFraming } from "./framing";
import { yawFromRatio, yawFromWorld } from "./orientation";

const pt = (x: number, y: number, z = 0, visibility = 1) => ({ x, y, z, visibility });
const blank = () => Array.from({ length: 33 }, () => pt(0.5, 0.5));

describe("yaw", () => {
  it("is 0 when the shoulders face the camera", () => {
    const w = blank();
    w[11] = pt(0.2, 0);
    w[12] = pt(-0.2, 0);
    expect(yawFromWorld(w)).toBeCloseTo(0);
  });
  it("is 90 when the shoulders point along the camera axis", () => {
    const w = blank();
    w[11] = pt(0, 0, 0.2);
    w[12] = pt(0, 0, -0.2);
    expect(yawFromWorld(w)).toBeCloseTo(90);
  });
  it("converts a width ratio to yaw", () => {
    expect(yawFromRatio(0.6, 0.6)).toBeCloseTo(0);
    expect(yawFromRatio(0.3, 0.6)).toBeCloseTo(60);
  });
});

describe("checkFraming", () => {
  it("accepts landmarks inside the frame", () => {
    expect(checkFraming(blank(), [23, 25, 27]).ok).toBe(true);
  });
  it("rejects a landmark at the frame edge", () => {
    const lm = blank();
    lm[27] = pt(0.5, 0.99);
    expect(checkFraming(lm, [23, 25, 27]).ok).toBe(false);
  });
  it("rejects low visibility", () => {
    const lm = blank();
    lm[25] = pt(0.5, 0.5, 0, 0.2);
    expect(checkFraming(lm, [23, 25, 27]).ok).toBe(false);
  });
});