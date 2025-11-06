import React, { useState } from 'react';
import { type Project, type Page } from '../types';
import { Icon } from './Icon';
import { IllustrationWizard } from './IllustrationWizard';

type ViewMode = 'comfortable' | 'compact';

interface EditorViewProps {
    project: Project;
    onProjectUpdate: (updates: Partial<Project>) => void;
    onError: (message: string) => void;
    isWalkthroughActive: boolean;
}

const PageCard: React.FC<{ page: Page; onIllustrate: () => void; viewMode: ViewMode }> = ({ page, onIllustrate, viewMode }) => {
    if (viewMode === 'compact') {
        return (
            <div className="bg-neutral-900 border border-neutral-800 rounded-lg flex flex-col transition-shadow hover:shadow-xl hover:border-neutral-700 aspect-[4/3]">
                 <div className="relative flex-grow bg-black/20 border-2 border-dashed border-neutral-700 rounded-md flex items-center justify-center group">
                    {page.activeImageUrl ? (
                        <img src={page.activeImageUrl} alt={`Illustration for page ${page.pageNumber}`} className="w-full h-full object-cover" />
                    ) : (
                        <Icon name="scene" className="w-10 h-10 text-neutral-600" />
                    )}
                    <div className="absolute inset-0 bg-black/70 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center p-2">
                        <p className="text-sm font-bold text-white">Page {page.pageNumber}</p>
                        <button 
                            onClick={onIllustrate}
                            className="mt-2 flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-bold text-black bg-yellow-400 rounded-md hover:bg-yellow-500"
                        >
                            Illustrate
                        </button>
                    </div>
                </div>
            </div>
        );
    }
    
    return (
        <div className="bg-neutral-900 border border-neutral-800 rounded-lg flex flex-col transition-shadow hover:shadow-xl hover:border-neutral-700">
            <div className="p-3 border-b border-neutral-800">
                <h4 className="font-bold text-sm text-neutral-200">Page {page.pageNumber}</h4>
            </div>
            <div className="flex-grow p-3 flex flex-col md:flex-row gap-4">
                <div className="md:w-1/3 flex-shrink-0">
                    <div className="aspect-[4/3] w-full bg-black/20 border-2 border-dashed border-neutral-700 rounded-md flex items-center justify-center">
                        {page.activeImageUrl ? (
                            <img src={page.activeImageUrl} alt={`Illustration for page ${page.pageNumber}`} className="w-full h-full object-cover" />
                        ) : (
                            <Icon name="scene" className="w-10 h-10 text-neutral-600" />
                        )}
                    </div>
                </div>
                <div className="flex-1">
                    <p className="text-sm text-neutral-400 leading-relaxed line-clamp-6">{page.text}</p>
                </div>
            </div>
            <div className="p-3 border-t border-neutral-800 mt-auto">
                <button 
                    onClick={onIllustrate}
                    className="w-full flex items-center justify-center gap-2 px-4 py-2 text-sm font-bold text-black bg-yellow-400 rounded-md hover:bg-yellow-500 transition-colors"
                >
                    <Icon name="sparkles" className="w-4 h-4" />
                    Illustrate Page
                </button>
            </div>
        </div>
    );
};

export const EditorView: React.FC<EditorViewProps> = ({ project, onProjectUpdate, onError, isWalkthroughActive }) => {
    const [illustratingPageId, setIllustratingPageId] = useState<string | null>(null);
    const [viewMode, setViewMode] = useState<ViewMode>('comfortable');

    const handleIllustrateClick = (pageId: string) => {
        setIllustratingPageId(pageId);
    };

    const handleWizardClose = () => {
        setIllustratingPageId(null);
    };
    
    const illustratingPage = project.pages.find(p => p.id === illustratingPageId);

    return (
        <div className="flex-1 flex flex-col bg-black text-white overflow-hidden">
            {illustratingPage && (
                <IllustrationWizard
                    project={project}
                    page={illustratingPage}
                    onClose={handleWizardClose}
                    onProjectUpdate={onProjectUpdate}
                    onError={onError}
                />
            )}
            <header className="flex-shrink-0 p-4 border-b border-neutral-800 bg-neutral-950/50 flex items-center justify-between z-10">
                <div className="flex items-center gap-3">
                    <Icon name="layout-template" className="w-6 h-6 text-yellow-400" />
                    <h1 className="text-xl font-bold text-neutral-200">
                        {project.title} - Storyboard
                    </h1>
                </div>
                <div className="flex items-center gap-2">
                    <div className="text-sm font-medium text-neutral-400 bg-neutral-800/50 px-3 py-1 rounded-md">
                        {project.pages.length} Pages
                    </div>
                    <div className="p-1 bg-neutral-800/50 rounded-md flex items-center">
                        <button 
                            onClick={() => setViewMode('comfortable')}
                            className={`px-2 py-0.5 text-xs rounded ${viewMode === 'comfortable' ? 'bg-yellow-400 text-black' : 'text-neutral-400 hover:bg-neutral-700'}`}
                        >
                            Comfortable
                        </button>
                         <button 
                            onClick={() => setViewMode('compact')}
                            className={`px-2 py-0.5 text-xs rounded ${viewMode === 'compact' ? 'bg-yellow-400 text-black' : 'text-neutral-400 hover:bg-neutral-700'}`}
                        >
                            Compact
                        </button>
                    </div>
                </div>
            </header>

            <main className="flex-1 overflow-y-auto p-6">
                <div className={`grid gap-6 ${viewMode === 'comfortable' ? 'grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3' : 'grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6'}`}>
                    {project.pages.map(page => (
                        <PageCard 
                            key={page.id} 
                            page={page} 
                            onIllustrate={() => handleIllustrateClick(page.id)} 
                            viewMode={viewMode}
                        />
                    ))}
                </div>
            </main>
        </div>
    );
};
