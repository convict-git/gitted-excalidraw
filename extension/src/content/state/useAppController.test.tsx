import { act, renderHook, waitFor } from "@testing-library/react";

import * as excalidrawBridge from "../../lib/excalidraw-bridge";
import * as fs from "../../lib/fs";
import * as git from "../../lib/git";
import * as storage from "../../lib/storage";
import { createDirectoryHandle } from "../../test/fixtures";
import { useAppController } from "./useAppController";

jest.mock("../../lib/storage");
jest.mock("../../lib/fs");
jest.mock("../../lib/git");
jest.mock("../../lib/excalidraw-bridge");

const mockStorage = jest.mocked(storage);
const mockFs = jest.mocked(fs);
const mockGit = jest.mocked(git);
const mockBridge = jest.mocked(excalidrawBridge);

describe("useAppController", () => {
  beforeEach(() => {
    mockStorage.loadRepoHandle.mockResolvedValue(null);
    mockStorage.pickDirectory.mockResolvedValue(
      createDirectoryHandle("picked")
    );
    mockFs.listVisibleDirectories.mockResolvedValue([]);
    mockFs.listAllDirectories.mockResolvedValue([]);
    mockFs.hasGitDir.mockResolvedValue(false);
    mockFs.listDirectory.mockResolvedValue([]);
    mockGit.annotateTreeWithStatus.mockResolvedValue(undefined);
  });

  it("loads a saved repo on mount", async () => {
    const handle = createDirectoryHandle("saved-repo");
    mockStorage.loadRepoHandle.mockResolvedValue({
      handle,
      isNewRepo: false,
    });
    mockFs.listDirectory.mockResolvedValue([
      { name: "a.excalidraw", path: "a.excalidraw", kind: "file" },
    ]);

    const { result } = renderHook(() => useAppController());

    await waitFor(() => {
      expect(result.current.explorer?.repo.rootName).toBe("saved-repo");
    });
  });

  it("shows directory picker when choosing an existing non-git folder", async () => {
    const directories = [
      { name: "repo", path: "repo", kind: "directory" as const },
    ];
    mockFs.listVisibleDirectories.mockResolvedValue(directories);

    const { result } = renderHook(() => useAppController());

    await act(async () => {
      await result.current.handleChooseExisting();
    });

    expect(result.current.directoryPicker).toMatchObject({
      mode: "existing",
      directories,
    });
  });

  it("enters explorer directly when picked folder is already a git repo", async () => {
    mockFs.hasGitDir.mockResolvedValue(true);
    mockFs.listVisibleDirectories.mockResolvedValue([]);
    mockStorage.saveRepoHandle.mockResolvedValue(undefined);

    const { result } = renderHook(() => useAppController());

    await act(async () => {
      await result.current.handleChooseExisting();
    });

    expect(result.current.explorer?.repo.rootName).toBe("picked");
    expect(mockStorage.saveRepoHandle).toHaveBeenCalled();
  });

  it("opens a file into excalidraw", async () => {
    const handle = createDirectoryHandle("repo");

    mockStorage.loadRepoHandle.mockResolvedValue({
      handle,
      isNewRepo: false,
    });
    mockFs.readFileText.mockResolvedValue('{"type":"excalidraw"}');
    mockBridge.loadSceneIntoExcalidraw.mockResolvedValue(undefined);

    const { result } = renderHook(() => useAppController());

    await waitFor(() => {
      expect(result.current.explorer).not.toBeNull();
    });

    await act(async () => {
      await result.current.handleOpenFile("a.excalidraw", "a.excalidraw");
    });

    expect(mockFs.readFileText).toHaveBeenCalledWith(handle, "a.excalidraw");
    expect(mockBridge.loadSceneIntoExcalidraw).toHaveBeenCalledWith(
      '{"type":"excalidraw"}',
      "a.excalidraw"
    );
    expect(result.current.explorer?.activeFile).toEqual({
      path: "a.excalidraw",
      name: "a.excalidraw",
    });
  });

  it("surfaces errors from failed actions", async () => {
    mockStorage.pickDirectory.mockRejectedValue(new Error("permission denied"));

    const { result } = renderHook(() => useAppController());

    await act(async () => {
      await result.current.handleStartNew();
    });

    expect(result.current.state.error).toBe("permission denied");
  });

  it("ignores aborted directory picker", async () => {
    const abortError = new Error("aborted");
    abortError.name = "AbortError";
    mockStorage.pickDirectory.mockRejectedValue(abortError);

    const { result } = renderHook(() => useAppController());

    await act(async () => {
      await result.current.handleChooseExisting();
    });

    expect(result.current.state.error).toBeNull();
    expect(result.current.state.phase.type).toBe("setup");
  });
});
