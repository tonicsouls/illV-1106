import React, { useState, useCallback, useEffect } from 'react';
import { SideMenu } from './components/SideMenu';
import { WelcomeScreen } from './components/WelcomeScreen';
import { EditorView } from './components/EditorView';
import { AssetStudio } from './components/AssetStudio';
import { AnimatorWorkspace } from './components/AnimatorWorkspace';
import { CompilerView } from './components/CompilerView';
import { SettingsScreen } from './components/SettingsScreen';
import { ProjectSetupWizard } from './components/ProjectSetupWizard';
import { type Project, type Asset, type Character, type StyleArchetype, type Page, type Settings, Cover, Folder } from './types';
import { storyScript } from './story';
import { Icon } from './components/Icon';
import { ToolSelectionScreen } from './components/ToolSelectionScreen';

// Helper to migrate a project to include new folder structure
const migrateProject = (project: any): Project => {
    return {
        ...project,
        type: project.type || 'storybook',
        folders: project.folders || [],
        characters: (project.characters || []).map((c: any) => ({...c, folderId: c.folderId !== undefined ? c.folderId : null })),
        styleArchetypes: (project.styleArchetypes || []).map((a: any) => ({...a, folderId: a.folderId !== undefined ? a.folderId : null })),
        backgrounds: (project.backgrounds || []).map((b: any) => ({...b, folderId: b.folderId !== undefined ? b.folderId : null })),
        props: (project.props || []).map((p: any) => ({...p, folderId: p.folderId !== undefined ? p.folderId : null })),
        compositions: project.compositions || [],
        cover: project.cover || {
            title: project.title,
            author: "Author Name",
            font: 'serif',
            textColor: '#000000',
            backgroundColor: '#FFFFFF',
            imageUrl: null,
        },
        sequence: project.sequence || [],
        generationsCompleted: project.generationsCompleted || 0,
        animationTimeline: project.animationTimeline || [],
    };
}


// Helper to create the initial "Gabriel" project
const createGabrielProject = (): Project => {
  const initialPages = storyScript.map((pageData, index) => ({
    id: `page-${index + 1}`,
    pageNumber: pageData.pageNumber,
    text: pageData.text,
    promptSuggestion: pageData.promptSuggestion,
    layout: 'image-only' as const,
    imageUrls: [],
  }));

  const cover: Cover = {
    title: 'Gabriel, the Brave',
    author: 'Your Name',
    font: 'serif',
    textColor: '#000000',
    backgroundColor: '#ffffff',
    imageUrl: null,
  };

  return {
    id: 'proj-gabriel-the-brave',
    title: 'Gabriel, the Brave',
    type: 'storybook',
    bookSize: '10" x 8" Landscape',
    pages: initialPages,
    characters: [{ id: `char-${Date.now()}`, name: 'Gabriel', references: [], modelStatus: 'none', useTrainedModel: false, folderId: null }],
    styleArchetypes: [],
    backgrounds: [],
    props: [],
    automationSetup: [],
    folders: [],
    compositions: [],
    cover,
    sequence: [],
    generationsCompleted: 0,
    animationTimeline: [],
  };
};

const App: React.FC = () => {
  const [settings, setSettings] = useState<Settings>(() => {
    try {
      const savedSettings = localStorage.getItem('storybook-settings');
      return savedSettings ? JSON.parse(savedSettings) : {
        darkMode: true,
        autoSave: false,
        aiSuggestions: true,
      };
    } catch (error) {
        console.error("Failed to parse settings from localStorage", error);
        return { darkMode: true, autoSave: false, aiSuggestions: true };
    }
  });
  
  const [projects, setProjects] = useState<Project[]>(() => {
      try {
        const savedProjects = localStorage.getItem('storybook-projects');
        if (savedProjects) {
            const parsedProjects = JSON.parse(savedProjects);
            // Apply migration to each project
            return parsedProjects.map(migrateProject);
        }
        return [createGabrielProject()];
      } catch (error) {
        console.error("Failed to parse projects from localStorage", error);
        return [createGabrielProject()];
      }
  });
  
  const [activeTool, setActiveTool] = useState<'storybook' | 'video' | null>(null);
  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<'editor' | 'assetStudio' | 'animator' | 'compiler' | 'settings'>('editor');
  const [isMenuCollapsed, setIsMenuCollapsed] = useState<boolean>(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);
  
  const [error, setError] = useState<string | null>(null);
  
  const [projectForSetup, setProjectForSetup] = useState<Project | null>(null);

  const [isFirstTimeUser, setIsFirstTimeUser] = useState(() => {
    return !localStorage.getItem('hasUsedStorybookAI');
  });

  const activeProject = projects.find(p => p.id === activeProjectId);
  const isWalkthroughActive = isFirstTimeUser && (activeProject?.generationsCompleted ?? 0) < 2;

  // Effect for saving settings and applying theme
  useEffect(() => {
    localStorage.setItem('storybook-settings', JSON.stringify(settings));
    if (settings.darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [settings]);

  // Effect for auto-saving projects
  useEffect(() => {
    if (settings.autoSave) {
      localStorage.setItem('storybook-projects', JSON.stringify(projects));
    }
  }, [projects, settings.autoSave]);

  const handleSettingsChange = (updates: Partial<Settings>) => {
    setSettings(prev => ({ ...prev, ...updates }));
  };


  const handleUpdateProject = useCallback((projectId: string, updates: Partial<Project>) => {
    setProjects(prev =>
      prev.map(p => (p.id === projectId ? { ...p, ...updates } : p))
    );
  }, []);

  const handleSelectProject = (projectId: string) => {
    setActiveProjectId(projectId);
    const projectType = projects.find(p => p.id === projectId)?.type;
    setActiveView(projectType === 'storybook' ? 'editor' : 'animator');
  };

  const handleCreateProject = (title: string, bookSize: string, pages: Page[]) => {
      if (!activeTool) return;
      const newProject: Project = {
          id: `proj-${Date.now()}`,
          title,
          type: activeTool,
          bookSize: activeTool === 'storybook' ? bookSize : undefined,
          pages: activeTool === 'storybook' ? pages : [],
          characters: [],
          styleArchetypes: [],
          backgrounds: [],
          props: [],
          automationSetup: [],
          folders: [],
          compositions: [],
          cover: {
            title: title,
            author: "Author Name",
            font: 'serif',
            textColor: '#000000',
            backgroundColor: '#FFFFFF',
            imageUrl: null,
          },
          sequence: [],
          generationsCompleted: 0,
          animationTimeline: [],
      };
      setProjects(prev => [...prev, newProject]);
      
      if (activeTool === 'storybook' && pages.length > 0) {
        setProjectForSetup(newProject);
      } else {
        setActiveProjectId(newProject.id);
        setActiveView(activeTool === 'storybook' ? 'editor' : 'animator');
      }
  };

  const handleSetupComplete = (updatedProject: Project) => {
    handleUpdateProject(updatedProject.id, updatedProject);
    setActiveProjectId(updatedProject.id);
    setActiveView('editor');
    setProjectForSetup(null);
  };
  
  const handleGenerationComplete = (projectId: string) => {
    const project = projects.find(p => p.id === projectId);
    if (project) {
        const newCount = (project.generationsCompleted || 0) + 1;
        handleUpdateProject(projectId, { generationsCompleted: newCount });
        if (isFirstTimeUser && newCount >= 2) {
            localStorage.setItem('hasUsedStorybookAI', 'true');
            setIsFirstTimeUser(false);
        }
    }
  };


  const handleGoHome = () => {
    setActiveProjectId(null);
  };
  
  // --- Asset Studio Handlers ---
  const handleAssetUpdate = (updates: Partial<Project>) => {
      if (activeProject) {
          handleUpdateProject(activeProject.id, updates);
      }
  };
  // ---

  if (!activeTool) {
    return <ToolSelectionScreen onSelectTool={setActiveTool} />;
  }

  if (projectForSetup) {
    return <ProjectSetupWizard project={projectForSetup} onComplete={handleSetupComplete} />;
  }

  if (!activeProjectId || !activeProject) {
    return (
      <WelcomeScreen
        projects={projects}
        onSelectProject={handleSelectProject}
        onCreateProject={handleCreateProject}
        activeTool={activeTool}
      />
    );
  }

  const handleUpdateActiveProject = (updates: Partial<Project>) => {
      handleUpdateProject(activeProject.id, updates);
  };
  
  let currentView: React.ReactNode;
  if (activeTool === 'storybook') {
    switch (activeView) {
        case 'editor':
            currentView = <EditorView 
                key={activeProject.id}
                project={activeProject} 
                onProjectUpdate={handleUpdateActiveProject}
                onError={setError}
                isWalkthroughActive={isWalkthroughActive}
              />;
            break;
        case 'assetStudio':
            currentView = <AssetStudio
                key={activeProject.id}
                project={activeProject}
                onProjectUpdate={handleAssetUpdate}
                onError={setError}
              />;
            break;
        case 'compiler':
            currentView = <CompilerView
                    key={`${activeProject.id}-compiler`}
                    project={activeProject}
                    onProjectUpdate={handleUpdateActiveProject}
                    onError={setError}
                />;
            break;
        case 'settings':
            currentView = <SettingsScreen settings={settings} onSettingsChange={handleSettingsChange} />;
            break;
        default:
            currentView = <div/>;
    }
  } else { // activeTool === 'video'
     switch (activeView) {
        case 'animator':
            currentView = <AnimatorWorkspace
                key={`${activeProject.id}-animator`}
                project={activeProject}
                onProjectUpdate={handleUpdateActiveProject}
                onError={setError}
              />;
            break;
        case 'assetStudio':
             currentView = <AssetStudio
                key={activeProject.id}
                project={activeProject}
                onProjectUpdate={handleAssetUpdate}
                onError={setError}
              />;
            break;
        case 'settings':
            currentView = <SettingsScreen settings={settings} onSettingsChange={handleSettingsChange} />;
            break;
        default:
            currentView = <div/>;
     }
  }


  return (
    <div className="h-screen w-screen flex font-sans bg-black relative">
      {isMobileMenuOpen && (
        <div
            className="fixed inset-0 bg-black/60 z-30 md:hidden"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-hidden="true"
        />
      )}
      <SideMenu
        isCollapsed={isMenuCollapsed}
        onToggleCollapse={() => setIsMenuCollapsed(c => !c)}
        activeView={activeView}
        onNavigate={setActiveView}
        onGoHome={handleGoHome}
        isWalkthroughActive={isWalkthroughActive}
        onToggleWalkthrough={() => setIsFirstTimeUser(prev => !prev)}
        isMobileOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        activeTool={activeTool}
      />
      
      {error && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-red-500 text-white px-4 py-2 rounded-md shadow-lg z-50 flex items-center gap-4">
          <p>{error}</p>
          <button onClick={() => setError(null)} className="text-white font-bold hover:bg-red-400 rounded-full w-6 h-6 flex items-center justify-center">&times;</button>
        </div>
      )}

      <main className="flex-1 flex flex-col overflow-hidden">
        <header className="md:hidden flex-shrink-0 p-2 border-b border-neutral-800 bg-neutral-950/50 flex items-center gap-2">
            <button onClick={() => setIsMobileMenuOpen(true)} className="p-2 text-neutral-300 rounded-md hover:bg-neutral-800">
                <Icon name="list" className="w-6 h-6"/>
            </button>
             <div className="flex items-center gap-2">
                <Icon name="book" className="w-6 h-6 text-yellow-400 flex-shrink-0" />
                <span className="text-md font-bold text-neutral-200 whitespace-nowrap">
                    {activeTool === 'storybook' ? 'Storybook AI' : 'Animator AI'}
                </span>
            </div>
        </header>

        <div className="flex-1 flex overflow-hidden">
            {currentView}
        </div>
      </main>
    </div>
  );
};

export default App;