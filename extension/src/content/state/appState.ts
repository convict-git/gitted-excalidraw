import type { ActiveFile, FileNode, RepoState } from "../../lib/types";

export type DirectoryPickerMode = "existing" | "new";

export type AppPhase =
  | { type: "setup" }
  | {
      type: "directory-picker";
      mode: DirectoryPickerMode;
      browseRoot: FileSystemDirectoryHandle;
      directories: FileNode[];
    }
  | {
      type: "explorer";
      repo: RepoState;
      tree: FileNode[];
      activeFile: ActiveFile | null;
    };

export interface AppState {
  phase: AppPhase;
  error: string | null;
  pushing: boolean;
}

export type AppAction =
  | { type: "CLEAR_ERROR" }
  | { type: "SET_ERROR"; error: string }
  | { type: "GO_SETUP" }
  | {
      type: "SHOW_DIRECTORY_PICKER";
      mode: DirectoryPickerMode;
      browseRoot: FileSystemDirectoryHandle;
      directories: FileNode[];
    }
  | { type: "SET_DIRECTORIES"; directories: FileNode[] }
  | {
      type: "ENTER_EXPLORER";
      repo: RepoState;
      tree: FileNode[];
      activeFile?: ActiveFile | null;
    }
  | { type: "SET_TREE"; tree: FileNode[] }
  | { type: "SET_ACTIVE_FILE"; activeFile: ActiveFile | null }
  | { type: "PUSH_START" }
  | { type: "PUSH_END" };

export const initialAppState: AppState = {
  phase: { type: "setup" },
  error: null,
  pushing: false,
};

export function appReducer(state: AppState, action: AppAction): AppState {
  switch (action.type) {
    case "CLEAR_ERROR":
      return { ...state, error: null };

    case "SET_ERROR":
      return { ...state, error: action.error };

    case "GO_SETUP":
      return {
        ...state,
        phase: { type: "setup" },
        error: null,
        pushing: false,
      };

    case "SHOW_DIRECTORY_PICKER":
      return {
        ...state,
        phase: {
          type: "directory-picker",
          mode: action.mode,
          browseRoot: action.browseRoot,
          directories: action.directories,
        },
        error: null,
      };

    case "SET_DIRECTORIES":
      if (state.phase.type !== "directory-picker") {
        return state;
      }
      return {
        ...state,
        phase: { ...state.phase, directories: action.directories },
      };

    case "ENTER_EXPLORER":
      return {
        ...state,
        phase: {
          type: "explorer",
          repo: action.repo,
          tree: action.tree,
          activeFile: action.activeFile ?? null,
        },
        error: null,
        pushing: false,
      };

    case "SET_TREE":
      if (state.phase.type !== "explorer") {
        return state;
      }
      return {
        ...state,
        phase: { ...state.phase, tree: action.tree },
      };

    case "SET_ACTIVE_FILE":
      if (state.phase.type !== "explorer") {
        return state;
      }
      return {
        ...state,
        phase: { ...state.phase, activeFile: action.activeFile },
      };

    case "PUSH_START":
      return { ...state, pushing: true, error: null };

    case "PUSH_END":
      return { ...state, pushing: false };

    default:
      return state;
  }
}

export function getExplorerPhase(
  state: AppState,
): Extract<AppPhase, { type: "explorer" }> | null {
  return state.phase.type === "explorer" ? state.phase : null;
}

export function getDirectoryPickerPhase(
  state: AppState,
): Extract<AppPhase, { type: "directory-picker" }> | null {
  return state.phase.type === "directory-picker" ? state.phase : null;
}
