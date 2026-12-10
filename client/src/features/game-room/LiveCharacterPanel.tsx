import { useEffect, useState } from 'react';
import { ALL_SKILLS, ATTRIBUTE_KEYS, deriveSheet, normalizeRuleData, type Character } from '@takoyaki/shared';
import { loadRoomCharacter, updateRoomStats } from '../../data/roomState';
import type { RoomStatPlayer } from '../../data/roomStatEdits';
import { CharacterPanel } from './GameRoomPanels';
import RoomStatEditor from './RoomStatEditor';

export default function LiveCharacterPanel({ code, userId, characterId, isGm, version, damage, onBeginEdit }: {
  code: string; userId: string; characterId: string | null; isGm: boolean; version: number;
  damage?: number;
  onBeginEdit?: () => void;
}) {
  const [character, setCharacter] = useState<Character | null>(null);
  const [error, setError] = useState(false);
  const [editing, setEditing] = useState<{ player: RoomStatPlayer; updatedAt: string } | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    if (!characterId) { setCharacter(null); return () => controller.abort(); }
    loadRoomCharacter(code, userId, controller.signal).then(setCharacter)
      .catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [code, userId, characterId, version]);
  if (!characterId) return <p>尚未選擇角色。</p>;
  if (error) return <p role="alert">無法讀取角色資料。</p>;
  if (!character) return <p role="status">讀取角色中…</p>;
  const data = normalizeRuleData(character.ruleData);
  const sheet = deriveSheet(data, character.occupation);
  const attributes = ATTRIBUTE_KEYS.map((key) => [key === 'LUCK' ? '幸運' : key, key === 'LUCK' ? data.status.luck : sheet.attributes[key].current] as const);
  const skills = ALL_SKILLS.map((skill) => [skill.name, sheet.skills[skill.id].final] as const);
  const weapons = data.weapons.map((weapon) => {
    const skill = ALL_SKILLS.find((item) => item.id === weapon.skillId);
    const value = sheet.skills[weapon.skillId];
    return { name: weapon.name, damage: weapon.damage, skill: skill?.name ?? weapon.skillId,
      levels: [value?.final ?? 0, value?.half ?? 0, value?.fifth ?? 0] as [number, number, number] };
  });
  const player = {
    id: character.id, name: character.name, occupation: character.occupation,
    hp: `${data.status.hp}/${sheet.maximums.hp}`,
    mp: `${data.status.mp}/${sheet.maximums.mp}`,
    san: `${data.status.san}/${sheet.maximums.san}`,
    attributes,
    skills,
    belongings: { weapons, items: data.belongings, specialItems: data.specialItems },
    background: [data.backstory.intro, data.backstory.story].filter(Boolean).join('\n'),
    notes: [data.record.scenariosPlayed, data.record.specialEvents].filter(Boolean).join('\n'),
  };
  return <>
    <CharacterPanel damage={damage} character={character} stats={player} onEdit={() => { onBeginEdit?.(); setEditing({ player, updatedAt: character.updatedAt }); }} />
    {editing && <RoomStatEditor player={editing.player} canEditAttributes={isGm} onClose={() => setEditing(null)}
      onSave={async (changes) => {
        if (Object.keys(changes).length) await updateRoomStats(code, userId, editing.updatedAt, changes);
        try { setCharacter(await loadRoomCharacter(code, userId)); }
        catch { setError(true); }
      }} />}
  </>;
}
