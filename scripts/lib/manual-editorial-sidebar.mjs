export function mergeEditorialSidebar(previous, incoming) {
  const replacements = new Map(incoming.map((entry) => [entry.slug, entry]));
  const existing = new Set(previous.map((entry) => entry.slug));
  return [
    ...previous.map((entry) => replacements.get(entry.slug) ?? entry),
    ...incoming.filter((entry) => !existing.has(entry.slug)),
  ];
}
