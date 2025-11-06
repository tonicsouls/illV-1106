import { type Video } from '@google/genai';

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  assetType: 'character' | 'background' | 'prop' | 'styleArchetype';
}

export interface Asset {
  id: string;
  name: string;
  dataUrl: string; // base64 encoded data URL
  mimeType: string;
  folderId: string | null;
}

export type PageLayout = 'image-only' | 'text-below' | 'text-right';

export interface Page {
  id:string;
  pageNumber: number;
  text: string;
  layout: PageLayout;
  promptSuggestion: string;

  // Fields for illustrated pages
  imageUrls: string[]; 
  activeImageUrl?: string;
  posePrompt?: string;
  scenePrompt?: string;
  sourceBackgroundUrls?: string[]; 
  sourceCharacterIds?: string[];
  sourcePropIds?: string[];
}

export type StyleSource = 'character' | 'background' | 'archetype';

export interface SceneAnalysis {
  pose: string;
  scene: string;
}

export interface Selection {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type CharacterModelStatus = 'none' | 'training' | 'trained';
export type StyleArchetypeModelStatus = 'none' | 'training' | 'trained';

export interface Character {
  id: string;
  name: string;
  references: Asset[];
  modelStatus: CharacterModelStatus;
  useTrainedModel: boolean;
  folderId: string | null;
}

export interface StyleArchetype {
  id: string;
  name: string;
  references: Asset[];
  modelStatus: StyleArchetypeModelStatus;
  useTrainedModel: boolean;
  folderId: string | null;
}

export interface AutomationPageSetup {
  pageId: string;
  characterIds: string[];
  backgroundIds: string[];
  propIds: string[];
}

// --- New Interfaces for Page Editor ---
export interface Layer {
  id: string;
  name: string;
  type: 'image' | 'text' | 'drawing';
  // Image and Drawing properties
  assetId?: string; // Links to an asset in the project
  dataUrl?: string; // For images or drawing layer content
  // Text properties
  text?: string;
  fontSize?: number;
  color?: string;
  // Transform properties
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  isVisible: boolean;
  opacity?: number;
}

export interface CanvasPage {
  id: string;
  name: string;
  layers: Layer[];
}
// --- End New Interfaces ---

// --- New Interfaces for Compiler ---
export interface Cover {
  title: string;
  author: string;
  font: string;
  textColor: string;
  backgroundColor: string;
  imageUrl: string | null;
}
// --- End New Interfaces ---

// --- New Interfaces for Animator ---
export interface VideoShot {
  id: string;
  prompt: string;
  status: 'pending' | 'generating' | 'ready' | 'failed';
  videoUrl?: string; // Blob URL for client-side playback
  operationName?: string;
  videoObject?: Video; // The object returned by Veo API, used for extension
  durationSeconds: number;
  errorMessage?: string;
  sourceImageUrl?: string;
  sourcePageId?: string;
}
// --- End New Interfaces ---


export interface Project {
  id: string;
  title: string;
  type: 'storybook' | 'video';
  
  characters: Character[];
  styleArchetypes: StyleArchetype[];
  backgrounds: Asset[];
  props: Asset[];
  folders: Folder[];
  compositions: CanvasPage[];
  generationsCompleted: number;

  // Storybook-specific fields
  bookSize?: string;
  pages?: Page[];
  automationSetup?: AutomationPageSetup[];
  cover?: Cover;
  sequence?: string[]; 
  
  // Animator-specific fields
  animationTimeline?: VideoShot[];
}

export interface Settings {
  darkMode: boolean;
  autoSave: boolean;
  aiSuggestions: boolean;
}