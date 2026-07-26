import { createFsAdapter } from "./fs";

const REQUIRED_FS_METHODS = [
  "readFile",
  "writeFile",
  "mkdir",
  "rmdir",
  "unlink",
  "stat",
  "lstat",
  "readdir",
  "readlink",
  "symlink",
] as const;

function createRootWithWritableFiles(): {
  root: FileSystemDirectoryHandle;
  files: Map<string, Uint8Array>;
} {
  const files = new Map<string, Uint8Array>();
  const dirs = new Set<string>([""]);

  const makeFileHandle = (path: string) => ({
    kind: "file" as const,
    async getFile() {
      const data = files.get(path) ?? new Uint8Array();
      return {
        size: data.byteLength,
        lastModified: 1_700_000_000_000,
        async arrayBuffer() {
          return data.slice().buffer;
        },
        async text() {
          return new TextDecoder().decode(data);
        },
      } as File;
    },
    async createWritable() {
      let data = files.get(path)?.slice() ?? new Uint8Array();
      return {
        async write(chunk: string | Uint8Array | ArrayBuffer) {
          if (typeof chunk === "string") {
            data = new TextEncoder().encode(chunk);
            return;
          }
          data =
            chunk instanceof Uint8Array
              ? chunk.slice()
              : new Uint8Array(chunk);
        },
        async close() {
          files.set(path, data);
        },
      };
    },
  });

  const makeDirHandle = (dirPath: string) => ({
    kind: "directory" as const,
    async getFileHandle(name: string, options?: { create?: boolean }) {
      const path = dirPath ? `${dirPath}/${name}` : name;
      if (!files.has(path) && !options?.create) {
        throw new DOMException("NotFound", "NotFoundError");
      }
      return makeFileHandle(path);
    },
    async getDirectoryHandle(name: string, options?: { create?: boolean }) {
      const path = dirPath ? `${dirPath}/${name}` : name;
      if (!dirs.has(path) && !options?.create) {
        throw new DOMException("NotFound", "NotFoundError");
      }
      dirs.add(path);
      return makeDirHandle(path);
    },
    entries: async function* () {
      const prefix = dirPath ? `${dirPath}/` : "";
      const seen = new Set<string>();
      for (const path of [...files.keys(), ...dirs.keys()]) {
        if (path === dirPath || !path.startsWith(prefix)) {
          continue;
        }
        const rest = path.slice(prefix.length);
        const name = rest.split("/")[0]!;
        if (!rest || seen.has(name)) {
          continue;
        }
        seen.add(name);
        const childPath = prefix + name;
        if (files.has(childPath)) {
          yield [name, makeFileHandle(childPath)] as const;
        } else if (dirs.has(childPath)) {
          yield [name, makeDirHandle(childPath)] as const;
        }
      }
    },
  });

  const root = makeDirHandle("") as unknown as FileSystemDirectoryHandle;

  return { root, files };
}

function createRootWithGitConfig(content: string): FileSystemDirectoryHandle {
  const configHandle = {
    kind: "file" as const,
    name: "config",
    async getFile() {
      const bytes = new TextEncoder().encode(content);
      return {
        size: content.length,
        lastModified: 1_700_000_000_000,
        text: async () => content,
        arrayBuffer: async () => bytes.slice().buffer,
      } as File;
    },
  };

  const gitDir = {
    kind: "directory" as const,
    async getFileHandle(name: string) {
      if (name === "config") {
        return configHandle;
      }
      throw new DOMException("NotFound", "NotFoundError");
    },
    async getDirectoryHandle() {
      throw new DOMException("NotFound", "NotFoundError");
    },
    entries: async function* () {
      yield ["config", configHandle] as const;
    },
  };

  return {
    kind: "directory" as const,
    async getDirectoryHandle(name: string) {
      if (name === ".git") {
        return gitDir;
      }
      throw new DOMException("NotFound", "NotFoundError");
    },
    async getFileHandle() {
      throw new DOMException("NotFound", "NotFoundError");
    },
    entries: async function* () {
      yield [".git", gitDir] as const;
    },
  } as FileSystemDirectoryHandle;
}

describe("createFsAdapter", () => {
  const root = { name: "test-repo" } as FileSystemDirectoryHandle;

  it("exposes all methods required by isomorphic-git", () => {
    const fs = createFsAdapter(root);

    for (const method of REQUIRED_FS_METHODS) {
      expect(typeof fs.promises[method]).toBe("function");
    }
  });

  it("stat throws ENOENT with err.code for missing paths", async () => {
    const fs = createFsAdapter(root);

    await expect(fs.promises.stat(".git/config")).rejects.toMatchObject({
      code: "ENOENT",
    });
  });

  it("readFile throws ENOENT with err.code for missing paths", async () => {
    const fs = createFsAdapter(root);

    await expect(fs.promises.readFile(".git/config")).rejects.toMatchObject({
      code: "ENOENT",
    });
  });

  it("readFile returns a string when utf8 encoding is requested", async () => {
    const config = "[core]\n\trepositoryformatversion = 0\n";
    const fs = createFsAdapter(createRootWithGitConfig(config));

    const asString = await fs.promises.readFile(".git/config", "utf8");
    const asObject = await fs.promises.readFile(".git/config", {
      encoding: "utf8",
    });
    const asBinary = await fs.promises.readFile(".git/config");

    expect(asString).toBe(config);
    expect(asObject).toBe(config);
    expect(ArrayBuffer.isView(asBinary)).toBe(true);
    expect(asString.split("\n")[0]).toBe("[core]");
  });

  it("stat returns isomorphic-git-compatible stat objects", async () => {
    const config = "{}";
    const fs = createFsAdapter(createRootWithGitConfig(config));

    const fileStat = await fs.promises.stat(".git/config");
    expect(fileStat.isFile()).toBe(true);
    expect(fileStat.isDirectory()).toBe(false);
    expect(fileStat.isSymbolicLink()).toBe(false);
    expect(fileStat.mtime).toBeInstanceOf(Date);
    expect(fileStat.ctime).toBeInstanceOf(Date);
    expect(typeof fileStat.size).toBe("number");

    await fs.promises.symlink("target", ".git/HEAD");
    const linkStat = await fs.promises.lstat(".git/HEAD");
    expect(linkStat.isSymbolicLink()).toBe(true);
    expect(linkStat.isFile()).toBe(false);
    expect(linkStat.isDirectory()).toBe(false);
  });

  it("stat treats '.' and '/' as the repo root", async () => {
    const { root } = createRootWithWritableFiles();
    const fs = createFsAdapter(root);

    for (const path of [".", "/", ""]) {
      const stat = await fs.promises.stat(path);
      expect(stat.isDirectory()).toBe(true);
      expect(stat.isFile()).toBe(false);
      expect(stat.isSymbolicLink()).toBe(false);
    }
  });

  it("preserves binary data across writeFile and readFile", async () => {
    const { root, files } = createRootWithWritableFiles();
    const fs = createFsAdapter(root);
    const binary = new Uint8Array([0x00, 0x44, 0x49, 0x52, 0x43, 0xff, 0xfe]);

    await fs.promises.writeFile(".git/index", binary);
    const readBack = await fs.promises.readFile(".git/index");

    expect(readBack).toBeInstanceOf(Uint8Array);
    expect(Array.from(readBack as Uint8Array)).toEqual(Array.from(binary));
    expect(files.get(".git/index")).toEqual(binary);
  });
});
