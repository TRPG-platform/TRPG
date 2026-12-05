import { useId, useSyncExternalStore } from 'react';
import {
  isSystemMotionReduced,
  setReduceMotionSetting,
  useReduceMotionSetting,
} from '../../data/motionPreference';
import { setBackgroundMusicSetting, useBackgroundMusicSetting } from '../../data/musicPreference';

const SYSTEM_QUERY = '(prefers-reduced-motion: reduce)';

/** 系統的「減少動態效果」設定改了，畫面上的說明也跟著變。 */
function subscribeSystem(listener: () => void) {
  const query = window.matchMedia(SYSTEM_QUERY);
  query.addEventListener('change', listener);
  return () => query.removeEventListener('change', listener);
}

/** 偏好設定：背景音樂、減少動畫（都只套用在這台瀏覽器的遊戲外頁面）。 */
export default function PreferencesSection() {
  const headingId = useId();
  const descriptionId = useId();
  const musicDescriptionId = useId();
  const isMusicOn = useBackgroundMusicSetting();
  const isOn = useReduceMotionSetting();
  const isSystemOn = useSyncExternalStore(subscribeSystem, isSystemMotionReduced);

  return (
    <section className="account__card" aria-labelledby={headingId}>
      <h2 id={headingId}>偏好設定</h2>

      <label className="account__switch-row">
        <span>
          <span className="account__label">背景音樂</span>
          <span id={musicDescriptionId} className="account__hint account__hint--block">
            遊戲外的背景音樂，遊戲內另有控制。只套用在這台瀏覽器。
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          className="account__switch"
          checked={isMusicOn}
          aria-describedby={musicDescriptionId}
          onChange={(event) => setBackgroundMusicSetting(event.target.checked)}
        />
      </label>

      <label className="account__switch-row">
        <span>
          <span className="account__label">減少動畫</span>
          <span id={descriptionId} className="account__hint account__hint--block">
            {isSystemOn
              ? '你的系統已開啟「減少動態效果」，遊戲外的動畫已經省略。'
              : '省略翻頁、噴金幣等遊戲外的動畫，遊戲內另有開關。只套用在這台瀏覽器。'}
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          className="account__switch"
          checked={isOn}
          aria-describedby={descriptionId}
          onChange={(event) => setReduceMotionSetting(event.target.checked)}
        />
      </label>
    </section>
  );
}
