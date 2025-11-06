import React, { useState, useMemo } from 'react';
import { type Project, type Asset, type Character, type StyleArchetype, Folder } from '../types';
import { Icon } from './Icon';
import { DropZone } from './DropZone';

interface AssetStudioProps {
  project: Project;
  onProjectUpdate: (updates: Partial<Project>) => void;
  onError: (message: string) => void;
}

const fileToAsset = (file: File): Promise<Asset> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            if (event.target?.result) {
                resolve({
                    id: `asset-${Date.now()}`,
                    name: file.name.replace(/\.[^/.]+$/, ""),
                    dataUrl: event.target.result as string,
                    mimeType: file.type,
                    folderId: null,
                });
            } else {
                reject(new Error('Failed to read file.'));
            }
        };
        reader.onerror = (error) => reject(error);
        reader.readAsDataURL(file);
    });
};

type ActiveTab = 'characters' | 'scenes' | 'props' | 'style';
type SelectedAsset = 
    | { type: 'character', id: string }
    | { type: 'scene', id: string }
    | { type: 'prop', id: string }
    | { type: 'style', id: string };

export const AssetStudio: React.FC<AssetStudioProps> = ({ project, onProjectUpdate, onError }) => {
    const [activeTab, setActiveTab] = useState<ActiveTab>('characters');
    const [selectedAsset, setSelectedAsset] = useState<SelectedAsset | null>(null);
    
    const [newItemName, setNewItemName] = useState('');

    const handleFileUpload = async (files: FileList, type: 'character_ref' | 'scene' | 'prop' | 'style_ref') => {
        try {
            const newAssets = await Promise.all(Array.from(files).map(fileToAsset));
            if (type === 'scene') {
                onProjectUpdate({ backgrounds: [...project.backgrounds, ...newAssets] });
            } else if (type === 'prop') {
                onProjectUpdate({ props: [...project.props, ...newAssets] });
            } else if (type === 'character_ref' && selectedAsset?.type === 'character') {
                const updatedChars = project.characters.map(c => 
                    c.id === selectedAsset.id ? { ...c, references: [...c.references, ...newAssets] } : c
                );
                onProjectUpdate({ characters: updatedChars });
            } else if (type === 'style_ref' && selectedAsset?.type === 'style') {
                const updatedStyles = project.styleArchetypes.map(s => 
                    s.id === selectedAsset.id ? { ...s, references: [...s.references, ...newAssets] } : s
                );
                onProjectUpdate({ styleArchetypes: updatedStyles });
            }
        } catch (err) {
            onError("Failed to upload files.");
        }
    };

    const handleAddItem = () => {
        if (!newItemName.trim()) return;

        if (activeTab === 'characters') {
            const newChar: Character = {
                id: `char-${Date.now()}`, name: newItemName.trim(), references: [],
                modelStatus: 'none', useTrainedModel: false, folderId: null,
            };
            onProjectUpdate({ characters: [...project.characters, newChar] });
        } else if (activeTab === 'style') {
             const newStyle: StyleArchetype = {
                id: `style-${Date.now()}`, name: newItemName.trim(), references: [],
                modelStatus: 'none', useTrainedModel: false, folderId: null,
            };
            onProjectUpdate({ styleArchetypes: [...project.styleArchetypes, newStyle] });
        }
        setNewItemName('');
    };

    const selectedItemDetails = useMemo(() => {
        if (!selectedAsset) return null;
        switch (selectedAsset.type) {
            case 'character': return project.characters.find(c => c.id === selectedAsset.id);
            case 'scene': return project.backgrounds.find(s => s.id === selectedAsset.id);
            case 'prop': return project.props.find(p => p.id === selectedAsset.id);
            case 'style': return project.styleArchetypes.find(s => s.id === selectedAsset.id);
            default: return null;
        }
    }, [selectedAsset, project]);

    const AssetTabButton: React.FC<{ tab: ActiveTab; label: string; icon: 'character' | 'scene' | 'cube' | 'palette' }> = ({ tab, label, icon }) => (
        <button onClick={() => { setActiveTab(tab); setSelectedAsset(null); }} className={`flex-1 p-3 flex items-center justify-center gap-2 text-sm font-medium border-b-2 transition-colors ${activeTab === tab ? 'text-yellow-400 border-yellow-400' : 'text-neutral-400 border-transparent hover:bg-neutral-800'}`}>
            <Icon name={icon} className="w-5 h-5" />
            <span>{label}</span>
        </button>
    );

    return (
        <div className="flex w-full h-full bg-black">
            {/* Left Panel: Asset List */}
            <div className="w-1/3 max-w-sm bg-neutral-950 flex flex-col border-r border-neutral-800">
                <div className="flex border-b border-neutral-800">
                    <AssetTabButton tab="characters" label="Characters" icon="character" />
                    <AssetTabButton tab="scenes" label="Scenes" icon="scene" />
                    <AssetTabButton tab="props" label="Props" icon="cube" />
                    <AssetTabButton tab="style" label="Style" icon="palette" />
                </div>

                <div className="p-4">
                    {(activeTab === 'characters' || activeTab === 'style') && (
                        <div className="flex gap-2 mb-4">
                            <input type="text" value={newItemName} onChange={e => setNewItemName(e.target.value)} placeholder={`New ${activeTab === 'characters' ? 'Character' : 'Style'}...`} className="flex-grow bg-neutral-800/50 rounded-md p-2 text-sm focus:outline-none focus:ring-2 focus:ring-yellow-500 text-neutral-200 placeholder-neutral-500" />
                            <button onClick={handleAddItem} disabled={!newItemName.trim()} className="px-3 bg-yellow-400 text-black font-bold rounded-md hover:bg-yellow-500 transition-colors disabled:bg-neutral-600 disabled:cursor-not-allowed"><Icon name="plus" className="w-5 h-5"/></button>
                        </div>
                    )}
                     {(activeTab === 'scenes' || activeTab === 'props') && (
                         <div className="mb-4">
                            <label className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-medium text-neutral-200 bg-neutral-700 rounded-md hover:bg-neutral-600 cursor-pointer">
                                <Icon name="upload" className="w-4 h-4" />
                                Upload {activeTab === 'scenes' ? 'Scene(s)' : 'Prop(s)'}
                                <input type="file" multiple accept="image/*" className="hidden" onChange={e => e.target.files && handleFileUpload(e.target.files, activeTab)} />
                            </label>
                         </div>
                     )}
                </div>

                <div className="flex-grow overflow-y-auto px-4">
                    <div className="grid grid-cols-2 gap-4">
                        {activeTab === 'characters' && project.characters.map(item => (
                            <button key={item.id} onClick={() => setSelectedAsset({type: 'character', id: item.id})} className={`p-2 rounded-lg text-center transition-colors ${selectedAsset?.id === item.id ? 'bg-neutral-700' : 'bg-neutral-900 hover:bg-neutral-800'}`}>
                                <div className="aspect-square bg-black/20 rounded-md flex items-center justify-center mb-2">
                                    {item.references[0] ? <img src={item.references[0].dataUrl} className="w-full h-full object-contain" /> : <Icon name="character" className="w-8 h-8 text-neutral-600" />}
                                </div>
                                <p className="text-xs font-semibold truncate">{item.name}</p>
                            </button>
                        ))}
                        {activeTab === 'scenes' && project.backgrounds.map(item => (
                            <button key={item.id} onClick={() => setSelectedAsset({type: 'scene', id: item.id})} className={`relative aspect-square rounded-lg overflow-hidden group transition-all ring-2 ${selectedAsset?.id === item.id ? 'ring-yellow-400' : 'ring-transparent hover:ring-neutral-700'}`}>
                                <img src={item.dataUrl} className="w-full h-full object-cover" />
                                <div className="absolute inset-x-0 bottom-0 bg-black/70 p-1 text-center"><p className="text-xs text-white truncate">{item.name}</p></div>
                            </button>
                        ))}
                        {activeTab === 'props' && project.props.map(item => (
                             <button key={item.id} onClick={() => setSelectedAsset({type: 'prop', id: item.id})} className={`relative aspect-square rounded-lg overflow-hidden group transition-all ring-2 ${selectedAsset?.id === item.id ? 'ring-yellow-400' : 'ring-transparent hover:ring-neutral-700'}`}>
                                <img src={item.dataUrl} className="w-full h-full object-contain" />
                                <div className="absolute inset-x-0 bottom-0 bg-black/70 p-1 text-center"><p className="text-xs text-white truncate">{item.name}</p></div>
                            </button>
                        ))}
                        {activeTab === 'style' && project.styleArchetypes.map(item => (
                             <button key={item.id} onClick={() => setSelectedAsset({type: 'style', id: item.id})} className={`p-2 rounded-lg text-center transition-colors ${selectedAsset?.id === item.id ? 'bg-neutral-700' : 'bg-neutral-900 hover:bg-neutral-800'}`}>
                                <div className="aspect-square bg-black/20 rounded-md flex items-center justify-center mb-2">
                                    {item.references[0] ? <img src={item.references[0].dataUrl} className="w-full h-full object-cover" /> : <Icon name="palette" className="w-8 h-8 text-neutral-600" />}
                                </div>
                                <p className="text-xs font-semibold truncate">{item.name}</p>
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Right Panel: Asset Details */}
            <div className="flex-1 p-6 overflow-y-auto">
                {!selectedItemDetails && (
                    <div className="h-full flex flex-col items-center justify-center text-neutral-600">
                        <Icon name="select" className="w-16 h-16 mb-4" />
                        <h3 className="text-xl font-semibold text-neutral-400">Select an item</h3>
                        <p className="mt-1">Select an item from the left panel to see its details.</p>
                    </div>
                )}

                {selectedItemDetails && (selectedAsset?.type === 'character' || selectedAsset?.type === 'style') && (
                    <div className="space-y-6">
                        <h2 className="text-2xl font-bold">{selectedItemDetails.name}</h2>
                        <div>
                            <h3 className="text-lg font-semibold mb-3">Reference Images</h3>
                            <DropZone onFilesDrop={(files) => handleFileUpload(files, selectedAsset.type === 'character' ? 'character_ref' : 'style_ref')}>
                                <div className="p-4 border-2 border-dashed border-neutral-700 rounded-lg text-center cursor-pointer hover:border-yellow-400">
                                    <Icon name="upload" className="w-8 h-8 mx-auto text-neutral-500 mb-1"/>
                                    <p className="text-xs text-neutral-400">Drag & drop or click to upload more references</p>
                                    <input type="file" multiple accept="image/*" className="hidden" onChange={e => e.target.files && handleFileUpload(e.target.files, selectedAsset.type === 'character' ? 'character_ref' : 'style_ref')} />
                                </div>
                            </DropZone>
                             <div className="mt-4 grid grid-cols-3 gap-4">
                                {(selectedItemDetails as Character).references.map(ref => (
                                    <div key={ref.id} className="relative aspect-square bg-black/20 rounded-md overflow-hidden group">
                                        <img src={ref.dataUrl} className="w-full h-full object-contain"/>
                                        <button className="absolute top-1 right-1 p-1 rounded-full bg-black/50 text-neutral-400 opacity-0 group-hover:opacity-100 hover:bg-red-500/50 hover:text-white transition-opacity" title="Delete Reference">
                                            <Icon name="trash" className="w-4 h-4"/>
                                        </button>
                                    </div>
                                ))}
                             </div>
                        </div>
                         <div>
                            <h3 className="text-lg font-semibold mb-3">AI Model Training</h3>
                             <div className="bg-neutral-900/50 rounded-lg p-4 border border-neutral-800">
                                <p className="text-xs text-neutral-400 mb-3">Train a model for higher consistency. Requires at least 1 reference.</p>
                                <button disabled={(selectedItemDetails as Character).references.length < 1} className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-bold text-black bg-yellow-400 rounded-md hover:bg-yellow-500 disabled:bg-neutral-600 disabled:text-neutral-400">
                                    <Icon name="brain" className="w-4 h-4"/>
                                    Train Model
                                </button>
                             </div>
                         </div>
                    </div>
                )}

                 {selectedItemDetails && (selectedAsset?.type === 'scene' || selectedAsset?.type === 'prop') && (
                     <div className="space-y-4">
                        <h2 className="text-2xl font-bold">{selectedItemDetails.name}</h2>
                        <div className="aspect-square bg-black/20 rounded-lg overflow-hidden">
                            <img src={(selectedItemDetails as Asset).dataUrl} className={`w-full h-full ${selectedAsset.type === 'scene' ? 'object-cover' : 'object-contain'}`} />
                        </div>
                    </div>
                 )}

            </div>
        </div>
    );
};