import React, { useState } from 'react';
import { Palette, Sparkles, X, Check, RotateCcw } from 'lucide-react';
import {
  CUSTOM_COLOR_SWATCHES,
  KITE_EMBLEMS,
  KITE_PATTERNS,
  KITE_STYLES,
  STREAMER_COLOR_SWATCHES,
  defaultCustomizationForStyle,
  type KiteCustomization,
} from '../shared/protocol.ts';

interface KiteCustomizerModalProps {
  open: boolean;
  value: KiteCustomization;
  onChange: (next: KiteCustomization) => void;
  onClose: () => void;
}

type TabId = 'presets' | 'pattern' | 'emblem' | 'colors';

export const KiteCustomizerModal: React.FC<KiteCustomizerModalProps> = ({
  open,
  value,
  onChange,
  onClose,
}) => {
  const [tab, setTab] = useState<TabId>('pattern');

  if (!open) return null;

  const update = (patch: Partial<KiteCustomization>) => {
    onChange({ ...value, ...patch });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-40 flex items-end justify-center sm:items-center sm:justify-end p-3 sm:p-6">
      {/* Side-docked panel so the live 3D kite stays clearly visible right beside it! */}
      <div className="pointer-events-auto festival-panel w-full max-w-sm rounded-2xl p-5 text-amber-50 space-y-4">
        <div className="flex items-center justify-between border-b border-amber-200/15 pb-3">
          <div className="flex items-center gap-2">
            <Palette className="h-5 w-5 text-amber-300" />
            <h2 className="font-display text-2xl font-semibold tracking-tight">Kite Studio</h2>
          </div>
          <button
            onClick={onClose}
            aria-label="Close kite studio"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-amber-100/80 hover:bg-amber-200/10 hover:text-amber-50 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="grid grid-cols-4 gap-1 rounded-xl bg-black/30 p-1">
          {(
            [
              { id: 'presets', label: 'Presets' },
              { id: 'pattern', label: 'Pattern' },
              { id: 'emblem', label: 'Emblem' },
              { id: 'colors', label: 'Colors' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`rounded-lg py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                tab === t.id
                  ? 'bg-amber-400 text-[#1b1228]'
                  : 'text-amber-100/75 hover:text-amber-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Active Tab Controls */}
        <div className="min-h-[196px]">
          {tab === 'presets' && (
            <div className="grid grid-cols-2 gap-2.5">
              {KITE_STYLES.map((style) => {
                const selected = value.styleId === style.id;
                return (
                  <button
                    key={style.id}
                    onClick={() => onChange(defaultCustomizationForStyle(style.id))}
                    className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-amber-300 bg-amber-400/15'
                        : 'border-amber-200/15 bg-black/20 hover:bg-black/35'
                    }`}
                  >
                    <div
                      className="h-9 w-9 shrink-0 rounded-lg border border-amber-100/40"
                      style={{
                        background: `linear-gradient(135deg, ${style.primary}, ${style.secondary})`,
                      }}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-amber-50">{style.name}</div>
                      <div className="text-[10px] capitalize text-amber-100/60">
                        {style.pattern} · {style.emblem}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'pattern' && (
            <div className="grid grid-cols-2 gap-2.5">
              {KITE_PATTERNS.map((pat) => {
                const active = value.pattern === pat.id;
                return (
                  <button
                    key={pat.id}
                    onClick={() => update({ pattern: pat.id })}
                    className={`flex items-center justify-between rounded-xl border px-3 py-3 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-amber-300 bg-amber-400/18 text-amber-100'
                        : 'border-amber-200/15 bg-black/20 text-amber-100/80 hover:bg-black/35'
                    }`}
                  >
                    <span className="text-xs font-semibold">{pat.name}</span>
                    {active && <Check className="h-4 w-4 text-amber-300" />}
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'emblem' && (
            <div className="grid grid-cols-2 gap-2.5">
              {KITE_EMBLEMS.map((emb) => {
                const active = value.emblem === emb.id;
                return (
                  <button
                    key={emb.id}
                    onClick={() => update({ emblem: emb.id })}
                    className={`flex items-center justify-between rounded-xl border px-3 py-3 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-amber-300 bg-amber-400/18 text-amber-100'
                        : 'border-amber-200/15 bg-black/20 text-amber-100/80 hover:bg-black/35'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 text-xs font-semibold">
                      <Sparkles className="h-3.5 w-3.5 text-amber-300/80" />
                      <span>{emb.name}</span>
                    </span>
                    {active && <Check className="h-4 w-4 text-amber-300" />}
                  </button>
                );
              })}
            </div>
          )}

          {tab === 'colors' && (
            <div className="space-y-3.5">
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs text-amber-100/75">
                  <span>Primary Sail</span>
                  <span className="font-mono-num uppercase text-[11px]">{value.primaryColor}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CUSTOM_COLOR_SWATCHES.map((hex) => (
                    <button
                      key={`p_${hex}`}
                      onClick={() => update({ primaryColor: hex })}
                      aria-label={`Primary color ${hex}`}
                      className={`h-7 w-7 rounded-md border-2 cursor-pointer transition-transform ${
                        value.primaryColor.toLowerCase() === hex.toLowerCase()
                          ? 'scale-110 border-amber-200'
                          : 'border-white/20'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={value.primaryColor}
                    onChange={(e) => update({ primaryColor: e.target.value })}
                    aria-label="Custom primary color"
                    className="h-7 w-7 cursor-pointer rounded-md border border-amber-200/30 bg-transparent p-0"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs text-amber-100/75">
                  <span>Secondary Accent</span>
                  <span className="font-mono-num uppercase text-[11px]">{value.secondaryColor}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CUSTOM_COLOR_SWATCHES.map((hex) => (
                    <button
                      key={`s_${hex}`}
                      onClick={() => update({ secondaryColor: hex })}
                      aria-label={`Secondary color ${hex}`}
                      className={`h-7 w-7 rounded-md border-2 cursor-pointer transition-transform ${
                        value.secondaryColor.toLowerCase() === hex.toLowerCase()
                          ? 'scale-110 border-amber-200'
                          : 'border-white/20'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={value.secondaryColor}
                    onChange={(e) => update({ secondaryColor: e.target.value })}
                    aria-label="Custom secondary color"
                    className="h-7 w-7 cursor-pointer rounded-md border border-amber-200/30 bg-transparent p-0"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs text-amber-100/75">
                  <span>Tail &amp; Streamer Ribbons</span>
                  <span className="font-mono-num uppercase text-[11px]">{value.streamerColor}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {STREAMER_COLOR_SWATCHES.map((hex) => (
                    <button
                      key={`st_${hex}`}
                      onClick={() => update({ streamerColor: hex })}
                      aria-label={`Streamer color ${hex}`}
                      className={`h-7 w-7 rounded-md border-2 cursor-pointer transition-transform ${
                        value.streamerColor.toLowerCase() === hex.toLowerCase()
                          ? 'scale-110 border-amber-200'
                          : 'border-white/20'
                      }`}
                      style={{ backgroundColor: hex }}
                    />
                  ))}
                  <input
                    type="color"
                    value={value.streamerColor}
                    onChange={(e) => update({ streamerColor: e.target.value })}
                    aria-label="Custom streamer color"
                    className="h-7 w-7 cursor-pointer rounded-md border border-amber-200/30 bg-transparent p-0"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2.5 border-t border-amber-200/12 pt-3">
          <button
            onClick={() => onChange(defaultCustomizationForStyle(value.styleId))}
            className="festival-btn-secondary flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
          <button
            onClick={onClose}
            className="festival-btn-primary flex-1 rounded-xl py-2.5 text-sm font-semibold cursor-pointer"
          >
            Save &amp; Fly
          </button>
        </div>
      </div>
    </div>
  );
};
