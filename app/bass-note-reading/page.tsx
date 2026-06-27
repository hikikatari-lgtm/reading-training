'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import LabHeader from '@/components/LabHeader';
import { initPiano, playSingleNote } from '@/lib/audio';
import {
  DEFAULT_GOAL,
  GoalRow,
  PassOverlay,
  nextDifficulty,
  useElapsedMs,
  type GoalTarget,
} from '@/lib/goal-system';

type Difficulty = 'easy' | 'normal' | 'hard';
type Accidental = '' | '#' | 'b';

type Question = {
  keyId: string;          // sharp-form keyboard id, e.g. 'C3', 'C#3'
  staffLetter: string;    // visual letter on staff: 'C'..'B'
  staffOctave: number;
  accidental: Accidental;
  displayName: string;    // e.g. 'C3', 'F♯3', 'B♭2'
};

type Feedback =
  | { kind: 'idle' }
  | { kind: 'correct'; keyId: string }
  | { kind: 'wrong'; selected: string; correct: string };

const WHITE_LETTERS = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

// Bass clef staff position from top line A3. Each step = half a line gap.
// A3 = 0, G3 = 1, F3 = 2, E3 = 3, D3 = 4, C3 = 5, B2 = 6, A2 = 7, G2 = 8,
// F2 = 9, E2 = 10, D2 = 11, C2 = 12; B3 = -1, C4 = -2.
function staffStepFromTop(letter: string, octave: number): number {
  return (3 - octave) * 7 + (5 - WHITE_LETTERS.indexOf(letter));
}

function noteMidi(letter: string, octave: number, acc: Accidental): number {
  const pc = LETTER_PC[letter] + (acc === '#' ? 1 : acc === 'b' ? -1 : 0);
  return (octave + 1) * 12 + pc;
}

function midiToKeyId(midi: number): string {
  const oct = Math.floor(midi / 12) - 1;
  return SHARP_NAMES[midi % 12] + oct;
}

function isWhiteMidi(m: number): boolean {
  const pc = m % 12;
  return pc === 0 || pc === 2 || pc === 4 || pc === 5 || pc === 7 || pc === 9 || pc === 11;
}

function buildPool(diff: Difficulty): Question[] {
  const items: Question[] = [];
  // Easy: G2 (bottom line) – C4 (one ledger above the staff). Staff range only.
  // Normal/Hard: C2 (two ledgers below) – C4 (one ledger above). Full range.
  const minMidi = diff === 'easy' ? noteMidi('G', 2, '') : noteMidi('C', 2, '');
  const maxMidi = noteMidi('C', 4, '');

  const add = (letter: string, octave: number, acc: Accidental) => {
    const midi = noteMidi(letter, octave, acc);
    if (midi < minMidi || midi > maxMidi) return;
    const sym = acc === '#' ? '♯' : acc === 'b' ? '♭' : '';
    items.push({
      keyId: midiToKeyId(midi),
      staffLetter: letter,
      staffOctave: octave,
      accidental: acc,
      displayName: `${letter}${sym}${octave}`,
    });
  };

  for (const oct of [2, 3, 4]) {
    for (const letter of WHITE_LETTERS) add(letter, oct, '');
  }

  if (diff === 'hard') {
    for (const oct of [2, 3, 4]) {
      for (const letter of ['C', 'D', 'F', 'G', 'A']) add(letter, oct, '#');
      for (const letter of ['D', 'E', 'G', 'A', 'B']) add(letter, oct, 'b');
    }
  }
  return items;
}

function pickRandom(pool: Question[], avoid?: string): Question {
  if (pool.length <= 1) return pool[0];
  let q = pool[Math.floor(Math.random() * pool.length)];
  for (let i = 0; i < 8 && avoid && q.displayName === avoid; i++) {
    q = pool[Math.floor(Math.random() * pool.length)];
  }
  return q;
}

// --- Staff layout constants (SVG units) ---
const STAFF_TOP_Y = 60;
const STAFF_GAP = 12;
const STEP_Y = STAFF_GAP / 2;
const STAFF_LEFT_X = 100;
const STAFF_RIGHT_X = 580;
const NOTE_CX = 360;
const ACCIDENTAL_X = 320;
const SVG_W = 640;
const SVG_H = 200;

function StaffDisplay({ question }: { question: Question }) {
  const yNote = STAFF_TOP_Y + staffStepFromTop(question.staffLetter, question.staffOctave) * STEP_Y;
  const ledgers: number[] = [];
  const staffBottomY = STAFF_TOP_Y + 4 * STAFF_GAP;
  if (yNote < STAFF_TOP_Y) {
    for (let y = STAFF_TOP_Y - STAFF_GAP; y >= yNote; y -= STAFF_GAP) ledgers.push(y);
  } else if (yNote > staffBottomY) {
    for (let y = staffBottomY + STAFF_GAP; y <= yNote; y += STAFF_GAP) ledgers.push(y);
  }

  return (
    <svg viewBox={`0 0 ${SVG_W} ${SVG_H}`} className="bnrl-staff-svg" role="img" aria-label="bass clef staff">
      {[0, 1, 2, 3, 4].map((i) => (
        <line
          key={i}
          x1={STAFF_LEFT_X}
          x2={STAFF_RIGHT_X}
          y1={STAFF_TOP_Y + i * STAFF_GAP}
          y2={STAFF_TOP_Y + i * STAFF_GAP}
          stroke="currentColor"
          strokeWidth={1.4}
          strokeLinecap="round"
        />
      ))}

      {/* Bass clef glyph — Unicode U+1D122, sits centered on the F3 line */}
      <text
        x={36}
        y={102}
        fontSize="78"
        fontFamily="'Bravura', 'Noto Music', 'Apple Symbols', 'Segoe UI Symbol', serif"
        fill="currentColor"
      >
        {'\u{1D122}'}
      </text>

      {ledgers.map((y) => (
        <line
          key={y}
          x1={NOTE_CX - 18}
          x2={NOTE_CX + 18}
          y1={y}
          y2={y}
          stroke="currentColor"
          strokeWidth={1.4}
          strokeLinecap="round"
        />
      ))}

      {question.accidental !== '' && (
        <text
          x={ACCIDENTAL_X}
          y={yNote}
          fontSize="34"
          fontFamily="'Bravura', 'Noto Music', 'Apple Symbols', 'Segoe UI Symbol', serif"
          fill="currentColor"
          dominantBaseline="central"
          textAnchor="middle"
        >
          {question.accidental === '#' ? '♯' : '♭'}
        </text>
      )}

      <ellipse
        cx={NOTE_CX}
        cy={yNote}
        rx={9.5}
        ry={6.8}
        fill="var(--gold-bright)"
        stroke="var(--gold-bright)"
        strokeWidth={1}
        transform={`rotate(-20 ${NOTE_CX} ${yNote})`}
      />
    </svg>
  );
}

const KB_START = noteMidi('C', 2, '');
const KB_END = noteMidi('C', 4, '');

function BassNoteReadingKeyboard({
  feedback,
  onKey,
}: {
  feedback: Feedback;
  onKey: (keyId: string) => void;
}) {
  const { whites, blacks } = useMemo(() => {
    const w: number[] = [];
    for (let m = KB_START; m <= KB_END; m++) {
      if (isWhiteMidi(m)) w.push(m);
    }
    const total = w.length;
    const blackWidthPct = (100 / total) * 0.6;
    const b: Array<{ midi: number; leftPct: number; widthPct: number }> = [];
    for (let i = 0; i < w.length - 1; i++) {
      if (w[i + 1] - w[i] === 2) {
        const centerPct = ((i + 1) / total) * 100;
        b.push({
          midi: w[i] + 1,
          leftPct: centerPct - blackWidthPct / 2,
          widthPct: blackWidthPct,
        });
      }
    }
    return { whites: w, blacks: b };
  }, []);

  const stateFor = (keyId: string): '' | 'correct' | 'wrong' => {
    if (feedback.kind === 'correct' && feedback.keyId === keyId) return 'correct';
    if (feedback.kind === 'wrong') {
      if (feedback.correct === keyId) return 'correct';
      if (feedback.selected === keyId) return 'wrong';
    }
    return '';
  };

  return (
    <div className="bnrl-keyboard-wrap">
      <div className="bnrl-keyboard">
        {whites.map((m) => {
          const keyId = midiToKeyId(m);
          const isC = m % 12 === 0;
          const st = stateFor(keyId);
          return (
            <button
              key={keyId}
              type="button"
              className={`bnrl-key bnrl-key-white${st ? ` bnrl-${st}` : ''}`}
              onClick={() => onKey(keyId)}
              aria-label={keyId}
            >
              {isC && <span className="bnrl-key-label">{keyId}</span>}
            </button>
          );
        })}
        {blacks.map((b) => {
          const keyId = midiToKeyId(b.midi);
          const st = stateFor(keyId);
          return (
            <button
              key={keyId}
              type="button"
              className={`bnrl-key bnrl-key-black${st ? ` bnrl-${st}` : ''}`}
              style={{ left: `${b.leftPct}%`, width: `${b.widthPct}%` }}
              onClick={() => onKey(keyId)}
              aria-label={keyId}
            />
          );
        })}
      </div>
    </div>
  );
}

export default function BassNoteReadingLabPage() {
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [score, setScore] = useState({ correct: 0, total: 0, streak: 0, best: 0 });
  const [feedback, setFeedback] = useState<Feedback>({ kind: 'idle' });
  const [goalTarget, setGoalTarget] = useState<GoalTarget>(DEFAULT_GOAL);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [passedAtMs, setPassedAtMs] = useState<number | null>(null);
  const passed = passedAtMs !== null;
  const elapsedMs = useElapsedMs(startTime, passed);
  const finalElapsedMs =
    passedAtMs !== null && startTime !== null ? passedAtMs - startTime : elapsedMs;

  const pool = useMemo(() => buildPool(difficulty), [difficulty]);
  const [question, setQuestion] = useState<Question>(() => pickRandom(buildPool('easy')));

  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrongFollowupRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    initPiano().then(() => {
      if (cancelled) return;
    }).catch(() => { /* silent */ });
    return () => { cancelled = true; };
  }, []);

  const clearTimers = () => {
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current);
    if (wrongFollowupRef.current) clearTimeout(wrongFollowupRef.current);
    advanceTimerRef.current = null;
    wrongFollowupRef.current = null;
  };

  useEffect(() => {
    clearTimers();
    setFeedback({ kind: 'idle' });
    setQuestion(pickRandom(pool));
  }, [pool]);

  useEffect(() => () => clearTimers(), []);

  const goNext = useCallback(() => {
    setFeedback({ kind: 'idle' });
    setQuestion((prev) => pickRandom(pool, prev.displayName));
  }, [pool]);

  const handleKey = useCallback(
    (keyId: string) => {
      playSingleNote(keyId);

      if (passed) return;
      if (feedback.kind !== 'idle') return;

      if (startTime === null) setStartTime(Date.now());

      if (keyId === question.keyId) {
        setFeedback({ kind: 'correct', keyId });
        setScore((s) => {
          const streak = s.streak + 1;
          const correct = s.correct + 1;
          const best = Math.max(s.best, streak);
          if (correct >= goalTarget && passedAtMs === null) {
            setPassedAtMs(Date.now());
          }
          return {
            correct,
            total: s.total + 1,
            streak,
            best,
          };
        });
        advanceTimerRef.current = setTimeout(goNext, 500);
      } else {
        wrongFollowupRef.current = setTimeout(() => {
          playSingleNote(question.keyId);
        }, 400);
        setFeedback({ kind: 'wrong', selected: keyId, correct: question.keyId });
        setScore((s) => ({
          ...s,
          total: s.total + 1,
          streak: 0,
        }));
        advanceTimerRef.current = setTimeout(goNext, 1000);
      }
    },
    [feedback.kind, question.keyId, goNext, passed, startTime, goalTarget, passedAtMs]
  );

  const reset = useCallback(() => {
    clearTimers();
    setScore({ correct: 0, total: 0, streak: 0, best: 0 });
    setFeedback({ kind: 'idle' });
    setQuestion(pickRandom(pool));
    setStartTime(null);
    setPassedAtMs(null);
  }, [pool]);

  const handleGoalChange = useCallback((g: GoalTarget) => {
    setGoalTarget(g);
    clearTimers();
    setScore({ correct: 0, total: 0, streak: 0, best: 0 });
    setFeedback({ kind: 'idle' });
    setStartTime(null);
    setPassedAtMs(null);
  }, []);

  const handleIncreaseDifficulty = useCallback(() => {
    const nd = nextDifficulty(difficulty);
    if (nd) setDifficulty(nd);
    setScore({ correct: 0, total: 0, streak: 0, best: 0 });
    setStartTime(null);
    setPassedAtMs(null);
  }, [difficulty]);

  const pct = score.total === 0 ? 0 : Math.round((score.correct / score.total) * 100);

  return (
    <div className="tl-container">
      <LabHeader backHref="/" backLabel="ホーム" />

      <header className="tl-hero">
        <div className="tl-eyebrow">Bass Note Reading ・ ヘ音記号読譜</div>
        <h1 className="tl-h1">
          ヘ音記号を<span className="accent">読んで</span>、<br />
          鍵盤を<span className="accent">タップ</span>
        </h1>
        <div className="tl-subtitle">Bass clef ・ C2-C4 ・ Train your eyes</div>
      </header>

      <div className="bnrl-controls">
        <div className="bnrl-difficulty">
          {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
            <button
              key={d}
              className={'bnrl-diff-btn' + (difficulty === d ? ' active' : '')}
              onClick={() => {
                if (d === difficulty) return;
                setDifficulty(d);
                setScore({ correct: 0, total: 0, streak: 0, best: 0 });
                setStartTime(null);
                setPassedAtMs(null);
              }}
            >
              <span className="bnrl-diff-name">
                {d === 'easy' ? 'Easy' : d === 'normal' ? 'Normal' : 'Hard'}
              </span>
              <span className="bnrl-diff-sub">
                {d === 'easy' ? 'G2–C4 ・ ♮のみ' : d === 'normal' ? 'C2–C4 ・ ♮のみ' : 'C2–C4 ・ ♯♭あり'}
              </span>
            </button>
          ))}
        </div>
        <button className="bnrl-reset-btn" onClick={reset}>
          リセット
        </button>
      </div>

      <GoalRow
        goalTarget={goalTarget}
        onGoalChange={handleGoalChange}
        correct={score.correct}
        elapsedMs={elapsedMs}
      />

      <div className="bnrl-score">
        <div className="bnrl-score-item">
          <span className="bnrl-score-label">正解</span>
          <span className="bnrl-score-value">
            {score.correct}
            <span className="bnrl-score-sep">/</span>
            {score.total}
          </span>
        </div>
        <div className="bnrl-score-item">
          <span className="bnrl-score-label">正解率</span>
          <span className="bnrl-score-value">{pct}%</span>
        </div>
        <div className="bnrl-score-item">
          <span className="bnrl-score-label">連続</span>
          <span className="bnrl-score-value">{score.streak}</span>
        </div>
        <div className="bnrl-score-item">
          <span className="bnrl-score-label">ベスト</span>
          <span className="bnrl-score-value">{score.best}</span>
        </div>
      </div>

      <div className={'bnrl-staff-card' + (feedback.kind === 'correct' ? ' is-correct' : feedback.kind === 'wrong' ? ' is-wrong' : '')}>
        <StaffDisplay question={question} />
        <div className="bnrl-caption">
          {feedback.kind === 'correct' && (
            <span className="bnrl-caption-ok">正解！  {question.displayName}</span>
          )}
          {feedback.kind === 'wrong' && (
            <span className="bnrl-caption-bad">正解は {question.displayName} でした</span>
          )}
          {feedback.kind === 'idle' && (
            <span className="bnrl-caption-prompt">この音は？  鍵盤をタップ ↓</span>
          )}
        </div>
      </div>

      <BassNoteReadingKeyboard feedback={feedback} onKey={handleKey} />

      {passed && (
        <PassOverlay
          accuracyPct={pct}
          bestStreak={score.best}
          elapsedMs={finalElapsedMs}
          canIncreaseDifficulty={nextDifficulty(difficulty) !== null}
          onRestart={reset}
          onIncreaseDifficulty={handleIncreaseDifficulty}
          subtitle={`Bass clef ・ ${difficulty.toUpperCase()} ・ ${goalTarget}問`}
        />
      )}

      <footer>読譜トレーニング ・ Sensation Before Theory</footer>
    </div>
  );
}
