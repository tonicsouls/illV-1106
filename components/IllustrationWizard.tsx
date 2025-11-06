import React, { useState, useMemo, useRef, MouseEvent, useEffect, useCallback } from 'react';
import { type Project, type Page, type Asset, type Character, type StyleArchetype, type Folder, PageLayout } from '../types';
import { Icon } from './Icon';
import { generateBackground, generateIllustration, editIllustration, inpaintImage, segmentImage } from '../services/geminiService';
import { DropZone } from './DropZone';

interface IllustrationWizardProps {
  project: Project;
  page: Page;
  onClose: () => void;
  onProjectUpdate: (updates: Partial<Project>) => void;
  onError: (message: string) => void;
}

const LoadingSpinner: React.FC<{className?: string}> = ({className = 'h-5 w-5'}) => (
     <svg className={`animate-spin ${className}`} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
    </svg>
);

const MultiSelect: React.FC<{
    options: { id: string, name: string }[];
    selected: string[];
    onChange: (selected: string[]) => void;
    placeholder: string;
    disabled?: boolean;
}> = ({ options, selected, onChange, placeholder, disabled = false }) => {
    const [isOpen, setIsOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleClickOutside = (event: globalThis.MouseEvent) => {
            if (ref.current && !ref.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [ref]);

    const toggleOption = (id: string) => {
        onChange(selected.includes(id) ? selected.filter(s => s !== id) : [...selected, id]);
    };

    return (
        <div className="relative w-full" ref={ref}>
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                disabled={disabled}
                className="w-full bg-neutral-800/50 border border-neutral-700 rounded-md px-3 py-2 text-left text-sm text-white focus:outline-none focus:ring-2 focus:ring-yellow-500 disabled:opacity-50"
            >
                {selected.length === 0 ? placeholder : `${selected.length} selected`}
            </button>
            {isOpen && (
                <div className="absolute z-20 mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-md shadow-lg max-h-48 overflow-y-auto">
                    {options.map(option => (
                         <label key={option.id} className="flex items-center gap-3 px-3 py-2 hover:bg-neutral-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={selected.includes(option.id)}
                                onChange={() => toggleOption(option.id)}
                                className="form-checkbox h-4 w-4 rounded bg-neutral-900 border-neutral-600 text-yellow-500 focus:ring-yellow-500"
                            />
                            <span className="text-sm">{option.name}</span>
                        </label>
                    ))}
                </div>
            )}
        </div>
    );
};

const fileToAsset = (file: File): Promise<Asset> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            if (event.target?.result) {
                resolve({
                    id: `asset-${Date.now()}-${file.name}`,
                    name: file.name.replace(/\.[^/.]+$/, ""),
                    dataUrl: event.target.result as string,
                    mimeType: file.type,
                    folderId: null, // Wizards don't deal with folders
                });
            } else {
                reject(new Error('Failed to read file.'));
            }
        };
        reader.onerror = (error) => reject(error);
        reader.readAsDataURL(file);
    });
};

export const IllustrationWizard: React.FC<IllustrationWizardProps> = ({ project, page, onClose, onProjectUpdate, onError }) => {
  const [step, setStep] = useState(1);

  // Step 1 State
  const [selectedBackgroundId, setSelectedBackgroundId] = useState<string | null>(null);
  const [selectedStyleSource, setSelectedStyleSource] = useState<{ type: 'character' | 'archetype', id: string } | null>(null);
  const [isGeneratingScene, setIsGeneratingScene] = useState(false);
  const [newScenePrompt, setNewScenePrompt] = useState('');
  
  const [newCharacterName, setNewCharacterName] = useState('');
  const [newCharacterRefs, setNewCharacterRefs] = useState<Asset[]>([]);
  const [newArchetypeName, setNewArchetypeName] = useState('');
  const [newArchetypeRefs, setNewArchetypeRefs] = useState<Asset[]>([]);

  // Step 2 State
  const [selectedCharacterIds, setSelectedCharacterIds] = useState<string[]>([]);
  const [selectedPropIds, setSelectedPropIds] = useState<string[]>([]);
  const [actionPrompt, setActionPrompt] = useState(page.promptSuggestion || '');
  
  // Step 3 State
  const [isGeneratingIllustration, setIsGeneratingIllustration] = useState(false);
  const [generatedImageUrls, setGeneratedImageUrls] = useState<string[]>([]);
  const [selectedGeneratedImageUrl, setSelectedGeneratedImageUrl] = useState<string | null>(null);
  const [activeEditMode, setActiveEditMode] = useState<'edit' | 'erase' | 'select' | null>(null);
  const [inplaceEditPrompt, setInplaceEditPrompt] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  
  // Masking/Canvas State
  const maskCanvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasMaskContent, setHasMaskContent] = useState(false);
  const imageToEditRef = useRef<HTMLImageElement>(null);


  const canProceedToStep2 = selectedBackgroundId && selectedStyleSource;
  const canProceedToStep3 = selectedCharacterIds.length > 0 && actionPrompt.trim() !== '';

  const handleGenerateScene = async () => {
    if (!newScenePrompt.trim()) return;
    setIsGeneratingScene(true);
    onError('');
    try {
        let styleAsset: Asset | null = null;
        if(selectedStyleSource) {
             if (selectedStyleSource.type === 'character') {
                const char = project.characters.find(c => c.id === selectedStyleSource.id);
                styleAsset = char?.references[0] ?? null;
             } else {
                const arch = project.styleArchetypes.find(a => a.id === selectedStyleSource.id);
                styleAsset = arch?.references[0] ?? null;
             }
        }

        const newBackground = await generateBackground(newScenePrompt, styleAsset, project.bookSize);
        onProjectUpdate({ backgrounds: [...project.backgrounds, newBackground] });
        setSelectedBackgroundId(newBackground.id);
        setNewScenePrompt('');
    } catch (e) {
        onError(e instanceof Error ? e.message : 'An unknown error occurred during scene generation.');
    } finally {
        setIsGeneratingScene(false);
    }
  };
  
  const handleSceneUpload = async (files: FileList) => {
    try {
        const newAssets = await Promise.all(Array.from(files).map(file => fileToAsset(file)));
        onProjectUpdate({ backgrounds: [...project.backgrounds, ...newAssets]});
        if (newAssets.length > 0) {
            setSelectedBackgroundId(newAssets[0].id);
        }
    } catch(e) {
        onError("Failed to upload scenes.");
    }
  };

  const handleNewCharacterRefUpload = async (files: FileList) => {
    try {
        const newAssets = await Promise.all(Array.from(files).map(fileToAsset));
        setNewCharacterRefs(prev => [...prev, ...newAssets]);
    } catch (e) {
        onError("Failed to upload character references.");
    }
  };
  
  const handleCharacterCreate = () => {
    if (!newCharacterName.trim() || newCharacterRefs.length === 0) return;
    const newCharacter: Character = {
        id: `char-${Date.now()}`,
        name: newCharacterName.trim(),
        references: newCharacterRefs,
        modelStatus: 'none',
        useTrainedModel: false,
        folderId: null,
    };
    onProjectUpdate({ characters: [...project.characters, newCharacter] });
    setSelectedStyleSource({ type: 'character', id: newCharacter.id });
    setNewCharacterName('');
    setNewCharacterRefs([]);
  };
  
  const handleNewArchetypeRefUpload = async (files: FileList) => {
    try {
        const newAssets = await Promise.all(Array.from(files).map(fileToAsset));
        setNewArchetypeRefs(prev => [...prev, ...newAssets]);
    } catch (e) {
        onError("Failed to upload style references.");
    }
  };

  const handleArchetypeCreate = () => {
    if (!newArchetypeName.trim() || newArchetypeRefs.length === 0) return;
    const newArchetype: StyleArchetype = {
        id: `arch-${Date.now()}`,
        name: newArchetypeName.trim(),
        references: newArchetypeRefs,
        modelStatus: 'none',
        useTrainedModel: false,
        folderId: null,
    };
    onProjectUpdate({ styleArchetypes: [...project.styleArchetypes, newArchetype] });
    setSelectedStyleSource({ type: 'archetype', id: newArchetype.id });
    setNewArchetypeName('');
    setNewArchetypeRefs([]);
  };

  const handleGenerateIllustration = async () => {
    if (!canProceedToStep3) return;
    setStep(3);
    setIsGeneratingIllustration(true);
    onError('');
    try {
        const backgroundAssets = project.backgrounds.filter(bg => bg.id === selectedBackgroundId);
        const charactersToInclude = project.characters.filter(c => selectedCharacterIds.includes(c.id));
        const propAssets = project.props.filter(p => selectedPropIds.includes(p.id));

        let styleSourceAsset: Asset | undefined;
        if(selectedStyleSource?.type === 'character') {
            styleSourceAsset = project.characters.find(c => c.id === selectedStyleSource.id)?.references[0];
        } else if (selectedStyleSource?.type === 'archetype') {
            styleSourceAsset = project.styleArchetypes.find(a => a.id === selectedStyleSource.id)?.references[0];
        }

        if (!styleSourceAsset) throw new Error("Could not find the selected style source asset.");
        
        const result = await generateIllustration(backgroundAssets, charactersToInclude, actionPrompt, page.text, styleSourceAsset, propAssets, false);

        setGeneratedImageUrls([result.imageUrl]);
        setSelectedGeneratedImageUrl(result.imageUrl);

    } catch (e) {
        onError(e instanceof Error ? e.message : 'An unknown error occurred during illustration generation.');
    } finally {
        setIsGeneratingIllustration(false);
    }
  };
  
  const handleAcceptIllustration = () => {
    if (!selectedGeneratedImageUrl) return;
    setStep(4);
  };
  
  const handleFinalizeLayout = (layout: PageLayout) => {
    if (!selectedGeneratedImageUrl) return;

    const updatedPages = project.pages.map(p => 
        p.id === page.id 
        ? { ...p, imageUrls: generatedImageUrls, activeImageUrl: selectedGeneratedImageUrl, layout: layout }
        : p
    );
    onProjectUpdate({ pages: updatedPages });
    onClose();
  };


  const handleMaskDrawing = (e: MouseEvent, type: 'start' | 'move' | 'stop') => {
    const ctx = maskCanvasRef.current?.getContext('2d');
    const imageRect = imageToEditRef.current?.getBoundingClientRect();
    if (!ctx || !imageRect) return;

    const getCoords = (evt: MouseEvent) => {
        const scaleX = ctx.canvas.width / imageRect.width;
        const scaleY = ctx.canvas.height / imageRect.height;
        return {
            x: (evt.clientX - imageRect.left) * scaleX,
            y: (evt.clientY - imageRect.top) * scaleY,
        };
    };
    
    const { x, y } = getCoords(e);

    if (type === 'start') {
        ctx.beginPath();
        ctx.moveTo(x, y);
        setIsDrawing(true);
        setHasMaskContent(true);
    } else if (type === 'move' && isDrawing) {
        ctx.lineTo(x, y);
        ctx.strokeStyle = 'rgba(255, 0, 255, 0.7)';
        ctx.lineWidth = 30;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
    } else if (type === 'stop') {
        setIsDrawing(false);
    }
  };

  const clearMaskCanvas = useCallback(() => {
    const ctx = maskCanvasRef.current?.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    setHasMaskContent(false);
  }, []);

  const handleApplyEdit = async () => {
      if (!selectedGeneratedImageUrl || !maskCanvasRef.current || !hasMaskContent || !inplaceEditPrompt) return;
      setIsEditing(true);
      onError('');
      try {
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error("Could not get canvas context");
          
          const loadImage = (src: string): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
              const img = new Image();
              img.onload = () => resolve(img);
              img.onerror = reject;
              img.crossOrigin = "anonymous";
              img.src = src;
          });
  
          const baseImg = await loadImage(selectedGeneratedImageUrl);
          const maskImg = await loadImage(maskCanvasRef.current.toDataURL());
  
          canvas.width = baseImg.width;
          canvas.height = baseImg.height;
          ctx.drawImage(baseImg, 0, 0);
          ctx.drawImage(maskImg, 0, 0, baseImg.width, baseImg.height);
          
          const compositeAsset: Asset = { id: 'composite-edit', name: 'composite-edit', dataUrl: canvas.toDataURL('image/png'), mimeType: 'image/png', folderId: null };
  
          const { imageUrl: editedImageUrl } = await editIllustration(compositeAsset, inplaceEditPrompt);
          
          const newUrls = generatedImageUrls.map(url => url === selectedGeneratedImageUrl ? editedImageUrl : url);
          setGeneratedImageUrls(newUrls);
          setSelectedGeneratedImageUrl(editedImageUrl);
          setActiveEditMode(null);
          setInplaceEditPrompt('');
          clearMaskCanvas();
      } catch (e) {
          onError(e instanceof Error ? e.message : 'An unknown error occurred during edit.');
      } finally {
          setIsEditing(false);
      }
  };

  useEffect(() => {
    // Sync canvas size with image element
    const imgElement = imageToEditRef.current;
    const canvasElement = maskCanvasRef.current;
    if (activeEditMode && imgElement && canvasElement) {
        const { naturalWidth, naturalHeight } = imgElement;
        canvasElement.width = naturalWidth;
        canvasElement.height = naturalHeight;
    }
    clearMaskCanvas();
  }, [activeEditMode, selectedGeneratedImageUrl, clearMaskCanvas]);

  const charactersWithRefs = useMemo(() => project.characters.filter(c => c.references.length > 0), [project.characters]);
  const archetypesWithRefs = useMemo(() => project.styleArchetypes.filter(a => a.references.length > 0), [project.styleArchetypes]);
  const selectedBackgroundUrl = useMemo(() => project.backgrounds.find(bg => bg.id === selectedBackgroundId)?.dataUrl, [project.backgrounds, selectedBackgroundId]);
  const propOptions = useMemo(() => project.props.map(p => ({ id: p.id, name: p.name })), [project.props]);


  return (
    <div className="fixed inset-0 bg-black/80 z-40 flex flex-col font-sans text-white backdrop-blur-sm animate-fade-in">
        <div className="w-full max-w-7xl mx-auto flex-grow flex flex-col p-4">
            <header className="flex-shrink-0 py-4 flex items-center justify-between">
                 <div>
                    <h2 className="text-2xl font-bold text-neutral-100"> Illustrate Page {page.pageNumber} </h2>
                    <p className="text-sm text-neutral-400">Step {step} of 4: {step === 1 ? 'Setting the stage' : step === 2 ? 'Adding characters and action' : step === 3 ? 'Generate & refine' : 'Finalize layout'}</p>
                 </div>
                <button onClick={onClose} className="p-2 rounded-full hover:bg-neutral-800 transition-colors">
                    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className="w-6 h-6">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                    </svg>
                </button>
            </header>

            <main className="flex-1 overflow-hidden">
                {step === 1 && (
                    <div className="h-full grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* Left Column: Scene */}
                        <div className="bg-neutral-900/50 rounded-lg border border-neutral-800 flex flex-col">
                           <div className="p-4 border-b border-neutral-800"> <h3 className="text-lg font-semibold flex items-center gap-3"> <Icon name="scene" className="w-6 h-6 text-yellow-400"/> 1. Choose a Background Scene </h3> </div>
                           <div className="flex-grow p-4 overflow-y-auto grid grid-cols-2 md:grid-cols-3 gap-4">
                            {project.backgrounds.map(bg => ( <button key={bg.id} onClick={() => setSelectedBackgroundId(bg.id)} className={`relative aspect-square rounded-lg overflow-hidden group ring-4 ring-offset-4 ring-offset-neutral-900/50 transition-all ${selectedBackgroundId === bg.id ? 'ring-yellow-400' : 'ring-transparent hover:ring-yellow-500/50'}`}> <img src={bg.dataUrl} alt={bg.name} className="w-full h-full object-cover"/> <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-end p-2 transition-opacity"> <p className="text-xs text-white truncate">{bg.name}</p> </div> </button> ))}
                           </div>
                           <div className="flex-shrink-0 p-4 border-t border-neutral-800 bg-black/20 space-y-3">
                             <h4 className="text-sm font-semibold">Or, Add a New One</h4>
                             <DropZone onFilesDrop={handleSceneUpload}>
                                <div className="p-4 border-2 border-dashed border-neutral-700 rounded-lg text-center cursor-pointer hover:border-yellow-400">
                                    <Icon name="upload" className="w-8 h-8 mx-auto text-neutral-500 mb-1"/>
                                    <p className="text-xs text-neutral-400">Drag & drop or click to upload</p>
                                </div>
                             </DropZone>
                             <div className="flex items-center gap-2"><div className="flex-grow h-px bg-neutral-700"></div><span className="text-xs text-neutral-500">OR</span><div className="flex-grow h-px bg-neutral-700"></div></div>
                             <textarea value={newScenePrompt} onChange={(e) => setNewScenePrompt(e.target.value)} placeholder="Generate with a prompt, e.g., A moonlit stable" rows={2} className="w-full bg-neutral-800/50 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500 resize-none text-neutral-200 placeholder-neutral-500"/>
                            <button onClick={handleGenerateScene} disabled={isGeneratingScene || !newScenePrompt.trim()} className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-bold text-black bg-yellow-400 rounded-md hover:bg-yellow-500 disabled:bg-neutral-600 disabled:text-neutral-400"> {isGeneratingScene ? <LoadingSpinner/> : <><Icon name="sparkles" className="w-4 h-4"/> Generate Scene</>} </button>
                           </div>
                        </div>

                        {/* Right Column: Style */}
                        <div className="bg-neutral-900/50 rounded-lg border border-neutral-800 flex flex-col">
                             <div className="p-4 border-b border-neutral-800"> <h3 className="text-lg font-semibold flex items-center gap-3"> <Icon name="palette" className="w-6 h-6 text-yellow-400"/> 2. Choose the Art Style </h3> <p className="text-xs text-neutral-500 mt-1">This single choice will define the style for the entire illustration.</p> </div>
                             <div className="flex-grow p-4 overflow-y-auto space-y-4">
                                <div className="p-3 bg-black/20 rounded-md"> <h4 className="text-sm font-semibold mb-2 text-neutral-300">From a Character</h4> <div className="grid grid-cols-2 md:grid-cols-3 gap-4"> {charactersWithRefs.map(char => ( <button key={char.id} onClick={() => setSelectedStyleSource({ type: 'character', id: char.id })} className={`relative aspect-square rounded-lg overflow-hidden group ring-4 ring-offset-4 ring-offset-neutral-900/50 transition-all ${selectedStyleSource?.type === 'character' && selectedStyleSource?.id === char.id ? 'ring-yellow-400' : 'ring-transparent hover:ring-yellow-500/50'}`}> <img src={char.references[0].dataUrl} alt={char.name} className="w-full h-full object-contain"/> <div className="absolute inset-x-0 bottom-0 bg-black/70 p-1 text-center"> <p className="text-xs text-white truncate">{char.name}</p> </div> </button> ))} </div>
                                    <div className="mt-4 pt-4 border-t border-neutral-700/50 space-y-2">
                                        <p className="text-xs text-neutral-400">Or, create a new character:</p>
                                        <input type="text" value={newCharacterName} onChange={e => setNewCharacterName(e.target.value)} placeholder="New Character Name" className="w-full bg-neutral-800/50 rounded-md p-2 text-sm"/>
                                        <DropZone onFilesDrop={handleNewCharacterRefUpload}><div className="text-center text-xs p-2 border border-dashed border-neutral-600 rounded-md hover:border-yellow-400">Upload References</div></DropZone>
                                        {newCharacterRefs.length > 0 && <div className="flex gap-2 flex-wrap">{newCharacterRefs.map(r => <img key={r.id} src={r.dataUrl} className="w-10 h-10 object-contain rounded-sm bg-black/20"/>)}</div>}
                                        <button onClick={handleCharacterCreate} disabled={!newCharacterName.trim() || newCharacterRefs.length === 0} className="w-full text-xs p-2 bg-neutral-700 rounded-md hover:bg-neutral-600 disabled:opacity-50">Create Character</button>
                                    </div>
                                </div>
                                 <div className="p-3 bg-black/20 rounded-md"> <h4 className="text-sm font-semibold mb-2 text-neutral-300">From a Style Archetype</h4> <div className="grid grid-cols-2 md:grid-cols-3 gap-4"> {archetypesWithRefs.map(arch => ( <button key={arch.id} onClick={() => setSelectedStyleSource({ type: 'archetype', id: arch.id })} className={`relative aspect-square rounded-lg overflow-hidden group ring-4 ring-offset-4 ring-offset-neutral-900/50 transition-all ${selectedStyleSource?.type === 'archetype' && selectedStyleSource?.id === arch.id ? 'ring-yellow-400' : 'ring-transparent hover:ring-yellow-500/50'}`}> <img src={arch.references[0].dataUrl} alt={arch.name} className="w-full h-full object-cover"/> <div className="absolute inset-x-0 bottom-0 bg-black/70 p-1 text-center"> <p className="text-xs text-white truncate">{arch.name}</p> </div> </button> ))} </div>
                                    <div className="mt-4 pt-4 border-t border-neutral-700/50 space-y-2">
                                        <p className="text-xs text-neutral-400">Or, create a new style:</p>
                                        <input type="text" value={newArchetypeName} onChange={e => setNewArchetypeName(e.target.value)} placeholder="New Style Name" className="w-full bg-neutral-800/50 rounded-md p-2 text-sm"/>
                                        <DropZone onFilesDrop={handleNewArchetypeRefUpload}><div className="text-center text-xs p-2 border border-dashed border-neutral-600 rounded-md hover:border-yellow-400">Upload References</div></DropZone>
                                        {newArchetypeRefs.length > 0 && <div className="flex gap-2 flex-wrap">{newArchetypeRefs.map(r => <img key={r.id} src={r.dataUrl} className="w-10 h-10 object-cover rounded-sm bg-black/20"/>)}</div>}
                                        <button onClick={handleArchetypeCreate} disabled={!newArchetypeName.trim() || newArchetypeRefs.length === 0} className="w-full text-xs p-2 bg-neutral-700 rounded-md hover:bg-neutral-600 disabled:opacity-50">Create Style</button>
                                    </div>
                                 </div>
                             </div>
                        </div>
                    </div>
                )}
                 {step === 2 && (
                    <div className="h-full grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <div className="bg-neutral-900/50 rounded-lg border border-neutral-800 flex flex-col p-6 space-y-6">
                            <div><h3 className="text-lg font-semibold text-neutral-200">Characters in this Scene</h3>
                                <div className="space-y-2 mt-2">{project.characters.map(char => (<label key={char.id} className="flex items-center gap-3 p-2 rounded-md hover:bg-neutral-800/50 cursor-pointer"><input type="checkbox" checked={selectedCharacterIds.includes(char.id)} onChange={() => setSelectedCharacterIds(ids => ids.includes(char.id) ? ids.filter(id => id !== char.id) : [...ids, char.id])} className="form-checkbox h-5 w-5 rounded bg-neutral-900 border-neutral-600 text-yellow-500 focus:ring-yellow-500 flex-shrink-0" />{char.references[0]?.dataUrl && <img src={char.references[0].dataUrl} className="w-10 h-10 object-contain bg-black/20 rounded-md" />}<span className="font-semibold">{char.name}</span></label>))}</div>
                            </div>
                             <div> <h3 className="text-lg font-semibold text-neutral-200">Props in this Scene</h3> <MultiSelect options={propOptions} selected={selectedPropIds} onChange={setSelectedPropIds} placeholder="-- Select Props --" disabled={propOptions.length === 0} /> </div>
                             <div><h3 className="text-lg font-semibold text-neutral-200">What are the characters doing?</h3><p className="text-xs text-neutral-500 mt-1">Describe the action. This is the core prompt for the illustration.</p><textarea value={actionPrompt} onChange={(e) => setActionPrompt(e.target.value)} rows={5} className="w-full mt-2 bg-neutral-800/50 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500 resize-none text-neutral-200 placeholder-neutral-500"/></div>
                        </div>
                        <div className="bg-neutral-900/50 rounded-lg border border-neutral-800 flex items-center justify-center p-4">
                            {selectedBackgroundUrl && <img src={selectedBackgroundUrl} alt="Selected background" className="max-w-full max-h-full object-contain rounded-md opacity-50"/>}
                        </div>
                    </div>
                 )}
                 {step === 3 && (
                     <div className="h-full flex flex-col items-center justify-center">
                        {isGeneratingIllustration && <div className="text-center"><LoadingSpinner className="w-12 h-12 text-yellow-400 mx-auto"/><h3 className="text-xl font-semibold mt-4">Sketching your masterpiece...</h3><p className="text-neutral-400">The AI is warming up its brushes.</p></div>}
                        {!isGeneratingIllustration && generatedImageUrls.length > 0 && (
                             <div className="w-full h-full flex flex-col items-center justify-center gap-4">
                                 <div className="relative flex-1 flex items-center justify-center max-h-[70%]">
                                     <img ref={imageToEditRef} src={selectedGeneratedImageUrl!} alt="Generated Illustration" className="max-w-full max-h-full object-contain rounded-lg"/>
                                     {activeEditMode && <canvas ref={maskCanvasRef} className="absolute top-0 left-0 w-full h-full cursor-crosshair" onMouseDown={(e) => handleMaskDrawing(e, 'start')} onMouseMove={(e) => handleMaskDrawing(e, 'move')} onMouseUp={(e) => handleMaskDrawing(e, 'stop')} onMouseLeave={(e) => handleMaskDrawing(e, 'stop')} />}
                                 </div>
                                 <div className="flex-shrink-0 flex items-center gap-4 bg-neutral-900/50 border border-neutral-800 rounded-lg p-2">
                                    <button onClick={() => { setActiveEditMode(m => m === 'edit' ? null : 'edit')}} className={`p-2 rounded-md ${activeEditMode === 'edit' ? 'bg-yellow-400 text-black' : 'hover:bg-neutral-700'}`} title="In-place Edit"><Icon name="pencil" /></button>
                                    <button disabled className={`p-2 rounded-md ${activeEditMode === 'erase' ? 'bg-yellow-400 text-black' : 'hover:bg-neutral-700'}`} title="Magic Eraser (Coming Soon)"><Icon name="eraser" /></button>
                                    <button disabled className={`p-2 rounded-md ${activeEditMode === 'select' ? 'bg-yellow-400 text-black' : 'hover:bg-neutral-700'}`} title="Smart Select (Coming Soon)"><Icon name="select" /></button>
                                 </div>
                                 {activeEditMode === 'edit' && (
                                     <div className="w-full max-w-lg flex gap-2 animate-fade-in"><input type="text" value={inplaceEditPrompt} onChange={e => setInplaceEditPrompt(e.target.value)} placeholder="e.g., add a glowing lantern" className="flex-grow bg-neutral-800/50 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500"/><button onClick={handleApplyEdit} disabled={!hasMaskContent || !inplaceEditPrompt || isEditing} className="px-4 py-2 text-sm font-bold bg-yellow-400 text-black rounded-md hover:bg-yellow-500 disabled:bg-neutral-600">{isEditing ? <LoadingSpinner/> : 'Apply'}</button></div>
                                 )}
                             </div>
                        )}
                         {!isGeneratingIllustration && generatedImageUrls.length === 0 && <div className="text-center"><Icon name="scene" className="w-12 h-12 text-neutral-600 mx-auto"/><h3 className="text-xl font-semibold mt-4">Generation Failed</h3><p className="text-neutral-400">Something went wrong. Please check the error message and try again.</p></div>}
                     </div>
                 )}
                 {step === 4 && (
                    <div className="h-full flex flex-col items-center justify-center gap-8 animate-fade-in">
                        <div className="relative flex-1 flex items-center justify-center max-h-[60%]">
                            <img src={selectedGeneratedImageUrl!} alt="Final Illustration" className="max-w-full max-h-full object-contain rounded-lg shadow-2xl"/>
                        </div>
                        <div className="flex-shrink-0 text-center">
                            <h3 className="text-xl font-semibold text-neutral-200">Finalize Page Layout</h3>
                            <p className="text-neutral-400 mt-1">How should the text and image be arranged on the page?</p>
                            <div className="mt-6 flex justify-center items-stretch gap-6">
                                <button onClick={() => handleFinalizeLayout('image-only')} className="flex flex-col items-center gap-2 p-4 bg-neutral-800/50 border border-neutral-700 rounded-lg hover:bg-neutral-700/50 hover:border-yellow-400 transition-colors">
                                    <Icon name="layout-image-only" className="w-12 h-12"/>
                                    <span className="font-semibold">Image Only</span>
                                </button>
                                <button onClick={() => handleFinalizeLayout('text-below')} className="flex flex-col items-center gap-2 p-4 bg-neutral-800/50 border border-neutral-700 rounded-lg hover:bg-neutral-700/50 hover:border-yellow-400 transition-colors">
                                    <Icon name="layout-text-below" className="w-12 h-12"/>
                                    <span className="font-semibold">Text Below</span>
                                </button>
                                <button onClick={() => handleFinalizeLayout('text-right')} className="flex flex-col items-center gap-2 p-4 bg-neutral-800/50 border border-neutral-700 rounded-lg hover:bg-neutral-700/50 hover:border-yellow-400 transition-colors">
                                    <Icon name="layout-text-right" className="w-12 h-12"/>
                                    <span className="font-semibold">Text on Right</span>
                                </button>
                            </div>
                        </div>
                    </div>
                 )}
            </main>
            
            <footer className="flex-shrink-0 pt-4 flex justify-between items-center">
                {step < 4 ? (
                    <>
                        {step > 1 ? 
                            <button onClick={() => setStep(s => s - 1)} className="px-6 py-2 text-sm font-medium text-white bg-neutral-800 rounded-md hover:bg-neutral-700 transition-colors">Back</button>
                            : <button onClick={onClose} className="px-6 py-2 text-sm font-medium text-white bg-neutral-800 rounded-md hover:bg-neutral-700 transition-colors">Cancel</button>
                        }

                        {step === 1 && <button onClick={() => setStep(2)} disabled={!canProceedToStep2} className="px-8 py-3 bg-yellow-400 text-black font-bold rounded-md flex items-center justify-center gap-2 transition-all disabled:bg-neutral-600 disabled:text-neutral-400 hover:enabled:bg-yellow-500"> Next Step: Add Characters <Icon name="chevron-double-right" className="w-5 h-5"/> </button>}
                        {step === 2 && <button onClick={handleGenerateIllustration} disabled={!canProceedToStep3} className="px-8 py-3 bg-yellow-400 text-black font-bold rounded-md flex items-center justify-center gap-2 transition-all disabled:bg-neutral-600 disabled:text-neutral-400 hover:enabled:bg-yellow-500"> Generate Illustration <Icon name="sparkles" className="w-5 h-5"/> </button>}
                        {step === 3 && <button onClick={handleAcceptIllustration} disabled={isGeneratingIllustration || !selectedGeneratedImageUrl} className="px-8 py-3 bg-emerald-500 text-white font-bold rounded-md flex items-center justify-center gap-2 transition-all disabled:bg-neutral-600 disabled:text-neutral-400 hover:enabled:bg-emerald-600"> Accept Illustration <Icon name="check-circle" className="w-5 h-5"/> </button>}
                    </>
                ) : (
                    <div></div> // Empty div to keep footer structure consistent, though actions are now in the main content for step 4
                )}
            </footer>
        </div>
    </div>
  );
};