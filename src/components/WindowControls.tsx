import React from 'react';
import { Minus, Square, X } from 'lucide-react';

interface WindowControlsProps {
  isDark?: boolean;
}

export const WindowControls: React.FC<WindowControlsProps> = ({ isDark = false }) => {
  const handleMinimize = () => {
    window.electronWindow?.minimize();
  };

  const handleMaximize = () => {
    window.electronWindow?.toggleMaximize();
  };

  const handleClose = () => {
    if (window.electronWindow) {
      window.electronWindow.close();
    } else {
      window.close();
    }
  };

  const baseBtn = isDark
    ? 'text-[#98989D] hover:text-white hover:bg-white/[0.08]'
    : 'text-[#86868B] hover:text-[#1D1D1F] hover:bg-black/[0.05]';

  return (
    <div className="flex items-center gap-0.5 app-no-drag shrink-0 -mr-2">
      <button
        onClick={handleMinimize}
        title="Minimize"
        className={`w-9 h-8 rounded-lg flex items-center justify-center transition-colors ${baseBtn}`}
      >
        <Minus strokeWidth={1.5} className="w-3.5 h-3.5" />
      </button>
      <button
        onClick={handleMaximize}
        title="Maximize / Restore"
        className={`w-9 h-8 rounded-lg flex items-center justify-center transition-colors ${baseBtn}`}
      >
        <Square strokeWidth={1.5} className="w-3 h-3" />
      </button>
      <button
        onClick={handleClose}
        title="Close"
        className="w-9 h-8 rounded-lg flex items-center justify-center text-[#86868B] hover:bg-[#E81123] hover:text-white transition-colors"
      >
        <X strokeWidth={1.5} className="w-4 h-4" />
      </button>
    </div>
  );
};
