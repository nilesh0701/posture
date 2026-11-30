import { useCallback, useEffect, useRef, useState } from "react";
import { DrawingUtils, PoseLandmarker } from "@mediapipe/tasks-vision";
import { createPoseLandmarker } from "../lib/pose";
import { SQUAT, type Side } from "../lib/exercises";
import { measure, pickSide } from "../lib/measure";
import { Ema } from "../lib/smoothing";
import { RepCounter } from "../lib/repCounter";
import { checkFraming } from "../lib/framing";
import { median, widthRatio, yawFromRatio, yawFromWorld } from "../lib/orientation";

type Status = "idle" | "loading" | "running" | "error";

// Skip face landmarks (0-10): we only need the body.
const BODY_CONNECTIONS = PoseLandmarker.POSE_CONNECTIONS.filter((c) => c.start > 10 && c.end > 10);
const fmt = (v: number | null) => (v === null ? "-" : String(Math.round(v)));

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
  const hudRef = useRef<HTMLPreElement>(null);
  const captionRef = useRef<HTMLParagraphElement>(null);
  const landmarkerRef = useRef<PoseLandmarker | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const handleRef = useRef<number | null>(null);
  const runningRef = useRef(false);
  const lastTsRef = useRef(0);
  const statsRef = useRef({ frames: 0, detectMs: 0, since: 0 });
  const calibRef = useRef<number[] | null>(null); // collecting width ratios while facing the camera
  const refRatioRef = useRef<number | null>(null); // reference ratio for the ratio-based yaw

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

      // Per-session state lives in this closure, not in React state.
      const counter = new RepCounter(SQUAT);
      const ema = new Ema();
      let currentSide: Side | null = null;
      let notice = { text: "", until: 0 };
      calibRef.current = null;
      refRatioRef.current = null;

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
          const lm = result.landmarks[0];
          let angleText = "-";
          let yawText = "-";
          let viewText = "-";
          let condition = "";

          if (lm) {
            drawing.drawConnectors(lm, BODY_CONNECTIONS, { color: "#00e676", lineWidth: 4 });
            drawing.drawLandmarks(lm.slice(11), { color: "#ff1744", radius: 4 });

            const side = pickSide(lm, SQUAT, currentSide);
            if (side !== currentSide) ema.reset();
            currentSide = side;

            const w = video.videoWidth;
            const h = video.videoHeight;
            const framing = checkFraming(lm, [...SQUAT.joints[side], 11, 12, 23, 24]);

            // Two ways to estimate the viewing angle (we compare them in the Day 5 experiment).
            const world = result.worldLandmarks[0];
            const yawWorld = world ? yawFromWorld(world) : null;
            const ratio = widthRatio(lm, w, h);
            if (calibRef.current && ratio !== null) {
              calibRef.current.push(ratio);
              notice = { text: "Calibrating... face the camera", until: now + 600 };
              if (calibRef.current.length >= 30) {
                refRatioRef.current = median(calibRef.current);
                calibRef.current = null;
                notice = { text: "Calibrated", until: now + 1500 };
              }
            }
            const yawRatio =
              refRatioRef.current !== null && ratio !== null
                ? yawFromRatio(ratio, refRatioRef.current)
                : null;
            yawText = `${fmt(yawWorld)}° world / ${fmt(yawRatio)}° ratio`;

            // Gating uses the world yaw. Switch to yawRatio if the experiment shows it is better.
            const viewOk =
              yawWorld !== null && yawWorld >= SQUAT.viewWindow[0] && yawWorld <= SQUAT.viewWindow[1];
            viewText = !framing.ok ? "fix framing" : viewOk ? "OK" : "turn sideways";

            const m = measure(lm, SQUAT, side, w, h);
            if (m.angle !== null) {
              const smooth = ema.update(m.angle);
              angleText = `${Math.round(smooth)}° (${side})`;
              if (framing.ok && viewOk) {
                const ev = counter.update(smooth, now);
                if (ev?.type === "partial") notice = { text: "Go a little deeper", until: now + 2500 };
                if (ev?.type === "rep") notice = { text: `Rep ${counter.reps}`, until: now + 1500 };
              } else {
                counter.reset();
              }
            }
            condition = !framing.ok ? framing.message : !viewOk ? "Turn sideways to the camera." : "";
          } else {
            counter.reset();
            ema.reset();
            condition = "No person detected";
          }

          // Update the HUD directly in the DOM: no React re-render per frame.
          if (hudRef.current) {
            hudRef.current.textContent =
              `${SQUAT.label}: ${angleText}\n` +
              `State: ${counter.state}\n` +
              `Reps: ${counter.reps}   Partial: ${counter.partials}\n` +
              `Last depth: ${counter.lastPeak === null ? "-" : Math.round(counter.lastPeak) + "°"}\n` +
              `Yaw: ${yawText}\n` +
              `View: ${viewText}`;
          }
          if (captionRef.current) {
            captionRef.current.textContent = condition || (now < notice.until ? notice.text : "");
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
      <div className="layout">
        <div className="stage" style={{ aspectRatio: aspect }}>
          <video ref={videoRef} playsInline muted />
          <canvas ref={canvasRef} />
        </div>
        <aside>
          <pre ref={hudRef} className="hud" />
          <p ref={captionRef} className="caption" />
        </aside>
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
          <>
            <button
              onClick={() => {
                calibRef.current = [];
              }}
            >
              Calibrate (face camera)
            </button>
            <span>
              {stats.fps} FPS · detect {stats.detectMs} ms
            </span>
          </>
        )}
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  );
}