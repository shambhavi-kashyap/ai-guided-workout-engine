
export type NavPhase = "idle" | "leaving" | "entering";

export interface RunNavPorts {
  index: () => number;
  stepCount: () => number;
  isConsumed: (index: number) => boolean;
  awaiting: () => boolean;
  leave: (from: number, to: number) => void;
 
  land: (from: number, to: number) => void;
  phase: (phase: NavPhase) => void;
  finish: () => void;
}

export interface RunNavTiming {
  outMs: number;
  inMs: number;
}

export interface RunNav {
  next: () => void;
  back: () => void;
  delivered: () => void;
  phase: () => NavPhase;
  dispose: () => void;
}

export function createRunNav(ports: RunNavPorts, timing: RunNavTiming): RunNav {
  let phase: NavPhase = "idle";
  let target: number | null = null;
  let held = 0;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const aim = (): number => {
    return target ?? ports.index();
  };

  const liveAfter = (from: number): number => {
    for (let i = from + 1; i < ports.stepCount(); i += 1) {
      if (!ports.isConsumed(i)) {
        return i;
      }
    }
    return -1;
  };

  const liveBefore = (from: number): number => {
    for (let i = from - 1; i >= 0; i -= 1) {
      if (!ports.isConsumed(i)) {
        return i;
      }
    }
    return -1;
  };

  const setPhase = (next: NavPhase): void => {
    phase = next;
    ports.phase(next);
  };

  const pump = (): void => {
    if (phase !== "idle") {
      return;
    }
    while (held > 0) {
      const ahead = liveAfter(aim());
      if (ahead === -1) {
        break;
      }
      target = ahead;
      held -= 1;
    }
    if (held > 0 && !ports.awaiting()) {
      held = 0;
    }
    const from = ports.index();
    const to = aim();
    if (to === from) {
      target = null;
      return;
    }
    setPhase("leaving");
    ports.leave(from, to);
    timer = setTimeout(() => {
      const dest = aim();
      ports.land(from, dest);
      setPhase("entering");
      timer = setTimeout(() => {
        timer = null;
        if (target === dest) {
          target = null;
        }
        setPhase("idle");
        pump();
      }, timing.inMs);
    }, timing.outMs);
  };

  return {
    next: () => {
      const ahead = liveAfter(aim());
      if (ahead !== -1) {
        target = ahead;
        pump();
        return;
      }
      if (ports.awaiting()) {
        held += 1;
        return;
      }
    
      if (phase === "idle" && aim() === ports.index()) {
        ports.finish();
      }
    },
    back: () => {
      if (held > 0) {
        held -= 1;
        return;
      }
      const behind = liveBefore(aim());
      if (behind === -1) {
        return;
      }
      target = behind;
      pump();
    },
    delivered: pump,
    phase: () => {
      return phase;
    },
    dispose: () => {
      if (timer) {
        clearTimeout(timer);
      }
      timer = null;
    },
  };
}
