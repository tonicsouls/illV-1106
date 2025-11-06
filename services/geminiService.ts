import { GoogleGenAI, Modality, Type, GenerateVideosOperation, Video } from "@google/genai";
import { type Asset, type StyleSource, type SceneAnalysis, type Selection, type Character } from '../types';

if (!process.env.API_KEY) {
  // This is a placeholder for development. In a real environment,
  // the key is expected to be set.
  // We'll proceed, but API calls will fail without a key.
  console.warn("API_KEY environment variable not set. Gemini API calls will fail.");
}


// --- Retry Logic ---
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// FIX: Correctly type the withRetry higher-order function to handle GeminiClient injection.
const withRetry = <A extends any[], R>(
  apiCall: (client: GeminiClient, ...args: A) => Promise<R>
) => {
  return async (...args: A): Promise<R> => {
    let retries = 3;
    let delay = 1000;
    while (retries > 0) {
      try {
        // Create a new instance right before the call to use the latest API key from the dialog
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY! });
        const models = {
            ...ai.models,
            generateVideos: ai.models.generateVideos.bind(ai.models),
            generateContent: ai.models.generateContent.bind(ai.models),
            generateImages: ai.models.generateImages.bind(ai.models),
        };
        const operations = {
             ...ai.operations,
            getVideosOperation: ai.operations.getVideosOperation.bind(ai.operations),
        };
        
        const dynamicClient = { models, operations };

        // Pass the dynamic client as the first argument to the actual API call
        return await apiCall(dynamicClient, ...args);
      } catch (error: any) {
        let errorCode = 0;
        let isRetryable = false;

        if (error.message?.includes("Requested entity was not found.")) {
            // This specific error for Veo means the API key is likely invalid or not permissioned.
            // It's not retryable in the traditional sense, but we want to bubble it up for the UI to handle.
            throw error;
        }

        try {
            // Errors from the API are often stringified JSON in the message
            const parsedError = JSON.parse(error.message);
            errorCode = parsedError?.error?.code;
        } catch (e) {
            // Not a JSON error message, check for status text
            if (error.message?.includes("RESOURCE_EXHAUSTED")) {
                errorCode = 429;
            }
        }
        
        if (errorCode === 429 || errorCode === 500) {
            isRetryable = true;
        }
        
        console.warn(`API call failed with code ${errorCode}. Retries left: ${retries - 1}`);

        if (isRetryable) {
            retries--;
            if (retries > 0) {
                await sleep(delay);
                delay *= 2; // Exponential backoff
            } else {
                throw new Error(`API call failed after multiple retries: ${error.message}`);
            }
        } else {
          // Non-retryable error
          throw error;
        }
      }
    }
    // Should not be reached, but satisfies TypeScript
    throw new Error("API call failed unexpectedly after exhausting retries.");
  };
};

// --- API Client Type ---
type GeminiClient = {
    models: Pick<GoogleGenAI['models'], 'generateVideos' | 'generateContent' | 'generateImages'>;
    operations: Pick<GoogleGenAI['operations'], 'getVideosOperation'>;
}

// --- Video Generation ---

export const generateInitialVideo = withRetry(async (
    ai: GeminiClient,
    prompt: string,
    resolution: '720p' | '1080p',
    aspectRatio: '16:9' | '9:16'
): Promise<GenerateVideosOperation> => {
    let operation = await ai.models.generateVideos({
        model: 'veo-3.1-fast-generate-preview',
        prompt: prompt,
        config: {
            numberOfVideos: 1,
            resolution: resolution,
            aspectRatio: aspectRatio
        }
    });
    return operation;
});

export const generateVideoFromImage = withRetry(async (
    ai: GeminiClient,
    prompt: string,
    sourceImage: { dataUrl: string; mimeType: string },
    resolution: '720p' | '1080p',
    aspectRatio: '16:9' | '9:16'
): Promise<GenerateVideosOperation> => {
    const base64Data = sourceImage.dataUrl.split(',')[1];
    if (!base64Data) {
        throw new Error("Invalid source image data URL.");
    }

    let operation = await ai.models.generateVideos({
        model: 'veo-3.1-fast-generate-preview',
        prompt: prompt,
        image: {
            imageBytes: base64Data,
            mimeType: sourceImage.mimeType,
        },
        config: {
            numberOfVideos: 1,
            resolution: resolution,
            aspectRatio: aspectRatio
        }
    });
    return operation;
});

export const extendVideo = withRetry(async (
    ai: GeminiClient,
    prompt: string,
    previousVideo: Video
): Promise<GenerateVideosOperation> => {
    let operation = await ai.models.generateVideos({
        model: 'veo-3.1-generate-preview',
        prompt: prompt,
        video: previousVideo,
        config: {
            numberOfVideos: 1,
            resolution: '720p',
            aspectRatio: previousVideo.aspectRatio as '16:9' | '9:16',
        }
    });
    return operation;
});


export const pollVideoOperation = withRetry(async (
    ai: GeminiClient,
    operation: GenerateVideosOperation
): Promise<GenerateVideosOperation> => {
    return await ai.operations.getVideosOperation({ operation: operation });
});

export const fetchVideoBlobUrl = withRetry(async (ai: GeminiClient, downloadUri: string): Promise<string> => {
    // The response.body contains the MP4 bytes. You must append an API key when fetching from the download link.
    const response = await fetch(`${downloadUri}&key=${process.env.API_KEY}`);
    if (!response.ok) {
        throw new Error(`Failed to download video: ${response.statusText}`);
    }
    const blob = await response.blob();
    return URL.createObjectURL(blob);
});


// --- End Video Generation ---


const fileToGenerativePart = (dataUrl: string, mimeType: string) => {
  const base64Data = dataUrl.split(',')[1];
  if (!base64Data) {
    throw new Error("Invalid data URL provided.");
  }
  return {
    inlineData: {
      data: base64Data,
      mimeType,
    },
  };
};

export const generateBackground = withRetry(async (ai: GeminiClient, prompt: string, styleCharacter: Asset | null, bookSize: string | null): Promise<Asset> => {
    try {
        let fullPrompt = prompt;
        if (styleCharacter) {
            fullPrompt = `${prompt}, in the beautiful, whimsical art style of a children's storybook, matching the style of the main character.`
        }

        const getAspectRatioForBookSize = (size: string | null): '1:1' | '4:3' | '3:4' | '16:9' | '9:16' => {
            switch(size) {
                case '10" x 8" Landscape': return '4:3';
                case '11" x 8.5" Landscape': return '4:3';
                case '8.5" x 11" Portrait': return '3:4';
                case '8.5" x 8.5" Square': return '1:1';
                default: return '1:1';
            }
        };

        const response = await ai.models.generateImages({
            model: 'imagen-4.0-generate-001',
            prompt: fullPrompt,
            config: {
              numberOfImages: 1,
              outputMimeType: 'image/jpeg',
              aspectRatio: getAspectRatioForBookSize(bookSize),
            },
        });

        if (!response.generatedImages || response.generatedImages.length === 0) {
            throw new Error("The AI did not generate a background image.");
        }
        
        const image = response.generatedImages[0].image;
        const base64ImageBytes: string = image.imageBytes;
        const mimeType = 'image/jpeg';
        const dataUrl = `data:${mimeType};base64,${base64ImageBytes}`;

        return {
            id: `gen-${Date.now()}`,
            name: prompt.substring(0, 20),
            dataUrl,
            mimeType,
            folderId: null,
        };

    } catch (error) {
        console.error("Error generating background:", error);
        if (error instanceof Error) {
            throw new Error(error.message);
        }
        throw new Error("An unknown error occurred during background generation.");
    }
});

export const analyzeSceneImage = withRetry(async (ai: GeminiClient, background: Asset): Promise<SceneAnalysis> => {
    try {
        const model = 'gemini-2.5-flash';
        const imagePart = fileToGenerativePart(background.dataUrl, background.mimeType);
        const prompt = `Analyze this image for a children's storybook. Describe the scene in rich detail. If there is a character-like figure, describe its pose, position, and action. If not, describe what a character might do here. Respond ONLY with a JSON object containing two keys: "pose" (the character's action) and "scene" (the environment description).`;
        const textPart = { text: prompt };

        const response = await ai.models.generateContent({
            model,
            contents: { parts: [imagePart, textPart] },
            config: {
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                        pose: { type: Type.STRING },
                        scene: { type: Type.STRING },
                    },
                    required: ["pose", "scene"],
                },
            },
        });

        if (response.promptFeedback?.blockReason) {
            throw new Error(`Request was blocked by the API: ${response.promptFeedback.blockReason}`);
        }

        const jsonText = response.text.trim();
        return JSON.parse(jsonText) as SceneAnalysis;

    } catch (error) {
        console.error("Error analyzing scene:", error);
        if (error instanceof Error) {
            throw new Error(error.message);
        }
        throw new Error("An unknown error occurred during scene analysis.");
    }
});

export const editIllustration = withRetry(async (
    ai: GeminiClient,
    compositeImage: Asset,
    editPrompt: string,
): Promise<{imageUrl: string; textResponse: string}> => {
    try {
        const model = 'gemini-2.5-flash-image';

        const imagePart = fileToGenerativePart(compositeImage.dataUrl, compositeImage.mimeType);
        
        const fullPrompt = `You are an expert inpainting assistant. The user has provided an image with bright pink markings. These markings are a MASK indicating the exact area to edit.
CRITICAL TASK: Apply the following instruction ONLY within the pink-masked area: "${editPrompt}".
Do NOT change any part of the image outside the pink mask.
Blend your changes seamlessly with the surrounding image.
Output ONLY the final, edited image.`;

        const textPart = { text: fullPrompt };

        const response = await ai.models.generateContent({
            model: model,
            contents: { parts: [imagePart, textPart] },
            config: {
                responseModalities: [Modality.IMAGE, Modality.TEXT],
            },
        });

        if (response.promptFeedback?.blockReason) {
            throw new Error(`Request was blocked by the API: ${response.promptFeedback.blockReason}`);
        }
        if (!response.candidates || response.candidates.length === 0) {
            throw new Error("API returned no candidates. The response may have been blocked or empty.");
        }

        let newImageUrl: string | null = null;
        let textResponse: string = "No description generated.";

        for (const part of response.candidates[0].content.parts) {
            if (part.inlineData) {
                const base64ImageBytes = part.inlineData.data;
                const mimeType = part.inlineData.mimeType;
                newImageUrl = `data:${mimeType};base64,${base64ImageBytes}`;
            } else if (part.text) {
                textResponse = part.text;
            }
        }

        if (!newImageUrl) {
            throw new Error(`API did not return an image. The model responded with: "${textResponse}"`);
        }
        
        return { imageUrl: newImageUrl, textResponse };

    } catch (error) {
        console.error("Error editing illustration:", error);
        if (error instanceof Error) {
            throw new Error(error.message);
        }
        throw new Error("An unknown error occurred during illustration editing.");
    }
});

export const inpaintImage = withRetry(async (
    ai: GeminiClient,
    compositeImage: Asset
): Promise<{imageUrl: string; textResponse: string}> => {
    try {
        const model = 'gemini-2.5-flash-image';

        const imagePart = fileToGenerativePart(compositeImage.dataUrl, compositeImage.mimeType);
        
        const fullPrompt = `You are an expert inpainting assistant (a "magic eraser"). The user has provided an image with bright pink markings. These markings are a MASK indicating the exact area to REMOVE.
CRITICAL TASK: Remove the object within the pink-masked area and realistically fill in the background (inpaint) as if the object was never there.
Do NOT change any part of the image outside the pink mask.
Blend your changes seamlessly.
Output ONLY the final, edited image.`;

        const textPart = { text: fullPrompt };

        const response = await ai.models.generateContent({
            model: model,
            contents: { parts: [imagePart, textPart] },
            config: {
                responseModalities: [Modality.IMAGE, Modality.TEXT],
            },
        });

        if (response.promptFeedback?.blockReason) {
            throw new Error(`Request was blocked by the API: ${response.promptFeedback.blockReason}`);
        }
        if (!response.candidates || response.candidates.length === 0) {
            throw new Error("API returned no candidates. The response may have been blocked or empty.");
        }

        let newImageUrl: string | null = null;
        let textResponse: string = "No description generated.";

        for (const part of response.candidates[0].content.parts) {
            if (part.inlineData) {
                const base64ImageBytes = part.inlineData.data;
                const mimeType = part.inlineData.mimeType;
                newImageUrl = `data:${mimeType};base64,${base64ImageBytes}`;
            } else if (part.text) {
                textResponse = part.text;
            }
        }

        if (!newImageUrl) {
            throw new Error(`API did not return an image. The model responded with: "${textResponse}"`);
        }
        
        return { imageUrl: newImageUrl, textResponse };

    } catch (error) {
        console.error("Error inpainting image:", error);
        if (error instanceof Error) {
            throw new Error(error.message);
        }
        throw new Error("An unknown error occurred during inpainting.");
    }
});


export const generateStyledAsset = withRetry(async (
    ai: GeminiClient,
    prompt: string, 
    styleSourceAsset: Asset,
    contentSourceAsset: Asset | null
): Promise<Asset> => {
    try {
        const model = 'gemini-2.5-flash-image';
        
        let fullPrompt: string;
        const parts: { [key: string]: any }[] = [];
        
        const stylePart = fileToGenerativePart(styleSourceAsset.dataUrl, styleSourceAsset.mimeType);

        if (contentSourceAsset) {
            fullPrompt = `You are an expert asset illustrator for children's books. Your task is to create a new asset based on the provided images and description.
PROMPT: "${prompt}"

IMAGE ROLES:
- The FIRST image is the CONTENT reference. It shows the shape and subject of the object to create.
- The SECOND image is the STYLE reference. The final output must strictly adhere to its art style (colors, textures, line work).

INSTRUCTIONS:
1. Analyze the CONTENT reference image to understand the object's form.
2. Analyze the STYLE reference image to understand the art style.
3. Re-draw the object from the CONTENT reference, but render it perfectly in the style of the STYLE reference.
4. The final asset should be of the object described in the prompt, on a transparent background.
5. Output ONLY the final image in PNG format.`;
            const contentPart = fileToGenerativePart(contentSourceAsset.dataUrl, contentSourceAsset.mimeType);
            parts.push(contentPart); // CONTENT reference
            parts.push(stylePart);   // STYLE reference
        } else {
            fullPrompt = `You are a children's book asset illustrator.
Reference Image: The provided image defines the ONLY art style you should use.
Task: Create a new illustration of: "${prompt}".
CRITICAL STYLE INSTRUCTION: The new asset MUST perfectly match the art style of the reference image.
OUTPUT FORMAT: The final output must be a single, clean illustration of the object on a transparent PNG background. Do not add any other elements.
Output ONLY the image.`;
            parts.push(stylePart); // Only style reference
        }
        
        const textPart = { text: fullPrompt };
        parts.push(textPart);
        
        const response = await ai.models.generateContent({
          model: model,
          contents: { parts: parts },
          config: {
            responseModalities: [Modality.IMAGE, Modality.TEXT],
          },
        });
        
        if (response.promptFeedback?.blockReason) {
            throw new Error(`Request was blocked by the API: ${response.promptFeedback.blockReason}`);
        }
        if (!response.candidates || response.candidates.length === 0) {
            throw new Error("API returned no candidates. The response may have been blocked or empty.");
        }

        let newImageUrl: string | null = null;
        for (const part of response.candidates[0].content.parts) {
            if (part.inlineData) {
                const base64ImageBytes = part.inlineData.data;
                const mimeType = part.inlineData.mimeType || 'image/png';
                newImageUrl = `data:${mimeType};base64,${base64ImageBytes}`;
            }
        }

        if (!newImageUrl) {
            throw new Error("API did not return an image for the styled asset.");
        }

        return {
            id: `prop-${Date.now()}`,
            name: prompt,
            dataUrl: newImageUrl,
            mimeType: 'image/png', // Assume PNG for transparency
            folderId: null,
        };
    } catch (error) {
        console.error("Error generating styled asset:", error);
        if (error instanceof Error) {
            throw new Error(error.message);
        }
        throw new Error("An unknown error occurred during styled asset generation.");
    }
});


export const generateIllustration = withRetry(async (
  ai: GeminiClient,
  backgroundAssets: Asset[],
  charactersToInclude: Character[],
  posePrompt: string,
  scenePrompt: string, // page text
  styleSourceAsset: Asset, // The single asset defining the style
  propAssets: Asset[],
  includeText: boolean,
): Promise<{imageUrl: string; textResponse: string}> => {
  try {
    const model = 'gemini-2.5-flash-image';

    const backgroundParts = backgroundAssets.map(bg => fileToGenerativePart(bg.dataUrl, bg.mimeType));
    const characterParts = charactersToInclude.flatMap(c => c.references).map(ref => fileToGenerativePart(ref.dataUrl, ref.mimeType));
    const propParts = propAssets.map(p => fileToGenerativePart(p.dataUrl, p.mimeType));
    const stylePart = fileToGenerativePart(styleSourceAsset.dataUrl, styleSourceAsset.mimeType);

    const characterNames = charactersToInclude.map(c => `'${c.name}'`).join(' and ');
    const propNames = propAssets.map(p => `'${p.name}'`).join(', ');

    let characterInstructions = '';
    if (charactersToInclude.length > 0) {
        characterInstructions = `The illustration must feature the following character(s): ${characterNames}. Their appearance and style must be consistent with their provided reference images.`;
    }

    let propInstructions = '';
    if (propAssets.length > 0) {
        propInstructions = `Seamlessly integrate the provided PROP image(s) into the scene: ${propNames}.`;
    }
    
    let textInstruction = '';
    if (includeText) {
        textInstruction = `CRITICAL: Artistically and legibly embed the following text into a suitable area of the illustration: "${scenePrompt}"`;
    }

    const fullPrompt = `You are an expert children's book illustrator.
Primary Style Source: The provided STYLE SOURCE image is the definitive style guide. The entire final illustration MUST perfectly match this art style.

Scene Composition:
1.  Create an illustration for a children's storybook that depicts the following scene: "${scenePrompt}". The provided BACKGROUND images are visual references for the environment.
2.  ${characterInstructions} The characters should be performing actions relevant to the scene, generally described as: "${posePrompt}".
3.  ${propInstructions}

${textInstruction}

Adhere strictly to the art style of the STYLE SOURCE. Output ONLY the final, beautiful illustration.`;


    const textPart = { text: fullPrompt };
    
    // Combine all image parts
    const allParts = [stylePart, ...backgroundParts, ...characterParts, ...propParts, textPart];
    
    const response = await ai.models.generateContent({
      model: model,
      contents: { parts: allParts },
      config: {
        responseModalities: [Modality.IMAGE, Modality.TEXT],
      },
    });

    if (response.promptFeedback?.blockReason) {
        throw new Error(`Request was blocked by the API: ${response.promptFeedback.blockReason}`);
    }
    if (!response.candidates || response.candidates.length === 0) {
        throw new Error("API returned no candidates. The response may have been blocked or empty.");
    }

    let newImageUrl: string | null = null;
    let textResponse: string = "No description generated.";

    for (const part of response.candidates[0].content.parts) {
        if (part.inlineData) {
            const base64ImageBytes = part.inlineData.data;
            const mimeType = part.inlineData.mimeType;
            newImageUrl = `data:${mimeType};base64,${base64ImageBytes}`;
        } else if (part.text) {
            textResponse = part.text;
        }
    }

    if (!newImageUrl) {
        let errorMessage = "API did not return an image.";
        if (textResponse && textResponse !== "No description generated.") {
            errorMessage += ` The model responded with: "${textResponse}"`;
        }
        console.error("Image generation failed. Full API response:", response);
        throw new Error(errorMessage);
    }
    
    return { imageUrl: newImageUrl, textResponse };
  } catch (error)
 {
    console.error("Error generating illustration:", error);
    if (error instanceof Error) {
        throw new Error(error.message);
    }
    throw new Error("An unknown error occurred during illustration generation.");
  }
});

export const segmentImage = withRetry(async (ai: GeminiClient, imageAsset: Asset, maskDataUrl: string): Promise<Asset> => {
    try {
        const model = 'gemini-2.5-flash-image';
        
        const sourceImagePart = fileToGenerativePart(imageAsset.dataUrl, imageAsset.mimeType);
        
        const maskMimeType = maskDataUrl.match(/data:(image\/\w+);/)?.[1] || 'image/png';
        const maskImagePart = fileToGenerativePart(maskDataUrl, maskMimeType);
        
        const prompt = `You are an expert AI image segmentation and extraction tool. You will be given two images: a source image and a mask image. The user has drawn a rough shape on the mask image to indicate an object they want to extract from the source image.
**Your task is critical:**
1.  Analyze the user's drawing on the mask image to understand which object they are pointing to.
2.  Identify the complete boundaries of that object in the source image. Your segmentation should be intelligent and precise.
3.  Precisely extract the entire object.
4.  The final output MUST be ONLY the extracted object on a transparent PNG background.
5.  Do NOT include the user's original mask drawing in the output. Do NOT simply cut out the shape of the mask. Your job is to intelligently identify and segment the real object.`;
        const textPart = { text: prompt };

        const response = await ai.models.generateContent({
            model: model,
            contents: { parts: [sourceImagePart, maskImagePart, textPart] },
            config: {
                responseModalities: [Modality.IMAGE, Modality.TEXT],
            },
        });

        if (response.promptFeedback?.blockReason) {
            throw new Error(`Request was blocked by the API: ${response.promptFeedback.blockReason}`);
        }
        if (!response.candidates || response.candidates.length === 0) {
            throw new Error("API returned no candidates. The response may have been blocked or empty.");
        }
        
        let newImageUrl: string | null = null;
        for (const part of response.candidates[0].content.parts) {
            if (part.inlineData) {
                const base64ImageBytes = part.inlineData.data;
                const mimeType = part.inlineData.mimeType || 'image/png';
                newImageUrl = `data:${mimeType};base64,${base64ImageBytes}`;
            }
        }
        
        if (!newImageUrl) {
            throw new Error("API did not return a segmented image.");
        }

        return {
            id: `prop-seg-${Date.now()}`,
            name: `${imageAsset.name} (extracted)`,
            dataUrl: newImageUrl,
            mimeType: 'image/png', // Assume PNG for transparency
            folderId: null,
        };
    } catch (error) {
        console.error("Error segmenting image:", error);
        if (error instanceof Error) {
            throw new Error(error.message);
        }
        throw new Error("An unknown error occurred during image segmentation.");
    }
});

export const removeBackground = withRetry(async (ai: GeminiClient, imageAsset: Asset, keepMaskDataUrl: string | null, removeMaskDataUrl: string | null): Promise<Asset> => {
    try {
        const model = 'gemini-2.5-flash-image';

        const parts: any[] = [];
        parts.push(fileToGenerativePart(imageAsset.dataUrl, imageAsset.mimeType));

        // Create colored masks to send to the model
        const createColoredMask = async (dataUrl: string, color: string): Promise<string> => {
            return new Promise((resolve) => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    canvas.width = img.width;
                    canvas.height = img.height;
                    const ctx = canvas.getContext('2d');
                    if (!ctx) {
                        resolve(dataUrl); // fallback
                        return;
                    }
                    ctx.fillStyle = color;
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    ctx.globalCompositeOperation = 'destination-in';
                    ctx.drawImage(img, 0, 0);
                    resolve(canvas.toDataURL());
                };
                img.src = dataUrl;
            });
        };

        if (keepMaskDataUrl) {
            const greenMask = await createColoredMask(keepMaskDataUrl, 'rgba(0, 255, 0, 1)');
            parts.push(fileToGenerativePart(greenMask, 'image/png'));
        }
        if (removeMaskDataUrl) {
            const redMask = await createColoredMask(removeMaskDataUrl, 'rgba(255, 0, 0, 1)');
            parts.push(fileToGenerativePart(redMask, 'image/png'));
        }

        const prompt = `You are an expert AI background removal tool. You are given an original image and one or two additional mask images that act as hints.
- A GREEN mask indicates areas the user wants to KEEP.
- A RED mask indicates areas the user wants to REMOVE.
Your task is to precisely segment the foreground object from the original image based on these user-provided hints.
1. Analyze the original image to identify the main subject.
2. Use the GREEN mask to refine which parts of the subject MUST be included in the final output. These are positive constraints.
3. Use the RED mask to refine which parts of the image MUST be excluded from the final output. These are negative constraints.
4. If no masks are provided, intelligently identify and segment the primary subject from its background.
5. Output ONLY the final, clean foreground object on a transparent PNG background. The output image must have the same dimensions as the original image.`;
        parts.push({ text: prompt });

        const response = await ai.models.generateContent({
            model: model,
            contents: { parts: parts },
            config: {
                responseModalities: [Modality.IMAGE, Modality.TEXT],
            },
        });

        if (response.promptFeedback?.blockReason) {
            throw new Error(`Request was blocked by the API: ${response.promptFeedback.blockReason}`);
        }
        if (!response.candidates || response.candidates.length === 0) {
            throw new Error("API returned no candidates. The response may have been blocked or empty.");
        }

        let newImageUrl: string | null = null;
        for (const part of response.candidates[0].content.parts) {
            if (part.inlineData) {
                const base64ImageBytes = part.inlineData.data;
                const mimeType = part.inlineData.mimeType || 'image/png';
                newImageUrl = `data:${mimeType};base64,${base64ImageBytes}`;
            }
        }

        if (!newImageUrl) {
            throw new Error("API did not return a background-removed image.");
        }

        return {
            ...imageAsset,
            dataUrl: newImageUrl,
            mimeType: 'image/png', // Always PNG for transparency
        };
    } catch (error) {
        console.error("Error removing background:", error);
        if (error instanceof Error) {
            throw new Error(error.message);
        }
        throw new Error("An unknown error occurred during background removal.");
    }
});

export const generateFromDrawing = withRetry(async (
    ai: GeminiClient,
    drawingAsset: Asset,
    prompt: string,
    styleAsset: Asset
): Promise<Asset> => {
    try {
        const model = 'gemini-2.5-flash-image';

        const drawingPart = fileToGenerativePart(drawingAsset.dataUrl, drawingAsset.mimeType);
        const stylePart = fileToGenerativePart(styleAsset.dataUrl, styleAsset.mimeType);

        const fullPrompt = `You are an expert children's book illustrator who can turn sketches into beautiful assets.
TASK: Create a new asset based on the provided sketch, style reference, and text prompt.

PROMPT: "${prompt}"

IMAGE ROLES:
- The FIRST image is the SKETCH. It shows the rough composition, shape, and subject to create.
- The SECOND image is the STYLE reference. The final output must strictly adhere to its art style (colors, textures, line work).

INSTRUCTIONS:
1. Analyze the SKETCH to understand the user's intended form and composition.
2. Analyze the STYLE reference to understand the art style.
3. Re-draw the object from the SKETCH, but render it professionally and perfectly in the style of the STYLE reference, guided by the text PROMPT.
4. The final asset must be of the object described in the prompt, on a transparent background.
5. Output ONLY the final, clean image in PNG format.`;

        const textPart = { text: fullPrompt };

        const response = await ai.models.generateContent({
            model: model,
            contents: { parts: [drawingPart, stylePart, textPart] },
            config: {
                responseModalities: [Modality.IMAGE, Modality.TEXT],
            },
        });

        if (response.promptFeedback?.blockReason) {
            throw new Error(`Request was blocked by the API: ${response.promptFeedback.blockReason}`);
        }
        if (!response.candidates || response.candidates.length === 0) {
            throw new Error("API returned no candidates. The response may have been blocked or empty.");
        }

        let newImageUrl: string | null = null;
        for (const part of response.candidates[0].content.parts) {
            if (part.inlineData) {
                const base64ImageBytes = part.inlineData.data;
                const mimeType = part.inlineData.mimeType || 'image/png';
                newImageUrl = `data:${mimeType};base64,${base64ImageBytes}`;
            }
        }

        if (!newImageUrl) {
            throw new Error("API did not return an image from the drawing.");
        }

        return {
            id: `prop-draw-${Date.now()}`,
            name: prompt,
            dataUrl: newImageUrl,
            mimeType: 'image/png',
            folderId: null,
        };
    } catch (error) {
        console.error("Error generating from drawing:", error);
        if (error instanceof Error) {
            throw new Error(error.message);
        }
        throw new Error("An unknown error occurred during generation from drawing.");
    }
});