import type { StageId } from '../core/types'; import { h } from './dom';
/** pictures taken inside the game, 1080x720. To replace one, copy a new photo over the file. */
const URLS: Record<StageId, string> = {
  street: new URL('./photos/street.webp', import.meta.url).href, sports: new URL('./photos/sports.webp', import.meta.url).href, nature: new URL('./photos/nature.webp', import.meta.url).href, hipster: new URL('./photos/hipster.webp', import.meta.url).href,
  wildlife: new URL('./photos/wildlife.webp', import.meta.url).href, reporter: new URL('./photos/reporter.webp', import.meta.url).href, food: new URL('./photos/food.webp', import.meta.url).href, event: new URL('./photos/event.webp', import.meta.url).href,
};
export const stagePhoto = (id: StageId, cls = 'art'): HTMLImageElement => h('img', { class: cls, src: URLS[id], alt: '', width: 1080, height: 720, draggable: 'false' }) as HTMLImageElement;
