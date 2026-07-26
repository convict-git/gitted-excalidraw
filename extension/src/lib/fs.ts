import type { FileNode } from "./types";

const EXCALIDRAW_EXT = ".excalidraw";

function asDirectory(
  handle: FileSystemHandle,
): FileSystemDirectoryHandle {
  return handle as FileSystemDirectoryHandle;
}

function asFile(handle: FileSystemHandle): FileSystemFileHandle {
  return handle as FileSystemFileHandle;
}

export function isExcalidrawFile(name: string): boolean {
  return name.endsWith(EXCALIDRAW_EXT);
}

export async function pathExists(
  root: FileSystemDirectoryHandle,
  path: string,
): Promise<boolean> {
  try {
    await resolvePath(root, path);
    return true;
  } catch {
    return false;
  }
}

export async function resolvePath(
  root: FileSystemDirectoryHandle,
  path: string,
): Promise<FileSystemFileHandle | FileSystemDirectoryHandle> {
  const normalized = path.replace(/\\/g, "/").replace(/^\/+/, "");
  if (normalized === "" || normalized === ".") {
    return root;
  }

  const parts = normalized.split("/").filter(Boolean);
  let current: FileSystemDirectoryHandle = root;

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]!;
    const isLast = i === parts.length - 1;

    if (isLast && !path.endsWith("/")) {
      try {
        return await current.getFileHandle(part);
      } catch {
        return await current.getDirectoryHandle(part);
      }
    }

    current = await current.getDirectoryHandle(part);
  }

  return current;
}

export async function readFileText(
  root: FileSystemDirectoryHandle,
  path: string,
): Promise<string> {
  const handle = (await resolvePath(root, path)) as FileSystemFileHandle;
  const file = await handle.getFile();
  return file.text();
}

export async function readFileBytes(
  root: FileSystemDirectoryHandle,
  path: string,
): Promise<Uint8Array> {
  const handle = (await resolvePath(root, path)) as FileSystemFileHandle;
  const file = await handle.getFile();
  return new Uint8Array(await file.arrayBuffer());
}

export async function writeFileText(
  root: FileSystemDirectoryHandle,
  path: string,
  content: string,
): Promise<void> {
  const parts = path.split("/").filter(Boolean);
  const fileName = parts.pop();
  if (!fileName) {
    throw new Error("Invalid file path");
  }

  let current = root;
  for (const part of parts) {
    current = await current.getDirectoryHandle(part, { create: true });
  }

  const fileHandle = await current.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

export async function writeFileBytes(
  root: FileSystemDirectoryHandle,
  path: string,
  data: Uint8Array | ArrayBuffer,
): Promise<void> {
  const parts = path.split("/").filter(Boolean);
  const fileName = parts.pop();
  if (!fileName) {
    throw new Error("Invalid file path");
  }

  let current = root;
  for (const part of parts) {
    current = await current.getDirectoryHandle(part, { create: true });
  }

  const fileHandle = await current.getFileHandle(fileName, { create: true });
  const writable = await fileHandle.createWritable();
  const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data);
  await writable.write(bytes);
  await writable.close();
}

export async function deletePath(
  root: FileSystemDirectoryHandle,
  path: string,
): Promise<void> {
  const parts = path.split("/").filter(Boolean);
  const name = parts.pop();
  if (!name) {
    throw new Error("Invalid path");
  }

  let parent = root;
  for (const part of parts) {
    parent = await parent.getDirectoryHandle(part);
  }

  const isFile = await parent
    .getFileHandle(name)
    .then(() => true)
    .catch(() => false);
  await parent.removeEntry(name, { recursive: !isFile });
}

export async function createDirectory(
  root: FileSystemDirectoryHandle,
  path: string,
): Promise<void> {
  const parts = path.split("/").filter(Boolean);
  let current = root;
  for (const part of parts) {
    current = await current.getDirectoryHandle(part, { create: true });
  }
}

export async function renameEntry(
  root: FileSystemDirectoryHandle,
  oldPath: string,
  newName: string,
): Promise<void> {
  const parts = oldPath.split("/").filter(Boolean);
  const oldName = parts.pop();
  if (!oldName) {
    throw new Error("Invalid path");
  }

  let parent = root;
  for (const part of parts) {
    parent = await parent.getDirectoryHandle(part);
  }

  const oldHandle = await parent.getFileHandle(oldName).catch(async () => {
    return parent.getDirectoryHandle(oldName);
  });

  if ("getFile" in oldHandle) {
    const file = await oldHandle.getFile();
    const content = await file.text();
    const newPath = [...parts, newName].join("/");
    await writeFileText(root, newPath, content);
    await parent.removeEntry(oldName);
    return;
  }

  const newDir = await parent.getDirectoryHandle(newName, { create: true });
  const oldDir = oldHandle as FileSystemDirectoryHandle;
  for await (const [entryName, handle] of oldDir.entries()) {
    if (handle.kind === "file") {
      const file = await asFile(handle).getFile();
      const content = await file.text();
      const dest = await newDir.getFileHandle(entryName, { create: true });
      const writable = await dest.createWritable();
      await writable.write(content);
      await writable.close();
    } else {
      await createDirectory(newDir, entryName);
    }
  }
  await parent.removeEntry(oldName, { recursive: true });
}

export async function hasGitDir(
  dir: FileSystemDirectoryHandle,
): Promise<boolean> {
  try {
    await dir.getDirectoryHandle(".git");
    return true;
  } catch {
    return false;
  }
}

export async function listDirectory(
  dir: FileSystemDirectoryHandle,
  basePath = "",
): Promise<FileNode[]> {
  const nodes: FileNode[] = [];

  for await (const [name, handle] of dir.entries()) {
    if (name.startsWith(".")) {
      continue;
    }

    const path = basePath ? `${basePath}/${name}` : name;

    if (handle.kind === "directory") {
      const children = await listDirectory(asDirectory(handle), path);
      nodes.push({
        name,
        path,
        kind: "directory",
        children,
      });
    } else if (isExcalidrawFile(name)) {
      nodes.push({ name, path, kind: "file" });
    }
  }

  nodes.sort((a, b) => {
    if (a.kind !== b.kind) {
      return a.kind === "directory" ? -1 : 1;
    }
    return a.name.localeCompare(b.name);
  });

  return nodes;
}

export async function isVisibleDirectory(
  dir: FileSystemDirectoryHandle,
): Promise<boolean> {
  if (await hasGitDir(dir)) {
    return true;
  }

  for await (const [name, handle] of dir.entries()) {
    if (handle.kind === "directory" && !name.startsWith(".")) {
      if (await isVisibleDirectory(asDirectory(handle))) {
        return true;
      }
    }
  }

  return false;
}

export async function listVisibleDirectories(
  dir: FileSystemDirectoryHandle,
  basePath = "",
): Promise<FileNode[]> {
  const nodes: FileNode[] = [];

  for await (const [name, handle] of dir.entries()) {
    if (handle.kind !== "directory" || name.startsWith(".")) {
      continue;
    }

    const path = basePath ? `${basePath}/${name}` : name;
    if (await isVisibleDirectory(asDirectory(handle))) {
      nodes.push({
        name,
        path,
        kind: "directory",
        children: [],
      });
    }
  }

  return nodes.sort((a, b) => a.name.localeCompare(b.name));
}

export async function listAllDirectories(
  dir: FileSystemDirectoryHandle,
  basePath = "",
): Promise<FileNode[]> {
  const nodes: FileNode[] = [];

  for await (const [name, handle] of dir.entries()) {
    if (handle.kind !== "directory" || name.startsWith(".")) {
      continue;
    }

    const path = basePath ? `${basePath}/${name}` : name;
    nodes.push({
      name,
      path,
      kind: "directory",
      children: await listAllDirectories(asDirectory(handle), path),
    });
  }

  return nodes.sort((a, b) => a.name.localeCompare(b.name));
}

export function createFsAdapter(root: FileSystemDirectoryHandle) {
  const symlinks = new Map<string, string>();

  const normalize = (filepath: string) => {
    const cleaned = filepath.replace(/\\/g, "/").replace(/^\/+/, "");
    return cleaned === "." ? "" : cleaned;
  };

  const wantsUtf8 = (options?: string | { encoding?: string }) => {
    if (options === "utf8") {
      return true;
    }
    return (
      typeof options === "object" &&
      options !== null &&
      options.encoding === "utf8"
    );
  };

  const makeStat = (
    kind: "file" | "directory" | "symlink",
    fileMeta?: { size: number; mtimeMs: number },
  ) => {
    const mtimeMs = fileMeta?.mtimeMs ?? Date.now();
    const mtime = new Date(mtimeMs);
    return {
      isFile: () => kind === "file",
      isDirectory: () => kind === "directory",
      isSymbolicLink: () => kind === "symlink",
      mode:
        kind === "file"
          ? 0o100644
          : kind === "directory"
            ? 0o040755
            : 0o120000,
      mtimeMs,
      ctimeMs: mtimeMs,
      mtime,
      ctime: mtime,
      dev: 0,
      ino: 0,
      uid: 0,
      gid: 0,
      size: fileMeta?.size ?? 0,
    };
  };

  const enoent = (filepath: string) => {
    const err = new Error(`ENOENT: ${filepath}`) as Error & { code: string };
    err.code = "ENOENT";
    return err;
  };

  const getParent = async (filepath: string) => {
    const parts = normalize(filepath).split("/").filter(Boolean);
    const name = parts.pop();
    if (!name) {
      return { parent: root, name: "" };
    }
    let parent = root;
    for (const part of parts) {
      parent = await parent.getDirectoryHandle(part);
    }
    return { parent, name };
  };

  return {
    promises: {
      async readFile(
        filepath: string,
        options?: string | { encoding?: string },
      ) {
        const path = normalize(filepath);
        try {
          return wantsUtf8(options)
            ? await readFileText(root, path)
            : await readFileBytes(root, path);
        } catch {
          throw enoent(filepath);
        }
      },
      async writeFile(filepath: string, data: Uint8Array | string) {
        const path = normalize(filepath);
        if (typeof data === "string") {
          await writeFileText(root, path, data);
          return;
        }
        await writeFileBytes(root, path, data);
      },
      async mkdir(filepath: string) {
        await createDirectory(root, normalize(filepath));
      },
      async rmdir(filepath: string) {
        const { parent, name } = await getParent(filepath);
        if (name) {
          await parent.removeEntry(name, { recursive: true });
        }
      },
      async readdir(filepath: string) {
        const path = normalize(filepath);
        const dir =
          path === ""
            ? root
            : ((await resolvePath(root, path)) as FileSystemDirectoryHandle);
        const entries: string[] = [];
        for await (const [name] of dir.entries()) {
          entries.push(name);
        }
        return entries;
      },
      async stat(filepath: string) {
        const path = normalize(filepath);
        if (path === "") {
          return makeStat("directory");
        }
        if (symlinks.has(path)) {
          return makeStat("symlink");
        }
        try {
          const resolved = await resolvePath(root, path);
          const isFile = "getFile" in resolved;
          if (isFile) {
            const file = await (resolved as FileSystemFileHandle).getFile();
            return makeStat("file", {
              size: file.size,
              mtimeMs: file.lastModified,
            });
          }
          return makeStat("directory");
        } catch {
          try {
            await resolvePath(root, `${path}/`);
            return makeStat("directory");
          } catch {
            throw enoent(filepath);
          }
        }
      },
      async lstat(filepath: string) {
        return this.stat(filepath);
      },
      async unlink(filepath: string) {
        const path = normalize(filepath);
        symlinks.delete(path);
        await deletePath(root, path);
      },
      async readlink(filepath: string) {
        const path = normalize(filepath);
        const target = symlinks.get(path);
        if (target === undefined) {
          throw enoent(filepath);
        }
        return target;
      },
      async symlink(target: string, filepath: string) {
        symlinks.set(normalize(filepath), target);
      },
    },
  };
}
