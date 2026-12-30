## Purpose

The room lobby is where a GM opens a game and players gather before play: the GM creates the room and sets it up, players pick the character they will use and mark ready, everyone reads the GM's announcement, and the GM starts the game.

## ADDED Requirements

### Requirement: Create a room

A logged-in user SHALL be able to create a room by choosing one of their scripts, a maximum player count (1–8, default the script's maximum), and whether the room is public. Creating the room SHALL make the user its GM, generate a unique 6-character room code, set status to waiting, and open the room lobby.

#### Scenario: Create from a script

- **WHEN** the user chooses 夜行的圖書館, max players 5, public on
- **THEN** a waiting room with a new unique room code is created and its lobby opens with the user as GM

#### Scenario: No scripts yet

- **WHEN** a user with no scripts opens the create-room flow
- **THEN** the flow shows 你還沒有劇本 with a link to 建立新劇本

### Requirement: Room code and invite link

The lobby SHALL show 房號 with the room code and a copy button, and an invite-link button that copies the address /join/<roomCode>. Copying SHALL show 已複製 for 2 seconds.

#### Scenario: Copy invite link

- **WHEN** a member clicks the invite-link button in room A7F3K9
- **THEN** the clipboard contains the site address followed by /join/A7F3K9 and 已複製 appears

#### Scenario: Invite link is pasted into a chat app

- **WHEN** a member pastes the invite link into an app that shows link previews, such as Discord
- **THEN** the preview shows the site title, a one-sentence description and the takoyaki picture, the same for every room

### Requirement: Lobby overview

Every member SHALL see the script cover, title, rule label, play style (the script's type: 調查劇本, 冒險劇本 or 其他), synopsis, GM name, rule, player count as joined/max, expected duration (the script's estimated hours, for example 約 4–6 小時, hidden when the script has none), and tags on the left, and the member list with count (joined/max) in the middle. Each member row SHALL show avatar, GM or PL badge, display name, an online dot, and for players a 已準備 mark when ready. The bottom bar SHALL show 已準備 X / Y 位玩家 where Y counts players only.

#### Scenario: Ready count

- **WHEN** a room has a GM and 4 players, 3 of whom are ready
- **THEN** the member header shows 玩家（4/5） and the bottom bar shows 已準備 3 / 4 位玩家

### Requirement: Choose a character for this game

A player SHALL choose exactly one of their characters for this room from the 角色庫 tab, which lists their characters, and see the chosen one on the 我的角色 tab as the read-only summary with 已選擇該角色. 建立新角色 SHALL open the character editor and return to the lobby afterwards. When the GM setting 禁止PL使用既有角色 is on, the 角色庫 tab SHALL list only characters created after the player joined this room.

When the GM turns 禁止PL使用既有角色 on while a player has already chosen a character created before joining this room, the server SHALL clear that player's choice and ready state together with the setting. The player SHALL return to the state with no chosen character and SHALL see a dialog 本劇本禁止使用既有角色／請重新建立新角色。 with a single 確定 button that closes it. A chosen character created after joining SHALL stay chosen. Turning the setting off again SHALL NOT restore the cleared choice.

#### Scenario: Choose a character

- **WHEN** a player selects 斯卓貝瑞 in 角色庫
- **THEN** the 我的角色 tab shows 斯卓貝瑞's summary with 已選擇該角色, and other members see the player's row unchanged until they mark ready

#### Scenario: Existing characters disallowed

- **WHEN** 禁止PL使用既有角色 is on and the player's only characters were created last week
- **THEN** the 角色庫 tab is empty except for 建立新角色

#### Scenario: Existing character cancelled when the setting is turned on

- **WHEN** a player has chosen a character created last week and is ready, and the GM turns on 禁止PL使用既有角色
- **THEN** the player has no chosen character and is not ready, the player sees the dialog 本劇本禁止使用既有角色, and clicking 確定 closes it

#### Scenario: New character kept when the setting is turned on

- **WHEN** a player has chosen a character created in this lobby and the GM turns on 禁止PL使用既有角色
- **THEN** the character stays chosen, the ready state does not change, and no dialog is shown

### Requirement: Ready state

A player SHALL toggle between 玩家未準備 and ✓ 準備完成 with the bottom button. The button SHALL be disabled until the player has chosen a character. While a player is ready, the player SHALL NOT change the chosen character or create a new one: the 角色庫 entries and 建立新角色 SHALL be disabled with the hint 已準備，取消準備後才能更換角色, and the server SHALL reject the change with 409. The player SHALL cancel ready first. The ready state SHALL update on every member's screen through room-realtime.

#### Scenario: Ready requires a character

- **WHEN** a player with no chosen character views the bottom bar
- **THEN** the ready button is disabled

#### Scenario: Ready locks the character

- **WHEN** a ready player tries to choose a different character
- **THEN** the choice is disabled, the server rejects the request with 409, and the player stays ready with the same character

#### Scenario: Cancel ready to change character

- **WHEN** a ready player cancels ready and then chooses a different character
- **THEN** the new character is saved and the player is not ready

### Requirement: GM game settings

Only the GM SHALL see and change the 跑團設定 panel: rule system dropdown with the options CoC 7e, CoC 6e, CoC 5e and four switches — 禁止PL使用既有角色, 禁止PL上傳素材, 開放密語頻道（GM→指定玩家）, 開放密語頻道（玩家→玩家）. Changes SHALL be saved to the room's settings and broadcast to all members.

#### Scenario: Player cannot change settings

- **WHEN** a player sends a request to turn on 開放密語頻道（玩家→玩家）
- **THEN** the server rejects it and the setting is unchanged

### Requirement: GM announcement

The GM SHALL be able to write, edit, and clear one announcement for the room, up to 1000 characters, plus an optional 團務須知 link. Every member SHALL see it in the GM 公告欄. The 公告欄 SHALL show only the announcement text, without the GM's name or the time of the last edit. The announcement SHALL be available to the game room's GM公告 tab.

#### Scenario: Announcement update

- **WHEN** the GM edits the announcement at 11/12 18:32
- **THEN** every member's GM 公告欄 shows the new text within 2 seconds, without the GM's name or 11/12 18:32

### Requirement: Start the game

The GM's 開始跑團 button SHALL be enabled only when the room has at least one player and every player is ready. Starting SHALL set the room status to playing and move every connected member to the game room. 預覽房間 SHALL open the game room in a read-only preview for the GM without changing the status. 場景管理 SHALL open the same edit form as 編輯劇本, described below, with the 場景設定 tab already selected.

編輯劇本 SHALL open the edit form of the room's script directly at `/rooms/:roomCode/script`, separate from the 劇本與素材管理 editor at `/scripts/:scriptId/edit`. 編輯劇本 and 場景管理 SHALL be disabled until the room has a script. This lobby edit page SHALL hide the site navigation items and SHALL show only 取消 and 儲存 at the bottom right, without 刪除劇本, 儲存草稿, or 發布劇本. 儲存 SHALL validate and save the script without changing its status, then close the page and return to the room lobby. 取消 and the back button SHALL return to the room lobby without saving, asking for confirmation first when there are unsaved changes. Changes saved here edit the same script shown in 劇本與素材管理.

#### Scenario: Edit the room's script from the lobby

- **WHEN** the room has the script 白雪之下 and the GM clicks 編輯劇本
- **THEN** the edit form of 白雪之下 opens at `/rooms/:roomCode/script`, and the bottom right shows only 取消 and 儲存

#### Scenario: Manage the scenes of the room's script

- **WHEN** the room has the script 白雪之下 and the GM clicks 場景管理
- **THEN** the edit form of 白雪之下 opens with the 場景設定 tab selected, showing the scenes of that script

#### Scenario: No script chosen yet

- **WHEN** the GM is in a new lobby without a script
- **THEN** 編輯劇本 and 場景管理 are both disabled

#### Scenario: Save returns to the lobby

- **WHEN** the GM changes the synopsis on the lobby edit page and clicks 儲存
- **THEN** the script is saved with its status unchanged, and the page closes and returns to the room lobby

#### Scenario: Cancel with unsaved changes

- **WHEN** the GM changes the synopsis on the lobby edit page and clicks 取消
- **THEN** a confirmation asks whether to leave without saving; confirming returns to the room lobby and the script keeps its previous content

#### Scenario: Not everyone ready

- **WHEN** 2 of 3 players are ready
- **THEN** 開始跑團 is disabled and shows 等待所有玩家準備

#### Scenario: Start moves everyone

- **WHEN** all 3 players are ready and the GM clicks 開始跑團
- **THEN** the room status becomes playing and all connected members are taken to the game room

### Requirement: Leave the lobby

Clicking 離開房間 in a waiting room SHALL open a dialog offering every member 暫時離開 and 取消; the GM SHALL also be offered 解散房間, and a player SHALL also be offered 退出房間. 暫時離開 SHALL return the member to the home page while they stay a member with their character and ready state unchanged, so the room keeps appearing in their 近期開團. 退出房間 SHALL ask for a second confirmation, then remove the player from the members, freeing the seat. 解散房間 SHALL ask for a second confirmation, then end the room for everyone and return all members to the home page.

#### Scenario: Member leaves temporarily

- **WHEN** a player or the GM of a waiting room clicks 離開房間 and chooses 暫時離開
- **THEN** they are on the home page, still a member, and the room's 等待中 card in 近期開團 opens the lobby again

#### Scenario: Player leaves

- **WHEN** a player in a 4/5 room chooses 退出房間 and confirms
- **THEN** the member count becomes 3/5 for everyone

#### Scenario: GM disbands

- **WHEN** the GM chooses 解散房間 and confirms
- **THEN** the room status becomes ended and every member is returned to the home page with 房間已解散

### Requirement: Remove a player

In a waiting room, the GM's member list SHALL show a small ✕ at the top right of every player's row, and SHALL NOT show it on the GM's own row. Players SHALL NOT see it. Clicking it SHALL open a dialog 確定踢除「<name>」玩家？ with the buttons 確定 and 取消 in that order. Confirming SHALL remove the player from the members, free the seat, and release the character they chose. The removed player's page SHALL return to the home page with the message GM 已將你踢出房間. A removed player MAY join again with the room code. The server SHALL refuse the request from anyone but the GM, for the GM themself, and once the game has started.

#### Scenario: GM removes a player

- **WHEN** the GM of a waiting 4/5 room clicks ✕ on 波太透 and then 確定
- **THEN** the member count becomes 3/5 for everyone, and 波太透's page returns to the home page with GM 已將你踢出房間

#### Scenario: GM cancels

- **WHEN** the GM clicks ✕ on 波太透 and then 取消
- **THEN** the dialog closes and 波太透 stays in the room

#### Scenario: Player tries to remove someone

- **WHEN** a player sends the remove request for another member
- **THEN** the server refuses it and the member list is unchanged

### Requirement: Leave the game room

Clicking 返回首頁 in a playing room's game room SHALL open a dialog instead of leaving at once. Every member SHALL be offered 暫時離開 and 取消; the GM SHALL also be offered 結束劇本, and a player SHALL also be offered 退出跑團. 暫時離開 SHALL return the member to the home page while the room stays playing and the member stays a member, so the room keeps appearing in the member's 近期開團 and the original room code still opens the game room. 結束劇本 SHALL ask for a second confirmation (確定結束劇本？), then end the room for everyone exactly like 解散房間. 退出跑團 SHALL ask for a second confirmation (確定退出跑團？) that says the player cannot rejoin, then remove the player from the members while the room stays playing for everyone else. The character the player used SHALL no longer be in use by the room. Messages and dice rolls of a player who left SHALL stay and SHALL keep showing the player's display name. A speaker portrait of a player who left that is still on the scene SHALL show a silhouette with the player's display name, not 已刪除的使用者. Starting the game SHALL mark the room's script as in progress (進行中); ending a playing room SHALL mark the script as completed (已完成) unless another room using the same script is still playing.

#### Scenario: Player leaves temporarily

- **WHEN** a player in a playing room clicks 返回首頁 and chooses 暫時離開
- **THEN** the player is on the home page, the room is still playing, and its card in 近期開團 opens the game room again

#### Scenario: Player quits the game

- **WHEN** a player in a playing room clicks 返回首頁, chooses 退出跑團 and confirms
- **THEN** the player is on the home page, the room no longer appears in their 近期開團, their character can be edited or chosen in another room, and the other members see the player gone from the list while their earlier messages keep their name

#### Scenario: Portrait of a player who quit

- **WHEN** 波太透 speaks in 主要頻道, then chooses 退出跑團 and confirms, and nobody else has spoken in that scene since
- **THEN** the other members still see a portrait on the right, shown as a silhouette named 波太透

#### Scenario: A player who quit cannot rejoin

- **WHEN** a player who quit a playing room enters its room code
- **THEN** joining is refused with 跑團已經開始，無法加入

#### Scenario: GM ends the script

- **WHEN** the GM clicks 返回首頁, chooses 結束劇本 and confirms
- **THEN** the room status becomes ended, it disappears from every member's 近期開團, and the script shows 已完成 in the GM's script library

#### Scenario: Another room still plays the script

- **WHEN** the GM ends one of two playing rooms that use the same script
- **THEN** the script stays 進行中 until the other room ends


