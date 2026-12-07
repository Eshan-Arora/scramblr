import { generateScramble } from './generate-scramble';

self.onmessage = async ({ data: { id, event } }) => {
  try { self.postMessage({ id, text: await generateScramble(event) }); }
  catch (error) { self.postMessage({ id, error: String(error) }); }
};
