import { useState } from 'react';
import ProjectSelector from './components/ProjectSelector';
import DocViewer from './components/DocViewer';
import type { DocsData } from './lib/api';

type DocTab = 'overview' | 'modules' | 'requirements';

const TAB_LABELS: Record<DocTab, string> = {
  overview: '项目概述',
  modules: '模块文档',
  requirements: '需求文档',
};

export default function App() {
  const [activeTab, setActiveTab] = useState<DocTab>('overview');
  const [docs, setDocs] = useState<DocsData | null>(null);
  const [stats, setStats] = useState('');

  const handleAnalyzed = (_name: string, d: DocsData, s: string) => {
    setDocs(d);
    setStats(s);
    setActiveTab('overview');
  };

  return (
    <div className="app">
      <header className="app-header">
        <h1>DocGen</h1>
        {docs && (
          <>
            <nav>
              {(Object.keys(TAB_LABELS) as DocTab[]).map((tab) => (
                <button
                  key={tab}
                  className={activeTab === tab ? 'active' : ''}
                  onClick={() => setActiveTab(tab)}
                >
                  {TAB_LABELS[tab]}
                </button>
              ))}
            </nav>
            <span className="stats">{stats}</span>
          </>
        )}
      </header>
      <main>
        {!docs ? (
          <ProjectSelector onAnalyzed={handleAnalyzed} />
        ) : (
          <DocViewer content={docs[activeTab]} />
        )}
      </main>
    </div>
  );
}
