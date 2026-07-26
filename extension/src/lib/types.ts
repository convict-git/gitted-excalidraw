export type GitFileStatus = "clean" | "modified" | "untracked" | "deleted";

export interface FileNode {
  name: string;
  path: string;
  kind: "file" | "directory";
  children?: FileNode[];
  status?: GitFileStatus;
}

export interface RepoState {
  rootHandle: FileSystemDirectoryHandle;
  rootName: string;
  isNewRepo: boolean;
}

export interface ActiveFile {
  path: string;
  name: string;
}

export const BRIDGE_SOURCE = "gitted-excalidraw";

export const STORAGE_KEYS = {
  repoHandle: "repoDirectoryHandle",
  repoName: "repoDirectoryName",
  isNewRepo: "isNewRepo",
} as const;
