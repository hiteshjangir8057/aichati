

import { GoogleGenAI, Modality, FunctionDeclaration, Type, GenerateContentResponse } from "@google/genai";
import type { Message, Part, ChatSettings } from '../types';

const getAIClient = () => {
    // Prioritize custom API key from local storage
    const customApiKey = localStorage.getItem('gemini-api-key');
    const apiKey = customApiKey || process.env.API_KEY;

    if (!apiKey) {
        throw new Error("API key is not configured. Please set it in the settings or ensure the API_KEY environment variable is set.");
    }
    return new GoogleGenAI({ apiKey });
};

export const generateContentStream = async (history: Message[], newPromptParts: Part[], settings: ChatSettings, personality?: string) => {
  const ai = getAIClient();
  const modelName = settings.useThinkingMode ? 'gemini-2.5-pro' : 'gemini-2.5-flash';
  
  const contents = history.map(msg => ({
      role: msg.role,
      parts: msg.parts.flatMap(p => {
        const apiParts = [];
        if (p.text) {
          apiParts.push({ text: p.text });
        }
        if (p.inlineData) {
          apiParts.push({ inlineData: p.inlineData });
        }
        return apiParts;
      })
  }));

  contents.push({ role: 'user', parts: newPromptParts });

  const tools: any[] = [];
  if (settings.useGoogleSearch) tools.push({ googleSearch: {} });
  if (settings.useGoogleMaps) tools.push({ googleMaps: {} });
  
  const config: any = {};
  if (tools.length > 0) config.tools = tools;
  if (settings.useThinkingMode) config.thinkingConfig = { thinkingBudget: 32768 };

  const codeInstruction = "IMPORTANT: When you provide code, you MUST specify the language and wrap the code in triple backticks (```). For example: ```html\\n...code here...\\n```. Also add two newlines before the code block for clean separation.";
  const finalPersonality = personality ? `${personality}\\n\\n${codeInstruction}` : codeInstruction;
  config.systemInstruction = finalPersonality;


  return ai.models.generateContentStream({
    model: modelName,
    contents,
    config,
  });
};

export const generateTitle = async (history: Message[]): Promise<string> => {
    const ai = getAIClient();
    const prompt = `Based on the following conversation, generate a short, concise title (max 5 words).
    
    Conversation:
    ${history.map(m => `${m.role}: ${m.parts.map(p => p.text || '[image]').join(' ')}`).join('\\n')}
    
    Title:`;
    
    try {
        const response = await ai.models.generateContent({ model: 'gemini-2.5-flash', contents: prompt });
        return response.text.trim();
    } catch (e) {
        console.error("Failed to generate title:", e);
        return "Untitled Chat";
    }
};

export const generateSuggestions = async (history: Message[]): Promise<string[]> => {
    const ai = getAIClient();
    const prompt = `Based on the following conversation, suggest exactly 3 short, relevant, and interesting follow-up questions the user could ask. Return ONLY a JSON array of strings.
    
    Conversation:
    ${history.map(m => `${m.role}: ${m.parts.map(p => p.text || '[image]').join(' ')}`).join('\\n')}
    
    User:`;

    try {
        const response: GenerateContentResponse = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: {
                responseMimeType: "application/json",
            }
        });
        const jsonText = response.text.trim();
        const suggestions = JSON.parse(jsonText);
        if (Array.isArray(suggestions) && suggestions.every(s => typeof s === 'string')) {
            return suggestions.slice(0, 3);
        }
    } catch (e) {
        console.error("Failed to generate suggestions:", e);
    }
    return [];
};


export const generateImage = (prompt: string, aspectRatio: string) => {
    const ai = getAIClient();
    return ai.models.generateImages({
        model: 'imagen-4.0-generate-001',
        prompt,
        config: {
            numberOfImages: 1,
            outputMimeType: 'image/jpeg',
            aspectRatio,
        },
    });
};

export const editImage = (prompt: string, image: Part) => {
    const ai = getAIClient();
    return ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: { parts: [image, { text: prompt }] },
        config: {
            responseModalities: [Modality.IMAGE],
        },
    });
};

export const generateSpeech = (text: string) => {
    const ai = getAIClient();
    return ai.models.generateContent({
        model: "gemini-2.5-flash-preview-tts",
        contents: [{ parts: [{ text }] }],
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Kore' },
              },
          },
        },
      });
};

const generateImageFunctionDeclaration: FunctionDeclaration = {
  name: 'generateImage',
  parameters: {
    type: Type.OBJECT,
    description: 'Generates an image based on a user prompt and aspect ratio.',
    properties: {
      prompt: { type: Type.STRING, description: 'The text prompt to generate the image from.' },
      aspectRatio: { type: Type.STRING, description: 'The aspect ratio for the image, e.g., "1:1", "16:9". Defaults to "1:1".' },
    },
    required: ['prompt'],
  },
};

export const connectLiveSession = (callbacks: any, personality?: string) => {
    const ai = getAIClient();
    // FIX: Corrected malformed template literal by properly escaping backticks and removing an extra trailing backtick.
    const livePersonality = `${personality || ''}\\n\\nIMPORTANT: When the user asks for code, provide a brief one-sentence introduction, followed by two newlines, and then provide the code. You MUST wrap the code in triple backticks (\`\`\`) and specify the language. For example: \`\`\`html\\n...code here...\\n\`\`\``;
    
    return ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        callbacks,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: {prebuiltVoiceConfig: {voiceName: 'Zephyr'}},
          },
          tools: [{ functionDeclarations: [generateImageFunctionDeclaration] }],
          systemInstruction: livePersonality
        },
      });
}
