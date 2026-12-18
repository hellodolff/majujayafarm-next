type CacheEntry = { at: number; data: unknown };
const cache = new Map<string, CacheEntry>();
const TTL_MS = 20_000;

export function invalidateApiCache(prefix = "/api/") {
  for (const key of cache.keys()) if (key.startsWith(prefix)) cache.delete(key);
}

export async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const method = (init.method ?? "GET").toUpperCase();
  const canCache = method === "GET" && !init.body;
  const key = path;
  if (canCache) {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < TTL_MS) return hit.data as T;
  }

  const response = await fetch(path, {
    ...init,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(init.headers ?? {}) },
  });

  if (!response.ok) {
    let message = `${response.status} ${response.statusText}`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      // Non-JSON error body; keep the status text.
    }
    throw new Error(message);
  }

  const data = (await response.json()) as T;
  if (canCache) cache.set(key, { at: Date.now(), data });
  else {
    // Mutation: bust related data cache so next reads are fresh.
    if (path.startsWith("/api/data/")) invalidateApiCache("/api/data/");
    if (path.startsWith("/api/harvest")) { invalidateApiCache("/api/data/"); invalidateApiCache("/api/metrics"); }
    if (path.startsWith("/api/feed-stock")) invalidateApiCache("/api/feed-stock");
    if (path.startsWith("/api/metrics")) invalidateApiCache("/api/metrics");
  }
  return data;
}
