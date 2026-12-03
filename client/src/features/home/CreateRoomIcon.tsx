/** 「建立房間」按鈕的圖示：中心往外六條線，末端各一個圓點。顏色跟隨文字色 currentColor。 */
export default function CreateRoomIcon() {
  return (
    <svg className="home-hero__icon" viewBox="0 0 24.2 26" aria-hidden="true" focusable="false">
      <path
        d="M12.1 3V23M2.7 8L21.5 18M21.5 8L2.7 18"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.25"
      />
      <circle cx="12.1" cy="3" r="3" />
      <circle cx="12.1" cy="23" r="3" />
      <circle cx="2.7" cy="8" r="2.7" />
      <circle cx="21.5" cy="8" r="2.7" />
      <circle cx="2.7" cy="18" r="2.7" />
      <circle cx="21.5" cy="18" r="2.7" />
    </svg>
  );
}
