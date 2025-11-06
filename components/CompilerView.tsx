import React, { useState, useMemo, DragEvent, useRef } from 'react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import { type Project, type Page, type Cover } from '../types';
import { Icon } from './Icon';

interface CompilerViewProps {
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

const fileToDataUrl = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = (event) => {
            if (event.target?.result) resolve(event.target.result as string);
            else reject(new Error('Failed to read file.'));
        };
        reader.onerror = (error) => reject(error);
        reader.readAsDataURL(file);
    });
};

export const CompilerView: React.FC<CompilerViewProps> = ({ project, onProjectUpdate, onError }) => {
    const [currentSpreadIndex, setCurrentSpreadIndex] = useState(0);
    const [selectedPageId, setSelectedPageId] = useState<string | null>(null);
    const [draggedPageId, setDraggedPageId] = useState<string | null>(null);
    const [isExporting, setIsExporting] = useState<boolean>(false);
    const exportContainerRef = useRef<HTMLDivElement>(null);

    const illustratedPages = useMemo(() => project.pages.filter(p => p.activeImageUrl), [project.pages]);
    const sequencedPages = useMemo(() => project.sequence.map(id => illustratedPages.find(p => p.id === id)).filter(Boolean) as Page[], [project.sequence, illustratedPages]);
    const unusedPages = useMemo(() => illustratedPages.filter(p => !project.sequence.includes(p.id)), [project.sequence, illustratedPages]);

    const spreads = useMemo(() => {
        const result: (Page | 'cover' | null)[][] = [[null, 'cover']];
        for (let i = 0; i < sequencedPages.length; i += 2) {
            result.push([sequencedPages[i], sequencedPages[i + 1] || null]);
        }
        return result;
    }, [sequencedPages]);

    const activeSpread = spreads[currentSpreadIndex];

    const aspectRatio = useMemo(() => {
        switch(project.bookSize) {
            case '10" x 8" Landscape': return '10 / 8';
            case '11" x 8.5" Landscape': return '11 / 8.5';
            case '8.5" x 11" Portrait': return '8.5 / 11';
            case '8.5" x 8.5" Square':
            default: return '1 / 1';
        }
    }, [project.bookSize]);

    const handleUpdateCover = (updates: Partial<Cover>) => {
        onProjectUpdate({ cover: { ...project.cover, ...updates } });
    };

    const handleCoverImageDrop = async (e: DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const file = e.dataTransfer.files?.[0];
        if (file && file.type.startsWith('image/')) {
            try {
                const dataUrl = await fileToDataUrl(file);
                handleUpdateCover({ imageUrl: dataUrl });
            } catch (error) {
                onError("Failed to load cover image.");
            }
        }
    };
    
    const handleTimelineDrop = (e: DragEvent) => {
        e.preventDefault();
        const pageId = e.dataTransfer.getData('text/plain');
        if (pageId && !project.sequence.includes(pageId)) {
            onProjectUpdate({ sequence: [...project.sequence, pageId] });
        }
        setDraggedPageId(null);
    };

    const handlePageDrop = (e: DragEvent, targetId: string) => {
        e.preventDefault();
        e.stopPropagation();
        const sourceId = draggedPageId;
        if (!sourceId || sourceId === targetId) return;

        const newSequence = [...project.sequence];
        const sourceIndex = newSequence.indexOf(sourceId);
        const targetIndex = newSequence.indexOf(targetId);

        if (sourceIndex > -1 && targetIndex > -1) {
            const [removed] = newSequence.splice(sourceIndex, 1);
            newSequence.splice(targetIndex, 0, removed);
            onProjectUpdate({ sequence: newSequence });
        }
    };
    
    const handleExportPdf = async () => {
        setIsExporting(true);
        onError('');
        
        const exportContainer = exportContainerRef.current;
        if (!exportContainer) {
            onError("Export container not found.");
            setIsExporting(false);
            return;
        }

        const [pageWidth, pageHeight] = (project.bookSize?.match(/\d+\.?\d*/g) || ['8.5', '8.5']).map(Number);
        const orientation = pageWidth > pageHeight ? 'l' : 'p';
        const pdf = new jsPDF(orientation, 'in', [pageWidth, pageHeight]);

        try {
            const spreadElements = Array.from(exportContainer.querySelectorAll('.export-spread')) as HTMLElement[];
            
            for (let i = 0; i < spreadElements.length; i++) {
                const spreadElement = spreadElements[i];
                const canvas = await html2canvas(spreadElement, { scale: 3, backgroundColor: '#000000', logging: false });
                const imgData = canvas.toDataURL('image/jpeg', 0.95);
                
                if (i > 0) pdf.addPage();
                pdf.addImage(imgData, 'JPEG', 0, 0, pdf.internal.pageSize.getWidth(), pdf.internal.pageSize.getHeight());
            }
            
            pdf.save(`${project.title.replace(/\s+/g, '-')}.pdf`);

        } catch (e) {
            console.error("PDF Export Error:", e);
            onError(e instanceof Error ? e.message : 'An unknown error occurred during PDF export.');
        } finally {
            setIsExporting(false);
        }
    };


    const PageComponent: React.FC<{ page: Page | 'cover' | null, isCover?: boolean }> = ({ page, isCover = false }) => {
        if (!page) return <div className="w-full h-full bg-slate-100" />;
        
        if (isCover || page === 'cover') {
            return (
                <div onDragOver={(e) => e.preventDefault()} onDrop={handleCoverImageDrop} className="w-full h-full p-8 flex flex-col items-center justify-center text-center relative" style={{ backgroundColor: project.cover.backgroundColor }}>
                    {project.cover.imageUrl && <img src={project.cover.imageUrl} className="absolute inset-0 w-full h-full object-cover" />}
                    <div className="relative z-10">
                        <h1 className="text-4xl font-bold" style={{ color: project.cover.textColor, fontFamily: project.cover.font }}>{project.cover.title}</h1>
                        <p className="mt-4 text-lg" style={{ color: project.cover.textColor, fontFamily: project.cover.font }}>By {project.cover.author}</p>
                    </div>
                </div>
            );
        }
        
        return <img src={page.activeImageUrl} className="w-full h-full object-cover" />;
    };

    return (
        <div className="flex w-full h-full bg-black">
             {isExporting && (
                <div className="fixed inset-0 bg-black/80 z-50 flex flex-col items-center justify-center text-white backdrop-blur-sm">
                    <LoadingSpinner className="w-12 h-12 text-yellow-400 mb-4" />
                    <h2 className="text-2xl font-bold">Compiling Your Book...</h2>
                    <p className="text-neutral-300 mt-2">This may take a moment.</p>
                </div>
            )}
             <div ref={exportContainerRef} className="absolute -left-[9999px] top-0 w-[1200px]">
                {spreads.map((spread, index) => (
                    <div key={`export-${index}`} className="export-spread flex w-[1200px]" style={{ aspectRatio: `calc(2 * ${aspectRatio})` }}>
                         <div className="w-1/2 h-full"><PageComponent page={spread[0]} isCover={index === 0 && spread[1] === 'cover'} /></div>
                         <div className="w-1/2 h-full"><PageComponent page={spread[1]} isCover={index === 0} /></div>
                    </div>
                ))}
            </div>
            {/* Center Panel: Book Preview */}
            <div className="flex-1 flex flex-col p-6 items-center justify-center">
                <div className="w-full h-full max-w-7xl flex flex-col items-center justify-center relative">
                    <div className="flex justify-center items-start shadow-2xl" style={{ aspectRatio: `calc(2 * ${aspectRatio})`, width: '100%' }}>
                        <div className="flex-1 bg-neutral-800 shadow-inner overflow-hidden"><PageComponent page={activeSpread[0]} isCover={currentSpreadIndex === 0 && activeSpread[1] === 'cover'} /></div>
                        <div className="flex-1 bg-neutral-800 shadow-inner overflow-hidden"><PageComponent page={activeSpread[1]} isCover={currentSpreadIndex === 0} /></div>
                    </div>
                    <div className="absolute top-1/2 -translate-y-1/2 flex justify-between w-[calc(100%+4rem)]">
                        <button onClick={() => setCurrentSpreadIndex(i => Math.max(0, i - 1))} disabled={currentSpreadIndex === 0} className="p-2 rounded-full bg-black/50 text-white hover:bg-yellow-500 hover:text-black disabled:opacity-20 transition-all"><Icon name="chevron-double-left" /></button>
                        <button onClick={() => setCurrentSpreadIndex(i => Math.min(spreads.length - 1, i + 1))} disabled={currentSpreadIndex === spreads.length - 1} className="p-2 rounded-full bg-black/50 text-white hover:bg-yellow-500 hover:text-black disabled:opacity-20 transition-all"><Icon name="chevron-double-right" /></button>
                    </div>
                     <p className="mt-2 text-sm text-neutral-400">Page Spread {currentSpreadIndex + 1} of {spreads.length}</p>
                </div>
            </div>

            {/* Right Sidebar: Controls */}
            <div className="w-80 bg-neutral-900 flex-shrink-0 flex flex-col border-l border-neutral-800">
                <header className="flex-shrink-0 p-4 bg-neutral-950/50 flex items-center justify-between z-10 border-b border-neutral-800">
                    <h3 className="text-lg font-bold flex items-center gap-3">
                         <Icon name="settings" className="w-5 h-5" />
                        Controls
                    </h3>
                    <button onClick={handleExportPdf} disabled={isExporting} className="flex items-center gap-2 px-3 py-1.5 text-sm font-semibold bg-emerald-600 text-white rounded-md hover:bg-emerald-500 disabled:opacity-50">
                        {isExporting ? <LoadingSpinner className="w-4 h-4"/> : <Icon name="download" className="w-4 h-4" />}
                        Export PDF
                    </button>
                </header>
                <div className="flex-grow p-4 overflow-y-auto">
                    {!selectedPageId ? (
                        <div className="space-y-4">
                            <h4 className="font-semibold text-neutral-200">Cover Design</h4>
                            <div><label className="text-xs text-neutral-400">Title</label><input type="text" value={project.cover.title} onChange={e => handleUpdateCover({ title: e.target.value })} className="w-full p-1 bg-neutral-800 rounded-md text-sm mt-1"/></div>
                            <div><label className="text-xs text-neutral-400">Author</label><input type="text" value={project.cover.author} onChange={e => handleUpdateCover({ author: e.target.value })} className="w-full p-1 bg-neutral-800 rounded-md text-sm mt-1"/></div>
                            <div><label className="text-xs text-neutral-400">Font</label><select value={project.cover.font} onChange={e => handleUpdateCover({ font: e.target.value })} className="w-full p-1 bg-neutral-800 rounded-md text-sm mt-1"><option value="serif">Serif</option><option value="sans-serif">Sans-Serif</option><option value="monospace">Monospace</option><option value="cursive">Cursive</option></select></div>
                            <div className="flex gap-2">
                                <div className="flex-1"><label className="text-xs text-neutral-400">Text Color</label><input type="color" value={project.cover.textColor} onChange={e => handleUpdateCover({ textColor: e.target.value })} className="w-full p-0 h-8 bg-neutral-800 rounded-md text-sm mt-1"/></div>
                                <div className="flex-1"><label className="text-xs text-neutral-400">BG Color</label><input type="color" value={project.cover.backgroundColor} onChange={e => handleUpdateCover({ backgroundColor: e.target.value })} className="w-full p-0 h-8 bg-neutral-800 rounded-md text-sm mt-1"/></div>
                            </div>
                            <p className="text-xs text-neutral-500 pt-2 border-t border-neutral-800">Drag & drop an image onto the cover to set a background illustration.</p>
                        </div>
                    ) : (
                        <div>
                            <button onClick={() => setSelectedPageId(null)} className="text-xs text-neutral-400 hover:text-yellow-400 mb-2">← Back to Cover Design</button>
                            <h4 className="font-semibold text-neutral-200">Page Info</h4>
                            <div className="mt-2 p-3 bg-neutral-800/50 rounded-lg">
                                <p className="text-sm font-bold">Page {project.pages.find(p=>p.id === selectedPageId)?.pageNumber}</p>
                                <p className="text-xs text-neutral-400 mt-2 whitespace-pre-wrap">{project.pages.find(p=>p.id === selectedPageId)?.text}</p>
                            </div>
                        </div>
                    )}
                </div>
            </div>
            
            {/* Bottom Panel: Sequencing */}
            <div className="absolute bottom-0 left-0 right-0 h-48 bg-neutral-950/80 backdrop-blur-sm border-t border-neutral-800 flex">
                <div className="w-64 border-r border-neutral-800 flex flex-col">
                    <h4 className="p-2 text-xs font-semibold text-neutral-400 border-b border-neutral-800">Unused Illustrations</h4>
                    <div className="flex-grow overflow-y-auto p-2 space-y-1">
                        {unusedPages.map(p => (
                            <div key={p.id} draggable onDragStart={() => setDraggedPageId(p.id)} className="p-1 rounded-md hover:bg-neutral-800 cursor-grab flex items-center gap-2">
                                <img src={p.activeImageUrl} className="w-8 h-8 object-cover bg-black/20 rounded-sm flex-shrink-0" />
                                <span className="text-xs text-neutral-300">Page {p.pageNumber}</span>
                            </div>
                        ))}
                    </div>
                </div>
                <div className="flex-1 flex flex-col">
                    <h4 className="p-2 text-xs font-semibold text-neutral-400 border-b border-neutral-800">Book Timeline (Drag to sequence)</h4>
                    <div onDragOver={e => e.preventDefault()} onDrop={handleTimelineDrop} className="flex-grow overflow-x-auto p-2 flex items-center gap-2">
                        {sequencedPages.map(p => (
                            <div
                                key={p.id}
                                onClick={() => setSelectedPageId(p.id)}
                                draggable
                                onDragStart={() => setDraggedPageId(p.id)}
                                onDragOver={e => e.preventDefault()}
                                onDrop={(e) => handlePageDrop(e, p.id)}
                                className={`relative flex-shrink-0 w-24 h-full p-1 rounded-md cursor-pointer group transition-colors ${selectedPageId === p.id ? 'bg-yellow-400/20' : 'hover:bg-neutral-800'}`}
                            >
                                <img src={p.activeImageUrl} className="w-full h-full object-cover bg-black/20 rounded-sm" />
                                <div className="absolute inset-0 bg-black/50 flex items-end justify-start p-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <span className="text-white text-xs font-bold bg-black/50 px-1 rounded">P. {p.pageNumber}</span>
                                </div>
                                <button
                                    onClick={(e) => { e.stopPropagation(); onProjectUpdate({ sequence: project.sequence.filter(id => id !== p.id) }) }}
                                    className="absolute top-1 right-1 p-0.5 rounded-full bg-black/50 text-neutral-400 opacity-0 group-hover:opacity-100 hover:bg-red-500/50 hover:text-white"
                                >
                                    <Icon name="trash" className="w-3 h-3"/>
                                </button>
                            </div>
                        ))}
                        <div className="h-full flex-grow text-center flex items-center justify-center text-xs text-neutral-600 border-2 border-dashed border-neutral-800 rounded-md min-w-24">
                            Drop pages here
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};