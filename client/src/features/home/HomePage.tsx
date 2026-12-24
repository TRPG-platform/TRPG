import TopNav from '../../components/TopNav';
import HomeHero from './HomeHero';
import HomeMusicToggle from './HomeMusicToggle';
import './HomePage.css';

/** 首頁（#16，Figma TV-1）：導覽列＋主視覺區；右上角「登入」左邊有背景音樂開關。 */
export default function HomePage() {
  return (
    <div className="home-page">
      <TopNav current="home" />
      <HomeMusicToggle />
      <main className="home-page__main">
        <HomeHero />
      </main>
    </div>
  );
}
