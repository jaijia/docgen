const BASE = '/api';

export interface DocsData {
  overview: string;
  modules: string;
  requirements: string;
}

export interface AnalyzeResponse {
  nodes: number;
  edges: number;
  communities: number;
  docs?: DocsData;
  error?: string;
  docsError?: string;
}

export async function analyzeProject(projectPath: string): Promise<AnalyzeResponse> {
  const res = await fetch(`${BASE}/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ projectPath }),
  });
  if (!res.ok) throw new Error('Analysis failed');
  return res.json();
}
