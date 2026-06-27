import Link from 'next/link';

type Lab = {
  slug: string;
  emoji: string;
  title: string;
  subtitle: string;
  description: string;
};

const LABS: Lab[] = [
  {
    slug: 'note-reading',
    emoji: '🎼',
    title: 'ト音記号の読譜',
    subtitle: 'Note Reading',
    description:
      'ト音記号で示された音符を読み、対応する鍵盤を即タップ。Easy / Normal / Hard の三段階で読譜スピードを鍛える。',
  },
  {
    slug: 'bass-note-reading',
    emoji: '🎼',
    title: 'ヘ音記号の読譜',
    subtitle: 'Bass Note Reading',
    description:
      'ヘ音記号で示された音符を読み、低音域の鍵盤を即タップ。Easy / Normal / Hard の三段階で低音の読譜を鍛える。',
  },
  {
    slug: 'ear-training',
    emoji: '👂',
    title: '相対音感トレーニング',
    subtitle: 'Ear Training',
    description:
      '基準音から3択で次の音を当てる聴音トレーニング。鍵盤と五線譜で答え合わせ、難易度は Easy ・ Normal ・ Hard の三段階。',
  },
];

export default function Home() {
  return (
    <div className="tl-container">
      <header className="tl-hero">
        <div className="tl-eyebrow">Reading Training</div>
        <h1 className="tl-h1">
          五線譜を<span className="accent">読んで</span>、<br />
          耳を<span className="accent">鍛える</span>
        </h1>
        <div className="tl-subtitle">読譜トレーニング</div>
      </header>

      <div className="lab-grid">
        {LABS.map((lab) => (
          <Link key={lab.slug} href={`/${lab.slug}`} className="lab-card">
            <div className="lab-tag">
              <span className="lab-emoji" aria-hidden>
                {lab.emoji}
              </span>
              {lab.subtitle}
            </div>
            <div className="lab-title">{lab.title}</div>
            <div className="lab-desc">{lab.description}</div>
            <div className="lab-cta">はじめる →</div>
          </Link>
        ))}
      </div>

      <footer>読譜トレーニング ・ Sensation Before Theory</footer>
    </div>
  );
}
