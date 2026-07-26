import { BRIDGE_SOURCE } from "./types";

let callId = 0;

function callBridge<T>(method: string, ...args: unknown[]): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = ++callId;
    const timeout = setTimeout(() => {
      window.removeEventListener("message", handler);
      reject(new Error("Excalidraw bridge timeout"));
    }, 10000);

    const handler = (event: MessageEvent) => {
      if (
        event.source !== window ||
        event.data?.source !== BRIDGE_SOURCE ||
        event.data?.type !== "result" ||
        event.data?.id !== id
      ) {
        return;
      }

      window.removeEventListener("message", handler);
      clearTimeout(timeout);

      if (event.data.error) {
        reject(new Error(event.data.error));
        return;
      }

      resolve(event.data.result as T);
    };

    window.addEventListener("message", handler);
    window.postMessage(
      { source: BRIDGE_SOURCE, type: "call", id, method, args },
      "*",
    );
  });
}

export async function ensureBridge(): Promise<boolean> {
  try {
    return await callBridge<boolean>("ping");
  } catch {
    return false;
  }
}

function waitForCanvas(maxAttempts = 60): Promise<HTMLElement> {
  return new Promise((resolve, reject) => {
    let attempts = 0;
    const tick = () => {
      const canvas = document.querySelector(".excalidraw");
      if (canvas instanceof HTMLElement) {
        resolve(canvas);
        return;
      }

      attempts += 1;
      if (attempts >= maxAttempts) {
        reject(new Error("Excalidraw canvas not found"));
        return;
      }

      requestAnimationFrame(tick);
    };
    tick();
  });
}

/**
 * Load a scene by simulating a native .excalidraw file drop on the canvas.
 * Uses Excalidraw's built-in import path (same approach as Excalihub).
 */
export async function loadSceneIntoExcalidraw(
  json: string,
  fileName = "drawing.excalidraw",
): Promise<void> {
  const parsed = JSON.parse(json) as { type?: string };
  if (parsed.type !== "excalidraw") {
    throw new Error("Invalid excalidraw file");
  }

  const canvas = await waitForCanvas();
  const normalizedName = fileName.endsWith(".excalidraw")
    ? fileName
    : `${fileName}.excalidraw`;
  const blob = new Blob([json], { type: "application/json" });
  const file = new File([blob], normalizedName, { type: "application/json" });
  const dataTransfer = new DataTransfer();
  dataTransfer.items.add(file);

  canvas.dispatchEvent(
    new DragEvent("drop", {
      bubbles: true,
      cancelable: true,
      dataTransfer,
    }),
  );
}

export async function saveSceneFromExcalidraw(): Promise<{
  json: string;
  name: string;
}> {
  const ready = await ensureBridge();
  if (!ready) {
    throw new Error("Excalidraw is not ready yet. Try again in a moment.");
  }

  return callBridge<{ json: string; name: string }>("serializeScene");
}
