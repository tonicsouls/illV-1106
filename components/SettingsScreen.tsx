import React from 'react';
import { Icon } from './Icon';
import { type Settings } from '../types';

interface SettingsScreenProps {
    settings: Settings;
    onSettingsChange: (updates: Partial<Settings>) => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({ settings, onSettingsChange }) => {
    
    const Toggle: React.FC<{enabled: boolean, onChange: (enabled: boolean) => void, children: React.ReactNode}> = ({enabled, onChange, children}) => (
         <div className="flex items-center justify-between p-4 bg-white dark:bg-neutral-800/50 rounded-lg shadow-sm border border-neutral-200 dark:border-transparent">
            <label className="font-semibold text-sm text-neutral-800 dark:text-neutral-200">{children}</label>
            <button
                onClick={() => onChange(!enabled)}
                className={`${enabled ? 'bg-yellow-400' : 'bg-neutral-400 dark:bg-neutral-600'} relative inline-flex h-6 w-11 items-center rounded-full transition-colors`}
                aria-pressed={enabled}
            >
                <span
                className={`${enabled ? 'translate-x-6' : 'translate-x-1'} inline-block h-4 w-4 transform rounded-full bg-white transition-transform`}
                />
            </button>
        </div>
    );


  return (
    <div className="flex-1 flex flex-col items-center p-8 bg-neutral-50 dark:bg-black">
      <div className="w-full max-w-3xl">
        <header className="mb-8">
            <h1 className="text-3xl font-bold text-neutral-900 dark:text-neutral-100 flex items-center gap-3">
                <Icon name="settings" className="w-8 h-8 text-yellow-400" />
                Settings
            </h1>
            <p className="text-neutral-500 dark:text-neutral-400 mt-2">Manage your application preferences.</p>
        </header>

        <div className="space-y-4">
             <Toggle enabled={settings.darkMode} onChange={(enabled) => onSettingsChange({ darkMode: enabled })}>Dark Mode</Toggle>
             <Toggle enabled={settings.autoSave} onChange={(enabled) => onSettingsChange({ autoSave: enabled })}>Auto-save Project</Toggle>
             <Toggle enabled={settings.aiSuggestions} onChange={(enabled) => onSettingsChange({ aiSuggestions: enabled })}>Enable AI Suggestions</Toggle>
        </div>

        <div className="mt-12 text-center text-neutral-500 dark:text-neutral-600">
            <p>AI Storybook Illustrator v1.0</p>
        </div>
      </div>
    </div>
  );
};