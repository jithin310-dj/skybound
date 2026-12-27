import React, { useCallback, useRef, useState } from 'react';

interface VirtualJoystickProps {
  onChange: (x: number, y: number) => void;
}

const MAX_RADIUS = 44;

export const VirtualJoystick: React.FC<VirtualJoystickProps> = ({ onChange }) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0, active: false });

  const updateFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const el = baseRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > MAX_RADIUS) {
        dx = (dx / dist) * MAX_RADIUS;
        dy = (dy / dist) * MAX_RADIUS;
      }
      setKnob({ x: dx, y: dy, active: true });

      const nx = dx / MAX_RADIUS;
      const ny = -dy / MAX_RADIUS; // Up on joystick = climb (+Y)
      const deadzone = 0.08;
      onChange(Math.abs(nx) < deadzone ? 0 : nx, Math.abs(ny) < deadzone ? 0 : ny);
    },
    [onChange]
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointerIdRef.current !== null) return;
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointerIdRef.current !== e.pointerId) return;
    updateFromClient(e.clientX, e.clientY);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (pointerIdRef.current !== e.pointerId) return;
    pointerIdRef.current = null;
    setKnob({ x: 0, y: 0, active: false });
    onChange(0, 0);
  };

  return (
    <div
      ref={baseRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      aria-label="Flight joystick"
      className="relative flex h-32 w-32 sm:h-36 sm:w-36 items-center justify-center rounded-full border-2 border-amber-200/35 bg-[#150f24]/60 shadow-xl touch-none"
    >
      {/* Subtle compass crosshairs */}
      <div className="pointer-events-none absolute inset-3 rounded-full border border-amber-200/15" />
      <div className="pointer-events-none absolute h-16 w-px bg-amber-200/15" />
      <div className="pointer-events-none absolute w-16 h-px bg-amber-200/15" />

      {/* Movable thumb puck */}
      <div
        className={`pointer-events-none h-14 w-14 rounded-full border-2 transition-colors ${
          knob.active
            ? 'border-amber-200 bg-gradient-to-br from-amber-400 to-orange-600 shadow-lg shadow-orange-600/40'
            : 'border-amber-200/60 bg-gradient-to-br from-amber-500/80 to-orange-700/80'
        }`}
        style={{
          transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
        }}
      />
    </div>
  );
};
