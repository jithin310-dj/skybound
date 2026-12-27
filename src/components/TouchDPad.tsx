import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';

interface TouchDPadProps {
  onChange: (x: number, y: number) => void;
}

interface ActiveDirs {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
}

const EMPTY_DIRS: ActiveDirs = { up: false, down: false, left: false, right: false };

function dirsEqual(a: ActiveDirs, b: ActiveDirs): boolean {
  return a.up === b.up && a.down === b.down && a.left === b.left && a.right === b.right;
}

export const TouchDPad: React.FC<TouchDPadProps> = ({ onChange }) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const lastDirsRef = useRef<ActiveDirs>(EMPTY_DIRS);
  const [dirs, setDirs] = useState<ActiveDirs>(EMPTY_DIRS);

  const emitDirs = useCallback(
    (next: ActiveDirs) => {
      if (dirsEqual(lastDirsRef.current, next)) return;
      const hadAny =
        lastDirsRef.current.up ||
        lastDirsRef.current.down ||
        lastDirsRef.current.left ||
        lastDirsRef.current.right;
      const hasAny = next.up || next.down || next.left || next.right;
      lastDirsRef.current = next;
      setDirs(next);

      if (hasAny && !hadAny && typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(10);
        } catch {
          // ignore on unsupported devices
        }
      }

      const x = (next.right ? 1 : 0) - (next.left ? 1 : 0);
      const y = (next.up ? 1 : 0) - (next.down ? 1 : 0);
      // Normalize diagonal magnitude slightly so diagonal climb/turn feels balanced
      if (x !== 0 && y !== 0) {
        const inv = 0.85;
        onChange(x * inv, y * inv);
      } else {
        onChange(x, y);
      }
    },
    [onChange]
  );

  const computeDirsFromClient = useCallback((clientX: number, clientY: number): ActiveDirs => {
    const el = padRef.current;
    if (!el) return EMPTY_DIRS;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const radius = Math.max(rect.width, rect.height) * 0.5;
    const dist = Math.hypot(dx, dy);

    // Dead center rests neutral
    if (dist < radius * 0.16) {
      return EMPTY_DIRS;
    }

    // 8-way angle slicing so tapping straight arrows feels crisp and sliding hits diagonals easily
    const angle = Math.atan2(-dy, dx); // +PI/2 is up, 0 is right, -PI/2 is down, +/-PI is left
    const deg = (angle * 180) / Math.PI;

    return {
      right: deg > -67.5 && deg < 67.5,
      left: deg > 112.5 || deg < -112.5,
      up: deg > 22.5 && deg < 157.5,
      down: deg < -22.5 && deg > -157.5,
    };
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore synthetic pointers
    }
    emitDirs(computeDirsFromClient(e.clientX, e.clientY));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointerIdRef.current !== e.pointerId) return;
    emitDirs(computeDirsFromClient(e.clientX, e.clientY));
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    emitDirs(EMPTY_DIRS);
  };

  useEffect(() => {
    return () => {
      if (lastDirsRef.current !== EMPTY_DIRS) {
        onChange(0, 0);
      }
    };
  }, [onChange]);

  const btnClass = (active: boolean) =>
    `pointer-events-none flex items-center justify-center rounded-xl border-2 transition-all duration-75 shadow-lg ${
      active
        ? 'scale-95 border-yellow-200 bg-gradient-to-br from-amber-400 to-orange-600 text-[#1b1228] shadow-orange-500/40'
        : 'border-amber-200/40 bg-[#150f24]/72 text-amber-100'
    }`;

  return (
    <div
      ref={padRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      onContextMenu={(e) => e.preventDefault()}
      aria-label="Directional flight arrows"
      className="relative grid h-36 w-36 sm:h-40 sm:w-40 grid-cols-3 grid-rows-3 gap-1.5 rounded-2xl p-1 touch-none select-none"
    >
      {/* Subtle circular backdrop compass for thumb orientation */}
      <div className="pointer-events-none absolute inset-1.5 rounded-full border border-amber-200/18 bg-[#150f24]/38" />

      {/* Top row: Up */}
      <div />
      <div className={btnClass(dirs.up)}>
        <ChevronUp className="h-7 w-7 stroke-[2.8]" />
      </div>
      <div />

      {/* Middle row: Left | Center emblem | Right */}
      <div className={btnClass(dirs.left)}>
        <ChevronLeft className="h-7 w-7 stroke-[2.8]" />
      </div>
      <div className="pointer-events-none flex items-center justify-center">
        <div
          className={`h-3.5 w-3.5 rounded-full border transition-colors ${
            dirs.up || dirs.down || dirs.left || dirs.right
              ? 'border-amber-200 bg-amber-400/90'
              : 'border-amber-200/35 bg-amber-200/20'
          }`}
        />
      </div>
      <div className={btnClass(dirs.right)}>
        <ChevronRight className="h-7 w-7 stroke-[2.8]" />
      </div>

      {/* Bottom row: Down */}
      <div />
      <div className={btnClass(dirs.down)}>
        <ChevronDown className="h-7 w-7 stroke-[2.8]" />
      </div>
      <div />
    </div>
  );
};
