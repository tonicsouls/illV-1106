import React, { useState } from 'react';
import { type Project, type Page } from '../types';
import { Icon } from './Icon';

const NewProjectWizard: React.FC<{
    onClose: () => void;
    onCreate: (title: string, bookSize: string, pages: Page[]) => void;
    tool: 'storybook' | 'video';
}> = ({ onClose, onCreate, tool }) => {
    const [title, setTitle] = useState('');
    const [bookSize, setBookSize] = useState("10\" x 8\" Landscape");
    const [script, setScript] = useState('');

    const parseScript = (scriptText: string): Page[] => {
        if (!scriptText.trim()) {
            return [{
                id: `page-1`,
                pageNumber: 1,
                text: 'This is the first page of your story.',
                promptSuggestion: 'A beautiful illustration for the first page.',
                layout: 'image-only',
                imageUrls: [],
            }];
        }

        const pageBlocks = scriptText.split(/---\s*\n/);
        return pageBlocks.map((block, index) => {
            const lines = block.trim().split('\n');
            const text = lines.join('\n').trim();
            return {
                id: `page-${index + 1}`,
                pageNumber: index + 1,
                text: text,
                promptSuggestion: `An illustration for: ${text.slice(0, 50)}...`,
                layout: 'image-only',
                imageUrls: [],
            };
        });
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!title.trim()) return;
        const pages = tool === 'storybook' ? parseScript(script) : [];
        onCreate(title, bookSize, pages);
    };

    return (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
            <div className="bg-neutral-900 w-full max-w-2xl rounded-lg shadow-2xl border border-neutral-800 flex flex-col">
                <header className="p-4 border-b border-neutral-800 flex justify-between items-center">
                    <h2 className="text-xl font-bold flex items-center gap-3">
                        <Icon name="folder-plus" className="w-6 h-6 text-yellow-400" />
                        Create New {tool === 'storybook' ? 'Storybook' : 'Animation'} Project
                    </h2>
                    <button onClick={onClose} className="p-1 rounded-full hover:bg-neutral-700">&times;</button>
                </header>
                <form onSubmit={handleSubmit}>
                    <div className="p-6 space-y-6">
                        <div>
                            <label htmlFor="project-title" className="block text-sm font-medium text-neutral-300 mb-2">1. Project Title</label>
                            <input
                                id="project-title"
                                type="text"
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder={tool === 'storybook' ? "e.g., The Little Astronaut" : "e.g., Short Film Teaser"}
                                required
                                className="w-full bg-neutral-800 border border-neutral-700 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                            />
                        </div>
                        {tool === 'storybook' && (
                            <>
                                <div>
                                    <label htmlFor="book-size" className="block text-sm font-medium text-neutral-300 mb-2">2. Book Size (Amazon KDP Formats)</label>
                                    <select
                                        id="book-size"
                                        value={bookSize}
                                        onChange={(e) => setBookSize(e.target.value)}
                                        className="w-full bg-neutral-800 border border-neutral-700 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-yellow-500"
                                    >
                                        <option>10" x 8" Landscape</option>
                                        <option>8.5" x 8.5" Square</option>
                                        <option>8.5" x 11" Portrait</option>
                                        <option>11" x 8.5" Landscape</option>
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="story-script" className="block text-sm font-medium text-neutral-300 mb-2">3. Story Script (Optional)</label>
                                    <textarea
                                        id="story-script"
                                        value={script}
                                        onChange={e => setScript(e.target.value)}
                                        rows={8}
                                        placeholder="Paste your story text here..."
                                        className="w-full bg-neutral-800 border border-neutral-700 rounded-md px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-yellow-500 font-mono text-sm"
                                    />
                                    <div className="text-xs text-neutral-500 mt-2 p-2 bg-black/20 rounded">
                                        <b>Formatting:</b> To separate pages, add a line with only three dashes `---`. Each section will become a new page in the story guide. If left blank, a single starter page will be created.
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                    <footer className="p-4 border-t border-neutral-800 bg-neutral-950/50 flex justify-end gap-3 rounded-b-lg">
                        <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-white bg-neutral-700 rounded-md hover:bg-neutral-600 transition-colors">Cancel</button>
                        <button type="submit" className="px-6 py-2 bg-yellow-400 text-black font-bold rounded-md hover:bg-yellow-500 transition-colors disabled:bg-neutral-600 disabled:cursor-not-allowed" disabled={!title.trim()}>Create Project</button>
                    </footer>
                </form>
            </div>
        </div>
    );
};


interface WelcomeScreenProps {
    projects: Project[];
    onSelectProject: (projectId: string) => void;
    onCreateProject: (title: string, bookSize: string, pages: Page[]) => void;
    activeTool: 'storybook' | 'video';
}

export const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ projects, onSelectProject, onCreateProject, activeTool }) => {
    const [showWizard, setShowWizard] = useState(false);
    
    const toolName = activeTool === 'storybook' ? 'Storybook Illustrator' : 'Illustration Animator';
    const iconName = activeTool === 'storybook' ? 'book' : 'film';
    
    const relevantProjects = projects.filter(p => p.type === activeTool);

    return (
        <div className="h-screen w-screen bg-black flex flex-col items-center justify-center font-sans p-8">
            {showWizard && <NewProjectWizard onClose={() => setShowWizard(false)} onCreate={onCreateProject} tool={activeTool} />}
            <div className="text-center">
                 <Icon name={iconName} className="w-16 h-16 text-yellow-400 mx-auto mb-4"/>
                 <h1 className="text-4xl font-bold text-neutral-100">AI {toolName}</h1>
                 <p className="text-neutral-400 mt-2 max-w-md">
                    Select a project to continue, or start a new creation.
                 </p>
            </div>
            <div className="w-full max-w-4xl mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {relevantProjects.map(project => (
                    <button 
                        key={project.id} 
                        onClick={() => onSelectProject(project.id)}
                        className="bg-neutral-900 p-6 rounded-lg border border-neutral-800 text-left flex flex-col items-start gap-4 hover:border-yellow-500 hover:bg-neutral-800/50 transition-all group"
                    >
                       <div className="bg-yellow-400/10 p-3 rounded-lg">
                         <Icon name={iconName === 'book' ? 'book-open' : 'film'} className="w-8 h-8 text-yellow-400" />
                       </div>
                       <div className="flex-1">
                          <h3 className="text-lg font-semibold text-neutral-100 group-hover:text-yellow-400">{project.title}</h3>
                          <p className="text-sm text-neutral-400 mt-1">{project.pages?.length ?? project.animationTimeline?.length ?? 0} {project.type === 'storybook' ? 'pages' : 'shots'}</p>
                       </div>
                       {project.bookSize && <p className="text-xs text-neutral-500 bg-neutral-800 px-2 py-1 rounded-full">{project.bookSize}</p>}
                    </button>
                ))}
                <button 
                    onClick={() => setShowWizard(true)}
                    className="p-6 rounded-lg border-2 border-dashed border-neutral-700 text-neutral-500 flex flex-col items-center justify-center gap-3 hover:border-yellow-500 hover:text-yellow-400 transition-colors"
                >
                    <Icon name="folder-plus" className="w-10 h-10" />
                    <span className="font-semibold">Create New Project</span>
                </button>
            </div>
        </div>
    );
};