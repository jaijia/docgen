import { useState } from 'react';
import { analyzeProject } from '../lib/api';
import type { DocsData } from '../lib/api';

interface Props {
  onAnalyzed: (projectName: string, docs: DocsData, stats: string) => void;
}

export default function ProjectSelector({ onAnalyzed }: Props) {
  const [path, setPath] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const handleAnalyze = async () => {
    if (!path.trim()) return;
    setLoading(true);
    setError('');
    setStatus('正在分析项目...');

    try {
      const result = await analyzeProject(path.trim());
      if (result.error) {
        setError(result.error);
        setLoading(false);
        return;
      }

      const stats = `${result.nodes} 节点 · ${result.communities || 0} 社区`;
      const projectName = path.trim().split('\\').pop() || '项目';

      if (result.docs) {
        setStatus('文档生成完成');
        onAnalyzed(projectName, result.docs, stats);
      } else if (result.docsError) {
        setError('文档生成失败: ' + result.docsError);
      } else {
        setError('未生成文档');
      }
    } catch (err: any) {
      setError(err.message || '分析失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="project-selector">
      <div className="selector-card">
        <h2>项目文档生成器</h2>
        <p className="hint">
          输入项目路径，自动分析代码结构并生成项目概述、模块文档和需求文档
        </p>
        <div className="input-group">
          <input
            type="text"
            value={path}
            onChange={(e) => setPath(e.target.value)}
            placeholder="D:\\projects\\my-app"
            disabled={loading}
            onKeyDown={(e) => e.key === 'Enter' && handleAnalyze()}
          />
          <button onClick={handleAnalyze} disabled={loading || !path.trim()}>
            {loading ? '分析中...' : '开始分析'}
          </button>
        </div>
        {status && <p className="status">{status}</p>}
        {error && <p className="error">{error}</p>}
      </div>
    </div>
  );
}
