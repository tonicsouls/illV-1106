# Feature Plan: Storyboard to Video Automation

This document outlines the plan to integrate the Storybook Illustrator with the AI Illustration Animator, allowing users to automatically convert their illustrated story pages into a video timeline.

## 1. Core Objective

The primary goal is to create a seamless workflow where a user can import all illustrated pages from their storybook project directly into the animator. Each page will become a distinct video "shot" in a timeline, using the page's illustration as the starting image and its text as the animation prompt.

## 2. Key Features & User Flow

1.  **Import Button:** An "Import from Storyboard" button will be added to the Animator workspace. This is only available for projects that also have a storybook.
2.  **Timeline Creation:** Clicking this button will clear the existing animation timeline and populate it with new `VideoShot` objects, one for each illustrated page in the project.
3.  **Data Mapping:**
    *   `VideoShot.sourceImageUrl` will be populated with `Page.activeImageUrl`.
    *   `VideoShot.prompt` will be populated with `Page.text`.
    *   `VideoShot.status` will be set to `'pending'`.
4.  **Visual Timeline:** The Animator's UI will be redesigned from a single-video view to a timeline/shot list view. Each shot will display:
    *   A thumbnail (from `sourceImageUrl`).
    *   The prompt.
    *   The current status (`Pending`, `Generating`, `Ready`, `Failed`).
5.  **Sequential Generation:** A "Generate All" button will kick off the video generation process. The animator will process shots sequentially:
    *   It finds the first `'pending'` shot.
    *   Changes its status to `'generating'` and calls the Veo API using the page's illustration as the starting image.
    *   Upon successful completion, it finds the next `'pending'` shot and starts its generation automatically.
6.  **Video Preview:** Clicking on a 'Ready' shot in the timeline will load its video into a main preview player.
7.  **Contextual Controls:** The right-hand control panel will allow users to edit the prompt of the currently *selected* shot in the timeline.

## 3. Technical Implementation Details

### 3.1. Data Model (`types.ts`)

The `VideoShot` interface will be extended to support the source image from the storyboard.

```ts
export interface VideoShot {
  id: string;
  prompt: string;
  status: 'pending' | 'generating' | 'ready' | 'failed';
  videoUrl?: string;
  operationName?: string;
  videoObject?: Video;
  durationSeconds: number;
  errorMessage?: string;
  sourceImageUrl?: string; // NEW: To hold the illustration Data URL
  sourcePageId?: string;   // NEW: To link back to the source page
}
```

### 3.2. Gemini API Service (`services/geminiService.ts`)

A new function, `generateVideoFromImage`, will be created to handle image-to-video generation requests.

*   **Function Signature:** `generateVideoFromImage(prompt: string, sourceImage: { dataUrl: string; mimeType: string }, resolution: '720p' | '1080p', aspectRatio: '16:9' | '9:16'): Promise<GenerateVideosOperation>`
*   **Logic:**
    *   It will convert the `sourceImage.dataUrl` into a base64 string.
    *   It will call `ai.models.generateVideos` with the `prompt` and the `image` parameter containing the `imageBytes` (base64 data) and `mimeType`.

### 3.3. Animator UI & Logic (`components/AnimatorView.tsx`)

This component will undergo the most significant changes.

*   **UI Overhaul:**
    *   The main content area will be split into a main video previewer and a scrollable timeline of shots below it.
    *   Each shot in the timeline will be a distinct component showing a thumbnail, prompt, and status indicator.
*   **State Management:**
    *   `selectedShotId` will be added to state to track which shot is currently selected for editing or previewing.
*   **Import Logic:**
    *   A `handleImportStoryboard` function will iterate through `project.pages`, filter for those with an `activeImageUrl`, and create the initial `VideoShot[]` array for the timeline.
*   **Generation Queue Logic:**
    *   A `handleStartQueue` function will initiate the queue.
    *   The `handlePolling` function will be modified. On successful completion (`status: 'ready'`), it will trigger the generation for the next pending shot in the timeline. This ensures sequential processing.
*   **Control Panel Logic:**
    *   The prompt `textarea` will now display and edit the prompt of the `selectedShotId`.
    *   The "Extend Video" button will be disabled unless the `selectedShotId` corresponds to a shot that is 'ready'.
