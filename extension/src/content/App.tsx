import { DirectoryPicker } from "./components/DirectoryPicker";
import { FileExplorer } from "./components/FileExplorer";
import { SetupView } from "./components/SetupView";
import { useAppController } from "./state/useAppController";

export function App() {
  const {
    state,
    explorer,
    directoryPicker,
    dispatch,
    handleChooseExisting,
    handleStartNew,
    handleDirectorySelect,
    handleDirectoryCreate,
    handleDirectoryRename,
    handleOpenFile,
    handleSave,
    handleCommit,
    handleDiscard,
    handleCheckout,
    handlePush,
    handleChangeRepo,
    handleCreateFile,
    handleCreateDir,
    handleDelete,
    handleRename,
  } = useAppController();

  return (
    <div className="gitted-panel">
      {state.error && (
        <div className="gitted-error">
          {state.error}
          <button
            className="gitted-error-close"
            onClick={() => dispatch({ type: "CLEAR_ERROR" })}
          >
            ×
          </button>
        </div>
      )}

      {state.phase.type === "setup" && (
        <SetupView
          onChooseExisting={handleChooseExisting}
          onStartNew={handleStartNew}
        />
      )}

      {directoryPicker && (
        <DirectoryPicker
          title={
            directoryPicker.mode === "new"
              ? "Select or create a git folder"
              : "Select a git folder"
          }
          directories={directoryPicker.directories}
          rootFolderName={directoryPicker.browseRoot.name}
          allowCreate={directoryPicker.mode === "new"}
          allowSelectRoot={directoryPicker.mode === "new"}
          onBack={() => dispatch({ type: "GO_SETUP" })}
          onSelect={handleDirectorySelect}
          onCreate={handleDirectoryCreate}
          onRename={handleDirectoryRename}
        />
      )}

      {explorer && (
        <FileExplorer
          repoName={explorer.repo.rootName}
          tree={explorer.tree}
          activeFile={explorer.activeFile}
          onOpen={handleOpenFile}
          onSave={handleSave}
          onCommit={handleCommit}
          onDiscard={handleDiscard}
          onCheckout={handleCheckout}
          onCreateFile={handleCreateFile}
          onCreateDir={handleCreateDir}
          onDelete={handleDelete}
          onRename={handleRename}
          onPush={handlePush}
          onChangeRepo={handleChangeRepo}
          pushing={state.pushing}
        />
      )}
    </div>
  );
}
