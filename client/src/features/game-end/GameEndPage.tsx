import TopNav from '../../components/TopNav';
import './game-end.css';

export default function GameEndPage() {
  return (
    <div className="game-end-page">
      <TopNav />
      <main className="game-end-page__main" aria-labelledby="game-end-title">
        <div className="game-end-page__stage">
          <img
            className="game-end-page__illustration"
            src="/game-end/IMG_9027.png"
            alt="吃完的章魚燒紙盒，盒內留著醬汁與竹籤"
            width="2048"
            height="1422"
          />
          <div className="game-end-page__message">
            <h1 id="game-end-title">大家都吃飽了。</h1>
            <p lang="ja">ごちそうさまでした(°∀°。)</p>
          </div>
        </div>
      </main>
    </div>
  );
}
