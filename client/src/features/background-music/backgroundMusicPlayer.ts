// 遊戲外頁面的背景音樂播放器（#105 帳號設定「背景音樂」開關）。
//
// 整個網站只有一個 <audio>，切換頁面時不會重新開始；進遊戲畫面時淡出暫停，離開時從原本的位置淡入。
// 瀏覽器不允許沒有互動就自動播放：被擋下時，等使用者第一次點擊或按鍵再開始。
//
// 曲目：Fabulous Slow Mysterious Piano（Cinematic, Ambient, Soundtrack），作者 Ashot_Danielyan，
// 來源 https://pixabay.com/music/modern-classical-fabulous-slow-mysterious-piano-cinematic-ambient-soundtrack-231622/
// 依 Pixabay Content License 使用（免費、不需署名）。

const MUSIC_SRC = '/audio/background-music.mp3';
const FADE_MS = 800;

let audio: HTMLAudioElement | null = null;
let shouldPlay = false;
/** 播放時的音量（0–1），由帳號設定的音量滑桿決定。 */
let targetVolume = 0.3;
let isWaitingForGesture = false;
let fadeTimer: number | undefined;

function getAudio(): HTMLAudioElement {
  if (!audio) {
    audio = new Audio(MUSIC_SRC);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0;
  }
  return audio;
}

/** 音量在 FADE_MS 內漸變到 target；淡出到 0 後暫停。 */
function fadeTo(target: number) {
  const player = getAudio();
  window.clearInterval(fadeTimer);
  const start = player.volume;
  const startedAt = performance.now();
  fadeTimer = window.setInterval(() => {
    const progress = Math.min(1, (performance.now() - startedAt) / FADE_MS);
    player.volume = start + (target - start) * progress;
    if (progress < 1) return;
    window.clearInterval(fadeTimer);
    if (target === 0) player.pause();
  }, 50);
}

function retryOnGesture() {
  if (isWaitingForGesture) return;
  isWaitingForGesture = true;
  const retry = () => {
    isWaitingForGesture = false;
    document.removeEventListener('pointerdown', retry, true);
    document.removeEventListener('keydown', retry, true);
    if (shouldPlay) start();
  };
  document.addEventListener('pointerdown', retry, true);
  document.addEventListener('keydown', retry, true);
}

function start() {
  // 音量 0 時不播，調高音量時再開始
  if (targetVolume === 0) return;
  const player = getAudio();
  player
    .play()
    .then(() => {
      if (shouldPlay) fadeTo(targetVolume);
    })
    .catch((error: unknown) => {
      // NotAllowedError：還沒有互動，等第一次點擊或按鍵；其他錯誤（例如檔案不存在）就不播
      if (error instanceof DOMException && error.name === 'NotAllowedError') retryOnGesture();
    });
}

/** 依目前狀態決定播放或停止；同樣的狀態重複呼叫不會有影響。 */
export function setBackgroundMusicPlaying(value: boolean) {
  if (value === shouldPlay) return;
  shouldPlay = value;
  if (value) start();
  else if (audio && !audio.paused) fadeTo(0);
}

/** 設定播放音量（0–1）。播放中直接套用、不淡入淡出，拖動滑桿時馬上聽得到差別。 */
export function setPlayerVolume(value: number) {
  targetVolume = value;
  if (!shouldPlay) return;
  if (!audio || audio.paused) {
    start();
  } else if (value === 0) {
    fadeTo(0);
  } else {
    window.clearInterval(fadeTimer);
    audio.volume = value;
  }
}
