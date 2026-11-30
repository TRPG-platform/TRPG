// 建立新角色筆記本旁的骰子尺寸與位置（NotebookDice 與 CreateCharacterNotebook 共用）。

/**
 * 共用骰子圖 dice/dice-launcher.png 的尺寸與四邊透明的寬度（px）。
 * 換圖時要更新這裡；對齊都以「看得到的骰子」為準。
 */
export const DICE_IMAGE = { width: 1478, height: 1064, left: 161, right: 104, top: 69, bottom: 59 };

/** 骰子按鈕寬度（px）。看得到的骰子約 101px 寬，和改版前一樣大。 */
export const DICE_WIDTH = 123;
/** 骰子（看得到的部分）和筆記本皮面的距離（px）。 */
export const DICE_GAP = 10;

/** 筆記本舞台（1929 × 1054，含右側分頁）上的幾個位置。 */
export const NOTEBOOK = {
  /** 皮面右緣。右緣到外框（1929）之間、分頁下方是空的，骰子可以塞進去。 */
  right: 1850,
  /** 皮面下緣，骰子下緣對齊這裡。 */
  bottom: 1024,
  /** 中間的金屬環（左右兩頁的分界），擲骰動畫水平置中在這裡。 */
  spineX: 954,
  /** 看得到的筆記本垂直中心，擲骰動畫垂直置中在這裡。 */
  centerY: 520,
};

const visibleDiceWidth =
  (DICE_WIDTH * (DICE_IMAGE.width - DICE_IMAGE.left - DICE_IMAGE.right)) / DICE_IMAGE.width;

/**
 * 筆記本旁邊要留給骰子的空間，CreateCharacterNotebook 算縮放比例時會用到。
 * - tuck：皮面右緣到外框右緣之間、分頁下方的空位，骰子可以塞進去（舞台 px）
 * - extra：骰子從皮面右緣往右需要的寬度（螢幕 px，不隨筆記本縮放）
 */
export const DICE_SIDE = {
  tuck: 1929 - NOTEBOOK.right,
  extra: DICE_GAP + visibleDiceWidth,
};
