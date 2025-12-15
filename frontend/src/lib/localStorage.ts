/**
 * Type-safe localStorage utilities with validation
 * Handles serialization, deserialization, and error recovery
 */

import { z } from 'zod';

// Storage keys
export const STORAGE_KEYS = {
  TUTORIAL_COMPLETED: 'flashduel_tutorial_completed',
  TUTORIAL_SKIPPED: 'flashduel_tutorial_skipped',
  LAST_VISIT: 'flashduel_last_visit',
  DEMO_MODE_SHOWN: 'flashduel_demo_mode_shown',
  BATTLE_HISTORY: 'flashduel_battle_history',
  USER_PREFERENCES: 'flashduel_user_preferences',
} as const;

// Validation schemas
const BooleanSchema = z.boolean();
const TimestampSchema = z.number();
const BattleHistorySchema = z.array(z.number()).max(50); // Max 50 battle IDs
const UserPreferencesSchema = z.object({
  soundEnabled: z.boolean().default(true),
  animationsEnabled: z.boolean().default(true),
  autoSkipTutorial: z.boolean().default(false),
});

export type UserPreferences = z.infer<typeof UserPreferencesSchema>;

/**
 * Safely read from localStorage with validation
 */
function safeGetItem<T>(key: string, schema: z.ZodSchema<T>, defaultValue: T): T {
  try {
    const item = localStorage.getItem(key);
    if (item === null) return defaultValue;

    const parsed = JSON.parse(item);
    const validated = schema.parse(parsed);
    return validated;
  } catch (error) {
    console.warn(`[localStorage] Failed to read ${key}:`, error);
    return defaultValue;
  }
}

/**
 * Safely write to localStorage with serialization
 */
function safeSetItem<T>(key: string, value: T): void {
  try {
    const serialized = JSON.stringify(value);
    localStorage.setItem(key, serialized);
  } catch (error) {
    console.error(`[localStorage] Failed to write ${key}:`, error);
  }
}

/**
 * Safely remove from localStorage
 */
function safeRemoveItem(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch (error) {
    console.error(`[localStorage] Failed to remove ${key}:`, error);
  }
}

// Tutorial Management
export const tutorial = {
  isCompleted: (): boolean =>
    safeGetItem(STORAGE_KEYS.TUTORIAL_COMPLETED, BooleanSchema, false),

  setCompleted: (completed: boolean = true): void =>
    safeSetItem(STORAGE_KEYS.TUTORIAL_COMPLETED, completed),

  isSkipped: (): boolean =>
    safeGetItem(STORAGE_KEYS.TUTORIAL_SKIPPED, BooleanSchema, false),

  setSkipped: (skipped: boolean = true): void =>
    safeSetItem(STORAGE_KEYS.TUTORIAL_SKIPPED, skipped),

  reset: (): void => {
    safeRemoveItem(STORAGE_KEYS.TUTORIAL_COMPLETED);
    safeRemoveItem(STORAGE_KEYS.TUTORIAL_SKIPPED);
  },

  shouldShow: (): boolean => {
    return !tutorial.isCompleted() && !tutorial.isSkipped();
  },
};

// Visit Tracking
export const visits = {
  getLastVisit: (): number | null => {
    const timestamp = safeGetItem(STORAGE_KEYS.LAST_VISIT, TimestampSchema, 0);
    return timestamp || null;
  },

  updateLastVisit: (): void => {
    safeSetItem(STORAGE_KEYS.LAST_VISIT, Date.now());
  },

  isFirstVisit: (): boolean => {
    return visits.getLastVisit() === null;
  },
};

// Demo Mode Tracking
export const demoMode = {
  hasSeenDemo: (): boolean =>
    safeGetItem(STORAGE_KEYS.DEMO_MODE_SHOWN, BooleanSchema, false),

  setDemoShown: (shown: boolean = true): void =>
    safeSetItem(STORAGE_KEYS.DEMO_MODE_SHOWN, shown),

  reset: (): void => {
    safeRemoveItem(STORAGE_KEYS.DEMO_MODE_SHOWN);
  },
};

// Battle History
export const battleHistory = {
  getHistory: (): number[] =>
    safeGetItem(STORAGE_KEYS.BATTLE_HISTORY, BattleHistorySchema, []),

  addBattle: (battleId: number): void => {
    const history = battleHistory.getHistory();
    // Add to front, keep only last 50
    const updated = [battleId, ...history.filter(id => id !== battleId)].slice(0, 50);
    safeSetItem(STORAGE_KEYS.BATTLE_HISTORY, updated);
  },

  removeBattle: (battleId: number): void => {
    const history = battleHistory.getHistory();
    const updated = history.filter(id => id !== battleId);
    safeSetItem(STORAGE_KEYS.BATTLE_HISTORY, updated);
  },

  clear: (): void => {
    safeSetItem(STORAGE_KEYS.BATTLE_HISTORY, []);
  },
};

// User Preferences
export const preferences = {
  get: (): UserPreferences =>
    safeGetItem(STORAGE_KEYS.USER_PREFERENCES, UserPreferencesSchema, {
      soundEnabled: true,
      animationsEnabled: true,
      autoSkipTutorial: false,
    }),

  update: (partial: Partial<UserPreferences>): void => {
    const current = preferences.get();
    const updated = { ...current, ...partial };
    safeSetItem(STORAGE_KEYS.USER_PREFERENCES, updated);
  },

  reset: (): void => {
    safeRemoveItem(STORAGE_KEYS.USER_PREFERENCES);
  },
};

// Clear all FlashDuel data
export function clearAll(): void {
  Object.values(STORAGE_KEYS).forEach(key => safeRemoveItem(key));
}

// Export for debugging
if (typeof window !== 'undefined') {
  (window as any).__flashduel_storage = {
    tutorial,
    visits,
    demoMode,
    battleHistory,
    preferences,
    clearAll,
  };
}
