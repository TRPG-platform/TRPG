## MODIFIED Requirements

### Requirement: Leave the game room

Clicking 返回首頁 in a playing room's game room SHALL open a dialog instead of leaving at once. Every member SHALL be offered 暫時離開 and 取消; the GM SHALL also be offered 結束劇本, and a player SHALL also be offered 退出跑團. 暫時離開 SHALL return the member to the home page while the room stays playing and the member stays a member, so the room keeps appearing in the member's 近期開團 and the original room code still opens the game room. 結束劇本 SHALL ask for a second confirmation (確定結束劇本？), then end the room for everyone exactly like 解散房間 and take every member to the end page (/game-end), where the session log can be exported. 退出跑團 SHALL ask for a second confirmation (確定退出跑團？) that says the player cannot rejoin, then remove the player from the members while the room stays playing for everyone else. The character the player used SHALL no longer be in use by the room. Messages and dice rolls of a player who left SHALL stay and SHALL keep showing the player's display name. Starting the game SHALL mark the room's script as in progress (進行中); ending a playing room SHALL mark the script as completed (已完成) unless another room using the same script is still playing.

#### Scenario: Player leaves temporarily

- **WHEN** a player in a playing room clicks 返回首頁 and chooses 暫時離開
- **THEN** the player is on the home page, the room is still playing, and its card in 近期開團 opens the game room again

#### Scenario: Player quits the game

- **WHEN** a player in a playing room clicks 返回首頁, chooses 退出跑團 and confirms
- **THEN** the player is on the home page, the room no longer appears in their 近期開團, their character can be edited or chosen in another room, and the other members see the player gone from the list while their earlier messages keep their name

#### Scenario: A player who quit cannot rejoin

- **WHEN** a player who quit a playing room enters its room code
- **THEN** joining is refused with 跑團已經開始，無法加入

#### Scenario: GM ends the script

- **WHEN** the GM clicks 返回首頁, chooses 結束劇本 and confirms
- **THEN** every member is on the end page, the room status becomes ended, it disappears from every member's 近期開團, and the script shows 已完成 in the GM's script library

#### Scenario: Another room still plays the script

- **WHEN** the GM ends one of two playing rooms that use the same script
- **THEN** the script stays 進行中 until the other room ends
