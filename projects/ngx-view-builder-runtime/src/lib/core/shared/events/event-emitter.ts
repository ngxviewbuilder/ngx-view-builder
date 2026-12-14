export type EventEmitterDisposer = () => void;

export interface IEventEmitterSubscription {
  unsubscribe: () => void;

  readonly closed: boolean;
}

export class EventEmitter<TArgs = unknown> {
  private listeners: ((args: TArgs) => void)[] = [];

  private namedListeners: Map<string, (args: TArgs) => void> = new Map();

  private destroyed = false;

  add(callback: (args: TArgs) => void): EventEmitterDisposer {
    if (this.destroyed) {
      return () => undefined;
    }
    this.listeners.push(callback);
    return () => this.remove(callback);
  }

  subscribe(callback: (args: TArgs) => void): IEventEmitterSubscription {
    if (this.destroyed) {
      return {
        unsubscribe: () => undefined,
        closed: true,
      };
    }

    let closed = false;
    const dispose = this.add(callback);

    return {
      unsubscribe: () => {
        if (closed) {
          return;
        }
        closed = true;
        dispose();
      },
      get closed(): boolean {
        return closed;
      },
    };
  }

  once(callback: (args: TArgs) => void): EventEmitterDisposer {
    let dispose: EventEmitterDisposer = () => undefined;
    const wrapper = (args: TArgs): void => {
      dispose();
      callback(args);
    };
    dispose = this.add(wrapper);
    return dispose;
  }

  remove(callback: (args: TArgs) => void): void {
    if (this.destroyed) {
      return;
    }
    this.listeners = this.listeners.filter((fn) => fn !== callback);
  }

  clear(): void {
    this.listeners = [];
  }

  fire(args: TArgs): void {
    if (this.destroyed) {
      return;
    }
    for (const fn of [...this.listeners]) {
      this.safeInvoke(fn, args);
    }
  }

  addListener(name: string, callback: (args: TArgs) => void): EventEmitterDisposer {
    if (this.destroyed) {
      return () => undefined;
    }
    this.namedListeners.set(name, callback);
    return () => this.removeListener(name);
  }

  removeListener(name: string): void {
    if (this.destroyed) {
      return;
    }
    this.namedListeners.delete(name);
  }

  clearNamed(): void {
    this.namedListeners.clear();
  }

  listenerCount(includeNamed = true): number {
    return this.listeners.length + (includeNamed ? this.namedListeners.size : 0);
  }

  destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.clear();
    this.clearNamed();
  }

  fireListener(args: TArgs): void {
    if (this.destroyed) {
      return;
    }
    for (const callback of Array.from(this.namedListeners.values())) {
      this.safeInvoke(callback, args);
    }
  }

  private safeInvoke(callback: (args: TArgs) => void, args: TArgs): void {
    try {
      callback(args);
    } catch (error) {
      if (typeof console !== 'undefined' && typeof console.error === 'function') {
        console.error('[EventEmitter] Listener execution failed.', error);
      }
    }
  }
}
