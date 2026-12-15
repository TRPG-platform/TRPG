import { OCCUPATIONS } from '@takoyaki/shared';
import { useRef, useState } from 'react';
import type { Draft, UpdateDraft } from './draft';
import { NumberInput, PageHeading, TextArea, TextField } from './fields';
import { findOpaqueBounds, type Bounds } from './portraitBounds';

// 身分分頁：立繪、姓名、玩家、檔案編號、建檔日期，以及基本資料。

const MAX_PORTRAIT_SIDE = 480;
const MAX_PORTRAIT_BYTES = 3 * 1024 * 1024;
const PORTRAIT_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PORTRAIT_TYPE_ERROR = '肖像只接受 JPG、PNG、WebP';

/** 把圖片的指定範圍畫到新的 canvas，最長邊超過 480px 就等比縮小。 */
function drawScaled(image: HTMLImageElement, area: Bounds) {
  const scale = Math.min(1, MAX_PORTRAIT_SIDE / Math.max(area.width, area.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(area.width * scale));
  canvas.height = Math.max(1, Math.round(area.height * scale));
  const context = canvas.getContext('2d');
  context?.drawImage(
    image, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height,
  );
  return { canvas, context, scale };
}

/** 切掉四周的透明空白。先在縮小的圖上找範圍，再換算回原圖，大圖才不會太慢。 */
function trimTransparent(image: HTMLImageElement, whole: Bounds): Bounds {
  const { canvas, context, scale } = drawScaled(image, whole);
  if (!context) return whole;
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const found = findOpaqueBounds(data, canvas.width, canvas.height);
  if (!found) return whole;
  // 往外取整，人物邊緣才不會被切到
  const x = Math.floor(found.x / scale);
  const y = Math.floor(found.y / scale);
  const right = Math.min(whole.width, Math.ceil((found.x + found.width) / scale));
  const bottom = Math.min(whole.height, Math.ceil((found.y + found.height) / scale));
  return { x, y, width: right - x, height: bottom - y };
}

/**
 * 把圖片縮到最長邊 480px 再轉成 data URL 當預覽；存檔時才由 saveCharacter 上傳。
 * PNG、WebP 先切掉四周的透明空白，再轉成 PNG 保留透明背景；JPG 沒有透明，照舊轉成 JPEG。
 * 不轉成 WebP，因為 Safari 的 canvas 不支援。
 */
function readPortrait(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const whole = { x: 0, y: 0, width: image.width, height: image.height };
      const isJpeg = file.type === 'image/jpeg';
      const { canvas } = drawScaled(image, isJpeg ? whole : trimTransparent(image, whole));
      URL.revokeObjectURL(image.src);
      resolve(isJpeg ? canvas.toDataURL('image/jpeg', 0.82) : canvas.toDataURL('image/png'));
    };
    image.onerror = () => {
      URL.revokeObjectURL(image.src);
      reject(new Error(PORTRAIT_TYPE_ERROR));
    };
    image.src = URL.createObjectURL(file);
  });
}

/** 標籤輸入：編輯時保留原文字（才打得出結尾的逗號），存成去空白的陣列。 */
function TagsField({ tags, onChange }: { tags: string[]; onChange: (tags: string[]) => void }) {
  const [text, setText] = useState('');
  const [editing, setEditing] = useState(false);

  return (
    <label className="field">
      標籤（以逗號分隔，卡片上顯示前 3 個）
      <input
        className="field__input"
        value={editing ? text : tags.join('，')}
        placeholder="例：1920s，霧港，鋼琴"
        onFocus={() => {
          setText(tags.join('，'));
          setEditing(true);
        }}
        onBlur={() => setEditing(false)}
        onChange={(event) => {
          setText(event.target.value);
          onChange(
            event.target.value
              .split(/[,，、]/)
              .map((tag) => tag.trim())
              .filter(Boolean),
          );
        }}
      />
    </label>
  );
}

export default function IdentityTab({ draft, update }: { draft: Draft; update: UpdateDraft }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [portraitError, setPortraitError] = useState('');
  const identity = draft.data.identity;
  const setIdentity = <K extends keyof typeof identity>(key: K, value: (typeof identity)[K]) =>
    update((d) => {
      d.data.identity[key] = value;
    });

  return (
    <>
      <div className="sheet__page">
        <PageHeading eyebrow="INVESTIGATOR FILE" title="調查員檔案" />
        <button
          type="button"
          className="portrait"
          aria-label="上傳人物肖像"
          aria-describedby="portrait-hint"
          onClick={() => fileInput.current?.click()}
        >
          <span className="portrait__photo">
            {draft.portraitUrl ? <img src={draft.portraitUrl} alt="" /> : '點此上傳肖像'}
          </span>
          <span className="portrait__caption" role="status">
            {portraitError || '人物肖像'}
          </span>
        </button>
        <p id="portrait-hint" className="portrait__hint">
          建議使用去背的半身圖（PNG 或 WebP），透明背景會保留
        </p>
        <input
          ref={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          hidden
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (!file) return;
            if (!PORTRAIT_TYPES.includes(file.type)) {
              setPortraitError(PORTRAIT_TYPE_ERROR);
              return;
            }
            if (file.size > MAX_PORTRAIT_BYTES) {
              setPortraitError('肖像檔案不能超過 3 MB');
              return;
            }
            try {
              const url = await readPortrait(file);
              setPortraitError('');
              update((d) => {
                d.portraitUrl = url;
              });
            } catch {
              setPortraitError(PORTRAIT_TYPE_ERROR);
            }
          }}
        />

        <div className="id-card">
          <div className="id-card__head">
            <span>SUBJECT · 調查對象</span>
            <label>
              FILE No.{' '}
              <input
                className="id-card__number"
                value={identity.fileNumber}
                placeholder="000"
                aria-label="檔案編號"
                onChange={(event) => setIdentity('fileNumber', event.target.value)}
              />
            </label>
          </div>
          <label className="id-card__line id-card__line--big">
            <span>
              姓名<em>(NAME)</em>
            </span>
            <input
              value={draft.name}
              aria-label="調查員姓名"
              onChange={(event) =>
                update((d) => {
                  d.name = event.target.value;
                })
              }
            />
          </label>
          <label className="id-card__line">
            <span>
              玩家<em>(PLAYER)</em>
            </span>
            <input
              value={identity.playerName}
              aria-label="玩家姓名"
              onChange={(event) => setIdentity('playerName', event.target.value)}
            />
          </label>
          <div className="id-card__foot">
            <label>
              建檔日期{' '}
              <input
                value={identity.createdDate}
                placeholder="1925.10.07"
                aria-label="建檔日期"
                onChange={(event) => setIdentity('createdDate', event.target.value)}
              />
            </label>
            <span className="id-card__seal">已建檔</span>
          </div>
        </div>
      </div>

      <div className="sheet__page">
        <PageHeading eyebrow="BASIC DATA" title="基本資料" />
        <div className="stack">
          <div className="grid-2">
            <TextField
              label="職業"
              value={draft.occupation}
              list="characters-occupations"
              placeholder="從清單選或自行輸入"
              onChange={(value) =>
                update((d) => {
                  d.occupation = value;
                })
              }
            />
            <TextField
              label="職業補充"
              value={identity.occupationDetail}
              placeholder="例：鋼琴師"
              onChange={(value) => setIdentity('occupationDetail', value)}
            />
          </div>
          <datalist id="characters-occupations">
            {OCCUPATIONS.map((occupation) => (
              <option key={occupation.name} value={occupation.name} />
            ))}
          </datalist>
          <div className="grid-2">
            <TextField
              label="學歷"
              value={identity.education}
              onChange={(value) => setIdentity('education', value)}
            />
            <TextField
              label="背景年代"
              value={identity.era}
              placeholder="1920s / 現代"
              onChange={(value) => setIdentity('era', value)}
            />
          </div>
          <div className="grid-3">
            <TextField
              label="性別"
              value={identity.gender}
              onChange={(value) => setIdentity('gender', value)}
            />
            <label className="field">
              年齡
              <NumberInput
                className="field__input"
                value={identity.age}
                nullable
                onChange={(value) => setIdentity('age', value)}
              />
            </label>
            <label className="field">
              年齡調整
              <select
                className="field__input"
                value={identity.ageAdjustment}
                onChange={(event) =>
                  setIdentity('ageAdjustment', event.target.value === '有' ? '有' : '無')
                }
              >
                <option>無</option>
                <option>有</option>
              </select>
            </label>
          </div>
          <div className="grid-2">
            <TextField
              label="出生地"
              value={identity.birthplace}
              onChange={(value) => setIdentity('birthplace', value)}
            />
            <TextField
              label="居住地"
              value={identity.residence}
              onChange={(value) => setIdentity('residence', value)}
            />
          </div>
          <TextArea
            label="外表特徵簡述"
            rows={4}
            value={identity.appearance}
            onChange={(value) => setIdentity('appearance', value)}
          />
          <TagsField
            tags={draft.tags}
            onChange={(tags) =>
              update((d) => {
                d.tags = tags;
              })
            }
          />
        </div>
      </div>
    </>
  );
}
