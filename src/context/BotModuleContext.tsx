import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  type ActiveSavedBotGame,
  type AssistanceToggles,
  type BotGameSettings,
  type BotPlayMode,
  type BotProfile,
  MODE_PRESETS,
  OPENING_PRACTICE_PRESETS,
  type SavedBotGameRecord,
  calculateCrownPotential,
} from '../types/botTypes';
import { FULL_BOT_ROSTER, calibrateEngineForElo, getBotById } from '../data/botRoster';

const CROWNS_KEY = 'gm_bot_crowns_v1';
const HISTORY_KEY = 'gm_bot_history_v1';
const ACTIVE_SAVE_KEY = 'gm_bot_active_game_v1';
const SETTINGS_KEY = 'gm_bot_settings_v1';
const ADAPTIVE_KEY = 'gm_bot_adaptive_delta_v1';

const DEFAULT_SETTINGS: BotGameSettings = {
  mode: 'challenge',
  assistance: { ...MODE_PRESETS.challenge.assistance },
  colorChoice: 'white',
  timeControlId: 'rapid-10-0',
  startFen: OPENING_PRACTICE_PRESETS[0].fen,
  customElo: 1500,
  selectedOpeningId: 'standard',
};

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export interface BotModuleContextValue {
  bots: BotProfile[];
  crownsByBotId: Record<string, 0 | 1 | 2 | 3>;
  totalCrownsEarned: number;
  maxPossibleCrowns: number;
  settings: BotGameSettings;
  history: SavedBotGameRecord[];
  activeSavedGame: ActiveSavedBotGame | null;
  adaptiveEloDelta: number;
  coachElo: number;
  engineElo: number;
  getCrownsForBot: (botId: string) => 0 | 1 | 2 | 3;
  getEffectiveBot: (bot: BotProfile, overrideElo?: number) => BotProfile;
  awardCrowns: (botId: string, crowns: 1 | 2 | 3) => void;
  resetAllCrowns: () => void;
  updateSettings: (patch: Partial<BotGameSettings>) => void;
  setMode: (mode: BotPlayMode) => void;
  toggleAssistance: (key: keyof AssistanceToggles) => void;
  setCoachElo: (elo: number) => void;
  setEngineElo: (elo: number) => void;
  recordBotGame: (record: SavedBotGameRecord) => void;
  saveActiveGame: (save: ActiveSavedBotGame | null) => void;
  clearHistory: () => void;
  computeCrownPotential: (
    mode: BotPlayMode,
    hintsUsed: number,
    undosUsed: number,
    assistance: AssistanceToggles
  ) => 1 | 2 | 3;
}

const BotModuleContext = createContext<BotModuleContextValue | null>(null);

export const BotModuleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [crownsByBotId, setCrownsByBotId] = useState<Record<string, 0 | 1 | 2 | 3>>(() =>
    readJson(CROWNS_KEY, {})
  );
  const [history, setHistory] = useState<SavedBotGameRecord[]>(() => readJson(HISTORY_KEY, []));
  const [activeSavedGame, setActiveSavedGame] = useState<ActiveSavedBotGame | null>(() =>
    readJson(ACTIVE_SAVE_KEY, null)
  );
  const [settings, setSettings] = useState<BotGameSettings>(() => ({
    ...DEFAULT_SETTINGS,
    ...readJson<Partial<BotGameSettings>>(SETTINGS_KEY, {}),
  }));
  const [adaptiveEloDelta, setAdaptiveEloDelta] = useState<number>(() =>
    readJson(ADAPTIVE_KEY, 0)
  );
  const [coachElo, setCoachEloState] = useState<number>(1350);
  const [engineElo, setEngineEloState] = useState<number>(1600);

  useEffect(() => {
    try {
      localStorage.setItem(CROWNS_KEY, JSON.stringify(crownsByBotId));
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 50)));
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
      localStorage.setItem(ADAPTIVE_KEY, JSON.stringify(adaptiveEloDelta));
      if (activeSavedGame) localStorage.setItem(ACTIVE_SAVE_KEY, JSON.stringify(activeSavedGame));
      else localStorage.removeItem(ACTIVE_SAVE_KEY);
    } catch {
      // ignore quota failures
    }
  }, [crownsByBotId, history, settings, activeSavedGame, adaptiveEloDelta]);

  const bots = useMemo<BotProfile[]>(() => {
    return FULL_BOT_ROSTER.map((bot) => {
      const crownsEarned = crownsByBotId[bot.id] ?? 0;
      if (bot.category === 'Engine') {
        return {
          ...bot,
          rating: engineElo,
          crownsEarned,
          engineConfig: calibrateEngineForElo(engineElo, bot.playingStyle, bot.engineConfig.openingBookBias),
        };
      }
      if (bot.category === 'Coaches') {
        return {
          ...bot,
          rating: coachElo,
          crownsEarned,
          engineConfig: calibrateEngineForElo(coachElo, bot.playingStyle, bot.engineConfig.openingBookBias),
        };
      }
      if (bot.isAdaptive) {
        const eff = Math.max(0, Math.round(bot.rating + adaptiveEloDelta));
        return {
          ...bot,
          rating: eff,
          crownsEarned,
          engineConfig: calibrateEngineForElo(eff, bot.playingStyle, bot.engineConfig.openingBookBias),
        };
      }
      return { ...bot, crownsEarned };
    });
  }, [crownsByBotId, engineElo, coachElo, adaptiveEloDelta]);

  const totalCrownsEarned = useMemo(
    () => Object.values(crownsByBotId).reduce<number>((acc, c) => acc + c, 0),
    [crownsByBotId]
  );

  const maxPossibleCrowns = FULL_BOT_ROSTER.length * 3;

  const getCrownsForBot = useCallback(
    (botId: string): 0 | 1 | 2 | 3 => crownsByBotId[botId] ?? 0,
    [crownsByBotId]
  );

  const getEffectiveBot = useCallback(
    (bot: BotProfile, overrideElo?: number): BotProfile => {
      const base = getBotById(bot.id);
      const targetElo =
        overrideElo ??
        (base.category === 'Engine'
          ? engineElo
          : base.category === 'Coaches'
            ? coachElo
            : base.isAdaptive
              ? Math.max(0, Math.round(base.rating + adaptiveEloDelta))
              : base.rating);
      return {
        ...base,
        rating: targetElo,
        crownsEarned: crownsByBotId[base.id] ?? 0,
        engineConfig:
          overrideElo !== undefined || base.configurableElo || base.isAdaptive
            ? calibrateEngineForElo(targetElo, base.playingStyle, base.engineConfig.openingBookBias)
            : base.engineConfig,
      };
    },
    [crownsByBotId, engineElo, coachElo, adaptiveEloDelta]
  );

  const awardCrowns = useCallback((botId: string, crowns: 1 | 2 | 3) => {
    setCrownsByBotId((prev) => {
      const current = prev[botId] ?? 0;
      if (crowns <= current) return prev;
      return { ...prev, [botId]: crowns };
    });
  }, []);

  const resetAllCrowns = useCallback(() => {
    setCrownsByBotId({});
  }, []);

  const updateSettings = useCallback((patch: Partial<BotGameSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const setMode = useCallback((mode: BotPlayMode) => {
    setSettings((prev) => ({
      ...prev,
      mode,
      assistance: { ...MODE_PRESETS[mode].assistance },
    }));
  }, []);

  const toggleAssistance = useCallback((key: keyof AssistanceToggles) => {
    setSettings((prev) => ({
      ...prev,
      mode: 'custom',
      assistance: {
        ...prev.assistance,
        [key]: !prev.assistance[key],
      },
    }));
  }, []);

  const setCoachElo = useCallback((elo: number) => {
    const sanitized = Math.max(0, Math.round(Number.isFinite(elo) ? elo : 0));
    setCoachEloState(sanitized);
    setSettings((prev) => ({ ...prev, customElo: sanitized }));
  }, []);

  const setEngineElo = useCallback((elo: number) => {
    const sanitized = Math.max(0, Math.round(Number.isFinite(elo) ? elo : 0));
    setEngineEloState(sanitized);
    setSettings((prev) => ({ ...prev, customElo: sanitized }));
  }, []);

  const recordBotGame = useCallback(
    (record: SavedBotGameRecord) => {
      setHistory((prev) => [record, ...prev].slice(0, 50));
      if (
        record.result === 'win' &&
        (record.crownsEarned === 1 || record.crownsEarned === 2 || record.crownsEarned === 3)
      ) {
        awardCrowns(record.botId, record.crownsEarned);
      }
      // Adjust adaptive Elo dynamically from live match result & accuracy
      const targetBot = getBotById(record.botId);
      if (targetBot.isAdaptive) {
        setAdaptiveEloDelta((prev) => {
          const step =
            record.result === 'win'
              ? record.accuracy >= 80
                ? 110
                : 65
              : record.result === 'loss'
                ? record.accuracy < 55
                  ? -100
                  : -55
                : record.accuracy >= 75
                  ? 25
                  : -10;
          return Math.max(-400, Math.min(600, prev + step));
        });
      }
    },
    [awardCrowns]
  );

  const saveActiveGame = useCallback((save: ActiveSavedBotGame | null) => {
    setActiveSavedGame(save);
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
  }, []);

  const value = useMemo<BotModuleContextValue>(
    () => ({
      bots,
      crownsByBotId,
      totalCrownsEarned,
      maxPossibleCrowns,
      settings,
      history,
      activeSavedGame,
      adaptiveEloDelta,
      coachElo,
      engineElo,
      getCrownsForBot,
      getEffectiveBot,
      awardCrowns,
      resetAllCrowns,
      updateSettings,
      setMode,
      toggleAssistance,
      setCoachElo,
      setEngineElo,
      recordBotGame,
      saveActiveGame,
      clearHistory,
      computeCrownPotential: calculateCrownPotential,
    }),
    [
      bots,
      crownsByBotId,
      totalCrownsEarned,
      maxPossibleCrowns,
      settings,
      history,
      activeSavedGame,
      adaptiveEloDelta,
      coachElo,
      engineElo,
      getCrownsForBot,
      getEffectiveBot,
      awardCrowns,
      resetAllCrowns,
      updateSettings,
      setMode,
      toggleAssistance,
      setCoachElo,
      setEngineElo,
      recordBotGame,
      saveActiveGame,
      clearHistory,
    ]
  );

  return <BotModuleContext.Provider value={value}>{children}</BotModuleContext.Provider>;
};

export function useBotModule(): BotModuleContextValue {
  const ctx = useContext(BotModuleContext);
  if (!ctx) throw new Error('useBotModule must be used inside BotModuleProvider');
  return ctx;
}
