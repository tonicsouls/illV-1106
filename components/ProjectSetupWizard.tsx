import React, { useState } from 'react';
import { type Project, type Character, type Asset } from '../types';
import { Icon } from './Icon';
import { DropZone } from './DropZone';
import { generateBackground } from '../services/geminiService';

interface ProjectSetupWizardProps {
  project: Project;
  onComplete: (updatedProject: Project) => void;
}

const fileToAsset = (file: File): Promise<Omit<Asset, 'folderId'>> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            if (event.target?.result) {
                resolve({
                    id: `${file.name}-${Date.now()}`,
                    name: file.name,
                    dataUrl: event.target.result as string,
                    mimeType: file.type,
                });
            } else {
                reject(new Error('Failed to read file.'));
            }
        };
        reader.onerror = (error) => reject(error);
        reader.readAsDataURL(file);
    });
};

const LoadingSpinner: React.FC<{className?: string}> = ({className = 'h-5 w-5'}) => (
     <svg className={`animate-spin ${className}`} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
    </svg>
);


export const ProjectSetupWizard: React.FC<ProjectSetupWizardProps> = ({ project, onComplete }) => {
    const [step, setStep] = useState(1);
    const [updatedProject, setUpdatedProject] = useState<Project>(project);

    // Step 1: Character
    const [characterName, setCharacterName] = useState('');
    const [characterReferences, setCharacterReferences] = useState<Asset[]>([]);
    
    // Step 2: Scene
    const [scenes, setScenes] = useState<Asset[]>([]);
    const [scenePrompt, setScenePrompt] = useState('');
    const [isGenerating, setIsGenerating] = useState(false);
    const [error, setError] = useState('');

    const handleCharacterRefUpload = async (files: FileList) => {
        try {
            const newAssets = await Promise.all(Array.from(files).map(file => fileToAsset(file)));
            setCharacterReferences(prev => [...prev, ...newAssets.map(a => ({...a, folderId: null}))]);
        } catch (err) {
            setError("Failed to upload character images.");
        }
    };

    const handleNextStep = () => {
        const newCharacter: Character = {
            id: `char-${Date.now()}`,
            name: characterName,
            references: characterReferences,
            modelStatus: 'none',
            useTrainedModel: false,
            folderId: null,
        };
        setUpdatedProject(p => ({
            ...p,
            characters: [...p.characters, newCharacter],
        }));
        setStep(2);
    };

    const handleSceneUpload = async (files: FileList) => {
        try {
            const newAssets = await Promise.all(Array.from(files).map(file => fileToAsset(file)));
            setScenes(prev => [...prev, ...newAssets.map(a => ({...a, folderId: null}))]);
        } catch (err) {
            setError("Failed to upload scene images.");
        }
    };

    const handleGenerateScene = async () => {
        if (!scenePrompt) return;
        setIsGenerating(true);
        setError('');
        try {
            const newScene = await generateBackground(scenePrompt, null, project.bookSize);
            setScenes(prev => [...prev, newScene]);
            setScenePrompt('');
        } catch(e) {
            setError(e instanceof Error ? e.message : 'Failed to generate scene.');
        } finally {
            setIsGenerating(false);
        }
    };
    
    const handleFinish = () => {
        onComplete({
            ...updatedProject,
            backgrounds: [...updatedProject.backgrounds, ...scenes],
        });
    };

    const canGoToStep2 = characterName.trim() !== '' && characterReferences.length > 0;
    const canFinish = scenes.length > 0;

    return (
        <div className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4 backdrop-blur-sm animate-fade-in">
            <div className="bg-neutral-900 w-full max-w-2xl rounded-lg shadow-2xl border border-neutral-800 flex flex-col max-h-[90vh]">
                <header className="p-4 border-b border-neutral-800 flex justify-between items-center">
                    <h2 className="text-xl font-bold flex items-center gap-3">
                        <Icon name="sparkles" className="w-6 h-6 text-yellow-400" />
                        New Project Setup
                    </h2>
                    <p className="text-sm text-neutral-400">Step {step} of 2</p>
                </header>
                
                <div className="flex-grow p-6 overflow-y-auto">
                    {step === 1 && (
                        <div className="space-y-6">
                            <div>
                                <h3 className="text-lg font-semibold text-neutral-200">Welcome to "{project.title}"!</h3>
                                <p className="text-neutral-400 mt-1">Let's start by creating your main character.</p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-neutral-300 mb-2">1. Character Name</label>
                                <input
                                    type="text"
                                    value={characterName}
                                    onChange={(e) => setCharacterName(e.target.value)}
                                    placeholder="e.g., Gabriel"
                                    className="w-full bg-neutral-800 border border-neutral-700 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-neutral-300 mb-2">2. Upload Reference Images</label>
                                <DropZone onFilesDrop={handleCharacterRefUpload}>
                                    <div className="p-6 border-2 border-dashed border-neutral-700 rounded-lg text-center cursor-pointer hover:border-yellow-400">
                                        <Icon name="upload" className="w-10 h-10 mx-auto text-neutral-500 mb-2"/>
                                        <p className="text-sm text-neutral-400">Drag & drop images here, or click to browse</p>
                                        <p className="text-xs text-neutral-600 mt-1">Provide at least one clear image of your character.</p>
                                    </div>
                                </DropZone>
                                {characterReferences.length > 0 && (
                                    <div className="mt-4 grid grid-cols-4 gap-3">
                                        {characterReferences.map(ref => (
                                            <div key={ref.id} className="relative aspect-square bg-black/20 rounded-md overflow-hidden">
                                                <img src={ref.dataUrl} alt={ref.name} className="w-full h-full object-contain"/>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {step === 2 && (
                         <div className="space-y-6">
                            <div>
                                <h3 className="text-lg font-semibold text-neutral-200">Great! Now, let's set the scene.</h3>
                                <p className="text-neutral-400 mt-1">Add a background for the first page of your story.</p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-neutral-300 mb-2">1. Upload a Scene Image</label>
                                <DropZone onFilesDrop={handleSceneUpload}>
                                    <div className="p-6 border-2 border-dashed border-neutral-700 rounded-lg text-center cursor-pointer hover:border-yellow-400">
                                        <Icon name="upload" className="w-10 h-10 mx-auto text-neutral-500 mb-2"/>
                                        <p className="text-sm text-neutral-400">Drag & drop an image, or click to browse</p>
                                    </div>
                                </DropZone>
                            </div>
                             <div>
                                <label className="block text-sm font-medium text-neutral-300 mb-2">2. Or, Generate a Scene with AI</label>
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        value={scenePrompt}
                                        onChange={e => setScenePrompt(e.target.value)}
                                        placeholder="e.g., A cozy, moonlit stable"
                                        className="flex-grow bg-neutral-800 border border-neutral-700 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                                    />
                                    <button onClick={handleGenerateScene} disabled={isGenerating || !scenePrompt} className="px-4 py-2 bg-yellow-400 text-black font-bold rounded-md hover:bg-yellow-500 disabled:bg-neutral-600">
                                        {isGenerating ? <LoadingSpinner/> : 'Generate'}
                                    </button>
                                </div>
                            </div>
                             {scenes.length > 0 && (
                                <div className="mt-4 grid grid-cols-4 gap-3">
                                    {scenes.map(scene => (
                                        <div key={scene.id} className="relative aspect-square bg-black/20 rounded-md overflow-hidden">
                                            <img src={scene.dataUrl} alt={scene.name} className="w-full h-full object-cover"/>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                    {error && <p className="text-sm text-red-500 mt-4">{error}</p>}
                </div>
                
                <footer className="p-4 border-t border-neutral-800 bg-neutral-950/50 flex justify-end gap-3 rounded-b-lg">
                    {step === 1 && <button onClick={handleNextStep} disabled={!canGoToStep2} className="px-6 py-2 bg-yellow-400 text-black font-bold rounded-md hover:bg-yellow-500 disabled:bg-neutral-600 disabled:cursor-not-allowed">Next: Add Scene</button>}
                    {step === 2 && (
                        <>
                            <button onClick={() => setStep(1)} className="px-4 py-2 text-sm font-medium text-white bg-neutral-700 rounded-md hover:bg-neutral-600">Back</button>
                            <button onClick={handleFinish} disabled={!canFinish} className="px-6 py-2 bg-emerald-500 text-white font-bold rounded-md hover:bg-emerald-600 disabled:bg-neutral-600 disabled:cursor-not-allowed">Finish Setup</button>
                        </>
                    )}
                </footer>
            </div>
        </div>
    );
};
