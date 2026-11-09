import { cp, mkdir, writeFile, access } from "node:fs/promises";

const MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task";
const MODEL_PATH = "public/models/pose_landmarker_lite.task";

await mkdir("public/models", { recursive: true });
await cp("node_modules/@mediapipe/tasks-vision/wasm", "public/wasm", { recursive: true });

try {
  await access(MODEL_PATH);
  console.log("Pose model already present.");
} catch {
  const res = await fetch(MODEL_URL);
  if (!res.ok) throw new Error(`Model download failed: ${res.status}`);
  await writeFile(MODEL_PATH, Buffer.from(await res.arrayBuffer()));
  console.log("Pose model downloaded.");
}