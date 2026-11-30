import { prepareScramble } from '../scrambles';
import { savedEvent, defaultEvent } from './events';

export class ScrambleHistory {
  event = $state(defaultEvent);
  private history = $state<{ text: string; solveId?: string }[]>([]);
  position = $state(-1);
  busy = $state(false);
  failed = $state(false);
  readonly current = $derived(this.history[this.position]);
  readonly text = $derived(this.current?.text ?? '…');
  private next?: ReturnType<typeof prepareScramble>;

  constructor(private readonly page: string, initial = savedEvent(page)) {
    this.event = initial;
  }

  select(event: typeof this.event, restart = false) {
    if (!restart && event.id === this.event.id) return;
    this.event = event;
    if (this.page !== 'timer') try { localStorage.setItem('scramblr.event.' + this.page, event.id); } catch { /* Keep the choice for this visit. */ }
    this.history = [];
    this.position = -1;
    this.failed = this.busy = false;
    this.next = undefined;
    void this.advance();
  }

  previous() {
    if (!this.busy && this.position > 0) {
      this.position--;
      this.failed = false;
    }
  }

  async advance() {
    if (this.busy) return;
    if (this.position + 1 < this.history.length) {
      this.position++;
      this.failed = false;
      return;
    }
    this.busy = true;
    const pending = this.next ??= prepareScramble(this.event.id);
    const result = await pending;
    if (this.next !== pending) return;
    this.failed = Boolean(result.error);
    if (result.text !== undefined) {
      this.history.push({ text: result.text });
      this.position = this.history.length - 1;
    }
    this.next = prepareScramble(this.event.id);
    this.busy = false;
  }

  dispose() { this.next = undefined; }
}
