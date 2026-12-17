import { useLocation } from 'react-router';
import CharactersPage from './CharactersPage';

/**
 * 每次進入「我的角色」都重新開始、重播翻開封面（#237）。
 * 已經在這一頁又點導覽列的「我的角色」時網址不變，但 location.key 會變，所以也算重新進入。
 */
export default function CharactersEntry() {
  const { key } = useLocation();
  return <CharactersPage key={key} />;
}
