import { FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";

const MODEL = "/models/pose_landmarker_lite.task";

export async function createPoseLandmarker(): Promise<PoseLandmarker> {
  const vision = await FilesetResolver.forVisionTasks("/wasm");
  const options = (delegate: "GPU" | "CPU") => ({
    baseOptions: { modelAssetPath: MODEL, delegate },
    runningMode: "VIDEO" as const,
    numPoses: 1,
    minPoseDetectionConfidence: 0.5,
    minPosePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
  });
  try {
    return await PoseLandmarker.createFromOptions(vision, options("GPU"));
  } catch {
    console.warn("GPU delegate unavailable, falling back to CPU");
    return await PoseLandmarker.createFromOptions(vision, options("CPU"));
  }
}