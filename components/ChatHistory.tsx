import React, { useRef, useEffect, useState, useMemo } from 'react';
import type { Message, ChatSettings } from '../types';
import ChatMessage from './ChatMessage';
import Icon from './Icon';

interface ChatHistoryProps {
  messages: Message[];
  isLoading: boolean;
  isProcessing: boolean;
  onSendMessage: (prompt: string, settings: ChatSettings) => void;
}

const StarterSuggestions: React.FC<{ onSelect: (prompt: string) => void }> = ({ onSelect }) => {
    const starters = [
        "Plan a trip to the Swiss Alps",
        "Write a python script to sort a list",
        "Explain quantum computing in simple terms",
        "Give me ideas for a new side project",
    ];
    return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {starters.map(prompt => (
                <button 
                    key={prompt} 
                    onClick={() => onSelect(prompt)}
                    className="p-4 text-left bg-secondary hover:bg-accent transition-colors rounded-lg"
                >
                    <p className="font-medium text-sm">{prompt}</p>
                </button>
            ))}
        </div>
    )
}


const ChatHistory: React.FC<ChatHistoryProps> = ({ messages, isLoading, isProcessing, onSendMessage }) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [searchQuery, setSearchQuery] = useState('');

  const filteredMessages = useMemo(() => {
    if (!searchQuery.trim()) {
      return messages;
    }
    return messages.filter(msg => 
      msg.parts.some(part => part.text && part.text.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  }, [messages, searchQuery]);

  useEffect(() => {
    if (scrollRef.current && !searchQuery) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, searchQuery, filteredMessages.length]);

  const handleSuggestion = (prompt: string) => {
    onSendMessage(prompt, { useGoogleMaps: false, useGoogleSearch: false, useThinkingMode: false });
  }

  return (
    <div className="flex-1 flex flex-col overflow-y-hidden">
        <div className="sticky top-0 z-10 p-4 bg-background/80 backdrop-blur-sm border-b border-border">
            <div className="max-w-4xl mx-auto">
                 <div className="relative">
                    <Icon name="search" className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <input 
                        type="text"
                        placeholder="Search conversation..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 rounded-lg bg-secondary border border-transparent focus:ring-2 focus:ring-primary focus:outline-none"
                    />
                </div>
            </div>
        </div>
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 md:p-6">
          <div className="max-w-4xl mx-auto space-y-8">
            {filteredMessages.map((msg, index) => (
              <ChatMessage key={index} message={msg} onSendMessage={handleSuggestion} />
            ))}
            {isProcessing && (
               <div className="flex items-start space-x-4">
                  <div className="p-1.5 rounded-full bg-primary/20 border border-primary/40">
                    <div className="w-6 h-6 text-primary"><Icon name="gemini" className="w-full h-full" /></div>
                  </div>
                  <div className="flex items-center justify-center pt-2 space-x-2">
                    <span className="font-medium text-muted-foreground animate-pulse">AI is thinking...</span>
                  </div>
              </div>
            )}
            {messages.length === 0 && !isLoading && (
              <div className="text-center text-muted-foreground max-w-lg mx-auto mt-20">
                <h2 className="text-2xl font-semibold mb-4">Ai Chati</h2>
                <StarterSuggestions onSelect={handleSuggestion} />
              </div>
            )}
            {messages.length > 0 && filteredMessages.length === 0 && (
                <div className="text-center text-muted-foreground mt-20">
                    <h2 className="text-xl font-semibold">No results found</h2>
                    <p className="mt-2">Your search for "{searchQuery}" did not match any messages.</p>
                </div>
            )}
          </div>
        </div>
    </div>
  );
};


export default ChatHistory;