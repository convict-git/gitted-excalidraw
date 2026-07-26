import type { FileNode, RepoState } from "../lib/types";

export function createDirectoryHandle(name = "my-repo") {
  return { name } as FileSystemDirectoryHandle;
}

export function createRepo(overrides: Partial<RepoState> = {}): RepoState {
  return {
    rootHandle: createDirectoryHandle("my-repo"),
    rootName: "my-repo",
    isNewRepo: false,
    ...overrides,
  };
}

export function createFileNode(
  overrides: Partial<FileNode> & Pick<FileNode, "name" | "path" | "kind">,
): FileNode {
  return {
    ...overrides,
  };
}

export const sampleTree: FileNode[] = [
  createFileNode({
    name: "diagram.excalidraw",
    path: "diagram.excalidraw",
    kind: "file",
    status: "modified",
  }),
];
