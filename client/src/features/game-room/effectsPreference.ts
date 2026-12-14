import { useCallback, useState } from 'react';

// 玩家自己的「特效」開關（dice-roller「Personal effects switch」）。
// 只存在這台瀏覽器，不會改到房間設定；GM 關掉房間特效時，所有人都不播。

const STORAGE_KEY = 'takoyaki:personal-effects';

/** 這位使用者實際要不要播特效：GM 看房間設定；玩家要房間和自己的開關都開。 */
export function resolveEffects(isRoomEnabled: boolean, isPersonalEnabled: boolean, isGm: boolean) {
  return isGm ? isRoomEnabled : isRoomEnabled && isPersonalEnabled;
}

function readPreference() {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function usePersonalEffects(): [boolean, (value: boolean) => void] {
  const [isEnabled, setIsEnabled] = useState(readPreference);
  const update = useCallback((value: boolean) => {
    setIsEnabled(value);
    try {
      localStorage.setItem(STORAGE_KEY, String(value));
    } catch {
      // localStorage 不能用時只在這次分頁內生效
    }
  }, []);
  return [isEnabled, update];
}
