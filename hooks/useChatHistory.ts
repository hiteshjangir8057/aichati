
import { useState, useCallback, useRef, useEffect } from 'react';
import type { Message, Part, ChatSettings, ChatSession } from '../types';
import * as geminiService from '../services/geminiService';
import { fileToBase64 } from '../utils/fileUtils';
import { decode, decodeAudioData, encode } from '../utils/audioUtils';
import { LiveServerMessage, Blob as GenAiBlob } from "@google/genai";

const STORAGE_KEY = 'ai-chati-sessions';
const MAX_RECONNECT_ATTEMPTS = 5;

export const useChatHistory = () => {
    const [sessions, setSessions] = useState<ChatSession[]>([]);
    const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isProcessing, setIsProcessing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [personality, setPersonality] = useState('');
    const [liveStream, setLiveStream] = useState<MediaStream | null>(null);

    const stopGenerationRef = useRef(false);
    const activeSession = sessions.find(s => s.id === activeSessionId) || null;
    const activeMessages = activeSession?.messages || [];

    useEffect(() => {
        try {
            const savedSessions = localStorage.getItem(STORAGE_KEY);
            if (savedSessions) {
                const parsedSessions = JSON.parse(savedSessions);
                setSessions(parsedSessions);
                if (parsedSessions.length > 0) {
                     const sorted = [...parsedSessions].sort((a,b) => b.createdAt - a.createdAt);
                     setActiveSessionId(sorted[0].id);
                } else {
                    createNewChat();
                }
            } else {
                createNewChat();
            }
            const savedPersonality = localStorage.getItem('ai-personality') || '';
            if (savedPersonality) setPersonality(savedPersonality);

        } catch (e) {
            console.error("Failed to load sessions from storage", e);
            createNewChat();
        }
    }, []);

    useEffect(() => {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
        } catch (e) {
            console.error("Failed to save sessions to storage", e);
        }
    }, [sessions]);

    const handleApiError = (e: any, context?: string) => {
        console.error(`Error in ${context || 'API call'}:`, e);
        let errorMessage = "An unexpected error occurred. Please try again.";
        if (typeof e.message === 'string') {
            if (e.message.toLowerCase().includes('api key not valid')) {
                errorMessage = "Invalid API Key. Please check your configuration in Settings.";
            } else if (e.message.toLowerCase().includes('failed to fetch')) {
                errorMessage = "Network error. Please check your internet connection.";
            } else {
                errorMessage = e.message;
            }
        }
        setError(errorMessage);
    };
    
    const createNewChat = useCallback(() => {
        const newSession: ChatSession = {
            id: Date.now().toString(),
            title: 'New Chat',
            messages: [],
            createdAt: Date.now(),
        };
        setSessions(prev => [newSession, ...prev]);
        setActiveSessionId(newSession.id);
        setError(null);
    }, []);

    const deleteChat = useCallback((sessionId: string) => {
        setSessions(prev => prev.filter(s => s.id !== sessionId));
        if (activeSessionId === sessionId) {
            const remainingSessions = sessions.filter(s => s.id !== sessionId);
            if(remainingSessions.length > 0) {
                setActiveSessionId([...remainingSessions].sort((a,b) => b.createdAt - a.createdAt)[0].id);
            } else {
                createNewChat();
            }
        }
    }, [activeSessionId, sessions, createNewChat]);

    const selectChat = useCallback((sessionId: string) => {
        setActiveSessionId(sessionId);
    }, []);
    
    const renameChat = useCallback((sessionId: string, newTitle: string) => {
        setSessions(prev => prev.map(s => s.id === sessionId ? {...s, title: newTitle} : s));
    }, []);
    
    const updateActiveSessionMessages = useCallback((updater: (prevMessages: Message[]) => Message[]) => {
        if (!activeSessionId) return;
        setSessions(prevSessions => {
            return prevSessions.map(session =>
                session.id === activeSessionId
                    ? { ...session, messages: updater(session.messages) }
                    : session
            );
        });
    }, [activeSessionId]);

    const addMessage = useCallback((role: 'user' | 'model', parts: Part[], groundingChunks?: any[]) => {
        updateActiveSessionMessages(prev => [...prev, { role, parts, groundingChunks }]);
    }, [updateActiveSessionMessages]);
    
    const liveSessionRef = useRef<any>(null);
    const audioContextRef = useRef<{ input: AudioContext, output: AudioContext } | null>(null);
    const audioStreamRef = useRef<MediaStream | null>(null);
    const audioProcessorRef = useRef<ScriptProcessorNode | null>(null);
    const nextAudioTimeRef = useRef(0);
    const audioSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
    const [isLive, setIsLive] = useState(false);
    const reconnectAttemptsRef = useRef(0);
    const keepAliveIntervalRef = useRef<number | null>(null);

    const stopGeneration = () => {
        stopGenerationRef.current = true;
    };

    const stopLiveSession = useCallback((isManualStop = false) => {
        if (!isManualStop && reconnectAttemptsRef.current < MAX_RECONNECT_ATTEMPTS) {
            return;
        }
        liveSessionRef.current?.close();
        audioStreamRef.current?.getTracks().forEach(track => track.stop());
        setLiveStream(null);
        audioProcessorRef.current?.disconnect();
        audioContextRef.current?.input.close().catch(() => {});
        audioContextRef.current?.output.close().catch(() => {});
        audioSourcesRef.current.forEach(source => source.stop());
        if (keepAliveIntervalRef.current) {
            clearInterval(keepAliveIntervalRef.current);
        }
        
        liveSessionRef.current = null;
        audioStreamRef.current = null;
        audioProcessorRef.current = null;
        audioContextRef.current = null;
        audioSourcesRef.current.clear();
        nextAudioTimeRef.current = 0;
        reconnectAttemptsRef.current = 0;
        keepAliveIntervalRef.current = null;
        
        setIsLive(false);
        setIsLoading(false);
    }, []);

    const processStream = async (stream: AsyncGenerator<any, any, unknown>) => {
        stopGenerationRef.current = false;
        setIsProcessing(true);
        let fullResponse = "";
        let groundingChunks: any[] = [];
    
        updateActiveSessionMessages(prev => [...prev, { role: 'model', parts: [{ text: '' }] }]);

        for await (const chunk of stream) {
            if (stopGenerationRef.current) {
                break;
            }
            if (chunk.candidates?.[0]?.groundingMetadata?.groundingChunks) {
                groundingChunks = chunk.candidates[0].groundingMetadata.groundingChunks;
            }
            const chunkText = chunk.text;
            if (chunkText) {
                fullResponse += chunkText;
                updateActiveSessionMessages(prev => {
                    const newMessages = [...prev];
                    const lastMessage = [...newMessages].reverse().find(m => m.role === 'model');
                    if (lastMessage) {
                        lastMessage.parts = [{ text: fullResponse }];
                        lastMessage.groundingChunks = groundingChunks;
                    }
                    return newMessages;
                });
            }
        }
        setIsProcessing(false);
        stopGenerationRef.current = false;
        return fullResponse;
    };
    
    const generateAndSetSuggestions = async (sessionId: string) => {
        const currentSession = sessions.find(s => s.id === sessionId);
        if (!currentSession || stopGenerationRef.current) return;
        const currentMessages = currentSession.messages;

        if (currentMessages.length > 0) {
            try {
                const suggestions = await geminiService.generateSuggestions(currentMessages);
                if (suggestions.length > 0) {
                    setSessions(prevSessions =>
                        prevSessions.map(session => {
                            if (session.id === sessionId) {
                                const newMessages = [...session.messages];
                                const lastMessage = [...newMessages].reverse().find(m => m.role === 'model');
                                if (lastMessage) {
                                    lastMessage.suggestions = suggestions;
                                }
                                return { ...session, messages: newMessages };
                            }
                            return session;
                        })
                    );
                }
            } catch (e) {
                console.error("Suggestion generation failed:", e);
            }
        }
    };

    const sendMessage = useCallback(async (prompt: string, settings: ChatSettings, imageFile?: File) => {
        if (isLoading || !activeSessionId) return;
        
        setIsLoading(true);
        setError(null);
    
        const userParts: Part[] = [];
        if (imageFile) {
            try {
                userParts.push({ inlineData: { mimeType: imageFile.type, data: await fileToBase64(imageFile) } });
            } catch (e) {
                setError("Failed to process image file.");
                setIsLoading(false);
                return;
            }
        }
        if (prompt.trim()) userParts.push({ text: prompt });
    
        addMessage('user', userParts);
    
        try {
            const currentHistory = sessions.find(s => s.id === activeSessionId)?.messages || [];
            
            const isNewChat = activeSession?.title === 'New Chat';

            const stream = await geminiService.generateContentStream(currentHistory, userParts, settings, personality);
            await processStream(stream);
            
            if (isNewChat && !stopGenerationRef.current) {
                const updatedHistory = sessions.find(s => s.id === activeSessionId)?.messages || [];
                const title = await geminiService.generateTitle(updatedHistory.slice(0, 2));
                renameChat(activeSessionId, title);
            }
            
            await generateAndSetSuggestions(activeSessionId);

        } catch (e: any) {
            handleApiError(e, 'sendMessage');
        } finally {
            setIsLoading(false);
            setIsProcessing(false);
        }
    }, [isLoading, sessions, activeSessionId, activeSession?.title, personality, addMessage, renameChat]);
    
    const generateImage = useCallback(async (prompt: string, aspectRatio: string) => {
        if (isLoading) return;
        setIsLoading(true);
        setError(null);
        addMessage('user', [{ text: `Generate an image: "${prompt}" with aspect ratio ${aspectRatio}` }]);
        try {
            const response = await geminiService.generateImage(prompt, aspectRatio);
            const imageBytes = response?.generatedImages?.[0]?.image?.imageBytes;
            if (imageBytes) {
                addMessage('model', [{ inlineData: { mimeType: 'image/jpeg', data: imageBytes } }]);
            } else {
                addMessage('model', [{ text: "Sorry, I couldn't generate the image. It might be due to safety settings." }]);
            }
        } catch(e: any) {
            handleApiError(e, 'generateImage');
        } finally {
            setIsLoading(false);
        }
    }, [isLoading, addMessage]);
    
    const editImage = useCallback(async (prompt: string, imageFile: File) => {
        if (isLoading || !prompt.trim() || !imageFile) return;
        setIsLoading(true);
        setError(null);
        try {
            const imagePart = { inlineData: { mimeType: imageFile.type, data: await fileToBase64(imageFile) } };
            addMessage('user', [imagePart, { text: `Edit image: "${prompt}"` }]);
            
            const response = await geminiService.editImage(prompt, imagePart);
            const editedImagePart = response.candidates?.[0]?.content?.parts?.[0];
            
            if (editedImagePart?.inlineData?.data && editedImagePart.inlineData.mimeType) {
                addMessage('model', [{ inlineData: { mimeType: editedImagePart.inlineData.mimeType, data: editedImagePart.inlineData.data } }]);
            } else {
                 addMessage('model', [{ text: "Sorry, I couldn't edit the image. It might be due to safety settings." }]);
            }
        } catch(e: any) {
            handleApiError(e, 'editImage');
        } finally {
            setIsLoading(false);
        }
    }, [isLoading, addMessage]);
    
    const startLiveSession = useCallback(async () => {
        const sessionIdForThisLiveSession = activeSessionId;
        if (isLive || !sessionIdForThisLiveSession) return;
    
        setIsLoading(true);
        setError(null);
        reconnectAttemptsRef.current = 0;

        const connect = async () => {
            const updateMessagesForThisSession = (updater: (prevMessages: Message[]) => Message[]) => {
                setSessions(prevSessions =>
                    prevSessions.map(session =>
                        session.id === sessionIdForThisLiveSession
                            ? { ...session, messages: updater(session.messages) }
                            : session
                    )
                );
            };
            
            try {
                const inputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
                const outputAudioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
                audioContextRef.current = { input: inputAudioContext, output: outputAudioContext };
                
                const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
                audioStreamRef.current = stream;
                setLiveStream(stream);
        
                const sessionPromise = geminiService.connectLiveSession({
                    onopen: () => {
                        setIsLive(true);
                        setIsLoading(false);
                        setError(null);
                        reconnectAttemptsRef.current = 0;
        
                        const source = inputAudioContext.createMediaStreamSource(stream);
                        const scriptProcessor = inputAudioContext.createScriptProcessor(4096, 1, 1);
                        audioProcessorRef.current = scriptProcessor;
        
                        scriptProcessor.onaudioprocess = (audioProcessingEvent) => {
                            const inputData = audioProcessingEvent.inputBuffer.getChannelData(0);
                            const pcmBlob: GenAiBlob = {
                                data: encode(new Uint8Array(new Int16Array(inputData.map(x => x * 32768)).buffer)),
                                mimeType: 'audio/pcm;rate=16000',
                            };
                            sessionPromise.then((session) => session.sendRealtimeInput({ media: pcmBlob }));
                        };
                        source.connect(scriptProcessor);
                        scriptProcessor.connect(inputAudioContext.destination);

                        if (keepAliveIntervalRef.current) clearInterval(keepAliveIntervalRef.current);
                        keepAliveIntervalRef.current = window.setInterval(() => {
                            const pcmBlob: GenAiBlob = { data: encode(new Uint8Array(2)), mimeType: 'audio/pcm;rate=16000' };
                            sessionPromise.then((session) => session.sendRealtimeInput({ media: pcmBlob }));
                        }, 20000);
                    },
                    onmessage: async (message: LiveServerMessage) => {
                        if (message.toolCall) {
                            for (const fc of message.toolCall.functionCalls) {
                                let result = "ok";
                                if (fc.name === 'generateImage') {
                                    const genPrompt = fc.args.prompt as string;
                                    const genAR = fc.args.aspectRatio as string || '1:1';
                                    updateMessagesForThisSession(prev => [...prev, { role: 'user', parts: [{ text: `Generate an image: "${genPrompt}"`}]}]);
                                    geminiService.generateImage(genPrompt, genAR)
                                        .then(response => {
                                            const imageBytes = response?.generatedImages?.[0]?.image?.imageBytes;
                                            if (imageBytes) {
                                                updateMessagesForThisSession(prev => [...prev, { role: 'model', parts: [{ inlineData: { mimeType: 'image/jpeg', data: imageBytes } }]}]);
                                            } else {
                                                updateMessagesForThisSession(prev => [...prev, { role: 'model', parts: [{ text: "Sorry, I couldn't generate the image from your voice command." }]}]);
                                            }
                                        });
                                    result = `Generating image for prompt: ${genPrompt}`;
                                }
                                sessionPromise.then((session) => session.sendToolResponse({functionResponses: {id : fc.id, name: fc.name, response: { result }}}));
                            }
                        }
        
                        const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
                        if (base64Audio && audioContextRef.current) {
                            nextAudioTimeRef.current = Math.max(nextAudioTimeRef.current, audioContextRef.current.output.currentTime);
                            const audioBuffer = await decodeAudioData(decode(base64Audio), audioContextRef.current.output, 24000, 1);
                            const source = audioContextRef.current.output.createBufferSource();
                            source.buffer = audioBuffer;
                            source.connect(audioContextRef.current.output.destination);
                            source.onended = () => audioSourcesRef.current.delete(source);
                            source.start(nextAudioTimeRef.current);
                            nextAudioTimeRef.current += audioBuffer.duration;
                            audioSourcesRef.current.add(source);
                        }
                         if (message.serverContent?.interrupted) {
                            audioSourcesRef.current.forEach(source => source.stop());
                            audioSourcesRef.current.clear();
                            nextAudioTimeRef.current = 0;
                        }
        
                        updateMessagesForThisSession(prevMessages => {
                            let newMessages = [...prevMessages];
                            const findLastIndex = (arr: any[], predicate: (val: any) => boolean) => {
                                for (let i = arr.length - 1; i >= 0; i--) {
                                    if (predicate(arr[i])) return i;
                                }
                                return -1;
                            };

                            const userTurnInProgressIndex = findLastIndex(newMessages, m => m.role === 'user' && m.isLiveTurn);
                            const modelTurnInProgressIndex = findLastIndex(newMessages, m => m.role === 'model' && m.isLiveTurn);

                            if (message.serverContent?.inputTranscription?.text) {
                                const text = message.serverContent.inputTranscription.text;
                                if (userTurnInProgressIndex === -1) {
                                    newMessages.push({ role: 'user', parts: [{ text }], isLiveTurn: true });
                                } else {
                                    newMessages[userTurnInProgressIndex] = { ...newMessages[userTurnInProgressIndex], parts: [{ text: newMessages[userTurnInProgressIndex].parts[0].text + text }] };
                                }
                            }
                            
                            const modelContent = message.serverContent?.modelTurn?.parts?.[0]?.text;
                            const transcriptionContent = message.serverContent?.outputTranscription?.text;

                            if (modelContent || transcriptionContent) {
                                if (modelTurnInProgressIndex === -1) {
                                    newMessages.push({ role: 'model', parts: [{ text: modelContent || transcriptionContent }], isLiveTurn: true });
                                } else {
                                    const oldMessage = newMessages[modelTurnInProgressIndex];
                                    const newText = modelContent || (oldMessage.parts[0].text + (transcriptionContent || ''));
                                    newMessages[modelTurnInProgressIndex] = { ...oldMessage, parts: [{ text: newText }] };
                                }
                            }

                            if (message.serverContent?.turnComplete) {
                                newMessages = newMessages.map(m => m.isLiveTurn ? { ...m, isLiveTurn: false } : m);
                            }
                            
                            return newMessages;
                        });


                         if (message.serverContent?.turnComplete) {
                            generateAndSetSuggestions(sessionIdForThisLiveSession);
                        }
                    },
                    onerror: (e: ErrorEvent) => { 
                        console.error("Live session error:", e);
                        reconnectAttemptsRef.current++;
                        if (reconnectAttemptsRef.current < MAX_RECONNECT_ATTEMPTS) {
                            const delay = Math.pow(2, reconnectAttemptsRef.current) * 1000;
                            setError(`Connection lost. Reconnecting in ${delay/1000}s...`);
                            setTimeout(connect, delay);
                        } else {
                            setError("Live session failed after multiple reconnection attempts."); 
                            stopLiveSession(true);
                        }
                    },
                    onclose: () => {
                        stopLiveSession(false);
                    },
                }, personality);
                liveSessionRef.current = await sessionPromise;
        
            } catch (e: any) {
                handleApiError(e, 'startLiveSession');
                setIsLoading(false);
            }
        };

        connect();

    }, [isLive, activeSessionId, personality, stopLiveSession, sessions]);


    return { 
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
    };
};
