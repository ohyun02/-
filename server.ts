import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

// In-memory + persistent temp disk cache so already-generated Thai clips never burn quota again
const ttsCache = new Map<string, string>();
const inFlightRequests = new Map<string, Promise<string>>();
const MAX_CACHE_SIZE = 300;
const DISK_CACHE_DIR = path.join(os.tmpdir(), 'taegugeo-tts-cache');

try {
  fs.mkdirSync(DISK_CACHE_DIR, { recursive: true });
} catch {
  // Ignore if temp dir creation fails
}

function getCacheFilePath(cacheKey: string): string {
  const hash = crypto.createHash('sha256').update(cacheKey).digest('hex');
  return path.join(DISK_CACHE_DIR, `${hash}.b64`);
}

function readCachedAudio(cacheKey: string): string | null {
  const mem = ttsCache.get(cacheKey);
  if (mem) return mem;
  try {
    const filePath = getCacheFilePath(cacheKey);
    if (fs.existsSync(filePath)) {
      const data = fs.readFileSync(filePath, 'utf8');
      if (data) {
        ttsCache.set(cacheKey, data);
        return data;
      }
    }
  } catch {
    // Ignore disk cache read errors
  }
  return null;
}

function writeCachedAudio(cacheKey: string, base64Audio: string): void {
  if (ttsCache.size >= MAX_CACHE_SIZE) {
    const firstKey = ttsCache.keys().next().value;
    if (firstKey) ttsCache.delete(firstKey);
  }
  ttsCache.set(cacheKey, base64Audio);
  try {
    fs.writeFileSync(getCacheFilePath(cacheKey), base64Audio, 'utf8');
  } catch {
    // Ignore disk cache write errors
  }
}

function extractErrorInfo(err: unknown): {
  status?: number;
  message: string;
  retryAfterSec?: number;
} {
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : undefined;
  const message = err instanceof Error ? err.message : String(err);

  let retryAfterSec: number | undefined;
  const retryMatch = message.match(/retry in\s+(\d+(?:\.\d+)?)s|"retryDelay"\s*:\s*"(\d+)s"/i);
  if (retryMatch) {
    const num = Number(retryMatch[1] || retryMatch[2]);
    if (Number.isFinite(num) && num > 0) {
      retryAfterSec = Math.ceil(num);
    }
  }

  return { status, message, retryAfterSec };
}

async function generateThaiSpeechAudio(
  cleanText: string,
  mode: 'line' | 'word'
): Promise<string> {
  const styleInstruction =
    mode === 'word'
      ? 'Speak only this single Thai word clearly and naturally with accurate Thai tones, at a comfortable pace for a language learner.'
      : 'Read this Thai sentence naturally and expressively with authentic Thai pronunciation and tones.';

  const callModel = async (model: string) => {
    const response = await ai.models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: cleanText,
              speechMetadata: {
                style: styleInstruction,
              },
            },
          ],
        },
      ],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' },
          },
        },
      },
    });
    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new Error('AI 음성 데이터를 생성하지 못했습니다.');
    }
    return base64Audio;
  };

  try {
    return await callModel('gemini-3.8-flash-lite-tts');
  } catch (primaryErr: unknown) {
    const info = extractErrorInfo(primaryErr);
    const isRateLimit =
      info.status === 429 || info.message.includes('RESOURCE_EXHAUSTED');

    if (isRateLimit) {
      // Short transient retry if delay <= 5s
      if (info.retryAfterSec && info.retryAfterSec <= 5) {
        await new Promise((r) => setTimeout(r, info.retryAfterSec! * 1000));
        return await callModel('gemini-3.8-flash-lite-tts');
      }

      // Try secondary TTS model bucket before returning 429 to user
      try {
        return await callModel('gemini-3.8-flash-tts');
      } catch {
        throw primaryErr;
      }
    }
    throw primaryErr;
  }
}

async function startServer() {
  const app = express();

  const publicSiteDataPath = path.resolve(__dirname, 'public', 'site-data.json');

  if (process.env.NODE_ENV !== 'production') {
    app.get('/api/dev/sync-status', (_req, res) => {
      try {
        if (fs.existsSync(publicSiteDataPath)) {
          const raw = fs.readFileSync(publicSiteDataPath, 'utf8');
          const parsed = JSON.parse(raw) as { syncedAt?: string };
          res.json({
            available: true,
            hasSiteData: true,
            syncedAt: parsed.syncedAt || null,
          });
          return;
        }
      } catch {
        // Ignore parse error on status check
      }
      res.json({ available: true, hasSiteData: false, syncedAt: null });
    });

    app.post('/api/dev/sync-data', express.json({ limit: '50mb' }), (req, res) => {
      try {
        const body = req.body as {
          lessons?: unknown;
          siteConfig?: unknown;
          syncedAt?: string;
        };
        if (!Array.isArray(body?.lessons) || !body?.siteConfig || typeof body.siteConfig !== 'object') {
          res.status(400).json({ error: '유효하지 않은 사이트 데이터 형식입니다.' });
          return;
        }
        const syncedAt =
          typeof body.syncedAt === 'string' && body.syncedAt
            ? body.syncedAt
            : new Date().toISOString();

        fs.mkdirSync(path.dirname(publicSiteDataPath), { recursive: true });
        fs.writeFileSync(
          publicSiteDataPath,
          JSON.stringify(
            {
              version: 2,
              syncedAt,
              lessons: body.lessons,
              siteConfig: body.siteConfig,
            },
            null,
            2
          ),
          'utf8'
        );
        res.json({ ok: true, syncedAt });
      } catch (err) {
        console.error('Failed to sync site-data.json:', err);
        res.status(500).json({ error: '배포용 데이터 파일 저장에 실패했습니다.' });
      }
    });
  }

  // AI Thai Text-to-Speech endpoint using gemini-3.8-flash-lite-tts
  app.post('/api/tts', express.json({ limit: '1mb' }), async (req, res) => {
    try {
      const { text, mode = 'line' } = req.body as {
        text?: string;
        mode?: 'line' | 'word';
      };

      const cleanText = typeof text === 'string' ? text.trim() : '';
      if (!cleanText) {
        res.status(400).json({ error: '읽을 태국어 텍스트가 비어 있습니다.' });
        return;
      }

      if (cleanText.length > 500) {
        res.status(400).json({ error: '한 번에 읽을 수 있는 텍스트 길이를 초과했습니다.' });
        return;
      }

      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({
          error:
            'GEMINI_API_KEY가 설정되지 않았습니다. Settings > Secrets 패널에서 API 키를 확인해 주세요.',
        });
        return;
      }

      const normalizedMode: 'line' | 'word' = mode === 'word' ? 'word' : 'line';
      const cacheKey = `${normalizedMode}:${cleanText}`;
      const cached = readCachedAudio(cacheKey);
      if (cached) {
        res.json({ audioBase64: cached, mimeType: 'audio/wav', cached: true });
        return;
      }

      let pending = inFlightRequests.get(cacheKey);
      if (!pending) {
        pending = generateThaiSpeechAudio(cleanText, normalizedMode).finally(() => {
          inFlightRequests.delete(cacheKey);
        });
        inFlightRequests.set(cacheKey, pending);
      }

      const base64Audio = await pending;
      writeCachedAudio(cacheKey, base64Audio);

      res.json({ audioBase64: base64Audio, mimeType: 'audio/wav', cached: false });
    } catch (err: unknown) {
      const { status, message, retryAfterSec } = extractErrorInfo(err);

      if (
        status === 403 ||
        message.includes('API_KEY_INVALID') ||
        message.includes('PERMISSION_DENIED')
      ) {
        console.warn('TTS auth warning:', status);
        res.status(403).json({
          error:
            'API 키 인증에 실패했습니다. Settings > Secrets 패널에서 GEMINI_API_KEY를 확인해 주세요.',
        });
        return;
      }

      if (status === 429 || message.includes('RESOURCE_EXHAUSTED')) {
        const waitText = retryAfterSec ? `약 ${retryAfterSec}초 후 다시 시도하거나, ` : '';
        console.warn(`TTS rate limit reached (retryAfter=${retryAfterSec ?? '?'}s)`);
        res.status(429).json({
          retryAfterSec,
          error: `무료 API 요금제의 분당 AI 음성 요청 한도를 초과했습니다. ${waitText}Settings > Secrets 패널에서 유료 결제가 연결된 API 키를 선택해 주세요.`,
        });
        return;
      }

      console.error('TTS API error:', { status, message });
      res.status(status && status >= 400 && status < 600 ? status : 500).json({
        error: 'AI 태국어 음성을 생성하는 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
