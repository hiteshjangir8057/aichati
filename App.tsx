
import React, { useState } from 'react';
import Header from './components/Header';
import ChatHistory from './components/ChatHistory';
import ChatInput from './components/ChatInput';
import type { Mode } from './types';
import { useTheme } from './hooks/useTheme';
import SettingsModal from './components/SettingsModal';
import ChatHistoryPanel from './components/ChatHistoryPanel';
import { useChatHistory } from './hooks/useChatHistory';

const App: React.FC = () => {
  const [mode, setMode] = useState<Mode>('chat');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [theme, setTheme] = useTheme();

  const {
    sessions,
    activeSession,
    activeMessages,
    isLoading,
    isProcessing,
    error,
    isLive,
    liveStream,
    sendMessage,
    createNewChat,
    deleteChat,
    selectChat,
    renameChat,
    startLiveSession,
    stopLiveSession,
    stopGeneration,
    generateImage,
    editImage,
    setPersonality,
  } = useChatHistory();

  return (
    <div className="flex h-screen bg-background text-foreground relative overflow-hidden">
      <ChatHistoryPanel 
        sessions={sessions}
        activeSessionId={activeSession?.id || null}
        onNewChat={createNewChat}
        onSelectChat={selectChat}
        onDeleteChat={deleteChat}
        onRenameChat={renameChat}
        isOpen={isSidebarOpen}
        onClose={() => setIsSidebarOpen(false)}
      />
      <div className="flex flex-col flex-1 min-w-0">
        <Header onOpenSettings={() => setIsSettingsOpen(true)} onToggleSidebar={() => setIsSidebarOpen(!isSidebarOpen)} />
        <ChatHistory 
            messages={activeMessages} 
            isLoading={isLoading && activeMessages.length === 0} 
            isProcessing={isProcessing}
            onSendMessage={sendMessage}
        />
        {error && (
          <div className="px-4 py-2 text-center text-red-500 bg-red-500/10 border-t border-border">
            <p>{error}</p>
          </div>
        )}
        <ChatInput
          key={activeSession?.id} // Rerender input when session changes
          mode={mode}
          setMode={setMode}
          onSendMessage={sendMessage}
          isLoading={isLoading}
          isProcessing={isProcessing}
          onStopGeneration={stopGeneration}
          isLive={isLive}
          liveStream={liveStream}
          onStartLive={startLiveSession}
          onStopLive={stopLiveSession}
          onGenerateImage={generateImage}
          onEditImage={editImage}
        />
      </div>
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        theme={theme}
        setTheme={setTheme}
        onPersonalityChange={setPersonality}
      />
    </div>
  );
};

export default App;
