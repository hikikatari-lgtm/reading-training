'use client';

import { useEffect, useState, type ReactNode } from 'react';

export const GOAL_OPTIONS = [10, 20, 50] as const;
export type GoalTarget = typeof GOAL_OPTIONS[number];
export const DEFAULT_GOAL: GoalTarget = 20;

export type Difficulty3 = 'easy' | 'normal' | 'hard';
const DIFFICULTY_ORDER: Difficulty3[] = ['easy', 'normal', 'hard'];

export function nextDifficulty(d: Difficulty3): Difficulty3 | null {
  const idx = DIFFICULTY_ORDER.indexOf(d);
  if (idx < 0 || idx >= DIFFICULTY_ORDER.length - 1) return null;
  return DIFFICULTY_ORDER[idx + 1];
}

export function formatMMSS(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Hook: ticking elapsed-ms timer that runs while `startTime` is set and
 * `frozen` is false. Returns elapsed ms (frozen value once `frozen` flips on).
 */
export function useElapsedMs(startTime: number | null, frozen: boolean): number {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (startTime === null) {
      setElapsed(0);
      return;
    }
    if (frozen) return;
    setElapsed(Date.now() - startTime);
    const id = setInterval(() => setElapsed(Date.now() - startTime), 250);
    return () => clearInterval(id);
  }, [startTime, frozen]);
  return elapsed;
}

export function GoalRow({
  goalTarget,
  onGoalChange,
  correct,
  elapsedMs,
}: {
  goalTarget: GoalTarget;
  onGoalChange: (g: GoalTarget) => void;
  correct: number;
  elapsedMs: number;
}) {
  const pct = Math.min(100, (correct / goalTarget) * 100);
  return (
    <div className="goal-row">
      <div className="goal-row-section">
        <span className="goal-row-label">目標</span>
        <select
          className="goal-select"
          value={goalTarget}
          onChange={(e) => onGoalChange(Number(e.target.value) as GoalTarget)}
          aria-label="目標正解数"
        >
          {GOAL_OPTIONS.map((g) => (
            <option key={g} value={g}>
              {g}問
            </option>
          ))}
        </select>
      </div>
      <div className="goal-progress">
        <div className="goal-progress-track">
          <div className="goal-progress-fill" style={{ width: `${pct}%` }} />
          <div className="goal-progress-text">
            {Math.min(correct, goalTarget)} / {goalTarget}
          </div>
        </div>
      </div>
      <div className="goal-timer">
        <span className="goal-row-label">経過</span>
        <span className="goal-timer-value">{formatMMSS(elapsedMs)}</span>
      </div>
    </div>
  );
}

export function PassOverlay({
  accuracyPct,
  bestStreak,
  elapsedMs,
  canIncreaseDifficulty,
  onRestart,
  onIncreaseDifficulty,
  subtitle,
}: {
  accuracyPct: number;
  bestStreak: number;
  elapsedMs: number;
  canIncreaseDifficulty: boolean;
  onRestart: () => void;
  onIncreaseDifficulty: () => void;
  subtitle?: ReactNode;
}) {
  return (
    <div className="goal-overlay" role="dialog" aria-modal="true" aria-label="合格">
      <div className="goal-overlay-card">
        <div className="goal-overlay-emoji">🎉</div>
        <div className="goal-overlay-title">合格！</div>
        {subtitle && <div className="goal-overlay-subtitle">{subtitle}</div>}
        <div className="goal-overlay-stats">
          <div className="goal-overlay-stat">
            <span className="goal-overlay-stat-label">正解率</span>
            <span className="goal-overlay-stat-value">{accuracyPct}%</span>
          </div>
          <div className="goal-overlay-stat">
            <span className="goal-overlay-stat-label">最高連続</span>
            <span className="goal-overlay-stat-value">{bestStreak}</span>
          </div>
          <div className="goal-overlay-stat">
            <span className="goal-overlay-stat-label">時間</span>
            <span className="goal-overlay-stat-value">{formatMMSS(elapsedMs)}</span>
          </div>
        </div>
        <div className="goal-overlay-buttons">
          <button className="goal-overlay-btn primary" onClick={onRestart}>
            もう一度
          </button>
          {canIncreaseDifficulty && (
            <button className="goal-overlay-btn" onClick={onIncreaseDifficulty}>
              難易度を上げる
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
