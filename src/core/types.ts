/**
 * SHARED CONTRACTS. Every module codes against this file. Units: metres, seconds, radians. +Y up.
 * Determinism rule: world state may ONLY advance through update(dt) — never read performance.now()/Date.now()
 * for animation. The photo capture re-renders the world many times inside one shutter interval with tiny dt's.
 */
import type * as THREE from 'three';
import type { Rng } from './rng';
import type { Colliders } from './colliders';

export type StageId = 'sports' | 'street' | 'nature' | 'hipster' | 'wildlife' | 'reporter' | 'food' | 'event';

// ---------- gear ----------
export type SensorFormat = 'phone' | '1inch' | 'mft' | 'apsc' | 'fullframe' | 'medium' | '6x6' | 'instant' | 'action';
export type CameraClass = 'mirrorless' | 'dslr' | 'rangefinder' | 'slr-film' | 'tlr' | 'medium' | 'compact' | 'phone' | 'instant' | 'action';
export type ExposureMode = 'AUTO' | 'P' | 'A' | 'S' | 'M';
export type FocusMode = 'AF-S' | 'AF-C' | 'MF';
export interface CameraBody {
  id: string; name: string; maker: string; cls: CameraClass; format: SensorFormat;
  sensorW: number; sensorH: number;            // mm, landscape orientation
  megapixels: number; year: number; blurb: string; strengths: string[]; weaknesses: string[];
  isoMin: number; isoMax: number; isoNative: number; /** noise at ISO 1600 relative to modern FF = 1 */ noise: number;
  dynamicRange: number;                        // stops
  shutterMin: number; shutterMax: number;      // seconds: slowest (e.g. 30), fastest (e.g. 1/8000)
  fps: number; buffer: number; af: 'none' | 'contrast' | 'phase' | 'eye-tracking'; afSpeed: number; // 0..1
  ibis: number;                                // stops of stabilisation
  finder: 'evf' | 'ovf' | 'rangefinder' | 'waist' | 'screen'; modes: ExposureMode[];
  film?: string;                               // film stock look id if film camera
  fixedLens?: string;                          // lens id when not interchangeable
  mounts: string[]; weight: number;            // grams
  shutterSound: 'mirrorless' | 'dslr' | 'leaf' | 'film-slr' | 'phone' | 'instant' | 'rangefinder' | 'medium';
  color: string; accent: string; price: number;
  shape: { w: number; h: number; d: number; hump: boolean; grip: number }; // for the 3D preview, in mm
}
export type LensClass = 'fisheye' | 'ultrawide' | 'wide' | 'standard' | 'portrait' | 'macro' | 'tele' | 'supertele' | 'zoom' | 'tilt-shift' | 'vintage' | 'fixed';
export interface Lens {
  id: string; name: string; maker: string; cls: LensClass; mounts: string[];
  fMin: number; fMax: number;                  // focal range mm (equal for a prime)
  apWide: number; apTele: number; apMin: number; // widest aperture at each zoom end; smallest aperture (e.g. 22)
  minFocus: number;                            // metres
  blades: number; stabil: number;              // stops
  distortion: number; vignette: number; ca: number; flare: number; sharp: number; swirl: number; // 0..1 character (distortion signed)
  weight: number; length: number; diameter: number; blurb: string; bestFor: StageId[]; price: number;
}
export interface CameraSettings {
  mode: ExposureMode; focusMode: FocusMode;
  focal: number; aperture: number; shutter: number; iso: number; autoIso: boolean; ev: number;
  focusDistance: number;                       // metres
  look: string;                                // film/picture look id (see data/looks.ts)
  orientation: 'landscape' | 'portrait'; burst: boolean; grid: boolean; histogram: boolean; peaking: boolean; level: boolean;
  /** white balance in kelvin; 5500 = daylight = untouched colours */ wb?: number;
  /** on a tripod: no shake, slow shutter speeds in the automatic modes */ tripod?: boolean; /** neutral density filter, stops */ nd?: number; /** polarizing filter */ polar?: boolean;
  flash: boolean; aspect: number;              // w/h of the final frame in landscape orientation
}
export interface GearState { body: CameraBody; lens: Lens; settings: CameraSettings }

// ---------- subjects & photos ----------
export type SubjectKind = 'person' | 'animal' | 'object' | 'food' | 'landmark' | 'plant' | 'vehicle' | 'sign';
export interface Subject {
  id: string; label: string; kind: SubjectKind;
  /** free tags used by missions, e.g. 'player','ball','striker','neon','elephant','calf' */
  tags: string[];
  /** 0..1 how interesting on its own */ interest: number;
  /** world-space bounding box. MUST be cheap (update a cached box). */
  bounds(out: THREE.Box3): THREE.Box3;
  /** best focus point (eye/head/centre) */ focus(out: THREE.Vector3): THREE.Vector3;
  /** unit forward vector if it has a face/front */ facing?(out: THREE.Vector3): THREE.Vector3;
  velocity?(out: THREE.Vector3): THREE.Vector3;
  /** the "decisive moment": current action and how close to its peak (0..1) */
  action?(): { name: string; intensity: number } | null; /** measured head movement, for people who turn on the spot */ seen?: { p: THREE.Vector3; v: THREE.Vector3; t: number }; /** the action a tenth of a second ago; tells a moment that builds from one that fades */ last?: { name: string; intensity: number } | null;
  visible?(): boolean;
  /** object root, ignored by the occlusion ray against itself */ root?: THREE.Object3D;
}
export interface SubjectHit {
  id: string; label: string; kind: SubjectKind; tags: string[]; interest: number;
  /** normalised frame coords, 0,0 = top-left */ x: number; y: number; w: number; h: number; focusX: number; focusY: number;
  distance: number; coverage: number;          // fraction of the frame area
  inFrame: number;                             // 0..1 fraction of the box inside the frame
  occlusion: number;                           // 0 visible .. 1 hidden
  cocPx: number;                               // blur at the subject, px on a 1000px-high frame
  motionPx: number; /** speed across the view, rad/s to the right and up, before any camera swing */ rateX?: number; rateY?: number;                            // motion blur, same units
  facing: number;                              // -1 looking away .. 1 looking into the lens
  /** facing direction across the frame: -1 left .. 1 right */ lookX?: number;
  action: string | null; actionIntensity: number; /** above 0 the moment is still building, below 0 it is fading */ trend?: number; 
}
export interface ScorePart { key: 'subject' | 'focus' | 'exposure' | 'composition' | 'moment' | 'light' | 'technique'; label: string; score: number; weight: number; comment: string; tip?: string }
export interface PhotoScore { total: number; stars: number; parts: ScorePart[]; headline: string; critique: string; badges: string[]; missions: string[]; /** how the photo did against one mission, condition by condition */ task?: MissionTry }
export interface MissionTry { id: string; title: string; ok: boolean; /** not the player's current mission, but this photo comes close */ other?: boolean; /** further missions the same photo passed */ also?: string[]; parts: { ok: boolean; why: string }[] }
export interface PhotoMeta {
  id: string; stage: StageId; takenAt: number; bodyId: string; lensId: string;
  bodyName: string; lensName: string; focal: number; focalEq: number; aperture: number; shutter: number; iso: number; ev: number;
  mode: ExposureMode; /** ISO was locked by hand */ fixedIso?: boolean; look: string; /** kelvin */ wb?: number; w: number; h: number; focusDistance: number;
  /** stops over(+)/under(-) versus a correct exposure */ exposureError: number;
  clippedHigh: number; clippedLow: number; meanLuma: number; contrast: number; tilt: number; shakePx: number; /** camera pan during the exposure, px on a 1000px-high frame */ panPx?: number;
  hits: SubjectHit[]; /** id of the subject the player focused on */ aim?: string; /** that subject was being followed */ locked?: boolean; tripod?: boolean;
}
export interface Photo { meta: PhotoMeta; score: PhotoScore; blob: Blob; thumb: string /* data url */ }

// ---------- missions & learning ----------
export interface Mission {
  id: string; title: string; brief: string;
  /** shown progressively if the player asks for help */ hints: [string, string, string];
  /** teaching point, 1-2 sentences */ lesson: string;
  /** learning article id */ article?: string;
  recommended?: { focal?: [number, number]; aperture?: [number, number]; shutter?: [number, number]; /** Brightness, in stops; read from the last hint when missing */ ev?: number };
  xp: number;
  /** pure evaluation on photo metadata; returns pass + one-line reason */
  check(m: PhotoMeta, s: PhotoScore): { ok: boolean; why: string; parts?: { ok: boolean; why: string }[] };
  /** optional where-to-go marker */ target?(ctx: StageInstance): THREE.Vector3 | null;
}
export interface Article { id: string; title: string; category: 'exposure' | 'lens' | 'composition' | 'light' | 'genre' | 'gear' | 'ethics'; minutes: number; summary: string; body: string /* safe html */; demo?: 'triangle' | 'aperture' | 'shutter' | 'iso' | 'focal' | 'composition' | 'sensor' }

// ---------- stage ----------
export interface EnvSpec {
  /** scene-referred light level: EV100 at which the scene looks correctly exposed */ ev100: number;
  /** wind strength 0..1 */ wind: number; wetness: number;
  ambience: string; // audio ambience id == stage id
  reverb: number;
}
export interface StageContext {
  scene: THREE.Scene; renderer: THREE.WebGLRenderer; camera: THREE.PerspectiveCamera;
  rng: Rng; colliders: Colliders; quality: Quality;
  /** register photographable things */ addSubject(s: Subject): void;
  /** per-frame callback registry (alternative to StageInstance.update) */ onUpdate(fn: (dt: number, t: number) => void): void;
  /** loading progress 0..1 + flavour text. Awaiting it yields to the browser so the loading bar moves. */
  progress(p: number, label: string): Promise<void>;
  /** live player position (read only) */ player: PlayerView;
  /** positional one-shot / loop sounds; safe no-op if audio is missing */
  sound(id: string, pos?: THREE.Vector3, opts?: { volume?: number; loop?: boolean; rate?: number; /** begin a tune here, in seconds */ start?: number }): { /** where a recorded track is, in seconds; null while it is not playing */ time?(): number | null; stop(): void; move(p: THREE.Vector3): void };
  toast(msg: string): void;
}
export interface PlayerView { position: THREE.Vector3; forward: THREE.Vector3; aiming: boolean; crouch: boolean; speed: number; /** 0..1 how noticeable, used by animals */ noise: number }
export interface StageInstance {
  spawn: { x: number; z: number; yaw: number };
  env: EnvSpec;
  /** terrain height; colliders handle walls */ groundHeight(x: number, z: number): number; /** places the camera behind the photographer must not float into, such as a packed stand */ noCamera?(x: number, z: number): boolean;
  /** soft world limits (player is clamped) */ bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  surface?(x: number, z: number): 'asphalt' | 'grass' | 'wood' | 'gravel' | 'water' | 'snow' | 'sand' | 'tile';
  update(dt: number, t: number): void;
  /** named viewpoints for automated screenshots and for the "take me there" help */
  viewpoints: { name: string; x: number; y?: number; z: number; yaw: number; pitch: number; fov?: number }[];
  dispose?(): void;
}
export interface StageDef {
  id: StageId; title: string; genre: string; place: string; time: string; tagline: string; description: string;
  /** css gradient colours for the menu card */ palette: [string, string, string];
  difficulty: 1 | 2 | 3; unlockXp: number;
  recommendedLenses: string[]; learn: string[]; // article ids
  missions: Mission[];
  build(ctx: StageContext): Promise<StageInstance>;
}
export interface Quality { level: 'low' | 'medium' | 'high' | 'ultra'; pixelRatio: number; shadowSize: number; ao: boolean; density: number /* 0.3..1.5 instancing multiplier */; captureSamples: number; captureHeight: number; realtimeDof: boolean }
