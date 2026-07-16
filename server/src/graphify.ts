import { exec } from 'child_process';
import { promisify } from 'util';
import path from 'path';
import fs from 'fs/promises';
import os from 'os';

const execAsync = promisify(exec);

export interface AnalyzeResult {
  nodes: number;
  edges: number;
  communities: number;
  error?: string;
}

const CODE_EXTENSIONS = new Set([
  '.py', '.js', '.ts', '.tsx', '.jsx', '.mjs', '.cjs', '.mts', '.cts',
  '.go', '.rs', '.java', '.kt', '.kts', '.swift',
  '.c', '.cpp', '.cc', '.cxx', '.h', '.hpp', '.hh',
  '.cs', '.rb', '.php', '.scala', '.lua', '.zig',
  '.ex', '.exs', '.jl', '.r', '.m', '.mm',
  '.sql', '.graphql', '.proto',
]);

async function* walkDir(dir: string): AsyncGenerator<string> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules' ||
          entry.name === '__pycache__' || entry.name === 'dist' ||
          entry.name === 'build' || entry.name === 'target') continue;
      yield* walkDir(fullPath);
    } else {
      yield fullPath;
    }
  }
}

async function copyCodeFiles(srcDir: string, destDir: string): Promise<number> {
  let count = 0;
  for await (const filePath of walkDir(srcDir)) {
    const ext = path.extname(filePath).toLowerCase();
    if (!CODE_EXTENSIONS.has(ext)) continue;

    const relativePath = path.relative(srcDir, filePath);
    const destPath = path.join(destDir, relativePath);

    await fs.mkdir(path.dirname(destPath), { recursive: true });
    await fs.copyFile(filePath, destPath);
    count++;
  }
  return count;
}

export async function runGraphify(projectPath: string): Promise<AnalyzeResult> {
  const tmpDir = path.join(os.tmpdir(), `graphify-${Date.now()}`);
  let workDir = projectPath;

  try {
    const count = await copyCodeFiles(projectPath, tmpDir);
    if (count === 0) {
      return { nodes: 0, edges: 0, communities: 0, error: '未找到任何源码文件' };
    }
    workDir = tmpDir;

    await execAsync(`graphify . --no-viz`, { cwd: workDir });
    await execAsync(`graphify cluster-only . --no-viz`, { cwd: workDir });

    const srcOut = path.join(workDir, 'graphify-out');
    const destOut = path.join(projectPath, 'graphify-out');
    try { await fs.rm(destOut, { recursive: true, force: true }); } catch {}
    await fs.cp(srcOut, destOut, { recursive: true });

    const graphPath = path.join(destOut, 'graph.json');
    const raw = await fs.readFile(graphPath, 'utf-8');
    const data = JSON.parse(raw);

    const nodes: any[] = data.nodes || [];
    const edges: any[] = data.edges || data.links || [];
    const communitySet = new Set(nodes.map((n: any) => n.community).filter(Boolean));

    return {
      nodes: nodes.length,
      edges: edges.length,
      communities: communitySet.size,
    };
  } catch (error: any) {
    return { nodes: 0, edges: 0, communities: 0, error: error.message || String(error) };
  } finally {
    if (workDir !== projectPath) {
      try { await fs.rm(workDir, { recursive: true, force: true }); } catch {}
    }
  }
}

export async function getGraphData(projectPath: string): Promise<any | null> {
  try {
    const graphPath = path.join(projectPath, 'graphify-out', 'graph.json');
    return JSON.parse(await fs.readFile(graphPath, 'utf-8'));
  } catch {
    return null;
  }
}

export async function getGraphReport(projectPath: string): Promise<string | null> {
  try {
    const reportPath = path.join(projectPath, 'graphify-out', 'GRAPH_REPORT.md');
    return await fs.readFile(reportPath, 'utf-8');
  } catch {
    return null;
  }
}

export async function runGraphQuery(projectPath: string, question: string): Promise<string> {
  try {
    const graphFile = path.join(projectPath, 'graphify-out', 'graph.json');
    const { stdout } = await execAsync(
      `graphify query "${question}" --graph "${graphFile}" --budget 4000`,
      { cwd: projectPath, timeout: 30000 }
    );
    return stdout || '';
  } catch {
    return '';
  }
}

export async function getExistingDocs(projectPath: string): Promise<string> {
  const candidates = ['README.md', 'readme.md', 'docs/API.md', 'docs/api.md', 'API.md', 'CHANGELOG.md'];
  let existing = '';
  for (const file of candidates) {
    try {
      const content = await fs.readFile(path.join(projectPath, file), 'utf-8');
      existing += `\n### Existing: ${file}\n${content.slice(0, 500)}\n`;
    } catch {}
  }
  return existing;
}
