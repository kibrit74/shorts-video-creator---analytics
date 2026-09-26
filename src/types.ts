export interface Trend {
  title: string;
  category: string;
  popularity: string;
  description: string;
  videoTempo: string;
  viralHook: string;
  suggestedPlatform: string;
}

export interface VideoScene {
  sceneNumber: number;
  duration: number;
  subtitle: string;
  narration: string;
  visualDescription: string;
  searchQuery: string;
  transition: string;
  subtitleStyle?: string;
  subtitleColor?: string;
  subtitleFont?: string;
  subtitleAnimation?: string;
  captionPresetId?: string;
  imageUrl?: string;
  imageThumbUrl?: string;
  imageSource?: string;
  imageAuthor?: string;
  imagePageUrl?: string;
  imageScale?: number;
  imagePositionX?: number;
  imagePositionY?: number;
  audioBase64?: string;
  audioMimeType?: string;
  audioSource?: "tts" | "upload";
  audioName?: string;
  audioUrl?: string;
  videoUrl?: string;
  videoSource?: string;
  videoAuthor?: string;
  videoPageUrl?: string;
  mediaType?: "image" | "video";
  subtitleX?: number;
  subtitleY?: number;
  subtitleWidth?: number;
  subtitleScale?: number;
}

export interface VideoScript {
  title: string;
  description: string;
  soundMood: string;
  scenes: VideoScene[];
}

export interface AnalysisResult {
  score: number;
  viralPotential: string;
  retentionTip: string;
  improvedTitle: string[];
  recommendedHashtags: string[];
  optimalPostTime: string;
  feedbackText: string;
}
