# DocGen

输入项目路径，一键生成三份规范中文文档。

## 功能

| Tab | 内容 |
|-----|------|
| 项目概述 | 项目简介、技术栈、架构说明、安装运行方式 |
| 模块文档 | 每个模块的职责、关键函数、依赖关系 |
| 需求文档 | FR 编号的功能需求、非功能需求 |

## 原理

```
源码 → graphify 构建知识图谱 → graphify query ×4 针对性查询 → DeepSeek LLM 并行生成 → Markdown 文档
```

基于 `docs-from-code` skill 的五步分析流程，先建图谱提炼结构，再让 LLM 理解代码意图写出人话。全程自动，10-20 秒出结果。

## 技术栈

- **代码分析**：graphify（tree-sitter AST，20 种语言）
- **文档生成**：DeepSeek v4（OpenAI 兼容 API）
- **后端**：Express + TypeScript
- **前端**：React + Vite + react-markdown

## 快速开始

### 前置依赖

- Python 3.10+
- Node.js 18+

### 安装

```bash
# 1. 安装 graphify
pip install graphifyy

# 2. 安装项目依赖
cd server && npm install
cd ../client && npm install
```

### 配置 LLM

```bash
# 设置环境变量（支持所有 OpenAI 兼容 API）
set LLM_API_KEY=your-api-key
set LLM_BASE_URL=https://api.deepseek.com/v1
set LLM_MODEL=deepseek-chat
```

### 启动

```bash
# 终端 1：后端
cd server && npm run dev

# 终端 2：前端
cd client && npm run dev
```

打开 `http://localhost:5173`，输入项目路径，点击「开始分析」。

## 项目结构

```
docgen-viewer/
├── server/
│   └── src/
│       ├── index.ts          # Express 服务入口
│       ├── graphify.ts       # graphify CLI 封装 + 图谱查询
│       ├── generator.ts      # 按 skill 五步流程构建上下文 → LLM 生成
│       ├── llm.ts            # DeepSeek API 客户端
│       └── routes/
│           └── analyze.ts    # POST /api/analyze
├── client/
│   └── src/
│       ├── App.tsx           # 三 tab 主应用
│       ├── components/
│       │   ├── ProjectSelector.tsx
│       │   └── DocViewer.tsx
│       └── lib/api.ts
└── .agents/skills/
    └── docs-from-code/       # 分析流程范式来源
```
