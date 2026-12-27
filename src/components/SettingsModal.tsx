import React from 'react';
import { Volume2, VolumeX, X, RotateCcw, LogOut, SlidersHorizontal } from 'lucide-react';
import type { QualityLevel } from '../shared/protocol.ts';

export type TouchMode = 'auto' | 'on' | 'off';
export type TouchLayout = 'dpad' | 'joystick';

interface SettingsModalProps {
  open: boolean;
  isPlaying: boolean;
  muted: boolean;
  ambienceVolume: number;
  sfxVolume: number;
  quality: QualityLevel;
  touchMode: TouchMode;
  touchLayout: TouchLayout;
  onClose: () => void;
  onToggleMute: () => void;
  onAmbienceChange: (v: number) => void;
  onSfxChange: (v: number) => void;
  onQualityChange: (q: QualityLevel) => void;
  onTouchModeChange: (m: TouchMode) => void;
  onTouchLayoutChange: (layout: TouchLayout) => void;
  onLeaveMatch?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  isPlaying,
  muted,
  ambienceVolume,
  sfxVolume,
  quality,
  touchMode,
  touchLayout,
  onClose,
  onToggleMute,
  onAmbienceChange,
  onSfxChange,
  onQualityChange,
  onTouchModeChange,
  onTouchLayoutChange,
  onLeaveMatch,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
      onClick={onClose}
    >
      <div
        className="festival-panel w-full max-w-md rounded-2xl p-6 text-amber-50"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-amber-200/15 pb-4">
          <div className="flex items-center gap-2.5">
            <SlidersHorizontal className="h-5 w-5 text-amber-300" />
            <h2 className="font-display text-2xl font-semibold tracking-tight">
              {isPlaying ? 'Paused & Settings' : 'Festival Settings'}
            </h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-amber-100/80 hover:bg-amber-200/10 hover:text-amber-50 transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {/* Audio controls */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-amber-100">Audio</span>
              <button
                onClick={onToggleMute}
                className="festival-btn-secondary flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer"
              >
                {muted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4 text-amber-300" />}
                <span>{muted ? 'Muted' : 'Sound On'}</span>
              </button>
            </div>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs text-amber-100/75">
                <span>Wind &amp; Crowd Ambience</span>
                <span className="font-mono-num">{Math.round(ambienceVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={ambienceVolume}
                onChange={(e) => onAmbienceChange(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-xs text-amber-100/75">
                <span>Chimes, Boost &amp; Effects</span>
                <span className="font-mono-num">{Math.round(sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={sfxVolume}
                onChange={(e) => onSfxChange(Number(e.target.value))}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </label>
          </div>

          {/* Graphics Quality */}
          <div className="space-y-2 border-t border-amber-200/12 pt-4">
            <div className="text-sm font-semibold text-amber-100">Graphics Quality</div>
            <div className="grid grid-cols-3 gap-2">
              {(['low', 'medium', 'high'] as QualityLevel[]).map((level) => (
                <button
                  key={level}
                  onClick={() => onQualityChange(level)}
                  className={`rounded-lg py-2 text-xs font-semibold capitalize transition-colors cursor-pointer ${
                    quality === level
                      ? 'bg-amber-400 text-[#1b1228]'
                      : 'bg-amber-100/8 text-amber-100/80 hover:bg-amber-100/16 border border-amber-200/15'
                  }`}
                >
                  {level}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-amber-100/55">
              Lower quality reduces particle count and distant kites for smoother mobile FPS.
            </p>
          </div>

          {/* Touch Controls Mode */}
          <div className="space-y-2 border-t border-amber-200/12 pt-4">
            <div className="text-sm font-semibold text-amber-100">Touch Controls</div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'auto', label: 'Auto' },
                  { id: 'on', label: 'Show' },
                  { id: 'off', label: 'Hide' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  onClick={() => onTouchModeChange(opt.id)}
                  className={`rounded-lg py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    touchMode === opt.id
                      ? 'bg-amber-400 text-[#1b1228]'
                      : 'bg-amber-100/8 text-amber-100/80 hover:bg-amber-100/16 border border-amber-200/15'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {touchMode !== 'off' && (
              <div className="pt-1">
                <div className="mb-1.5 text-xs text-amber-100/75">Touch Steering Style</div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'dpad', label: 'Left / Right / Up / Down' },
                      { id: 'joystick', label: 'Joystick' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => onTouchLayoutChange(opt.id)}
                      className={`rounded-lg py-2 px-2 text-xs font-semibold transition-colors cursor-pointer ${
                        touchLayout === opt.id
                          ? 'bg-amber-400 text-[#1b1228]'
                          : 'bg-amber-100/8 text-amber-100/80 hover:bg-amber-100/16 border border-amber-200/15'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Quick Controls Reference */}
          <div className="border-t border-amber-200/12 pt-4 text-xs text-amber-100/75 space-y-1">
            <div className="font-semibold text-amber-200">Controls</div>
            <div>Desktop: WASD or Arrows to fly · Space to wind boost · E to collect/interact · Drag sky to look</div>
            <div>Mobile / Tablet: Left, Right, Up, Down arrows (or joystick) · Double-tap sky to boost · Right buttons for Pull &amp; Boost</div>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-3">
          <button
            onClick={onClose}
            className="festival-btn-primary flex flex-1 items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" />
            <span>{isPlaying ? 'Resume' : 'Done'}</span>
          </button>
          {isPlaying && onLeaveMatch && (
            <button
              onClick={onLeaveMatch}
              className="festival-btn-secondary flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold cursor-pointer"
            >
              <LogOut className="h-4 w-4" />
              <span>Leave</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
