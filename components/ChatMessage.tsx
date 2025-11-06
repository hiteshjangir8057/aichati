import React, { useState, useEffect, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import { Prism as SyntaxHighlighter } from 'react-syntax-highlighter';
import { vscDarkPlus } from 'react-syntax-highlighter/dist/esm/styles/prism';
import type { Message, Part, ChatSettings } from '../types';
import Icon from './Icon';
import * as geminiService from '../services/geminiService';
import { decode, decodeAudioData } from '../utils/audioUtils';

// --- Helper Functions ---

const getFileExtension = (lang: string) => {
    const lowerLang = lang.toLowerCase();
    const langMap: { [key: string]: string } = {
        javascript: '.js', js: '.js', typescript: '.ts', ts: '.ts', python: '.py', py: '.py',
        java: '.java', c: '.c', cpp: '.cpp', 'c++': '.cpp', csharp: '.cs', cs: '.cs',
        go: '.go', golang: '.go', ruby: '.rb', rb: '.rb', php: '.php', swift: '.swift',
        kotlin: '.kt', kt: '.kt', rust: '.rs', rs: '.rs', html: '.html', css: '.css',
        sql: '.sql', shell: '.sh', sh: '.sh', bash: '.sh', json: '.json', yaml: '.yaml',
        yml: '.yaml', markdown: '.md', md: '.md', xml: '.xml', r: '.r',
    };
    return langMap[lowerLang] || '.txt';
}

const downloadFile = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// --- Sub-components ---

const Avatar: React.FC<{ role: 'user' | 'model' }> = ({ role }) => {
    const isUser = role === 'user';
    return (
        <div className={`p-1.5 rounded-full ${isUser ? 'bg-secondary' : 'bg-primary/20'} border ${isUser ? 'border-secondary-foreground/20' : 'border-primary/40'}`}>
            <div className={`w-6 h-6 ${isUser ? 'text-secondary-foreground' : 'text-primary'}`}>
                <Icon name={isUser ? 'user' : 'gemini'} className="w-full h-full" />
            </div>
        </div>
    );
};

const ActionButton: React.FC<{ icon: string; onClick: () => void; text: string; success?: boolean }> = ({ icon, onClick, text, success }) => (
    <button onClick={onClick} className="flex items-center px-2 py-1 space-x-1 text-xs rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground">
        {success ? <Icon name="check" className="w-3.5 h-3.5 text-green-500" /> : <Icon name={icon} className="w-3.5 h-3.5" />}
        <span>{success ? 'Done!' : text}</span>
    </button>
);


const MessageActions: React.FC<{ parts: Part[] }> = ({ parts }) => {
    const [copyState, setCopyState] = useState<{ [key: string]: boolean }>({});
    const [ttsState, setTtsState] = useState<'idle' | 'loading' | 'playing'>('idle');
    const audioContextRef = useRef<AudioContext | null>(null);
    const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);

    useEffect(() => {
        audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
        return () => {
            audioSourceRef.current?.stop();
            audioContextRef.current?.close();
        }
    }, []);

    const showSuccess = (key: string) => {
        setCopyState(prev => ({ ...prev, [key]: true }));
        setTimeout(() => setCopyState(prev => ({ ...prev, [key]: false })), 2000);
    };

    const handleCopy = (content: string, key: string) => {
        navigator.clipboard.writeText(content);
        showSuccess(key);
    };

    const handleCopyImage = async (base64: string, mimeType: string, key: string) => {
        try {
            // Convert to PNG for better clipboard compatibility
            const img = new Image();
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d');
            
            const loadPromise = new Promise((resolve, reject) => {
                img.onload = resolve;
                img.onerror = reject;
                img.src = `data:${mimeType};base64,${base64}`;
            });

            await loadPromise;

            canvas.width = img.width;
            canvas.height = img.height;
            ctx!.drawImage(img, 0, 0);

            const blobPromise = new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
            const blob = await blobPromise;

            if (blob) {
                await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
                showSuccess(key);
            } else {
                throw new Error('Canvas toBlob conversion failed');
            }
        } catch (e) {
            console.error("Failed to copy image:", e);
        }
    };
    
    const handleDownload = (uri: string, filename: string, key: string) => {
         const a = document.createElement('a');
         a.href = uri;
         a.download = filename;
         document.body.appendChild(a);
         a.click();
         document.body.removeChild(a);
         showSuccess(`download-${key}`);
    };

    const handleSpeak = async (text: string) => {
        if (ttsState === 'playing') {
            audioSourceRef.current?.stop();
            setTtsState('idle');
            return;
        }
        if (!audioContextRef.current) return;
        setTtsState('loading');
        try {
            const response = await geminiService.generateSpeech(text);
            const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
            if (base64Audio) {
                const audioBuffer = await decodeAudioData(decode(base64Audio), audioContextRef.current, 24000, 1);
                const source = audioContextRef.current.createBufferSource();
                source.buffer = audioBuffer;
                source.connect(audioContextRef.current.destination);
                source.onended = () => setTtsState('idle');
                source.start();
                audioSourceRef.current = source;
                setTtsState('playing');
            } else {
                 setTtsState('idle');
            }
        } catch (e) {
            console.error("TTS Error:", e);
            setTtsState('idle');
        }
    };

    const textContent = parts.map(p => p.text).filter(Boolean).join('\n');

    return (
        <div className="flex flex-wrap items-center gap-2 mt-3 pt-2 border-t border-border/50">
            {textContent && <>
                <ActionButton icon="copy" onClick={() => handleCopy(textContent, 'text')} text="Copy" success={copyState['text']} />
                <ActionButton icon="download" onClick={() => downloadFile(textContent, 'response.txt')} text="Download" success={copyState['download-text']} />
                <button onClick={() => handleSpeak(textContent)} className="flex items-center px-2 py-1 space-x-1 text-xs rounded-md text-muted-foreground hover:bg-accent hover:text-accent-foreground">
                    {ttsState === 'loading' && <Icon name="loader" className="w-3.5 h-3.5" />}
                    {ttsState === 'playing' && <Icon name="stop-circle" className="w-3.5 h-3.5" />}
                    {ttsState === 'idle' && <Icon name="speaker" className="w-3.5 h-3.5" />}
                    <span>{ttsState === 'playing' ? 'Stop' : 'Read Aloud'}</span>
                </button>
            </>}
            {parts.map((part, i) => {
                if (part.inlineData) {
                    const key = `img-${i}`;
                    const dataUri = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
                    return <React.Fragment key={key}>
                        <ActionButton icon="copy" onClick={() => handleCopyImage(part.inlineData!.data, part.inlineData!.mimeType, key)} text="Copy Image" success={copyState[key]} />
                        <ActionButton icon="download" onClick={() => handleDownload(dataUri, `image-${i}.jpg`, `download-${key}`)} text="Download Image" success={copyState[`download-download-${key}`]} />
                    </React.Fragment>
                }
                return null;
            })}
        </div>
    );
};

const CodeBlock: React.FC<{ language: string; value: string }> = ({ language, value }) => {
    const [copied, setCopied] = useState(false);
    const [downloaded, setDownloaded] = useState(false);

    const handleCopy = () => {
        navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };
    
    const handleDownload = () => {
        const filename = `snippet${getFileExtension(language)}`;
        downloadFile(value, filename);
        setDownloaded(true);
        setTimeout(() => setDownloaded(false), 2000);
    }

    return (
        <div className="text-sm my-4 rounded-lg border border-border overflow-hidden bg-zinc-900 group relative">
            <div className="flex items-center justify-between px-4 py-1.5 bg-zinc-800 text-zinc-400">
                <span>{language || 'code'}</span>
                <div className="flex items-center space-x-2 opacity-0 group-hover:opacity-100 transition-opacity">
                     <button onClick={handleDownload} className="flex items-center text-xs hover:text-white">
                        {downloaded ? <Icon name="check" className="w-3 h-3 mr-1 text-green-500" /> : <Icon name="download" className="w-3 h-3 mr-1" />}
                        {downloaded ? 'Done!' : 'Download'}
                    </button>
                    <button onClick={handleCopy} className="flex items-center text-xs hover:text-white">
                        {copied ? <Icon name="check" className="w-3 h-3 mr-1 text-green-500" /> : <Icon name="copy" className="w-3 h-3 mr-1" />}
                        {copied ? 'Copied!' : 'Copy code'}
                    </button>
                </div>
            </div>
            <SyntaxHighlighter style={vscDarkPlus} language={language} PreTag="div" customStyle={{ margin: 0, padding: '1rem', background: 'transparent' }}>
                {String(value).replace(/\n$/, '')}
            </SyntaxHighlighter>
        </div>
    );
}

const GroundingCitations: React.FC<{ groundingChunks: any[] }> = ({ groundingChunks }) => {
    if (!groundingChunks || groundingChunks.length === 0) return null;
    return (
        <div className="mt-3 pt-3 border-t border-border/50">
            <h4 className="text-xs font-semibold text-muted-foreground mb-2">Sources:</h4>
            <div className="flex flex-wrap gap-2">
                {groundingChunks.map((chunk, index) => {
                    const source = chunk.web || chunk.maps;
                    if (!source) return null;
                    return (
                        <a key={index} href={source.uri} target="_blank" rel="noopener noreferrer" className="text-xs bg-accent text-accent-foreground hover:bg-accent/80 px-2 py-1 rounded-md transition-colors truncate" title={source.title}>
                           {chunk.web ? <Icon name="search" className="inline w-3 h-3 mr-1.5" /> : <Icon name="map" className="inline w-3 h-3 mr-1.5" />}
                           {source.title}
                        </a>
                    )
                })}
            </div>
        </div>
    );
};

const Suggestions: React.FC<{ suggestions: string[], onSelect: (prompt: string) => void }> = ({ suggestions, onSelect }) => {
    if (!suggestions || suggestions.length === 0) return null;
    return (
        <div className="mt-4 flex flex-wrap gap-2">
            {suggestions.map((prompt, index) => (
                 <button 
                    key={index} 
                    onClick={() => onSelect(prompt)}
                    className="px-3 py-1.5 text-sm bg-secondary hover:bg-accent transition-colors rounded-full"
                >
                    {prompt}
                </button>
            ))}
        </div>
    )
}

interface ChatMessageProps {
  message: Message;
  onSendMessage: (prompt: string, settings: ChatSettings) => void;
}

const ChatMessage: React.FC<ChatMessageProps> = ({ message, onSendMessage }) => {
    const { role, parts, groundingChunks, suggestions } = message;
    const isUser = role === 'user';
    
    const handleSuggestion = (prompt: string) => {
        onSendMessage(prompt, { useGoogleMaps: false, useGoogleSearch: false, useThinkingMode: false });
    }

    return (
        <div className="flex flex-col">
            <div className={`flex items-start space-x-4 ${isUser ? 'justify-end' : ''}`}>
                {!isUser && <Avatar role={role} />}
                <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                    <div className={`max-w-2xl rounded-lg px-4 py-3 ${isUser ? 'bg-primary text-primary-foreground' : 'bg-secondary'}`}>
                        {parts.map((part, index) => (
                            <div key={index}>
                                {part.text && (
                                    <div className="prose prose-sm max-w-none prose-p:text-foreground prose-li:text-foreground prose-strong:text-foreground prose-headings:text-foreground text-foreground">
                                        <ReactMarkdown components={{
                                            code({ node, inline, className, children, ...props }: any) {
                                                const match = /language-(\w+)/.exec(className || '');
                                                return !inline && match ? (
                                                    <CodeBlock language={match[1]} value={String(children).replace(/\n$/, '')} />
                                                ) : (
                                                    <code className="bg-muted text-muted-foreground px-1.5 py-1 rounded-sm" {...props}>{children}</code>
                                                );
                                            }
                                        }}>
                                            {part.text}
                                        </ReactMarkdown>
                                    </div>
                                )}
                                {part.inlineData && (
                                    <img src={`data:${part.inlineData.mimeType};base64,${part.inlineData.data}`} alt="generated content" className="max-w-full md:max-w-md max-h-96 rounded-md mt-2" />
                                )}
                            </div>
                        ))}
                        {!isUser && <MessageActions parts={parts} />}
                        {!isUser && groundingChunks && <GroundingCitations groundingChunks={groundingChunks} />}
                    </div>
                </div>
                {isUser && <Avatar role={role} />}
            </div>
            {!isUser && suggestions && <div className="ml-12"><Suggestions suggestions={suggestions} onSelect={handleSuggestion} /></div>}
        </div>
    );
};

export default ChatMessage;