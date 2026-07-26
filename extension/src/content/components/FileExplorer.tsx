import { useState } from "react";

import type { ActiveFile, FileNode, GitFileStatus } from "../../lib/types";

interface FileExplorerProps {
  repoName: string;
  tree: FileNode[];
  activeFile: ActiveFile | null;
  onOpen: (path: string, name: string) => void;
  onSave: (path?: string) => void;
  onCommit: (path: string) => void;
  onDiscard: (path: string) => void;
  onCheckout: (path: string) => void;
  onCreateFile: (parentPath: string, name: string) => void;
  onCreateDir: (parentPath: string, name: string) => void;
  onDelete: (path: string, kind: FileNode["kind"]) => void;
  onRename: (path: string, newName: string) => void;
  onPush: () => void;
  onChangeRepo: () => void;
  pushing: boolean;
}

export function FileExplorer({
  repoName,
  tree,
  activeFile,
  onOpen,
  onSave,
  onCommit,
  onDiscard,
  onCheckout,
  onCreateFile,
  onCreateDir,
  onDelete,
  onRename,
  onPush,
  onChangeRepo,
  pushing,
}: FileExplorerProps) {
  const [newName, setNewName] = useState("");
  const [createKind, setCreateKind] = useState<"file" | "directory" | null>(
    null
  );

  return (
    <div className="gitted-explorer">
      <div className="gitted-header-row">
        <div>
          <div className="gitted-title">gitted-excalidraw</div>
          <div className="gitted-repo-name">by {repoName}</div>
        </div>
        <button
          className="gitted-icon-btn gitted-push-btn"
          onClick={onPush}
          disabled={pushing}
          title="Force push"
        >
          {pushing ? "…" : "⬆"}
        </button>
      </div>

      <div className="gitted-toolbar">
        <button
          className="gitted-btn gitted-btn-small"
          onClick={() => setCreateKind("file")}
        >
          + File
        </button>
        <button
          className="gitted-btn gitted-btn-small"
          onClick={() => setCreateKind("directory")}
        >
          + Folder
        </button>
        <button
          className="gitted-btn gitted-btn-small"
          onClick={() => onSave(activeFile?.path)}
          disabled={!activeFile}
        >
          Save
        </button>
        <button className="gitted-btn gitted-btn-small" onClick={onChangeRepo}>
          Change repo
        </button>
      </div>

      {createKind && (
        <div className="gitted-inline-form">
          <input
            className="gitted-input"
            placeholder={
              createKind === "file" ? "drawing.excalidraw" : "folder-name"
            }
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            autoFocus
          />
          <button
            className="gitted-btn gitted-btn-small"
            disabled={!newName.trim()}
            onClick={() => {
              const name = newName.trim();
              if (createKind === "file") {
                onCreateFile("", name);
              } else {
                onCreateDir("", name);
              }
              setNewName("");
              setCreateKind(null);
            }}
          >
            Create
          </button>
          <button
            className="gitted-btn gitted-btn-small"
            onClick={() => {
              setCreateKind(null);
              setNewName("");
            }}
          >
            Cancel
          </button>
        </div>
      )}

      <ul className="gitted-tree">
        {tree.map((node) => (
          <TreeNode
            key={node.path}
            node={node}
            depth={0}
            activeFile={activeFile}
            onOpen={onOpen}
            onCommit={onCommit}
            onDiscard={onDiscard}
            onCheckout={onCheckout}
            onDelete={onDelete}
            onRename={onRename}
          />
        ))}
        {tree.length === 0 && (
          <li className="gitted-empty">No .excalidraw files yet.</li>
        )}
      </ul>
    </div>
  );
}

function TreeNode({
  node,
  depth,
  activeFile,
  onOpen,
  onCommit,
  onDiscard,
  onCheckout,
  onDelete,
  onRename,
}: {
  node: FileNode;
  depth: number;
  activeFile: ActiveFile | null;
  onOpen: (path: string, name: string) => void;
  onCommit: (path: string) => void;
  onDiscard: (path: string) => void;
  onCheckout: (path: string) => void;
  onDelete: (path: string, kind: FileNode["kind"]) => void;
  onRename: (path: string, newName: string) => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(node.name);
  const isActive = activeFile?.path === node.path;
  const showActions = node.kind === "file" && node.status !== "clean";

  if (node.kind === "directory") {
    return (
      <li>
        <div className="gitted-tree-dir" style={{ paddingLeft: depth * 12 }}>
          📁 {node.name}
        </div>
        <ul>
          {node.children?.map((child) => (
            <TreeNode
              key={child.path}
              node={child}
              depth={depth + 1}
              activeFile={activeFile}
              onOpen={onOpen}
              onCommit={onCommit}
              onDiscard={onDiscard}
              onCheckout={onCheckout}
              onDelete={onDelete}
              onRename={onRename}
            />
          ))}
        </ul>
      </li>
    );
  }

  return (
    <li>
      <div
        className={`gitted-tree-file ${isActive ? "active" : ""}`}
        style={{ paddingLeft: depth * 12 }}
      >
        <button
          className="gitted-file-btn"
          onClick={() => onOpen(node.path, node.name)}
        >
          <StatusDot status={node.status} />
          {node.name}
        </button>

        <div className="gitted-file-actions">
          {showActions && (
            <>
              <button
                className="gitted-btn gitted-btn-tiny"
                onClick={() => onCommit(node.path)}
                title="Commit"
              >
                commit
              </button>
              <button
                className="gitted-btn gitted-btn-tiny gitted-btn-danger"
                onClick={() => onDiscard(node.path)}
                title="Discard changes"
              >
                discard
              </button>
            </>
          )}
          <button
            className="gitted-btn gitted-btn-tiny"
            onClick={() => onCheckout(node.path)}
            title="Checkout version"
          >
            history
          </button>
          <button
            className="gitted-btn gitted-btn-tiny"
            onClick={() => setRenaming(true)}
          >
            rename
          </button>
          <button
            className="gitted-btn gitted-btn-tiny gitted-btn-danger"
            onClick={() => onDelete(node.path, node.kind)}
          >
            delete
          </button>
        </div>
      </div>

      {renaming && (
        <div
          className="gitted-inline-form"
          style={{ paddingLeft: depth * 12 + 8 }}
        >
          <input
            className="gitted-input"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            autoFocus
          />
          <button
            className="gitted-btn gitted-btn-small"
            onClick={() => {
              if (renameValue.trim()) {
                onRename(node.path, renameValue.trim());
              }
              setRenaming(false);
            }}
          >
            Save
          </button>
        </div>
      )}
    </li>
  );
}

function StatusDot({ status }: { status?: GitFileStatus }) {
  const color =
    status === "modified"
      ? "#f59e0b"
      : status === "untracked"
      ? "#3b82f6"
      : status === "deleted"
      ? "#ef4444"
      : "#22c55e";
  return (
    <span
      className="gitted-status-dot"
      style={{ backgroundColor: color }}
      title={status ?? "clean"}
    />
  );
}
