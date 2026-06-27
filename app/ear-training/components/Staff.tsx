'use client';

// Minimal treble-clef staff. Renders one or more notes positioned by MIDI.
// Diatonic step on the staff is computed from pitch class — sharps share a
// step with the natural below them and carry a "♯" accidental.

export type StaffNoteColor = 'blue' | 'green' | 'red' | 'gold' | 'muted';

export type StaffNote = {
  midi: number;
  color: StaffNoteColor;
  label?: string;
};

type Props = {
  notes: StaffNote[];
};

const COLOR_MAP: Record<StaffNoteColor, string> = {
  blue: '#5b9bd5',
  green: '#7dc36b',
  red: '#e85d6f',
  gold: '#e8c878',
  muted: 'rgba(232,238,245,0.55)',
};

// pc → { diatonic step within octave, alteration (0 = natural, 1 = sharp) }
const PC_DIATONIC: { step: number; alt: number }[] = [
  { step: 0, alt: 0 }, // C
  { step: 0, alt: 1 }, // C♯
  { step: 1, alt: 0 }, // D
  { step: 1, alt: 1 }, // D♯
  { step: 2, alt: 0 }, // E
  { step: 3, alt: 0 }, // F
  { step: 3, alt: 1 }, // F♯
  { step: 4, alt: 0 }, // G
  { step: 4, alt: 1 }, // G♯
  { step: 5, alt: 0 }, // A
  { step: 5, alt: 1 }, // A♯
  { step: 6, alt: 0 }, // B
];

function midiToDiatonic(midi: number): { diaStep: number; alt: number } {
  const pc = ((midi % 12) + 12) % 12;
  const oct = Math.floor(midi / 12) - 1;
  const { step, alt } = PC_DIATONIC[pc];
  return { diaStep: oct * 7 + step, alt };
}

// Bottom line of treble staff is E4 (diatonic step 4*7 + 2 = 30).
const E4_DIA = 30;
const LINE_SPACING = 10;
const HALF = LINE_SPACING / 2;
const STAFF_TOP_Y = 30;
const STAFF_BOTTOM_Y = STAFF_TOP_Y + LINE_SPACING * 4;

function noteY(diaStep: number): number {
  return STAFF_BOTTOM_Y - (diaStep - E4_DIA) * HALF;
}

function ledgerYs(diaStep: number): number[] {
  const ys: number[] = [];
  if (diaStep < E4_DIA) {
    for (let s = E4_DIA - 2; s >= diaStep; s -= 2) ys.push(noteY(s));
  } else if (diaStep > E4_DIA + 8) {
    for (let s = E4_DIA + 10; s <= diaStep; s += 2) ys.push(noteY(s));
  }
  return ys;
}

export default function Staff({ notes }: Props) {
  const startX = 60;
  const endX = 290;
  const positions: number[] = [];
  if (notes.length === 1) positions.push(180);
  else if (notes.length === 2) positions.push(140, 220);
  else {
    const span = endX - startX - 60;
    for (let i = 0; i < notes.length; i++) {
      positions.push(startX + 30 + (span * i) / Math.max(notes.length - 1, 1));
    }
  }

  return (
    <svg
      className="et-staff"
      viewBox="0 0 300 110"
      preserveAspectRatio="xMidYMid meet"
      role="img"
      aria-label="staff notation"
    >
      {[0, 1, 2, 3, 4].map((i) => {
        const y = STAFF_TOP_Y + i * LINE_SPACING;
        return (
          <line
            key={i}
            x1={startX - 20}
            x2={endX}
            y1={y}
            y2={y}
            stroke="rgba(232,238,245,0.45)"
            strokeWidth={1}
          />
        );
      })}

      {/* Stylized treble clef. Unicode glyph render is unreliable in SVG, so
          we draw a compact G-clef silhouette by hand. */}
      <g transform={`translate(${startX - 18}, ${STAFF_TOP_Y - 6})`}>
        <path
          d="
            M 11 4
            C 7 8 5 14 7 21
            C 9 28 17 33 17 41
            C 17 47 13 50 9 50
            C 5 50 3 47 3 44
            C 3 41 5 39 8 39
            C 11 39 13 41 13 44
            M 11 4
            C 14 8 16 14 14 21
            C 12 28 7 33 7 41
          "
          fill="none"
          stroke="rgba(232,238,245,0.85)"
          strokeWidth={1.6}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="9" cy="44" r="2.2" fill="rgba(232,238,245,0.85)" />
      </g>

      {notes.map((note, i) => {
        const { diaStep, alt } = midiToDiatonic(note.midi);
        const cx = positions[i];
        const cy = noteY(diaStep);
        const color = COLOR_MAP[note.color];
        const ledgers = ledgerYs(diaStep);

        return (
          <g key={`${note.midi}-${i}`}>
            {ledgers.map((ly, j) => (
              <line
                key={j}
                x1={cx - 11}
                x2={cx + 11}
                y1={ly}
                y2={ly}
                stroke="rgba(232,238,245,0.55)"
                strokeWidth={1}
              />
            ))}
            {alt === 1 && (
              <text
                x={cx - 18}
                y={cy + 4}
                fontSize={14}
                fill={color}
                fontFamily="serif"
                fontWeight={600}
              >
                ♯
              </text>
            )}
            <ellipse cx={cx} cy={cy} rx={6.5} ry={5} fill={color} />
            {note.label && (
              <text
                x={cx}
                y={STAFF_BOTTOM_Y + 22}
                fontSize={9}
                fill={color}
                textAnchor="middle"
                fontFamily="var(--font-jbmono), monospace"
                letterSpacing={1}
              >
                {note.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
