import { Link } from 'react-router';
import TopNav from '../../components/TopNav';
import './HiddenRoomNotice.css';

// 房間被管理員下架（#256）時，等候室和遊戲房改顯示這一頁：GM 看得到原因，其他人看不到（訊息由 hiddenRoom.ts 決定）。
// 進不去的房間（不是成員、找不到房號、讀取失敗）也用這一頁，才有返回首頁的按鈕。

export default function HiddenRoomNotice({ message }: { message: string }) {
  return (
    <div className="hidden-room">
      <TopNav current={null} />
      <main className="hidden-room__main">
        <div className="hidden-room__card">
          <p role="alert" className="hidden-room__message">
            {message}
          </p>
          <Link to="/" className="hidden-room__home">
            返回首頁
          </Link>
        </div>
      </main>
    </div>
  );
}
