import type { PageSide } from './usePageFlip';

/** 一面紙：底圖的左頁或右頁；要印內容時由 PageLeaf 把頁面快照放進 .page-face__notebook。 */
export default function PageFace({ side, className = '' }: { side: PageSide; className?: string }) {
  return (
    <div className={`page-face page-face--${side} ${className}`}>
      <div className="page-face__notebook" />
      <div className="page-face__shade" />
    </div>
  );
}
