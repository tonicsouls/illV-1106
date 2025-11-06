import React from 'react';
import { Icon } from './Icon';

interface ToolSelectionScreenProps {
  onSelectTool: (tool: 'storybook' | 'video') => void;
}

export const ToolSelectionScreen: React.FC<ToolSelectionScreenProps> = ({ onSelectTool }) => {
  return (
    <div className="h-screen w-screen bg-black flex flex-col items-center justify-center font-sans p-8">
      <div className="text-center">
        <Icon name="sparkles" className="w-16 h-16 text-yellow-400 mx-auto mb-4" />
        <h1 className="text-4xl font-bold text-neutral-100">Welcome to the Creator Suite</h1>
        <p className="text-neutral-400 mt-2 max-w-md">
          Choose your creative tool to begin.
        </p>
      </div>
      <div className="w-full max-w-2xl mt-12 grid grid-cols-1 md:grid-cols-2 gap-8">
        <button
          onClick={() => onSelectTool('storybook')}
          className="bg-neutral-900 p-8 rounded-lg border border-neutral-800 text-left flex flex-col items-center gap-6 hover:border-yellow-500 hover:bg-neutral-800/50 transition-all group"
        >
          <div className="bg-yellow-400/10 p-4 rounded-lg">
            <Icon name="book-open" className="w-12 h-12 text-yellow-400" />
          </div>
          <div className="text-center">
            <h3 className="text-xl font-semibold text-neutral-100 group-hover:text-yellow-400">
              Storybook Illustrator
            </h3>
            <p className="text-sm text-neutral-400 mt-2">
              Create beautifully illustrated children's books with consistent characters and styles.
            </p>
          </div>
        </button>
        <button
          onClick={() => onSelectTool('video')}
          className="bg-neutral-900 p-8 rounded-lg border border-neutral-800 text-left flex flex-col items-center gap-6 hover:border-yellow-500 hover:bg-neutral-800/50 transition-all group"
        >
          <div className="bg-yellow-400/10 p-4 rounded-lg">
            <Icon name="film" className="w-12 h-12 text-yellow-400" />
          </div>
          <div className="text-center">
            <h3 className="text-xl font-semibold text-neutral-100 group-hover:text-yellow-400">
              Illustration Animator
            </h3>
            <p className="text-sm text-neutral-400 mt-2">
              Bring your stories to life by generating stunning, long-form videos from text prompts.
            </p>
          </div>
        </button>
      </div>
    </div>
  );
};
