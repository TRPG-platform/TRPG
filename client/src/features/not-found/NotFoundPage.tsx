import { Link, useNavigate } from 'react-router';
import './NotFoundPage.css';

// 404 頁（找不到頁面）：沒有任何頁面認領的網址顯示這一頁。
// 主題「未探索的區域」：走出 GM 畫好的地圖邊緣，前方只有迷霧。

export default function NotFoundPage() {
  const navigate = useNavigate();

  // 和 TopNav 返回鍵相同：直接開這個網址（站內沒有上一頁）時改回首頁，免得離開網站
  const goBack = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate('/');
  };

  return (
    <div className="not-found">
      <main className="not-found__main">
        <div className="not-found__grid" aria-hidden="true" />
        <CompassIcon />
        <div className="not-found__fog" aria-hidden="true" />
        <div className="not-found__content">
          <p className="not-found__eyebrow">未探索的區域</p>
          <p className="not-found__code" aria-hidden="true">
            404
          </p>
          <h1 className="not-found__title">地圖上沒有這個地方</h1>
          <p className="not-found__text">
            你走出了 GM 畫好的地圖邊緣，前方只有迷霧。
            <br />
            這個頁面不存在，或已經被移除。
          </p>
          <div className="not-found__actions">
            <Link className="not-found__button not-found__button--primary" to="/">
              回到首頁
            </Link>
            <button type="button" className="not-found__button" onClick={goBack}>
              返回上一頁
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}

/** 背景的羅盤，指針會亂晃（減少動畫時停住）。 */
function CompassIcon() {
  return (
    <svg
      className="not-found__compass"
      viewBox="0 0 200 200"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
    >
      <circle cx="100" cy="100" r="92" strokeWidth="1" />
      <circle cx="100" cy="100" r="80" strokeWidth="0.6" strokeDasharray="2 4" />
      <g
        className="not-found__compass-labels"
        fill="currentColor"
        stroke="none"
        textAnchor="middle"
      >
        <text x="100" y="34">
          北
        </text>
        <text x="100" y="176">
          南
        </text>
        <text x="170" y="105">
          東
        </text>
        <text x="30" y="105">
          西
        </text>
      </g>
      <g className="not-found__needle">
        <path d="M100 40 L110 100 L100 160 L90 100 Z" strokeWidth="1.2" />
        <path d="M100 40 L110 100 L90 100 Z" fill="currentColor" />
      </g>
      <circle cx="100" cy="100" r="4" fill="currentColor" />
    </svg>
  );
}
