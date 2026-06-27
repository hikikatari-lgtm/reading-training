'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import LabHeader from '@/components/LabHeader';
import Staff, { StaffNote } from './components/Staff';
import EarKeyboard, { KeyMarker } from './components/EarKeyboard';
import {
  generateQuestion,
  intervalLabel,
  DIFFICULTY_LABEL,
  type Difficulty,
  type Question,
} from './intervals';
import { initPiano, playSingleNote } from '@/lib/audio';
import { midiToToneName, midiToName } from '@/lib/chord-theory';
import {
  DEFAULT_GOAL,
  GoalRow,
  PassOverlay,
  nextDifficulty,
  useElapsedMs,
  type GoalTarget,
} from '@/lib/goal-system';

type LoadState = 'loading' | 'ready' | 'error' | 'fading';

type Phase =
  | 'idle'         // before first question
  | 'playing-ref'  // reference note sounding
  | 'pause'        // 500ms silence between ref and target
  | 'playing-target' // target note sounding (not shown)
  | 'answering'    // waiting for user choice
  | 'correct'      // answer revealed — correct
  | 'incorrect';   // answer revealed — wrong

// Timing in ms.
const REF_DURATION = 900;
const GAP_DURATION = 500;
const TARGET_DURATION = 900;

function noteNameAscii(midi: number): string {
  return midiToName(midi, false).replace('♯', '#') + (Math.floor(midi / 12) - 1);
}

export default function EarTrainingLabClient() {
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [difficulty, setDifficulty] = useState<Difficulty>('easy');
  const [phase, setPhase] = useState<Phase>('idle');
  const [question, setQuestion] = useState<Question | null>(null);
  const [pickedMidi, setPickedMidi] = useState<number | null>(null);
  const [correctCount, setCorrectCount] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [goalTarget, setGoalTarget] = useState<GoalTarget>(DEFAULT_GOAL);
  const [startTime, setStartTime] = useState<number | null>(null);
  const [passedAtMs, setPassedAtMs] = useState<number | null>(null);
  const passed = passedAtMs !== null;
  const elapsedMs = useElapsedMs(startTime, passed);
  const finalElapsedMs =
    passedAtMs !== null && startTime !== null ? passedAtMs - startTime : elapsedMs;

  // Each in-flight question gets a unique id so stale timeouts are no-ops.
  const playTokenRef = useRef(0);
  const timeoutsRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const ready = loadState === 'ready' || loadState === 'fading';

  useEffect(() => {
    let cancelled = false;
    initPiano()
      .then(() => {
        if (cancelled) return;
        setLoadState('ready');
        setTimeout(() => {
          if (!cancelled) setLoadState('fading');
        }, 1500);
      })
      .catch(() => {
        if (cancelled) return;
        setLoadState('error');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const clearTimeouts = useCallback(() => {
    timeoutsRef.current.forEach((t) => clearTimeout(t));
    timeoutsRef.current = [];
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(fn, ms);
    timeoutsRef.current.push(id);
  }, []);

  const playSequence = useCallback(
    (q: Question) => {
      if (!ready) return;
      const token = ++playTokenRef.current;
      clearTimeouts();
      setPhase('playing-ref');
      playSingleNote(midiToToneName(q.refMidi));
      schedule(() => {
        if (playTokenRef.current !== token) return;
        setPhase('pause');
      }, REF_DURATION);
      schedule(() => {
        if (playTokenRef.current !== token) return;
        setPhase('playing-target');
        playSingleNote(midiToToneName(q.targetMidi));
      }, REF_DURATION + GAP_DURATION);
      schedule(() => {
        if (playTokenRef.current !== token) return;
        setPhase('answering');
      }, REF_DURATION + GAP_DURATION + TARGET_DURATION);
    },
    [ready, clearTimeouts, schedule]
  );

  const startNextQuestion = useCallback(() => {
    if (!ready) return;
    if (passed) return;
    const q = generateQuestion(difficulty);
    setQuestion(q);
    setPickedMidi(null);
    playSequence(q);
  }, [ready, difficulty, playSequence, passed]);

  // Auto-start the first question once the piano is ready.
  useEffect(() => {
    if (ready && !passed && phase === 'idle' && !question) {
      startNextQuestion();
    }
  }, [ready, passed, phase, question, startNextQuestion]);

  const handleReplay = () => {
    if (!question || !ready) return;
    if (phase === 'correct' || phase === 'incorrect') {
      // Replay ref → target only; keep score/feedback view as-is would be
      // confusing, so only allow replay during answering phase.
      return;
    }
    playSequence(question);
  };

  const handlePick = (midi: number) => {
    if (!question || phase !== 'answering') return;
    if (startTime === null) setStartTime(Date.now());
    setPickedMidi(midi);
    const isCorrect = midi === question.targetMidi;
    setTotalCount((t) => t + 1);
    if (isCorrect) {
      setCorrectCount((c) => {
        const next = c + 1;
        if (next >= goalTarget && passedAtMs === null) {
          setPassedAtMs(Date.now());
        }
        return next;
      });
      setStreak((s) => {
        const next = s + 1;
        setBestStreak((b) => Math.max(b, next));
        return next;
      });
      setPhase('correct');
    } else {
      setStreak(0);
      setPhase('incorrect');
    }
    playSingleNote(midiToToneName(question.targetMidi));
  };

  const handleSkip = () => {
    if (!question || phase !== 'answering') return;
    if (startTime === null) setStartTime(Date.now());
    setPickedMidi(null);
    setTotalCount((t) => t + 1);
    setStreak(0);
    setPhase('incorrect');
    playSingleNote(midiToToneName(question.targetMidi));
  };

  const handleNext = () => {
    if (phase !== 'correct' && phase !== 'incorrect') return;
    startNextQuestion();
  };

  const handleReset = () => {
    clearTimeouts();
    playTokenRef.current++;
    setCorrectCount(0);
    setTotalCount(0);
    setStreak(0);
    setBestStreak(0);
    setPickedMidi(null);
    setQuestion(null);
    setPhase('idle');
    setStartTime(null);
    setPassedAtMs(null);
  };

  const handleDifficultyChange = (d: Difficulty) => {
    if (d === difficulty) return;
    clearTimeouts();
    playTokenRef.current++;
    setDifficulty(d);
    setCorrectCount(0);
    setTotalCount(0);
    setStreak(0);
    setBestStreak(0);
    setPickedMidi(null);
    setQuestion(null);
    setPhase('idle');
    setStartTime(null);
    setPassedAtMs(null);
  };

  const handleGoalChange = (g: GoalTarget) => {
    setGoalTarget(g);
    clearTimeouts();
    playTokenRef.current++;
    setCorrectCount(0);
    setTotalCount(0);
    setStreak(0);
    setBestStreak(0);
    setPickedMidi(null);
    setQuestion(null);
    setPhase('idle');
    setStartTime(null);
    setPassedAtMs(null);
  };

  const handleIncreaseDifficulty = () => {
    const nd = nextDifficulty(difficulty);
    if (nd) handleDifficultyChange(nd);
  };

  // ---- Derived view state -------------------------------------------------

  const revealed = phase === 'correct' || phase === 'incorrect';
  const refVisible = !!question && phase !== 'idle';

  const staffNotes: StaffNote[] = useMemo(() => {
    if (!question) return [];
    const arr: StaffNote[] = [];
    if (refVisible) {
      arr.push({ midi: question.refMidi, color: 'blue', label: noteNameAscii(question.refMidi) });
    }
    if (revealed) {
      arr.push({
        midi: question.targetMidi,
        color: 'green',
        label: noteNameAscii(question.targetMidi),
      });
      if (
        phase === 'incorrect' &&
        pickedMidi !== null &&
        pickedMidi !== question.targetMidi &&
        pickedMidi !== question.refMidi
      ) {
        arr.push({
          midi: pickedMidi,
          color: 'red',
          label: noteNameAscii(pickedMidi),
        });
      }
    }
    return arr.sort((a, b) => a.midi - b.midi);
  }, [question, refVisible, revealed, phase, pickedMidi]);

  const keyMarkers: KeyMarker[] = useMemo(() => {
    if (!question) return [];
    const arr: KeyMarker[] = [];
    if (refVisible) {
      arr.push({ midi: question.refMidi, color: 'blue', label: '基準' });
    }
    if (revealed) {
      if (phase === 'correct') {
        arr.push({ midi: question.targetMidi, color: 'green', label: '正解' });
      } else {
        arr.push({ midi: question.targetMidi, color: 'green', label: '正解' });
        if (pickedMidi !== null && pickedMidi !== question.targetMidi) {
          arr.push({ midi: pickedMidi, color: 'red', label: 'あなた' });
        }
      }
    }
    return arr;
  }, [question, refVisible, revealed, phase, pickedMidi]);

  const accuracy = totalCount === 0 ? 0 : Math.round((correctCount / totalCount) * 100);

  const loadBarText =
    loadState === 'error'
      ? 'Load failed - reload the page'
      : loadState === 'loading'
      ? 'Loading Grand Piano...'
      : 'Grand Piano Ready';

  const loadBarClass =
    'loading-bar' +
    (loadState === 'ready' || loadState === 'fading' ? ' ready' : '') +
    (loadState === 'fading' ? ' fade-out' : '') +
    (loadState === 'error' ? ' error' : '');

  const refLabel = question ? noteNameAscii(question.refMidi) : '—';
  const targetLabel = question && revealed ? noteNameAscii(question.targetMidi) : '???';

  const feedbackText =
    !question || !revealed
      ? null
      : phase === 'correct'
      ? `正解！  ${intervalLabel(question.semitones)}`
      : `不正解  正解は ${noteNameAscii(question.targetMidi)}  (${intervalLabel(question.semitones)})`;

  return (
    <div className="tl-container et-page">
      <LabHeader backHref="/" backLabel="ホーム" />

      <header className="tl-hero">
        <div className="tl-eyebrow">Ear Training ・ 聴音</div>
        <h1 className="tl-h1">
          基準音を<span className="accent">耳</span>に置いて、<br />
          次の音を<span className="accent">当てる</span>
        </h1>
        <div className="tl-subtitle">Relative pitch ・ Listen ・ Choose</div>
      </header>

      <div className={loadBarClass}>
        <span className="indicator" />
        <span>{loadBarText}</span>
      </div>

      <div className="et-toolbar">
        <div className="et-diff-group">
          {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
            <button
              key={d}
              className={'et-diff-btn' + (difficulty === d ? ' active' : '')}
              onClick={() => handleDifficultyChange(d)}
              disabled={!ready}
            >
              {DIFFICULTY_LABEL[d]}
            </button>
          ))}
        </div>
        <button className="et-reset-btn" onClick={handleReset} disabled={!ready}>
          リセット
        </button>
      </div>

      <GoalRow
        goalTarget={goalTarget}
        onGoalChange={handleGoalChange}
        correct={correctCount}
        elapsedMs={elapsedMs}
      />

      <div className="et-score-row">
        <div className="et-score">
          <span className="et-score-label">正解</span>
          <span className="et-score-value">
            {correctCount} / {totalCount}
          </span>
          <span className="et-score-meta">({accuracy}%)</span>
        </div>
        <div className="et-score">
          <span className="et-score-label">ストリーク</span>
          <span className="et-score-value et-streak">{streak}</span>
        </div>
      </div>

      <div className="et-staff-card">
        <Staff notes={staffNotes} />
      </div>

      <div className="et-prompt">
        <span className="et-prompt-label">基準音</span>
        <span className="et-prompt-ref">{refLabel}</span>
        <span className="et-prompt-arrow">→</span>
        <span className="et-prompt-target">{targetLabel}</span>
      </div>

      <div className="et-controls">
        <button
          className="et-replay-btn"
          disabled={!ready || !question || revealed}
          onClick={handleReplay}
        >
          🔊 もう一度聴く
        </button>
        <button
          className="et-skip-btn"
          disabled={!ready || phase !== 'answering'}
          onClick={handleSkip}
        >
          スキップ
        </button>
      </div>

      <div className="et-choices">
        {question?.choices.map((midi) => {
          const isCorrect = revealed && midi === question.targetMidi;
          const isPicked = pickedMidi === midi;
          const isPickedWrong = revealed && isPicked && !isCorrect;
          const cls =
            'et-choice-btn' +
            (isCorrect ? ' et-choice-correct' : '') +
            (isPickedWrong ? ' et-choice-wrong' : '');
          return (
            <button
              key={midi}
              className={cls}
              disabled={phase !== 'answering' || !ready}
              onClick={() => handlePick(midi)}
            >
              {noteNameAscii(midi)}
            </button>
          );
        })}
      </div>

      {feedbackText && (
        <div className={'et-feedback ' + (phase === 'correct' ? 'ok' : 'ng')}>
          {feedbackText}
        </div>
      )}

      {revealed && (
        <div className="et-next-wrap">
          <button className="et-next-btn" onClick={handleNext}>
            次の問題 →
          </button>
        </div>
      )}

      <div className="et-keyboard-card">
        <EarKeyboard
          startMidi={48}
          endMidi={84}
          markers={keyMarkers}
          disabled={!ready}
          onKeyClick={(midi) => {
            if (ready && (phase === 'idle' || revealed)) {
              playSingleNote(midiToToneName(midi));
            }
          }}
        />
      </div>

      {passed && (
        <PassOverlay
          accuracyPct={accuracy}
          bestStreak={bestStreak}
          elapsedMs={finalElapsedMs}
          canIncreaseDifficulty={nextDifficulty(difficulty) !== null}
          onRestart={handleReset}
          onIncreaseDifficulty={handleIncreaseDifficulty}
          subtitle={`Ear Training ・ ${DIFFICULTY_LABEL[difficulty]} ・ ${goalTarget}問`}
        />
      )}

      <footer>読譜トレーニング ・ Sensation Before Theory</footer>
    </div>
  );
}
