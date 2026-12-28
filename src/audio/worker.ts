import { render } from './bank.ts';
const w = self as unknown as { onmessage: (e: MessageEvent<string>) => void; postMessage(m: unknown, t: Transferable[]): void };
w.onmessage = e => { let out = null; try { out = render(e.data); } catch (err) { console.error('audio render', e.data, err); } w.postMessage({ key: e.data, out }, out ? out.ch.map(c => c.buffer) : []); };
