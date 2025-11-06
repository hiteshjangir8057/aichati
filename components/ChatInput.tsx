
import React, { useState, useRef, useEffect } from 'react';
import Icon from './Icon';
import type { Mode, ChatSettings } from '../types';
import AudioVisualizer from './AudioVisualizer';

interface ChatInputProps {
  mode: Mode;
  setMode: (mode: Mode) => void;
  onSendMessage: (prompt: string, settings: ChatSettings, imageFile?: File) => void;
  isLoading: boolean;
  isProcessing: boolean;
  onStopGeneration: () => void;
  isLive: boolean;
  liveStream: MediaStream | null;
  onStartLive: () => void;
  onStopLive: () => void;
  onGenerateImage: (prompt: string, aspectRatio: string) => void;
  onEditImage: (prompt: string, imageFile: File) => void;
}

const ModeButton: React.FC<{ currentMode: Mode, mode: Mode, setMode: (m: Mode) => void, label: string, icon: string }> = ({ currentMode, mode, setMode, label, icon }) => (
    <button onClick={() => setMode(mode)} className={`flex items-center space-x-2 px-3 py-1.5 rounded-md text-sm transition-colors ${currentMode === mode ? 'bg-primary text-primary-foreground' : 'hover:bg-accent'}`}>
        <Icon name={icon} className="w-4 h-4" />
        <span>{label}</span>
    </button>
);

const ChatModeInput: React.FC<Omit<ChatInputProps, 'mode' | 'setMode' | 'liveStream' | 'onStartLive' | 'onStopLive' | 'onGenerateImage' | 'onEditImage'>> = ({ onSendMessage, isLoading, isProcessing, onStopGeneration }) => {
    const [prompt, setPrompt] = useState('');
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [settings, setSettings] = useState<ChatSettings>({ useGoogleSearch: false, useGoogleMaps: false, useThinkingMode: false });
    const [isListening, setIsListening] = useState(false);
    const recognitionRef = useRef<any>(null); // Using 'any' for SpeechRecognition

    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const isSpeechRecognitionSupported = !!SpeechRecognition;


    useEffect(() => {
        if (!isSpeechRecognitionSupported) return;
    
        const recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        recognition.lang = 'en-US';
    
        recognition.onresult = (event: any) => {
          let interimTranscript = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              setPrompt(prev => prev + event.results[i][0].transcript);
            } else {
              interimTranscript += event.results[i][0].transcript;
            }
          }
        };
    
        recognition.onerror = (event: any) => {
          console.error('Speech recognition error', event);
          setIsListening(false);
        };

        recognition.onend = () => {
            if (isListening) {
                recognition.start(); // Restart if it stops but we are still in listening mode
            }
        }
    
        recognitionRef.current = recognition;
      }, [isSpeechRecognitionSupported]);

      const toggleListening = () => {
        if (!recognitionRef.current) return;
        if (isListening) {
          recognitionRef.current.stop();
          setIsListening(false);
        } else {
          recognitionRef.current.start();
          setIsListening(true);
        }
      };


    const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            setImageFile(file);
            setImagePreview(URL.createObjectURL(file));
        }
    };
    
    const removeImage = () => {
        setImageFile(null);
        setImagePreview(null);
        if(fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (isLoading || (!prompt.trim() && !imageFile)) return;
        if (isListening) toggleListening();
        onSendMessage(prompt, settings, imageFile || undefined);
        setPrompt('');
        removeImage();
    };

    const toggleSetting = (key: keyof ChatSettings) => {
        setSettings(prev => ({ ...prev, [key]: !prev[key] }));
    };

    return (
        <div className="space-y-3">
             {imagePreview && (
              <div className="relative inline-block">
                <img src={imagePreview} alt="Preview" className="w-20 h-20 object-cover rounded-md" />
                <button onClick={removeImage} className="absolute top-0 right-0 p-0.5 -mt-1 -mr-1 text-white bg-gray-800 rounded-full">
                  <Icon name="x" className="w-4 h-4" />
                </button>
              </div>
            )}
            {isProcessing && (
                <div className="flex justify-center">
                    <button 
                        onClick={onStopGeneration}
                        className="flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium transition-colors rounded-md bg-destructive/20 text-destructive hover:bg-destructive/30"
                    >
                        <Icon name="square" className="w-3.5 h-3.5" />
                        Stop generating
                    </button>
                </div>
            )}
            <form onSubmit={handleSubmit} className="relative">
              <textarea
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(e); } }}
                placeholder="Ask me anything..."
                rows={1}
                className="w-full py-3 pl-24 pr-12 resize-none bg-secondary border border-transparent rounded-lg focus:ring-2 focus:ring-primary focus:outline-none"
                style={{ minHeight: '52px', maxHeight: '200px' }}
                onInput={(e) => { const t = e.target as HTMLTextAreaElement; t.style.height = 'auto'; t.style.height = `${t.scrollHeight}px`; }}
              />
              <div className="absolute top-1/2 -translate-y-1/2 left-3 flex items-center space-x-1">
                <input type="file" ref={fileInputRef} onChange={handleImageChange} accept="image/*" className="hidden"/>
                <button type="button" onClick={() => fileInputRef.current?.click()} className="p-1.5 text-muted-foreground hover:text-foreground transition-colors" title="Attach Image">
                  <Icon name="paperclip" className="w-5 h-5" />
                </button>
                {isSpeechRecognitionSupported && <button type="button" onClick={toggleListening} className={`p-1.5 text-muted-foreground hover:text-foreground transition-colors ${isListening ? 'text-red-500 animate-pulse' : ''}`} title={isListening ? 'Stop listening' : 'Use microphone'}>
                  <Icon name="microphone" className="w-5 h-5" />
                </button>}
              </div>
              <div className="absolute top-1/2 -translate-y-1/2 right-3">
                 <button type="submit" disabled={isLoading || (!prompt.trim() && !imageFile)} className="p-2 text-white transition-all bg-primary rounded-lg disabled:bg-primary/50 disabled:cursor-not-allowed hover:bg-primary/90" title="Send Message">
                  <Icon name="send" className="w-5 h-5" />
                </button>
              </div>
            </form>
            <div className="flex items-center justify-center space-x-2 text-xs">
                <button onClick={() => toggleSetting('useGoogleSearch')} title="Toggle Google Search" className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-full transition-colors ${settings.useGoogleSearch ? 'bg-blue-500/20 text-blue-300' : 'bg-secondary hover:bg-secondary/80'}`}>
                    <Icon name="search" className="w-4 h-4" /> <span>Search</span>
                </button>
                 <button onClick={() => toggleSetting('useGoogleMaps')} title="Toggle Google Maps" className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-full transition-colors ${settings.useGoogleMaps ? 'bg-green-500/20 text-green-300' : 'bg-secondary hover:bg-secondary/80'}`}>
                    <Icon name="map" className="w-4 h-4" /> <span>Maps</span>
                </button>
                <button onClick={() => toggleSetting('useThinkingMode')} title="Toggle Thinking Mode (Gemini Pro)" className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-full transition-colors ${settings.useThinkingMode ? 'bg-purple-500/20 text-purple-300' : 'bg-secondary hover:bg-secondary/80'}`}>
                    <Icon name="brain" className="w-4 h-4" /> <span>Thinking Mode</span>
                </button>
            </div>
        </div>
    );
};

const LiveModeInput: React.FC<Pick<ChatInputProps, 'isLive' | 'onStartLive' | 'onStopLive' | 'isLoading' | 'liveStream'>> = ({ isLive, onStartLive, onStopLive, isLoading, liveStream }) => {
    return (
        <div className="flex flex-col items-center justify-center p-4 h-36 relative">
             {isLive && liveStream && <AudioVisualizer stream={liveStream} />}
            <button 
                onClick={isLive ? onStopLive : onStartLive}
                disabled={isLoading && !isLive}
                className={`px-6 py-3 rounded-full text-lg font-semibold transition-all flex items-center space-x-3 ${
                    isLive 
                    ? 'bg-red-500 hover:bg-red-600 text-white' 
                    : 'bg-primary hover:bg-primary/90 text-primary-foreground'
                } disabled:bg-secondary disabled:cursor-wait`}
            >
                <Icon name={isLive ? 'x' : 'live'} className="w-6 h-6" />
                <span>{isLoading && !isLive ? 'Initializing...' : isLive ? 'Stop Session' : 'Start Live Conversation'}</span>
            </button>
            <p className="text-xs text-muted-foreground mt-3">{isLive ? "Session is active. Start speaking." : "Click to start a real-time voice chat."}</p>
        </div>
    );
};

const GenerationInput: React.FC<{ onGenerate: (prompt: string, aspectRatio: string) => void, isLoading: boolean, placeholder: string }> = ({ onGenerate, isLoading, placeholder }) => {
    const [prompt, setPrompt] = useState('');
    const [aspectRatio, setAspectRatio] = useState('1:1');

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onGenerate(prompt, aspectRatio);
        setPrompt('');
    };
    return (
        <div className="space-y-3">
             <form onSubmit={handleSubmit} className="relative">
              <input type="text" value={prompt} onChange={e => setPrompt(e.target.value)} placeholder={placeholder} className="w-full py-3 pl-4 pr-28 bg-secondary border border-transparent rounded-lg focus:ring-2 focus:ring-primary focus:outline-none"/>
               <div className="absolute top-1/2 -translate-y-1/2 right-3">
                 <button type="submit" disabled={isLoading || !prompt.trim()} className="p-2 text-white transition-all bg-primary rounded-lg disabled:bg-primary/50 disabled:cursor-not-allowed hover:bg-primary/90" title="Generate">
                  <Icon name="send" className="w-5 h-5" />
                </button>
              </div>
            </form>
             <div className="flex items-center justify-center space-x-2">
                <span className="text-sm text-muted-foreground">Aspect Ratio:</span>
                {['1:1', '16:9', '9:16', '4:3', '3:4'].map(ar => (
                    <button key={ar} onClick={() => setAspectRatio(ar)} className={`px-3 py-1 text-xs rounded-md transition-colors ${aspectRatio === ar ? 'bg-primary text-primary-foreground' : 'bg-secondary hover:bg-secondary/80'}`}>{ar}</button>
                ))}
            </div>
        </div>
    );
}

const ImageEditInput: React.FC<Pick<ChatInputProps, 'onEditImage' | 'isLoading'>> = ({ onEditImage, isLoading }) => {
    const [prompt, setPrompt] = useState('');
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

     const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            setImageFile(file);
            setImagePreview(URL.createObjectURL(file));
        }
    };
    
    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (imageFile) onEditImage(prompt, imageFile);
    };

    return (
         <div className="space-y-3 flex items-start space-x-3">
            <div className="flex-shrink-0">
                <input type="file" ref={fileInputRef} onChange={handleImageChange} accept="image/*" className="hidden"/>
                <button onClick={() => fileInputRef.current?.click()} className="w-24 h-24 bg-secondary rounded-lg flex flex-col items-center justify-center text-muted-foreground hover:bg-accent transition-colors">
                    {imagePreview ? <img src={imagePreview} className="w-full h-full object-cover rounded-lg" /> : <><Icon name="paperclip" className="w-8 h-8" /><span className="text-xs mt-1">Select Image</span></>}
                </button>
            </div>
            <form onSubmit={handleSubmit} className="relative flex-grow">
              <input type="text" value={prompt} onChange={e => setPrompt(e.target.value)} placeholder="Describe your edit... (e.g. add a hat)" className="w-full py-3 pl-4 pr-12 bg-secondary border border-transparent rounded-lg focus:ring-2 focus:ring-primary focus:outline-none h-24"/>
               <div className="absolute top-1/2 -translate-y-1/2 right-3">
                 <button type="submit" disabled={isLoading || !prompt.trim() || !imageFile} className="p-2 text-white transition-all bg-primary rounded-lg disabled:bg-primary/50 disabled:cursor-not-allowed hover:bg-primary/90" title="Generate">
                  <Icon name="send" className="w-5 h-5" />
                </button>
              </div>
            </form>
        </div>
    )
}


const ChatInput: React.FC<ChatInputProps> = (props) => {
  const { mode, setMode } = props;

  const renderInputForMode = () => {
    switch (mode) {
        case 'chat': return <ChatModeInput {...props} />;
        case 'live': return <LiveModeInput {...props} />;
        case 'imageGen': return <GenerationInput onGenerate={props.onGenerateImage} isLoading={props.isLoading} placeholder="A photorealistic image of..." />;
        case 'imageEdit': return <ImageEditInput {...props} />;
        default: return null;
    }
  }

  return (
    <div className="px-4 py-3 border-t border-border shrink-0 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="max-w-4xl mx-auto space-y-4">
        <div className="flex items-center justify-center p-1 space-x-1 rounded-lg bg-secondary">
            <ModeButton currentMode={mode} mode="chat" setMode={setMode} label="Chat" icon="chat" />
            <ModeButton currentMode={mode} mode="live" setMode={setMode} label="Live" icon="live" />
            <ModeButton currentMode={mode} mode="imageGen" setMode={setMode} label="Image Gen" icon="image" />
            <ModeButton currentMode={mode} mode="imageEdit" setMode={setMode} label="Image Edit" icon="edit" />
        </div>
        <div>
            {renderInputForMode()}
        </div>
      </div>
    </div>
  );
};

export default ChatInput;
