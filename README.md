# gitted-excalidraw

A Chrome extension that adds git-backed version control to [Excalidraw](https://excalidraw.com). Store `.excalidraw` files in a local git repository and manage them from a floating panel injected into the Excalidraw page.

## Features

- **Floating popover** — circular git icon in the bottom-right corner of Excalidraw
- **Choose an existing git folder** — browse visible directories (git repos or parents of git repos)
- **Start a new git folder** — pick a location, create folders, and initialize git
- **File explorer** — create, rename, delete, open, and save `.excalidraw` files
- **Git workflow (simplified)**:
  - One commit per file change
  - Always on `main`
  - Auto-generated commit messages (`<timestamp> <filename>`)
  - Force push to remote
  - Checkout a previous file version
  - Discard (stash) uncommitted changes

## Usage

1. Open [excalidraw.com](https://excalidraw.com) (or a local Excalidraw dev server).
2. Click the circular git icon (bottom-right).
3. Choose an existing git folder or start a new one.
4. Grant folder access when prompted (File System Access API).
5. Open a `.excalidraw` file to load it into the canvas.
6. Edit, then **Save** to write back to disk.
7. Use **commit** / **discard** per file when changes are pending.
8. Use the **push** button to force-push `main` to the configured remote.

## Development

### Prerequisites

- Node.js 18+
- npm
- Google Chrome (or Chromium)

### Initial setup

```bash
cd extension
npm install
npm run build
```

This compiles the React content script, injected page bridge, and CSS into `extension/dist/`.

### Load the extension in Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode** (top-right toggle).
3. Click **Load unpacked**.
4. Select the `extension/dist` directory (not the repo root).
5. Pin the extension card if you want quick access to the reload button.

You only need to load unpacked once. After that, use the extension card's reload button when you rebuild.

### Test the extension

The extension injects into:

- https://excalidraw.com
- https://app.excalidraw.com
- `http://localhost/*` and `http://127.0.0.1/*`

#### Option A — test against excalidraw.com

1. Open https://excalidraw.com in a new tab.
2. Confirm the circular git icon appears in the bottom-right corner.
3. Click it and walk through the setup flow (choose or create a git folder).
4. Create or open a `.excalidraw` file, draw something, **Save**, then **commit**.

#### Option B — test against the local Excalidraw submodule

Useful when you want to inspect Excalidraw internals or test against a specific version:

```bash
cd excalidraw
yarn install
yarn start
```

Then open http://localhost:3000 and repeat the same checks as above.

#### Smoke-test checklist

- [ ] Git icon is visible on the page
- [ ] Popover opens and closes
- [ ] Folder picker grants access and remembers the repo
- [ ] Opening a file loads the scene into Excalidraw
- [ ] Saving writes changes back to disk
- [ ] Commit / discard buttons reflect file status
- [ ] Push prompts for a remote URL (if none is configured)

Run type-checking separately:

```bash
cd extension
npm run typecheck
```

Run tests:

```bash
cd extension
npm test
```

Watch mode:

```bash
npm run test:watch
```

### Hot-reload during development

Chrome extensions do not support true hot module replacement. The workflow is **watch → reload extension → refresh page**.

#### 1. Start the watcher

In one terminal:

```bash
cd extension
npm run dev
```

Webpack rebuilds `extension/dist/` whenever you change files under `src/`. Wait for the `compiled successfully` message before reloading.

#### 2. Reload the extension

After each rebuild, go to `chrome://extensions` and click the **reload** icon on the gitted-excalidraw card.

| What you changed | Reload extension | Refresh Excalidraw tab |
| --- | --- | --- |
| React UI (`src/content/`) | Yes | Yes |
| Styles (`src/content/styles.css`) | Yes | Yes |
| Git / filesystem libs (`src/lib/`) | Yes | Yes |
| Injected bridge (`src/injected/bridge.ts`) | Yes | Yes (hard refresh recommended) |
| `public/manifest.json` | Yes | Yes |
| Icons in `public/` | Yes | No |

A normal refresh (`Cmd+R` / `Ctrl+R`) is usually enough. Use a hard refresh (`Cmd+Shift+R` / `Ctrl+Shift+R`) if the injected bridge seems stale.

#### 3. Suggested dev layout

Keep two windows side by side:

- **Terminal** — `npm run dev` watching for changes
- **Browser** — Excalidraw tab + `chrome://extensions` tab for quick reloads

Typical loop:

1. Edit code
2. Wait for webpack to finish
3. Reload the extension on `chrome://extensions`
4. Refresh the Excalidraw tab
5. Re-test the feature

### Production build

```bash
cd extension
npm run build
```

Then reload the extension in Chrome to pick up the optimized bundle.

## Architecture

### System overview

The extension injects two scripts into every matched Excalidraw tab. The **content script** (isolated world) hosts the React UI and orchestrates filesystem/git operations. The **page bridge** (MAIN world) can access Excalidraw's React internals for scene export. Loading a file uses Excalidraw's native drag-and-drop import path and does not require the bridge.

```mermaid
flowchart TB
  subgraph Browser["Chrome browser"]
    subgraph ExcalidrawTab["Excalidraw tab (excalidraw.com / localhost)"]
      subgraph HostPage["Host page — MAIN world"]
        ExcalidrawApp["Excalidraw React app<br/>(canvas, scene state)"]
        PageBridge["bridge.js<br/>(injected, MAIN world)"]
      end

      subgraph ContentWorld["Content script — isolated world"]
        FloatingWidget["FloatingWidget<br/>(FAB + popover shell)"]
        ReactApp["App + components"]
        Controller["useAppController<br/>(actions + orchestration)"]
        AppState["appReducer<br/>(phase machine)"]
        ExBridge["excalidraw-bridge.ts<br/>(load + save helpers)"]
        FsLib["fs.ts"]
        GitLib["git.ts"]
        StorageLib["storage.ts"]
      end
    end

    subgraph ExtensionStorage["Extension persistence"]
      IDB["IndexedDB<br/>gitted-excalidraw"]
      ChromeStorage["chrome.storage.local<br/>(repo metadata)"]
    end
  end

  subgraph UserMachine["User machine"]
    LocalFS["Local git repo<br/>(File System Access API)"]
    Remote["Git remote<br/>(optional)"]
  end

  FloatingWidget --> ReactApp
  ReactApp --> Controller
  Controller --> AppState
  Controller --> ExBridge
  Controller --> FsLib
  Controller --> GitLib
  Controller --> StorageLib

  ExBridge -->|"postMessage RPC<br/>(save only)"| PageBridge
  ExBridge -->|"DragEvent drop<br/>(open file)"| ExcalidrawApp
  PageBridge -->|"React fiber traversal"| ExcalidrawApp

  StorageLib --> IDB
  StorageLib --> ChromeStorage
  FsLib --> LocalFS
  GitLib --> FsLib
  GitLib -->|"isomorphic-git push"| Remote

  ExcalidrawApp -.->|"user edits canvas"| ExcalidrawApp
```

### UI phase machine

Navigation between setup, directory picker, and file explorer is driven by a reducer-backed phase machine in `appState.ts`. `useAppController` dispatches actions; `App.tsx` renders the view for the current phase.

```mermaid
stateDiagram-v2
  [*] --> setup: extension loads

  setup --> directoryPicker: choose existing / start new
  directoryPicker --> explorer: select git folder
  directoryPicker --> setup: back

  explorer --> setup: change repo
  explorer --> explorer: open / save / commit / etc.

  note right of setup
    SetupView
    (pick existing or new repo)
  end note

  note right of directoryPicker
    DirectoryPicker
    (browse + create folders)
  end note

  note right of explorer
    FileExplorer
    (tree + git actions)
  end note
```

### Data flow: open a file

Opening reads `.excalidraw` JSON from disk and loads it into the canvas via a synthetic file drop. No bridge round-trip is needed.

```mermaid
sequenceDiagram
  actor User
  participant FE as FileExplorer
  participant UC as useAppController
  participant FS as fs.readFileText
  participant EB as excalidraw-bridge
  participant Canvas as Excalidraw .excalidraw element

  User->>FE: click file
  FE->>UC: handleOpenFile(path, name)
  UC->>FS: readFileText(rootHandle, path)
  FS-->>UC: JSON string
  UC->>EB: loadSceneIntoExcalidraw(json, name)
  EB->>EB: validate type === "excalidraw"
  EB->>EB: waitForCanvas()
  EB->>Canvas: DragEvent("drop", File)
  Canvas->>Canvas: Excalidraw native import handler
  UC->>UC: SET_ACTIVE_FILE
```

### Data flow: save a file

Saving exports the live scene through the page bridge (imperative API), then writes the result to disk.

```mermaid
sequenceDiagram
  actor User
  participant FE as FileExplorer
  participant UC as useAppController
  participant EB as excalidraw-bridge
  participant Bridge as bridge.js (MAIN)
  participant API as Excalidraw API
  participant FS as fs.writeFileText

  User->>FE: Save
  FE->>UC: handleSave()
  UC->>EB: saveSceneFromExcalidraw()
  EB->>Bridge: postMessage { method: "ping" }
  Bridge-->>EB: { result: true }
  EB->>Bridge: postMessage { method: "serializeScene" }
  Bridge->>API: findAPI() via React fiber
  API-->>Bridge: getSceneElements / getAppState / getFiles
  Bridge->>Bridge: cleanAppState + JSON.stringify
  Bridge-->>EB: { json, name }
  EB-->>UC: scene payload
  UC->>FS: writeFileText(rootHandle, path, json)
  UC->>UC: refreshTree (re-annotate git status)
```

### Data flow: git operations

Git commands never touch Excalidraw directly. They operate on files on disk through an `isomorphic-git` filesystem adapter.

```mermaid
sequenceDiagram
  actor User
  participant FE as FileExplorer
  participant UC as useAppController
  participant Git as git.ts
  participant Adapter as createFsAdapter
  participant FS as File System Access API
  participant EB as excalidraw-bridge

  User->>FE: Commit
  FE->>UC: handleCommit(path)
  UC->>Git: commitFile(root, path)
  Git->>Adapter: createFsAdapter(root)
  Git->>Git: git.add + git.commit
  Adapter->>FS: read/write via handles
  UC->>UC: refreshTree

  User->>FE: Discard
  FE->>UC: handleDiscard(path)
  UC->>Git: discardFileChanges(root, path)
  Git->>Git: git.checkout HEAD (or delete if untracked)
  UC->>EB: loadSceneIntoExcalidraw (if active file)

  User->>FE: Checkout version
  FE->>UC: handleCheckout(path)
  UC->>Git: listFileHistory → checkoutFileVersion
  Git->>Git: git.readBlob + writeFileText
  UC->>EB: loadSceneIntoExcalidraw (if active file)

  User->>FE: Push
  FE->>UC: handlePush()
  UC->>Git: forcePush(root, remoteUrl, credentials)
  Git->>Git: git.push (force, main)
```

---

### Expanded: React UI layer

```mermaid
flowchart LR
  subgraph Entry["content/main.tsx"]
    FAB["FloatingWidget<br/>toggle button"]
    Popover["gitted-popover"]
  end

  subgraph AppLayer["content/App.tsx"]
    Error["error banner"]
    Setup["SetupView"]
    DirPick["DirectoryPicker"]
    Explorer["FileExplorer"]
  end

  subgraph State["content/state/"]
    Reducer["appReducer<br/>setup → directory-picker → explorer"]
    Hook["useAppController<br/>all user actions"]
  end

  FAB --> Popover --> AppLayer
  AppLayer --> Hook
  Hook --> Reducer
  Hook --> FsLib2["lib/fs.ts"]
  Hook --> GitLib2["lib/git.ts"]
  Hook --> StorageLib2["lib/storage.ts"]
  Hook --> ExBridge2["lib/excalidraw-bridge.ts"]
```

| Component | Role |
| --- | --- |
| `FloatingWidget` | Mounts React into `#gitted-excalidraw-root`, toggles the popover |
| `SetupView` | Entry point — choose existing git folder or start new |
| `DirectoryPicker` | Browse subdirectories, create/rename folders before entering explorer |
| `FileExplorer` | Tree view of `.excalidraw` files with open, save, commit, discard, checkout, push |
| `useAppController` | Thin orchestration layer: calls libs, dispatches reducer actions, surfaces errors |
| `appReducer` | Holds `phase`, `error`, `pushing`, `activeFile`, and file tree |

---

### Expanded: Excalidraw bridge

Two separate integration paths — one for load, one for save — share only the `postMessage` transport for save.

```mermaid
flowchart TB
  subgraph ContentScript["Content script (isolated world)"]
    LoadFn["loadSceneIntoExcalidraw()"]
    SaveFn["saveSceneFromExcalidraw()"]
    CallBridge["callBridge(method, args)"]
    WaitCanvas["waitForCanvas()"]
  end

  subgraph MainWorld["MAIN world — bridge.js"]
    MsgHandler["message listener<br/>source === gitted-excalidraw"]
    FindAPI["findAPI()<br/>React fiber walk"]
    Serialize["serializeScene()<br/>cleanAppState + JSON"]
  end

  subgraph Excalidraw["Excalidraw app"]
    DropHandler["Native drop / import handler"]
    ImpAPI["Imperative API<br/>getSceneElements, getAppState, getFiles"]
  end

  LoadFn --> WaitCanvas
  WaitCanvas -->|"DragEvent + File blob"| DropHandler
  DropHandler --> Excalidraw

  SaveFn --> CallBridge
  CallBridge -->|"window.postMessage"| MsgHandler
  MsgHandler --> FindAPI
  FindAPI --> ImpAPI
  MsgHandler --> Serialize
  Serialize --> ImpAPI
  MsgHandler -->|"postMessage result"| CallBridge
```

**Load path** — builds a `File` from JSON and dispatches `DragEvent("drop")` on `.excalidraw`. Uses Excalidraw's built-in import pipeline (same technique as [Excalihub](https://github.com/AykutSarac/excalihub)).

**Save path** — RPC over `window.postMessage`:

| Request `method` | Response |
| --- | --- |
| `ping` | `{ result: boolean }` — API discovered? |
| `serializeScene` | `{ result: { json, name } }` — full `.excalidraw` document |

**API discovery** walks the React fiber tree upward, checking class `stateNode.api`, hook `memoizedState` chains, context `value`, and prop `excalidrawAPI` / `api`.

---

### Expanded: persistence layer

```mermaid
flowchart TB
  subgraph StorageModule["lib/storage.ts"]
    Pick["pickDirectory()"]
    SaveHandle["saveRepoHandle()"]
    LoadHandle["loadRepoHandle()"]
    ClearHandle["clearRepoHandle()"]
  end

  subgraph IDBStore["IndexedDB — gitted-excalidraw"]
    HandleStore["handles store<br/>FileSystemDirectoryHandle"]
  end

  subgraph ChromeStore["chrome.storage.local"]
    Meta["repoName, isNewRepo"]
  end

  subgraph FSModule["lib/fs.ts"]
    Read["readFileText / writeFileText"]
    List["listDirectory / listVisibleDirectories"]
    CRUD["createDirectory / deletePath / renameEntry"]
    Adapter["createFsAdapter()"]
  end

  subgraph Disk["User disk"]
    Repo["Git repo folder<br/>.git/ + *.excalidraw"]
  end

  Pick -->|"showDirectoryPicker"| Repo
  SaveHandle --> HandleStore
  SaveHandle --> Meta
  LoadHandle --> HandleStore
  LoadHandle -->|"requestPermission(readwrite)"| Repo

  Read --> Repo
  Write["writeFileText"] --> Repo
  List --> Repo
  CRUD --> Repo
  Adapter --> Read
  Adapter --> Write
```

- **IndexedDB** stores the opaque `FileSystemDirectoryHandle` so the repo can be reopened across sessions.
- **chrome.storage.local** stores lightweight metadata (`repoName`, `isNewRepo`).
- On reload, `loadRepoHandle()` re-requests `readwrite` permission before any file I/O.
- All file reads/writes go through the File System Access API — nothing is mirrored inside the extension.

---

### Expanded: git layer

```mermaid
flowchart LR
  subgraph GitModule["lib/git.ts — isomorphic-git"]
    Init["initRepo / ensureMainBranch"]
    Status["getFileStatus / annotateTreeWithStatus"]
    Commit["commitFile"]
    Discard["discardFileChanges"]
    History["listFileHistory"]
    Checkout["checkoutFileVersion"]
    Push["forcePush"]
    Remote["getRemoteUrl / setRemoteUrl"]
  end

  subgraph Adapter["createFsAdapter(root)"]
    Promises["promises.readFile / writeFile<br/>readdir / stat / mkdir / unlink …"]
  end

  subgraph OnDisk["On-disk git repo"]
    GitDir[".git/"]
    WorkTree["working tree<br/>*.excalidraw files"]
  end

  GitModule --> Adapter
  Adapter --> WorkTree
  GitModule --> GitDir
  Push -->|"HTTP via isomorphic-git/http/web"| RemoteHost["origin remote"]
```

| Operation | What happens |
| --- | --- |
| **Status** | `git.statusMatrix` → `clean` / `modified` / `untracked` / `deleted` per file node |
| **Commit** | `git.add` + `git.commit` on `main`; message is `<ISO timestamp> <filepath>` |
| **Discard** | `git.checkout HEAD -- file` (or delete file if untracked) |
| **Checkout** | `git.readBlob` at chosen commit OID → overwrite file on disk |
| **Push** | `git.push` with `force: true` to `origin/main`; prompts for URL/credentials if needed |

The filesystem adapter translates `isomorphic-git`'s Node-style `fs.promises` calls into `FileSystemDirectoryHandle` operations, so git runs entirely in the browser with no native binary.

---

### Project layout

```
extension/
├── src/
│   ├── content/          # React UI injected into Excalidraw pages
│   │   ├── main.tsx      # Entry — mounts FloatingWidget
│   │   ├── App.tsx       # Phase router (setup / picker / explorer)
│   │   ├── components/   # SetupView, DirectoryPicker, FileExplorer
│   │   └── state/        # appReducer + useAppController
│   ├── injected/         # Page-context bridge (MAIN world)
│   │   └── bridge.ts     # RPC handler + API discovery + serializeScene
│   └── lib/              # Filesystem, git, storage, bridge helpers
│       ├── fs.ts           # File System Access API + isomorphic-git adapter
│       ├── git.ts          # isomorphic-git wrappers
│       ├── storage.ts      # IndexedDB handle persistence
│       └── excalidraw-bridge.ts  # load (drop) + save (RPC) helpers
├── public/manifest.json  # Chrome MV3 manifest (two content_scripts entries)
└── webpack.config.js     # Builds content.js + bridge.js
```

### Execution contexts

| Script | Chrome `world` | Can access | Purpose |
| --- | --- | --- | --- |
| `content.js` | isolated (default) | Extension APIs, DOM | React UI, filesystem, git |
| `bridge.js` | `MAIN` | Excalidraw React internals | Export scene via imperative API |

Cross-context communication uses `window.postMessage` with `source: "gitted-excalidraw"`. Only save/export uses this channel; file loading stays entirely in the content script.

## Notes

- Git push requires a remote URL and credentials (prompted on first push).
- The Excalidraw API bridge relies on React internals and may need updates if Excalidraw's component structure changes significantly.
- This project vendors Excalidraw as a read-only git submodule for reference only; the extension runs against the live Excalidraw website.

## License

MIT
