export function pickOne<T>(values: T[]): T {
  // eslint-disable-next-line sonarjs/pseudo-random
  const j = Math.floor(Math.random() * values.length);
  return values[j];
}

export function shuffle<T>(list: T[]): void {
  for (let i = list.length - 1; i > 0; i--) {
    // eslint-disable-next-line sonarjs/pseudo-random
    const j = Math.floor(Math.random() * (i + 1));
    const a = list[i];
    const b = list[j];
    list[j] = a;
    list[i] = b;
  }
}

export function removeValue<T>(list: T[], value: T): T[] {
  const out: T[] = [];
  for (const v of list) {
    if (v !== value) {
      out.push(v);
    }
  }
  return out;
}
