import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  Award,
  Calendar,
  CloudLightning,
  Copy,
  Check,
  Crown,
  Flame,
  Palette,
  Pause,
  Play,
  RefreshCw,
  Settings,
  Sparkles,
  Star,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Wind,
  Zap,
  Magnet,
  ArrowLeft,
} from 'lucide-react';
import {
  KITE_EMBLEMS,
  KITE_PATTERNS,
  KITE_STYLES,
  MAX_PLAYERS_PER_ROOM,
  defaultCustomizationForStyle,
  type KiteCustomization,
  type MatchBannerPayload,
  type PublicRoomSummary,
  type QualityLevel,
  type RoomSnapshot,
  type ScoreEventPayload,
} from './shared/protocol.ts';
import { SkyboundEngine } from './game/engine.ts';
import { FestivalAudio } from './game/audio.ts';
import {
  FESTIVAL_ACHIEVEMENTS,
  canClaimDailyBonus,
  claimAchievementReward,
  claimDailyLoginBonus,
  evaluateDailyGoalProgress,
  getAchievementProgress,
  getDailyChallengeForDate,
  getEffectiveStreak,
  getFlyerRankTitle,
  getTodayKey,
  loadProgress,
  loadSavedCustomization,
  recordCompletedMatch,
  saveCustomization,
  type MatchRewardResult,
  type PlayerProgress,
} from './game/progression.ts';
import { VirtualJoystick } from './components/VirtualJoystick.tsx';
import { TouchDPad } from './components/TouchDPad.tsx';
import { SettingsModal, type TouchLayout, type TouchMode } from './components/SettingsModal.tsx';
import { KiteCustomizerModal } from './components/KiteCustomizerModal.tsx';
import { DailyRewardsModal } from './components/DailyRewardsModal.tsx';

type ScreenMode = 'menu' | 'join' | 'room';

interface FloatingToast {
  id: string;
  text: string;
  tone: 'gold' | 'star' | 'boost' | 'storm';
  left: number;
  top: number;
}

function formatTime(sec: number): string {
  const clamped = Math.max(0, Math.ceil(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function detectInitialQuality(): QualityLevel {
  if (typeof window === 'undefined') return 'medium';
  const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency || 4;
  if (isMobile && cores <= 4) return 'low';
  if (isMobile) return 'medium';
  return 'high';
}

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const coarsePointer =
    typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  return (
    coarsePointer ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.innerWidth < 1024
  );
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SkyboundEngine | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const audioRef = useRef<FestivalAudio | null>(null);
  const localIdRef = useRef<string>('');

  // Menu & Lobby state
  const [screen, setScreen] = useState<ScreenMode>('menu');
  const [playerName, setPlayerName] = useState(() => {
    try {
      return localStorage.getItem('skybound_name') || 'Aarav';
    } catch {
      return 'Aarav';
    }
  });
  const [kiteCustom, setKiteCustom] = useState<KiteCustomization>(() => loadSavedCustomization());
  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const dailyChallenge = useMemo(() => getDailyChallengeForDate(), []);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [dailyOpen, setDailyOpen] = useState(false);
  const [dailyTab, setDailyTab] = useState<'challenge' | 'streak' | 'achievements'>('challenge');
  const [lastMatchReward, setLastMatchReward] = useState<MatchRewardResult | null>(null);
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [openRooms, setOpenRooms] = useState<PublicRoomSummary[]>([]);
  const [lobbyError, setLobbyError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [connected, setConnected] = useState(false);
  const [webglLost, setWebglLost] = useState(false);

  // Room & Match state
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [mySocketId, setMySocketId] = useState('');
  const [boostEnergy, setBoostEnergy] = useState(1);
  const [speedKmh, setSpeedKmh] = useState(32);
  const [altitudeM, setAltitudeM] = useState(34);
  const [banner, setBanner] = useState<MatchBannerPayload | null>(null);
  const [toasts, setToasts] = useState<FloatingToast[]>([]);
  const [pulseCooldown, setPulseCooldown] = useState(false);
  const [boostHeld, setBoostHeld] = useState(false);

  // Settings state
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const [ambienceVolume, setAmbienceVolume] = useState(0.55);
  const [sfxVolume, setSfxVolume] = useState(0.78);
  const [quality, setQuality] = useState<QualityLevel>(detectInitialQuality);
  const [touchMode, setTouchMode] = useState<TouchMode>('auto');
  const [touchLayout, setTouchLayout] = useState<TouchLayout>(() => {
    try {
      const saved = localStorage.getItem('skybound_touch_layout');
      return saved === 'joystick' ? 'joystick' : 'dpad';
    } catch {
      return 'dpad';
    }
  });
  const [isTouchDevice, setIsTouchDevice] = useState(detectTouchDevice);

  // Input refs for keyboard + joystick/d-pad + touch camera orbit + double-tap boost
  const keysRef = useRef<Set<string>>(new Set());
  const joyRef = useRef({ x: 0, y: 0 });
  const boostHeldRef = useRef(false);
  const boostBtnHeldRef = useRef(false);
  const boostBurstActiveRef = useRef(false);
  const boostDoubleTapHeldPointerRef = useRef<number | null>(null);
  const doubleTapTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef({ time: 0, x: 0, y: 0 });
  const boostEnergyRef = useRef(1);
  const camOrbitRef = useRef({ yaw: 0, pitch: 0, dragging: false, lastX: 0, lastY: 0, pointerId: -1 });
  const lastCountdownRef = useRef<number>(-1);
  const bannerTimerRef = useRef<number | null>(null);
  const pulseTimerRef = useRef<number | null>(null);
  const initialCustomRef = useRef<KiteCustomization>(kiteCustom);
  const initialQualityRef = useRef<QualityLevel>(quality);
  const progressRef = useRef<PlayerProgress>(progress);
  const dailyChallengeRef = useRef(dailyChallenge);
  const lastPhaseRef = useRef<RoomSnapshot['phase'] | null>(null);
  const matchRecordedRef = useRef(false);

  progressRef.current = progress;
  dailyChallengeRef.current = dailyChallenge;

  const showTouchControls =
    touchMode === 'on' || (touchMode === 'auto' && isTouchDevice);

  const pushToast = useCallback((text: string, tone: FloatingToast['tone']) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const left = 44 + Math.random() * 12;
    const top = 28 + Math.random() * 10;
    setToasts((prev) => [...prev.slice(-4), { id, text, tone, left, top }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 1350);
  }, []);

  const showBanner = useCallback((payload: MatchBannerPayload) => {
    setBanner(payload);
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => {
      setBanner(null);
    }, payload.ttlMs);
  }, []);

  // Keep player preferences persisted locally
  useEffect(() => {
    try {
      localStorage.setItem('skybound_name', playerName);
    } catch {
      // ignore
    }
  }, [playerName]);

  useEffect(() => {
    saveCustomization(kiteCustom);
    try {
      localStorage.setItem('skybound_style', kiteCustom.styleId);
    } catch {
      // ignore
    }
    engineRef.current?.setLocalCustomization(kiteCustom);
    if (room && socketRef.current) {
      socketRef.current.emit('room:custom', { kiteCustom });
    }
  }, [kiteCustom, room?.roomCode]);

  // Listen for viewport resize to adjust auto touch controls
  useEffect(() => {
    const onResize = () => setIsTouchDevice(detectTouchDevice());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('skybound_touch_layout', touchLayout);
    } catch {
      // ignore
    }
  }, [touchLayout]);

  // Mount Three.js engine & audio once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const audio = new FestivalAudio();
    audioRef.current = audio;

    const engine = new SkyboundEngine(
      mount,
      initialCustomRef.current,
      initialQualityRef.current,
      audio,
      {
      onSendUpdate: (update) => {
        socketRef.current?.emit('player:update', update);
      },
      onLocalHudTick: (energy, spd, alt) => {
        boostEnergyRef.current = energy;
        setBoostEnergy(energy);
        setSpeedKmh(spd);
        setAltitudeM(alt);
      },
      onFireworkBurst: () => {
        audio.playFireworkPop();
      },
      onWebGLContextLost: () => {
        setWebglLost(true);
      },
    });
    engineRef.current = engine;

    // Connect Socket.IO client to same origin server
    const socket = io({
      transports: ['websocket', 'polling'],
      reconnectionAttempts: 12,
      reconnectionDelay: 800,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnected(true);
      const id = socket.id || '';
      localIdRef.current = id;
      setMySocketId(id);
      engine.setLocalPlayerId(id);
    });

    socket.on('disconnect', () => {
      setConnected(false);
    });

    socket.on('room:state', (snap: RoomSnapshot) => {
      setRoom(snap);
      engine.applySnapshot(snap);

      const prevPhase = lastPhaseRef.current;
      lastPhaseRef.current = snap.phase;

      // Record match results exactly once when transitioning to ended
      if (
        snap.phase === 'ended' &&
        (prevPhase === 'playing' || prevPhase === 'countdown') &&
        !matchRecordedRef.current
      ) {
        matchRecordedRef.current = true;
        const me = snap.players.find((p) => p.id === localIdRef.current);
        if (me) {
          const result = recordCompletedMatch(progressRef.current, {
            score: me.score,
            starsCollected: me.starsCollected,
            goldenCollected: me.goldenCollected,
            maxCombo: me.maxCombo,
            windBoostsHit: me.windBoostsHit ?? 0,
            stormHits: me.stormHits ?? 0,
            isDailyChallenge: Boolean(snap.isDailyChallenge),
            dailyChallenge: dailyChallengeRef.current,
          });
          setProgress(result.progress);
          setLastMatchReward(result);
        }
      } else if (snap.phase === 'countdown' || snap.phase === 'lobby') {
        matchRecordedRef.current = false;
        setLastMatchReward(null);
      }

      // Audio cues on countdown & match start/end
      if (snap.phase === 'countdown' && snap.countdownValue !== lastCountdownRef.current) {
        lastCountdownRef.current = snap.countdownValue;
        audio.playCountdownTick(false);
      } else if (snap.phase === 'playing' && lastCountdownRef.current !== 0) {
        lastCountdownRef.current = 0;
        audio.playCountdownTick(true);
      } else if (snap.phase === 'ended' && lastCountdownRef.current !== -99) {
        lastCountdownRef.current = -99;
        audio.playVictoryFanfare();
      } else if (snap.phase === 'lobby') {
        lastCountdownRef.current = -1;
      }
    });

    socket.on('score:event', (evt: ScoreEventPayload) => {
      if (evt.playerId === localIdRef.current) {
        if (evt.kind === 'storm') {
          audio.playStormHit();
          engine.triggerStormShake();
          pushToast(`Storm Shock ${evt.points}`, 'storm');
        } else if (evt.kind === 'boost') {
          audio.playBoost();
          pushToast(`Wind Boost +${evt.points}`, 'boost');
        } else if (evt.kind === 'golden') {
          audio.playStarCollect(5, true);
          engine.triggerPulseWave(evt.x, evt.y, evt.z, 0xfde047);
          pushToast(`Golden Kite +${evt.points}`, 'gold');
        } else {
          audio.playStarCollect(evt.combo, false);
          pushToast(
            evt.combo > 1 ? `+${evt.points}  ${evt.combo}x` : `+${evt.points}`,
            evt.kind === 'shower' ? 'gold' : 'star'
          );
        }
      }
    });

    socket.on('player:pulse', (data: { playerId: string; x: number; y: number; z: number }) => {
      engine.triggerPulseWave(data.x, data.y, data.z, data.playerId === localIdRef.current ? 0xfde047 : 0x38bdf8);
    });

    socket.on('match:banner', (payload: MatchBannerPayload) => {
      showBanner(payload);
    });

    // Unlock audio gracefully on first user gesture
    const unlockAudio = () => {
      audio.unlock();
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
    };
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keydown', unlockAudio);
      if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
      if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
      if (doubleTapTimerRef.current) window.clearTimeout(doubleTapTimerRef.current);
      socket.disconnect();
      engine.dispose();
      audio.dispose();
    };
  }, [pushToast, showBanner]);

  // Sync quality & audio preferences into engine
  useEffect(() => {
    engineRef.current?.setQuality(quality);
  }, [quality]);

  useEffect(() => {
    audioRef.current?.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    audioRef.current?.setAmbienceVolume(ambienceVolume);
  }, [ambienceVolume]);

  useEffect(() => {
    audioRef.current?.setSfxVolume(sfxVolume);
  }, [sfxVolume]);

  useEffect(() => {
    engineRef.current?.setPaused(settingsOpen && room?.phase === 'playing');
  }, [settingsOpen, room?.phase]);

  useEffect(() => {
    const activeMatch = room?.phase === 'playing' || room?.phase === 'countdown';
    engineRef.current?.setShowcaseMode(customizerOpen && !activeMatch);
  }, [customizerOpen, room?.phase]);

  // Push merged keyboard + virtual joystick inputs to engine
  const syncControls = useCallback(() => {
    const keys = keysRef.current;
    let kx = 0;
    let ky = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) kx -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) kx += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) ky += 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) ky -= 1;

    const moveX = Math.max(-1, Math.min(1, kx + joyRef.current.x));
    const moveY = Math.max(-1, Math.min(1, ky + joyRef.current.y));
    const boosting =
      boostBtnHeldRef.current ||
      boostHeldRef.current ||
      boostBurstActiveRef.current ||
      boostDoubleTapHeldPointerRef.current !== null ||
      keys.has('Space') ||
      keys.has('ShiftLeft') ||
      keys.has('ShiftRight');

    engineRef.current?.setControlInput({
      moveX,
      moveY,
      boosting,
      cameraYawOffset: camOrbitRef.current.yaw,
      cameraPitchOffset: camOrbitRef.current.pitch,
    });
  }, []);

  const refreshBoostVisual = useCallback(() => {
    const active =
      boostBtnHeldRef.current ||
      boostBurstActiveRef.current ||
      boostDoubleTapHeldPointerRef.current !== null;
    boostHeldRef.current = active;
    setBoostHeld(active);
    syncControls();
  }, [syncControls]);

  const clearAllBoostStates = useCallback(() => {
    if (doubleTapTimerRef.current) {
      window.clearTimeout(doubleTapTimerRef.current);
      doubleTapTimerRef.current = null;
    }
    boostBtnHeldRef.current = false;
    boostBurstActiveRef.current = false;
    boostDoubleTapHeldPointerRef.current = null;
    boostHeldRef.current = false;
    setBoostHeld(false);
    syncControls();
  }, [syncControls]);

  const triggerDoubleTapBoost = useCallback(
    (pointerId: number) => {
      if (room?.phase !== 'playing' || boostEnergyRef.current <= 0.08) return;
      audioRef.current?.unlock();
      audioRef.current?.playBoost();
      if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
        try {
          navigator.vibrate(18);
        } catch {
          // ignore on unsupported devices
        }
      }
      boostBurstActiveRef.current = true;
      boostDoubleTapHeldPointerRef.current = pointerId;
      refreshBoostVisual();
      pushToast('Boost!', 'boost');

      if (doubleTapTimerRef.current) window.clearTimeout(doubleTapTimerRef.current);
      doubleTapTimerRef.current = window.setTimeout(() => {
        doubleTapTimerRef.current = null;
        boostBurstActiveRef.current = false;
        refreshBoostVisual();
      }, 1150);
    },
    [pushToast, refreshBoostVisual, room?.phase]
  );

  const triggerCollectPulse = useCallback(() => {
    if (pulseCooldown || room?.phase !== 'playing') return;
    audioRef.current?.unlock();
    audioRef.current?.playMagnetPulse();
    socketRef.current?.emit('player:collectPulse');
    engineRef.current?.triggerPulseWave(undefined, undefined, undefined, 0xfde047);
    setPulseCooldown(true);
    if (pulseTimerRef.current) window.clearTimeout(pulseTimerRef.current);
    pulseTimerRef.current = window.setTimeout(() => setPulseCooldown(false), 1450);
  }, [pulseCooldown, room?.phase]);

  // Desktop keyboard bindings
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (room?.phase === 'playing') setSettingsOpen((prev) => !prev);
        return;
      }
      if (e.code === 'KeyM') {
        setMuted((prev) => !prev);
        return;
      }
      if (e.code === 'KeyE' && room?.phase === 'playing') {
        triggerCollectPulse();
        return;
      }
      keysRef.current.add(e.code);
      syncControls();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      syncControls();
    };
    const onBlur = () => {
      keysRef.current.clear();
      joyRef.current = { x: 0, y: 0 };
      clearAllBoostStates();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [clearAllBoostStates, room?.phase, syncControls, triggerCollectPulse]);

  // Camera drag + double-tap-to-boost handlers on open 3D viewport
  const onViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (room?.phase !== 'playing') return;

    const now = performance.now();
    const prev = lastTapRef.current;
    const dist = Math.hypot(e.clientX - prev.x, e.clientY - prev.y);
    if (now - prev.time <= 320 && dist <= 72) {
      lastTapRef.current = { time: 0, x: 0, y: 0 };
      triggerDoubleTapBoost(e.pointerId);
    } else {
      lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
    }

    camOrbitRef.current.dragging = true;
    camOrbitRef.current.pointerId = e.pointerId;
    camOrbitRef.current.lastX = e.clientX;
    camOrbitRef.current.lastY = e.clientY;
  };
  const onViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!camOrbitRef.current.dragging || camOrbitRef.current.pointerId !== e.pointerId) return;
    const dx = e.clientX - camOrbitRef.current.lastX;
    const dy = e.clientY - camOrbitRef.current.lastY;
    camOrbitRef.current.lastX = e.clientX;
    camOrbitRef.current.lastY = e.clientY;
    camOrbitRef.current.yaw = Math.max(-1.1, Math.min(1.1, camOrbitRef.current.yaw - dx * 0.0055));
    camOrbitRef.current.pitch = Math.max(-0.35, Math.min(0.65, camOrbitRef.current.pitch + dy * 0.0045));
    syncControls();
  };
  const onViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (boostDoubleTapHeldPointerRef.current === e.pointerId) {
      boostDoubleTapHeldPointerRef.current = null;
      refreshBoostVisual();
    }
    if (camOrbitRef.current.pointerId === e.pointerId) {
      camOrbitRef.current.dragging = false;
      camOrbitRef.current.pointerId = -1;
      // Gently return orbit look offset toward straight ahead
      camOrbitRef.current.yaw *= 0.55;
      camOrbitRef.current.pitch *= 0.55;
      syncControls();
    }
  };

  const fetchOpenRooms = useCallback(async () => {
    try {
      const res = await fetch('/api/rooms');
      if (!res.ok) return;
      const data = (await res.json()) as { rooms?: PublicRoomSummary[] };
      setOpenRooms(data.rooms || []);
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    if (screen === 'join') {
      void fetchOpenRooms();
      const t = window.setInterval(() => void fetchOpenRooms(), 4000);
      return () => window.clearInterval(t);
    }
  }, [screen, fetchOpenRooms]);

  // Room actions
  const handleStartSolo = () => {
    audioRef.current?.unlock();
    setLobbyError(null);
    setCustomizerOpen(false);
    setLastMatchReward(null);
    socketRef.current?.emit(
      'room:create',
      { name: playerName, kiteStyle: kiteCustom.styleId, kiteCustom, solo: true },
      (res: { ok: boolean; room?: RoomSnapshot; error?: string }) => {
        if (res.ok && res.room) {
          setRoom(res.room);
          setScreen('room');
        } else {
          setLobbyError(res.error || 'Could not start flight.');
        }
      }
    );
  };

  const handleStartDailyChallenge = () => {
    audioRef.current?.unlock();
    setLobbyError(null);
    setDailyOpen(false);
    setCustomizerOpen(false);
    setLastMatchReward(null);
    socketRef.current?.emit(
      'room:create',
      {
        name: playerName,
        kiteStyle: kiteCustom.styleId,
        kiteCustom,
        solo: true,
        dailyModifier: dailyChallenge.modifier,
      },
      (res: { ok: boolean; room?: RoomSnapshot; error?: string }) => {
        if (res.ok && res.room) {
          setRoom(res.room);
          setScreen('room');
        } else {
          setLobbyError(res.error || 'Could not start Daily Challenge.');
        }
      }
    );
  };

  const handleCreateRoom = () => {
    audioRef.current?.unlock();
    setLobbyError(null);
    setCustomizerOpen(false);
    setLastMatchReward(null);
    socketRef.current?.emit(
      'room:create',
      { name: playerName, kiteStyle: kiteCustom.styleId, kiteCustom, solo: false },
      (res: { ok: boolean; room?: RoomSnapshot; error?: string }) => {
        if (res.ok && res.room) {
          setRoom(res.room);
          setScreen('room');
        } else {
          setLobbyError(res.error || 'Could not create room.');
        }
      }
    );
  };

  const handleJoinRoom = (codeOverride?: string) => {
    audioRef.current?.unlock();
    setLobbyError(null);
    setCustomizerOpen(false);
    setLastMatchReward(null);
    const code = (codeOverride ?? joinCodeInput).trim().toUpperCase();
    if (!code) {
      setLobbyError('Enter a room code to join.');
      return;
    }
    socketRef.current?.emit(
      'room:join',
      { roomCode: code, name: playerName, kiteStyle: kiteCustom.styleId, kiteCustom },
      (res: { ok: boolean; room?: RoomSnapshot; error?: string }) => {
        if (res.ok && res.room) {
          setRoom(res.room);
          setScreen('room');
        } else {
          setLobbyError(res.error || 'Could not join room.');
        }
      }
    );
  };

  const handleClaimLoginBonus = () => {
    audioRef.current?.unlock();
    const res = claimDailyLoginBonus(progress);
    if (!res) return;
    setProgress(res.progress);
    audioRef.current?.playStarCollect(4, true);
    pushToast(`Day ${res.dayNumber} Bonus +${res.reward}`, 'gold');
  };

  const handleClaimAchievement = (id: string) => {
    audioRef.current?.unlock();
    const res = claimAchievementReward(progress, id);
    if (!res) return;
    setProgress(res.progress);
    audioRef.current?.playStarCollect(5, true);
    pushToast(`Badge Reward +${res.reward}`, 'gold');
  };

  const openDailyHub = (tab: 'challenge' | 'streak' | 'achievements') => {
    audioRef.current?.unlock();
    setDailyTab(tab);
    setDailyOpen(true);
  };

  const handleHostStartMatch = () => {
    audioRef.current?.unlock();
    setCustomizerOpen(false);
    setLastMatchReward(null);
    socketRef.current?.emit('room:start');
  };

  const handleRematch = () => {
    audioRef.current?.unlock();
    setLastMatchReward(null);
    socketRef.current?.emit('room:rematch');
  };

  const handleLeaveRoom = () => {
    clearAllBoostStates();
    socketRef.current?.emit('room:leave');
    engineRef.current?.clearMatchEntities();
    setRoom(null);
    setSettingsOpen(false);
    setCustomizerOpen(false);
    setLastMatchReward(null);
    setScreen('menu');
    setBanner(null);
  };

  const handleCopyCode = () => {
    if (!room?.roomCode) return;
    navigator.clipboard?.writeText(room.roomCode).catch(() => undefined);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1600);
  };

  const handleJoystickChange = useCallback(
    (x: number, y: number) => {
      joyRef.current = { x, y };
      syncControls();
    },
    [syncControls]
  );

  const setBoostButton = (pressed: boolean) => {
    audioRef.current?.unlock();
    boostBtnHeldRef.current = pressed;
    refreshBoostVisual();
  };

  // Ranked leaderboard
  const rankedPlayers = useMemo(() => {
    if (!room) return [];
    return [...room.players].sort((a, b) => b.score - a.score);
  }, [room]);

  const myPlayer = useMemo(() => {
    return room?.players.find((p) => p.id === mySocketId) ?? null;
  }, [room, mySocketId]);

  const isHost = Boolean(myPlayer?.isHost);
  const inMatch = room?.phase === 'playing';
  const inCountdown = room?.phase === 'countdown';
  const inEnded = room?.phase === 'ended';
  const inLobby = room?.phase === 'lobby';
  const isFinalSeconds = inMatch && (room?.timeRemainingSec ?? 99) <= 15;

  const effectiveStreak = getEffectiveStreak(progress);
  const canClaimLogin = canClaimDailyBonus(progress);
  const unclaimedAchievements = FESTIVAL_ACHIEVEMENTS.filter(
    (a) =>
      !progress.claimedAchievements.includes(a.id) &&
      getAchievementProgress(a, progress) >= a.target
  ).length;
  const totalUnclaimed = (canClaimLogin ? 1 : 0) + unclaimedAchievements;
  const dailyDoneToday = progress.lastDailyCompletedDate === getTodayKey();
  const dailyGoalCurrent = myPlayer
    ? evaluateDailyGoalProgress(dailyChallenge, {
        score: myPlayer.score,
        starsCollected: myPlayer.starsCollected,
        goldenCollected: myPlayer.goldenCollected,
        maxCombo: myPlayer.maxCombo,
        windBoostsHit: myPlayer.windBoostsHit ?? 0,
      })
    : 0;

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#141122] text-amber-50">
      {/* Dedicated WebGL canvas mount (never re-rendered on React state updates) */}
      <div
        ref={canvasMountRef}
        onPointerDown={onViewportPointerDown}
        onPointerMove={onViewportPointerMove}
        onPointerUp={onViewportPointerUp}
        onPointerCancel={onViewportPointerUp}
        className="absolute inset-0 z-0 h-full w-full touch-none"
      />

      {webglLost && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#181228]/90 p-6 text-center">
          <div className="festival-panel max-w-sm rounded-2xl p-6 space-y-3">
            <h2 className="font-display text-2xl font-semibold">Graphics Context Paused</h2>
            <p className="text-sm text-amber-100/80">
              Your device temporarily paused 3D rendering. Refresh or lower quality in settings to resume flying.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="festival-btn-primary w-full rounded-xl py-2.5 text-sm font-semibold cursor-pointer"
            >
              Reload Game
            </button>
          </div>
        </div>
      )}

      {/* Subtle warm vignette along outer edges for legibility without darkening center sky */}
      <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-b from-[#160f24]/38 via-transparent to-[#160f24]/35" />

      {/* START MENU (Floats over live sunlit Makar Sankranti skyline) */}
      {!room && screen === 'menu' && !customizerOpen && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-4 sm:p-8">
          {/* Top bar: progression summary + daily hub + utility buttons */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="pointer-events-auto flex flex-wrap items-center gap-2 text-xs font-medium text-amber-100/90 drop-shadow-[0_2px_6px_rgba(0,0,0,0.6)]">
              <span className="font-semibold text-amber-200">
                {getFlyerRankTitle(progress.coins)}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-num text-amber-300">{progress.coins} Coins</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-mono-num text-orange-200">
                <Flame className="h-3.5 w-3.5 text-orange-400" />
                {effectiveStreak}d streak
              </span>
            </div>
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                onClick={() => openDailyHub(canClaimLogin ? 'streak' : 'challenge')}
                className="festival-hud flex h-10 items-center gap-2 rounded-xl px-3 text-xs font-semibold text-amber-100 hover:text-amber-300 transition-colors cursor-pointer"
              >
                <Calendar className="h-4 w-4 text-amber-300" />
                <span>Daily Hub</span>
                {totalUnclaimed > 0 && (
                  <span className="rounded-md bg-amber-400 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-[#1b1228]">
                    {totalUnclaimed}
                  </span>
                )}
              </button>
              <button
                onClick={() => setMuted((m) => !m)}
                aria-label={muted ? 'Unmute sound' : 'Mute sound'}
                className="festival-hud flex h-10 w-10 items-center justify-center rounded-xl text-amber-100 hover:text-amber-300 transition-colors cursor-pointer"
              >
                {muted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4" />}
              </button>
              <button
                onClick={() => setSettingsOpen(true)}
                aria-label="Open settings"
                className="festival-hud flex h-10 w-10 items-center justify-center rounded-xl text-amber-100 hover:text-amber-300 transition-colors cursor-pointer"
              >
                <Settings className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Center-bottom editorial title & sleek action panel */}
          <div className="mx-auto flex w-full max-w-5xl flex-col items-center gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="text-center lg:text-left">
              <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-amber-50 drop-shadow-[0_6px_24px_rgba(15,8,28,0.65)]">
                SKYBOUND
              </h1>
              <p className="mt-1.5 text-base sm:text-lg font-medium text-amber-200/95 drop-shadow-[0_2px_10px_rgba(15,8,28,0.7)]">
                The Great Kite Festival
              </p>
            </div>

            <div className="pointer-events-auto festival-panel w-full max-w-md rounded-2xl p-5 space-y-4">
              {/* Name & Kite Design */}
              <div className="space-y-3">
                <label className="block">
                  <span className="text-xs font-medium text-amber-100/75">Flyer Name</span>
                  <input
                    type="text"
                    maxLength={16}
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder="Enter your name"
                    className="mt-1 w-full rounded-xl border border-amber-200/25 bg-[#120d20]/80 px-3.5 py-2.5 text-sm font-medium text-amber-50 outline-none focus:border-amber-400"
                  />
                </label>

                <div>
                  <div className="flex items-center justify-between text-xs text-amber-100/75">
                    <span>
                      Kite:{' '}
                      <span className="text-amber-200 font-medium">
                        {KITE_PATTERNS.find((p) => p.id === kiteCustom.pattern)?.name ?? 'Custom'}
                        {kiteCustom.emblem !== 'none'
                          ? ` · ${KITE_EMBLEMS.find((e) => e.id === kiteCustom.emblem)?.name}`
                          : ''}
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setCustomizerOpen(true)}
                      className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:text-amber-100 cursor-pointer"
                    >
                      <Palette className="h-3.5 w-3.5" />
                      <span>Customize</span>
                    </button>
                  </div>
                  <div className="mt-2 grid grid-cols-6 gap-2">
                    {KITE_STYLES.map((style) => {
                      const matchesPreset =
                        kiteCustom.styleId === style.id &&
                        kiteCustom.primaryColor.toLowerCase() === style.primary.toLowerCase() &&
                        kiteCustom.secondaryColor.toLowerCase() === style.secondary.toLowerCase() &&
                        kiteCustom.pattern === style.pattern &&
                        kiteCustom.emblem === style.emblem;
                      return (
                        <button
                          key={style.id}
                          type="button"
                          onClick={() => setKiteCustom(defaultCustomizationForStyle(style.id))}
                          title={style.name}
                          aria-label={style.name}
                          className={`relative h-10 rounded-lg border-2 transition-transform cursor-pointer ${
                            matchesPreset
                              ? 'scale-105 border-amber-200 shadow-lg'
                              : 'border-white/15 hover:scale-105'
                          }`}
                          style={{
                            background: `linear-gradient(135deg, ${style.primary} 0%, ${style.secondary} 100%)`,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>

              {lobbyError && (
                <div className="rounded-lg bg-rose-500/20 border border-rose-400/35 px-3 py-2 text-xs text-rose-100">
                  {lobbyError}
                </div>
              )}

              {/* Primary CTAs */}
              <div className="space-y-2.5 pt-1">
                <button
                  onClick={handleStartSolo}
                  disabled={!connected}
                  className="festival-btn-primary flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>{connected ? 'Play Solo' : 'Connecting...'}</span>
                </button>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    onClick={handleCreateRoom}
                    disabled={!connected}
                    className="festival-btn-secondary flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <Users className="h-4 w-4" />
                    <span>Create Room</span>
                  </button>
                  <button
                    onClick={() => {
                      setLobbyError(null);
                      setScreen('join');
                    }}
                    disabled={!connected}
                    className="festival-btn-secondary flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <Wind className="h-4 w-4" />
                    <span>Join Room</span>
                  </button>
                </div>

                {/* Daily Challenge quick entry */}
                <button
                  type="button"
                  onClick={() => openDailyHub('challenge')}
                  className="flex w-full items-center justify-between gap-2 rounded-xl border border-amber-300/28 bg-amber-400/10 px-3.5 py-2.5 text-left text-xs hover:bg-amber-400/18 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 font-semibold text-amber-200">
                      <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                      <span className="truncate">Daily: {dailyChallenge.title}</span>
                    </div>
                    <div className="truncate text-[11px] text-amber-100/70">
                      {dailyChallenge.modifierLabel} · {dailyDoneToday ? 'Completed today' : `+${dailyChallenge.rewardCoins} Coins`}
                    </div>
                  </div>
                  <span className="shrink-0 font-semibold text-amber-300">
                    {dailyDoneToday ? 'Replay' : 'Open'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* JOIN ROOM SCREEN */}
      {!room && screen === 'join' && !customizerOpen && (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-4">
          <div className="festival-panel w-full max-w-md rounded-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-amber-200/15 pb-3.5">
              <button
                onClick={() => setScreen('menu')}
                className="flex items-center gap-1.5 text-sm font-medium text-amber-200 hover:text-amber-50 cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
              <h2 className="font-display text-2xl font-semibold">Join a Festival Room</h2>
              <button
                onClick={() => void fetchOpenRooms()}
                aria-label="Refresh rooms"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-amber-200 hover:bg-amber-200/10 cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" />
              </button>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                placeholder="ROOM CODE"
                className="font-mono-num flex-1 rounded-xl border border-amber-200/25 bg-[#120d20]/85 px-4 py-2.5 text-center text-base font-bold uppercase tracking-widest text-amber-100 outline-none focus:border-amber-400"
              />
              <button
                onClick={() => handleJoinRoom()}
                className="festival-btn-primary rounded-xl px-5 py-2.5 text-sm font-semibold cursor-pointer whitespace-nowrap"
              >
                Join
              </button>
            </div>

            {lobbyError && (
              <div className="rounded-lg bg-rose-500/20 border border-rose-400/35 px-3 py-2 text-xs text-rose-100">
                {lobbyError}
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-semibold text-amber-100/75">Open Rooms</div>
              {openRooms.length === 0 ? (
                <div className="rounded-xl border border-amber-200/12 bg-black/20 p-4 text-center text-xs text-amber-100/65">
                  No open rooms yet. Create one and share the code with up to 3 friends.
                </div>
              ) : (
                <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                  {openRooms.map((r) => (
                    <div
                      key={r.roomCode}
                      className="flex items-center justify-between rounded-xl border border-amber-200/18 bg-black/25 px-3.5 py-2.5"
                    >
                      <div>
                        <div className="font-mono-num text-sm font-bold text-amber-200">
                          {r.roomCode}
                        </div>
                        <div className="text-xs text-amber-100/65">
                          Host: {r.hostName} · {r.playerCount}/{r.maxPlayers} flyers
                        </div>
                      </div>
                      <button
                        onClick={() => handleJoinRoom(r.roomCode)}
                        className="festival-btn-secondary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        Join
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-amber-200/12 pt-3 text-xs">
              <div className="flex items-center gap-2 text-amber-100/80">
                <span
                  className="h-5 w-5 rounded border border-amber-100/40"
                  style={{
                    background: `linear-gradient(135deg, ${kiteCustom.primaryColor}, ${kiteCustom.secondaryColor})`,
                  }}
                />
                <span>
                  {KITE_PATTERNS.find((p) => p.id === kiteCustom.pattern)?.name ?? 'Custom'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCustomizerOpen(true)}
                className="inline-flex items-center gap-1 font-semibold text-amber-300 hover:text-amber-100 cursor-pointer"
              >
                <Palette className="h-3.5 w-3.5" />
                <span>Customize Kite</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MULTIPLAYER LOBBY */}
      {room && inLobby && !customizerOpen && (
        <div className="absolute inset-0 z-20 flex items-center justify-center p-4">
          <div className="festival-panel w-full max-w-lg rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/15 pb-4">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold">Festival Lobby</h2>
                <p className="text-xs text-amber-100/70">
                  Invite 1–3 friends with your room code ({room.players.length}/{MAX_PLAYERS_PER_ROOM} players)
                </p>
              </div>
              <button
                onClick={handleCopyCode}
                className="festival-btn-secondary flex items-center gap-2 rounded-xl px-4 py-2 font-mono-num text-sm font-bold tracking-widest text-amber-200 cursor-pointer"
              >
                <span>{room.roomCode}</span>
                {copiedCode ? <Check className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>

            {/* Player Slots */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {Array.from({ length: MAX_PLAYERS_PER_ROOM }).map((_, idx) => {
                const p = room.players[idx];
                if (!p) {
                  return (
                    <div
                      key={`empty_${idx}`}
                      className="flex h-16 items-center justify-center rounded-xl border border-dashed border-amber-200/20 bg-black/15 text-xs text-amber-100/45"
                    >
                      Waiting for flyer...
                    </div>
                  );
                }
                const styleMeta = KITE_STYLES.find((s) => s.id === p.kiteStyle) ?? KITE_STYLES[0];
                const primary = p.kiteCustom?.primaryColor ?? styleMeta.primary;
                const secondary = p.kiteCustom?.secondaryColor ?? styleMeta.secondary;
                const patName = p.kiteCustom
                  ? (KITE_PATTERNS.find((pt) => pt.id === p.kiteCustom?.pattern)?.name ?? styleMeta.name)
                  : styleMeta.name;
                return (
                  <div
                    key={p.id}
                    className="flex h-16 items-center gap-3 rounded-xl border border-amber-200/22 bg-black/28 px-3.5"
                  >
                    <div
                      className="h-9 w-9 shrink-0 rounded-lg border border-amber-100/40"
                      style={{
                        background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-amber-50">
                          {p.name}
                        </span>
                        {p.isHost && <Crown className="h-3.5 w-3.5 shrink-0 text-amber-300" />}
                      </div>
                      <div className="truncate text-[11px] text-amber-100/65">
                        {p.id === mySocketId ? 'You · ' : ''}
                        {patName}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Kite style switch & studio in lobby */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-amber-200/12 pt-3">
              <div className="flex items-center gap-2">
                {KITE_STYLES.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setKiteCustom(defaultCustomizationForStyle(s.id))}
                    aria-label={s.name}
                    className={`h-7 w-7 rounded-md border-2 transition-transform cursor-pointer ${
                      kiteCustom.styleId === s.id ? 'scale-110 border-amber-200' : 'border-white/20'
                    }`}
                    style={{
                      background: `linear-gradient(135deg, ${s.primary}, ${s.secondary})`,
                    }}
                  />
                ))}
              </div>
              <button
                type="button"
                onClick={() => setCustomizerOpen(true)}
                className="festival-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-amber-200 cursor-pointer"
              >
                <Palette className="h-3.5 w-3.5" />
                <span>Customize</span>
              </button>
            </div>

            <div className="flex items-center gap-3 pt-1">
              <button
                onClick={handleLeaveRoom}
                className="festival-btn-secondary rounded-xl px-4 py-3 text-sm font-semibold cursor-pointer"
              >
                Leave
              </button>
              {isHost ? (
                <button
                  onClick={handleHostStartMatch}
                  className="festival-btn-primary flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Start Match</span>
                </button>
              ) : (
                <div className="flex-1 rounded-xl border border-amber-200/15 bg-black/20 py-3 text-center text-sm font-medium text-amber-200/85">
                  Waiting for host to start...
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ANIMATED MATCH COUNTDOWN */}
      {room && inCountdown && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center">
          <div
            key={room.countdownValue}
            className="animate-countdown-pop text-center"
          >
            <div className="font-display text-8xl sm:text-9xl font-bold text-amber-200 drop-shadow-[0_8px_30px_rgba(234,88,12,0.7)]">
              {room.countdownValue > 0 ? room.countdownValue : 'FLY!'}
            </div>
            <div className="mt-2 text-sm font-semibold tracking-wide text-amber-100/90 drop-shadow">
              Catch stars · Ride wind rings · Avoid storm clouds
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE GAMEPLAY HUD */}
      {room && inMatch && (
        <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
          {/* Top HUD row */}
          <div className="flex items-start justify-between gap-2">
            {/* Top-left: Score, Combo, Boost meter (+ compact Points Guide on mobile) */}
            <div className="flex flex-col items-start gap-1.5">
              <div className="festival-hud rounded-xl px-3.5 py-2.5 min-w-[138px] sm:min-w-[164px]">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-mono-num text-xl sm:text-2xl font-bold text-amber-200">
                    {myPlayer?.score ?? 0}
                  </span>
                  {(myPlayer?.combo ?? 0) > 1 && (
                    <span className="font-mono-num text-xs font-bold text-orange-300">
                      {myPlayer?.combo}x Combo
                    </span>
                  )}
                </div>
                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-amber-100/15">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500 transition-[width] duration-100"
                    style={{ width: `${Math.round(boostEnergy * 100)}%` }}
                  />
                </div>
                <div className="mt-1 flex justify-between text-[10px] font-mono-num text-amber-100/65">
                  <span>{speedKmh} km/h</span>
                  <span>{altitudeM}m</span>
                </div>
              </div>

              {showTouchControls && (
                <div className="festival-hud rounded-lg px-2.5 py-1.5 min-w-[138px] space-y-0.5 text-[10px] leading-tight">
                  <div className="flex items-center justify-between gap-2 text-amber-100/90">
                    <span className="flex items-center gap-1"><Star className="h-2.5 w-2.5 text-yellow-300 fill-yellow-300" />Star</span>
                    <span className="font-mono-num font-bold text-yellow-200">+50</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-amber-100/90">
                    <span className="flex items-center gap-1"><Sparkles className="h-2.5 w-2.5 text-amber-300" />Shower</span>
                    <span className="font-mono-num font-bold text-amber-200">+80</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-amber-100/90">
                    <span className="flex items-center gap-1"><Crown className="h-2.5 w-2.5 text-orange-300" />Golden</span>
                    <span className="font-mono-num font-bold text-orange-300">+250</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-amber-100/90">
                    <span className="flex items-center gap-1"><Wind className="h-2.5 w-2.5 text-sky-300" />Ring</span>
                    <span className="font-mono-num font-bold text-sky-300">+35</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-amber-100/90">
                    <span className="flex items-center gap-1"><CloudLightning className="h-2.5 w-2.5 text-rose-400" />Storm</span>
                    <span className="font-mono-num font-bold text-rose-400">-40</span>
                  </div>
                </div>
              )}
            </div>

            {/* Top-center: Match timer & active event banner */}
            <div className="flex flex-col items-center gap-2">
              <div
                className={`festival-hud rounded-xl px-4 py-2 text-center ${
                  isFinalSeconds ? 'border-rose-400/70' : ''
                }`}
              >
                <div
                  className={`font-mono-num text-xl sm:text-2xl font-bold tracking-wide ${
                    isFinalSeconds ? 'text-rose-300' : 'text-amber-50'
                  }`}
                >
                  {formatTime(room.timeRemainingSec)}
                </div>
                {room.starShowerActive && (
                  <div className="flex items-center justify-center gap-1 text-[10px] font-semibold text-amber-300">
                    <Sparkles className="h-3 w-3" />
                    <span>Star Shower</span>
                  </div>
                )}
              </div>

              {room.isDailyChallenge && (
                <div
                  className={`festival-hud rounded-lg px-3 py-1 text-[11px] font-semibold ${
                    dailyGoalCurrent >= dailyChallenge.goalTarget
                      ? 'border-emerald-400/50 text-emerald-200'
                      : 'text-amber-200'
                  }`}
                >
                  {dailyChallenge.title} ·{' '}
                  <span className="font-mono-num">
                    {dailyGoalCurrent}/{dailyChallenge.goalTarget}
                  </span>
                </div>
              )}

              {banner && (
                <div className="festival-hud rounded-lg px-3.5 py-1.5 text-xs font-semibold text-amber-100">
                  {banner.message}
                </div>
              )}
            </div>

            {/* Top-right: Live rankings + quick Pause / Audio buttons */}
            <div className="flex flex-col items-end gap-2">
              <div className="pointer-events-auto flex items-center gap-1.5">
                <button
                  onClick={() => setMuted((m) => !m)}
                  aria-label="Toggle sound"
                  className="festival-hud flex h-9 w-9 items-center justify-center rounded-lg text-amber-100 hover:text-amber-300 cursor-pointer"
                >
                  {muted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <button
                  onClick={() => setSettingsOpen(true)}
                  aria-label="Pause and settings"
                  className="festival-hud flex h-9 w-9 items-center justify-center rounded-lg text-amber-100 hover:text-amber-300 cursor-pointer"
                >
                  <Pause className="h-4 w-4" />
                </button>
              </div>

              {rankedPlayers.length > 1 && (
                <div className="festival-hud min-w-[116px] sm:min-w-[152px] rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 space-y-0.5 sm:space-y-1">
                  {rankedPlayers.map((p, idx) => {
                    const styleMeta = KITE_STYLES.find((s) => s.id === p.kiteStyle) ?? KITE_STYLES[0];
                    return (
                      <div
                        key={p.id}
                        className={`flex items-center justify-between gap-2 text-[11px] sm:text-xs ${
                          p.id === mySocketId ? 'font-bold text-amber-200' : 'text-amber-100/80'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono-num text-[10px] text-amber-100/55">
                            {idx + 1}.
                          </span>
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ background: p.kiteCustom?.primaryColor ?? styleMeta.primary }}
                          />
                          <span className="truncate max-w-[78px]">{p.name}</span>
                        </div>
                        <span className="font-mono-num">{p.score}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Floating score notifications */}
          <div className="pointer-events-none fixed inset-0 overflow-hidden">
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`animate-float-score absolute font-mono-num text-lg sm:text-xl font-bold drop-shadow-[0_3px_10px_rgba(0,0,0,0.75)] ${
                  t.tone === 'gold'
                    ? 'text-amber-300'
                    : t.tone === 'storm'
                      ? 'text-rose-400'
                      : t.tone === 'boost'
                        ? 'text-sky-300'
                        : 'text-yellow-100'
                }`}
                style={{ left: `${t.left}%`, top: `${t.top}%` }}
              >
                {t.text}
              </div>
            ))}
          </div>

          {/* Bottom Controls Area: Mobile/Tablet Arrows or Joystick + Boost + Collect */}
          <div className="flex items-end justify-between gap-2 pb-1 sm:pb-2">
            {showTouchControls ? (
              <div className="pointer-events-auto">
                {touchLayout === 'dpad' ? (
                  <TouchDPad onChange={handleJoystickChange} />
                ) : (
                  <VirtualJoystick onChange={handleJoystickChange} />
                )}
              </div>
            ) : (
              <div className="festival-hud rounded-lg px-3 py-1.5 text-[11px] text-amber-100/70">
                WASD / Arrows fly · Space boost · E collect · Drag sky to look
              </div>
            )}

            {showTouchControls && (
              <div className="hidden sm:block mb-2 text-center text-[11px] font-medium text-amber-100/80 drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
                Double-tap sky to boost
              </div>
            )}

            {showTouchControls ? (
              <div className="pointer-events-auto flex items-end gap-3">
                <button
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    triggerCollectPulse();
                  }}
                  aria-label="Collect pulse"
                  disabled={pulseCooldown}
                  className={`flex h-16 w-16 flex-col items-center justify-center rounded-full border-2 shadow-xl transition-transform active:scale-95 touch-none cursor-pointer ${
                    pulseCooldown
                      ? 'border-amber-200/25 bg-[#150f24]/55 text-amber-100/45'
                      : 'border-amber-200/70 bg-gradient-to-br from-teal-500/85 to-sky-700/85 text-white'
                  }`}
                >
                  <Magnet className="h-5 w-5" />
                  <span className="text-[10px] font-semibold">Pull</span>
                </button>

                <button
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setBoostButton(true);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    setBoostButton(false);
                  }}
                  onPointerCancel={(e) => {
                    e.stopPropagation();
                    setBoostButton(false);
                  }}
                  onPointerLeave={() => setBoostButton(false)}
                  aria-label="Boost"
                  className={`relative flex h-24 w-24 flex-col items-center justify-center rounded-full border-2 shadow-2xl transition-transform touch-none cursor-pointer ${
                    boostHeld
                      ? 'scale-95 border-yellow-200 bg-gradient-to-br from-amber-400 to-red-600 text-white'
                      : 'border-amber-200/70 bg-gradient-to-br from-amber-500/88 to-orange-700/88 text-amber-50'
                  }`}
                >
                  <Zap className="h-7 w-7 fill-current" />
                  <span className="text-xs font-bold">Boost</span>
                  {/* Radial energy arc indicator */}
                  <svg className="pointer-events-none absolute -inset-1 h-[calc(100%+8px)] w-[calc(100%+8px)] -rotate-90">
                    <circle
                      cx="50%"
                      cy="50%"
                      r="46%"
                      fill="none"
                      stroke="rgba(254, 240, 138, 0.9)"
                      strokeWidth="3.5"
                      strokeDasharray="280"
                      strokeDashoffset={280 - 280 * boostEnergy}
                    />
                  </svg>
                </button>
              </div>
            ) : (
              /* Desktop bottom-right Points Guide */
              <div className="festival-hud rounded-xl px-3 py-2 min-w-[162px] space-y-1 text-[11px]">
                <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wide text-amber-200/80 border-b border-amber-200/15 pb-1">
                  <span>Points</span>
                  <span className="text-orange-300">×5 max</span>
                </div>
                <div className="flex items-center justify-between gap-3 text-amber-50/90">
                  <span className="flex items-center gap-1.5">
                    <Star className="h-3 w-3 text-yellow-300 fill-yellow-300" />
                    Festival Star
                  </span>
                  <span className="font-mono-num font-bold text-yellow-200">+50</span>
                </div>
                <div className="flex items-center justify-between gap-3 text-amber-50/90">
                  <span className="flex items-center gap-1.5">
                    <Sparkles className="h-3 w-3 text-amber-300" />
                    Shower Star
                  </span>
                  <span className="font-mono-num font-bold text-amber-200">+80</span>
                </div>
                <div className="flex items-center justify-between gap-3 text-amber-50/90">
                  <span className="flex items-center gap-1.5">
                    <Crown className="h-3 w-3 text-orange-300" />
                    Golden Kite
                  </span>
                  <span className="font-mono-num font-bold text-orange-300">+250</span>
                </div>
                <div className="flex items-center justify-between gap-3 text-amber-50/90">
                  <span className="flex items-center gap-1.5">
                    <Wind className="h-3 w-3 text-sky-300" />
                    Wind Ring
                  </span>
                  <span className="font-mono-num font-bold text-sky-300">+35</span>
                </div>
                <div className="flex items-center justify-between gap-3 text-amber-50/90 border-t border-amber-200/10 pt-1">
                  <span className="flex items-center gap-1.5">
                    <CloudLightning className="h-3 w-3 text-rose-400" />
                    Storm Cloud
                  </span>
                  <span className="font-mono-num font-bold text-rose-400">-40</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* VICTORY CELEBRATION SCREEN (Over live 3D fireworks!) */}
      {room && inEnded && (
        <div className="absolute inset-0 z-30 flex items-center justify-center p-4">
          <div className="festival-panel w-full max-w-lg rounded-2xl p-6 text-center space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-300 to-orange-500 text-[#1c112a] shadow-lg">
              <Trophy className="h-8 w-8" />
            </div>

            <div>
              <h2 className="font-display text-3xl sm:text-4xl font-bold text-amber-100">
                {rankedPlayers[0]?.id === mySocketId
                  ? 'Festival Champion!'
                  : `${rankedPlayers[0]?.name ?? 'Winner'} Wins!`}
              </h2>
              <p className="mt-1 text-sm text-amber-200/80">
                Final score: <span className="font-mono-num font-bold">{rankedPlayers[0]?.score ?? 0}</span> points
              </p>
            </div>

            <div className="space-y-2 text-left">
              {rankedPlayers.map((p, idx) => {
                const styleMeta = KITE_STYLES.find((s) => s.id === p.kiteStyle) ?? KITE_STYLES[0];
                const primary = p.kiteCustom?.primaryColor ?? styleMeta.primary;
                const secondary = p.kiteCustom?.secondaryColor ?? styleMeta.secondary;
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 ${
                      idx === 0
                        ? 'border-amber-300/60 bg-amber-400/15'
                        : 'border-amber-200/15 bg-black/25'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono-num w-5 text-sm font-bold text-amber-300">
                        #{idx + 1}
                      </span>
                      <div
                        className="h-7 w-7 shrink-0 rounded-md border border-amber-100/35"
                        style={{
                          background: `linear-gradient(135deg, ${primary}, ${secondary})`,
                        }}
                      />
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-amber-50">
                          {p.name} {p.id === mySocketId ? '(You)' : ''}
                        </div>
                        <div className="text-[11px] text-amber-100/65">
                          {p.starsCollected} stars · Best {p.maxCombo}x combo
                        </div>
                      </div>
                    </div>
                    <span className="font-mono-num text-base font-bold text-amber-200">
                      {p.score}
                    </span>
                  </div>
                );
              })}
            </div>

            {lastMatchReward && (
              <div className="rounded-xl border border-amber-300/25 bg-black/28 px-4 py-3 text-left space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-amber-100">Match Rewards</span>
                  <span className="font-mono-num font-bold text-amber-300">
                    +{lastMatchReward.coinsEarned} Coins
                  </span>
                </div>
                {lastMatchReward.dailyCompletedNow && (
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Daily Challenge Completed: {dailyChallenge.title}!</span>
                  </div>
                )}
                {lastMatchReward.newlyUnlocked.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-amber-200/12 pt-2 text-xs">
                    <div className="flex items-center gap-1.5 text-amber-200">
                      <Award className="h-3.5 w-3.5 text-amber-300" />
                      <span>
                        Unlocked:{' '}
                        {lastMatchReward.newlyUnlocked.map((a) => a.title).join(', ')}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => openDailyHub('achievements')}
                      className="font-semibold text-amber-300 hover:text-amber-100 cursor-pointer"
                    >
                      Claim
                    </button>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                onClick={handleLeaveRoom}
                className="festival-btn-secondary rounded-xl px-5 py-3 text-sm font-semibold cursor-pointer"
              >
                Menu
              </button>
              {isHost || room.isSolo ? (
                <button
                  onClick={handleRematch}
                  className="festival-btn-primary flex flex-1 items-center justify-center gap-2 rounded-xl py-3 text-sm font-semibold cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  <span>Play Again</span>
                </button>
              ) : (
                <div className="flex-1 rounded-xl border border-amber-200/15 bg-black/20 py-3 text-center text-sm text-amber-100/80">
                  Waiting for host rematch...
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* KITE STUDIO CUSTOMIZER */}
      <KiteCustomizerModal
        open={customizerOpen}
        value={kiteCustom}
        onChange={setKiteCustom}
        onClose={() => setCustomizerOpen(false)}
      />

      {/* DAILY CHALLENGE, LOGIN STREAK & FESTIVAL ACHIEVEMENTS */}
      <DailyRewardsModal
        open={dailyOpen}
        progress={progress}
        challenge={dailyChallenge}
        connected={connected}
        initialTab={dailyTab}
        onClose={() => setDailyOpen(false)}
        onStartDaily={handleStartDailyChallenge}
        onClaimLoginBonus={handleClaimLoginBonus}
        onClaimAchievement={handleClaimAchievement}
      />

      {/* PAUSE & SETTINGS MODAL */}
      <SettingsModal
        open={settingsOpen}
        isPlaying={Boolean(inMatch)}
        muted={muted}
        ambienceVolume={ambienceVolume}
        sfxVolume={sfxVolume}
        quality={quality}
        touchMode={touchMode}
        touchLayout={touchLayout}
        onClose={() => setSettingsOpen(false)}
        onToggleMute={() => setMuted((m) => !m)}
        onAmbienceChange={setAmbienceVolume}
        onSfxChange={setSfxVolume}
        onQualityChange={setQuality}
        onTouchModeChange={setTouchMode}
        onTouchLayoutChange={setTouchLayout}
        onLeaveMatch={handleLeaveRoom}
      />
    </div>
  );
}
