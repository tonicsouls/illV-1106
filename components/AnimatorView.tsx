import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { type Project, type VideoShot } from '../types';
import { Icon } from './Icon';
import { generateInitialVideo, extendVideo, pollVideoOperation, fetchVideoBlobUrl, generateVideoFromImage } from '../services/geminiService';
import { type GenerateVideosOperation } from '@google/genai';


interface AnimatorViewProps {
  project: Project;
  onProjectUpdate: (updates: Partial<Project>) => void;
  onError: (message: string) => void;
}

const LoadingSpinner: React.FC<{className?: string}> = ({className = 'h-5 w-5'}) => (
     <svg className={`animate-spin ${className}`} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
    </svg>
);


export const AnimatorView: React.FC<AnimatorViewProps> = ({ project, onProjectUpdate, onError }) => {
    const [timeline, setTimeline] = useState<VideoShot[]>(project.animationTimeline);
    const [apiKeySelected, setApiKeySelected] = useState(false);
    const [isCheckingApiKey, setIsCheckingApiKey] = useState(true);

    const [prompt, setPrompt] = useState('A cinematic shot of a majestic lion in the savannah.');
    const [aspectRatio, setAspectRatio] = useState<'16:9' | '9:16'>('16:9');
    const [resolution, setResolution] = useState<'720p' | '1080p'>('720p');
    
    const [selectedShotId, setSelectedShotId] = useState<string | null>(null);

    const selectedShot = useMemo(() => timeline.find(s => s.id === selectedShotId), [timeline, selectedShotId]);
    const generatingShot = useMemo(() => timeline.find(s => s.status === 'generating'), [timeline]);
    
    const previewShot = useMemo(() => {
        if (generatingShot) return generatingShot;
        if (selectedShot?.status === 'ready') return selectedShot;
        return timeline.find(s => s.status === 'ready') ?? null;
    }, [generatingShot, selectedShot, timeline]);

    useEffect(() => {
        if (timeline.length > 0 && !selectedShotId) {
            setSelectedShotId(timeline[0].id);
        }
        if (timeline.length === 0) {
            setSelectedShotId(null);
        }
    }, [timeline, selectedShotId]);

    useEffect(() => {
        if (selectedShot) {
            setPrompt(selectedShot.prompt);
        } else if (timeline.length === 0) {
            setPrompt('A cinematic shot of a majestic lion in the savannah.');
        }
    }, [selectedShot, timeline.length]);
    
    const updateVideoShot = (shotId: string, updates: Partial<VideoShot>) => {
        const newTimeline = timeline.map(s => s.id === shotId ? { ...s, ...updates } : s);
        setTimeline(newTimeline);
        onProjectUpdate({ animationTimeline: newTimeline });
    };

    const checkApiKey = useCallback(async () => {
        setIsCheckingApiKey(true);
        try {
            const hasKey = await window.aistudio.hasSelectedApiKey();
            setApiKeySelected(hasKey);
        } catch (e) {
            console.error("Error checking for API key", e);
            setApiKeySelected(false);
        } finally {
            setIsCheckingApiKey(false);
        }
    }, []);

    useEffect(() => {
        checkApiKey();
    }, [checkApiKey]);

    const handleSelectKey = async () => {
        try {
            await window.aistudio.openSelectKey();
            setApiKeySelected(true);
        } catch (e) {
            console.error("Error opening API key selection", e);
            onError("Could not open the API key selection dialog.");
        }
    };
    
     const startNextInQueue = useCallback(() => {
        const nextShot = timeline.find(s => s.status === 'pending');
        if (nextShot) {
            handleGenerate(nextShot.id);
        }
    }, [timeline]); // Re-create when timeline changes

    const handlePolling = useCallback(async (shotToPoll: VideoShot) => {
        if (!shotToPoll.operationName) return;

        let currentOperation: GenerateVideosOperation = { name: shotToPoll.operationName, done: false };
        let pollCount = 0;
        
        while (!currentOperation.done && pollCount < 60) {
            try {
                await new Promise(resolve => setTimeout(resolve, 10000));
                currentOperation = await pollVideoOperation(currentOperation);
                pollCount++;
            } catch (e: any) {
                updateVideoShot(shotToPoll.id, { status: 'failed', errorMessage: e.message });
                startNextInQueue();
                return;
            }
        }

        if (currentOperation.done) {
            const downloadLink = currentOperation.response?.generatedVideos?.[0]?.video?.uri;
            if (downloadLink) {
                try {
                    const blobUrl = await fetchVideoBlobUrl(downloadLink);
                    const newDuration = (shotToPoll.sourceImageUrl ? 8 : (shotToPoll.durationSeconds || 0) + 7);
                    updateVideoShot(shotToPoll.id, { 
                        status: 'ready', 
                        videoUrl: blobUrl, 
                        videoObject: currentOperation.response!.generatedVideos[0].video,
                        durationSeconds: newDuration,
                    });
                     startNextInQueue();
                } catch(e: any) {
                     updateVideoShot(shotToPoll.id, { status: 'failed', errorMessage: `Failed to download video: ${e.message}`});
                     startNextInQueue();
                }
            } else {
                 updateVideoShot(shotToPoll.id, { status: 'failed', errorMessage: 'Generation finished but no video link was found.' });
                 startNextInQueue();
            }
        } else {
            updateVideoShot(shotToPoll.id, { status: 'failed', errorMessage: 'Video generation timed out.' });
            startNextInQueue();
        }
    }, [onProjectUpdate, startNextInQueue]);
    
    const handleGenerate = async (shotId: string) => {
        const shotToGenerate = timeline.find(s => s.id === shotId);
        if (!shotToGenerate) return;

        onError('');
        updateVideoShot(shotId, { status: 'generating' });
        try {
            let operation;
            if (shotToGenerate.sourceImageUrl) {
                 operation = await generateVideoFromImage(
                    shotToGenerate.prompt,
                    { dataUrl: shotToGenerate.sourceImageUrl, mimeType: 'image/jpeg' },
                    resolution,
                    aspectRatio
                );
            } else {
                operation = await generateInitialVideo(shotToGenerate.prompt, resolution, aspectRatio);
            }
            const updatedShot = { ...shotToGenerate, status: 'generating' as const, operationName: operation.name };
            updateVideoShot(shotId, { operationName: operation.name });
            await handlePolling(updatedShot);

        } catch (e: any) {
             if (e.message?.includes("Requested entity was not found.")) {
                setApiKeySelected(false);
                onError("API Key is invalid or not authorized. Please select a valid key.");
            } else {
                onError(e.message);
            }
            updateVideoShot(shotId, { status: 'failed', errorMessage: e.message });
            startNextInQueue(); // try the next one even if this fails
        }
    };
    
    useEffect(() => {
        const shotInProgress = timeline.find(shot => shot.status === 'generating');
        if (shotInProgress) {
            handlePolling(shotInProgress);
        }
    }, []);

    const handleImportStoryboard = () => {
        const illustratedPages = project.pages?.filter(p => p.activeImageUrl) ?? [];
        if (illustratedPages.length === 0) {
            onError("No illustrated pages found in the storyboard to import.");
            return;
        }
        const newTimeline: VideoShot[] = illustratedPages.map(page => ({
            id: `shot-${page.id}`,
            prompt: page.text,
            status: 'pending',
            durationSeconds: 0,
            sourceImageUrl: page.activeImageUrl,
            sourcePageId: page.id,
        }));
        setTimeline(newTimeline);
        onProjectUpdate({ animationTimeline: newTimeline });
        setSelectedShotId(newTimeline[0]?.id ?? null);
    };

    const handlePromptChange = (newPrompt: string) => {
        setPrompt(newPrompt);
        if (selectedShot) {
            updateVideoShot(selectedShot.id, { prompt: newPrompt });
        }
    };

    const handleExtend = async () => {
        if (!prompt.trim() || !selectedShot?.videoObject) return;
        onError('');
        updateVideoShot(selectedShot.id, { status: 'generating', prompt: prompt });
        try {
            const operation = await extendVideo(prompt, selectedShot.videoObject);
            const updatedShot = { ...selectedShot, status: 'generating' as const, prompt, operationName: operation.name };
            setTimeline(timeline.map(s => s.id === selectedShot.id ? updatedShot : s));
            onProjectUpdate({ animationTimeline: timeline.map(s => s.id === selectedShot.id ? updatedShot : s) });
            await handlePolling(updatedShot);
        } catch(e: any) {
            if (e.message?.includes("Requested entity was not found.")) {
                setApiKeySelected(false);
                onError("API Key is invalid or not authorized. Please select a valid key.");
            } else {
                onError(e.message);
            }
            updateVideoShot(selectedShot.id, { status: 'ready' });
        }
    };

    const isProcessing = !!generatingShot;
    const canExtend = selectedShot?.status === 'ready' && selectedShot.durationSeconds < 141;

    return (
        <div className="flex w-full h-full bg-black">
            {/* Center Panel: Video Preview */}
            <div className="flex-1 flex flex-col p-6 items-center justify-center gap-4">
                 <div className="w-full flex-1 max-w-7xl flex flex-col items-center justify-center relative bg-black/20 rounded-lg border-2 border-dashed border-neutral-800">
                    {!apiKeySelected ? (
                        <div className="text-center p-4">
                            <h2 className="text-2xl font-bold text-neutral-200">API Key Required for Veo</h2>
                            <p className="text-neutral-400 mt-2 max-w-md">Video generation with Veo requires a project with billing enabled. Please select an API key from a valid project to continue.</p>
                            <p className="text-xs text-neutral-500 mt-2">Learn more at <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noopener noreferrer" className="underline hover:text-yellow-400">ai.google.dev/gemini-api/docs/billing</a></p>
                            <button onClick={handleSelectKey} className="mt-6 px-6 py-3 bg-yellow-400 text-black font-bold rounded-md hover:bg-yellow-500 transition-colors"> Select API Key </button>
                        </div>
                    ) : previewShot?.status === 'ready' && previewShot.videoUrl ? (
                         <video key={previewShot.videoUrl} src={previewShot.videoUrl} controls autoPlay loop className="max-w-full max-h-full rounded-md" />
                    ) : previewShot?.status === 'generating' ? (
                        <div className="text-center p-4">
                            <LoadingSpinner className="w-16 h-16 text-yellow-400 mx-auto" />
                            <h3 className="text-xl font-semibold mt-6 text-neutral-200">Animating your vision...</h3>
                            <p className="text-neutral-400 mt-1 max-w-sm">This can take several minutes. Please remain on this page. Generating shot {timeline.findIndex(s => s.id === previewShot.id) + 1} of {timeline.length}.</p>
                        </div>
                    ) : previewShot?.status === 'failed' ? (
                        <div className="text-center p-4">
                            <Icon name="help" className="w-16 h-16 text-red-500 mx-auto" />
                            <h3 className="text-xl font-semibold mt-6 text-red-400">Generation Failed</h3>
                            <p className="text-neutral-400 mt-1 max-w-sm bg-neutral-900 p-2 rounded-md text-xs">{previewShot.errorMessage}</p>
                            <button onClick={() => { setTimeline([]); onProjectUpdate({animationTimeline: []})}} className="mt-4 px-4 py-2 bg-neutral-700 text-white rounded-md text-sm hover:bg-neutral-600">Start Over</button>
                        </div>
                    ) : (
                        <div className="text-center text-neutral-500">
                            <Icon name="film" className="w-24 h-24 mx-auto" />
                            <h2 className="text-2xl font-bold mt-4 text-neutral-300">AI Illustration Animator</h2>
                            <p className="mt-1">Import your storyboard or use the panel to generate a video.</p>
                        </div>
                    )}
                </div>

                <div className="w-full flex-shrink-0 h-48 bg-neutral-900/50 rounded-lg border border-neutral-800 flex flex-col">
                    <h3 className="p-2 text-sm font-semibold text-neutral-400 border-b border-neutral-800">Timeline</h3>
                    <div className="flex-1 overflow-x-auto p-2 flex items-center gap-3">
                        {timeline.map(shot => (
                            <button key={shot.id} onClick={() => setSelectedShotId(shot.id)} className={`relative flex-shrink-0 w-32 h-full p-1 rounded-md cursor-pointer group transition-all ring-2 ring-offset-2 ring-offset-neutral-900/50 ${selectedShotId === shot.id ? 'ring-yellow-400' : 'ring-transparent hover:ring-neutral-700'}`}>
                                <div className="w-full h-full bg-black/20 rounded-sm flex items-center justify-center overflow-hidden">
                                    {shot.sourceImageUrl ? <img src={shot.sourceImageUrl} className="w-full h-full object-cover"/> : <Icon name="film" className="w-8 h-8 text-neutral-600"/>}
                                </div>
                                 <div className={`absolute inset-0 rounded-md flex items-center justify-center transition-colors ${shot.status === 'generating' ? 'bg-black/80' : 'bg-transparent'}`}>
                                    {shot.status === 'generating' && <LoadingSpinner className="w-8 h-8 text-yellow-400"/>}
                                    {shot.status === 'ready' && <div className="absolute top-1.5 right-1.5 p-1 rounded-full bg-emerald-500/80 text-white"><Icon name="check-circle" className="w-4 h-4"/></div>}
                                    {shot.status === 'failed' && <div className="absolute top-1.5 right-1.5 p-1 rounded-full bg-red-500/80 text-white"><Icon name="help" className="w-4 h-4"/></div>}
                                </div>
                                <div className="absolute bottom-1 left-1 right-1 bg-black/70 p-1 rounded-sm"><p className="text-xs text-white truncate text-center">{shot.prompt}</p></div>
                            </button>
                        ))}
                         {timeline.length === 0 && (
                            <div className="h-full flex-grow text-center flex items-center justify-center text-sm text-neutral-600">
                                Import from storyboard to begin.
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Right Sidebar: Controls */}
            <div className="w-96 bg-neutral-900 flex-shrink-0 flex flex-col border-l border-neutral-800">
                 <header className="flex-shrink-0 p-4 bg-neutral-950/50 flex items-center justify-between z-10 border-b border-neutral-800">
                    <h3 className="text-lg font-bold flex items-center gap-3"> <Icon name="settings" className="w-5 h-5" /> Animation Controls </h3>
                </header>
                <div className="flex-grow p-4 overflow-y-auto space-y-6">
                     {project.type === 'storybook' && (
                        <div>
                             <button onClick={handleImportStoryboard} disabled={isProcessing || (project.pages?.filter(p => p.activeImageUrl).length ?? 0) === 0} className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-bold text-neutral-200 bg-neutral-700 rounded-md hover:bg-neutral-600 disabled:opacity-50 disabled:cursor-not-allowed">
                                <Icon name="book-open" className="w-4 h-4"/>
                                Import from Storyboard
                            </button>
                        </div>
                    )}
                    <div>
                        <label className="text-sm font-semibold text-neutral-300 mb-2 block">Prompt for '{selectedShot ? 'Selected Shot' : 'New Video'}'</label>
                        <textarea
                            value={prompt}
                            onChange={e => handlePromptChange(e.target.value)}
                            placeholder={selectedShot ? "Describe what should happen next..." : "Describe your video..."}
                            rows={6}
                            className="w-full bg-neutral-800 border border-neutral-700 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-yellow-500 text-sm"
                            disabled={isProcessing}
                        />
                    </div>

                    {!selectedShot && (
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="text-sm font-semibold text-neutral-300 mb-2 block">Aspect Ratio</label>
                                <select value={aspectRatio} onChange={e => setAspectRatio(e.target.value as any)} className="w-full bg-neutral-800 border border-neutral-700 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-yellow-500" disabled={isProcessing}>
                                    <option value="16:9">16:9 (Landscape)</option>
                                    <option value="9:16">9:16 (Portrait)</option>
                                </select>
                            </div>
                             <div>
                                <label className="text-sm font-semibold text-neutral-300 mb-2 block">Resolution</label>
                                <select value={resolution} onChange={e => setResolution(e.target.value as any)} className="w-full bg-neutral-800 border border-neutral-700 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-yellow-500" disabled={isProcessing}>
                                    <option value="720p">720p</option>
                                    <option value="1080p">1080p</option>
                                </select>
                            </div>
                        </div>
                    )}
                    
                    <div className="pt-6 border-t border-neutral-800 space-y-3">
                        {timeline.some(s => s.status === 'pending') && (
                             <button onClick={startNextInQueue} disabled={isProcessing || !apiKeySelected} className="w-full px-6 py-3 bg-emerald-500 text-white font-bold rounded-md flex items-center justify-center gap-2 transition-all disabled:bg-neutral-600 disabled:text-neutral-400 hover:enabled:bg-emerald-600 text-base">
                               {isProcessing ? <LoadingSpinner/> : <Icon name="sparkles" className="w-5 h-5" />}
                                Generate All ({timeline.filter(s => s.status === 'pending').length} remaining)
                            </button>
                        )}
                        <button onClick={handleExtend} disabled={isProcessing || !canExtend || !prompt.trim()} className="w-full px-6 py-3 bg-yellow-400 text-black font-bold rounded-md flex items-center justify-center gap-2 transition-all disabled:bg-neutral-600 disabled:text-neutral-400 hover:enabled:bg-yellow-500 text-base">
                           <Icon name="plus" className="w-5 h-5" />
                            Extend Selected Shot (+7s)
                        </button>
                        {!canExtend && selectedShot?.status === 'ready' && <p className="text-xs text-center text-emerald-400">Maximum video length (141s) reached!</p>}
                    </div>
                </div>
            </div>
        </div>
    );
};