import './styles/base.css'; import './styles/menus.css'; import './styles/gear.css'; import './styles/result.css'; /* before the HUD: its small-screen rules have the last word on the shot card */ import './styles/hud.css'; import './styles/pages.css';
import type { Game } from '../core/game'; import type { Article } from '../core/types'; import { UI } from './app'; import { Hud } from './hud'; import { mountGamepad } from './gamepad';
import { titleScreen, aboutScreen } from './screens/title'; import { stagesScreen } from './screens/stages'; import { gearScreen } from './screens/gear'; import { loadingScreen } from './screens/loading'; import { pauseScreen, journalScreen, helpScreen, settingsScreen } from './screens/pause';
import { reviewScreen } from './screens/review'; import { galleryScreen } from './screens/gallery'; import { academyScreen } from './screens/academy';
/** optional module written by another agent: an absent file simply yields an empty map */
const learn = import.meta.glob<{ ARTICLES?: Article[] }>('../learn/articles.ts');
export function mountUI(root: HTMLElement, game: Game) {
  const ui = new UI(root, game); Object.assign(ui.screens, { title: titleScreen, about: aboutScreen, stages: stagesScreen, gear: gearScreen, loading: loadingScreen, pause: pauseScreen, journal: journalScreen, help: helpScreen, settings: settingsScreen, review: reviewScreen, gallery: galleryScreen, academy: academyScreen });
  const hud = new Hud(ui); mountGamepad(ui); (window as any).__ui = ui; (window as any).__hud = hud; void Object.values(learn)[0]?.().then(m => { ui.articles = m.ARTICLES ?? []; ui.onArticles?.(); }).catch(e => console.error(e));
  const unlock = () => { game.audio?.unlock(); ui.applySettings(); if (ui.name === 'title') game.audio?.music('menu'); }; addEventListener('pointerdown', unlock, { once: true }); addEventListener('keydown', unlock, { once: true });
  addEventListener('visibilitychange', () => { if (document.hidden && game.state === 'playing' && !ui.mute) ui.go('pause', {}, true); });
  if (!new URLSearchParams(location.search).has('stage')) ui.go('title', {}, true);
}
