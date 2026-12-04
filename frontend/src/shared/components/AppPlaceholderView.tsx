interface AppPlaceholderProps {
  name: string;
  phaseNote: string;
  description: string;
  windowId: string;
}

export function AppPlaceholderView({ name, phaseNote, description, windowId }: AppPlaceholderProps) {
  return (
    <div className="desktop-placeholder">
      <div className="desktop-placeholder-card">
        <span className="desktop-placeholder-tag">{phaseNote}</span>
        <h2 className="desktop-placeholder-title">{name}</h2>
        <p className="desktop-placeholder-desc">{description}</p>
        <div className="desktop-placeholder-meta">
          <span>Window ID:</span>
          <code className="mono">{windowId}</code>
        </div>
      </div>
    </div>
  );
}
