import git from "isomorphic-git";
import http from "isomorphic-git/http/web";

import { createFsAdapter } from "./fs";
import { toHttpRemoteUrl } from "./git-remotes";
import type { GitFileStatus } from "./types";

const MAIN_BRANCH = "main";

function formatCommitMessage(filePath: string): string {
  const timestamp = new Date().toISOString();
  return `${timestamp} ${filePath}`;
}

export async function initRepo(
  root: FileSystemDirectoryHandle,
): Promise<void> {
  const fs = createFsAdapter(root);
  await git.init({ fs, dir: "/", defaultBranch: MAIN_BRANCH });
}

export async function ensureMainBranch(
  root: FileSystemDirectoryHandle,
): Promise<void> {
  const fs = createFsAdapter(root);
  const branches = await git.listBranches({ fs, dir: "/" });
  if (branches.length === 0) {
    await git.init({ fs, dir: "/", defaultBranch: MAIN_BRANCH });
    return;
  }
  if (!branches.includes(MAIN_BRANCH)) {
    const current = await git.currentBranch({ fs, dir: "/" });
    if (current) {
      await git.branch({ fs, dir: "/", ref: MAIN_BRANCH, checkout: true });
    }
  } else {
    await git.checkout({ fs, dir: "/", ref: MAIN_BRANCH });
  }
}

export async function getFileStatus(
  root: FileSystemDirectoryHandle,
  filePath: string,
): Promise<GitFileStatus> {
  const fs = createFsAdapter(root);
  const normalized = filePath.replace(/^\//, "");

  try {
    const statuses = await git.statusMatrix({ fs, dir: "/" });
    const entry = statuses.find(([path]) => path === normalized);
    if (!entry) {
      return "untracked";
    }

    const [, head, workdir, stage] = entry;
    if (head === 0 && workdir === 2) {
      return "untracked";
    }
    if (head === 1 && workdir === 2 && stage === 2) {
      return "clean";
    }
    if (head === 1 && workdir === 0) {
      return "deleted";
    }
    return "modified";
  } catch {
    return "untracked";
  }
}

export async function annotateTreeWithStatus(
  root: FileSystemDirectoryHandle,
  nodes: { path: string; kind: string; children?: unknown[]; status?: GitFileStatus }[],
): Promise<void> {
  for (const node of nodes) {
    if (node.kind === "file") {
      node.status = await getFileStatus(root, node.path);
    }
    if (node.children) {
      await annotateTreeWithStatus(
        root,
        node.children as typeof nodes,
      );
    }
  }
}

export async function commitFile(
  root: FileSystemDirectoryHandle,
  filePath: string,
): Promise<string> {
  const fs = createFsAdapter(root);
  await ensureMainBranch(root);

  const normalized = filePath.replace(/^\//, "");
  await git.add({ fs, dir: "/", filepath: normalized });
  const sha = await git.commit({
    fs,
    dir: "/",
    message: formatCommitMessage(normalized),
    author: {
      name: "gitted-excalidraw",
      email: "gitted-excalidraw@local",
    },
  });
  return sha;
}

export async function discardFileChanges(
  root: FileSystemDirectoryHandle,
  filePath: string,
): Promise<void> {
  const fs = createFsAdapter(root);
  const normalized = filePath.replace(/^\//, "");
  const status = await getFileStatus(root, normalized);

  if (status === "untracked") {
    const { deletePath } = await import("./fs");
    await deletePath(root, normalized);
    return;
  }

  await git.checkout({
    fs,
    dir: "/",
    ref: "HEAD",
    filepaths: [normalized],
    force: true,
  });
}

export async function checkoutFileVersion(
  root: FileSystemDirectoryHandle,
  filePath: string,
  commitOid: string,
): Promise<void> {
  const fs = createFsAdapter(root);
  const normalized = filePath.replace(/^\//, "");
  const { blob } = await git.readBlob({
    fs,
    dir: "/",
    oid: commitOid,
    filepath: normalized,
  });
  const { writeFileText } = await import("./fs");
  const content = new TextDecoder().decode(blob);
  await writeFileText(root, normalized, content);
}

export async function listFileHistory(
  root: FileSystemDirectoryHandle,
  filePath: string,
): Promise<{ oid: string; message: string; timestamp: number }[]> {
  const fs = createFsAdapter(root);
  const normalized = filePath.replace(/^\//, "");

  try {
    const commits = await git.log({ fs, dir: "/", ref: MAIN_BRANCH });
    const history: { oid: string; message: string; timestamp: number }[] = [];

    for (const commit of commits) {
      try {
        await git.readBlob({
          fs,
          dir: "/",
          oid: commit.oid,
          filepath: normalized,
        });
        history.push({
          oid: commit.oid,
          message: commit.commit.message,
          timestamp: commit.commit.author.timestamp * 1000,
        });
      } catch {
        // file not present in this commit
      }
    }

    return history;
  } catch {
    return [];
  }
}

export async function forcePush(
  root: FileSystemDirectoryHandle,
  remoteUrl: string,
  credentials?: { username: string; password: string },
): Promise<void> {
  const fs = createFsAdapter(root);
  await ensureMainBranch(root);

  const pushUrl = toHttpRemoteUrl(remoteUrl);

  const remotes = await git.listRemotes({ fs, dir: "/" });
  const origin = remotes.find((r) => r.remote === "origin");
  if (!origin) {
    await git.addRemote({ fs, dir: "/", remote: "origin", url: pushUrl });
  } else if (origin.url !== pushUrl) {
    await git.deleteRemote({ fs, dir: "/", remote: "origin" });
    await git.addRemote({ fs, dir: "/", remote: "origin", url: pushUrl });
  }

  await git.push({
    fs,
    http,
    dir: "/",
    remote: "origin",
    ref: MAIN_BRANCH,
    force: true,
    onAuth: credentials
      ? () => ({
          username: credentials.username,
          password: credentials.password,
        })
      : undefined,
  });
}

export async function getRemoteUrl(
  root: FileSystemDirectoryHandle,
): Promise<string | null> {
  const fs = createFsAdapter(root);
  try {
    const remotes = await git.listRemotes({ fs, dir: "/" });
    const origin = remotes.find((r) => r.remote === "origin");
    return origin?.url ?? null;
  } catch {
    return null;
  }
}

export async function setRemoteUrl(
  root: FileSystemDirectoryHandle,
  url: string,
): Promise<void> {
  const fs = createFsAdapter(root);
  const remotes = await git.listRemotes({ fs, dir: "/" });
  if (remotes.find((r) => r.remote === "origin")) {
    await git.deleteRemote({ fs, dir: "/", remote: "origin" });
  }
  await git.addRemote({ fs, dir: "/", remote: "origin", url });
}
