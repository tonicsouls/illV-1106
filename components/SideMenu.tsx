import React from 'react';
import { Icon } from './Icon';

type View = 'editor' | 'assetStudio' | 'animator' | 'compiler' | 'settings';

interface SideMenuProps {
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  activeView: View;
  onNavigate: (view: View) => void;
  onGoHome: () => void;
  isWalkthroughActive: boolean;
  onToggleWalkthrough: () => void;
  isMobileOpen: boolean;
  onClose: () => void;
  activeTool: 'storybook' | 'video';
}

const NavItem: React.FC<{
  iconName: 'layout-template' | 'cube' | 'settings' | 'home' | 'help' | 'printer' | 'film';
  label: string;
  isCollapsed: boolean;
  isActive: boolean;
  onClick: () => void;
  isPulsing?: boolean;
}> = ({ iconName, label, isCollapsed, isActive, onClick, isPulsing = false }) => {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-4 p-3 rounded-lg transition-colors relative ${
        isActive
          ? 'bg-yellow-400 text-black'
          : 'text-neutral-400 hover:bg-neutral-800 hover:text-neutral-200'
      } ${isCollapsed ? 'justify-center' : ''}`}
      title={isCollapsed ? label : undefined}
    >
      {isPulsing && <div className="absolute -inset-1 rounded-lg bg-yellow-400/50 animate-pulse"></div>}
      <Icon name={iconName} className="w-6 h-6 flex-shrink-0 relative" />
      {!isCollapsed && <span className="font-semibold text-sm relative">{label}</span>}
    </button>
  );
};

export const SideMenu: React.FC<SideMenuProps> = ({
  isCollapsed,
  onToggleCollapse,
  activeView,
  onNavigate,
  onGoHome,
  isWalkthroughActive,
  onToggleWalkthrough,
  isMobileOpen,
  onClose,
  activeTool,
}) => {
  
  const handleNavigate = (view: View) => {
    onNavigate(view);
    onClose();
  };

  const handleGoHome = () => {
    onGoHome();
    onClose();
  };

  const handleToggleWalkthrough = () => {
      onToggleWalkthrough();
      onClose();
  };

  const storybookNav = (
    <>
      <NavItem
        iconName="layout-template"
        label="Storyboard"
        isCollapsed={isCollapsed}
        isActive={activeView === 'editor'}
        onClick={() => handleNavigate('editor')}
      />
      <NavItem
        iconName="cube"
        label="Assets"
        isCollapsed={isCollapsed}
        isActive={activeView === 'assetStudio'}
        onClick={() => handleNavigate('assetStudio')}
      />
      <NavItem
        iconName="printer"
        label="Publish"
        isCollapsed={isCollapsed}
        isActive={activeView === 'compiler'}
        onClick={() => handleNavigate('compiler')}
      />
    </>
  );

  const videoNav = (
     <>
      <NavItem
        iconName="film"
        label="Animator"
        isCollapsed={isCollapsed}
        isActive={activeView === 'animator'}
        onClick={() => handleNavigate('animator')}
      />
      <NavItem
        iconName="cube"
        label="Assets"
        isCollapsed={isCollapsed}
        isActive={activeView === 'assetStudio'}
        onClick={() => handleNavigate('assetStudio')}
      />
    </>
  );

  return (
    <nav
      className={`bg-neutral-950 flex flex-col p-3 border-r border-neutral-800
                  fixed md:relative inset-y-0 left-0 z-40
                  transition-transform duration-300 ease-in-out
                  ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0
                  ${isCollapsed ? 'w-20' : 'w-64'}`}
    >
      <div className="flex items-center gap-3 mb-8 px-1" style={{ justifyContent: isCollapsed ? 'center' : 'flex-start' }}>
        <Icon name="book" className="w-8 h-8 text-yellow-400 flex-shrink-0" />
        {!isCollapsed && (
          <span className="text-lg font-bold text-neutral-200 whitespace-nowrap">
            {activeTool === 'storybook' ? 'Storybook AI' : 'Animator AI'}
          </span>
        )}
      </div>

      <div className="flex-grow space-y-3">
        {activeTool === 'storybook' ? storybookNav : videoNav}
        <NavItem
          iconName="settings"
          label="Settings"
          isCollapsed={isCollapsed}
          isActive={activeView === 'settings'}
          onClick={() => handleNavigate('settings')}
        />
      </div>

      <div className="space-y-3">
        <div className="h-px bg-neutral-800 my-1" />
        <NavItem
            iconName="home"
            label="Projects Home"
            isCollapsed={isCollapsed}
            isActive={false}
            onClick={handleGoHome}
        />
        {activeTool === 'storybook' && (
          <NavItem
              iconName="help"
              label="Help Mode"
              isCollapsed={isCollapsed}
              isActive={isWalkthroughActive}
              onClick={handleToggleWalkthrough}
          />
        )}
        <button
          onClick={onToggleCollapse}
          className="w-full hidden md:flex items-center gap-4 p-3 rounded-lg text-neutral-500 hover:bg-neutral-800 hover:text-neutral-300"
          title={isCollapsed ? 'Expand Menu' : 'Collapse Menu'}
        >
          <Icon
            name={isCollapsed ? 'chevron-double-right' : 'chevron-double-left'}
            className="w-6 h-6 flex-shrink-0"
          />
        </button>
      </div>
    </nav>
  );
};