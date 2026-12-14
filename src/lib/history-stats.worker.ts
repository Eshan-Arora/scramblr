import { scanHistory } from './history-stats';

self.onmessage = async ({ data: { owner, session } }: MessageEvent<{ owner: string; session: string }>) => {
  try {
    self.postMessage(await scanHistory(owner, session));
  } catch {
    self.postMessage(null);
  }
};
