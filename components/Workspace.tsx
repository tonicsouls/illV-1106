import React, { useState, useRef, MouseEvent, useEffect, useMemo } from 'react';
import { type Asset, type Page, type Selection, type PageLayout, type Character, type Project, Folder } from '../types';
import { Icon } from './Icon';

interface WorkspaceProps {
  selectedBackgrounds: Asset[];
  project: Project;
  generationCharacterIds: string[];
  onGenerationCharacterIdsChange: (ids: string[]) => void;
  isLoading: boolean;
  isAnalyzing: boolean;
  onGenerate: (posePrompt: string, scenePrompt: string) => void;
  onAnalyzeScene: () => void;
  posePrompt: string;
  setPosePrompt: (prompt: string) => void;
  scenePrompt: string;
  setScenePrompt: (prompt: string) => void;
  activePage: Page | null;
  onPageUpdate: (pageId: string, updates: Partial<Pick<Page, 'text' | 'layout'>>) => void;
  selection: Selection | null;
  onSelectionChange: (selection: Selection | null) => void;
  isSelecting: boolean;
  onToggleSelectionMode: () => void;
  onVersionSelect: (pageId: string, imageUrl: string) => void;
  onVersionDelete: (pageId: string, imageUrl: string) => void;
  onApplyEdit: (pageId: string, baseImageUrl: string, drawingDataUrl: string, editPrompt: string) => void;
  generateMultiple: boolean;
  onGenerateMultipleChange: (generate: boolean) => void;
  selectedPropIds: string[];
  onSelectedPropIdsChange: (ids: string[]) => void;
  isWalkthroughActive: boolean;
}

const PageEditor: React.FC<{
    page: Page;
    onUpdate: (updates: Partial<Pick<Page, 'text' | 'layout'>>) => void;
}> = ({ page, onUpdate }) => {
    
    const LayoutButton: React.FC<{layout: PageLayout, icon: 'layout-image-only' | 'layout-text-below' | 'layout-text-right', label: string}> = ({ layout, icon, label }) => (
        <button
            onClick={() => onUpdate({ layout })}
            title={label}
            className={`p-2 rounded-md transition-colors ${page.layout === layout ? 'bg-yellow-400 text-black' : 'bg-neutral-700 hover:bg-neutral-600 text-neutral-300'}`}
        >
            <Icon name={icon} className="w-5 h-5" />
        </button>
    );

    return (
        <div className="w-full max-w-4xl mx-auto mt-4 bg-neutral-900 rounded-lg p-4 border border-neutral-800">
            <h3 className="text-sm font-semibold text-neutral-300 mb-2">Page Editor</h3>
            <div className="flex gap-4">
                <div className="flex-grow">
                    <label htmlFor="page-text" className="text-xs font-semibold text-neutral-400 mb-1 block">Page Text</label>
                    <textarea
                        id="page-text"
                        value={page.text}
                        onChange={(e) => onUpdate({ text: e.target.value })}
                        placeholder="Write the story for this page..."
                        rows={4}
                        className="w-full bg-neutral-800/50 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500 resize-none text-neutral-200 placeholder-neutral-500"
                    />
                </div>
                <div className="flex flex-col gap-2">
                    <label className="text-xs font-semibold text-neutral-400 mb-1 block">Layout</label>
                    <div className="flex gap-2">
                       <LayoutButton layout="image-only" icon="layout-image-only" label="Image Only"/>
                       <LayoutButton layout="text-below" icon="layout-text-below" label="Text Below"/>
                       <LayoutButton layout="text-right" icon="layout-text-right" label="Text on Right"/>
                    </div>
                </div>
            </div>
        </div>
    );
};

const Versioning: React.FC<{
    page: Page;
    onSelect: (imageUrl: string) => void;
    onDelete: (imageUrl: string) => void;
}> = ({ page, onSelect, onDelete }) => {
    if (!page.imageUrls || page.imageUrls.length < 1) return null;

    return (
        <div className="w-full max-w-4xl mx-auto mt-4">
            <h4 className="text-sm font-semibold text-neutral-300 mb-2">Versions ({page.imageUrls.length}/3)</h4>
            <div className="flex gap-3 bg-neutral-900 p-2 rounded-lg border border-neutral-800">
                {page.imageUrls.map(url => (
                    <div key={url.slice(-20)} className="relative group">
                        <img
                            src={url}
                            alt="Version thumbnail"
                            onClick={() => onSelect(url)}
                            className={`w-24 h-24 object-cover rounded-md cursor-pointer ring-2 ring-offset-2 ring-offset-neutral-900 transition-all ${page.activeImageUrl === url ? 'ring-yellow-400' : 'ring-transparent hover:ring-yellow-500/50'}`}
                        />
                        <button
                          onClick={(e) => { e.stopPropagation(); onDelete(url); }}
                          className="absolute top-1 right-1 p-1 rounded-full bg-black/50 text-neutral-400 opacity-0 group-hover:opacity-100 hover:bg-red-500/50 hover:text-white transition-opacity"
                          title="Delete Version"
                        >
                          <Icon name="trash" className="w-4 h-4" />
                        </button>
                    </div>
                ))}
            </div>
        </div>
    );
};

const MultiSelect: React.FC<{
    options: { id: string, name: string, folderId: string | null }[];
    folders: Folder[];
    selected: string[];
    onChange: (selected: string[]) => void;
    placeholder: string;
    disabled?: boolean;
}> = ({ options, folders, selected, onChange, placeholder, disabled = false }) => {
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
        if (selected.includes(id)) {
            onChange(selected.filter(s => s !== id));
        } else {
            onChange([...selected, id]);
        }
    };

    const rootOptions = options.filter(o => o.folderId === null);
    const folderMap = useMemo(() => {
        const map = new Map<string, typeof options>();
        options.forEach(option => {
            if (option.folderId) {
                if (!map.has(option.folderId)) {
                    map.set(option.folderId, []);
                }
                map.get(option.folderId)!.push(option);
            }
        });
        return map;
    }, [options]);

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
                <div className="absolute z-10 mt-1 w-full bg-neutral-800 border border-neutral-700 rounded-md shadow-lg max-h-48 overflow-y-auto">
                    {rootOptions.map(option => (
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
                    {folders.map(folder => {
                        const folderOptions = folderMap.get(folder.id) || [];
                        if (folderOptions.length === 0) return null;
                        return (
                            <div key={folder.id}>
                                <h4 className="px-3 py-1 text-xs font-bold text-neutral-500 bg-black/20 sticky top-0">{folder.name}</h4>
                                {folderOptions.map(option => (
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
                        )
                    })}
                </div>
            )}
        </div>
    );
};


export const Workspace: React.FC<WorkspaceProps> = ({
  selectedBackgrounds,
  project,
  generationCharacterIds,
  onGenerationCharacterIdsChange,
  isLoading,
  isAnalyzing,
  onGenerate,
  onAnalyzeScene,
  posePrompt,
  setPosePrompt,
  scenePrompt,
  setScenePrompt,
  activePage,
  onPageUpdate,
  selection,
  onSelectionChange,
  isSelecting,
  onToggleSelectionMode,
  onVersionSelect,
  onVersionDelete,
  onApplyEdit,
  generateMultiple,
  onGenerateMultipleChange,
  selectedPropIds,
  onSelectedPropIdsChange,
  isWalkthroughActive,
}) => {

  const { characters, props, folders } = project;

  const isReadyToGenerate = selectedBackgrounds.length > 0 && generationCharacterIds.length > 0 && !isLoading && !isAnalyzing && activePage &&
    (generateMultiple ? activePage.imageUrls.length === 0 : activePage.imageUrls.length < 3);

  let disabledTitle = "";
  if (generationCharacterIds.length === 0) {
      disabledTitle = "Please select at least one character to generate.";
  } else if (activePage) {
      if (generateMultiple && activePage.imageUrls.length > 0) {
          disabledTitle = "Generation of 3 versions requires an empty page.";
      } else if (!generateMultiple && activePage.imageUrls.length >= 3) {
          disabledTitle = "Maximum of 3 versions reached.";
      }
  }

  const displayImage = activePage?.activeImageUrl || (selectedBackgrounds.length > 0 ? selectedBackgrounds[0].dataUrl : undefined);
  
  const imageContainerRef = useRef<HTMLDivElement>(null);

  // Drawing state
  const [isDrawing, setIsDrawing] = useState(false);
  const [editPrompt, setEditPrompt] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isDrawingActive, setIsDrawingActive] = useState(false);
  const [hasDrawing, setHasDrawing] = useState(false);

  const Toggle: React.FC<{enabled: boolean, onChange: (enabled: boolean) => void}> = ({enabled, onChange}) => (
    <button
        onClick={() => onChange(!enabled)}
        className={`${enabled ? 'bg-yellow-400' : 'bg-neutral-600'} relative inline-flex h-6 w-11 items-center rounded-full transition-colors`}
        aria-pressed={enabled}
    >
        <span
          className={`${enabled ? 'translate-x-6' : 'translate-x-1'} inline-block h-4 w-4 transform rounded-full bg-white transition-transform`}
        />
    </button>
);


  useEffect(() => {
    // Sync canvas size with the image container
    if (canvasRef.current && imageContainerRef.current) {
      const { width, height } = imageContainerRef.current.getBoundingClientRect();
      canvasRef.current.width = width;
      canvasRef.current.height = height;
    }
  }, [displayImage, isDrawingActive]);

  const getRelativeCoords = (e: MouseEvent) => {
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const startDrawing = (e: MouseEvent) => {
    if (!isDrawingActive) return;
    const { x, y } = getRelativeCoords(e);
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      setIsDrawing(true);
      setHasDrawing(true);
    }
  };

  const draw = (e: MouseEvent) => {
    if (!isDrawing || !isDrawingActive) return;
    const { x, y } = getRelativeCoords(e);
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) {
      ctx.lineTo(x, y);
      ctx.strokeStyle = 'rgba(255, 0, 255, 0.7)';
      ctx.lineWidth = 15;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
  };

  const stopDrawing = () => {
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) ctx.closePath();
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
      setHasDrawing(false);
    }
  };

  const handleToggleEditMode = () => {
    setIsDrawingActive(!isDrawingActive);
    clearCanvas();
  };
  
  const handleApplyEditClick = () => {
    if (activePage?.activeImageUrl && canvasRef.current && hasDrawing) {
        onApplyEdit(activePage.id, activePage.activeImageUrl, canvasRef.current.toDataURL(), editPrompt);
        handleToggleEditMode(); // Exit edit mode after applying
        setEditPrompt("");
    }
  };


  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadyToGenerate) {
      onGenerate(posePrompt, scenePrompt);
    }
  };
  
  const characterOptions = useMemo(() => project.characters.map(c => ({ id: c.id, name: c.name, folderId: c.folderId })), [project.characters]);
  const propOptions = useMemo(() => project.props.map(p => ({ id: p.id, name: p.name, folderId: p.folderId })), [project.props]);


  const EmptyState: React.FC = () => (
    <div className="text-center text-neutral-400">
      <Icon name="scene" className="w-16 h-16 mx-auto mb-4 text-neutral-600" />
      <h3 className="text-xl font-semibold text-neutral-300">Start Your Illustration</h3>
      <p className="mt-2">Select a background from the left panel to begin.</p>
      {characters.length === 0 && <p className="mt-1 text-sm text-yellow-500">Don't forget to add a character!</p>}
    </div>
  );
  
  const LoadingSpinner: React.FC<{className?: string}> = ({className = 'h-5 w-5'}) => (
     <svg className={`animate-spin ${className}`} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
    </svg>
  );

  return (
    <div className="flex-1 flex flex-col p-6 bg-black overflow-y-auto">
      <div 
        ref={imageContainerRef}
        className="relative flex-1 w-full max-w-4xl mx-auto flex items-center justify-center bg-black/20 rounded-lg border-2 border-dashed border-neutral-800 overflow-hidden"
        style={{ cursor: isSelecting ? 'crosshair' : 'default' }}
      >
        {displayImage ? (
          <>
            <img src={displayImage} alt="Workspace" className="max-h-full max-w-full object-contain rounded-md" />
            {isDrawingActive && (
              <canvas
                ref={canvasRef}
                className="absolute top-0 left-0"
                style={{ cursor: 'crosshair' }}
                onMouseDown={startDrawing}
                onMouseMove={draw}
                onMouseUp={stopDrawing}
                onMouseOut={stopDrawing}
              />
            )}
            {selection && (
              <div 
                className="absolute border-2 border-dashed border-yellow-400 bg-yellow-400/20 pointer-events-none"
                style={{
                  left: `${selection.x}px`,
                  top: `${selection.y}px`,
                  width: `${selection.width}px`,
                  height: `${selection.height}px`
                }}
              />
            )}
          </>
        ) : (
          <EmptyState />
        )}
      </div>
       {selectedBackgrounds.length > 1 && (
        <div className="w-full max-w-4xl mx-auto mt-4">
            <h4 className="text-sm font-semibold text-neutral-300 mb-2">Scene Sources ({selectedBackgrounds.length})</h4>
            <div className="flex gap-3 bg-neutral-900 p-2 rounded-lg border border-neutral-800">
                {selectedBackgrounds.map(bg => (
                    <div key={bg.id} className="relative group">
                        <img
                            src={bg.dataUrl}
                            alt={bg.name}
                            className="w-24 h-24 object-cover rounded-md"
                        />
                    </div>
                ))}
            </div>
        </div>
      )}
      
       {activePage && activePage.imageUrls.length > 0 && (
         <Versioning
            page={activePage}
            onSelect={(url) => onVersionSelect(activePage.id, url)}
            onDelete={(url) => onVersionDelete(activePage.id, url)}
         />
       )}
      
      {isDrawingActive && (
        <div className="w-full max-w-4xl mx-auto mt-6">
            <div className="bg-neutral-900 rounded-lg p-4 flex gap-4 items-start border border-yellow-500/50">
                 <div className="flex-grow">
                    <label htmlFor="edit-prompt" className="text-xs font-semibold text-neutral-400 mb-1 block">Edit Instruction</label>
                    <input
                      id="edit-prompt"
                      value={editPrompt}
                      onChange={(e) => setEditPrompt(e.target.value)}
                      placeholder="e.g., add a golden halo"
                      className="w-full bg-neutral-800/50 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500 text-neutral-200 placeholder-neutral-500"
                    />
                 </div>
                 <div className="flex flex-col gap-2">
                    <button onClick={clearCanvas} className="px-3 py-2 bg-neutral-700 text-neutral-300 rounded-md text-sm font-semibold hover:bg-neutral-600">Clear Drawing</button>
                    <button
                      onClick={handleApplyEditClick}
                      disabled={isLoading || !hasDrawing || !editPrompt}
                      className="px-6 py-2 bg-yellow-400 text-black font-bold rounded-md flex items-center justify-center gap-2 transition-all disabled:bg-neutral-600 disabled:text-neutral-400 disabled:cursor-not-allowed hover:enabled:bg-yellow-500"
                    >
                      {isLoading ? <LoadingSpinner/> : 'Apply Edit'}
                    </button>
                 </div>
            </div>
        </div>
      )}


      <div className="w-full max-w-4xl mx-auto mt-6">
        <form onSubmit={handleSubmit}>
          <div className="bg-neutral-900 rounded-lg p-4 flex gap-4 items-start border border-neutral-800">
            <div className="flex-grow space-y-3">
               <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="character-select" className="text-xs font-semibold text-neutral-400 mb-1 block">Character(s)</label>
                    <MultiSelect
                        options={characterOptions}
                        folders={folders.filter(f => f.assetType === 'character')}
                        selected={generationCharacterIds}
                        onChange={onGenerationCharacterIdsChange}
                        placeholder="-- Select Character(s) --"
                        disabled={characters.length === 0}
                    />
                  </div>
                   <div>
                    <label htmlFor="prop-select" className="text-xs font-semibold text-neutral-400 mb-1 block">Prop(s)</label>
                    <MultiSelect 
                        options={propOptions}
                        folders={folders.filter(f => f.assetType === 'prop')}
                        selected={selectedPropIds}
                        onChange={onSelectedPropIdsChange}
                        placeholder="-- Select Prop(s) --"
                        disabled={props.length === 0}
                    />
                  </div>
              </div>

              <div className="relative">
                <label htmlFor="pose-prompt" className="text-xs font-semibold text-neutral-400 mb-1 block">Character Pose & Action</label>
                <input
                  id="pose-prompt"
                  value={posePrompt}
                  onChange={(e) => setPosePrompt(e.target.value)}
                  placeholder="e.g., Gabriel flies forward happily, a wiseman points to the star"
                  className="w-full bg-neutral-800/50 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500 text-neutral-200 placeholder-neutral-500 disabled:opacity-50"
                  disabled={selectedBackgrounds.length === 0 || generationCharacterIds.length === 0 || isAnalyzing}
                />
              </div>
              <div className="relative group">
                <label htmlFor="scene-prompt" className="text-xs font-semibold text-neutral-400 mb-1 block">Scene Description</label>
                 <textarea
                  id="scene-prompt"
                  value={scenePrompt}
                  onChange={(e) => setScenePrompt(e.target.value)}
                  placeholder="e.g., In a dark forest with glowing mushrooms"
                  rows={2}
                  className="w-full bg-neutral-800/50 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500 resize-none text-neutral-200 placeholder-neutral-500 disabled:opacity-50"
                  disabled={selectedBackgrounds.length === 0 || generationCharacterIds.length === 0 || isAnalyzing}
                />
                 <button 
                  type="button"
                  onClick={onAnalyzeScene}
                  disabled={selectedBackgrounds.length === 0 || isLoading || isAnalyzing}
                  className="absolute bottom-2 right-2 px-3 py-1 text-xs font-semibold bg-neutral-700 text-neutral-300 rounded-md flex items-center gap-1.5 hover:enabled:bg-neutral-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Analyze scene with AI"
                >
                  {isAnalyzing ? <LoadingSpinner className="w-4 h-4" /> : <Icon name="sparkles" className="w-4 h-4" />}
                  Analyze Scene
                </button>
                {isWalkthroughActive && (
                    <div className="absolute bottom-full right-0 mb-2 w-max max-w-xs bg-neutral-950 text-white text-xs rounded py-1 px-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10 shadow-lg border border-neutral-700">
                        Let the AI analyze your selected scene image to generate detailed prompts for you.
                    </div>
                )}
              </div>
               <div className="pt-2 border-t border-neutral-800/50">
                    <div className="flex items-center justify-between">
                      <label className="font-semibold text-sm text-neutral-200">Generate 3 Versions</label>
                      <Toggle enabled={generateMultiple} onChange={onGenerateMultipleChange} />
                    </div>
                    <p className="text-xs text-neutral-500 mt-1">Generates three different illustrations at once. Works best on an empty page.</p>
                </div>
            </div>
            <div className="flex flex-col gap-2">
                 <div className="relative group">
                    <button
                      type="button"
                      onClick={handleToggleEditMode}
                      disabled={!activePage?.activeImageUrl || isLoading || isAnalyzing}
                      className={`relative px-3 py-2 self-stretch flex items-center justify-center gap-2 rounded-md transition-colors text-sm font-semibold disabled:opacity-50 disabled:cursor-not-allowed ${
                        isDrawingActive ? 'bg-yellow-400 text-black' : 'bg-neutral-700 hover:enabled:bg-neutral-600 text-neutral-300'
                      }`}
                      title="Edit with drawing"
                    >
                      <Icon name="pencil" className="w-4 h-4"/>
                      {isWalkthroughActive && <div className="absolute -inset-1 rounded-lg bg-yellow-400/50 animate-pulse"></div>}
                    </button>
                    {isWalkthroughActive && (
                        <div className="absolute bottom-full right-0 mb-2 w-max max-w-xs bg-neutral-950 text-white text-xs rounded py-1 px-2 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-10 shadow-lg border border-neutral-700">
                            The In-place Editor! Draw a mask on your generated image and use an AI prompt to make targeted changes.
                        </div>
                    )}
                 </div>
                <button
                  type="submit"
                  disabled={!isReadyToGenerate}
                  className="px-6 py-3 self-stretch bg-yellow-400 text-black font-bold rounded-md flex items-center justify-center gap-2 transition-all disabled:bg-neutral-600 disabled:text-neutral-400 disabled:cursor-not-allowed hover:enabled:bg-yellow-500"
                  title={disabledTitle}
                >
                  {isLoading ? (
                    <>
                      <LoadingSpinner className="h-5 w-5" />
                      <span>Generating...</span>
                    </>
                  ) : (
                    'Generate'
                  )}
                </button>
            </div>
          </div>
        </form>
      </div>

       {activePage && (
          <PageEditor 
            page={activePage} 
            onUpdate={(updates) => onPageUpdate(activePage.id, updates)} 
          />
       )}
    </div>
  );
};
