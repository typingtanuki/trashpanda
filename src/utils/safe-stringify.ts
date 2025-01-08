export function safeStringify(
  data: unknown,
  replacer?: null,
  space?: number,
): string {
  const stringified = JSON.stringify(data, replacer, space);
  if (stringified) {
    return stringified;
  }
  return String(data);
}
