# 読譜トレーニング (reading-training)

五線譜の読譜と相対音感を鍛えるための Next.js 14 (App Router) Web アプリ。
3つのトレーニングを1つのアプリにまとめたもの。元は theory-lab の一部のラボとして
存在していたものを独立アプリとして切り出した。

## コンセプト

- タイトル: **読譜トレーニング**
- サブタイトル: 五線譜を読んで、耳を鍛える
- ダークテーマ（黒背景 + ゴールドのアクセント `#d4af37`）
- モバイルファースト（タップ操作中心）

## 3つのトレーニング

| ルート | 名前 | 内容 |
|--------|------|------|
| `/note-reading` | 🎼 ト音記号の読譜 | ト音記号の音符を読み、鍵盤を即タップ（C4–C6） |
| `/bass-note-reading` | 🎼 ヘ音記号の読譜 | ヘ音記号の音符を読み、低音域の鍵盤を即タップ |
| `/ear-training` | 👂 相対音感トレーニング | 基準音から3択で次の音を当てる聴音トレーニング |

トップ画面 (`app/page.tsx`) に上記3つのカードを表示する。

## 技術スタック

- **Next.js 14.2** (App Router) / React 18 / TypeScript
- **Tailwind CSS** — ただしスタイリングの大半は `app/globals.css` の手書き CSS
- **Tone.js** — ピアノ音源（Salamander Grand を CDN から読み込み）。
  `lib/audio.ts` が `import('tone')` の動的インポートで SSR の window エラーを回避。

## ディレクトリ構成

```
app/
  layout.tsx              # メタdata・フォント (Cormorant Garamond / JetBrains Mono)
  page.tsx                # トップ画面（3カード）
  globals.css             # 全スタイル。:root に --gold (#d4af37) 等のテーマ変数
  note-reading/page.tsx           # ト音記号ラボ（自己完結のクライアントコンポーネント）
  bass-note-reading/page.tsx      # ヘ音記号ラボ
  ear-training/
    page.tsx                      # メタdata + クライアント呼び出し
    EarTrainingLabClient.tsx      # 本体
    intervals.ts                  # 問題生成・音程ロジック
    components/Staff.tsx          # 五線譜表示
    components/EarKeyboard.tsx    # 解答用キーボード
lib/
  audio.ts                # Tone.js ピアノ音源（initPiano / playSingleNote 等）
  goal-system.tsx         # ゴールシステム（10/20/50問、プログレスバー、タイマー、合格オーバーレイ）
  chord-theory.ts         # MIDI↔音名変換など（ear-training が使用）
components/
  LabHeader.tsx           # 各ラボ上部の「← ホーム」リンク
```

## ゴールシステム (`lib/goal-system.tsx`)

3つのラボ共通のクリア条件まわりの仕組み。

- `GoalRow` — 目標問題数（10 / 20 / 50）の選択、進捗バー、経過タイマー
- `PassOverlay` — 目標達成時の「合格！」オーバーレイ（正解率・最高連続・時間・難易度UP）
- `useElapsedMs` — 経過時間カウントのフック
- `nextDifficulty` — easy → normal → hard の難易度遷移

## 開発

```bash
npm install
npm run dev      # http://localhost:3000
npm run build
```

## 注意

- 各ラボの中身（出題ロジック・UI）は theory-lab からそのまま移植している。変更時は
  挙動を保つこと。共通テーマ（ゴールド `#d4af37`、ダーク背景）は `globals.css` の
  `:root` 変数で一元管理。
- 音源は初回タップ時に Tone.js を起動するため、ブラウザの自動再生制限に対応している。
