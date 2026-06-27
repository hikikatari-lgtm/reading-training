'use client';

import { useMemo } from 'react';
import { isWhiteKey } from '@/lib/chord-theory';

const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

type WhiteKey = { note: string; midi: number };
type BlackKey = { note: string; midi: number; leftPct: number; widthPct: number };

function buildKeysFromRange(startMidi: number, endMidi: number) {
  const whites: WhiteKey[] = [];
  for (let m = startMidi; m <= endMidi; m++) {
    if (isWhiteKey(m)) {
      const oct = Math.floor(m / 12) - 1;
      const i = m % 12;
      whites.push({ note: SHARP_NAMES[i] + oct, midi: m });
    }
  }
  const total = whites.length || 1;
  const blackWidthPct = (100 / total) * 0.6;
  const blacks: BlackKey[] = [];
  whites.forEach((wk, idx) => {
    if (idx >= whites.length - 1) return;
    const next = whites[idx + 1];
    if (next.midi - wk.midi !== 2) return;
    const blackMidi = wk.midi + 1;
    const oct = Math.floor(blackMidi / 12) - 1;
    const i = blackMidi % 12;
    const centerPct = ((idx + 1) / total) * 100;
    blacks.push({
      note: SHARP_NAMES[i] + oct,
      midi: blackMidi,
      leftPct: centerPct - blackWidthPct / 2,
      widthPct: blackWidthPct,
    });
  });
  return { whites, blacks };
}

export type DotColor = 'blue' | 'green' | 'red' | 'gold' | 'muted';

export type KeyMarker = {
  midi: number;
  color: DotColor;
  label?: string;
};

type Props = {
  startMidi?: number;
  endMidi?: number;
  markers: KeyMarker[];
  disabled?: boolean;
  onKeyClick?: (midi: number) => void;
};

export default function EarKeyboard({
  startMidi = 48,
  endMidi = 84,
  markers,
  disabled = false,
  onKeyClick,
}: Props) {
  const { whites, blacks } = useMemo(
    () => buildKeysFromRange(startMidi, endMidi),
    [startMidi, endMidi]
  );

  const markerByMidi = useMemo(() => {
    const map = new Map<number, KeyMarker>();
    markers.forEach((m) => map.set(m.midi, m));
    return map;
  }, [markers]);

  const renderWhite = (w: WhiteKey) => {
    const marker = markerByMidi.get(w.midi);
    const cls = 'et-key et-key-white' + (marker ? ` et-marked et-marked-${marker.color}` : '');
    const isC = w.note.startsWith('C');
    return (
      <div
        key={w.note}
        className={cls}
        onClick={() => {
          if (disabled) return;
          onKeyClick?.(w.midi);
        }}
      >
        {marker && (
          <>
            <span className={`et-dot et-dot-${marker.color}`} />
            {marker.label && <span className="et-key-label">{marker.label}</span>}
          </>
        )}
        {isC && !marker && <span className="et-c-marker">{w.note}</span>}
      </div>
    );
  };

  const renderBlack = (b: BlackKey) => {
    const marker = markerByMidi.get(b.midi);
    const cls = 'et-key et-key-black' + (marker ? ` et-marked et-marked-${marker.color}` : '');
    return (
      <div
        key={b.note}
        className={cls}
        style={{ left: `${b.leftPct}%`, width: `${b.widthPct}%` }}
        onClick={() => {
          if (disabled) return;
          onKeyClick?.(b.midi);
        }}
      >
        {marker && (
          <>
            <span className={`et-dot et-dot-${marker.color}`} />
            {marker.label && <span className="et-key-label et-key-label-black">{marker.label}</span>}
          </>
        )}
      </div>
    );
  };

  return (
    <div className={'et-piano-wrap' + (disabled ? ' disabled' : '')}>
      <div className="et-piano">
        {whites.map(renderWhite)}
        {blacks.map(renderBlack)}
      </div>
    </div>
  );
}
