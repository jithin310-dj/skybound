import type { DailyChallengeSpec, DailyModifierId, KiteCustomization } from '../shared/protocol.ts';
import { defaultCustomizationForStyle, sanitizeKiteCustomization } from '../shared/protocol.ts';

const STORAGE_KEY = 'skybound_progress_v1';
const CUSTOM_KEY = 'skybound_custom_kite_v1';

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  rewardCoins: number;
  target: number;
}

export const FESTIVAL_ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_flight',
    title: 'First Flight',
    description: 'Complete your first festival match.',
    rewardCoins: 100,
    target: 1,
  },
  {
    id: 'star_seeker',
    title: 'Star Seeker',
    description: 'Collect 50 festival stars across matches.',
    rewardCoins: 180,
    target: 50,
  },
  {
    id: 'golden_hunter',
    title: 'Golden Hunter',
    description: 'Catch 3 special Golden Kite Rewards.',
    rewardCoins: 220,
    target: 3,
  },
  {
    id: 'combo_master',
    title: 'Combo Master',
    description: 'Reach a 5x combo streak in a match.',
    rewardCoins: 200,
    target: 5,
  },
  {
    id: 'sky_champion',
    title: 'Sky Champion',
    description: 'Score 1,200+ points in a single match.',
    rewardCoins: 260,
    target: 1200,
  },
  {
    id: 'daily_challenger',
    title: 'Daily Challenger',
    description: 'Complete a Daily Challenge run.',
    rewardCoins: 250,
    target: 1,
  },
  {
    id: 'festival_devotee',
    title: 'Festival Devotee',
    description: 'Reach a 3-day consecutive login streak.',
    rewardCoins: 300,
    target: 3,
  },
  {
    id: 'storm_dodger',
    title: 'Storm Dodger',
    description: 'Finish a full match with zero storm hits.',
    rewardCoins: 240,
    target: 1,
  },
];

export const STREAK_REWARDS = [100, 150, 220, 300, 400, 550, 800];

export interface PlayerProgress {
  coins: number;
  streak: number;
  lastClaimDate: string; // YYYY-MM-DD or ''
  lastDailyCompletedDate: string; // YYYY-MM-DD or ''
  totalMatches: number;
  totalStars: number;
  totalGolden: number;
  bestScore: number;
  bestCombo: number;
  dailyCompletedCount: number;
  stormFreeMatches: number;
  claimedAchievements: string[];
}

export interface MatchSummaryInput {
  score: number;
  starsCollected: number;
  goldenCollected: number;
  maxCombo: number;
  windBoostsHit: number;
  stormHits: number;
  isDailyChallenge: boolean;
  dailyChallenge?: DailyChallengeSpec;
}

export interface MatchRewardResult {
  progress: PlayerProgress;
  coinsEarned: number;
  dailyCompletedNow: boolean;
  newlyUnlocked: AchievementDef[];
}

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getYesterdayKey(date = new Date()): string {
  const prev = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
  return getTodayKey(prev);
}

const DAILY_TEMPLATES: Array<{
  title: string;
  description: string;
  modifier: DailyModifierId;
  modifierLabel: string;
  goalType: DailyChallengeSpec['goalType'];
  goalTarget: number;
  rewardCoins: number;
}> = [
  {
    title: 'Surya Sprint',
    description: 'Score 900+ points amidst fast high-altitude winds.',
    modifier: 'high_winds',
    modifierLabel: 'High Winds',
    goalType: 'score',
    goalTarget: 900,
    rewardCoins: 280,
  },
  {
    title: 'Golden Sky Hunt',
    description: 'Catch 2 Golden Kite Rewards before sunset ends.',
    modifier: 'golden_rush',
    modifierLabel: 'Golden Rush',
    goalType: 'golden',
    goalTarget: 2,
    rewardCoins: 320,
  },
  {
    title: 'Star Shower Fiesta',
    description: 'Collect 18 festival stars during rapid star showers.',
    modifier: 'star_fiesta',
    modifierLabel: 'Star Fiesta',
    goalType: 'stars',
    goalTarget: 18,
    rewardCoins: 300,
  },
  {
    title: 'Storm Dancer',
    description: 'Reach a 4x combo streak while weaving past extra thunderclouds.',
    modifier: 'storm_dancer',
    modifierLabel: 'Storm Surge',
    goalType: 'combo',
    goalTarget: 4,
    rewardCoins: 340,
  },
  {
    title: 'Thermal Wind Rider',
    description: 'Fly through 4 wind boost rings in one match.',
    modifier: 'wind_master',
    modifierLabel: 'Extra Thermals',
    goalType: 'boosts',
    goalTarget: 4,
    rewardCoins: 310,
  },
];

export function getDailyChallengeForDate(date = new Date()): DailyChallengeSpec {
  const dateKey = getTodayKey(date);
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }
  const tpl = DAILY_TEMPLATES[hash % DAILY_TEMPLATES.length];
  return {
    dateKey,
    id: `daily_${dateKey}`,
    ...tpl,
  };
}

export function getDefaultProgress(): PlayerProgress {
  return {
    coins: 200,
    streak: 0,
    lastClaimDate: '',
    lastDailyCompletedDate: '',
    totalMatches: 0,
    totalStars: 0,
    totalGolden: 0,
    bestScore: 0,
    bestCombo: 0,
    dailyCompletedCount: 0,
    stormFreeMatches: 0,
    claimedAchievements: [],
  };
}

export function loadProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    return {
      ...getDefaultProgress(),
      ...parsed,
      claimedAchievements: Array.isArray(parsed.claimedAchievements)
        ? parsed.claimedAchievements.filter((id): id is string => typeof id === 'string')
        : [],
    };
  } catch {
    return getDefaultProgress();
  }
}

export function saveProgress(progress: PlayerProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage quota failures
  }
}

export function loadSavedCustomization(): KiteCustomization {
  try {
    const raw = localStorage.getItem(CUSTOM_KEY);
    if (!raw) return defaultCustomizationForStyle('saffron');
    return sanitizeKiteCustomization(JSON.parse(raw));
  } catch {
    return defaultCustomizationForStyle('saffron');
  }
}

export function saveCustomization(custom: KiteCustomization): void {
  try {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify(custom));
  } catch {
    // ignore
  }
}

export function getEffectiveStreak(progress: PlayerProgress, now = new Date()): number {
  const today = getTodayKey(now);
  const yesterday = getYesterdayKey(now);
  if (progress.lastClaimDate === today || progress.lastClaimDate === yesterday) {
    return progress.streak;
  }
  return 0;
}

export function canClaimDailyBonus(progress: PlayerProgress, now = new Date()): boolean {
  return progress.lastClaimDate !== getTodayKey(now);
}

export function claimDailyLoginBonus(
  progress: PlayerProgress,
  now = new Date()
): { progress: PlayerProgress; reward: number; dayNumber: number } | null {
  const today = getTodayKey(now);
  if (progress.lastClaimDate === today) return null;

  const yesterday = getYesterdayKey(now);
  const nextStreak = progress.lastClaimDate === yesterday ? progress.streak + 1 : 1;
  const rewardIdx = (nextStreak - 1) % STREAK_REWARDS.length;
  const reward = STREAK_REWARDS[rewardIdx];

  const updated: PlayerProgress = {
    ...progress,
    coins: progress.coins + reward,
    streak: nextStreak,
    lastClaimDate: today,
  };
  saveProgress(updated);
  return {
    progress: updated,
    reward,
    dayNumber: rewardIdx + 1,
  };
}

export function getAchievementProgress(
  achievement: AchievementDef,
  progress: PlayerProgress
): number {
  switch (achievement.id) {
    case 'first_flight':
      return Math.min(achievement.target, progress.totalMatches);
    case 'star_seeker':
      return Math.min(achievement.target, progress.totalStars);
    case 'golden_hunter':
      return Math.min(achievement.target, progress.totalGolden);
    case 'combo_master':
      return Math.min(achievement.target, progress.bestCombo);
    case 'sky_champion':
      return Math.min(achievement.target, progress.bestScore);
    case 'daily_challenger':
      return Math.min(achievement.target, progress.dailyCompletedCount);
    case 'festival_devotee':
      return Math.min(achievement.target, progress.streak);
    case 'storm_dodger':
      return Math.min(achievement.target, progress.stormFreeMatches);
    default:
      return 0;
  }
}

export function claimAchievementReward(
  progress: PlayerProgress,
  achievementId: string
): { progress: PlayerProgress; reward: number } | null {
  const def = FESTIVAL_ACHIEVEMENTS.find((a) => a.id === achievementId);
  if (!def) return null;
  if (progress.claimedAchievements.includes(achievementId)) return null;
  if (getAchievementProgress(def, progress) < def.target) return null;

  const updated: PlayerProgress = {
    ...progress,
    coins: progress.coins + def.rewardCoins,
    claimedAchievements: [...progress.claimedAchievements, achievementId],
  };
  saveProgress(updated);
  return { progress: updated, reward: def.rewardCoins };
}

export function evaluateDailyGoalProgress(
  spec: DailyChallengeSpec,
  stats: Pick<
    MatchSummaryInput,
    'score' | 'starsCollected' | 'goldenCollected' | 'maxCombo' | 'windBoostsHit'
  >
): number {
  switch (spec.goalType) {
    case 'score':
      return stats.score;
    case 'stars':
      return stats.starsCollected;
    case 'golden':
      return stats.goldenCollected;
    case 'combo':
      return stats.maxCombo;
    case 'boosts':
      return stats.windBoostsHit;
  }
}

export function recordCompletedMatch(
  current: PlayerProgress,
  input: MatchSummaryInput,
  now = new Date()
): MatchRewardResult {
  const today = getTodayKey(now);
  const next: PlayerProgress = {
    ...current,
    totalMatches: current.totalMatches + 1,
    totalStars: current.totalStars + input.starsCollected,
    totalGolden: current.totalGolden + input.goldenCollected,
    bestScore: Math.max(current.bestScore, input.score),
    bestCombo: Math.max(current.bestCombo, input.maxCombo),
    stormFreeMatches: current.stormFreeMatches + (input.stormHits === 0 ? 1 : 0),
  };

  // Base participation + performance coins
  let coinsEarned = 40 + Math.min(200, Math.floor(input.score / 12));
  let dailyCompletedNow = false;

  if (input.isDailyChallenge && input.dailyChallenge) {
    const val = evaluateDailyGoalProgress(input.dailyChallenge, input);
    if (
      val >= input.dailyChallenge.goalTarget &&
      current.lastDailyCompletedDate !== today
    ) {
      dailyCompletedNow = true;
      next.lastDailyCompletedDate = today;
      next.dailyCompletedCount += 1;
      coinsEarned += input.dailyChallenge.rewardCoins;
    }
  }

  next.coins += coinsEarned;

  // Report achievements that just reached target and aren't claimed yet
  const newlyUnlocked = FESTIVAL_ACHIEVEMENTS.filter((a) => {
    if (current.claimedAchievements.includes(a.id)) return false;
    const before = getAchievementProgress(a, current);
    const after = getAchievementProgress(a, next);
    return before < a.target && after >= a.target;
  });

  saveProgress(next);
  return {
    progress: next,
    coinsEarned,
    dailyCompletedNow,
    newlyUnlocked,
  };
}

export function getFlyerRankTitle(coins: number): string {
  if (coins >= 3000) return 'Solar Legend';
  if (coins >= 1800) return 'Makar Champion';
  if (coins >= 1000) return 'Wind Master';
  if (coins >= 500) return 'Sky Artist';
  return 'Festival Flyer';
}
