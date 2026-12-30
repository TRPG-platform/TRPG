import { useCallback, useRef, useState } from 'react';
import InfoDialog from '../../components/InfoDialog';
import {
  createCharacter,
  PortraitUploadError,
  readImageAsDataUrl,
  type MyCharacter,
} from '../../data/characters';
import {
  EXAMPLE_CHARACTERS,
  exampleChanges,
  topSkills,
  type ExampleCharacter,
} from './exampleCharacters';
import { EXAMPLE_PORTRAITS } from './examplePortraits';
import './ExampleCharacterDialog.css';

// 「使用範例角色」視窗：選一張填好的角色，複製到自己的角色庫。
// 「我的角色」和玩家大廳共用。

const PORTRAIT_WARNING = '角色已加入，但立繪沒有存成功，可以之後在角色卡上傳。';

/** 建立範例角色。立繪讀不到或上傳失敗時，角色照樣保留，另外回傳提醒。 */
async function createExample(
  example: ExampleCharacter,
): Promise<{ character: MyCharacter; warning?: string }> {
  const changes = exampleChanges(example);
  const portraitUrl = await readImageAsDataUrl(EXAMPLE_PORTRAITS[example.id] ?? '').catch(
    () => null,
  );
  try {
    const character = await createCharacter({ ...changes, portraitUrl });
    return portraitUrl ? { character } : { character, warning: PORTRAIT_WARNING };
  } catch (error) {
    if (error instanceof PortraitUploadError) {
      return { character: error.saved, warning: PORTRAIT_WARNING };
    }
    throw error;
  }
}

interface ExampleCharacterDialogProps {
  /** 補充說明，接在開頭那句後面。 */
  note?: string;
  /** 角色已經存好，傳回新角色；立繪沒存成功時附上提醒。由呼叫端關閉視窗。 */
  onCreated: (character: MyCharacter, warning?: string) => void;
  onClose: () => void;
}

export default function ExampleCharacterDialog({
  note,
  onCreated,
  onClose,
}: ExampleCharacterDialogProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState('');
  // 連按兩下時，第二下可能早於畫面更新，用 ref 擋才不會建立兩張
  const isAddingRef = useRef(false);

  // 建立中不能關閉，否則角色建好了使用者卻不知道
  const close = useCallback(() => {
    if (!isAddingRef.current) onClose();
  }, [onClose]);

  async function add() {
    const example = EXAMPLE_CHARACTERS.find((item) => item.id === selectedId);
    if (!example || isAddingRef.current) return;
    isAddingRef.current = true;
    setIsAdding(true);
    setError('');
    try {
      const { character, warning } = await createExample(example);
      isAddingRef.current = false;
      onCreated(character, warning);
    } catch (reason) {
      isAddingRef.current = false;
      setIsAdding(false);
      setError(reason instanceof Error ? reason.message : '加入失敗，請再試一次。');
    }
  }

  return (
    <InfoDialog
      title="使用範例角色"
      onClose={close}
      actions={
        <>
          {error && (
            <p className="example-characters__error" role="alert">
              ⚠ {error}
            </p>
          )}
          <button type="button" className="info-dialog__button" disabled={isAdding} onClick={close}>
            取消
          </button>
          <button
            type="button"
            className="info-dialog__button info-dialog__button--primary"
            disabled={!selectedId || isAdding}
            onClick={() => void add()}
          >
            {isAdding ? '加入中…' : '加入角色庫'}
          </button>
        </>
      }
    >
      <p className="example-characters__intro">
        選一張填好的角色就能開始玩，加入後可以自由修改。{note}
      </p>
      <fieldset className="example-characters" disabled={isAdding}>
        <legend className="example-characters__legend">選擇範例角色</legend>
        {EXAMPLE_CHARACTERS.map((example) => (
          <label key={example.id} className="example-characters__item">
            <input
              type="radio"
              name="example-character"
              value={example.id}
              checked={example.id === selectedId}
              onChange={() => setSelectedId(example.id)}
            />
            <img
              className="example-characters__portrait"
              src={EXAMPLE_PORTRAITS[example.id]}
              alt=""
              width={72}
              height={96}
            />
            <span className="example-characters__text">
              <span className="example-characters__heading">
                <strong>{example.name}</strong>
                <span>{example.occupationDetail ?? example.occupation}</span>
                <span className="example-characters__role">{example.role}</span>
              </span>
              <span className="example-characters__skills">{topSkills(example).join('、')}</span>
              <span className="example-characters__how">{example.howToPlay}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </InfoDialog>
  );
}
