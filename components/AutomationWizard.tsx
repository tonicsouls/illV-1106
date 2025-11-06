import React, { useState, useMemo } from 'react';
import { type Project, type Page, type AutomationPageSetup, type StyleSource, type Asset, type Folder } from '../types';
import { Icon } from './Icon';

interface AutomationWizardProps {
    project: Project;
    onClose: () => void;
    onStartAutomation: (
        setup: AutomationPageSetup[],
        primaryStyleSource: { type: StyleSource, asset: Asset },
        includeText: boolean,
    ) => void;
}

const MultiSelect: React.FC<{
    options: { id: string, name: string, folderId: string | null }[];
    folders: Folder[];
    selected: string[];
    onChange: (selected: string[]) => void;
    placeholder: string;
}> = ({ options, folders, selected, onChange, placeholder }) => {
    const [isOpen, setIsOpen] = useState(false);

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
        <div className="relative w-full">
            <button
                type="button"
                onClick={() => setIsOpen(!isOpen)}
                className="w-full bg-neutral-800/50 border border-neutral-700 rounded-md px-3 py-1.5 text-left text-sm text-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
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


export const AutomationWizard: React.FC<AutomationWizardProps> = ({ project, onClose, onStartAutomation }) => {
    const [setup, setSetup] = useState<AutomationPageSetup[]>(() =>
        project.automationSetup && project.automationSetup.length === project.pages.length
            ? project.automationSetup
            : project.pages.map(p => ({
                pageId: p.id,
                characterIds: [],
                backgroundIds: [],
                propIds: [],
            }))
    );
    const [includeText, setIncludeText] = useState(false);
    const [primaryStyleSourceId, setPrimaryStyleSourceId] = useState('');

    const characterOptions = useMemo(() => project.characters.map(c => ({ id: c.id, name: c.name, folderId: c.folderId })), [project.characters]);
    const backgroundOptions = useMemo(() => project.backgrounds.map(b => ({ id: b.id, name: b.name, folderId: b.folderId })), [project.backgrounds]);
    const propOptions = useMemo(() => project.props.map(p => ({ id: p.id, name: p.name, folderId: p.folderId })), [project.props]);

    const styleSourceOptions = useMemo(() => {
        const charSources = project.characters.filter(c => c.references.length > 0).map(c => ({ id: `character-${c.id}`, name: `Character: ${c.name}` }));
        const bgSources = project.backgrounds.map(b => ({ id: `background-${b.id}`, name: `Scene: ${b.name}` }));
        const archSources = project.styleArchetypes.filter(a => a.references.length > 0).map(a => ({ id: `archetype-${a.id}`, name: `Archetype: ${a.name}` }));
        return [...charSources, ...bgSources, ...archSources];
    }, [project.characters, project.backgrounds, project.styleArchetypes]);

    const updatePageSetup = (pageId: string, updates: Partial<AutomationPageSetup>) => {
        setSetup(currentSetup =>
            currentSetup.map(pageSetup =>
                pageSetup.pageId === pageId ? { ...pageSetup, ...updates } : pageSetup
            )
        );
    };
    
    const handleSubmit = () => {
        if (!primaryStyleSourceId) {
            alert("Please select a primary style source to continue.");
            return;
        }

        const [type, id] = primaryStyleSourceId.split('-');
        let asset: Asset | undefined;
        if (type === 'character') asset = project.characters.find(c => c.id === id)?.references[0];
        if (type === 'background') asset = project.backgrounds.find(b => b.id === id);
        if (type === 'archetype') asset = project.styleArchetypes.find(a => a.id === id)?.references[0];

        if (!asset) {
            alert("The selected style source is invalid or missing a reference image.");
            return;
        }

        onStartAutomation(setup, { type: type as StyleSource, asset }, includeText);
    };

    return (
        <div className="fixed inset-0 bg-black/80 z-40 flex flex-col font-sans text-white backdrop-blur-sm">
            <header className="flex-shrink-0 p-4 bg-neutral-950/80 backdrop-blur-sm flex items-center justify-between z-10 border-b border-neutral-800">
                <h2 className="text-xl font-bold flex items-center gap-3">
                    <Icon name="robot" className="w-6 h-6 text-yellow-400" />
                    Automation Wizard
                </h2>
                <div className="flex items-center gap-4">
                     <button onClick={onClose} className="px-4 py-2 text-sm font-medium text-white bg-neutral-700 rounded-md hover:bg-neutral-600 transition-colors">
                        Cancel
                    </button>
                    <button onClick={handleSubmit} className="px-6 py-2 bg-yellow-400 text-black font-bold rounded-md hover:bg-yellow-500 transition-colors disabled:bg-neutral-600 disabled:cursor-not-allowed" disabled={!primaryStyleSourceId}>
                        Start Automation
                    </button>
                </div>
            </header>
            
            <div className="flex-1 flex overflow-hidden">
                {/* Main Content */}
                <div className="flex-1 overflow-y-auto p-6">
                    <div className="max-w-7xl mx-auto">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
                            <div>
                                <label htmlFor="style-source" className="block text-sm font-medium text-neutral-300 mb-2">Primary Style Source</label>
                                <select
                                    id="style-source"
                                    value={primaryStyleSourceId}
                                    onChange={(e) => setPrimaryStyleSourceId(e.target.value)}
                                    className="w-full bg-neutral-800 border border-neutral-700 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                                >
                                    <option value="" disabled>Select the main art style...</option>
                                    {styleSourceOptions.map(opt => <option key={opt.id} value={opt.id}>{opt.name}</option>)}
                                </select>
                                <p className="text-xs text-neutral-500 mt-1">This asset will define the art style for the entire book.</p>
                            </div>
                            <div className="flex items-end">
                                <label className="flex items-center gap-3 p-3 bg-neutral-900 border border-neutral-800 rounded-md cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={includeText}
                                        onChange={e => setIncludeText(e.target.checked)}
                                        className="form-checkbox h-5 w-5 rounded bg-neutral-800 border-neutral-600 text-yellow-500 focus:ring-yellow-500"
                                    />
                                    <div>
                                        <span className="font-semibold text-neutral-200">Embed Text in Illustrations</span>
                                        <p className="text-xs text-neutral-500">The AI will attempt to artistically include page text on the image.</p>
                                    </div>
                                </label>
                            </div>
                        </div>

                        <div className="space-y-4">
                            {project.pages.map((page, index) => {
                                const pageSetup = setup.find(s => s.pageId === page.id)!;
                                return (
                                <div key={page.id} className="bg-neutral-900/50 p-4 rounded-lg border border-neutral-800">
                                    <p className="text-sm font-semibold text-neutral-400 mb-2">
                                        Page {page.pageNumber}: <span className="text-neutral-300 font-normal italic">"{page.text.slice(0, 100)}..."</span>
                                    </p>
                                    <div className="grid grid-cols-3 gap-4">
                                        <div>
                                            <label className="block text-xs font-medium text-neutral-400 mb-1">Characters</label>
                                            <MultiSelect 
                                                options={characterOptions}
                                                folders={project.folders.filter(f => f.assetType === 'character')}
                                                selected={pageSetup.characterIds}
                                                onChange={(ids) => updatePageSetup(page.id, { characterIds: ids })}
                                                placeholder="Select characters..."
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-neutral-400 mb-1">Scenes / Environments</label>
                                            <MultiSelect 
                                                options={backgroundOptions}
                                                folders={project.folders.filter(f => f.assetType === 'background')}
                                                selected={pageSetup.backgroundIds}
                                                onChange={(ids) => updatePageSetup(page.id, { backgroundIds: ids })}
                                                placeholder="Select scenes..."
                                            />
                                        </div>
                                         <div>
                                            <label className="block text-xs font-medium text-neutral-400 mb-1">Props</label>
                                             <MultiSelect 
                                                options={propOptions}
                                                folders={project.folders.filter(f => f.assetType === 'prop')}
                                                selected={pageSetup.propIds}
                                                onChange={(ids) => updatePageSetup(page.id, { propIds: ids })}
                                                placeholder="Select props..."
                                            />
                                        </div>
                                    </div>
                                </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};