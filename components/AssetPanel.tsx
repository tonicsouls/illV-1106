import React, { useMemo } from 'react';
import { type Asset, type StyleSource, type Character, type StyleArchetype, type Project, Folder } from '../types';
import { Icon } from './Icon';
import { DropZone } from './DropZone';

interface AssetPanelProps {
  project: Project;
  onProjectUpdate: (updates: Partial<Project>) => void;
  onCharacterAdd: (name: string, folderId: string | null) => void;
  onCharacterDelete: (characterId: string) => void;
  onCharacterUpdate: (characterId: string, updates: Partial<Pick<Character, 'name' | 'useTrainedModel'>>) => void;
  onCharacterReferenceAdd: (characterId: string, asset: Asset) => void;
  onCharacterReferenceDelete: (characterId: string, assetId: string) => void;
  onTrainCharacterModel: (characterId: string) => void;

  onStyleArchetypeAdd: (name: string, folderId: string | null) => void;
  onStyleArchetypeReferenceAdd: (archetypeId: string, asset: Asset) => void;
  onStyleArchetypeReferenceDelete: (archetypeId: string, assetId: string) => void;
  onTrainStyleArchetype: (archetypeId: string) => void;
  onStyleArchetypeUpdate: (archetypeId: string, updates: Partial<Pick<StyleArchetype, 'useTrainedModel'>>) => void;
  selectedStyleArchetypeId: string | null;
  onSelectedStyleArchetypeIdChange: (id: string | null) => void;
  
  onBackgroundsUpload: (assets: Asset[], folderId: string | null) => void;
  onBackgroundSelect?: (asset: Asset) => void;
  onBackgroundGenerate: (prompt: string, folderId: string | null) => void;
  isGeneratingBackground: boolean;
  selectedBackgroundIds?: string[];
  styleSource?: StyleSource;
  onStyleSourceChange?: (source: StyleSource) => void;
  tool?: 'storybook' | 'video';
}

type ActiveTab = 'backgrounds' | 'character' | 'style' | 'props';

const AssetUploader: React.FC<{ onUpload: (files: FileList) => void; multiple?: boolean; id: string; children: React.ReactNode, disabled?: boolean }> = ({ onUpload, multiple = false, id, children, disabled = false }) => {
  const inputRef = React.useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        type="file"
        accept="image/*"
        multiple={multiple}
        ref={inputRef}
        className="hidden"
        id={id}
        onChange={(e) => e.target.files && onUpload(e.target.files)}
        disabled={disabled}
      />
      <button
        onClick={() => inputRef.current?.click()}
        disabled={disabled}
        className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-neutral-200 bg-neutral-700 rounded-md hover:bg-neutral-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-opacity-75 transition-colors disabled:bg-neutral-800 disabled:text-neutral-500 disabled:cursor-not-allowed"
      >
        {children}
      </button>
    </>
  );
};

const LoadingSpinner: React.FC<{className?: string}> = ({className = 'h-5 w-5'}) => (
     <svg className={`animate-spin ${className}`} xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
    </svg>
);

const Breadcrumbs: React.FC<{
    folders: Folder[];
    currentFolderId: string | null;
    onNavigate: (folderId: string | null) => void;
}> = ({ folders, currentFolderId, onNavigate }) => {
    const path = useMemo(() => {
        const result: Folder[] = [];
        let current = folders.find(f => f.id === currentFolderId);
        while (current) {
            result.unshift(current);
            current = folders.find(f => f.id === current.parentId);
        }
        return result;
    }, [folders, currentFolderId]);

    return (
        <div className="flex items-center gap-1 text-xs text-neutral-400 mb-3">
            <button onClick={() => onNavigate(null)} className="hover:text-yellow-400">Root</button>
            {path.map(folder => (
                <React.Fragment key={folder.id}>
                    <span>/</span>
                    <button onClick={() => onNavigate(folder.id)} className="hover:text-yellow-400">{folder.name}</button>
                </React.Fragment>
            ))}
        </div>
    )
}
  
const GenerateBackground: React.FC<{ onGenerate: (prompt: string) => void; isLoading: boolean; characterStyleAvailable: boolean; }> = ({ onGenerate, isLoading, characterStyleAvailable }) => {
    const [prompt, setPrompt] = React.useState('');
    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (prompt && !isLoading) {
            onGenerate(prompt);
        }
    };
    return (
        <div className="mt-4 pt-4 border-t border-neutral-700">
            <h4 className="text-base font-semibold mb-2">Generate a New Scene</h4>
            <form onSubmit={handleSubmit}>
                <textarea
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="e.g., A cozy stable at night with a single window"
                    rows={3}
                    className="w-full bg-neutral-800/50 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500 resize-none text-neutral-200 placeholder-neutral-500"
                />
                 {characterStyleAvailable && <p className="text-xs text-neutral-400 mt-1">The scene will be generated in your character's art style.</p>}
                <button
                    type="submit"
                    disabled={!prompt || isLoading}
                    className="w-full mt-2 flex items-center justify-center gap-2 px-4 py-2 text-sm font-bold text-black bg-yellow-400 rounded-md hover:bg-yellow-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-opacity-75 transition-colors disabled:bg-neutral-600 disabled:text-neutral-400 disabled:cursor-not-allowed"
                >
                    {isLoading ? <LoadingSpinner className="w-4 h-4" /> : <Icon name="sparkles" className="w-4 h-4"/>}
                    Generate Scene
                </button>
            </form>
        </div>
    );
};

const StyleModelTrainer: React.FC<{
    archetype: StyleArchetype;
    onTrain: () => void;
    onUseTrainedModelChange: (use: boolean) => void;
}> = ({ archetype, onTrain, onUseTrainedModelChange }) => {
    
    const canTrain = archetype.references.length >= 1;
    const status = archetype.modelStatus;

    const Toggle: React.FC<{enabled: boolean, onChange: (enabled: boolean) => void}> = ({enabled, onChange}) => (
        <button
            onClick={() => onChange(!enabled)}
            className={`${enabled ? 'bg-yellow-400' : 'bg-neutral-600'} relative inline-flex h-6 w-11 items-center rounded-full transition-colors`}
        >
            <span
              className={`${enabled ? 'translate-x-6' : 'translate-x-1'} inline-block h-4 w-4 transform rounded-full bg-white transition-transform`}
            />
        </button>
    );

    let statusContent;
    if (status === 'training') {
        statusContent = <div className="flex items-center gap-2 text-sm text-yellow-400"><LoadingSpinner className="w-4 h-4" /><span>Training in progress...</span></div>;
    } else if (status === 'trained') {
        statusContent = <div className="flex items-center gap-2 text-sm text-emerald-400"><Icon name="check-circle" className="w-5 h-5" /><span>Model Ready</span></div>;
    } else {
        statusContent = <p className="text-sm text-neutral-400">{canTrain ? 'Ready to train.' : 'Upload a reference.'}</p>;
    }


    return (
        <div className="mt-4 pt-4 border-t border-neutral-700">
            <h4 className="text-base font-semibold mb-2">Style Model Training</h4>
            <p className="text-xs text-neutral-400 mb-3">
                Train a custom model on the art style. Requires at least 1 reference.
            </p>
            <div className="bg-neutral-800/50 rounded-md p-3 space-y-3">
                <div className="flex items-center justify-between">
                    <p className="font-semibold text-sm">Status:</p>
                    {statusContent}
                </div>
                {status !== 'trained' && (
                    <button
                        onClick={onTrain}
                        disabled={!canTrain || status === 'training'}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-bold text-black bg-yellow-400 rounded-md hover:bg-yellow-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-opacity-75 transition-colors disabled:bg-neutral-600 disabled:text-neutral-400 disabled:cursor-not-allowed"
                        title={!canTrain ? 'Upload at least 1 reference to train a model' : ''}
                    >
                         <Icon name="brain" className="w-4 h-4"/>
                         Train Style Model
                    </button>
                )}
                {status === 'trained' && (
                    <div className="flex items-center justify-between pt-3 border-t border-neutral-700/50">
                        <label className="font-semibold text-sm">Use Trained Model</label>
                        <Toggle enabled={archetype.useTrainedModel} onChange={onUseTrainedModelChange} />
                    </div>
                )}
            </div>
        </div>
    );
};

const CharacterModelTrainer: React.FC<{
    character: Character;
    onTrain: () => void;
    onUseTrainedModelChange: (use: boolean) => void;
}> = ({ character, onTrain, onUseTrainedModelChange }) => {
    
    const canTrain = character.references.length >= 1;
    const status = character.modelStatus;

    const Toggle: React.FC<{enabled: boolean, onChange: (enabled: boolean) => void}> = ({enabled, onChange}) => (
        <button
            onClick={() => onChange(!enabled)}
            className={`${enabled ? 'bg-yellow-400' : 'bg-neutral-600'} relative inline-flex h-6 w-11 items-center rounded-full transition-colors`}
        >
            <span
              className={`${enabled ? 'translate-x-6' : 'translate-x-1'} inline-block h-4 w-4 transform rounded-full bg-white transition-transform`}
            />
        </button>
    );

    let statusContent;
    if (status === 'training') {
        statusContent = <div className="flex items-center gap-2 text-sm text-yellow-400"><LoadingSpinner className="w-4 h-4" /><span>Training in progress...</span></div>;
    } else if (status === 'trained') {
        statusContent = <div className="flex items-center gap-2 text-sm text-emerald-400"><Icon name="check-circle" className="w-5 h-5" /><span>Model Ready</span></div>;
    } else {
        statusContent = <p className="text-sm text-neutral-400">{canTrain ? 'Ready to train.' : 'Upload a reference.'}</p>;
    }


    return (
        <div className="mt-4 pt-4 border-t border-neutral-700">
            <h4 className="text-base font-semibold mb-2">Character Model Training</h4>
            <p className="text-xs text-neutral-400 mb-3">
                Train a custom model for the highest possible consistency. Requires at least 1 reference.
            </p>
            <div className="bg-neutral-800/50 rounded-md p-3 space-y-3">
                <div className="flex items-center justify-between">
                    <p className="font-semibold text-sm">Status:</p>
                    {statusContent}
                </div>
                {status !== 'trained' && (
                    <button
                        onClick={onTrain}
                        disabled={!canTrain || status === 'training'}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-bold text-black bg-yellow-400 rounded-md hover:bg-yellow-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-opacity-75 transition-colors disabled:bg-neutral-600 disabled:text-neutral-400 disabled:cursor-not-allowed"
                        title={!canTrain ? 'Upload at least 1 reference to train a model' : ''}
                    >
                         <Icon name="brain" className="w-4 h-4"/>
                         Train Character Model
                    </button>
                )}
                {status === 'trained' && (
                    <div className="flex items-center justify-between pt-3 border-t border-neutral-700/50">
                        <label className="font-semibold text-sm">Use Trained Model</label>
                        <Toggle enabled={character.useTrainedModel} onChange={onUseTrainedModelChange} />
                    </div>
                )}
            </div>
        </div>
    );
};


export const AssetPanel: React.FC<AssetPanelProps> = (props) => {
  const { project, onProjectUpdate, tool = 'storybook' } = props;
  const { characters, styleArchetypes, backgrounds, props: projectProps, folders } = project;

  const [activeTab, setActiveTab] = React.useState<ActiveTab>('character');
  const [editingCharacterId, setEditingCharacterId] = React.useState<string | null>(null);
  const [newCharacterName, setNewCharacterName] = React.useState('');
  const [newArchetypeName, setNewArchetypeName] = React.useState('');
  const [newFolderName, setNewFolderName] = React.useState('');

  const [activeCharacterFolderId, setActiveCharacterFolderId] = React.useState<string | null>(null);
  const [activeBackgroundFolderId, setActiveBackgroundFolderId] = React.useState<string | null>(null);
  const [activePropFolderId, setActivePropFolderId] = React.useState<string | null>(null);
  const [activeStyleFolderId, setActiveStyleFolderId] = React.useState<string | null>(null);

  const activeCharacter = characters.find(c => c.id === editingCharacterId);
  const activeArchetype = styleArchetypes.find(a => a.id === props.selectedStyleArchetypeId);
  
  React.useEffect(() => {
    if (!editingCharacterId && characters.length > 0) {
      setEditingCharacterId(characters[0].id);
    }
    if (characters.length === 0) {
        setEditingCharacterId(null);
    }
  }, [characters, editingCharacterId]);
  
  React.useEffect(() => {
    if (!props.selectedStyleArchetypeId && styleArchetypes.length > 0) {
      props.onSelectedStyleArchetypeIdChange(styleArchetypes[0].id);
    }
     if (styleArchetypes.length === 0) {
        props.onSelectedStyleArchetypeIdChange(null);
    }
  }, [styleArchetypes, props.selectedStyleArchetypeId]);

  const handleFolderCreate = (assetType: Folder['assetType'], parentId: string | null) => {
    if (!newFolderName.trim()) return;
    const newFolder: Folder = {
      id: `folder-${Date.now()}`,
      name: newFolderName.trim(),
      parentId,
      assetType,
    };
    onProjectUpdate({ folders: [...folders, newFolder] });
    setNewFolderName('');
  }


  const handleFileUpload = (files: FileList, uploadType: 'character' | 'background' | 'archetype', folderId: string | null) => {
    const assetPromises = Array.from(files).map(file => {
      return new Promise<Omit<Asset, 'folderId'>>((resolve, reject) => {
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
    });

    Promise.all(assetPromises).then(assets => {
      if (assets.length === 0) return;

      if (uploadType === 'character' && editingCharacterId) {
        assets.forEach(asset => props.onCharacterReferenceAdd(editingCharacterId, {...asset, folderId: null}));
      } else if (uploadType === 'background') {
        props.onBackgroundsUpload(assets.map(a => ({...a, folderId})), folderId);
      } else if (uploadType === 'archetype' && props.selectedStyleArchetypeId) {
        assets.forEach(asset => props.onStyleArchetypeReferenceAdd(props.selectedStyleArchetypeId!, {...asset, folderId: null}));
      }
    }).catch(console.error);
  };
  
  const handleAddCharacter = (e: React.FormEvent) => {
      e.preventDefault();
      if(newCharacterName.trim()) {
          props.onCharacterAdd(newCharacterName.trim(), activeCharacterFolderId);
          setNewCharacterName('');
      }
  };

  const handleAddArchetype = (e: React.FormEvent) => {
      e.preventDefault();
      if(newArchetypeName.trim()) {
          props.onStyleArchetypeAdd(newArchetypeName.trim(), activeStyleFolderId);
          setNewArchetypeName('');
      }
  };


  const TabButton: React.FC<{ tab: ActiveTab; label: string; icon: 'scene' | 'character' | 'palette' | 'cube'}> = ({ tab, label, icon }) => (
    <button
      onClick={() => setActiveTab(tab)}
      className={`relative flex-1 flex items-center justify-center gap-2 p-3 text-sm font-medium transition-colors ${
        activeTab === tab ? 'text-yellow-400' : 'text-neutral-400 hover:bg-neutral-800'
      }`}
    >
      <Icon name={icon} className="w-5 h-5" />
      {label}
      {activeTab === tab && (
        <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-yellow-400" />
      )}
    </button>
  );

  return (
    <div className="w-full bg-neutral-900 flex flex-col h-full">
      <div className="flex border-b border-neutral-800">
        <TabButton tab="character" label="Character" icon="character" />
        <TabButton tab="backgrounds" label="Scenes" icon="scene" />
        <TabButton tab="props" label="Props" icon="cube" />
        {tool === 'storybook' && <TabButton tab="style" label="Style" icon="palette" />}
      </div>
      <div className="flex-grow p-4 overflow-y-auto">
        {activeTab === 'backgrounds' && (
          <div>
            <h3 className="text-lg font-semibold mb-3">Background Scenes</h3>
            <Breadcrumbs folders={folders} currentFolderId={activeBackgroundFolderId} onNavigate={setActiveBackgroundFolderId} />
            <AssetUploader onUpload={(files) => handleFileUpload(files, 'background', activeBackgroundFolderId)} multiple id="bg-upload">
                <Icon name="upload" className="w-4 h-4" />
                Upload Scene{backgrounds.length > 0 ? 's' : ''}
            </AssetUploader>
            <DropZone onFilesDrop={(files) => handleFileUpload(files, 'background', activeBackgroundFolderId)} className="mt-4">
                <div className="grid grid-cols-2 gap-3 min-h-[100px]">
                    {folders.filter(f => f.assetType === 'background' && f.parentId === activeBackgroundFolderId).map(folder => (
                        <div key={folder.id} onClick={() => setActiveBackgroundFolderId(folder.id)} className="flex flex-col items-center justify-center gap-2 p-3 bg-neutral-800/50 rounded-md cursor-pointer hover:bg-neutral-700/50">
                            <Icon name="folder-plus" className="w-8 h-8 text-yellow-400" />
                            <span className="text-sm font-semibold truncate">{folder.name}</span>
                        </div>
                    ))}
                    {backgrounds.filter(bg => bg.folderId === activeBackgroundFolderId).map(bg => (
                        <div
                        key={bg.id}
                        onClick={() => props.onBackgroundSelect?.(bg)}
                        className={`relative rounded-md overflow-hidden cursor-pointer aspect-square ring-2 ring-offset-2 ring-offset-neutral-900 transition-all ${
                            props.selectedBackgroundIds?.includes(bg.id) ? 'ring-yellow-400' : 'ring-transparent hover:ring-yellow-500'
                        }`}
                        >
                        <img src={bg.dataUrl} alt={bg.name} className="object-cover w-full h-full" />
                        </div>
                    ))}
                </div>
             </DropZone>
            <GenerateBackground onGenerate={(prompt) => props.onBackgroundGenerate(prompt, activeBackgroundFolderId)} isLoading={props.isGeneratingBackground} characterStyleAvailable={tool === 'storybook' && characters.length > 0 && props.styleSource === 'character'}/>
          </div>
        )}
        {activeTab === 'character' && (
          <div>
            <h3 className="text-lg font-semibold mb-3">Characters</h3>
             <form onSubmit={handleAddCharacter} className="flex gap-2 mb-4">
                <input
                    type="text"
                    value={newCharacterName}
                    onChange={(e) => setNewCharacterName(e.target.value)}
                    placeholder="New character name..."
                    className="flex-grow bg-neutral-800/50 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500 text-neutral-200 placeholder-neutral-500"
                />
                <button type="submit" className="px-3 bg-yellow-400 text-black font-bold rounded-md hover:bg-yellow-500 transition-colors disabled:bg-neutral-600" disabled={!newCharacterName.trim()}>
                    <Icon name="plus" className="w-5 h-5" />
                </button>
            </form>

            <div className="space-y-2 mb-4">
                {characters.map(char => (
                    <button key={char.id} onClick={() => setEditingCharacterId(char.id)} className={`w-full text-left p-2 rounded-md flex justify-between items-center transition-colors ${editingCharacterId === char.id ? 'bg-neutral-700/50' : 'hover:bg-neutral-800'}`}>
                        <span className="font-semibold">{char.name}</span>
                        <span className="text-xs text-neutral-400 bg-neutral-800 px-1.5 py-0.5 rounded-full">{char.references.length} refs</span>
                    </button>
                ))}
            </div>

            {activeCharacter ? (
                <div className="pt-4 border-t border-neutral-800">
                    <h4 className="text-base font-semibold mb-3">References for <span className="text-yellow-400">{activeCharacter.name}</span></h4>
                    <p className="text-xs text-neutral-400 mb-3">
                        Upload multiple images of this character for style and consistency. Transparent PNGs work best. Drag & drop is supported.
                    </p>
                    <AssetUploader onUpload={(files) => handleFileUpload(files, 'character', null)} id={`char-upload-${activeCharacter.id}`} multiple>
                        <Icon name="plus" className="w-4 h-4" />
                        Add Reference(s)
                    </AssetUploader>
                    <DropZone onFilesDrop={(files) => handleFileUpload(files, 'character', null)} className="mt-4" disabled={!activeCharacter}>
                        <div className="grid grid-cols-2 gap-3 min-h-[100px]">
                            {activeCharacter.references.map(charAsset => (
                                <div key={charAsset.id} className="relative group p-1.5 bg-neutral-800/50 rounded-md aspect-square">
                                    <img 
                                        src={charAsset.dataUrl} 
                                        alt={charAsset.name} 
                                        className="object-contain w-full h-full"
                                    />
                                    <button 
                                        onClick={() => props.onCharacterReferenceDelete(activeCharacter.id, charAsset.id)}
                                        className="absolute top-1 right-1 p-1 rounded-full bg-black/50 text-neutral-400 opacity-0 group-hover:opacity-100 hover:bg-red-500/50 hover:text-white transition-opacity"
                                        title="Delete Reference"
                                    >
                                        <Icon name="trash" className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    </DropZone>
                    <CharacterModelTrainer
                        character={activeCharacter}
                        onTrain={() => props.onTrainCharacterModel(activeCharacter.id)}
                        onUseTrainedModelChange={(use) => props.onCharacterUpdate(activeCharacter.id, { useTrainedModel: use })}
                    />
                </div>
            ) : (
                <div className="text-center py-8 text-neutral-500">
                    <Icon name="character" className="w-12 h-12 mx-auto mb-2"/>
                    <p>Add a character to begin.</p>
                </div>
            )}
          </div>
        )}
         {activeTab === 'props' && (
          <div>
            <h3 className="text-lg font-semibold mb-3">Reusable Props</h3>
             <p className="text-sm text-neutral-400 mb-4">
                These are custom assets created in the Asset Studio. Select them in the Workspace to include them in illustrations.
            </p>
            {projectProps.length === 0 ? (
                 <div className="text-center py-8 text-neutral-500 border-2 border-dashed border-neutral-800 rounded-lg">
                    <Icon name="cube" className="w-12 h-12 mx-auto mb-2"/>
                    <p className="font-semibold">No Props Yet</p>
                    <p className="text-xs mt-1">Go to the Asset Studio to create some!</p>
                </div>
            ) : (
                <div className="grid grid-cols-2 gap-3 mt-4">
                  {projectProps.map(prop => (
                    <div
                      key={prop.id}
                      className={`relative rounded-md overflow-hidden bg-neutral-800/50 p-1 aspect-square`}
                    >
                      <img src={prop.dataUrl} alt={prop.name} className="object-contain w-full h-full" />
                      <div className="absolute bottom-0 left-0 right-0 bg-black/70 p-1">
                        <p className="text-xs text-white truncate text-center">{prop.name}</p>
                      </div>
                    </div>
                  ))}
                </div>
            )}
          </div>
        )}
        {tool === 'storybook' && activeTab === 'style' && (
          <div>
            <h3 className="text-lg font-semibold mb-3">Illustration Style Source</h3>
            <p className="text-sm text-neutral-400 mb-4">
                Choose which asset defines the art style for the final illustration.
            </p>
            <div className="space-y-3">
                 <button 
                    onClick={() => props.onStyleSourceChange?.('character')}
                    className={`w-full text-left p-3 rounded-md border-2 transition-colors flex items-center gap-4 ${props.styleSource === 'character' ? 'bg-yellow-400/10 border-yellow-400' : 'bg-neutral-800/50 border-neutral-800 hover:border-neutral-600'}`}
                    disabled={characters.length === 0}
                >
                    <Icon name="character" className={`w-6 h-6 ${props.styleSource === 'character' ? 'text-yellow-400' : 'text-neutral-300'}`} />
                    <div>
                        <p className="font-semibold">From Character</p>
                        <p className="text-xs text-neutral-400">Background will match the character's style.</p>
                         {characters.length === 0 && <p className="text-xs text-yellow-500 mt-1">Add a character first.</p>}
                    </div>
                </button>
                 <button 
                    onClick={() => props.onStyleSourceChange?.('background')}
                    className={`w-full text-left p-3 rounded-md border-2 transition-colors flex items-center gap-4 ${props.styleSource === 'background' ? 'bg-yellow-400/10 border-yellow-400' : 'bg-neutral-800/50 border-neutral-800 hover:border-neutral-600'}`}
                >
                    <Icon name="scene" className={`w-6 h-6 ${props.styleSource === 'background' ? 'text-yellow-400' : 'text-neutral-300'}`} />
                    <div>
                        <p className="font-semibold">From Background</p>
                        <p className="text-xs text-neutral-400">Character will match the background's style.</p>
                    </div>
                </button>
                 <button 
                    onClick={() => props.onStyleSourceChange?.('archetype')}
                    className={`w-full text-left p-3 rounded-md border-2 transition-colors flex items-center gap-4 ${props.styleSource === 'archetype' ? 'bg-yellow-400/10 border-yellow-400' : 'bg-neutral-800/50 border-neutral-800 hover:border-neutral-600'}`}
                    disabled={styleArchetypes.length === 0}
                >
                    <Icon name="palette" className={`w-6 h-6 ${props.styleSource === 'archetype' ? 'text-yellow-400' : 'text-neutral-300'}`} />
                    <div>
                        <p className="font-semibold">From Style Archetype</p>
                        <p className="text-xs text-neutral-400">Use a pre-trained art style model.</p>
                        {styleArchetypes.length === 0 && <p className="text-xs text-yellow-500 mt-1">Add a style archetype first.</p>}
                    </div>
                </button>
            </div>
            {props.styleSource === 'archetype' && (
                <div className="mt-6 pt-6 border-t border-neutral-700">
                    <h3 className="text-lg font-semibold mb-3">Style Archetypes</h3>
                     <form onSubmit={handleAddArchetype} className="flex gap-2 mb-4">
                        <input
                            type="text"
                            value={newArchetypeName}
                            onChange={(e) => setNewArchetypeName(e.target.value)}
                            placeholder="New archetype name..."
                            className="flex-grow bg-neutral-800/50 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500 text-neutral-200 placeholder-neutral-500"
                        />
                        <button type="submit" className="px-3 bg-yellow-400 text-black font-bold rounded-md hover:bg-yellow-500 transition-colors disabled:bg-neutral-600" disabled={!newArchetypeName.trim()}>
                            <Icon name="plus" className="w-5 h-5" />
                        </button>
                    </form>

                    <div className="space-y-2 mb-4">
                        {styleArchetypes.map(arch => (
                            <button key={arch.id} onClick={() => props.onSelectedStyleArchetypeIdChange(arch.id)} className={`w-full text-left p-2 rounded-md flex justify-between items-center transition-colors ${props.selectedStyleArchetypeId === arch.id ? 'bg-neutral-700/50' : 'hover:bg-neutral-800'}`}>
                                <span className="font-semibold">{arch.name}</span>
                                <span className="text-xs text-neutral-400 bg-neutral-800 px-1.5 py-0.5 rounded-full">{arch.references.length} refs</span>
                            </button>
                        ))}
                    </div>

                    {activeArchetype ? (
                        <div className="pt-4 border-t border-neutral-800">
                            <h4 className="text-base font-semibold mb-3">References for <span className="text-yellow-400">{activeArchetype.name}</span></h4>
                            <p className="text-xs text-neutral-400 mb-3">
                                Upload images that define this art style. Drag & drop is supported.
                            </p>
                            <AssetUploader onUpload={(files) => handleFileUpload(files, 'archetype', null)} id={`arch-upload-${activeArchetype.id}`} multiple>
                                <Icon name="plus" className="w-4 h-4" />
                                Add Reference(s)
                            </AssetUploader>
                            <DropZone onFilesDrop={(files) => handleFileUpload(files, 'archetype', null)} className="mt-4" disabled={!activeArchetype}>
                                <div className="grid grid-cols-2 gap-3 min-h-[100px]">
                                {activeArchetype.references.map(asset => (
                                    <div key={asset.id} className="relative group p-1.5 bg-neutral-800/50 rounded-md aspect-square">
                                        <img 
                                            src={asset.dataUrl} 
                                            alt={asset.name} 
                                            className="object-cover w-full h-full"
                                        />
                                        <button 
                                            onClick={() => props.onStyleArchetypeReferenceDelete(activeArchetype.id, asset.id)}
                                            className="absolute top-1 right-1 p-1 rounded-full bg-black/50 text-neutral-400 opacity-0 group-hover:opacity-100 hover:bg-red-500/50 hover:text-white transition-opacity"
                                            title="Delete Reference"
                                        >
                                            <Icon name="trash" className="w-4 h-4" />
                                        </button>
                                    </div>
                                ))}
                                </div>
                            </DropZone>
                            <StyleModelTrainer 
                                archetype={activeArchetype} 
                                onTrain={() => props.onTrainStyleArchetype(activeArchetype.id)}
                                onUseTrainedModelChange={(use) => props.onStyleArchetypeUpdate(activeArchetype.id, { useTrainedModel: use })}
                            />
                        </div>
                    ) : (
                        <div className="text-center py-8 text-neutral-500">
                            <Icon name="palette" className="w-12 h-12 mx-auto mb-2"/>
                            <p>Add a style archetype to begin.</p>
                        </div>
                    )}
                </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};