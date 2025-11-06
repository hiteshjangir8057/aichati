import React from 'react';
import Icon from './Icon';

interface HeaderProps {
  onOpenSettings: () => void;
  onToggleSidebar: () => void;
}

const Header: React.FC<HeaderProps> = ({ onOpenSettings, onToggleSidebar }) => {
  return (
    <header className="flex items-center justify-between p-2 pl-4 border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 shrink-0">
      <div className="flex items-center space-x-3">
        <button
          onClick={onToggleSidebar}
          className="p-2 text-sm font-medium transition-colors rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          aria-label="Toggle History"
        >
          <Icon name="panel-left" className="w-5 h-5" />
        </button>
        <div className="flex items-center space-x-2">
            <Icon name="gemini" className="w-7 h-7 hidden sm:block" />
            <h1 className="text-lg font-semibold text-foreground">Ai Chati</h1>
        </div>
      </div>
      <div className="flex items-center space-x-2">
        <button
          onClick={onOpenSettings}
          className="p-2 text-sm font-medium transition-colors rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground"
          aria-label="Settings"
        >
          <Icon name="settings" className="w-5 h-5" />
        </button>
      </div>
    </header>
  );
};

export default Header;