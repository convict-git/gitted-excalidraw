import { STORAGE_KEYS } from "./types";

const DB_NAME = "gitted-excalidraw";
const STORE_NAME = "handles";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function idbGet<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).get(key);
    request.onsuccess = () => resolve(request.result as T | undefined);
    request.onerror = () => reject(request.error);
  });
}

async function idbSet(key: string, value: unknown): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveRepoHandle(
  handle: FileSystemDirectoryHandle,
  isNewRepo: boolean,
): Promise<void> {
  await idbSet(STORAGE_KEYS.repoHandle, handle);
  await chrome.storage.local.set({
    [STORAGE_KEYS.repoName]: handle.name,
    [STORAGE_KEYS.isNewRepo]: isNewRepo,
  });
}

export async function loadRepoHandle(): Promise<{
  handle: FileSystemDirectoryHandle;
  isNewRepo: boolean;
} | null> {
  const handle = await idbGet<FileSystemDirectoryHandle>(
    STORAGE_KEYS.repoHandle,
  );
  if (!handle) {
    return null;
  }

  const permission = await handle.requestPermission({ mode: "readwrite" });
  if (permission !== "granted") {
    return null;
  }

  const stored = await chrome.storage.local.get([
    STORAGE_KEYS.isNewRepo,
  ]);
  return {
    handle,
    isNewRepo: Boolean(stored[STORAGE_KEYS.isNewRepo]),
  };
}

export async function clearRepoHandle(): Promise<void> {
  await idbDelete(STORAGE_KEYS.repoHandle);
  await chrome.storage.local.remove([
    STORAGE_KEYS.repoName,
    STORAGE_KEYS.isNewRepo,
  ]);
}

export async function pickDirectory(): Promise<FileSystemDirectoryHandle> {
  return window.showDirectoryPicker({ mode: "readwrite" });
}
