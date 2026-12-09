export type ImageVersion = {
  id: string;
  title: string;
  preview: string;
  parentId: string;
  tags: string[];
  collection: string;
  prompt: string;
  createdAt: string;
};

export function parseVersion(meta: Record<string, unknown>, item: { id: string; title: string; preview?: string | null; createdAt?: string }): ImageVersion {
  const tags = Array.isArray(meta.tags) ? meta.tags.filter((tag): tag is string => typeof tag === "string") : [];
  return {
    id: item.id,
    title: item.title,
    preview: item.preview || "",
    parentId: typeof meta.parentId === "string" ? meta.parentId : "",
    tags,
    collection: typeof meta.collection === "string" ? meta.collection : "",
    prompt: typeof meta.prompt === "string" ? meta.prompt : item.title,
    createdAt: item.createdAt || "",
  };
}

export function versionChain(items: ImageVersion[], id: string) {
  const byId = new Map(items.map((item) => [item.id, item]));
  const start = byId.get(id);
  if (!start) return [];
  const root = start.parentId && byId.has(start.parentId) ? start.parentId : start.id;
  return items.filter((item) => item.id === root || item.parentId === root).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export function searchImages(items: ImageVersion[], query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return items;
  return items.filter((item) => {
    const hay = `${item.title} ${item.prompt} ${item.tags.join(" ")} ${item.collection}`.toLowerCase();
    return words.every((word) => hay.includes(word));
  });
}

export function addVersion(previous: ImageVersion, next: Omit<ImageVersion, "parentId">): ImageVersion {
  const root = previous.parentId || previous.id;
  return { ...next, parentId: root, tags: [...new Set([...previous.tags, ...next.tags])] };
}
