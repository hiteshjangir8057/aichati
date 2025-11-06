
import React, { useState, useEffect } from 'react';
import Icon from './Icon';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
  onPersonalityChange: (personality: string) => void;
}

const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose, theme, setTheme, onPersonalityChange }) => {
  const [personality, setPersonality] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [isEditingKey, setIsEditingKey] = useState(false);
  
  useEffect(() => {
    if (isOpen) {
        const savedPersonality = localStorage.getItem('ai-personality') || '';
        const savedApiKey = localStorage.getItem('gemini-api-key') || '';
        setPersonality(savedPersonality);
        setApiKey(savedApiKey);
        setIsEditingKey(!savedApiKey);
    }
  }, [isOpen]);

  const handleSavePersonality = () => {
    localStorage.setItem('ai-personality', personality);
    onPersonalityChange(personality);
  }

  const handleSaveApiKey = () => {
    localStorage.setItem('gemini-api-key', apiKey);
    setIsEditingKey(false);
  }

  const handleClearApiKey = () => {
    localStorage.removeItem('gemini-api-key');
    setApiKey('');
    setIsEditingKey(true);
  }

  if (!isOpen) return null;
  
  const personalityPresets = [
    { name: "Default", value: "" },
    { name: "Pirate", value: "You are a helpful assistant that speaks like a witty pirate." },
    { name: "Comedian", value: "You are a comedian. Your goal is to be funny and make the user laugh." },
    { name: "Sarcastic", value: "You are a sarcastic AI. You answer questions correctly, but with a cynical and annoyed tone." },
    { name: "ELI5", value: "You are an expert at explaining complex topics as if you were talking to a 5-year-old." },
  ]

  return (
    <div 
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div 
        className="bg-card border border-border rounded-lg shadow-xl w-full max-w-lg m-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h2 className="text-lg font-semibold text-card-foreground">Settings</h2>
          <button onClick={onClose} className="p-1 rounded-full text-muted-foreground hover:bg-accent">
            <Icon name="x" className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 space-y-6 max-h-[80vh] overflow-y-auto">
          <div>
            <h3 className="text-sm font-medium text-muted-foreground mb-2">Theme</h3>
            <div className="grid grid-cols-2 gap-4">
              <button onClick={() => setTheme('light')} className={`py-2 px-4 rounded-md border text-sm font-medium transition-colors ${theme === 'light' ? 'bg-primary text-primary-foreground border-primary' : 'bg-secondary hover:bg-accent border-border'}`}>Light</button>
              <button onClick={() => setTheme('dark')} className={`py-2 px-4 rounded-md border text-sm font-medium transition-colors ${theme === 'dark' ? 'bg-primary text-primary-foreground border-primary' : 'bg-secondary hover:bg-accent border-border'}`}>Dark</button>
            </div>
          </div>
           <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground">Custom Gemini API Key</h3>
             <div className="text-sm text-muted-foreground bg-secondary p-4 rounded-lg border border-border space-y-3">
                <p>Provide your own Gemini API key. Your key is stored securely in your browser's local storage and is never sent to our servers.</p>
                {isEditingKey || !apiKey ? (
                     <div className="flex items-center space-x-2">
                        <input 
                            type="password"
                            value={apiKey}
                            onChange={(e) => setApiKey(e.target.value)}
                            placeholder="Enter your API Key"
                            className="flex-grow p-2 text-sm bg-background border border-border rounded-md focus:ring-2 focus:ring-primary focus:outline-none"
                         />
                         <button onClick={handleSaveApiKey} disabled={!apiKey} className="px-3 py-2 text-sm font-medium text-primary-foreground bg-primary rounded-md hover:bg-primary/90 disabled:bg-primary/50">Save</button>
                     </div>
                ) : (
                    <div className="flex items-center justify-between p-2 bg-background border border-border rounded-md">
                        <span className="font-mono text-xs">••••••••••{apiKey.slice(-4)}</span>
                        <div className="flex items-center space-x-2">
                             <button onClick={() => setIsEditingKey(true)} className="px-2 py-1 text-xs text-muted-foreground hover:text-foreground">Edit</button>
                             <button onClick={handleClearApiKey} className="px-2 py-1 text-xs text-destructive hover:text-destructive/80">Clear</button>
                        </div>
                    </div>
                )}
            </div>
          </div>
           <div>
            <h3 className="text-sm font-medium text-muted-foreground mb-2">AI Personality</h3>
             <div className="text-sm text-muted-foreground bg-secondary p-4 rounded-lg border border-border space-y-3">
                <p>Select a preset or define a custom personality for the AI.</p>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                    {personalityPresets.map(p => (
                        <button key={p.name} onClick={() => setPersonality(p.value)} className={`p-2 text-xs rounded-md border text-center transition-colors ${personality === p.value ? 'bg-primary text-primary-foreground border-primary' : 'bg-background hover:bg-accent'}`}>{p.name}</button>
                    ))}
                </div>
              <textarea 
                value={personality}
                onChange={(e) => setPersonality(e.target.value)}
                placeholder="e.g., You are a helpful assistant that speaks like a pirate."
                rows={3}
                className="w-full p-2 text-sm bg-background border border-border rounded-md focus:ring-2 focus:ring-primary focus:outline-none"
              />
               <button onClick={handleSavePersonality} className="w-full px-3 py-1.5 text-sm font-medium text-primary-foreground bg-primary rounded-md hover:bg-primary/90">Save Personality & Close</button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;
