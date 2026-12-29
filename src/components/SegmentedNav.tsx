import React, { useState } from 'react';

export interface NavTabItem<T extends string> {
  id: T;
  label: string;
  icon: React.ReactNode;
}

interface SegmentedNavProps<T extends string> {
  tabs: NavTabItem<T>[];
  activeTab: T;
  onChange: (tab: T) => void;
}

export function SegmentedNav<T extends string>({
  tabs,
  activeTab,
  onChange,
}: SegmentedNavProps<T>) {
  const [pressedId, setPressedId] = useState<T | null>(null);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const idx = tabs.findIndex((t) => t.id === activeTab);
    if (idx === -1) return;
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      onChange(tabs[(idx + 1) % tabs.length].id);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onChange(tabs[(idx - 1 + tabs.length) % tabs.length].id);
    }
  };

  return (
    <div
      role="tablist"
      aria-label="Primary sections"
      onKeyDown={handleKeyDown}
      className="ss-nav-shell"
    >
      {tabs.map((tab) => {
        const isActive = tab.id === activeTab;
        const isPressed = pressedId === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={isActive}
            data-active={isActive}
            onPointerDown={() => setPressedId(tab.id)}
            onPointerUp={() => setTimeout(() => setPressedId(null), 180)}
            onPointerLeave={() => setPressedId(null)}
            onClick={() => onChange(tab.id)}
            className="ss-nav-btn shrink-0"
          >
            <span className="w-5 h-5 flex items-center justify-center">{tab.icon}</span>
            <span className="leading-tight whitespace-nowrap">{tab.label}</span>
            {isPressed && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[0.9rem] bg-black/10"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}