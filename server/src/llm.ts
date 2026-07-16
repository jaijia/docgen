const LLM_BASE_URL = process.env.LLM_BASE_URL || 'https://api.deepseek.com/v1';
const LLM_MODEL = process.env.LLM_MODEL || 'deepseek-chat';
const LLM_API_KEY = process.env.LLM_API_KEY || '';

async function chat(systemPrompt: string, userPrompt: string): Promise<string> {
  if (!LLM_API_KEY) {
    throw new Error('未配置 LLM_API_KEY 环境变量');
  }

  const res = await fetch(`${LLM_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${LLM_API_KEY}`,
    },
    body: JSON.stringify({
      model: LLM_MODEL,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.3,
      max_tokens: 4096,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`LLM API error ${res.status}: ${errText.slice(0, 200)}`);
  }

  const data = await res.json() as any;
  return data.choices?.[0]?.message?.content || '';
}

export async function generateProjectOverview(context: string): Promise<string> {
  return chat(
    `你是一个资深技术文档工程师。根据提供的项目代码结构信息，生成一份专业的项目概述文档（Markdown 格式）。

要求：
1. 用一段话概括项目的核心功能和价值
2. 列出技术栈和关键依赖
3. 描述核心模块及其职责
4. 说明项目入口点和运行方式
5. 语言专业但不生硬，像有经验的开发者写的文档
6. 不要编造不存在的信息，基于提供的代码结构合理推断
7. 只输出 Markdown，不要有其他解释`,
    context
  );
}

export async function generateModuleDocs(context: string): Promise<string> {
  return chat(
    `你是一个资深技术文档工程师。根据提供的项目模块结构信息，生成详细的模块文档（Markdown 格式）。

要求：
1. 为每个模块写出其职责和功能描述
2. 列出模块内的关键函数/类，说明它们的作用
3. 描述模块间的依赖关系和数据流
4. 标注重要的设计决策或技术要点
5. 语言清晰、结构化，适合新成员快速理解代码
6. 不要编造不存在的信息
7. 只输出 Markdown，不要有其他解释`,
    context
  );
}

export async function generateRequirementsDoc(context: string): Promise<string> {
  return chat(
    `你是一个资深需求分析师。根据提供的项目代码结构信息，逆向推导并生成需求文档（Markdown 格式）。

要求：
1. 使用 FR-001、FR-002 等编号列出功能需求
2. 每个需求包含：名称、描述、涉及的模块
3. 根据代码结构推断非功能需求（安全、性能、可维护性等）
4. 列出技术约束和外部依赖
5. 基于代码实际实现推断，不要臆造不存在的需求
6. 语言正式、专业
7. 只输出 Markdown，不要有其他解释`,
    context
  );
}
