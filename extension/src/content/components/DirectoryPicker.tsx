import { useState } from "react";

import type { FileNode } from "../../lib/types";

interface DirectoryPickerProps {
  title: string;
  rootFolderName?: string;
  directories: FileNode[];
  allowCreate?: boolean;
  allowSelectRoot?: boolean;
  onSelect: (path: string) => void;
  onCreate?: (name: string) => void;
  onRename?: (path: string, newName: string) => void;
  onBack: () => void;
}

export function DirectoryPicker({
  title,
  rootFolderName,
  directories,
  allowCreate = false,
  allowSelectRoot = false,
  onSelect,
  onCreate,
  onRename,
  onBack,
}: DirectoryPickerProps) {
  const [newDirName, setNewDirName] = useState("");
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const flatDirs = flattenDirectories(directories);

  return (
    <div className="gitted-dir-picker">
      <div className="gitted-header-row">
        <button className="gitted-icon-btn" onClick={onBack} title="Back">
          ←
        </button>
        <h3 className="gitted-panel-title">{title}</h3>
      </div>

      {allowCreate && (
        <div className="gitted-inline-form">
          <input
            className="gitted-input"
            placeholder="New folder name"
            value={newDirName}
            onChange={(e) => setNewDirName(e.target.value)}
          />
          <button
            className="gitted-btn gitted-btn-small"
            disabled={!newDirName.trim()}
            onClick={() => {
              onCreate?.(newDirName.trim());
              setNewDirName("");
            }}
          >
            Create
          </button>
        </div>
      )}

      {allowSelectRoot && rootFolderName && (
        <button
          className="gitted-dir-select gitted-dir-select-root"
          onClick={() => onSelect("")}
        >
          📁 Use &ldquo;{rootFolderName}&rdquo;
        </button>
      )}

      <ul className="gitted-dir-list">
        {flatDirs.map((dir) => (
          <li key={dir.path} className="gitted-dir-item">
            {renamingPath === dir.path ? (
              <div className="gitted-inline-form">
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
                      onRename?.(dir.path, renameValue.trim());
                    }
                    setRenamingPath(null);
                  }}
                >
                  Save
                </button>
              </div>
            ) : (
              <>
                <button
                  className="gitted-dir-select"
                  onClick={() => onSelect(dir.path)}
                >
                  📁 {dir.path}
                </button>
                <button
                  className="gitted-btn gitted-btn-small"
                  onClick={() => {
                    setRenamingPath(dir.path);
                    setRenameValue(dir.name);
                  }}
                >
                  Rename
                </button>
              </>
            )}
          </li>
        ))}
        {flatDirs.length === 0 && !allowSelectRoot && (
          <li className="gitted-empty">No directories found.</li>
        )}
      </ul>
    </div>
  );
}

function flattenDirectories(
  nodes: FileNode[],
  acc: FileNode[] = []
): FileNode[] {
  for (const node of nodes) {
    acc.push(node);
    if (node.children?.length) {
      flattenDirectories(node.children, acc);
    }
  }
  return acc;
}
