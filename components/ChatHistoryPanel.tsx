
import React, { useState, useRef, useEffect } from 'react';
import type { ChatSession } from '../types';
import Icon from './Icon';

interface SessionItemProps {
  session: ChatSession;
  isActive: boolean;
  onSelect: (id: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, newTitle: string) => void;
}

const SessionItem: React.FC<SessionItemProps> = ({ session, isActive, onSelect, onDelete, onRename }) => {
  const [isEditing, setIsEditing] = useState(false);
  const [title, setTitle] = useState(session.title);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);
  
  const handleRename = () => {
    if (title.trim() && title.trim() !== session.title) {
        onRename(session.id, title.trim());
    } else {
        setTitle(session.title); // Reset if empty or unchanged
    }
    setIsEditing(false);
  }

  return (
    <div
      onClick={() => onSelect(session.id)}
      className={`group flex items-center justify-between w-full px-3 py-2 text-sm font-medium text-left rounded-md cursor-pointer transition-colors ${isActive ? 'bg-primary text-primary-foreground' : 'text-foreground hover:bg-accent'}`}
    >
      {isEditing ? (
        <input 
            ref={inputRef}
            type="text"
            value={title}
            onChange={e => setTitle(e.target.value)}
            onBlur={handleRename}
            onKeyDown={e => { if(e.key === 'Enter') handleRename() }}
            className="w-full bg-transparent outline-none ring-2 ring-primary rounded-sm px-1"
        />
      ) : (
        <span className="truncate flex-1">{session.title}</span>
      )}
      {!isEditing && (
        <div className={`flex-shrink-0 flex items-center space-x-1 transition-opacity opacity-0 group-hover:opacity-100 ${isActive ? 'opacity-100' : ''}`}>
            <button
                onClick={(e) => { e.stopPropagation(); setIsEditing(true); }}
                className={`p-1 rounded-md text-muted-foreground ${isActive ? 'hover:bg-primary/80' : 'hover:bg-accent'}`}
                title="Rename Chat"
              >
                <Icon name="edit" className="w-4 h-4" />
            </button>
            <button
                onClick={(e) => { e.stopPropagation(); onDelete(session.id); }}
                className={`p-1 rounded-md text-muted-foreground ${isActive ? 'hover:bg-primary/80' : 'hover:bg-destructive/20 hover:text-destructive'}`}
                title="Delete Chat"
              >
                <Icon name="trash" className="w-4 h-4" />
            </button>
        </div>
      )}
    </div>
  );
};


interface ChatHistoryPanelProps {
  sessions: ChatSession[];
  activeSessionId: string | null;
  onNewChat: () => void;
  onSelectChat: (id: string) => void;
  onDeleteChat: (id: string) => void;
  onRenameChat: (id: string, newTitle: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

const ChatHistoryPanel: React.FC<ChatHistoryPanelProps> = ({ sessions, activeSessionId, onNewChat, onSelectChat, onDeleteChat, onRenameChat, isOpen, onClose }) => {
  const sortedSessions = [...sessions].sort((a, b) => b.createdAt - a.createdAt);

  return (
    <>
      <div 
        className={`fixed inset-0 bg-black/50 z-30 transition-opacity md:hidden ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
      />
      <div className={`absolute md:relative flex flex-col bg-secondary border-r border-border h-full transition-transform duration-300 ease-in-out z-40 ${isOpen ? 'translate-x-0' : '-translate-x-full'} w-80`}>
        <div className="flex items-center justify-between p-2 border-b border-border">
          <h2 className="px-2 text-sm font-semibold text-foreground">History</h2>
          <button
            onClick={onNewChat}
            className="flex items-center justify-center p-2 text-sm font-medium transition-colors rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            title="New Chat"
          >
            <Icon name="plus-square" className="w-5 h-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">
          <nav className="p-2 space-y-1">
            {sortedSessions.map(session => (
                <SessionItem 
                    key={session.id}
                    session={session}
                    isActive={activeSessionId === session.id}
                    onSelect={onSelectChat}
                    onDelete={onDeleteChat}
                    onRename={onRenameChat}
                />
            ))}
          </nav>
        </div>
      </div>
    </>
  );
};

export default ChatHistoryPanel;
