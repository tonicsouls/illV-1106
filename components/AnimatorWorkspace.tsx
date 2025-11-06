import React, { useState, useCallback } from 'react';
import { type Project, type Asset, type Character, type StyleArchetype } from '../types';
import { generateBackground } from '../services/geminiService';
import { AssetPanel } from './AssetPanel';
import { AnimatorView } from './AnimatorView';

interface AnimatorWorkspaceProps {
  project: Project;
  onProjectUpdate: (updates: Partial<Project>) => void;
  onError: (message: string) => void;
}

export const AnimatorWorkspace: React.FC<AnimatorWorkspaceProps> = ({ project, onProjectUpdate, onError }) => {
  const [isGeneratingBackground, setIsGeneratingBackground] = useState(false);
  const [selectedStyleArchetypeId, setSelectedStyleArchetypeId] = useState<string | null>(null);

  const handleCharacterAdd = (name: string, folderId: string | null) => {
    const newCharacter: Character = {
      id: `char-${Date.now()}`,
      name,
      references: [],
      modelStatus: 'none',
      useTrainedModel: false,
      folderId,
    };
    onProjectUpdate({ characters: [...project.characters, newCharacter] });
  };

  const handleCharacterUpdate = (characterId: string, updates: Partial<Character>) => {
    onProjectUpdate({
      characters: project.characters.map(c => c.id === characterId ? { ...c, ...updates } : c)
    });
  };

  const handleCharacterReferenceAdd = (characterId: string, asset: Asset) => {
    onProjectUpdate({
      characters: project.characters.map(c =>
        c.id === characterId ? { ...c, references: [...c.references, asset] } : c
      )
    });
  };

  const handleCharacterReferenceDelete = (characterId: string, assetId: string) => {
    onProjectUpdate({
      characters: project.characters.map(c =>
        c.id === characterId ? { ...c, references: c.references.filter(ref => ref.id !== assetId) } : c
      )
    });
  };

  const handleBackgroundsUpload = (assets: Asset[], folderId: string | null) => {
    onProjectUpdate({ backgrounds: [...project.backgrounds, ...assets.map(a => ({...a, folderId}))] });
  };

  const handleBackgroundGenerate = async (prompt: string, folderId: string | null) => {
    setIsGeneratingBackground(true);
    onError('');
    try {
        const styleChar = project.characters.find(c => c.references.length > 0);
        const styleAsset = styleChar ? styleChar.references[0] : null;

        const newBackground = await generateBackground(prompt, styleAsset, project.bookSize ?? null);
        onProjectUpdate({ backgrounds: [...project.backgrounds, {...newBackground, folderId}] });
    } catch (e: any) {
        onError(e.message);
    } finally {
        setIsGeneratingBackground(false);
    }
  };
  
  const handleStyleArchetypeAdd = (name: string, folderId: string | null) => {
    const newArchetype: StyleArchetype = {
        id: `arch-${Date.now()}`,
        name,
        references: [],
        modelStatus: 'none',
        useTrainedModel: false,
        folderId,
    };
    onProjectUpdate({ styleArchetypes: [...project.styleArchetypes, newArchetype] });
  };
  
  const handleStyleArchetypeReferenceAdd = (archetypeId: string, asset: Asset) => {
     onProjectUpdate({
      styleArchetypes: project.styleArchetypes.map(a =>
        a.id === archetypeId ? { ...a, references: [...a.references, asset] } : a
      )
    });
  };

  const handleStyleArchetypeReferenceDelete = (archetypeId: string, assetId: string) => {
     onProjectUpdate({
      styleArchetypes: project.styleArchetypes.map(a =>
        a.id === archetypeId ? { ...a, references: a.references.filter(ref => ref.id !== assetId) } : a
      )
    });
  };
  
  const handleStyleArchetypeUpdate = (archetypeId: string, updates: Partial<StyleArchetype>) => {
     onProjectUpdate({
      styleArchetypes: project.styleArchetypes.map(a => a.id === archetypeId ? { ...a, ...updates } : a)
    });
  };

  return (
    <div className="flex-1 flex overflow-hidden">
      <div className="w-[350px] flex-shrink-0 bg-neutral-950 border-r border-neutral-800">
        <AssetPanel
          project={project}
          onProjectUpdate={onProjectUpdate}
          onCharacterAdd={handleCharacterAdd}
          onCharacterDelete={(id) => onProjectUpdate({ characters: project.characters.filter(c => c.id !== id) })}
          onCharacterUpdate={handleCharacterUpdate}
          onCharacterReferenceAdd={handleCharacterReferenceAdd}
          onCharacterReferenceDelete={handleCharacterReferenceDelete}
          onTrainCharacterModel={() => {}}
          onStyleArchetypeAdd={handleStyleArchetypeAdd}
          onStyleArchetypeReferenceAdd={handleStyleArchetypeReferenceAdd}
          onStyleArchetypeReferenceDelete={handleStyleArchetypeReferenceDelete}
          onTrainStyleArchetype={() => {}}
          onStyleArchetypeUpdate={handleStyleArchetypeUpdate}
          selectedStyleArchetypeId={selectedStyleArchetypeId}
          onSelectedStyleArchetypeIdChange={setSelectedStyleArchetypeId}
          onBackgroundsUpload={handleBackgroundsUpload}
          onBackgroundGenerate={handleBackgroundGenerate}
          isGeneratingBackground={isGeneratingBackground}
          tool="video"
        />
      </div>
      <div className="flex-1 flex flex-col">
        <AnimatorView 
            project={project}
            onProjectUpdate={onProjectUpdate}
            onError={onError}
        />
      </div>
    </div>
  );
};
