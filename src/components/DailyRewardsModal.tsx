import React, { useEffect, useState } from 'react';
import { Award, Calendar, Check, Flame, Play, Sparkles, Trophy, X } from 'lucide-react';
import type { DailyChallengeSpec } from '../shared/protocol.ts';
import {
  FESTIVAL_ACHIEVEMENTS,
  STREAK_REWARDS,
  canClaimDailyBonus,
  getAchievementProgress,
  getEffectiveStreak,
  getFlyerRankTitle,
  getTodayKey,
  type PlayerProgress,
} from '../game/progression.ts';

interface DailyRewardsModalProps {
  open: boolean;
  progress: PlayerProgress;
  challenge: DailyChallengeSpec;
  connected: boolean;
  initialTab?: 'challenge' | 'streak' | 'achievements';
  onClose: () => void;
  onStartDaily: () => void;
  onClaimLoginBonus: () => void;
  onClaimAchievement: (id: string) => void;
}

export const DailyRewardsModal: React.FC<DailyRewardsModalProps> = ({
  open,
  progress,
  challenge,
  connected,
  initialTab = 'challenge',
  onClose,
  onStartDaily,
  onClaimLoginBonus,
  onClaimAchievement,
}) => {
  const [tab, setTab] = useState<'challenge' | 'streak' | 'achievements'>(initialTab);

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  if (!open) return null;

  const canClaimToday = canClaimDailyBonus(progress);
  const effectiveStreak = getEffectiveStreak(progress);
  const dailyDone = progress.lastDailyCompletedDate === getTodayKey();
  const unclaimedAchCount = FESTIVAL_ACHIEVEMENTS.filter(
    (a) =>
      !progress.claimedAchievements.includes(a.id) &&
      getAchievementProgress(a, progress) >= a.target
  ).length;
  const activeDaySlot = canClaimToday
    ? effectiveStreak % 7
    : Math.max(0, (effectiveStreak - 1) % 7);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/58 p-4"
      onClick={onClose}
    >
      <div
        className="festival-panel w-full max-w-xl rounded-2xl p-5 sm:p-6 text-amber-50 space-y-4 max-h-[88vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-amber-200/15 pb-3.5">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight">
              Daily Festival Hub
            </h2>
            <div className="mt-1 flex items-center gap-2 text-xs text-amber-200/85">
              <span>{getFlyerRankTitle(progress.coins)}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num font-semibold text-amber-300">
                {progress.coins} Coins
              </span>
              <span aria-hidden="true">·</span>
              <span className="flex items-center gap-1 font-mono-num text-orange-300">
                <Flame className="h-3.5 w-3.5" />
                {effectiveStreak}d streak
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close daily rewards"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-amber-100/80 hover:bg-amber-200/10 hover:text-amber-50 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/30 p-1">
          <button
            onClick={() => setTab('challenge')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              tab === 'challenge' ? 'bg-amber-400 text-[#1b1228]' : 'text-amber-100/75 hover:text-amber-50'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>Daily Mode</span>
          </button>
          <button
            onClick={() => setTab('streak')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              tab === 'streak' ? 'bg-amber-400 text-[#1b1228]' : 'text-amber-100/75 hover:text-amber-50'
            }`}
          >
            <Calendar className="h-3.5 w-3.5" />
            <span>Login Bonus{canClaimToday ? ' (1)' : ''}</span>
          </button>
          <button
            onClick={() => setTab('achievements')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold cursor-pointer whitespace-nowrap ${
              tab === 'achievements' ? 'bg-amber-400 text-[#1b1228]' : 'text-amber-100/75 hover:text-amber-50'
            }`}
          >
            <Award className="h-3.5 w-3.5" />
            <span>Badges{unclaimedAchCount > 0 ? ` (${unclaimedAchCount})` : ''}</span>
          </button>
        </div>

        {/* Tab Body */}
        <div className="overflow-y-auto pr-1 flex-1 space-y-3">
          {tab === 'challenge' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-300/30 bg-black/25 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs text-amber-200/80">
                  <span>{challenge.dateKey}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-semibold text-sky-300">{challenge.modifierLabel}</span>
                  <span className="ml-auto font-mono-num font-bold text-amber-300">
                    +{challenge.rewardCoins} Coins
                  </span>
                </div>

                <div>
                  <h3 className="font-display text-2xl font-bold text-amber-50">
                    {challenge.title}
                  </h3>
                  <p className="mt-1 text-sm text-amber-100/80">{challenge.description}</p>
                </div>

                <div className="flex items-center justify-between rounded-lg bg-white/5 px-3.5 py-2.5 text-xs">
                  <span className="text-amber-100/75">Objective</span>
                  <span className="font-mono-num font-bold text-amber-200">
                    Target: {challenge.goalTarget}{' '}
                    {challenge.goalType === 'score'
                      ? 'points'
                      : challenge.goalType === 'golden'
                        ? 'golden kites'
                        : challenge.goalType === 'combo'
                          ? 'x combo'
                          : challenge.goalType === 'boosts'
                            ? 'wind rings'
                            : 'stars'}
                  </span>
                </div>

                {dailyDone ? (
                  <div className="flex items-center justify-center gap-2 rounded-xl border border-emerald-400/40 bg-emerald-500/15 py-2.5 text-sm font-semibold text-emerald-200">
                    <Check className="h-4 w-4" />
                    <span>Completed Today — You can replay for fun!</span>
                  </div>
                ) : null}

                <button
                  onClick={onStartDaily}
                  disabled={!connected}
                  className="festival-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>{connected ? 'Play Daily Challenge' : 'Connecting...'}</span>
                </button>
              </div>
              <p className="text-center text-xs text-amber-100/60">
                A new themed festival sky modifier and reward rotates every day at midnight.
              </p>
            </div>
          )}

          {tab === 'streak' && (
            <div className="space-y-4">
              <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                {STREAK_REWARDS.map((reward, idx) => {
                  const isClaimed =
                    !canClaimToday
                      ? idx <= activeDaySlot
                      : idx < activeDaySlot;
                  const isToday = idx === activeDaySlot && canClaimToday;
                  return (
                    <div
                      key={idx}
                      className={`flex flex-col items-center justify-center rounded-xl border py-3 px-1.5 text-center ${
                        isToday
                          ? 'border-amber-300 bg-amber-400/20'
                          : isClaimed
                            ? 'border-emerald-400/35 bg-emerald-500/12'
                            : 'border-amber-200/15 bg-black/25'
                      }`}
                    >
                      <span className="text-[10px] font-semibold text-amber-100/70">
                        Day {idx + 1}
                      </span>
                      <span className="mt-1 font-mono-num text-sm font-bold text-amber-200">
                        +{reward}
                      </span>
                      <span className="mt-1 text-[10px]">
                        {isClaimed ? (
                          <Check className="h-3.5 w-3.5 text-emerald-300" />
                        ) : isToday ? (
                          <span className="font-semibold text-amber-300">Today</span>
                        ) : (
                          <span className="text-amber-100/45">Coins</span>
                        )}
                      </span>
                    </div>
                  );
                })}
              </div>

              {canClaimToday ? (
                <button
                  onClick={onClaimLoginBonus}
                  className="festival-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold cursor-pointer"
                >
                  <Trophy className="h-4 w-4" />
                  <span>
                    Claim Day {effectiveStreak + 1} Bonus (+
                    {STREAK_REWARDS[effectiveStreak % STREAK_REWARDS.length]} Coins)
                  </span>
                </button>
              ) : (
                <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/12 py-3 text-center text-sm font-semibold text-emerald-200">
                  Today&apos;s streak bonus claimed! Return tomorrow to keep your streak growing.
                </div>
              )}
            </div>
          )}

          {tab === 'achievements' && (
            <div className="space-y-2.5">
              {FESTIVAL_ACHIEVEMENTS.map((ach) => {
                const curr = getAchievementProgress(ach, progress);
                const done = curr >= ach.target;
                const claimed = progress.claimedAchievements.includes(ach.id);
                const pct = Math.min(100, Math.round((curr / ach.target) * 100));
                return (
                  <div
                    key={ach.id}
                    className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 ${
                      claimed
                        ? 'border-emerald-400/25 bg-emerald-500/10'
                        : done
                          ? 'border-amber-300/60 bg-amber-400/14'
                          : 'border-amber-200/15 bg-black/22'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-amber-50">{ach.title}</span>
                        <span className="font-mono-num text-[11px] font-semibold text-amber-300">
                          +{ach.rewardCoins}
                        </span>
                      </div>
                      <p className="text-xs text-amber-100/70">{ach.description}</p>
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-amber-100/12">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="font-mono-num text-[10px] text-amber-100/70">
                          {curr}/{ach.target}
                        </span>
                      </div>
                    </div>

                    {claimed ? (
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-300">
                        <Check className="h-4 w-4" />
                      </div>
                    ) : done ? (
                      <button
                        onClick={() => onClaimAchievement(ach.id)}
                        className="festival-btn-primary shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        Claim
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
