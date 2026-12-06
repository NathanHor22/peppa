import { useSyncExternalStore } from 'react';
import type { FindId, ObjectId } from './data';
import type { PhoneMode } from './screen';

export type SceneId =
  | 'hello'
  | 'problem'
  | 'camera'
  | 'teacher'
  | 'guardian'
  | 'one'
  | 'snap'
  | 'finds'
  | 'careful'
  | 'quest'
  | 'today'
  | 'film'
  | 'inside'
  | 'dream'
  | 'close';

/** Parts of the prototype the "Inside" section steps through, in order. */
export const PARTS = ['screen', 'shutter', 'camera', 'chip', 'memory', 'audio', 'battery'] as const;
export type PartId = (typeof PARTS)[number];

/** What Peppa's screen is showing right now. */
export type ScreenMode =
  | 'eyes'
  | 'nice'
  | 'thinking'
  | 'name'
  | 'lesson'
  | 'turn'
  | 'menu'
  | 'grid'
  | 'quest'
  | 'careful'
  | 'calling'
  | 'sos';

export interface StageState {
  scene: SceneId;
  selected: ObjectId;
  screen: ScreenMode;
  screenFind: FindId | null;
  /** performance.now() of the last snap, used for the squash and the lock-on ring */
  snapAt: number;
  phone: PhoneMode;
  phoneAt: number;
  pointer: { x: number; y: number };
  reducedMotion: boolean;
  /** How far the visitor has turned the prototype, in radians. */
  turn: number;
  /** The part highlighted in the exploded view. */
  part: PartId;
  /** The visitor has flipped the camera module open on its hinge. */
  flip: boolean;
}

const FOUND_KEY = 'peppa-finds-v1';

function readFound(): FindId[] {
  try {
    const raw = localStorage.getItem(FOUND_KEY);
    const parsed = raw ? (JSON.parse(raw) as FindId[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

let state: StageState = {
  scene: 'hello',
  selected: 'bottle',
  screen: 'eyes',
  screenFind: null,
  snapAt: -1e9,
  phone: 'idle',
  phoneAt: -1e9,
  pointer: { x: 0, y: 0 },
  turn: 0,
  part: 'screen',
  flip: false,
  reducedMotion:
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true,
};

let found: FindId[] = typeof window !== 'undefined' ? readFound() : [];

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const stage = {
  get: () => state,
  set(patch: Partial<StageState>) {
    state = { ...state, ...patch };
    emit();
  },
  /** Pointer moves every frame; keep it out of React renders. */
  setPointer(x: number, y: number) {
    state.pointer.x = x;
    state.pointer.y = y;
  },
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};

export const finds = {
  get: () => found,
  add(id: FindId) {
    if (found.includes(id)) return;
    found = [...found, id];
    try {
      localStorage.setItem(FOUND_KEY, JSON.stringify(found));
    } catch {
      /* storage unavailable: finds last for this visit only */
    }
    emit();
  },
  clear() {
    found = [];
    try {
      localStorage.removeItem(FOUND_KEY);
    } catch {
      /* ignore */
    }
    emit();
  },
};

export function useStage<T>(pick: (s: StageState) => T): T {
  return useSyncExternalStore(stage.subscribe, () => pick(state), () => pick(state));
}

export function useFound(): FindId[] {
  return useSyncExternalStore(stage.subscribe, finds.get, finds.get);
}
