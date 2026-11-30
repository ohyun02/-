type TtsMode = 'line' | 'word';

interface PlayAiOptions {
  mode?: TtsMode;
  rate?: number;
  onStart?: () => void;
  onEnd?: () => void;
  onError?: (message: string) => void;
}

const DB_NAME = 'taegugeo_tts_cache_db';
const STORE_NAME = 'clips';

const clientAudioCache = new Map<string, string>();
const clientInFlight = new Map<string, Promise<string>>();
let currentAudio: HTMLAudioElement | null = null;
let latestRequestToken = 0;

function openTtsDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getPersistedClip(cacheKey: string): Promise<string | null> {
  const mem = clientAudioCache.get(cacheKey);
  if (mem) return mem;
  try {
    const db = await openTtsDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(cacheKey);
      req.onsuccess = () => {
        const val = typeof req.result === 'string' ? req.result : null;
        if (val) clientAudioCache.set(cacheKey, val);
        resolve(val);
      };
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function savePersistedClip(cacheKey: string, dataUrl: string): Promise<void> {
  clientAudioCache.set(cacheKey, dataUrl);
  try {
    const db = await openTtsDB();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(dataUrl, cacheKey);
  } catch {
    // Ignore IndexedDB quota/storage failures
  }
}

export function stopAiSpeech() {
  latestRequestToken++;
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.currentTime = 0;
    currentAudio = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}

async function fetchAndCacheClip(cleanText: string, mode: TtsMode): Promise<string> {
  const cacheKey = `${mode}:${cleanText}`;
  const cached = await getPersistedClip(cacheKey);
  if (cached) return cached;

  const existingPromise = clientInFlight.get(cacheKey);
  if (existingPromise) return existingPromise;

  const promise = (async () => {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: cleanText, mode }),
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      throw new Error('TTS_BACKEND_UNAVAILABLE');
    }

    const payload = (await res.json()) as {
      audioBase64?: string;
      mimeType?: string;
      error?: string;
    };

    if (!res.ok || !payload.audioBase64) {
      throw new Error(payload.error || 'AI 음성을 불러올 수 없습니다.');
    }

    const dataUrl = `data:${payload.mimeType || 'audio/wav'};base64,${payload.audioBase64}`;
    await savePersistedClip(cacheKey, dataUrl);
    return dataUrl;
  })().finally(() => {
    clientInFlight.delete(cacheKey);
  });

  clientInFlight.set(cacheKey, promise);
  return promise;
}

function playBrowserSpeechFallback(
  cleanText: string,
  rate: number,
  callbacks: {
    onEnd?: () => void;
    onError?: (message: string) => void;
  }
): boolean {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = 'th-TH';
    utterance.rate = rate;
    const voices = window.speechSynthesis.getVoices();
    const thaiVoice = voices.find((v) => v.lang.toLowerCase().startsWith('th'));
    if (thaiVoice) {
      utterance.voice = thaiVoice;
    }
    utterance.onend = () => callbacks.onEnd?.();
    utterance.onerror = () => {
      callbacks.onError?.('브라우저 음성 재생에 실패했습니다.');
      callbacks.onEnd?.();
    };
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export async function playAiThaiSpeech(rawText: string, options: PlayAiOptions = {}): Promise<void> {
  const { mode = 'line', rate = 1.0, onStart, onEnd, onError } = options;
  const cleanText = rawText.replace(/['"“”‘’]/g, '').trim();
  if (!cleanText) {
    onEnd?.();
    return;
  }

  stopAiSpeech();
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
  const myToken = latestRequestToken;

  try {
    onStart?.();

    const dataUrl = await fetchAndCacheClip(cleanText, mode);
    if (myToken !== latestRequestToken) {
      // Another sound was requested while fetching; clip is now cached for next time
      return;
    }

    const audio = new Audio(dataUrl);
    audio.playbackRate = rate;
    currentAudio = audio;

    audio.onended = () => {
      if (currentAudio === audio) {
        currentAudio = null;
      }
      onEnd?.();
    };
    audio.onerror = () => {
      if (currentAudio === audio) {
        currentAudio = null;
      }
      onError?.('오디오 재생에 실패했습니다.');
      onEnd?.();
    };

    await audio.play();
  } catch (err: unknown) {
    if (myToken !== latestRequestToken) {
      return;
    }
    const rawMsg = err instanceof Error ? err.message : '';
    if (rawMsg === 'TTS_BACKEND_UNAVAILABLE') {
      const usedBrowser = playBrowserSpeechFallback(cleanText, rate, { onEnd, onError });
      if (usedBrowser) return;
      onError?.('정적 배포 환경에서는 AI 음성 서버를 사용할 수 없습니다.');
      onEnd?.();
      return;
    }
    const msg = rawMsg || 'AI 음성 재생 중 오류가 발생했습니다.';
    onError?.(msg);
    onEnd?.();
  }
}
