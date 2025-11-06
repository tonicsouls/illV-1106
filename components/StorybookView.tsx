import React from 'react';
import { type Page } from '../types';
import { Icon } from './Icon';

interface StorybookViewProps {
  pages: Page[];
  onClose: () => void;
  bookSize: string | null;
}

const PageContent: React.FC<{ page: Page, isRightPage?: boolean }> = ({ page, isRightPage = false }) => {
    const textBlock = (
        <div className={`p-6 text-slate-800 flex items-center justify-center ${page.layout === 'text-right' ? 'w-1/3' : 'h-1/3'}`}>
            <p style={{ fontFamily: "'Georgia', serif" }} className="text-base whitespace-pre-wrap leading-relaxed">{page.text}</p>
        </div>
    );

    const imageBlock = (
      <div className={`${page.layout === 'text-right' ? 'w-2/3' : 'w-full'} ${page.layout === 'text-below' ? 'h-2/3' : 'h-full'}`}>
        {page.activeImageUrl && <img src={page.activeImageUrl} alt={`Page content`} className="w-full h-full object-cover" />}
      </div>
    );

    let flexDirection: 'row' | 'row-reverse' | 'column' = 'row';
    if (page.layout === 'text-below') flexDirection = 'column';
    if (page.layout === 'text-right' && isRightPage) flexDirection = 'row-reverse';

    return (
        <div className="w-full h-full bg-white flex" style={{ flexDirection }}>
            {page.layout === 'image-only' && imageBlock}
            {page.layout === 'text-below' && <>{imageBlock}{textBlock}</>}
            {page.layout === 'text-right' && <>{isRightPage ? <>{textBlock}{imageBlock}</> : <>{imageBlock}{textBlock}</>}</>}
        </div>
    );
};

export const StorybookView: React.FC<StorybookViewProps> = ({ pages, onClose, bookSize }) => {
  const getAspectRatio = () => {
    switch(bookSize) {
        case '10" x 8" Landscape': return '10 / 8';
        case '8.5" x 11" Portrait': return '8.5 / 11';
        case '11" x 8.5" Landscape': return '11 / 8.5';
        case '8.5" x 8.5" Square':
        default:
            return '1 / 1';
    }
  }

  const handleDownload = (imageUrl: string, pageNumber: number) => {
    const link = document.createElement('a');
    link.href = imageUrl;
    const mimeType = imageUrl.match(/data:(image\/\w+);/);
    const extension = mimeType ? mimeType[1].split('/')[1] : 'png';
    link.download = `Gabriel-Page-${String(pageNumber).padStart(2, '0')}.${extension}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const illustratedPages = pages.filter(p => p.activeImageUrl);
  const pageSpreads: (Page | null)[][] = [];
  if (illustratedPages.length > 0) {
      pageSpreads.push([null, illustratedPages[0]]); // Cover spread
      for (let i = 1; i < illustratedPages.length; i += 2) {
          pageSpreads.push([illustratedPages[i], illustratedPages[i + 1] || null]);
      }
  }
  

  return (
    <div className="fixed inset-0 bg-black z-50 flex flex-col font-sans">
      <header className="flex-shrink-0 p-4 bg-neutral-950/80 backdrop-blur-sm flex items-center justify-between z-10 border-b border-neutral-800">
        <h2 className="text-xl font-bold">Storybook Preview</h2>
        <button 
          onClick={onClose}
          className="px-4 py-2 text-sm font-medium text-white bg-neutral-700 rounded-md hover:bg-neutral-600 transition-colors"
        >
          Back to Editor
        </button>
      </header>
      <div className="flex-1 overflow-y-auto p-8" id="storybook-content">
        <div className="max-w-7xl mx-auto space-y-8">
          {pageSpreads.map((spread, index) => (
            <div key={index} className="flex justify-center items-start gap-2 p-4 bg-black/20 rounded-lg shadow-2xl storybook-spread">
              {/* Left Page */}
              <div className="relative group flex-1 bg-neutral-800 rounded-md shadow-inner overflow-hidden flex items-center justify-center" style={{ aspectRatio: getAspectRatio() }}>
                {spread[0] ? (
                  <>
                    <PageContent page={spread[0]} />
                    <button
                        onClick={() => handleDownload(spread[0]!.activeImageUrl!, spread[0]!.pageNumber)}
                        className="absolute bottom-2 right-2 z-10 flex items-center gap-2 px-3 py-1.5 text-xs font-semibold bg-black/60 text-white rounded-full backdrop-blur-sm opacity-0 group-hover:opacity-100 hover:bg-yellow-500 hover:text-black transition-all"
                        title={`Download Page ${spread[0].pageNumber}`}
                      >
                        <Icon name="download" className="w-4 h-4" />
                        <span>Download</span>
                    </button>
                  </>
                ) : (
                  <div className="w-full h-full bg-slate-100"></div> // Blank page for cover left
                )}
              </div>
              {/* Right Page */}
              <div className="relative group flex-1 bg-neutral-800 rounded-md shadow-inner overflow-hidden flex items-center justify-center" style={{ aspectRatio: getAspectRatio() }}>
                 {spread[1] ? (
                  <>
                    <PageContent page={spread[1]} isRightPage={true}/>
                     <button
                        onClick={() => handleDownload(spread[1]!.activeImageUrl!, spread[1]!.pageNumber)}
                        className="absolute bottom-2 right-2 z-10 flex items-center gap-2 px-3 py-1.5 text-xs font-semibold bg-black/60 text-white rounded-full backdrop-blur-sm opacity-0 group-hover:opacity-100 hover:bg-yellow-500 hover:text-black transition-all"
                        title={`Download Page ${spread[1].pageNumber}`}
                      >
                        <Icon name="download" className="w-4 h-4" />
                        <span>Download</span>
                    </button>
                  </>
                ) : (
                  <div className="w-full h-full bg-slate-100"></div> // Blank page for end right
                )}
              </div>
            </div>
          ))}
           {illustratedPages.length === 0 && (
            <div className="text-center py-20">
                <Icon name="book-open" className="w-16 h-16 mx-auto text-neutral-500 mb-4" />
                <h3 className="text-xl font-semibold text-neutral-300">Your Storybook is Empty</h3>
                <p className="text-neutral-400 mt-2">Generate some pages in the editor to see your story here.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};