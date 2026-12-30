import type { CSSProperties } from 'react';
import type { MyCharacter } from '../../data/characters';
import { PageHeading, Silhouette } from './fields';
import { SLOTS_PER_PAGE, SLOTS_PER_SPREAD, pageCount } from './roster';

// 調查員分頁（總覽）：照桌面「調查員檔案」原型的拍立得照片牆。
// 每頁 3 欄 × 2 列拍立得（上下置中），名字寫在照片下方的本子上，第一格是「新增」（character-sheet「My characters list」），
// 左頁標題線的右端上方有「使用範例角色」文字連結。
// 先擺左頁；超過 6 格時接著擺右頁；左右兩頁都滿了才翻到下一頁。
// 不滿 6 格的頁面用看不見的空位補滿，每一頁都從左上排起，位置和滿頁時一樣，不會擠到中間。
// 使用中的角色（character-sheet「Character in use」）在照片右上角斜貼灰色「使用中」緞帶。

const ADD_SLOT = 'add' as const;
type Slot = MyCharacter | typeof ADD_SLOT;

/** 每張拍立得的傾斜角度，依位置輪流套用。 */
const TILTS = [-2.2, 1.8, -1, 2.4, -1.6];

interface RosterTabProps {
  characters: MyCharacter[];
  selectedId: string | null;
  page: number;
  onPageChange: (page: number) => void;
  onPick: (id: string) => void;
  onCreate: () => void;
  /** 打開選範例角色的視窗。 */
  onUseExample: () => void;
}

export default function RosterTab({
  characters,
  selectedId,
  page,
  onPageChange,
  onPick,
  onCreate,
  onUseExample,
}: RosterTabProps) {
  const slots: Slot[] = [ADD_SLOT, ...characters];
  const total = pageCount(characters.length);
  const visible = slots.slice(page * SLOTS_PER_SPREAD, (page + 1) * SLOTS_PER_SPREAD);
  const left = visible.slice(0, SLOTS_PER_PAGE);
  const right = visible.slice(SLOTS_PER_PAGE);

  const renderSlot = (slot: Slot, index: number) =>
    slot === ADD_SLOT ? (
      <button
        key="add"
        type="button"
        className="polaroid polaroid--add"
        aria-label="新增調查員"
        onClick={onCreate}
      >
        <span className="polaroid__frame">
          <span className="polaroid__photo">＋</span>
        </span>
        <span className="polaroid__name">新增</span>
      </button>
    ) : (
      <button
        key={slot.id}
        type="button"
        className={`polaroid${slot.id === selectedId ? ' polaroid--selected' : ''}`}
        style={{ '--tilt': `${TILTS[index % TILTS.length]}deg` } as CSSProperties}
        aria-label={`開啟調查員 ${slot.name || '未命名調查員'}${slot.inUseRoomCode ? '（使用中）' : ''}`}
        onClick={() => onPick(slot.id)}
      >
        <span className="polaroid__frame">
          <span className="polaroid__photo">
            {slot.portraitUrl ? <img src={slot.portraitUrl} alt="" /> : <Silhouette />}
          </span>
          {slot.inUseRoomCode && (
            <span className="polaroid__ribbon" aria-hidden="true">
              <span>使用中</span>
            </span>
          )}
        </span>
        <span className="polaroid__name">{slot.name || '未命名'}</span>
      </button>
    );

  /** 補滿一頁 6 格的看不見空位。 */
  const renderEmptySlots = (count: number) =>
    Array.from({ length: SLOTS_PER_PAGE - count }, (_, index) => (
      <span key={`empty-${index}`} className="polaroid polaroid--empty" aria-hidden="true">
        <span className="polaroid__frame">
          <span className="polaroid__photo" />
        </span>
        <span className="polaroid__name">&nbsp;</span>
      </span>
    ));

  return (
    <>
      <div className="sheet__page sheet__page--roster">
        <div className="roster__heading">
          <PageHeading eyebrow="INVESTIGATOR" title="調查員" />
          <button type="button" className="roster__example" onClick={onUseExample}>
            使用範例角色
          </button>
        </div>
        <div className="roster">
          {left.map((slot, index) => renderSlot(slot, index))}
          {renderEmptySlots(left.length)}
        </div>
        {total > 1 && (
          <nav className="roster__nav" aria-label="翻頁">
            <button
              type="button"
              className="paper-button"
              disabled={page === 0}
              onClick={() => onPageChange(page - 1)}
            >
              ‹ 上一頁
            </button>
            <span>
              {page + 1} / {total}
            </span>
            <button
              type="button"
              className="paper-button"
              disabled={page >= total - 1}
              onClick={() => onPageChange(page + 1)}
            >
              下一頁 ›
            </button>
          </nav>
        )}
      </div>

      <div className={`sheet__page${right.length > 0 ? ' sheet__page--roster' : ''}`}>
        <PageHeading eyebrow="INVESTIGATOR" title="調查員" />
        {right.length > 0 && (
          <div className="roster">
            {right.map((slot, index) => renderSlot(slot, SLOTS_PER_PAGE + index))}
            {renderEmptySlots(right.length)}
          </div>
        )}
      </div>
    </>
  );
}
