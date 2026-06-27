import EarTrainingLabClient from './EarTrainingLabClient';

export const metadata = {
  title: '相対音感トレーニング ・ 読譜トレーニング',
  description: '相対音感を鍛えるトレーニング。基準音から3択で次の音を当てる。',
};

export default function Page() {
  return <EarTrainingLabClient />;
}
