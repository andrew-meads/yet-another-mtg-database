/**
 * What to tell the user when `getUserMedia` fails, by the error's `name`: a denied
 * permission is fixable in the browser, while a missing or busy camera is not, so the
 * two shouldn't share one "grant permissions" message.
 */
export function cameraErrorMessage(err: unknown): string {
  const name = err instanceof Error || err instanceof DOMException ? err.name : "";
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Camera access was blocked. Allow camera access for this site in your browser to scan live.";
    case "NotFoundError":
    case "OverconstrainedError":
    case "NotSupportedError":
      return "No camera is available on this device.";
    case "NotReadableError":
    case "AbortError":
      return "The camera is in use by another app, or couldn't be started.";
    default:
      return "The camera couldn't be started.";
  }
}
