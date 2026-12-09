import { generateScramble } from './generate-scramble';

self.onmessage = async ({ data: { event } }) => {
  try { self.postMessage({ text: await generateScramble(event) }); }
  catch (error) { self.postMessage({ error: String(error) }); }
};
