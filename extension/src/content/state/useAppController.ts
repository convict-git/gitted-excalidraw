import { useCallback, useEffect, useReducer } from "react";

import {
  loadSceneIntoExcalidraw,
  saveSceneFromExcalidraw,
} from "../../lib/excalidraw-bridge";
import {
  createDirectory,
  deletePath,
  listDirectory,
  listAllDirectories,
  listVisibleDirectories,
  readFileText,
  renameEntry,
  writeFileText,
  hasGitDir,
} from "../../lib/fs";
import {
  annotateTreeWithStatus,
  checkoutFileVersion,
  commitFile,
  discardFileChanges,
  forcePush,
  getRemoteUrl,
  initRepo,
  listFileHistory,
  setRemoteUrl,
} from "../../lib/git";
import {
  clearRepoHandle,
  loadRepoHandle,
  pickDirectory,
  saveRepoHandle,
} from "../../lib/storage";
import type { FileNode } from "../../lib/types";
import {
  appReducer,
  getDirectoryPickerPhase,
  getExplorerPhase,
  initialAppState,
} from "./appState";

function toErrorMessage(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong";
}

function isAbortError(err: unknown): boolean {
  return err instanceof Error && err.name === "AbortError";
}

async function buildTree(root: FileSystemDirectoryHandle): Promise<FileNode[]> {
  const nodes = await listDirectory(root);
  await annotateTreeWithStatus(root, nodes);
  return nodes;
}

async function resolveDirectoryHandle(
  browseRoot: FileSystemDirectoryHandle,
  path: string,
): Promise<FileSystemDirectoryHandle> {
  if (!path) {
    return browseRoot;
  }
  const parts = path.split("/").filter(Boolean);
  let current = browseRoot;
  for (const part of parts) {
    current = await current.getDirectoryHandle(part);
  }
  return current;
}

const EMPTY_EXCALIDRAW_FILE = JSON.stringify(
  {
    type: "excalidraw",
    version: 2,
    source: window.location.origin,
    elements: [],
    appState: { gridSize: 20, viewBackgroundColor: "#ffffff" },
    files: {},
  },
  null,
  2,
);

export function useAppController() {
  const [state, dispatch] = useReducer(appReducer, initialAppState);

  const explorer = getExplorerPhase(state);
  const directoryPicker = getDirectoryPickerPhase(state);

  const setError = useCallback((err: unknown) => {
    dispatch({ type: "SET_ERROR", error: toErrorMessage(err) });
  }, []);

  const refreshTree = useCallback(
    async (root: FileSystemDirectoryHandle) => {
      const tree = await buildTree(root);
      dispatch({ type: "SET_TREE", tree });
      return tree;
    },
    [],
  );

  const openFile = useCallback(
    async (path: string, name: string) => {
      if (!explorer) {
        return;
      }
      dispatch({ type: "CLEAR_ERROR" });
      const json = await readFileText(explorer.repo.rootHandle, path);
      await loadSceneIntoExcalidraw(json, name);
      dispatch({ type: "SET_ACTIVE_FILE", activeFile: { path, name } });
    },
    [explorer],
  );

  const selectRepo = useCallback(
    async (handle: FileSystemDirectoryHandle, isNewRepo: boolean) => {
      if (isNewRepo && !(await hasGitDir(handle))) {
        await initRepo(handle);
      }
      await saveRepoHandle(handle, isNewRepo);
      const tree = await buildTree(handle);
      dispatch({
        type: "ENTER_EXPLORER",
        repo: {
          rootHandle: handle,
          rootName: handle.name,
          isNewRepo,
        },
        tree,
      });
    },
    [],
  );

  const loadSavedRepo = useCallback(async () => {
    const saved = await loadRepoHandle();
    if (!saved) {
      return;
    }
    const tree = await buildTree(saved.handle);
    dispatch({
      type: "ENTER_EXPLORER",
      repo: {
        rootHandle: saved.handle,
        rootName: saved.handle.name,
        isNewRepo: saved.isNewRepo,
      },
      tree,
    });
  }, []);

  useEffect(() => {
    void loadSavedRepo().catch(setError);
  }, [loadSavedRepo, setError]);

  const handleChooseExisting = useCallback(async () => {
    try {
      dispatch({ type: "CLEAR_ERROR" });
      const root = await pickDirectory();
      const directories = await listVisibleDirectories(root);
      if (await hasGitDir(root)) {
        await selectRepo(root, false);
        return;
      }
      dispatch({
        type: "SHOW_DIRECTORY_PICKER",
        mode: "existing",
        browseRoot: root,
        directories,
      });
    } catch (err) {
      if (!isAbortError(err)) {
        setError(err);
      }
    }
  }, [selectRepo, setError]);

  const handleStartNew = useCallback(async () => {
    try {
      dispatch({ type: "CLEAR_ERROR" });
      const root = await pickDirectory();
      const directories = await listAllDirectories(root);
      dispatch({
        type: "SHOW_DIRECTORY_PICKER",
        mode: "new",
        browseRoot: root,
        directories,
      });
    } catch (err) {
      if (!isAbortError(err)) {
        setError(err);
      }
    }
  }, [setError]);

  const handleDirectorySelect = useCallback(
    async (path: string) => {
      if (!directoryPicker) {
        return;
      }
      try {
        dispatch({ type: "CLEAR_ERROR" });
        const handle = await resolveDirectoryHandle(
          directoryPicker.browseRoot,
          path,
        );
        await selectRepo(handle, directoryPicker.mode === "new");
      } catch (err) {
        setError(err);
      }
    },
    [directoryPicker, selectRepo, setError],
  );

  const refreshDirectoryList = useCallback(async () => {
    if (!directoryPicker) {
      return;
    }
    const directories =
      directoryPicker.mode === "new"
        ? await listAllDirectories(directoryPicker.browseRoot)
        : await listVisibleDirectories(directoryPicker.browseRoot);
    dispatch({ type: "SET_DIRECTORIES", directories });
  }, [directoryPicker]);

  const handleDirectoryCreate = useCallback(
    async (name: string) => {
      if (!directoryPicker) {
        return;
      }
      try {
        dispatch({ type: "CLEAR_ERROR" });
        await createDirectory(directoryPicker.browseRoot, name);
        await refreshDirectoryList();
      } catch (err) {
        setError(err);
      }
    },
    [directoryPicker, refreshDirectoryList, setError],
  );

  const handleDirectoryRename = useCallback(
    async (path: string, newName: string) => {
      if (!directoryPicker) {
        return;
      }
      try {
        dispatch({ type: "CLEAR_ERROR" });
        await renameEntry(directoryPicker.browseRoot, path, newName);
        await refreshDirectoryList();
      } catch (err) {
        setError(err);
      }
    },
    [directoryPicker, refreshDirectoryList, setError],
  );

  const handleOpenFile = useCallback(
    async (path: string, name: string) => {
      try {
        await openFile(path, name);
      } catch (err) {
        setError(err);
      }
    },
    [openFile, setError],
  );

  const handleSave = useCallback(
    async (path?: string) => {
      if (!explorer) {
        return;
      }
      try {
        dispatch({ type: "CLEAR_ERROR" });
        const { json, name } = await saveSceneFromExcalidraw();
        const targetPath =
          path ??
          explorer.activeFile?.path ??
          `${name.replace(/\.excalidraw$/, "") || "drawing"}.excalidraw`;
        await writeFileText(explorer.repo.rootHandle, targetPath, json);
        dispatch({
          type: "SET_ACTIVE_FILE",
          activeFile: {
            path: targetPath,
            name: targetPath.split("/").pop()!,
          },
        });
        await refreshTree(explorer.repo.rootHandle);
      } catch (err) {
        setError(err);
      }
    },
    [explorer, refreshTree, setError],
  );

  const handleCommit = useCallback(
    async (path: string) => {
      if (!explorer) {
        return;
      }
      try {
        dispatch({ type: "CLEAR_ERROR" });
        await commitFile(explorer.repo.rootHandle, path);
        await refreshTree(explorer.repo.rootHandle);
      } catch (err) {
        setError(err);
      }
    },
    [explorer, refreshTree, setError],
  );

  const handleDiscard = useCallback(
    async (path: string) => {
      if (!explorer) {
        return;
      }
      if (
        !window.confirm(
          "Discard local changes to this file? This cannot be undone.",
        )
      ) {
        return;
      }
      try {
        dispatch({ type: "CLEAR_ERROR" });
        await discardFileChanges(explorer.repo.rootHandle, path);
        await refreshTree(explorer.repo.rootHandle);
        if (explorer.activeFile?.path === path) {
          await openFile(path, explorer.activeFile.name);
        }
      } catch (err) {
        setError(err);
      }
    },
    [explorer, openFile, refreshTree, setError],
  );

  const handleCheckout = useCallback(
    async (path: string) => {
      if (!explorer) {
        return;
      }
      try {
        dispatch({ type: "CLEAR_ERROR" });
        const history = await listFileHistory(explorer.repo.rootHandle, path);
        if (history.length === 0) {
          dispatch({
            type: "SET_ERROR",
            error: "No committed versions found for this file.",
          });
          return;
        }

        const options = history
          .slice(0, 10)
          .map(
            (h, i) =>
              `${i + 1}. ${new Date(h.timestamp).toLocaleString()} — ${h.message}`,
          )
          .join("\n");

        const choice = window.prompt(
          `Select a version to checkout (1-${Math.min(history.length, 10)}):\n\n${options}`,
          "1",
        );
        if (!choice) {
          return;
        }

        const index = Number.parseInt(choice, 10) - 1;
        const entry = history[index];
        if (!entry) {
          dispatch({ type: "SET_ERROR", error: "Invalid selection" });
          return;
        }

        if (
          !window.confirm(
            "Checkout this version? Uncommitted changes will be overwritten.",
          )
        ) {
          return;
        }

        await checkoutFileVersion(explorer.repo.rootHandle, path, entry.oid);
        await refreshTree(explorer.repo.rootHandle);
        if (explorer.activeFile?.path === path) {
          await openFile(path, explorer.activeFile.name);
        }
      } catch (err) {
        setError(err);
      }
    },
    [explorer, openFile, refreshTree, setError],
  );

  const handlePush = useCallback(async () => {
    if (!explorer) {
      return;
    }
    try {
      dispatch({ type: "PUSH_START" });
      let remoteUrl = await getRemoteUrl(explorer.repo.rootHandle);
      if (!remoteUrl) {
        remoteUrl = window.prompt("Enter git remote URL (origin):") ?? "";
        if (!remoteUrl) {
          return;
        }
        await setRemoteUrl(explorer.repo.rootHandle, remoteUrl);
      }

      let credentials: { username: string; password: string } | undefined;
      const username = window.prompt("Git username (optional):") ?? "";
      const password = window.prompt("Git password / token (optional):") ?? "";
      if (username && password) {
        credentials = { username, password };
      }

      await forcePush(explorer.repo.rootHandle, remoteUrl, credentials);
    } catch (err) {
      setError(err);
    } finally {
      dispatch({ type: "PUSH_END" });
    }
  }, [explorer, setError]);

  const handleChangeRepo = useCallback(async () => {
    await clearRepoHandle();
    dispatch({ type: "GO_SETUP" });
  }, []);

  const handleCreateFile = useCallback(
    async (_parentPath: string, name: string) => {
      if (!explorer) {
        return;
      }
      const fileName = name.endsWith(".excalidraw") ? name : `${name}.excalidraw`;
      try {
        dispatch({ type: "CLEAR_ERROR" });
        await writeFileText(
          explorer.repo.rootHandle,
          fileName,
          EMPTY_EXCALIDRAW_FILE,
        );
        await refreshTree(explorer.repo.rootHandle);
      } catch (err) {
        setError(err);
      }
    },
    [explorer, refreshTree, setError],
  );

  const handleCreateDir = useCallback(
    async (_parentPath: string, name: string) => {
      if (!explorer) {
        return;
      }
      try {
        dispatch({ type: "CLEAR_ERROR" });
        await createDirectory(explorer.repo.rootHandle, name);
        await refreshTree(explorer.repo.rootHandle);
      } catch (err) {
        setError(err);
      }
    },
    [explorer, refreshTree, setError],
  );

  const handleDelete = useCallback(
    async (path: string, kind: FileNode["kind"]) => {
      if (!explorer) {
        return;
      }
      if (!window.confirm(`Delete this ${kind}?`)) {
        return;
      }
      try {
        dispatch({ type: "CLEAR_ERROR" });
        await deletePath(explorer.repo.rootHandle, path);
        if (explorer.activeFile?.path === path) {
          dispatch({ type: "SET_ACTIVE_FILE", activeFile: null });
        }
        await refreshTree(explorer.repo.rootHandle);
      } catch (err) {
        setError(err);
      }
    },
    [explorer, refreshTree, setError],
  );

  const handleRename = useCallback(
    async (path: string, newName: string) => {
      if (!explorer) {
        return;
      }
      try {
        dispatch({ type: "CLEAR_ERROR" });
        await renameEntry(explorer.repo.rootHandle, path, newName);
        await refreshTree(explorer.repo.rootHandle);
      } catch (err) {
        setError(err);
      }
    },
    [explorer, refreshTree, setError],
  );

  return {
    state,
    explorer,
    directoryPicker,
    dispatch,
    handleChooseExisting,
    handleStartNew,
    handleDirectorySelect,
    handleDirectoryCreate,
    handleDirectoryRename,
    handleOpenFile,
    handleSave,
    handleCommit,
    handleDiscard,
    handleCheckout,
    handlePush,
    handleChangeRepo,
    handleCreateFile,
    handleCreateDir,
    handleDelete,
    handleRename,
  };
}
