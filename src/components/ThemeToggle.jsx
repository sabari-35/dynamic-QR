import React from 'react';
import { Sun, Moon } from 'lucide-react';

export function ThemeToggle({ theme, onToggle }) {
  return (
    <button
      type="button"
      className="theme-pill"
      onClick={onToggle}
      aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} theme`}
      title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
    >
      <span className={`theme-pill-option ${theme === 'light' ? 'active' : ''}`}>
        <Sun size={15} strokeWidth={2.2} />
      </span>
      <span className={`theme-pill-option ${theme === 'dark' ? 'active' : ''}`}>
        <Moon size={15} strokeWidth={2.2} />
      </span>
    </button>
  );
}
