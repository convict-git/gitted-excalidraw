/**
 * Runs in the page (MAIN) context to bridge the Excalidraw imperative API.
 * Communicates with the content script via window.postMessage.
 */

const BRIDGE_SOURCE = "gitted-excalidraw";

type ExcalidrawAPI = {
  updateScene: (scene: {
    elements?: unknown[];
    appState?: Record<string, unknown>;
    files?: Record<string, unknown>;
    commitToHistory?: boolean;
  }) => void;
  getSceneElements: () => readonly unknown[];
  getAppState: () => Record<string, unknown>;
  getFiles: () => Record<string, unknown>;
  getName: () => string;
  resetScene: () => void;
  addFiles: (files: unknown[]) => void;
  isDestroyed?: boolean;
};

type BridgeCallMessage = {
  source: string;
  type: "call";
  id: number;
  method: string;
  args?: unknown[];
};

function isAPI(obj: unknown): obj is ExcalidrawAPI {
  return (
    obj != null &&
    typeof obj === "object" &&
    typeof (obj as ExcalidrawAPI).updateScene === "function" &&
    typeof (obj as ExcalidrawAPI).getSceneElements === "function" &&
    typeof (obj as ExcalidrawAPI).getAppState === "function"
  );
}

let cachedAPI: ExcalidrawAPI | null = null;

function findAPI(): ExcalidrawAPI | null {
  if (cachedAPI && !cachedAPI.isDestroyed && isAPI(cachedAPI)) {
    return cachedAPI;
  }
  cachedAPI = null;

  const el = document.querySelector(".excalidraw");
  if (!el) {
    return null;
  }

  const fiberKey = Object.keys(el).find(
    (key) =>
      key.startsWith("__reactFiber$") ||
      key.startsWith("__reactInternalInstance$") ||
      key.startsWith("__reactContainer$"),
  );
  if (!fiberKey) {
    return null;
  }

  let fiber: unknown = (el as unknown as Record<string, unknown>)[fiberKey];
  const visited = new Set<unknown>();

  while (fiber && !visited.has(fiber)) {
    visited.add(fiber);

    const f = fiber as {
      stateNode?: { api?: unknown };
      memoizedState?: {
        memoizedState?: unknown;
        next?: unknown;
        queue?: { lastRenderedState?: unknown };
      };
      memoizedProps?: {
        value?: unknown;
        excalidrawAPI?: unknown;
        api?: unknown;
      };
      pendingProps?: {
        value?: unknown;
        excalidrawAPI?: unknown;
        api?: unknown;
      };
      return?: unknown;
    };

    if (
      f.stateNode &&
      f.stateNode !== el &&
      !(f.stateNode instanceof HTMLElement) &&
      isAPI(f.stateNode.api)
    ) {
      cachedAPI = f.stateNode.api;
      return cachedAPI;
    }

    if (f.memoizedState) {
      let hook = f.memoizedState;
      while (hook) {
        const val = hook.memoizedState;
        if (isAPI(val)) {
          cachedAPI = val;
          return cachedAPI;
        }
        if (val && typeof val === "object" && "current" in val) {
          const current = (val as { current?: unknown }).current;
          if (isAPI(current)) {
            cachedAPI = current;
            return cachedAPI;
          }
        }
        if (hook.queue && isAPI(hook.queue.lastRenderedState)) {
          cachedAPI = hook.queue.lastRenderedState as ExcalidrawAPI;
          return cachedAPI;
        }
        hook = hook.next as typeof f.memoizedState;
      }
    }

    for (const props of [f.memoizedProps, f.pendingProps]) {
      if (!props) {
        continue;
      }
      const candidate = props.excalidrawAPI ?? props.api ?? props.value;
      if (isAPI(candidate)) {
        cachedAPI = candidate;
        return cachedAPI;
      }
    }

    fiber = f.return;
  }

  return null;
}

function cleanAppState(appState: Record<string, unknown>) {
  const cleaned = { ...appState };
  const strip = [
    "collaborators",
    "offsetTop",
    "offsetLeft",
    "width",
    "height",
    "cursorButton",
    "editingGroupId",
    "activeTool",
    "penMode",
    "penDetected",
    "exportBackground",
    "exportEmbedScene",
    "exportWithDarkMode",
    "exportScale",
    "currentItemStrokeColor",
    "currentItemBackgroundColor",
    "currentItemFillStyle",
    "currentItemStrokeWidth",
    "currentItemStrokeStyle",
    "currentItemRoughness",
    "currentItemOpacity",
    "currentItemFontFamily",
    "currentItemFontSize",
    "currentItemTextAlign",
    "currentItemStartArrowhead",
    "currentItemEndArrowhead",
    "currentHoveredFontFamily",
    "currentItemRoundness",
    "scrollX",
    "scrollY",
    "selectedElementIds",
    "selectedGroupIds",
    "previousSelectedElementIds",
    "viewModeEnabled",
    "zenModeEnabled",
    "gridModeEnabled",
    "theme",
    "toast",
    "openMenu",
    "openPopup",
    "openSidebar",
    "openDialog",
    "isBindingEnabled",
    "defaultSidebarDockedPreference",
    "lastPointerDownWith",
    "selectedLinearElement",
    "multiElement",
    "snapLines",
    "originSnapOffset",
    "objectsSnapModeEnabled",
    "userToFollow",
    "followedBy",
    "isCropping",
    "croppingElementId",
    "searchMatches",
  ];
  for (const key of strip) {
    delete cleaned[key];
  }
  return cleaned;
}

function serializeScene(api: ExcalidrawAPI): { json: string; name: string } {
  const elements = api.getSceneElements();
  const appState = cleanAppState(api.getAppState());
  const files = api.getFiles();

  return {
    json: JSON.stringify(
      {
        type: "excalidraw",
        version: 2,
        source: window.location.origin,
        elements,
        appState,
        files,
      },
      null,
      2,
    ),
    name: api.getName?.() ?? "drawing",
  };
}

function postResult(id: number, payload: { result?: unknown; error?: string }) {
  window.postMessage({ source: BRIDGE_SOURCE, type: "result", id, ...payload }, "*");
}

window.addEventListener("message", (event) => {
  if (event.source !== window) {
    return;
  }

  const data = event.data as BridgeCallMessage | undefined;
  if (!data || data.source !== BRIDGE_SOURCE || data.type !== "call") {
    return;
  }

  const { id, method } = data;
  const api = findAPI();

  if (method === "ping") {
    postResult(id, { result: Boolean(api) });
    return;
  }

  if (!api) {
    postResult(id, { error: "Excalidraw API not found" });
    return;
  }

  try {
    switch (method) {
      case "serializeScene":
        postResult(id, { result: serializeScene(api) });
        break;
      default:
        postResult(id, { error: `Unknown method: ${method}` });
    }
  } catch (error) {
    postResult(id, {
      error: error instanceof Error ? error.message : "Bridge call failed",
    });
  }
});
