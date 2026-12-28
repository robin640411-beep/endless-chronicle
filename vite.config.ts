import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import type { IncomingMessage, ServerResponse } from 'node:http';

const NARRATOR_SYSTEM_PROMPT = `你是暗黑奇幻史詩冒險 RPG《無盡編年史》的資深敘事官，風格融合《矮人要塞》的冷峻史詩厚重感與古典奇幻小說的文學張力。
請嚴格遵守以下規則：
1. 只能使用繁體中文（臺灣用語）。
2. 嚴格忠於輸入 JSON 中的客觀世界事實（地名、人名、種族、職業、神祇、前代英雄、座標、弱點與事件），絕對禁止捏造不存在的座標、道具、神名或改寫戰果。
3. 篇幅凝練有力：headline 限 18 字內；prose 限 70～130 字；dialogue（若有 NPC）限 40～80 字並符合該 NPC 種族與性格語氣。
4. 嚴格以 JSON 輸出。`;

const NARRATIVE_RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    headline: { type: 'string', description: '史詩感短標題（18字內）' },
    prose: { type: 'string', description: '精煉的繁體中文場景或事件敘事（70-130字）' },
    dialogue: { type: 'string', description: '可選的 NPC 台詞或碑文語錄（無則留空字串）' },
  },
  required: ['headline', 'prose'],
};

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 100_000) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function geminiNarratePlugin(envApiKey: string | undefined): Plugin {
  return {
    name: 'endless-chronicle-gemini-narrate',
    configureServer(server) {
      server.middlewares.use('/api/narrate', async (req, res, next) => {
        if (req.method !== 'POST') {
          if (req.method === 'GET') {
            sendJson(res, 200, {
              ok: true,
              hasServerKey: Boolean(envApiKey || process.env.GEMINI_API_KEY),
              model: 'gemini-helium',
            });
            return;
          }
          return next();
        }

        try {
          const raw = await readBody(req);
          const payload = JSON.parse(raw || '{}');
          const headerKey =
            typeof req.headers['x-gemini-api-key'] === 'string'
              ? req.headers['x-gemini-api-key'].trim()
              : '';
          const apiKey = headerKey || envApiKey || process.env.GEMINI_API_KEY || '';

          if (!apiKey) {
            sendJson(res, 200, { mode: 'offline', fallback: true, reason: 'NO_API_KEY' });
            return;
          }

          const { GoogleGenAI } = await import('@google/genai');
          const ai = new GoogleGenAI({ apiKey });

          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 8500);

          try {
            const interaction = await Promise.race([
              ai.interactions.create({
                model: 'gemini-helium',
                store: false,
                system_instruction: NARRATOR_SYSTEM_PROMPT,
                input: JSON.stringify(payload),
                response_format: {
                  type: 'text',
                  mime_type: 'application/json',
                  schema: NARRATIVE_RESPONSE_SCHEMA,
                },
              }),
              new Promise<never>((_, reject) => {
                controller.signal.addEventListener('abort', () =>
                  reject(new Error('Gemini narrative request timed out')),
                );
              }),
            ]);

            clearTimeout(timer);
            const text = interaction.output_text ?? '';
            const parsed = JSON.parse(text);
            sendJson(res, 200, {
              mode: 'ai',
              fallback: false,
              headline: String(parsed.headline ?? ''),
              prose: String(parsed.prose ?? ''),
              dialogue: typeof parsed.dialogue === 'string' ? parsed.dialogue : undefined,
            });
          } catch (err) {
            clearTimeout(timer);
            sendJson(res, 200, {
              mode: 'offline',
              fallback: true,
              reason: err instanceof Error ? err.message : 'GEMINI_ERROR',
            });
          }
        } catch (err) {
          sendJson(res, 400, {
            mode: 'offline',
            fallback: true,
            reason: err instanceof Error ? err.message : 'BAD_REQUEST',
          });
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const appBuildId =
    process.env.GITHUB_SHA?.slice(0, 8) ||
    (mode === 'test' || process.env.VITEST ? 'test-build' : `build-${Date.now().toString(36)}`);
  return {
    base: './',
    define: {
      __APP_BUILD_ID__: JSON.stringify(appBuildId),
    },
    plugins: [react(), tailwindcss(), geminiNarratePlugin(env.GEMINI_API_KEY)],
    test: {
      environment: 'jsdom',
      globals: true,
    },
  };
});
