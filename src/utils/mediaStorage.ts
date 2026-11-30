const DB_NAME = 'taegugeo_media_db';
const STORE_NAME = 'videos';
const DB_VERSION = 1;

function openMediaDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveMediaFile(file: File, prefix: 'vid' | 'aud'): Promise<string> {
  const db = await openMediaDB();
  const key = `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.put(file, key);
    req.onsuccess = () => resolve(`idb://${key}`);
    req.onerror = () => reject(req.error);
  });
}

export function saveVideoFile(file: File): Promise<string> {
  return saveMediaFile(file, 'vid');
}

export function saveAudioFile(file: File): Promise<string> {
  return saveMediaFile(file, 'aud');
}

export async function resolveMediaUrl(
  mediaUrl: string
): Promise<{ url: string; mimeType?: string; revoke?: () => void }> {
  if (!mediaUrl.startsWith('idb://')) {
    return { url: mediaUrl };
  }
  const key = mediaUrl.replace('idb://', '');
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => {
      const blob = req.result as Blob | undefined;
      if (!blob) {
        resolve({ url: '' });
        return;
      }
      const objectUrl = URL.createObjectURL(blob);
      resolve({
        url: objectUrl,
        mimeType: blob.type || undefined,
        revoke: () => URL.revokeObjectURL(objectUrl),
      });
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getMediaBlob(mediaUrl: string): Promise<Blob | null> {
  if (!mediaUrl.startsWith('idb://')) return null;
  const key = mediaUrl.replace('idb://', '');
  const db = await openMediaDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.get(key);
    req.onsuccess = () => resolve((req.result as Blob | undefined) ?? null);
    req.onerror = () => reject(req.error);
  });
}

let activeUploadedAudio: HTMLMediaElement | null = null;
let activeRevokeFn: (() => void) | undefined;

export function stopUploadedAudio(): void {
  if (activeUploadedAudio) {
    activeUploadedAudio.pause();
    activeUploadedAudio.currentTime = 0;
    activeUploadedAudio = null;
  }
  if (activeRevokeFn) {
    activeRevokeFn();
    activeRevokeFn = undefined;
  }
}

export async function playUploadedAudio(
  audioUrl: string,
  callbacks?: {
    onStart?: () => void;
    onEnd?: () => void;
    onError?: (message: string) => void;
  }
): Promise<void> {
  if (!audioUrl) return;
  stopUploadedAudio();

  try {
    callbacks?.onStart?.();
    const { url, mimeType, revoke } = await resolveMediaUrl(audioUrl);
    if (!url) {
      callbacks?.onError?.('업로드된 사운드 파일을 찾을 수 없습니다.');
      callbacks?.onEnd?.();
      return;
    }

    const cleanup = (mediaEl: HTMLMediaElement) => {
      if (activeUploadedAudio === mediaEl) {
        activeUploadedAudio = null;
      }
      if (activeRevokeFn === revoke) {
        activeRevokeFn?.();
        activeRevokeFn = undefined;
      } else {
        revoke?.();
      }
      callbacks?.onEnd?.();
    };

    const startMediaElement = (useDetachedVideo: boolean): Promise<void> =>
      new Promise((resolve, reject) => {
        let mediaEl: HTMLMediaElement;
        if (useDetachedVideo) {
          // Off-DOM detached video element plays only the audio track without rendering any video frames
          const v = document.createElement('video');
          v.playsInline = true;
          v.preload = 'auto';
          v.src = url;
          mediaEl = v;
        } else {
          mediaEl = new Audio(url);
        }

        activeUploadedAudio = mediaEl;
        activeRevokeFn = revoke;

        let started = false;
        const handlePreStartFailure = (err: unknown) => {
          mediaEl.onended = null;
          mediaEl.onerror = null;
          mediaEl.pause();
          reject(err);
        };

        mediaEl.onended = () => cleanup(mediaEl);
        mediaEl.onerror = () => {
          if (!started) {
            handlePreStartFailure(new Error('media-load-error'));
          } else {
            callbacks?.onError?.('사운드 파일을 재생할 수 없습니다.');
            cleanup(mediaEl);
          }
        };

        mediaEl
          .play()
          .then(() => {
            started = true;
            resolve();
          })
          .catch((err) => {
            if (!started) {
              handlePreStartFailure(err);
            } else {
              callbacks?.onError?.('사운드 파일 재생에 실패했습니다.');
              cleanup(mediaEl);
            }
          });
      });

    const isMp4 =
      mimeType === 'video/mp4' || /\.mp4(\?|$)/i.test(audioUrl);

    try {
      await startMediaElement(false);
    } catch {
      if (isMp4) {
        // Fallback to detached video element for browsers where <audio> rejects video/mp4
        await startMediaElement(true);
      } else {
        throw new Error('audio-playback-failed');
      }
    }
  } catch {
    stopUploadedAudio();
    callbacks?.onError?.('사운드 파일 재생에 실패했습니다.');
    callbacks?.onEnd?.();
  }
}
