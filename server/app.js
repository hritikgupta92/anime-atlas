import {BudgetError} from './budget.js';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createRagService } from './rag.js';
import { validateRequest, InputError, CitationError } from './validation.js';
export const reportPath = new URL('../evals/results/2026-12-05T22-38-27-821Z.json', import.meta.url);
export function createApp({service = createRagService(), limit = 10, timeoutMs = 90000} = {}) {
  const app = express();
  app.disable('x-powered-by');
  const allowedOrigins=(process.env.ALLOWED_ORIGINS||'').split(',').map(s=>s.trim()).filter(Boolean);
  app.use('/api',(req,res,next)=>{
    const origin=req.get('Origin');
    if(origin&&allowedOrigins.includes(origin)){
      res.set({'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Cache-Control, Pragma, Priority'});res.vary('Origin');
    } else if(origin&&process.env.NODE_ENV==='production')return res.status(403).json({error:'This browser origin is not allowed.'});
    if(req.method==='OPTIONS')return res.sendStatus(204);
    next();
  });
  app.use(express.json({limit: '16kb'}));
  app.use((req, res, next) => {res.set('X-Content-Type-Options', 'nosniff'); next();});
  app.get('/api/health', (req, res) => res.json({ok: true}));
  app.get('/api/evaluations', async (req, res, next) => {
    try {res.type('json').send(await readFile(reportPath, 'utf8'));} catch (error) {next(error);}
  });
  const limiter = rateLimit({windowMs: 60000, limit, standardHeaders: 'draft-7', legacyHeaders: false,
    message: {error: 'Too many requests. Please wait a minute and try again.'}});
  let active = 0;
  async function paidRequest(req, res, compare) {
    let input;
    try {input = validateRequest(req.body);} catch (e) {return res.status(400).json({error: e.message});}
    if (active >= 4) return res.status(503).json({error: 'The app is busy. Please try again shortly.'});
    active++;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    res.on('close', () => controller.abort());
    const send = event => {if (!res.destroyed) res.write(JSON.stringify(event) + '\n');};
    try {
      if (compare) return res.json(await service.compare(input, controller.signal));
      res.set({'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no'});
      res.flushHeaders();
      for await (const event of service.chat(input, controller.signal)) send(event);
      res.end();
    } catch (error) {
      if (res.destroyed) return;
      const message = error instanceof BudgetError ? error.message : error instanceof CitationError ? 'The answer cited a source outside the retrieved records, even after a retry. Please rephrase your question or inspect the retrieved records.' : controller.signal.aborted ? 'The request timed out. Please try again.' : 'Could not complete this request. Please try again.';
      // Do not expose upstream responses, keys, or infrastructure details to clients.
      console.error('RAG request failed:', error.name);
      if (res.headersSent) {send({type: 'error', message}); res.end();}
      else res.status(502).json({error: message});
    } finally {clearTimeout(timer); active--;}
  }
  app.post('/api/chat', limiter, (req, res) => paidRequest(req, res, false));
  app.post('/api/compare', limiter, (req, res) => paidRequest(req, res, true));
  app.use('/api', (req, res) => res.status(404).json({error: 'API route not found.'}));
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  app.use(express.static(dist));
  app.get('/{*path}', (req, res) => res.sendFile(`${dist}/index.html`));
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const badRequest = error instanceof InputError || error.type === 'entity.parse.failed' || error.type === 'entity.too.large';
    res.status(badRequest ? 400 : 500).json({error: badRequest ? 'Invalid request body.' : 'The server could not complete this request.'});
  });
  return app;
}
