interface SetupViewProps {
  onChooseExisting: () => void;
  onStartNew: () => void;
}

export function SetupView({ onChooseExisting, onStartNew }: SetupViewProps) {
  return (
    <div className="gitted-setup">
      <h2 className="gitted-title">gitted-excalidraw</h2>
      <p className="gitted-subtitle">
        Version-control your drawings in a local git repository.
      </p>
      <button
        className="gitted-btn gitted-btn-primary"
        onClick={onChooseExisting}
      >
        Choose an existing git folder
      </button>
      <button className="gitted-btn" onClick={onStartNew}>
        Start a new git folder
      </button>
    </div>
  );
}
