export function formatTimeline(sec?: number): string {
  if (sec === undefined || sec === null || !Number.isFinite(sec) || sec < 0) {
    return '';
  }
  const rounded = Math.round(sec * 10) / 10;
  const hrs = Math.floor(rounded / 3600);
  const mins = Math.floor((rounded % 3600) / 60);
  const secsFloat = Math.round((rounded % 60) * 10) / 10;
  const wholeSecs = Math.floor(secsFloat);
  const tenths = Math.round((secsFloat - wholeSecs) * 10);

  const secStr = `${wholeSecs.toString().padStart(2, '0')}${tenths > 0 ? `.${tenths}` : ''}`;
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secStr}`;
  }
  return `${mins}:${secStr}`;
}

export function parseTimelineInput(raw: string): number | undefined {
  const cleaned = raw.trim().replace(/[초sS]+$/g, '').trim();
  if (!cleaned) return undefined;

  if (cleaned.includes(':')) {
    const parts = cleaned.split(':').map((p) => p.trim());
    if (parts.length < 2 || parts.length > 3 || parts.some((p) => p === '')) {
      return undefined;
    }
    const nums = parts.map((p) => Number(p));
    if (nums.some((n) => !Number.isFinite(n) || n < 0)) {
      return undefined;
    }
    if (parts.length === 2) {
      const [mins, secs] = nums;
      if (secs >= 60) return undefined;
      return Math.round((mins * 60 + secs) * 10) / 10;
    }
    const [hrs, mins, secs] = nums;
    if (mins >= 60 || secs >= 60) return undefined;
    return Math.round((hrs * 3600 + mins * 60 + secs) * 10) / 10;
  }

  const val = Number(cleaned);
  if (!Number.isFinite(val) || val < 0) return undefined;
  return Math.round(val * 10) / 10;
}
