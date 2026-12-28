import { Game } from './core/game'; import { mountUI } from './ui/ui'; import { createAudio } from './audio/audio'; import type { StageId } from './core/types';
const w = window as any, q = new URLSearchParams(location.search), canvas = document.getElementById('gl') as HTMLCanvasElement;
function boot() {
  const game = new Game(canvas); w.__game = game; if (q.get('q')) game.setQuality(q.get('q') as any); if (!q.has('mute')) game.audio = createAudio(); mountUI(document.getElementById('ui')!, game); game.start();
  // direct stage start, used by tools/shot.mjs (sets __ready / __error)
  const s = q.get('stage') as StageId | null; if (s) void game.loadStage(s).then(() => { w.__ready = true; }).catch(e => { console.error(e); w.__error = String(e?.stack ?? e); });
}
try { boot(); } catch (e) { console.error(e); w.__error = String((e as Error)?.stack ?? e); const d = document.createElement('div'); d.className = 'fatal'; d.setAttribute('role', 'alert'); d.textContent = 'Photography Master를 시작할 수 없습니다. WebGL 2와 하드웨어 가속이 켜진 브라우저가 필요합니다.'; document.body.append(d); }
// the system can take the graphics chip away (sleep, driver reset): say so instead of freezing
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault(); w.__manual = true; if (document.querySelector('.fatal')) return; const d = document.createElement('div'), b = document.createElement('button'); d.className = 'fatal'; d.setAttribute('role', 'alertdialog'); d.setAttribute('aria-label', '그래픽 중단');
  d.textContent = '컴퓨터가 그래픽을 중단했습니다. 진행 상황은 저장되었습니다.'; b.type = 'button'; b.textContent = '게임 다시 불러오기'; b.onclick = () => location.reload(); d.append(b); document.exitPointerLock?.(); document.body.append(d); b.focus();
});
