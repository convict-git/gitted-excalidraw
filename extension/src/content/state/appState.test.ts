import {
  appReducer,
  getDirectoryPickerPhase,
  getExplorerPhase,
  initialAppState,
} from "./appState";
import {
  createDirectoryHandle,
  createFileNode,
  createRepo,
  sampleTree,
} from "../../test/fixtures";

describe("appReducer", () => {
  it("starts in setup phase", () => {
    expect(initialAppState.phase).toEqual({ type: "setup" });
    expect(initialAppState.error).toBeNull();
    expect(initialAppState.pushing).toBe(false);
  });

  it("sets and clears errors", () => {
    const withError = appReducer(initialAppState, {
      type: "SET_ERROR",
      error: "boom",
    });
    expect(withError.error).toBe("boom");

    const cleared = appReducer(withError, { type: "CLEAR_ERROR" });
    expect(cleared.error).toBeNull();
  });

  it("enters directory picker", () => {
    const browseRoot = createDirectoryHandle("projects");
    const directories = [
      createFileNode({ name: "repo", path: "repo", kind: "directory" }),
    ];

    const next = appReducer(initialAppState, {
      type: "SHOW_DIRECTORY_PICKER",
      mode: "existing",
      browseRoot,
      directories,
    });

    expect(next.phase).toEqual({
      type: "directory-picker",
      mode: "existing",
      browseRoot,
      directories,
    });
    expect(next.error).toBeNull();
  });

  it("updates directories only in directory-picker phase", () => {
    const browseRoot = createDirectoryHandle();
    const pickerState = appReducer(initialAppState, {
      type: "SHOW_DIRECTORY_PICKER",
      mode: "new",
      browseRoot,
      directories: [],
    });

    const updatedDirectories = [
      createFileNode({ name: "drawings", path: "drawings", kind: "directory" }),
    ];
    const updated = appReducer(pickerState, {
      type: "SET_DIRECTORIES",
      directories: updatedDirectories,
    });

    expect(updated.phase).toMatchObject({
      type: "directory-picker",
      directories: updatedDirectories,
    });

    const ignored = appReducer(initialAppState, {
      type: "SET_DIRECTORIES",
      directories: updatedDirectories,
    });
    expect(ignored).toBe(initialAppState);
  });

  it("enters explorer with repo and tree", () => {
    const repo = createRepo();
    const next = appReducer(initialAppState, {
      type: "ENTER_EXPLORER",
      repo,
      tree: sampleTree,
      activeFile: { path: "diagram.excalidraw", name: "diagram.excalidraw" },
    });

    expect(next.phase).toEqual({
      type: "explorer",
      repo,
      tree: sampleTree,
      activeFile: { path: "diagram.excalidraw", name: "diagram.excalidraw" },
    });
    expect(next.pushing).toBe(false);
    expect(next.error).toBeNull();
  });

  it("updates tree and active file in explorer phase", () => {
    const explorerState = appReducer(initialAppState, {
      type: "ENTER_EXPLORER",
      repo: createRepo(),
      tree: [],
    });

    const withTree = appReducer(explorerState, {
      type: "SET_TREE",
      tree: sampleTree,
    });
    expect(getExplorerPhase(withTree)?.tree).toEqual(sampleTree);

    const withFile = appReducer(withTree, {
      type: "SET_ACTIVE_FILE",
      activeFile: { path: "diagram.excalidraw", name: "diagram.excalidraw" },
    });
    expect(getExplorerPhase(withFile)?.activeFile).toEqual({
      path: "diagram.excalidraw",
      name: "diagram.excalidraw",
    });

    expect(
      appReducer(initialAppState, { type: "SET_TREE", tree: sampleTree }),
    ).toBe(initialAppState);
    expect(
      appReducer(initialAppState, {
        type: "SET_ACTIVE_FILE",
        activeFile: null,
      }),
    ).toBe(initialAppState);
  });

  it("tracks push lifecycle", () => {
    const pushing = appReducer(initialAppState, { type: "PUSH_START" });
    expect(pushing.pushing).toBe(true);
    expect(pushing.error).toBeNull();

    const done = appReducer(pushing, { type: "PUSH_END" });
    expect(done.pushing).toBe(false);
  });

  it("returns to setup and resets transient state", () => {
    const explorerState = appReducer(initialAppState, {
      type: "ENTER_EXPLORER",
      repo: createRepo(),
      tree: sampleTree,
    });
    const pushing = appReducer(explorerState, { type: "PUSH_START" });
    const withError = appReducer(pushing, {
      type: "SET_ERROR",
      error: "failed",
    });

    const setup = appReducer(withError, { type: "GO_SETUP" });
    expect(setup.phase).toEqual({ type: "setup" });
    expect(setup.error).toBeNull();
    expect(setup.pushing).toBe(false);
  });
});

describe("phase selectors", () => {
  it("returns null outside matching phases", () => {
    expect(getExplorerPhase(initialAppState)).toBeNull();
    expect(getDirectoryPickerPhase(initialAppState)).toBeNull();
  });

  it("returns explorer and directory-picker phases", () => {
    const browseRoot = createDirectoryHandle();
    const picker = appReducer(initialAppState, {
      type: "SHOW_DIRECTORY_PICKER",
      mode: "existing",
      browseRoot,
      directories: [],
    });
    expect(getDirectoryPickerPhase(picker)?.browseRoot).toBe(browseRoot);

    const explorer = appReducer(initialAppState, {
      type: "ENTER_EXPLORER",
      repo: createRepo(),
      tree: [],
    });
    expect(getExplorerPhase(explorer)?.repo.rootName).toBe("my-repo");
  });
});
