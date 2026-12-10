/** #150 的臨時連線測試事件；正式遊戲事件與版本遞增另行實作。 */
export interface RealtimePreviewEvent {
  type: 'preview.message';
  version: 0;
  payload: { senderId: string; text: string };
}
