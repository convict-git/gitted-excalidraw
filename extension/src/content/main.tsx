import { Buffer } from "buffer";

Object.assign(globalThis, { Buffer });

import { useState } from "react";
import { createRoot } from "react-dom/client";

import { App } from "./App";
import "./styles.css";

function FloatingWidget() {
  const [open, setOpen] = useState(false);

  return (
    <div className="gitted-root">
      {open && (
        <div className="gitted-popover">
          <App />
        </div>
      )}
      <button
        className={`gitted-fab ${open ? "open" : ""}`}
        onClick={() => setOpen((v) => !v)}
        title="gitted-excalidraw"
        aria-label="Toggle gitted-excalidraw"
      >
        <GitIcon />
      </button>
    </div>
  );
}

function GitIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 0C5.37 0 0 5.37 0 12c0 5.3 3.44 9.8 8.2 11.38.6.11.82-.26.82-.58 0-.29-.01-1.05-.02-2.06-3.34.73-4.04-1.61-4.04-1.61-.55-1.39-1.34-1.76-1.34-1.76-1.1-.75.08-.74.08-.74 1.22.09 1.86 1.25 1.86 1.25 1.08 1.85 2.83 1.32 3.52 1.01.11-.78.42-1.32.76-1.62-2.67-.3-5.47-1.33-5.47-5.93 0-1.31.47-2.38 1.24-3.22-.12-.3-.54-1.52.12-3.17 0 0 1.01-.32 3.3 1.23a11.5 11.5 0 0 1 6 0c2.29-1.55 3.3-1.23 3.3-1.23.66 1.65.24 2.87.12 3.17.77.84 1.24 1.91 1.24 3.22 0 4.61-2.81 5.62-5.49 5.92.43.37.81 1.1.81 2.22 0 1.6-.01 2.89-.01 3.28 0 .32.21.7.83.58A12.01 12.01 0 0 0 24 12c0-6.63-5.37-12-12-12Z"
      />
    </svg>
  );
}

const container = document.createElement("div");
container.id = "gitted-excalidraw-root";
document.documentElement.appendChild(container);

createRoot(container).render(<FloatingWidget />);
