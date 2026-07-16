import path from 'path';
import fs from 'fs/promises';
import { runGraphQuery, getGraphReport, getExistingDocs } from './graphify.js';
import { generateProjectOverview, generateModuleDocs, generateRequirementsDoc } from './llm.js';

interface GraphNode {
  id: string;
  label?: string;
  community?: number;
  src?: string;
  source_file?: string;
}

interface GraphEdge {
  source: string;
  target: string;
  relation?: string;
}

interface GraphData {
  nodes: GraphNode[];
  links?: GraphEdge[];
  edges?: GraphEdge[];
}

function getEdges(graph: GraphData): GraphEdge[] {
  return graph.edges || graph.links || [];
}

export interface GeneratedDocs {
  overview: string;
  modules: string;
  requirements: string;
}

function parseReport(report: string): {
  godNodes: { name: string; edges: number }[];
  communities: { id: number; cohesion: string; nodeNames: string[] }[];
  surprisingConnections: string[];
} {
  const godNodes: { name: string; edges: number }[] = [];
  const communities: { id: number; cohesion: string; nodeNames: string[] }[] = [];
  const surprisingConnections: string[] = [];

  const godMatch = report.match(/## God Nodes[\s\S]*?(?=\n##|$)/);
  if (godMatch) {
    for (const line of godMatch[0].split('\n')) {
      const m = line.match(/^\d+\.\s+`(.+?)`\s*-\s*(\d+)\s*edges/);
      if (m) godNodes.push({ name: m[1], edges: parseInt(m[2]) });
    }
  }

  const commRegex = /### Community (\d+)[\s\S]*?Cohesion: ([\d.]+)[\s\S]*?Nodes \(\d+\): (.+?)(?=\n\n|###|\n##|$)/g;
  let m;
  while ((m = commRegex.exec(report)) !== null) {
    communities.push({
      id: parseInt(m[1]),
      cohesion: m[2],
      nodeNames: m[3].split(', ').map((s: string) => s.trim()),
    });
  }

  const connMatch = report.match(/## Surprising Connections[\s\S]*?(?=\n##|$)/);
  if (connMatch) {
    for (const line of connMatch[0].split('\n')) {
      if (line.startsWith('- `')) surprisingConnections.push(line.replace(/^- /, '').trim());
    }
  }

  return { godNodes, communities, surprisingConnections };
}

async function readSourceSnippets(projectPath: string, graph: GraphData, maxFiles: number = 6): Promise<string> {
  const files = [...new Set(graph.nodes.map((n) => n.src || n.source_file || '').filter(Boolean))];
  const snippets: string[] = [];

  for (const file of files.slice(0, maxFiles)) {
    try {
      const content = await fs.readFile(path.join(projectPath, file), 'utf-8');
      const lines = content.split('\n').slice(0, 80);
      snippets.push(`### ${file}\n\`\`\`\n${lines.join('\n')}\n\`\`\``);
    } catch {}
  }
  return snippets.join('\n\n');
}

export async function generateDocs(projectPath: string): Promise<GeneratedDocs> {
  const projectName = path.basename(projectPath);
  const hasLLM = !!process.env.LLM_API_KEY;

  const graphPath = path.join(projectPath, 'graphify-out', 'graph.json');
  const graphRaw = await fs.readFile(graphPath, 'utf-8');
  const graph: GraphData = JSON.parse(graphRaw);

  const report = (await getGraphReport(projectPath)) || '';
  const { godNodes, communities, surprisingConnections } = parseReport(report);

  const [routeQuery, modelQuery, authQuery, entryQuery] = await Promise.all([
    runGraphQuery(projectPath, 'show all API routes and endpoints'),
    runGraphQuery(projectPath, 'what are the main data models and types?'),
    runGraphQuery(projectPath, 'how does authentication work?'),
    runGraphQuery(projectPath, 'what is the entry point and how is the app initialised?'),
  ]);

  const existingDocs = await getExistingDocs(projectPath);
  const sourceSnippets = await readSourceSnippets(projectPath, graph);

  const baseContext = [
    `# 项目：${projectName}`,
    '',
    '## 图谱概览',
    `总计：${graph.nodes.length} 个节点，${getEdges(graph).length} 条边，${communities.length} 个社区`,
    '',
    '## 核心节点（God Nodes，连接数最多的抽象）',
    ...godNodes.map((gn) => `- ${gn.name}（${gn.edges} 条关联）`),
    '',
    '## 社区聚类',
    ...communities.map((c) => `- 社区 ${c.id}（凝聚度 ${c.cohesion}）：${c.nodeNames.join('、')}`),
    '',
    '## 意外连接（跨模块的非显性关系）',
    ...surprisingConnections.map((sc) => `- ${sc}`),
    '',
    '## 图谱查询：API 路由和端点',
    routeQuery || '（未找到）',
    '',
    '## 图谱查询：数据模型和类型',
    modelQuery || '（未找到）',
    '',
    '## 图谱查询：认证流程',
    authQuery || '（未找到）',
    '',
    '## 图谱查询：入口点和初始化',
    entryQuery || '（未找到）',
    '',
    '## 已有文档',
    existingDocs || '（无）',
    '',
    '## 源码片段',
    sourceSnippets,
  ].join('\n');

  if (!hasLLM) {
    return fallbackDocs(projectName, godNodes, communities);
  }

  try {
    const overviewCtx = [
      `# 重点：项目概述`,
      baseContext,
      '',
      `请生成一份 README 风格的项目概述文档，使用中文。包含：项目简介（一段话概括核心功能）、技术栈（表格形式）、架构说明（基于 god nodes 描述核心模块关系）、安装和快速开始（从入口点查询结果推导）、模块一览。`,
    ].join('\n');

    const moduleCtx = [
      `# 重点：模块文档`,
      baseContext,
      '',
      `请按社区维度生成详细的模块文档，使用中文。每个社区作为一个模块章节，描述：模块职责、关键组件及其作用、内部凝聚度含义、对外依赖关系。充分利用图谱查询结果和源码片段。`,
    ].join('\n');

    const reqCtx = [
      `# 重点：需求文档`,
      baseContext,
      '',
      `请逆向推导生成需求规格文档，使用中文。用 FR-001、FR-002 编号。每条功能需求包含：名称、描述、触发条件、涉及模块。同时从技术栈推断非功能需求。`,
    ].join('\n');

    const [overview, modules, requirements] = await Promise.all([
      generateProjectOverview(overviewCtx),
      generateModuleDocs(moduleCtx),
      generateRequirementsDoc(reqCtx),
    ]);

    const clean = (s: string) => s.replace(/^```markdown\s*\n?/i, '').replace(/\n?```\s*$/, '').trim();

    return {
      overview: clean(overview),
      modules: clean(modules),
      requirements: clean(requirements),
    };
  } catch (err: any) {
    console.error('LLM failed, using fallback:', err.message);
    return fallbackDocs(projectName, godNodes, communities);
  }
}

function fallbackDocs(
  projectName: string,
  godNodes: { name: string; edges: number }[],
  communities: { id: number; cohesion: string; nodeNames: string[] }[]
): GeneratedDocs {
  const overview = [
    `# ${projectName} — Project Overview`,
    '',
    '## Core Modules (God Nodes)',
    ...godNodes.map((gn, i) => `${i + 1}. **\`${gn.name}\`** — ${gn.edges} connections`),
    '',
    '## Community Clusters',
    ...communities.map((c) => {
      const names = c.nodeNames.slice(0, 4).join(', ');
      return `- **Community ${c.id}** (cohesion ${c.cohesion}): ${names}`;
    }),
  ].join('\n');

  let modules = `# ${projectName} — Module Docs\n\n`;
  for (const comm of communities) {
    modules += [
      `### Community ${comm.id}`,
      `**Cohesion**: ${comm.cohesion}`,
      `**Components**: ${comm.nodeNames.join(' | ')}`,
      '',
    ].join('\n');
  }

  const requirements = [
    `# ${projectName} — Requirements`,
    '',
    '## Functional Requirements',
    ...communities.map((c, i) => {
      const names = c.nodeNames.slice(0, 3).join(', ');
      return `### FR-${String(i + 1).padStart(3, '0')}\n**Module**: Community ${c.id}\n**Involved**: ${names}\n`;
    }),
  ].join('\n');

  return { overview, modules, requirements };
}
