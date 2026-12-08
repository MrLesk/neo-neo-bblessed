/**
 * reactive.ts - zero-dependency fine-grained Signals, Computed values, Effects, and Widget bindings.
 */

export type DisposeFn = () => void;

export interface SignalOptions<T> {
  equals?: (prev: T, next: T) => boolean;
}

export interface ReadonlySignal<T> {
  (): T;
  readonly value: T;
  peek(): T;
  subscribe(listener: (value: T) => void): DisposeFn;
  readonly isSignal: true;
}

export interface WritableSignal<T> extends ReadonlySignal<T> {
  value: T;
  set(next: T): void;
  update(updater: (prev: T) => T): void;
}

const SIGNAL_BRAND = Symbol.for('neo-neo-bblessed.signal');

type NodeState = 0 | 1 | 2; // 0 = CLEAN, 1 = CHECK, 2 = DIRTY

interface SubscriberNode {
  kind: 'computed' | 'effect';
  state: NodeState;
  deps: Set<SourceNode>;
  notify(): void;
}

interface SourceNode {
  subs: Set<SubscriberNode>;
}

let activeConsumer: SubscriberNode | null = null;
let batchDepth = 0;
const pendingEffects = new Set<EffectNode>();
let flushingEffects = false;

function trackSource(source: SourceNode): void {
  if (activeConsumer) {
    source.subs.add(activeConsumer);
    activeConsumer.deps.add(source);
  }
}

function cleanupSubscriber(sub: SubscriberNode): void {
  for (const dep of sub.deps) {
    dep.subs.delete(sub);
  }
  sub.deps.clear();
}

function flushEffects(): void {
  if (flushingEffects || batchDepth > 0) return;
  flushingEffects = true;
  try {
    let guard = 0;
    while (pendingEffects.size > 0) {
      if (++guard > 10_000) {
        pendingEffects.clear();
        throw new Error('Maximum reactive effect cycle depth exceeded.');
      }
      const snapshot = Array.from(pendingEffects);
      pendingEffects.clear();
      for (const eff of snapshot) {
        eff.runIfNeeded();
      }
    }
  } finally {
    flushingEffects = false;
  }
}

export function batch<T>(fn: () => T): T {
  batchDepth++;
  try {
    return fn();
  } finally {
    batchDepth--;
    if (batchDepth === 0) {
      flushEffects();
    }
  }
}

export function untrack<T>(fn: () => T): T {
  const prev = activeConsumer;
  activeConsumer = null;
  try {
    return fn();
  } finally {
    activeConsumer = prev;
  }
}

export function isSignal<T = unknown>(
  value: unknown
): value is ReadonlySignal<T> {
  return (
    typeof value === 'function' &&
    Boolean((value as unknown as Record<symbol, boolean>)[SIGNAL_BRAND])
  );
}

export function signal<T>(
  initialValue: T,
  options?: SignalOptions<T>
): WritableSignal<T> {
  let current = initialValue;
  const equals = options?.equals ?? Object.is;
  const source: SourceNode = { subs: new Set() };

  const read = (): T => {
    trackSource(source);
    return current;
  };

  const set = (next: T): void => {
    if (equals(current, next)) return;
    current = next;
    const subs = Array.from(source.subs);
    for (const sub of subs) {
      sub.state = 2;
      sub.notify();
    }
    flushEffects();
  };

  const update = (updater: (prev: T) => T): void => {
    set(updater(current));
  };

  const peek = (): T => current;

  const subscribe = (listener: (value: T) => void): DisposeFn => {
    let initialized = false;
    return effect(() => {
      const val = read();
      if (initialized) {
        untrack(() => listener(val));
      } else {
        initialized = true;
      }
    });
  };

  const fn = (() => read()) as WritableSignal<T>;
  Object.defineProperty(fn, SIGNAL_BRAND, { value: true });
  Object.defineProperty(fn, 'isSignal', { value: true, enumerable: false });
  Object.defineProperty(fn, 'value', {
    get: read,
    set,
    enumerable: true,
  });
  fn.set = set;
  fn.update = update;
  fn.peek = peek;
  fn.subscribe = subscribe;

  return fn;
}

class ComputedNode<T> implements SourceNode, SubscriberNode {
  readonly kind = 'computed' as const;
  state: NodeState = 2; // Starts DIRTY for lazy initial evaluation
  deps = new Set<SourceNode>();
  subs = new Set<SubscriberNode>();
  private cached!: T;
  private hasValue = false;
  private computing = false;

  constructor(
    private readonly computeFn: () => T,
    private readonly equals: (a: T, b: T) => boolean
  ) {}

  notify(): void {
    const downstream = Array.from(this.subs);
    for (const sub of downstream) {
      if (sub.state === 0) {
        sub.state = 1; // CHECK
        sub.notify();
      } else if (sub.kind === 'effect') {
        sub.notify();
      }
    }
  }

  read(): T {
    this.refreshIfNeeded();
    trackSource(this);
    return this.cached;
  }

  peek(): T {
    return untrack(() => {
      this.refreshIfNeeded();
      return this.cached;
    });
  }

  refreshIfNeeded(): boolean {
    if (this.state === 0 && this.hasValue) return false;

    if (this.state === 1 && this.hasValue) {
      let upstreamChanged = false;
      for (const dep of this.deps) {
        if (dep instanceof ComputedNode && dep.refreshIfNeeded()) {
          upstreamChanged = true;
          break;
        }
      }
      if (!upstreamChanged) {
        this.state = 0;
        return false;
      }
    }

    if (this.computing) {
      throw new Error('Circular computed signal dependency detected.');
    }

    cleanupSubscriber(this);
    const prevConsumer = activeConsumer;
    activeConsumer = this;
    this.computing = true;
    try {
      const nextVal = this.computeFn();
      const hadPrev = this.hasValue;
      const changed = !hadPrev || !this.equals(this.cached, nextVal);
      this.cached = nextVal;
      this.hasValue = true;
      this.state = 0;
      if (hadPrev && changed) {
        for (const sub of this.subs) {
          sub.state = 2;
        }
      }
      return changed;
    } finally {
      this.computing = false;
      activeConsumer = prevConsumer;
    }
  }
}

export function computed<T>(
  computeFn: () => T,
  options?: SignalOptions<T>
): ReadonlySignal<T> {
  const node = new ComputedNode(computeFn, options?.equals ?? Object.is);

  const read = (): T => node.read();
  const peek = (): T => node.peek();

  const subscribe = (listener: (value: T) => void): DisposeFn => {
    let initialized = false;
    return effect(() => {
      const val = read();
      if (initialized) {
        untrack(() => listener(val));
      } else {
        initialized = true;
      }
    });
  };

  const fn = (() => read()) as ReadonlySignal<T>;
  Object.defineProperty(fn, SIGNAL_BRAND, { value: true });
  Object.defineProperty(fn, 'isSignal', { value: true, enumerable: false });
  Object.defineProperty(fn, 'value', {
    get: read,
    enumerable: true,
  });
  (fn as any).peek = peek;
  (fn as any).subscribe = subscribe;

  return fn;
}

class EffectNode implements SubscriberNode {
  readonly kind = 'effect' as const;
  state: NodeState = 2;
  deps = new Set<SourceNode>();
  private cleanupFn: (() => void) | void = undefined;
  private disposed = false;

  constructor(private readonly effectFn: () => void | (() => void)) {}

  notify(): void {
    if (this.disposed) return;
    pendingEffects.add(this);
  }

  runIfNeeded(): void {
    if (this.disposed || this.state === 0) return;

    if (this.state === 1) {
      let dirty = false;
      for (const dep of this.deps) {
        if (dep instanceof ComputedNode && dep.refreshIfNeeded()) {
          dirty = true;
          break;
        }
      }
      if (!dirty) {
        this.state = 0;
        return;
      }
    }

    this.run();
  }

  run(): void {
    if (this.disposed) return;
    if (typeof this.cleanupFn === 'function') {
      try {
        this.cleanupFn();
      } finally {
        this.cleanupFn = undefined;
      }
    }
    cleanupSubscriber(this);
    const prevConsumer = activeConsumer;
    activeConsumer = this;
    this.state = 0;
    try {
      this.cleanupFn = this.effectFn();
    } finally {
      activeConsumer = prevConsumer;
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    pendingEffects.delete(this);
    if (typeof this.cleanupFn === 'function') {
      try {
        this.cleanupFn();
      } finally {
        this.cleanupFn = undefined;
      }
    }
    cleanupSubscriber(this);
  }
}

export function effect(fn: () => void | (() => void)): DisposeFn {
  const node = new EffectNode(fn);
  node.run();
  return () => node.dispose();
}

export type ReactiveSource<T> = ReadonlySignal<T> | (() => T);

export interface WidgetBindingMap {
  content?: ReactiveSource<string>;
  text?: ReactiveSource<string>;
  label?: ReactiveSource<string>;
  hidden?: ReactiveSource<boolean>;
  value?: ReactiveSource<any>;
  data?: ReactiveSource<any>;
  items?: ReactiveSource<any[]>;
  fg?: ReactiveSource<string | number>;
  bg?: ReactiveSource<string | number>;
  borderFg?: ReactiveSource<string | number>;
  style?: Record<string, ReactiveSource<any>>;
  [key: string]: any;
}

export interface BindOptions {
  immediateRender?: boolean;
}

function scheduleWidgetRender(widget: any, immediate?: boolean): void {
  const scr = widget?.screen;
  if (!scr || scr.destroyed) return;
  if (immediate || typeof scr.requestRender !== 'function') {
    if (typeof scr.render === 'function') scr.render();
  } else {
    scr.requestRender();
  }
}

const PROPERTY_APPLIERS: Record<string, (widget: any, val: any) => boolean> = {
  content(w, v) {
    if (typeof w.setContent !== 'function') return false;
    w.setContent(v == null ? '' : String(v));
    return true;
  },
  text(w, v) {
    if (typeof w.setText !== 'function') return false;
    w.setText(v == null ? '' : String(v));
    return true;
  },
  label(w, v) {
    if (typeof w.setLabel !== 'function') return false;
    if (v) w.setLabel(String(v));
    else if (typeof w.removeLabel === 'function') w.removeLabel();
    return true;
  },
  hidden(w, v) {
    if (v) {
      if (typeof w.hide === 'function') w.hide();
      else w.hidden = true;
    } else if (typeof w.show === 'function') {
      w.show();
    } else {
      w.hidden = false;
    }
    return true;
  },
  value(w, v) {
    if (typeof w.setValue !== 'function') return false;
    w.setValue(v);
    return true;
  },
  data(w, v) {
    if (typeof w.setData !== 'function') return false;
    w.setData(v);
    return true;
  },
  items(w, v) {
    if (typeof w.setItems !== 'function') return false;
    w.setItems(Array.isArray(v) ? v : []);
    return true;
  },
  fg(w, v) {
    w.style = w.style || {};
    w.style.fg = v;
    return true;
  },
  bg(w, v) {
    w.style = w.style || {};
    w.style.bg = v;
    return true;
  },
  borderFg(w, v) {
    w.style = w.style || {};
    w.style.border = w.style.border || {};
    w.style.border.fg = v;
    return true;
  },
};

function applyWidgetProperty(widget: any, key: string, val: any): void {
  const applier = PROPERTY_APPLIERS[key];
  if (applier?.(widget, val)) return;
  const setterName = 'set' + key[0].toUpperCase() + key.slice(1);
  if (typeof widget[setterName] === 'function') {
    widget[setterName](val);
    return;
  }
  widget[key] = val;
}

/**
 * Bind signals or reactive getter functions directly to a widget's properties.
 * Automatically batches screen renders and disposes subscriptions when the widget is destroyed.
 */
export function bind<W = any>(
  widget: W,
  bindings: WidgetBindingMap,
  options?: BindOptions
): DisposeFn {
  const disposers: DisposeFn[] = [];
  const immediate = options?.immediateRender;

  for (const [key, source] of Object.entries(bindings)) {
    if (source == null) continue;

    if (key === 'style' && typeof source === 'object' && !isSignal(source)) {
      for (const [styleKey, styleSource] of Object.entries(
        source as Record<string, ReactiveSource<any>>
      )) {
        if (typeof styleSource !== 'function') continue;
        disposers.push(
          effect(() => {
            const val = styleSource();
            (widget as any).style = (widget as any).style || {};
            (widget as any).style[styleKey] = val;
            scheduleWidgetRender(widget, immediate);
          })
        );
      }
      continue;
    }

    if (typeof source === 'function') {
      disposers.push(
        effect(() => {
          const val = (source as () => any)();
          applyWidgetProperty(widget, key, val);
          scheduleWidgetRender(widget, immediate);
        })
      );
    }
  }

  let disposed = false;
  const disposeAll = (): void => {
    if (disposed) return;
    disposed = true;
    for (const d of disposers) d();
    disposers.length = 0;
  };

  if (widget && typeof (widget as any).once === 'function') {
    (widget as any).once('destroy', disposeAll);
    (widget as any).once('detach', () => {
      if ((widget as any).destroyed) disposeAll();
    });
  }

  return disposeAll;
}
