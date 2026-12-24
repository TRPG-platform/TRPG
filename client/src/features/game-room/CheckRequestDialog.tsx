import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { GameRoomPreview } from '../../data';
import { rollPreviewDice } from '../dice/previewDice';
import type { DiceCheckRequest } from '../dice/DiceTool';
import { checkStorageKey } from './checkStorage';
type Player = GameRoomPreview['players'][number];

export default function CheckRequestDialog({
  player,
  room,
  onClose,
}: {
  player: Player;
  room: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [kind, setKind] = useState<DiceCheckRequest['kind']>('skill');
  const [skillIndex, setSkillIndex] = useState(0);
  const [successLoss, setSuccessLoss] = useState('0');
  const [failureLoss, setFailureLoss] = useState('1d6');
  const [error, setError] = useState('');

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  function send(event: FormEvent) {
    event.preventDefault();
    try {
      if (kind === 'sanity') {
        for (const loss of [successLoss, failureLoss]) {
          if (!/^\d+$/.test(loss.trim())) rollPreviewDice(loss);
        }
      }
      const skill = player.skills[skillIndex];
      const check: DiceCheckRequest = {
        kind,
        name: kind === 'skill' ? skill[0] : '理智',
        target: kind === 'skill' ? skill[1] : Number(player.san.split('/')[0]),
        successLoss,
        failureLoss,
      };
      localStorage.setItem(checkStorageKey(room, player.name), JSON.stringify(check));
      onClose();
    } catch (exception) {
      setError((exception as Error).message);
    }
  }

  return (
    <dialog
      ref={dialog}
      className="dice-check-dialog"
      aria-labelledby="dice-request-title"
      onClose={onClose}
    >
      <form className="dice-controls" onSubmit={send}>
        <h2 id="dice-request-title">要求檢定</h2>
        <p>對象：{player.name}</p>
        <label>
          檢定類型
          <select
            value={kind}
            onChange={(event) => setKind(event.target.value === 'skill' ? 'skill' : 'sanity')}
          >
            <option value="skill">技能檢定</option>
            <option value="sanity">理智檢定</option>
          </select>
        </label>
        {kind === 'skill' ? (
          <label>
            技能
            <select
              value={skillIndex}
              onChange={(event) => setSkillIndex(Number(event.target.value))}
            >
              {player.skills.map(([name, value], index) => (
                <option key={name} value={index}>
                  {name} {value}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <>
            <label>
              成功損失
              <input
                value={successLoss}
                onChange={(event) => setSuccessLoss(event.target.value)}
                required
              />
            </label>
            <label>
              失敗損失
              <input
                value={failureLoss}
                onChange={(event) => setFailureLoss(event.target.value)}
                required
              />
            </label>
          </>
        )}
        {error && (
          <p role="alert" className="dice-controls__error">
            {error}
          </p>
        )}
        <div className="dice-controls__actions">
          <button type="button" onClick={onClose}>
            取消
          </button>
          <button className="dice-figma__primary" type="submit">
            送出檢定
          </button>
        </div>
      </form>
    </dialog>
  );
}
