import { Router, Request, Response } from 'express';
import { runGraphify, getGraphData, getGraphReport } from '../graphify.js';
import { generateDocs } from '../generator.js';

const router = Router();

router.post('/analyze', async (req: Request, res: Response) => {
  const { projectPath } = req.body;
  if (!projectPath) {
    return res.status(400).json({ error: 'projectPath is required' });
  }

  const result = await runGraphify(projectPath);
  if (result.error) {
    return res.status(500).json(result);
  }

  try {
    const docs = await generateDocs(projectPath);
    res.json({ ...result, docs });
  } catch (err: any) {
    res.json({ ...result, docsError: err.message });
  }
});

router.get('/graph', async (req: Request, res: Response) => {
  const projectPath = req.query.path as string;
  if (!projectPath) {
    return res.status(400).json({ error: 'path query parameter is required' });
  }

  const data = await getGraphData(projectPath);
  if (!data) {
    return res.status(404).json({ error: 'Graph not found. Run analyze first.' });
  }

  res.json(data);
});

router.get('/report', async (req: Request, res: Response) => {
  const projectPath = req.query.path as string;
  if (!projectPath) {
    return res.status(400).json({ error: 'path query parameter is required' });
  }

  const report = await getGraphReport(projectPath);
  if (!report) {
    return res.status(404).json({ error: 'Report not found. Run analyze first.' });
  }

  res.type('text/markdown').send(report);
});

export default router;
