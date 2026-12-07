// Without punctuation the final four digits are seconds and hundredths (MSScc).
export function parseTypedTime(input: string): number | undefined {
  const text = input.trim();
  let hundredths: number;
  if (/^\d+$/.test(text)) {
    hundredths = Number(text.slice(0, -4)) * 6000 + Number(text.slice(-4));
  } else {
    const match = /^(?:(\d+):)?(\d+)(?:\.(\d{1,2}))?$/.exec(text);
    if (!match || (match[1] && Number(match[2]) >= 60)) return;
    hundredths = Number(match[1] ?? 0) * 6000 + Number(match[2]) * 100
      + Number((match[3] ?? '').padEnd(2, '0'));
  }
  const ms = hundredths * 10;
  return Number.isSafeInteger(ms) && ms > 0 ? ms : undefined;
}
