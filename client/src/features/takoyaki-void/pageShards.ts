// 把「現在看到的頁面」複製成一片片碎片（只在測試網站分支，「伏魔御廚子」彩蛋用）。
// 只複製畫面，不動原本的頁面：打到一半的字、捲動位置都還在，彩蛋一結束就恢復。
import { VIDEO_HEIGHT, VIDEO_WIDTH } from './voidRules';
import { createShards, shardPose, type Shard } from './shrineTimeline';

const SVG = 'http://www.w3.org/2000/svg';
/** 會自己載入、發出聲音或執行的東西不複製；彩蛋自己也不複製 */
const SKIPPED = 'script, iframe, object, embed, audio, video, .takoyaki-void';

export interface PageShards {
  /** 複製頁面並切成碎片（還看不見） */
  build: () => void;
  /** 讓瀏覽器先畫好下一片 */
  paintNext: () => void;
  show: (time: number) => void;
  clear: () => void;
}

interface Snapshot {
  content: DocumentFragment;
  canvases: HTMLCanvasElement[];
  background: string;
}

/** 影片用 object-fit: cover 鋪滿視窗，碎片要用同一個比例才對得上 */
function coverScale() {
  const scale = Math.max(window.innerWidth / VIDEO_WIDTH, window.innerHeight / VIDEO_HEIGHT);
  return {
    scale,
    left: (window.innerWidth - VIDEO_WIDTH * scale) / 2,
    top: (window.innerHeight - VIDEO_HEIGHT * scale) / 2,
  };
}

/** 複製一份乾淨的頁面；cloneNode 不會帶的捲動位置、下拉選項、畫布內容另外記下來 */
function takeSnapshot(): Snapshot {
  const content = document.createDocumentFragment();
  const canvases: HTMLCanvasElement[] = [];
  for (const child of document.body.children) {
    if (child.matches(SKIPPED)) continue;
    const copy = child.cloneNode(true) as Element;
    const originals = [child, ...child.querySelectorAll('*')];
    const copies = [copy, ...copy.querySelectorAll('*')];
    originals.forEach((original, index) => {
      const target = copies[index];
      if (!target) return;
      if (original.scrollTop || original.scrollLeft) {
        target.setAttribute('data-shard-scroll', `${original.scrollLeft},${original.scrollTop}`);
      }
      if (original instanceof HTMLCanvasElement) {
        target.setAttribute('data-shard-canvas', String(canvases.push(original) - 1));
      }
      if (original instanceof HTMLSelectElement && target instanceof HTMLSelectElement) {
        [...target.options].forEach((option, position) => option.toggleAttribute('selected', position === original.selectedIndex));
      }
      if (original instanceof HTMLDialogElement && target instanceof HTMLElement && original.matches(':modal')) {
        // 用 showModal() 開的視窗會置中在最上層，複製品要自己擺
        Object.assign(target.style, { position: 'fixed', inset: '0', margin: 'auto', zIndex: '1000' });
      }
      // 同名的單選鈕會互相取消勾選，複製品不能跟原本的頁面同一組
      if (target instanceof HTMLInputElement) target.removeAttribute('name');
      target.removeAttribute('autofocus');
    });
    for (const skipped of copy.querySelectorAll(SKIPPED)) skipped.remove();
    content.append(copy);
  }
  return { content, canvases, background: getComputedStyle(document.body).background };
}

/** 放進頁面後才能還原捲動位置、畫布內容，並讓進場動畫直接停在最後 */
function restore(view: HTMLElement, canvases: HTMLCanvasElement[]) {
  for (const element of view.querySelectorAll('[data-shard-scroll]')) {
    const [left = 0, top = 0] = (element.getAttribute('data-shard-scroll') ?? '').split(',').map(Number);
    element.scrollLeft = left;
    element.scrollTop = top;
  }
  for (const element of view.querySelectorAll<HTMLCanvasElement>('canvas[data-shard-canvas]')) {
    const original = canvases[Number(element.dataset.shardCanvas)];
    if (original?.width && original.height) element.getContext('2d')?.drawImage(original, 0, 0);
  }
  for (const animation of view.getAnimations({ subtree: true })) {
    if (animation.effect?.getComputedTiming().endTime !== Infinity) animation.finish();
  }
}

export function createPageShards(container: HTMLElement): PageShards {
  const pieces: { shard: Shard; element: HTMLElement }[] = [];
  let painted = 0;

  const createPiece = (shard: Shard, { content, background }: Snapshot) => {
    const { scale, left, top } = coverScale();
    const points = shard.points.map(([x, y]) => [left + x * scale, top + y * scale] as const);
    const xs = points.map(([x]) => x);
    const ys = points.map(([, y]) => y);
    const box = { x: Math.min(...xs), y: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
    const shape = points.map(([x, y]) => `${x - box.x}px ${y - box.y}px`).join(',');

    const element = document.createElement('div');
    element.className = 'takoyaki-void__shard';
    Object.assign(element.style, {
      left: `${box.x}px`,
      top: `${box.y}px`,
      width: `${box.right - box.x}px`,
      height: `${box.bottom - box.y}px`,
      transformOrigin: `${left + shard.center[0] * scale - box.x}px ${top + shard.center[1] * scale - box.y}px`,
    });
    const clip = document.createElement('div');
    clip.className = 'takoyaki-void__shard-clip';
    clip.style.clipPath = `polygon(${shape})`;
    // 和視窗一樣大的框：頁面裡 position: fixed 的東西會以它為準
    const view = document.createElement('div');
    view.className = 'takoyaki-void__shard-view';
    Object.assign(view.style, { background, width: `${document.documentElement.clientWidth}px`, transform: `translate(${-box.x}px, ${-box.y}px)` });
    const page = document.createElement('div');
    page.style.marginTop = `${-window.scrollY}px`;
    page.append(content.cloneNode(true));
    view.append(page);
    const outline = document.createElementNS(SVG, 'svg');
    outline.setAttribute('class', 'takoyaki-void__shard-edge');
    const polygon = document.createElementNS(SVG, 'polygon');
    polygon.setAttribute('points', points.map(([x, y]) => `${x - box.x},${y - box.y}`).join(' '));
    outline.append(polygon);
    clip.append(view);
    element.append(clip, outline);
    pieces.push({ shard, element });
  };

  return {
    build() {
      const snapshot = takeSnapshot();
      // 只切看得到的範圍：影片鋪滿視窗時，上下或左右會有一部分在畫面外
      const { scale, left, top } = coverScale();
      const shards = createShards({
        left: -left / scale,
        top: -top / scale,
        right: (window.innerWidth - left) / scale,
        bottom: (window.innerHeight - top) / scale,
      });
      for (const shard of shards) createPiece(shard, snapshot);
      // 一次全部放進頁面：分批放的話，每放一片瀏覽器都要把前面的全部重算
      container.append(...pieces.map(({ element }) => element));
      restore(container, snapshot.canvases);
    },
    paintNext() {
      pieces[painted]?.element.classList.add('is-painted');
      painted += 1;
    },
    show(time) {
      const { scale } = coverScale();
      container.classList.add('is-cut');
      for (const { shard, element } of pieces) {
        const pose = shardPose(shard, time);
        element.hidden = !pose;
        if (pose) element.style.transform = `translate(${pose.x * scale}px, ${pose.y * scale}px) rotate(${pose.rotate}rad)`;
      }
    },
    clear() {
      container.classList.remove('is-cut');
      container.replaceChildren();
      pieces.length = 0;
      painted = 0;
    },
  };
}
