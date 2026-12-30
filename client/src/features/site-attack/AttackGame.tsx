import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { isMotionReduced } from '../../data/motionPreference';
import { AttackEngine } from './attackEngine';
import { WEAPONS, weaponByKey, type WeaponId } from './attackRules';
import { AttackSound } from './attackSound';
import { WEAPON_IMAGES, loadWeaponImages } from './weaponImages';

/** 遊戲進行中 <html> 會有這個 class：網頁不捲動，閒置彩蛋也不會跳出來。 */
const ACTIVE_CLASS = 'is-attacking-site';

/** 「攻擊網站」的畫面：蓋滿整個視窗的透明畫布，下面是武器工具列。 */
export default function AttackGame({ onLeave }: { onLeave: () => void }) {
  const [weapon, setWeapon] = useState<WeaponId>('hammer');
  const [isSoundOn, setIsSoundOn] = useState(true);
  const hostRef = useRef<HTMLDivElement>(null);
  const damageRef = useRef<HTMLCanvasElement>(null);
  const effectsRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<AttackEngine>(null);
  const soundRef = useRef<AttackSound>(null);

  useEffect(() => {
    const page = document.getElementById('root');
    const sound = new AttackSound();
    const engine = new AttackEngine(
      damageRef.current!,
      effectsRef.current!,
      loadWeaponImages(),
      sound,
      isMotionReduced() ? null : page,
    );
    engineRef.current = engine;
    soundRef.current = sound;
    document.documentElement.classList.add(ACTIVE_CLASS);
    page?.toggleAttribute('inert', true); // 底下的網頁先不能點、不能用 Tab 走過去
    hostRef.current?.focus({ preventScroll: true });
    const onResize = () => engine.resize();
    const onBlur = () => engine.release(); // 按住時切到別的視窗，不會收到放開的事件
    window.addEventListener('resize', onResize);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('blur', onBlur);
      page?.toggleAttribute('inert', false);
      document.documentElement.classList.remove(ACTIVE_CLASS);
      engine.destroy();
      sound.close();
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setWeapon(weapon);
  }, [weapon]);
  useEffect(() => {
    soundRef.current?.setOn(isSoundOn);
  }, [isSoundOn]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const picked = weaponByKey(event.key);
      if (event.key === 'Escape') onLeave();
      else if (picked) setWeapon(picked.id);
      else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onLeave]);

  function onPointerDown(event: PointerEvent) {
    if (!event.isPrimary || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId); // 拖到工具列上也不會斷掉
    engineRef.current?.press({ x: event.clientX, y: event.clientY });
  }

  function onPointerUp(event: PointerEvent) {
    if (!event.isPrimary) return;
    engineRef.current?.release();
    if (event.pointerType === 'touch') engineRef.current?.hidePointer();
  }

  return (
    <div
      ref={hostRef}
      className="site-attack"
      role="dialog"
      aria-modal="true"
      aria-label="攻擊網站小遊戲"
      tabIndex={-1}
    >
      <canvas ref={damageRef} className="site-attack__canvas" aria-hidden="true" />
      <canvas
        ref={effectsRef}
        className="site-attack__canvas site-attack__canvas--input"
        aria-hidden="true"
        onPointerDown={onPointerDown}
        onPointerMove={(event) => {
          if (event.isPrimary) engineRef.current?.move({ x: event.clientX, y: event.clientY });
        }}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={() => engineRef.current?.hidePointer()}
        onContextMenu={(event) => event.preventDefault()}
      />
      <div className="site-attack__bar">
        <div className="site-attack__weapons" role="group" aria-label="選武器">
          {WEAPONS.map(({ id, label, hint }, index) => (
            <button
              key={id}
              type="button"
              className="site-attack__weapon"
              aria-pressed={weapon === id}
              title={`${label}：${hint}（按 ${index + 1}）`}
              onClick={() => setWeapon(id)}
            >
              <img src={WEAPON_IMAGES[id]} alt="" width="34" height="34" />
              {label}
            </button>
          ))}
        </div>
        <div className="site-attack__actions">
          <button
            type="button"
            className="site-attack__action"
            onClick={() => engineRef.current?.clear()}
          >
            修好網站
          </button>
          <button
            type="button"
            className="site-attack__action"
            aria-pressed={isSoundOn}
            onClick={() => setIsSoundOn((value) => !value)}
          >
            音效：{isSoundOn ? '開' : '關'}
          </button>
          <button
            type="button"
            className="site-attack__action site-attack__action--leave"
            title="離開（按 Esc），畫面會恢復原狀"
            onClick={onLeave}
          >
            離開
          </button>
        </div>
      </div>
    </div>
  );
}
