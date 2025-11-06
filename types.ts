export type Role = 'user' | 'model';
export type Mode = 'chat' | 'live' | 'imageGen' | 'imageEdit';

export interface GroundingChunk {
  web?: {
    uri: string;
    title: string;
  };
  maps?: {
    uri: string;
    title: string;
    placeAnswerSources?: {
        reviewSnippets: {
            uri: string;
            text: string;
        }[];
    }
  };
}

export interface Part {
  text?: string;
  inlineData?: {
    mimeType: string;
    data: string;
  };
}

export interface Message {
  role: Role;
  parts: Part[];
  groundingChunks?: GroundingChunk[];
  isLiveTurn?: boolean;
  suggestions?: string[];
}

export interface ChatSession {
    id: string;
    title: string;
    messages: Message[];
    createdAt: number;
}

export interface ChatSettings {
    useGoogleSearch: boolean;
    useGoogleMaps: boolean;
    useThinkingMode: boolean;
}