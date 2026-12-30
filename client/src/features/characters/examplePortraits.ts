import detective from './example-portraits/detective.webp';
import doctor from './example-portraits/doctor.webp';
import firefighter from './example-portraits/firefighter.webp';
import librarian from './example-portraits/librarian.webp';
import magician from './example-portraits/magician.webp';

// 範例角色的立繪，key 是 ExampleCharacter 的 id。
// 和 exampleCharacters.ts 分開，是因為 Node 測試載不進圖片。

export const EXAMPLE_PORTRAITS: Record<string, string> = {
  detective,
  doctor,
  firefighter,
  librarian,
  magician,
};
