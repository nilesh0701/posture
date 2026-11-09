import { useCallback, useEffect, useRef, useState } from "react";
import { DrawingUtils, PoseLandmarker } from "@mediapipe/tasks-vision";
import { createPoseLandmarker } from "../lib/pose";

type Status = "idle" | "loading" | "running" | "error";

function friendlyError(e: unknown): string {
  if (e instanceof DOMException) {
    if (e.name === "NotAllowedError")
      return "Camera permission was denied. Allow camera access in the address bar and try again.";
    if (e.name === "NotFoundError") return "No camera found.";
    if (e.name === "NotReadableError") return "The camera is being used by another app.";
  }
  return e instanceof Error ? e.message : "Something went wrong.";
}

export default function PoseCamera() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const handleRef = useRef<number | null>(null);
  const runningRef = useRef(false);
  const lastTsRef = useRef(0);
  const statsRef = useRef({ frames: 0, detectMs: 0, since: 0 });

  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [aspect, setAspect] = useState(16 / 9);
  const [stats, setStats] = useState({ fps: 0, detectMs: 0 });

  const stop = useCallback(() => {
    runningRef.current = false;
    const video = videoRef.current;
    if (video && handleRef.current !== null) {
      video.cancelVideoFrameCallback(handleRef.current);
    }
    handleRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (video) video.srcObject = null;
    setStatus("idle");
  }, []);

  useEffect(() => {
    return () => {
      stop();
      landmarkerRef.current?.close();
      landmarkerRef.current = null;
    };
  }, [stop]);

  const start = async () => {
    setStatus("loading");
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;

      const video = videoRef.current!;
      const canvas = canvasRef.current!;
      video.srcObject = stream;
      await video.play();
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      setAspect(video.videoWidth / video.videoHeight);

      landmarkerRef.current ??= await createPoseLandmarker();
      const landmarker = landmarkerRef.current;
      const ctx = canvas.getContext("2d")!;
      const drawing = new DrawingUtils(ctx);

      runningRef.current = true;
      lastTsRef.current = 0;
      statsRef.current = { frames: 0, detectMs: 0, since: performance.now() };
      setStatus("running");

      const loop: VideoFrameRequestCallback = (now) => {
        if (!runningRef.current) return;
        if (now > lastTsRef.current) {
          lastTsRef.current = now;
          const t0 = performance.now();
          const result = landmarker.detectForVideo(video, now);
          const t1 = performance.now();

          ctx.clearRect(0, 0, canvas.width, canvas.height);
          for (const landmarks of result.landmarks) {
            drawing.drawConnectors(landmarks, PoseLandmarker.POSE_CONNECTIONS, {
              color: "#00e676",
              lineWidth: 3,
            });
            drawing.drawLandmarks(landmarks, { color: "#ff1744", radius: 3 });
          }

          const s = statsRef.current;
          s.frames += 1;
          s.detectMs += t1 - t0;
          if (t1 - s.since >= 1000) {
            setStats({
              fps: Math.round((s.frames * 1000) / (t1 - s.since)),
              detectMs: Math.round((s.detectMs / s.frames) * 10) / 10,
            });
            statsRef.current = { frames: 0, detectMs: 0, since: t1 };
          }
        }
        handleRef.current = video.requestVideoFrameCallback(loop);
      };
      handleRef.current = video.requestVideoFrameCallback(loop);
    } catch (e) {
      stop();
      setStatus("error");
      setError(friendlyError(e));
    }
  };

  return (
    <div className="pose-camera">
      <div className="stage" style={{ aspectRatio: aspect }}>
        <video ref={videoRef} playsInline muted />
        <canvas ref={canvasRef} />
      </div>
      <div className="controls">
        {status === "running" ? (
          <button onClick={stop}>Stop</button>
        ) : (
          <button onClick={start} disabled={status === "loading"}>
            {status === "loading" ? "Loading…" : "Start camera"}
          </button>
        )}
        {status === "running" && (
          <span>
            {stats.fps} FPS · detect {stats.detectMs} ms
          </span>
        )}
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  );
}