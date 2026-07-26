import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { App } from "./App";
import { initialAppState } from "./state/appState";
import { useAppController } from "./state/useAppController";
import { createRepo, sampleTree } from "../test/fixtures";

jest.mock("./state/useAppController");

const mockUseAppController = jest.mocked(useAppController);

function buildController(
  overrides: Partial<ReturnType<typeof useAppController>> = {}
) {
  return {
    state: initialAppState,
    explorer: null,
    directoryPicker: null,
    dispatch: jest.fn(),
    handleChooseExisting: jest.fn(),
    handleStartNew: jest.fn(),
    handleDirectorySelect: jest.fn(),
    handleDirectoryCreate: jest.fn(),
    handleDirectoryRename: jest.fn(),
    handleOpenFile: jest.fn(),
    handleSave: jest.fn(),
    handleCommit: jest.fn(),
    handleDiscard: jest.fn(),
    handleCheckout: jest.fn(),
    handlePush: jest.fn(),
    handleChangeRepo: jest.fn(),
    handleCreateFile: jest.fn(),
    handleCreateDir: jest.fn(),
    handleDelete: jest.fn(),
    handleRename: jest.fn(),
    ...overrides,
  };
}

describe("App", () => {
  beforeEach(() => {
    mockUseAppController.mockReturnValue(buildController());
  });

  it("renders setup view by default", () => {
    render(<App />);
    expect(
      screen.getByRole("button", { name: "Choose an existing git folder" })
    ).toBeInTheDocument();
  });

  it("shows error banner and clears it on dismiss", async () => {
    const user = userEvent.setup();
    const dispatch = jest.fn();
    mockUseAppController.mockReturnValue(
      buildController({
        state: { ...initialAppState, error: "Something failed" },
        dispatch,
      })
    );

    render(<App />);
    expect(screen.getByText("Something failed")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "×" }));
    expect(dispatch).toHaveBeenCalledWith({ type: "CLEAR_ERROR" });
  });

  it("renders explorer when controller provides explorer phase", () => {
    const repo = createRepo({ rootName: "convict-git" });
    mockUseAppController.mockReturnValue(
      buildController({
        state: {
          ...initialAppState,
          phase: {
            type: "explorer",
            repo,
            tree: sampleTree,
            activeFile: null,
          },
        },
        explorer: {
          type: "explorer",
          repo,
          tree: sampleTree,
          activeFile: null,
        },
      })
    );

    render(<App />);
    expect(screen.getByText("by convict-git")).toBeInTheDocument();
    expect(screen.getByText("diagram.excalidraw")).toBeInTheDocument();
  });
});
