import type { AppManifest } from "../types/desktop";

interface DesktopIconProps {
  manifest: AppManifest;
  isSelected: boolean;
  isOpen: boolean;
  onSelect: () => void;
  onOpen: () => void;
}

export function DesktopIcon({ manifest, isSelected, isOpen, onSelect, onOpen }: DesktopIconProps) {
  const Icon = manifest.icon;

  return (
    <button
      type="button"
      className={`desktop-icon ${isSelected ? "selected" : ""}`}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
        onOpen();
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      title={manifest.description}
      aria-label={`Open ${manifest.name}`}
    >
      <span className="desktop-icon-tile" style={{ color: manifest.accentColor }}>
        <Icon size={24} />
        {isOpen && <span className="desktop-icon-running-dot" aria-hidden="true" />}
      </span>
      <span className="desktop-icon-label">{manifest.name}</span>
    </button>
  );
}
