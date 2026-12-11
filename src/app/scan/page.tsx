"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Camera, X, SwitchCamera, AlertCircle, Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useScanContext } from "@/context/ScanContext";
import { usePostImageForScan } from "@/hooks/react-query/usePostImageForScan";
import { cameraErrorMessage } from "@/lib/cameraErrorMessage";

// Non-standard camera-focus members not present in the lib DOM types.
type FocusCapabilities = MediaTrackCapabilities & { focusMode?: string[] };
type FocusConstraint = MediaTrackConstraintSet & {
  focusMode?: string;
  pointsOfInterest?: { x: number; y: number }[];
};

export default function ScanPage() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [hasMultipleCameras, setHasMultipleCameras] = useState(false);
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);
  const router = useRouter();
  const { setScanResult } = useScanContext();

  const { mutate: scanImage, isPending } = usePostImageForScan({
    onSuccess: (data) => {
      setScanResult(data);
      router.push("/scan/results");
    },
    onError: (err) => {
      setScanError(err.message || "Failed to scan image");
    }
  });

  // Detect whether the device has more than one camera (enables the switch button).
  useEffect(() => {
    async function checkCameras() {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const videoDevices = devices.filter((device) => device.kind === "videoinput");
        setHasMultipleCameras(videoDevices.length > 1);
      } catch (err) {
        console.error("Error enumerating devices:", err);
      }
    }
    checkCameras();
  }, []);

  // Start (and restart on facing-mode change) the camera stream.
  useEffect(() => {
    let mounted = true;
    let localStream: MediaStream | null = null;

    async function startCamera() {
      try {
        const mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode, width: { ideal: 1920 }, height: { ideal: 1080 } }
        });
        localStream = mediaStream;

        if (mounted && videoRef.current) {
          videoRef.current.srcObject = mediaStream;
          setStream(mediaStream);
        } else {
          mediaStream.getTracks().forEach((track) => track.stop());
        }
      } catch (err) {
        // Expected on machines without a camera, so not console.error (that's the dev overlay).
        console.warn("Camera unavailable:", err);
        if (mounted) setError(cameraErrorMessage(err));
      }
    }

    startCamera();

    return () => {
      mounted = false;
      if (localStream) localStream.getTracks().forEach((track) => track.stop());
    };
  }, [facingMode]);

  // Capture the full video frame and submit it for scanning.
  const handleCapture = async () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setScanError("Failed to capture image");
      return;
    }
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/jpeg", 0.9)
    );
    if (!blob) {
      setScanError("Failed to capture image");
      return;
    }

    setScanError(null);
    scanImage(blob);
  };

  // Submit an existing image file (works even when the camera is unavailable).
  const handleUploadClick = () => fileInputRef.current?.click();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ""; // reset so picking the same file fires onChange again
    if (!file) return;
    setScanError(null);
    scanImage(file);
  };

  // Best-effort tap-to-focus. Supported mainly on Android Chrome; elsewhere the
  // focus ring still gives visual feedback.
  const handleVideoTap = async (e: React.MouseEvent<HTMLVideoElement>) => {
    const video = videoRef.current;
    if (!video) return;

    const rect = video.getBoundingClientRect();
    setFocusPoint({ x: e.clientX - rect.left, y: e.clientY - rect.top });
    window.setTimeout(() => setFocusPoint(null), 800);

    const track = stream?.getVideoTracks()[0];
    if (!track || !track.getCapabilities) return;

    const capabilities = track.getCapabilities() as FocusCapabilities;
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;

    const mode = capabilities.focusMode?.includes("single-shot")
      ? "single-shot"
      : capabilities.focusMode?.includes("continuous")
        ? "continuous"
        : null;
    if (!mode) return;

    try {
      const constraint: FocusConstraint = { focusMode: mode, pointsOfInterest: [{ x, y }] };
      await track.applyConstraints({ advanced: [constraint] });
    } catch (err) {
      console.debug("Tap-to-focus not supported:", err);
    }
  };

  const handleSwitchCamera = () => {
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  };

  const handleClose = () => {
    if (stream) stream.getTracks().forEach((track) => track.stop());
    router.back();
  };

  return (
    <main className="fixed inset-0 flex flex-col bg-black">
      {/* Header */}
      <div className="z-10 flex items-center justify-between bg-black/50 p-4 backdrop-blur-sm">
        <h1 className="text-lg font-semibold text-white">Scan Cards</h1>
        <Button
          variant="ghost"
          size="icon"
          onClick={handleClose}
          className="text-white hover:bg-white/20"
          aria-label="Close scanner"
        >
          <X className="size-5" />
        </Button>
      </div>

      {/* Camera Feed */}
      <div className="relative flex flex-1 items-center justify-center overflow-hidden">
        {error ? (
          <div className="max-w-md p-6 text-center text-white">
            <AlertCircle className="mx-auto mb-3 size-8 text-red-400" />
            <p className="mb-2">{error}</p>
            <p className="text-sm text-white/70">You can still scan a photo instead.</p>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onClick={handleVideoTap}
              className="size-full object-cover"
            />
            <canvas ref={canvasRef} className="hidden" />

            {/* Framing hint */}
            <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
              <p className="rounded-full bg-black/40 px-3 py-1 text-sm text-white/80">
                Place cards on a contrasting surface
              </p>
            </div>

            {/* Tap-to-focus ring */}
            {focusPoint && (
              <div
                className="pointer-events-none absolute size-16 -translate-1/2 animate-ping rounded-full border-2 border-white"
                style={{ left: focusPoint.x, top: focusPoint.y }}
              />
            )}
          </>
        )}

        {/* Scanning status overlay */}
        {isPending && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/60 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-3 rounded-lg bg-white/10 p-6 backdrop-blur-md">
              <div className="size-8 animate-spin rounded-full border-3 border-white border-t-transparent" />
              <p className="text-sm font-medium text-white">Scanning…</p>
            </div>
          </div>
        )}

        {/* Scan error overlay */}
        {scanError && !isPending && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
            <div className="w-full max-w-md rounded-lg bg-white/10 p-6 backdrop-blur-md">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 size-6 shrink-0 text-red-400" />
                <div className="flex-1">
                  <h2 className="mb-2 font-semibold text-white">Scan Failed</h2>
                  <p className="mb-4 text-sm text-white/90">{scanError}</p>
                  <Button
                    onClick={() => setScanError(null)}
                    variant="secondary"
                    size="sm"
                    className="w-full"
                  >
                    Dismiss
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="z-10 flex items-center justify-center gap-4 bg-black/50 p-6 backdrop-blur-sm">
        {!error && (
          <Button
            size="icon"
            variant="ghost"
            onClick={handleSwitchCamera}
            disabled={!hasMultipleCameras || isPending}
            className="size-12 rounded-full text-white hover:bg-white/20 disabled:opacity-30"
            title="Switch camera"
            aria-label="Switch camera"
          >
            <SwitchCamera className="size-5" />
          </Button>
        )}

        {!error && (
          <Button
            size="lg"
            onClick={handleCapture}
            disabled={!stream || isPending}
            className="size-16 rounded-full p-0"
            title="Capture photo"
            aria-label="Capture photo"
          >
            {isPending ? (
              <div className="size-6 animate-spin rounded-full border-2 border-white border-t-transparent" />
            ) : (
              <Camera className="size-6" />
            )}
          </Button>
        )}

        {error ? (
          // No live camera: uploading is the only way to scan, so make it a real button.
          <Button onClick={handleUploadClick} disabled={isPending} variant="secondary">
            <Upload aria-hidden />
            Upload a photo
          </Button>
        ) : (
          <Button
            size="icon"
            variant="ghost"
            onClick={handleUploadClick}
            disabled={isPending}
            className="size-12 rounded-full text-white hover:bg-white/20 disabled:opacity-30"
            title="Upload photo"
            aria-label="Upload photo"
          >
            <Upload className="size-5" />
          </Button>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>
    </main>
  );
}
