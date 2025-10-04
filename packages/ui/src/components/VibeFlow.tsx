import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import {
  Clock,
  Webhook,
  Sparkles,
  MessageSquare,
  Search,
  Save,
  RotateCcw,
  Settings,
  User,
  FileText,
  Zap,
  Plus
} from 'lucide-react';
import './VibeFlow.css';

interface MenuBarProps {}

const MenuBar: React.FC<MenuBarProps> = () => {
  return (
    <div className="menu-bar">
      <div className="logo-section">
        <div className="logo-text">VibeFlow</div>
        <div className="logo-symbol">🔗</div>
      </div>
      <div className="app-menu">
        <div className="menu-item">Dashboard</div>
        <div className="flows-submenu">
          <div className="flows-header">
            <span>Flows</span>
            <div className="badge">32</div>
          </div>
          <div className="submenu-item active">Untitled flow</div>
          <div className="submenu-item">My flow 1</div>
          <div className="submenu-item">My flow 2</div>
          <div className="submenu-item">Inactive...</div>
          <div className="submenu-item">Archived...</div>
        </div>
        <div className="menu-item">Executions</div>
        <div className="menu-item">Data views</div>
        <div className="menu-item">Triggers</div>
        <div className="menu-item">Connections</div>
        <div className="menu-item">Variables</div>
        <div className="menu-item">AI Agents</div>
        <div className="menu-item">Secrets</div>
      </div>
      <div className="aux-menu">
        <div className="menu-item">Node Store</div>
        <div className="menu-item">Templates</div>
        <div className="menu-item settings">Settings</div>
      </div>
    </div>
  );
};

interface ToggleSwitchProps {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({ enabled, onChange }) => {
  return (
    <div 
      className={`toggle-switch ${enabled ? 'enabled' : 'disabled'}`}
      onClick={() => onChange(!enabled)}
    >
      <div className="toggle-knob"></div>
    </div>
  );
};

interface AppBarProps {}

const AppBar: React.FC<AppBarProps> = () => {
  const [flowEnabled, setFlowEnabled] = useState(true);

  return (
    <div className="app-bar">
      <div className="left-section">
        <ToggleSwitch enabled={flowEnabled} onChange={setFlowEnabled} />
        <h1 className="flow-title">Untitled flow</h1>
      </div>
      <div className="right-section">
        <Button className="commit-button">
          <Save className="w-4 h-4" />
          Commit
        </Button>
        <Button variant="outline" size="icon" className="icon-button">
          <RotateCcw className="w-6 h-6" />
        </Button>
        <Button variant="outline" size="icon" className="icon-button">
          <Settings className="w-6 h-6" />
        </Button>
        <div className="user-avatar">
          <User className="w-6 h-6" />
        </div>
      </div>
    </div>
  );
};

interface NodeSquareProps {
  variant: 'webhook' | 'timer' | 'ai-agent' | 'message';
  title: string;
  icon: React.ReactNode;
  connections?: string[];
}

const NodeSquare: React.FC<NodeSquareProps> = ({ variant, title, icon, connections = [] }) => {
  const getNodeClass = () => {
    switch (variant) {
      case 'webhook':
        return 'node-webhook';
      case 'timer':
        return 'node-timer';
      case 'ai-agent':
        return 'node-ai-agent';
      case 'message':
        return 'node-message';
      default:
        return 'node-default';
    }
  };

  return (
    <div className={`node-square ${getNodeClass()}`}>
      <div className="node-content">
        {icon}
        {variant === 'ai-agent' && (
          <>
            <span className="node-title">AI Agent</span>
            <div className="ai-connections">
              <div className="connection-point left"></div>
              <div className="connection-point right"></div>
              <div className="connection-point top"></div>
              <div className="connection-point bottom"></div>
            </div>
            <div className="ai-labels">
              <div className="ai-label">LLMs</div>
              <div className="ai-label">Memo</div>
              <div className="ai-label">Tools</div>
              <div className="ai-label">Format</div>
              <div className="ai-label">Prompt</div>
            </div>
          </>
        )}
        {variant !== 'ai-agent' && <div className="connection-line"></div>}
      </div>
      <div className="node-label">{title}</div>
    </div>
  );
};

interface BasicNodeProps {
  variant: 'webhook' | 'timer' | 'message';
  title: string;
}

const BasicNode: React.FC<BasicNodeProps> = ({ variant, title }) => {
  const getIcon = () => {
    switch (variant) {
      case 'webhook':
        return <Webhook className="w-10 h-10" />;
      case 'timer':
        return <Clock className="w-10 h-10" />;
      case 'message':
        return <MessageSquare className="w-10 h-10" />;
      default:
        return <div className="w-10 h-10" />;
    }
  };

  return (
    <div className="basic-node">
      <NodeSquare variant={variant} title={title} icon={getIcon()} />
    </div>
  );
};

const AIAgentNode: React.FC = () => {
  return (
    <div className="ai-agent-node">
      <NodeSquare 
        variant="ai-agent" 
        title="AI Agent" 
        icon={<Sparkles className="w-8 h-8" />}
      />
    </div>
  );
};

interface MashroomProps {
  variant: 'source-point' | 'tool';
  title: string;
  icon?: React.ReactNode;
}

const Mashroom: React.FC<MashroomProps> = ({ variant, title, icon }) => {
  return (
    <div className={`mashroom mashroom-${variant}`}>
      <div className="mashroom-content">
        <div className="mashroom-line"></div>
        <div className="mashroom-label">{title}</div>
        {icon && <div className="mashroom-icon">{icon}</div>}
      </div>
    </div>
  );
};

const ConnectionLines: React.FC = () => {
  return (
    <svg className="connection-svg" width="100%" height="100%">
      <path
        d="M320 237 L730 237"
        stroke="#828282"
        strokeWidth="2"
        fill="none"
      />
      <path
        d="M730 237 Q 830 237 830 327 L 830 377"
        stroke="#828282"
        strokeWidth="2"
        fill="none"
      />
      <path
        d="M320 378 Q 680 378 680 327"
        stroke="#828282"
        strokeWidth="2"
        fill="none"
      />
    </svg>
  );
};

interface AIAssistantPanelProps {}

const AIAssistantPanel: React.FC<AIAssistantPanelProps> = () => {
  const [searchTerm, setSearchTerm] = useState('');

  return (
    <div className="ai-assistant-panel">
      <div className="ai-window">
        <div className="ai-icon">
          <Sparkles className="w-20 h-20" />
        </div>
        <div className="ai-features">
          <p>Add / Remove Nodes...</p>
          <p>Edit Node Params...</p>
          <p>Ask about Flow...</p>
          <p>Find anything across any Flows...</p>
          <p>Tidy up keeping your style...</p>
          <p>Scaffold entire flow!..</p>
          <p>Browse data, templates and more...</p>
          <p>And just talk =)</p>
        </div>
      </div>
      <div className="ai-toolbar">
        <div className="search-field">
          <Search className="w-4 h-4 text-gray-500" />
          <Input
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Create"
            className="search-input border-0 bg-transparent text-black placeholder:text-gray-500"
          />
          <span className="voice-button text-gray-500">🎤</span>
        </div>
        <Button size="icon" className="create-button">
          <Plus className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
};

const BottomToolbar: React.FC = () => {
  return (
    <div className="bottom-toolbar">
      <div className="toolbar-buttons">
        <Button variant="outline" size="icon" className="toolbar-btn">
          <FileText className="w-4 h-4" />
        </Button>
        <Button variant="outline" size="icon" className="toolbar-btn">
          <span>📋</span>
        </Button>
        <Button variant="outline" size="icon" className="toolbar-btn">
          <span>🏗️</span>
        </Button>
        <Button variant="outline" size="icon" className="toolbar-btn">
          <Zap className="w-4 h-4" />
        </Button>
        <Button variant="outline" size="icon" className="toolbar-btn">
          <span>🔧</span>
        </Button>
      </div>
      <div className="hotkeys">
        <span>S</span>
        <span>P</span>
        <span>T</span>
        <span>E</span>
        <span>F</span>
      </div>
    </div>
  );
};

export const VibeFlow: React.FC = () => {
  return (
    <div className="vibeflow-container">
      <MenuBar />
      <AppBar />
      
      <div className="main-canvas">
        <div className="dots-background"></div>
        <ConnectionLines />
        
        {/* Workflow Nodes */}
        <div className="node" style={{ left: '220px', top: '187px' }}>
          <BasicNode variant="webhook" title="Webhook 1" />
        </div>
        
        <div className="node" style={{ left: '220px', top: '408px' }}>
          <BasicNode variant="timer" title="Timer 1" />
        </div>
        
        <div className="node" style={{ left: '399px', top: '187px' }}>
          <AIAgentNode />
        </div>
        
        <div className="node" style={{ left: '680px', top: '327px' }}>
          <AIAgentNode />
        </div>
        
        <div className="node" style={{ left: '959px', top: '327px' }}>
          <BasicNode variant="message" title="Send message" />
        </div>
        
        {/* Mashroom Connectors */}
        <div className="mashroom-container" style={{ left: '517px', top: '107px' }}>
          <Mashroom variant="source-point" title="Format 1" />
        </div>
        
        <div className="mashroom-container" style={{ left: '417px', top: '107px' }}>
          <Mashroom variant="source-point" title="Prompt 1" />
        </div>
        
        <div className="mashroom-container" style={{ left: '407px', top: '326px' }}>
          <Mashroom variant="tool" title="OpenRouter" icon={<span>🔧</span>} />
        </div>

        <div className="mashroom-container" style={{ left: '467px', top: '326px' }}>
          <Mashroom variant="tool" title="Sqlite" />
        </div>

        <div className="mashroom-container" style={{ left: '527px', top: '326px' }}>
          <Mashroom variant="tool" title="WebSearch" icon={<span>🔍</span>} />
        </div>

        <div className="mashroom-container" style={{ left: '527px', top: '390px' }}>
          <Mashroom variant="tool" title="WebFetch" />
        </div>
        
        {/* Link Labels */}
        <div className="link-label" style={{ left: '338px', top: '215px' }}>
          <span>1 item</span>
        </div>
        
        <div className="badge" style={{ left: '550px', top: '258px' }}>
          <span>2</span>
        </div>
      </div>
      
      <AIAssistantPanel />
      <BottomToolbar />
    </div>
  );
};

export default VibeFlow;
