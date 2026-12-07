// Each cubing.js instance serializes searches. This second instance can run alongside the first.
let worker: Worker | undefined;
let sequence = 0;
const requests = new Map<number, { resolve: (value: string) => void; reject: (reason: Error) => void }>();

export function generateInSecondSolver(event: string): Promise<string> {
  if (!worker) {
    worker = new Worker(new URL('./scramble.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const request = requests.get(data.id);
      requests.delete(data.id);
      if (typeof data.text === 'string') request?.resolve(data.text);
      else request?.reject(new Error(data.error));
    };
    worker.onerror = e => {
      for (const request of requests.values()) request.reject(new Error(e.message));
      requests.clear();
      worker?.terminate();
      worker = undefined;
    };
  }
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    worker!.postMessage({ id, event });
    requests.set(id, { resolve, reject });
  });
}
