import React from 'react';
import { type Page } from '../types';
import { Icon } from './Icon';

interface StoryGuidePanelProps {
  pages: Page[];
  onPageSelect: (page: Page | null) => void;
  activePageId?: string | null;
}

export const StoryGuidePanel: React.FC<StoryGuidePanelProps> = ({ pages, onPageSelect, activePageId }) => {
  return (
    <div className="w-80 bg-neutral-900 flex flex-col h-full border-l border-neutral-800">
      <div className="p-4 border-b border-neutral-800">
        <h3 className="text-lg font-semibold flex items-center gap-2">
            <Icon name="list" className="w-5 h-5"/>
            Story Guide
        </h3>
        <p className="text-xs text-neutral-400 mt-1">Select a page to illustrate.</p>
      </div>
      
      <div className="flex-grow p-4 space-y-3 overflow-y-auto">
        {pages.map((page) => (
          <div
            key={page.id}
            onClick={() => onPageSelect(page)}
            className={`p-2 rounded-md cursor-pointer transition-all group flex items-start gap-3 ${activePageId === page.id ? 'bg-yellow-400/10' : 'hover:bg-neutral-800'}`}
          >
            <span className={`font-mono text-sm pt-0.5 ${activePageId === page.id ? 'text-yellow-400' : 'text-neutral-400'}`}>{page.pageNumber.toString().padStart(2, '0')}.</span>
            <div className="flex-1">
                <div className="relative aspect-[4/3] rounded-md overflow-hidden bg-black border border-neutral-800 flex items-center justify-center">
                    {page.activeImageUrl ? (
                        <img src={page.activeImageUrl} alt={`Page ${page.pageNumber}`} className="object-cover w-full h-full" />
                    ) : (
                        <Icon name="scene" className="w-8 h-8 text-neutral-700"/>
                    )}
                    {page.imageUrls.length > 1 && (
                      <div className="absolute bottom-1 right-1 bg-black/70 text-yellow-300 text-xs font-bold px-1.5 py-0.5 rounded-full">
                        {page.imageUrls.length} Versions
                      </div>
                    )}
                </div>
                <p className="text-xs text-neutral-400 mt-1.5 line-clamp-2 leading-snug">{page.text}</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};