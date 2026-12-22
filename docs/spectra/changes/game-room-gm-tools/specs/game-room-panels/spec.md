## Purpose

Game room panels arrange everything around the chat and dice areas during play: the scene area, the player's own character panel, the GM's player list with stat adjustment, the shared clue memo, and the GM's settings panel.

## ADDED Requirements

### Requirement: Role-based game room layout

The game room SHALL use the compact room header and place the scene area top-centre, the chat area below it, and the dice panel top-right for everyone. For a player, the left panel SHALL be their own character panel and the right column SHALL show the dice panel, the player list, and the memo. For the GM, the left panel SHALL be the player list followed by the game settings, and the right column SHALL show the dice panel and the asset library. The GM SHALL NOT have a memo.

#### Scenario: Player layout

- **WHEN** a player opens the game room
- **THEN** the left panel shows their own character and the right column shows 玩家列表 and 備忘錄

#### Scenario: GM layout

- **WHEN** the GM opens the game room
- **THEN** the left panel shows every player with portrait, PL badge, name, and occupation, followed by 使用規則 and the four switches
- **AND** the right column shows 素材庫 and no 備忘錄

### Requirement: Own character panel

A player's character panel SHALL show the character summary (portrait, name, occupation, HP current/max, MP current/max, SAN current/max) with HP, MP and SAN on one row, then 屬性 as a 3 × 3 grid that is always shown, then four tabs: 技能（N）, 持有物, 背景 and 經歷. 技能（N） SHALL be the selected tab when the panel first appears. The tab area SHALL fill the rest of the column and scroll inside itself, so long content never lengthens the page. The GM's view of a player's character SHALL use the same panel. HP and SAN SHALL update on screen within 2 seconds of any change by the GM or by a sanity check.

技能（N） SHALL list every skill of the rule module in the module's order with its final value, where N is the number of skills listed. Skills SHALL be grouped under the module's skill groups (社交, 移動, 戰鬥, 槍枝, 語言, 學問, 職業興趣, 調查), matched by skill id; a skill that matches no group SHALL go under 其他. Each group SHALL fold and unfold from its title and SHALL start unfolded; the title SHALL stay at the top while its skills scroll. Skills SHALL be shown in two columns with the value in a box beside the name; a long name SHALL wrap after ／ or before （ instead of being cut off. A search box above the groups SHALL show only skills whose name contains the typed text, and only the groups that still have skills. A custom-row skill (one with an item name to fill in, such as 其他語言) SHALL be listed as 名稱（item） when its item name is filled, as 名稱（未填） when it has points but no item name, and SHALL NOT be listed when it has neither; 母語 SHALL always be listed.

持有物 SHALL show the character's 裝備 tab in up to three foldable groups: 武器, 物品 (攜帶物品) and 特殊物品 (特殊／魔法物品). Each weapon SHALL show its name, its skill name and damage, and 命中 followed by the skill's normal value. When the damage contains +DB, the character's damage bonus from STR + SIZ SHALL be shown after it in parentheses, such as 1D3+DB(+1D4); damage without DB, or a damage bonus that cannot be looked up, SHALL be shown unchanged. The 攜帶物品 and 特殊／魔法物品 text SHALL be split into one entry per line, with spaces around each line removed and empty lines skipped. A group with no entries SHALL be hidden; when every group is empty, 持有物 SHALL show 目前沒有資料.

背景 SHALL show the character's story introduction and backstory. 經歷 SHALL show, from the character card's 玩家間人際關係 and 創傷與禁忌 pages, only the fields that are filled, each as a foldable group: 人際關係 (one entry per relation with character, player and relation), 跑過劇本, 冒險故事特殊事件, 創傷或傷疤, 恐懼與狂熱, 第三類接觸, 閱讀的古籍 and 已知法術及其使用方法; when nothing is filled, 經歷 SHALL show 目前沒有資料. Long text without spaces, such as a URL, SHALL wrap instead of being cut off.

#### Scenario: Long backstory

- **WHEN** a character's 背景 is 3,000 characters long and the player opens the 背景 tab
- **THEN** the backstory scrolls inside the tab area and the page does not get longer

#### Scenario: Skills grouped and searched

- **WHEN** the player types 駕駛 in the skill search box
- **THEN** only the 移動 group is shown, with 自動車駕駛 and any filled 特殊駕駛 rows

#### Scenario: Custom skill rows

- **WHEN** the character filled 其他語言 with 英文, put 20 points in an unnamed ＊特殊學問, and left the other custom rows empty
- **THEN** 技能 lists 其他語言（英文） and ＊特殊學問（未填）, lists 母語, and does not list the empty custom rows

#### Scenario: Belongings listed one per line

- **WHEN** the character's 攜帶物品 reads 懷錶, 樂譜夾、鋼筆、手帕, an empty line, and 旅館鑰匙 302 號房 on separate lines, and the character has the weapon 自動手槍 (damage 1D8, skill 手槍 40)
- **THEN** 持有物 shows 武器 with 自動手槍, 手槍 · 傷害 1D8 and 命中 40, and 物品 with three entries 懷錶 / 樂譜夾、鋼筆、手帕 / 旅館鑰匙 302 號房; 特殊物品 is not shown

#### Scenario: Damage bonus filled in

- **WHEN** a character with STR 70 and SIZ 65 has the weapon 鬥毆 with damage 1D3+DB
- **THEN** 持有物 shows 傷害 1D3+DB(+1D4)

#### Scenario: No belongings

- **WHEN** the character has no weapons and both item fields are empty
- **THEN** 持有物 shows 目前沒有資料

#### Scenario: Only filled history shown

- **WHEN** the character filled 跑過劇本 and 恐懼與狂熱 only
- **THEN** 經歷 shows the groups 跑過劇本 and 恐懼與狂熱 and nothing else

#### Scenario: Live SAN update

- **WHEN** a sanity check lowers the player's SAN from 70 to 66
- **THEN** the panel shows SAN 66/73 without reloading

### Requirement: GM adjusts player stats

In the game room, the character owner and the GM may edit the character's current HP, MP, SAN, luck, and displayed attributes. Saving updates the character panel and the GM's player list. Cancelling discards the draft. The lobby's read-only preview may not edit any character.

The GM SHALL open any player's full character sheet from the player list and adjust current HP, MP, SAN, and LUCK with − and + buttons or by typing a value. The server SHALL clamp values to the limits from percentile-rules, save them to the character, and broadcast the change. Players SHALL NOT change another character's values.

#### Scenario: Clamped adjustment

- **WHEN** the GM types HP 15 for a character whose HP max is 11
- **THEN** the stored and displayed HP is 11

### Requirement: Personal room memo

Each player has an editable 備忘錄 for the room; the GM has none. Shared clues are published separately in the 線索 chat tab.

The 備忘錄 panel SHALL show a preview of the note and a pencil button on its header. The pencil SHALL open a dialog that starts in editing, with the note in a text box and 取消 and 儲存 below it; the dialog header SHALL have only a close button. 儲存 SHALL save the note and close the dialog; 取消, the close button and Esc SHALL close it without saving. When the dialog closes, focus SHALL return to the pencil button.

#### Scenario: Edit the memo from the panel

- **WHEN** a player clicks the pencil on 備忘錄, types a note and clicks 儲存
- **THEN** the dialog closes and the panel preview shows the new note

#### Scenario: Players take separate notes

- **WHEN** two players save different notes and reopen the same room
- **THEN** each sees only their own note

### Requirement: In-game settings panel

The GM sees the read-only rule system and four lobby-style switches: 禁止 PL 使用既有角色 (locked at game start), 特效 (toggleable; effect behavior pending), GM–player whispers and player–player whispers. The two whisper permissions start with the lobby values and change independently during play. Only participants see their conversation in the room UI. Turning off a channel disables sending and replying while its history remains readable.

#### Scenario: Toggle whispers during play

- **WHEN** the GM turns off 開放密語頻道（玩家→玩家） during play
- **THEN** players can no longer pick other players as whisper recipients

### Requirement: GM player menu

In the GM's player list, clicking a player SHALL open a menu with 查看角色卡, 要求技能檢定, and 理智檢定. 查看角色卡 SHALL open that character's full sheet with stat adjustment. 要求技能檢定 and 理智檢定 SHALL start the flows defined in dice-and-checks for that player.

#### Scenario: Open the GM player menu

- **WHEN** the GM clicks 斯卓貝瑞 in the player list
- **THEN** a menu shows 查看角色卡, 要求技能檢定, and 理智檢定

### Requirement: View other players' summary

In a player's player list, clicking another player SHALL show only that character's read-only summary: portrait, name, occupation, HP current/max, SAN current/max, and the start of the profile text. Attributes, skills, and backstory SHALL NOT be shown or sent to the player's browser.

#### Scenario: Player views another character

- **WHEN** player 波太透 clicks 斯卓貝瑞 in the player list
- **THEN** 波太透 sees 斯卓貝瑞's summary, and the data received contains no skills or backstory


