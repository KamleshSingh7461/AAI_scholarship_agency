'use client';
/**
 * The slice of react-native-reanimated the app uses, for the web: shared values driven by one requestAnimationFrame
 * loop (timing, spring, delay, sequence, repeat), animated styles that re-render their component while a value moves,
 * scroll handlers, reactions, and entering animations (FadeIn, FadeInDown, ZoomIn) as CSS keyframes.
 */
import { createElement, forwardRef, useEffect, useLayoutEffect, useReducer, useRef, useState, type ComponentType } from 'react';
import { Easing as RNEasing, ScrollView, Text, View } from './rn';

export const Easing = RNEasing;
type EasingFn = (t: number) => number;

// ------------------------------------------------------------------------------------------------ shared values
type Listener = () => void;
let tracking: Set<SharedValue<any>> | null = null;

export class SharedValue<T> {
  _v: T;
  listeners = new Set<Listener>();
  constructor(v: T) {
    this._v = v;
  }
  get value(): T {
    tracking?.add(this);
    return this._v;
  }
  set value(next: T) {
    stopFor(this);
    if (isAnim(next)) start(this as unknown as SharedValue<number>, next);
    else this.set(next);
  }
  set(v: T) {
    if (Object.is(v, this._v)) return;
    this._v = v;
    dirty.add(this);
    schedule();
  }
  get() {
    return this.value;
  }
}

// ------------------------------------------------------------------------------------------------ animations
/** A step function: given ms since it started, the value and whether it is finished. */
type Stepper = (ms: number) => { v: number; done: boolean };
interface Anim {
  __anim: true;
  /** Builds a run from the current value. */
  build(from: number): Stepper;
  /** The value it settles on (for reversing repeats). */
  to?: number;
  retarget?(to: number): Anim;
}
const isAnim = (x: unknown): x is Anim => !!x && typeof x === 'object' && (x as Anim).__anim === true;
const asAnim = (x: number | Anim): Anim => (isAnim(x) ? x : withTiming(x, { duration: 0 }));

export function withTiming(to: number, cfg: { duration?: number; easing?: EasingFn | { factory: () => EasingFn } } = {}, cb?: (finished: boolean) => void): any {
  const duration = cfg.duration ?? 300;
  const e = cfg.easing;
  const easing: EasingFn = typeof e === 'function' ? e : e && 'factory' in e ? e.factory() : RNEasing.inOut(RNEasing.quad);
  const a: Anim = {
    __anim: true,
    to,
    build: (from) => (ms) => {
      if (duration <= 0 || ms >= duration) {
        cb?.(true);
        return { v: to, done: true };
      }
      return { v: from + (to - from) * easing(ms / duration), done: false };
    },
    retarget: (t) => withTiming(t, cfg),
  };
  return a;
}

export function withSpring(to: number, cfg: { damping?: number; stiffness?: number; mass?: number; velocity?: number } = {}, cb?: (finished: boolean) => void): any {
  const k = cfg.stiffness ?? 100;
  const c = cfg.damping ?? 10;
  const m = cfg.mass ?? 1;
  const a: Anim = {
    __anim: true,
    to,
    build: (from) => {
      let x = from;
      let v = cfg.velocity ?? 0;
      let t = 0;
      return (ms) => {
        // Fixed 1ms steps: stable for the stiff, light springs the app uses.
        while (t < ms) {
          const f = -k * (x - to) - c * v;
          v += (f / m) * 0.001;
          x += v * 0.001;
          t += 1;
        }
        const span = Math.max(Math.abs(to - from), 1e-3);
        if (Math.abs(x - to) < span * 0.002 && Math.abs(v) < span * 0.02) {
          cb?.(true);
          return { v: to, done: true };
        }
        return { v: x, done: false };
      };
    },
    retarget: (t) => withSpring(t, cfg),
  };
  return a;
}

export function withDelay(ms: number, anim: number | Anim): any {
  const inner = asAnim(anim);
  return {
    __anim: true,
    to: inner.to,
    build: (from: number) => {
      let run: Stepper | null = null;
      return (t: number) => {
        if (t < ms) return { v: from, done: false };
        run ??= inner.build(from);
        return run(t - ms);
      };
    },
  } satisfies Anim;
}

export function withSequence(...anims: (number | Anim)[]): any {
  const list = anims.map(asAnim);
  return {
    __anim: true,
    to: list[list.length - 1]?.to,
    build: (from: number) => {
      let i = 0;
      let offset = 0;
      let v = from;
      let run: Stepper | null = null;
      return (t: number) => {
        for (;;) {
          if (i >= list.length) return { v, done: true };
          run ??= list[i].build(v);
          const r = run(t - offset);
          v = r.v;
          if (!r.done) return { v, done: false };
          // finished this one: the next starts now
          offset = t;
          i++;
          run = null;
          if (i >= list.length) return { v, done: true };
        }
      };
    },
  } satisfies Anim;
}

export function withRepeat(anim: number | Anim, reps = 2, reverse = false): any {
  const inner = asAnim(anim);
  return {
    __anim: true,
    to: inner.to,
    build: (from: number) => {
      let n = 0;
      let offset = 0;
      let v = from;
      let run: Stepper = inner.build(from);
      return (t: number) => {
        // A few iterations per frame at most (zero-length steps finish instantly).
        for (let guard = 0; guard < 8; guard++) {
          const r = run(t - offset);
          v = r.v;
          if (!r.done) return { v, done: false };
          n++;
          if (reps > 0 && n >= reps) return { v, done: true };
          offset = t;
          if (!reverse) run = inner.build(from);
          else if (n % 2 === 1) run = (inner.retarget?.(from) ?? inner).build(v);
          else run = inner.build(v);
        }
        return { v, done: false };
      };
    },
  } satisfies Anim;
}

// ------------------------------------------------------------------------------------------------ frame loop
const running = new Map<SharedValue<number>, { step: Stepper; t0: number }>();
const dirty = new Set<SharedValue<any>>();
let frame: number | null = null;
let flushQueued = false;

function start(sv: SharedValue<number>, anim: Anim) {
  running.set(sv, { step: anim.build(Number(sv._v) || 0), t0: performance.now() });
  schedule();
}
function stopFor(sv: SharedValue<any>) {
  running.delete(sv);
}
function schedule() {
  if (typeof window === 'undefined') return;
  if (running.size && frame === null) frame = requestAnimationFrame(tick);
  if (!running.size && dirty.size && !flushQueued) {
    flushQueued = true;
    queueMicrotask(() => {
      flushQueued = false;
      flush();
    });
  }
}
function tick(now: number) {
  frame = null;
  for (const [sv, r] of running) {
    const { v, done } = r.step(now - r.t0);
    if (!Object.is(v, sv._v)) {
      sv._v = v;
      dirty.add(sv);
    }
    if (done) running.delete(sv);
  }
  flush();
  if (running.size) frame = requestAnimationFrame(tick);
}
function flush() {
  const list = [...dirty];
  dirty.clear();
  const fns = new Set<Listener>();
  for (const sv of list) sv.listeners.forEach((l) => fns.add(l));
  fns.forEach((f) => f());
}

// ------------------------------------------------------------------------------------------------ hooks
export function useSharedValue<T>(initial: T): SharedValue<T> {
  const ref = useRef<SharedValue<T> | null>(null);
  ref.current ??= new SharedValue(initial);
  useEffect(() => {
    const sv = ref.current!;
    return () => stopFor(sv);
  }, []);
  return ref.current;
}

function useTracked<R>(fn: () => R): R {
  const [, force] = useReducer((n: number) => n + 1, 0);
  const prev = tracking;
  const deps = new Set<SharedValue<any>>();
  tracking = deps;
  let out: R;
  try {
    out = fn();
  } finally {
    tracking = prev;
  }
  const depsRef = useRef(deps);
  depsRef.current = deps;
  useLayoutEffect(() => {
    const list = [...depsRef.current];
    list.forEach((sv) => sv.listeners.add(force));
    return () => list.forEach((sv) => sv.listeners.delete(force));
  });
  return out;
}

/**
 * Re-renders its component whenever a shared value it reads changes. As in reanimated, a style value may itself be an
 * animation (`opacity: withSpring(on ? 1 : 0)`, also inside `transform`): it shows its target on the first render and
 * animates from the current value to each new target after that.
 */
export function useAnimatedStyle<S>(fn: () => S, _deps?: unknown[]): S {
  const slots = useRef(new Map<string, { sv: SharedValue<number>; to: number | undefined }>());
  return useTracked(() => resolveAnimations(fn(), slots.current));
}

function resolveAnimations<S>(style: S, slots: Map<string, { sv: SharedValue<number>; to: number | undefined }>): S {
  if (!style || typeof style !== 'object' || Array.isArray(style)) return style;
  const slot = (path: string, a: Anim) => {
    let s = slots.get(path);
    if (!s) {
      s = { sv: new SharedValue(a.to ?? 0), to: a.to };
      slots.set(path, s);
    } else if (a.to !== s.to) {
      s.to = a.to;
      s.sv.value = a as unknown as number;
    }
    return s.sv.value;
  };
  const out: Record<string, unknown> = { ...(style as Record<string, unknown>) };
  for (const [k, v] of Object.entries(out)) {
    if (isAnim(v)) out[k] = slot(k, v);
    else if (k === 'transform' && Array.isArray(v))
      out[k] = v.map((t: Record<string, unknown>, i: number) => {
        const entry = Object.entries(t)[0];
        return entry && isAnim(entry[1]) ? { [entry[0]]: slot(`transform.${i}.${entry[0]}`, entry[1]) } : t;
      });
  }
  return out as S;
}
export const useAnimatedProps = useAnimatedStyle;
export function useDerivedValue<T>(fn: () => T): SharedValue<T> {
  const v = useTracked(fn);
  const sv = useSharedValue(v);
  sv._v = v;
  return sv;
}

export function useAnimatedScrollHandler(h: ((e: any) => void) | { onScroll?: (e: any) => void }) {
  const fn = typeof h === 'function' ? h : h.onScroll;
  return (e: { nativeEvent: any }) => fn?.(e.nativeEvent);
}

export function useAnimatedReaction<T>(prepare: () => T, react: (now: T, before: T | null) => void, deps?: unknown[]) {
  const last = useRef<{ v: T } | null>(null);
  const fns = useRef({ prepare, react });
  fns.current = { prepare, react };
  useEffect(() => {
    let subs: SharedValue<any>[] = [];
    const run = () => {
      const set = new Set<SharedValue<any>>();
      const prev = tracking;
      tracking = set;
      let now: T;
      try {
        now = fns.current.prepare();
      } finally {
        tracking = prev;
      }
      subs.forEach((s) => s.listeners.delete(run));
      subs = [...set];
      subs.forEach((s) => s.listeners.add(run));
      if (!last.current || !Object.is(last.current.v, now)) {
        const before = last.current ? last.current.v : null;
        last.current = { v: now };
        fns.current.react(now, before);
      }
    };
    run();
    return () => subs.forEach((s) => s.listeners.delete(run));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps ?? []);
}

export const runOnJS =
  <A extends unknown[], R>(fn: (...a: A) => R) =>
  (...a: A) =>
    fn(...a);
export const runOnUI = runOnJS;

export function useReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => {
    const q = window.matchMedia('(prefers-reduced-motion: reduce)');
    setR(q.matches);
  }, []);
  return r;
}

export enum Extrapolation {
  IDENTITY = 'identity',
  CLAMP = 'clamp',
  EXTEND = 'extend',
}
export function interpolate(x: number, input: readonly number[], output: readonly number[], extrapolate: Extrapolation | string = Extrapolation.EXTEND): number {
  let i = 1;
  while (i < input.length - 1 && x > input[i]) i++;
  const [a, b] = [input[i - 1], input[i]];
  const [c, d] = [output[i - 1], output[i]];
  if (extrapolate === Extrapolation.CLAMP) {
    if (x < input[0]) return output[0];
    if (x > input[input.length - 1]) return output[output.length - 1];
  }
  if (extrapolate === Extrapolation.IDENTITY && (x < input[0] || x > input[input.length - 1])) return x;
  if (b === a) return c;
  return c + ((x - a) / (b - a)) * (d - c);
}

// ------------------------------------------------------------------------------------------------ entering animations
class Entering {
  _delay = 0;
  _duration: number;
  constructor(
    readonly kind: 'FadeIn' | 'FadeInDown' | 'FadeInRight' | 'FadeOutUp' | 'ZoomIn',
    duration = 300,
  ) {
    this._duration = duration;
  }
  private copy(patch: Partial<Entering>) {
    const e = new Entering(this.kind, this._duration);
    e._delay = this._delay;
    return Object.assign(e, patch);
  }
  delay(ms: number) {
    return this.copy({ _delay: ms });
  }
  duration(ms: number) {
    return this.copy({ _duration: ms });
  }
  easing(_e: unknown) {
    return this;
  }
  springify() {
    return this.copy({ _duration: 550 });
  }
  damping(_n: number) {
    return this;
  }
  stiffness(_n: number) {
    return this;
  }
  /** react-native-web style props for a one-shot CSS keyframe animation. */
  style() {
    const frames: Record<string, Record<string, unknown>> =
      this.kind === 'FadeInDown'
        ? { '0%': { opacity: 0, transform: 'translateY(25px)' }, '100%': { opacity: 1, transform: 'translateY(0px)' } }
        : this.kind === 'FadeInRight'
          ? { '0%': { opacity: 0, transform: 'translateX(24px)' }, '100%': { opacity: 1, transform: 'translateX(0px)' } }
          : this.kind === 'ZoomIn'
          ? { '0%': { transform: 'scale(0)' }, '70%': { transform: 'scale(1.08)' }, '100%': { transform: 'scale(1)' } }
          : this.kind === 'FadeOutUp'
            ? { '0%': { opacity: 1 }, '100%': { opacity: 1 } }
            : { '0%': { opacity: 0 }, '100%': { opacity: 1 } };
    return {
      animationKeyframes: [frames],
      animationDuration: `${this._duration}ms`,
      animationDelay: `${this._delay}ms`,
      animationTimingFunction: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
      animationFillMode: 'both',
    };
  }
}
export const FadeIn = new Entering('FadeIn');
export const FadeInDown = new Entering('FadeInDown');
export const FadeInRight = new Entering('FadeInRight');
export const FadeOutUp = new Entering('FadeOutUp');
export const ZoomIn = new Entering('ZoomIn');

// ------------------------------------------------------------------------------------------------ components
function createAnimatedComponent<T>(C: T): T {
  const Comp = forwardRef<unknown, any>(function Animated({ entering, exiting: _exiting, layout: _layout, style, ...rest }, ref) {
    const enter = useRef(entering instanceof Entering ? entering.style() : null).current;
    return createElement(C as ComponentType<any>, { ...rest, ref, style: enter ? [style, enter] : style });
  });
  return Comp as T;
}

const Animated = {
  View: createAnimatedComponent(View),
  Text: createAnimatedComponent(Text),
  ScrollView: createAnimatedComponent(ScrollView),
  createAnimatedComponent,
};
export { createAnimatedComponent };
export default Animated;
