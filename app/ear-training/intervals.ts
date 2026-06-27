// Interval names and quiz generation for the Ear Training Lab.

export const INTERVAL_NAMES: { ja: string; short: string }[] = [
  { ja: '完全1度', short: 'P1' },  // 0
  { ja: '短2度',   short: 'm2' },  // 1
  { ja: '長2度',   short: 'M2' },  // 2
  { ja: '短3度',   short: 'm3' },  // 3
  { ja: '長3度',   short: 'M3' },  // 4
  { ja: '完全4度', short: 'P4' },  // 5
  { ja: '増4度',   short: 'A4' },  // 6
  { ja: '完全5度', short: 'P5' },  // 7
  { ja: '短6度',   short: 'm6' },  // 8
  { ja: '長6度',   short: 'M6' },  // 9
  { ja: '短7度',   short: 'm7' },  // 10
  { ja: '長7度',   short: 'M7' },  // 11
  { ja: '完全8度', short: 'P8' },  // 12
];

export function intervalLabel(semitonesSigned: number): string {
  const abs = Math.abs(semitonesSigned);
  const name = INTERVAL_NAMES[abs] ?? { ja: `${abs}半音`, short: `${abs}st` };
  if (semitonesSigned === 0) return name.ja;
  return name.ja + (semitonesSigned > 0 ? '上' : '下');
}

export type Difficulty = 'easy' | 'normal' | 'hard';

export const DIFFICULTY_LABEL: Record<Difficulty, string> = {
  easy: 'Easy ・ 2-3度内',
  normal: 'Normal ・ 2-5度',
  hard: 'Hard ・ 2度-オクターブ ♯♭含む',
};

type DifficultyConfig = {
  minSemi: number;
  maxSemi: number;
  allowChromatic: boolean;
};

const DIFFICULTY_CONFIG: Record<Difficulty, DifficultyConfig> = {
  easy:   { minSemi: 1, maxSemi: 4,  allowChromatic: false },
  normal: { minSemi: 1, maxSemi: 7,  allowChromatic: false },
  hard:   { minSemi: 1, maxSemi: 12, allowChromatic: true  },
};

const WHITE_PCS = new Set([0, 2, 4, 5, 7, 9, 11]);

function isWhiteMidi(midi: number): boolean {
  return WHITE_PCS.has(((midi % 12) + 12) % 12);
}

// Reference notes: white keys from C4 (60) to C5 (72) inclusive.
const REFERENCE_POOL = [60, 62, 64, 65, 67, 69, 71, 72];

// Target stays within a readable range on a treble-clef staff and on the
// 3-octave keyboard we render (C3–C6).
const TARGET_MIN = 48; // C3
const TARGET_MAX = 84; // C6

function pickFrom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function shuffle<T>(arr: T[]): T[] {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export type Question = {
  refMidi: number;
  targetMidi: number;
  /** Signed semitone offset from reference to target (positive = upward). */
  semitones: number;
  /** All three choice MIDIs (target + two distractors), shuffled. */
  choices: number[];
  correctIndex: number;
};

function nearbyCandidates(
  targetMidi: number,
  allowChromatic: boolean,
  refMidi: number
): number[] {
  const candidates: number[] = [];
  // ±1 and ±2 semitones away from target. Easy/Normal restrict to whites.
  for (const d of [-2, -1, 1, 2]) {
    const m = targetMidi + d;
    if (m < TARGET_MIN || m > TARGET_MAX) continue;
    if (m === refMidi) continue;
    if (!allowChromatic && !isWhiteMidi(m)) continue;
    candidates.push(m);
  }
  return candidates;
}

export function generateQuestion(difficulty: Difficulty): Question {
  const cfg = DIFFICULTY_CONFIG[difficulty];

  for (let attempt = 0; attempt < 200; attempt++) {
    const refMidi = pickFrom(REFERENCE_POOL);
    const direction = Math.random() < 0.5 ? -1 : 1;
    const semi =
      cfg.minSemi +
      Math.floor(Math.random() * (cfg.maxSemi - cfg.minSemi + 1));
    const targetMidi = refMidi + direction * semi;
    if (targetMidi < TARGET_MIN || targetMidi > TARGET_MAX) continue;
    if (!cfg.allowChromatic && !isWhiteMidi(targetMidi)) continue;
    if (targetMidi === refMidi) continue;

    const candidates = nearbyCandidates(targetMidi, cfg.allowChromatic, refMidi);
    if (candidates.length < 2) continue;

    const distractors = shuffle(candidates).slice(0, 2);
    const choices = shuffle([targetMidi, ...distractors]);
    return {
      refMidi,
      targetMidi,
      semitones: direction * semi,
      choices,
      correctIndex: choices.indexOf(targetMidi),
    };
  }

  // Deterministic fallback: C4 → E4 with D4 / F4 distractors.
  const choices = shuffle([64, 62, 65]);
  return {
    refMidi: 60,
    targetMidi: 64,
    semitones: 4,
    choices,
    correctIndex: choices.indexOf(64),
  };
}
