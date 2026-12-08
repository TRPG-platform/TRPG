import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import TopNav from '../../components/TopNav';
import {
  SCREENSHOT_HEIGHT,
  SCREENSHOT_WIDTH,
  TUTORIAL_SECTIONS,
  type TutorialSection,
  type TutorialStep,
} from './tutorials';
import './ResourcesPage.css';

// 教學與資源頁（導覽列「教學與資源」）：用實際畫面截圖加文字說明各功能怎麼用。
// 背景音樂由 App 統一播放（#122 合併後生效），這頁不用另外處理。

export default function ResourcesPage() {
  const { hash } = useLocation();

  // 直接開 /resources#characters 這類網址時，瀏覽器可能在頁面畫出來前就找錨點而沒有捲動；畫好後再捲一次。
  useEffect(() => {
    if (hash) document.getElementById(decodeURIComponent(hash.slice(1)))?.scrollIntoView();
  }, [hash]);

  const activeId = useActiveSection();

  return (
    <div className="resources">
      <TopNav />
      <main className="resources__main">
        <header className="resources__header">
          <h1 className="resources__title">教學與資源</h1>
          <p className="resources__lead">
            第一次來嗎？跟著下面的圖文說明，從開房、建角色到擲骰，一步步熟悉章魚燒。
          </p>
        </header>

        <div className="resources__layout">
          <nav className="resources__toc" aria-label="教學目錄">
            <p className="resources__toc-title">目錄</p>
            <ol>
              {TUTORIAL_SECTIONS.map((section) => (
                <li key={section.id}>
                  <a
                    href={`#${section.id}`}
                    aria-current={section.id === activeId ? 'location' : undefined}
                  >
                    {section.title}
                  </a>
                </li>
              ))}
            </ol>
          </nav>

          <div className="resources__sections">
            {TUTORIAL_SECTIONS.map((section, index) => (
              <TutorialSectionView key={section.id} section={section} number={index + 1} />
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}

/**
 * 段落標題進入視窗上半部就算讀到那一段。
 * 用比例而不是固定 px：最後一段很短，標題可能停在畫面上半部就捲不動了，也要能標到。
 */
const ACTIVE_SECTION_RATIO = 1 / 2;

/**
 * 離頁面底部這個距離（px）以內就算捲到底。直接開 /resources#donate 時，字型或圖片載入後頁面會再長一點，
 * 停的位置可能差底部幾 px，放寬一點才會標到最後一段。
 */
const PAGE_BOTTOM_TOLERANCE = 24;

/**
 * 目前讀到哪一段，給目錄標示選取狀態：取標題已經捲到視窗上方的最後一段；
 * 捲到頁面底部時，最後一段太短到不了上方，直接算最後一段。
 */
function useActiveSection(): string {
  const [activeId, setActiveId] = useState<string>(TUTORIAL_SECTIONS[0].id);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const isAtBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - PAGE_BOTTOM_TOLERANCE;
      const activeLine = window.innerHeight * ACTIVE_SECTION_RATIO;
      let current = TUTORIAL_SECTIONS[0].id;
      for (const section of TUTORIAL_SECTIONS) {
        const element = document.getElementById(section.id);
        if (element && element.getBoundingClientRect().top <= activeLine) {
          current = section.id;
        }
      }
      setActiveId(isAtBottom ? TUTORIAL_SECTIONS[TUTORIAL_SECTIONS.length - 1].id : current);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return activeId;
}

function TutorialSectionView({ section, number }: { section: TutorialSection; number: number }) {
  const headingId = `${section.id}-title`;
  return (
    <section id={section.id} className="resources__section" aria-labelledby={headingId}>
      <div className="resources__section-head">
        <div>
          <h2 id={headingId} className="resources__section-title">
            <span className="resources__section-number" aria-hidden="true">
              {String(number).padStart(2, '0')}
            </span>
            {section.title}
          </h2>
          <p className="resources__section-summary">{section.summary}</p>
        </div>
        {section.link && (
          <Link className="resources__section-link" to={section.link.href}>
            {section.link.label} →
          </Link>
        )}
      </div>

      <ol className="resources__steps">
        {section.steps.map((step, index) => (
          <TutorialStepView key={step.title} step={step} number={index + 1} />
        ))}
      </ol>
    </section>
  );
}

function TutorialStepView({ step, number }: { step: TutorialStep; number: number }) {
  return (
    <li className="resources__step">
      {/* 點圖片在新分頁開原尺寸，方便看清楚細節 */}
      <a
        className="resources__shot"
        href={step.image}
        target="_blank"
        rel="noreferrer"
        title="在新分頁開啟原尺寸截圖"
      >
        <img
          src={step.image}
          alt={step.imageAlt}
          width={SCREENSHOT_WIDTH}
          height={SCREENSHOT_HEIGHT}
          loading="lazy"
          decoding="async"
        />
        {/* 特殊功能按鈕的框線標示；按鈕名稱已寫在說明文字裡，讀螢幕軟體不用重複唸 */}
        {step.highlights?.map((highlight) => (
          <span
            key={highlight.label}
            className="resources__mark"
            aria-hidden="true"
            data-label-side={highlight.labelSide ?? (highlight.y < 70 ? 'bottom' : 'top')}
            data-label-end={
              highlight.x + highlight.width / 2 > SCREENSHOT_WIDTH * 0.6 ? '' : undefined
            }
            style={{
              left: `${(highlight.x / SCREENSHOT_WIDTH) * 100}%`,
              top: `${(highlight.y / SCREENSHOT_HEIGHT) * 100}%`,
              width: `${(highlight.width / SCREENSHOT_WIDTH) * 100}%`,
              height: `${(highlight.height / SCREENSHOT_HEIGHT) * 100}%`,
            }}
          >
            <span className="resources__mark-label">{highlight.label}</span>
          </span>
        ))}
      </a>
      <div className="resources__step-text">
        <p className="resources__step-label">STEP {number}</p>
        <h3 className="resources__step-title">{step.title}</h3>
        {step.body.map((paragraph) => (
          <p key={paragraph} className="resources__step-body">
            {paragraph}
          </p>
        ))}
        {step.tips && (
          <ul className="resources__tips" aria-label="小提醒">
            {step.tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}
