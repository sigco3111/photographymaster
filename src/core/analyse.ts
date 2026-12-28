/** Turns the world + a captured frame into PhotoMeta (what is in the picture, how sharp, how exposed). */
import * as THREE from 'three';
import type { Colliders } from './colliders'; import type { PhotoMeta, Subject, SubjectHit } from './types';
const box = new THREE.Box3(), v = new THREE.Vector3(), f = new THREE.Vector3(), d = new THREE.Vector3(), c = new THREE.Vector3(), vel = new THREE.Vector3();
export function subjectHits(subjects: Subject[], cam: THREE.PerspectiveCamera, col: Colliders, o: { focal: number; fNumber: number; sensorH: number; focusDistance: number; shutter: number; panVel: THREE.Vector2 /* rad/s yaw,pitch */; camVel?: THREE.Vector3; /** fisheye corner angle */ fish?: number }): SubjectHit[] {
  cam.updateMatrixWorld(true); const out: SubjectHit[] = []; const view = cam.matrixWorldInverse; const hh = Math.tan(cam.fov * 0.00872665), hw = hh * cam.aspect, corner = Math.hypot(hw, hh), fk = o.fish ? corner / o.fish : 1; const pxPerRad = 1000 / (2 * hh) * fk;
  const proj = (p: THREE.Vector3) => { p.applyMatrix4(cam.projectionMatrix); if (o.fish) { const t = Math.max(1e-4, Math.hypot(p.x * hw, p.y * hh)), k = Math.atan(t) / o.fish * corner / t; p.x *= k; p.y *= k; } };
  for (const s of subjects) {
    if (s.visible && !s.visible()) continue; s.bounds(box); if (box.isEmpty()) continue; box.getCenter(c); const dist = cam.position.distanceTo(c); if (dist > 1500) continue;
    let x0 = 9, y0 = 9, x1 = -9, y1 = -9, behind = 0;
    for (let i = 0; i < 8; i++) { v.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(view); if (v.z > -0.05) { behind++; continue; } proj(v); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); }
    if (behind > 4 || x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1) continue;
    s.focus(f); const fd = f.distanceTo(cam.position); v.copy(f).applyMatrix4(view); if (v.z > 0) continue; const zf = -v.z; proj(v);
    const cx0 = Math.max(-1, x0), cx1 = Math.min(1, x1), cy0 = Math.max(-1, y0), cy1 = Math.min(1, y1); const area = Math.max(1e-6, (x1 - x0) * (y1 - y0)), vis = Math.max(0, (cx1 - cx0) * (cy1 - cy0));
    // occlusion: focus point + two body points
    let occ = 0; const pts = [f.clone(), c.clone(), c.clone().lerp(f, 0.5)]; for (const p of pts) if (col.segment(cam.position.x, cam.position.y, cam.position.z, p.x, p.y, p.z)) occ += 1 / pts.length;
    const A = o.focal / 1000 / o.fNumber, F = o.focal / 1000; const coc = Math.abs(1 - o.focusDistance / zf) * A * F / Math.max(1e-4, o.focusDistance - F) / (o.sensorH / 1000) * 1000 * fk;
    // image-space velocity: subject angular velocity minus the camera pan
    let mx = 0, my = 0; const sv = s.seen?.v; if (s.velocity || sv) { if (s.velocity) s.velocity(vel); else vel.set(0, 0, 0); if (sv && vel.lengthSq() < 0.2 && sv.lengthSq() > 0.12) vel.copy(sv); /* turning on the spot: the body stays, the face does not */ if (o.camVel) vel.sub(o.camVel); const R = d.setFromMatrixColumn(cam.matrixWorld, 0); mx = vel.dot(R) / fd; my = vel.dot(d.setFromMatrixColumn(cam.matrixWorld, 1)) / fd; }
    const motion = Math.hypot(mx + o.panVel.x, my - o.panVel.y) * o.shutter * pxPerRad;
    let facing = 0, lookX: number | undefined; if (s.facing) { s.facing(d); lookX = d.dot(vel.setFromMatrixColumn(cam.matrixWorld, 0)); facing = d.dot(vel.copy(cam.position).sub(f).normalize()); } const act = s.action?.() ?? null;
    out.push({ id: s.id, label: s.label, kind: s.kind, tags: s.tags, interest: s.interest, x: (x0 + 1) / 2, y: (1 - y1) / 2, w: (x1 - x0) / 2, h: (y1 - y0) / 2, focusX: (v.x + 1) / 2, focusY: (1 - v.y) / 2, distance: fd, coverage: vis / 4, inFrame: Math.min(1, vis / area), occlusion: occ, cocPx: coc, motionPx: motion, rateX: mx, rateY: my, facing, lookX, action: act?.name ?? null, trend: act && s.last !== undefined && (!s.last || s.last.name === act.name) /* one thing ending and another beginning is neither */ ? act.intensity - (s.last?.intensity ?? 0) : 0, actionIntensity: act?.intensity ?? 0 });
  }
  return out.sort((a, b) => b.interest * Math.sqrt(b.coverage) * (1 - b.occlusion) - a.interest * Math.sqrt(a.coverage) * (1 - a.occlusion));
}
export function analysePixels(px: Uint8ClampedArray): Pick<PhotoMeta, 'clippedHigh' | 'clippedLow' | 'meanLuma' | 'contrast'> & { hist: number[] } {
  const hist = new Array(64).fill(0); let hi = 0, lo = 0, s = 0, s2 = 0, n = 0;
  for (let i = 0; i < px.length; i += 28) { const l = (px[i] * 0.2126 + px[i + 1] * 0.7152 + px[i + 2] * 0.0722) / 255; hist[Math.min(63, (l * 64) | 0)]++; if (l > 0.985) hi++; if (l < 0.012) lo++; s += l; s2 += l * l; n++; }
  const m = s / n; return { clippedHigh: hi / n, clippedLow: lo / n, meanLuma: m, contrast: Math.sqrt(Math.max(0, s2 / n - m * m)), hist };
}
