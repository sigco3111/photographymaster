/** First-run tour: walk, raise, zoom, focus, shoot, settings, mission. It never touches the player's settings. Each step completes by doing it. Backspace skips. */
import type { UI } from './app'; import { h, fill, kbd, icon, btn } from './dom';
interface Step { title: string; text: string; touch?: string; keys: string[]; done: () => boolean; enter?: () => void }
export class Tour {
  el = h('section', { class: 'slip tour', 'aria-live': 'polite' }); active = false; private i = -1; private steps: Step[] = []; private hold = 0; private shots = 0; private d0 = 0; private y0 = 0; private f0 = 50; private set0 = ''; private t = 0;
  constructor(private ui: UI) {
    const g = ui.game; this.el.hidden = true; g.on('photo', () => { this.shots++; }); const p = g.player, s = () => g.gear.settings, own = () => { /* only what the player sets: the automatic values move all the time */ const q = s(), m = q.mode; return [m, m === 'A' || m === 'M' ? q.aperture : '', m === 'S' || m === 'M' ? q.shutter : '', q.autoIso ? '' : q.iso, q.ev].join(); };
    this.steps = [
      { title: 'Take a walk', text: '몇 걸음 걸어보세요. 마우스를 움직여 둘러보세요. 트랙패드에서는 두 손가락으로 밀면 됩니다.', touch: '왼쪽을 드래그하면 걷고, 오른쪽을 드래그하면 둘러봅니다.', keys: ['W', 'A', 'S', 'D'], enter: () => { this.d0 = g.store.data.stats.distance; this.y0 = p.yaw; }, done: () => g.store.data.stats.distance - this.d0 > 4 || p.aiming || this.shots > 0 },
      { title: '카메라 들기', text: '오른쪽 클릭 또는 F. 다시 내릴 때도 같습니다.', touch: '카메라 버튼을 누르세요.', keys: ['오른쪽 클릭', 'F'], done: () => p.aiming && p.aimBlend > 0.9 },
      { title: '줌인', text: 'Turn the mouse wheel, or hold + and \u2212. On a trackpad, slide two fingers up or down.', touch: 'Pinch the picture to zoom.', keys: ['스크롤', '+', '\u2212'], enter: () => { this.f0 = s().focal; }, done: () => g.gear.lens.fMin === g.gear.lens.fMax || Math.abs(Math.log(s().focal / this.f0)) > 0.12 },
      { title: '초점 고정', text: '작은 사각형을 사람 위에 두고 Shift를 누르세요. 이제 초점이 그 사람을 따라갑니다. 다시 Shift를 누르면 놓습니다.', touch: '사진 속 사람을 탭하세요. 초점이 그 사람을 따라갑니다. 초록색이면 선명합니다.', keys: ['Shift'], done: () => p.aiming && (g.view.half && g.view.focusOk || !!g.view.lock || ui.touch && g.view.focusOk) || this.shots > 0 },
      { title: '사진 찍기', text: '클릭. 걸으면서도 됩니다. 카메라가 저절로 올라옵니다. 누르고 있으면 먼저 겨누고, 놓으면 찍힙니다.', touch: '셔터 버튼을 누르세요.', keys: ['클릭'], done: () => this.shots > 0 },
      { title: '설정 바꾸기', text: '오른쪽에 카메라가 있습니다. 각 숫자 옆의 두 키로 바꿉니다. Q와 E를 눌러보세요. 무엇을 고를지 모르겠다면 Tab을 눌러 원하는 것을 고르면 카메라가 스스로 맞춥니다.', touch: '사진 아래 숫자를 탭하면 바꿀 수 있습니다.', keys: ['Q', 'E', 'Tab'], enter: () => { this.set0 = own(); }, done: () => ui.touch || !!(window as any).__hud?.panel.open || own() !== this.set0 },
      { title: '카메라 내리기', text: 'F 또는 Esc를 누르면 다시 걷습니다. 언제든 됩니다.', touch: '카메라 버튼을 다시 누르세요.', keys: ['F', 'Esc'], done: () => !p.aiming && p.aimBlend < 0.2 },
      { title: '이게 전부입니다', text: '이제 아래의 미션을 하세요. H는 힌트, J는 전체 미션, G는 다른 카메라나 렌즈입니다.', touch: '이제 바로 아래의 미션입니다. 물음표를 누르면 힌트가 나옵니다.', keys: ['H', 'J'], enter: () => { this.t = 0; }, done: () => this.t > 9 },
    ];
  }
  maybeStart() { if (!this.ui.local.tour) this.start(); }
  start() { this.active = true; this.shots = 0; this.i = -1; this.el.hidden = false; this.next(); }
  skip() { if (this.active) this.finish(); }
  private finish() { this.active = false; this.el.hidden = true; this.ui.local.tour = true; this.ui.game.store.data.seenIntro = true; this.ui.game.store.save(); this.ui.save(); }
  private next() { this.i++; const s = this.steps[this.i]; if (!s) { this.finish(); return; } s.enter?.(); this.hold = 0; const T = this.ui.touch; this.el.classList.remove('ok'); fill(this.el, h('div', { class: 'tour-p', role: 'img', 'aria-label': `Step ${this.i + 1} of ${this.steps.length}` }, this.steps.map((_, k) => h('i', { class: k < this.i ? 'd' : k === this.i ? 'c' : '' }))), h('h3', null, s.title), T ? null : h('p', { class: 'tour-k' }, kbd(...s.keys)), h('p', null, T ? s.touch ?? s.text : s.text), T ? btn('튜토리얼 건너뛰기', () => this.skip(), { kind: 'quiet' }) : h('p', { class: 'slip-f' }, h('span', { class: 'tour-s' }, kbd('⌫'), '튜토리얼 건너뛰기')), h('span', { class: 'tour-ok' }, icon('check', 22))); }
  update(dt: number) { if (!this.active) return; this.t += dt; const s = this.steps[this.i]; if (this.hold) { this.hold -= dt; if (this.hold <= 0) this.next(); return; } if (s?.done()) { this.hold = 0.7; this.el.classList.add('ok'); if (this.i < this.steps.length - 1) this.ui.game.audio?.ui('success'); } }
}
