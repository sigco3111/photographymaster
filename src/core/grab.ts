/** One lost file must not stop a whole stage: every download is tried a few times, with a growing pause. */
export async function retry<T>(f: () => Promise<T>, tries = 4): Promise<T> { for (let i = 1; ; i++) try { return await f(); } catch (e) { if (i >= tries) throw e instanceof Error ? e : new Error('A file could not be downloaded'); await new Promise(r => setTimeout(r, 250 * 3 ** (i - 1))); } }
export const grab = (url: string) => retry(async () => { const r = await fetch(url); if (!r.ok) throw new Error('missing file ' + url); return r.arrayBuffer(); });
