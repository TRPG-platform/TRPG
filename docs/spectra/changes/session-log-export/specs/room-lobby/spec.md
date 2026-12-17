## MODIFIED Requirements

### Requirement: Leave the game room

Clicking 返回首頁 in a playing room's game room SHALL open a dialog instead of leaving at once. Every member SHALL be offered 暫時離開 and 取消; the GM SHALL also be offered 結束劇本. 暫時離開 SHALL return the member to the home page while the room stays playing and the member stays a member, so the room keeps appearing in the member's 近期開團 and the original room code still opens the game room. 結束劇本 SHALL ask for a second confirmation (確定結束劇本？), then end the room for everyone exactly like 解散房間. The second confirmation SHALL also remind the GM that the room cannot be opened from the home page afterwards and offer 匯出團錄, which opens the session-log-export dialog; closing that dialog SHALL return to the confirmation without ending the room. Starting the game SHALL mark the room's script as in progress (進行中); ending a playing room SHALL mark the script as completed (已完成) unless another room using the same script is still playing.

#### Scenario: Player leaves temporarily

- **WHEN** a player in a playing room clicks 返回首頁 and chooses 暫時離開
- **THEN** the player is on the home page, the room is still playing, and its card in 近期開團 opens the game room again

#### Scenario: GM ends the script

- **WHEN** the GM clicks 返回首頁, chooses 結束劇本 and confirms
- **THEN** the room status becomes ended, it disappears from every member's 近期開團, and the script shows 已完成 in the GM's script library

#### Scenario: Another room still plays the script

- **WHEN** the GM ends one of two playing rooms that use the same script
- **THEN** the script stays 進行中 until the other room ends

#### Scenario: GM exports before ending

- **WHEN** the GM chooses 結束劇本, clicks 匯出團錄 in the confirmation, and downloads the log
- **THEN** the confirmation is shown again, the room is still playing, and it ends only after the GM clicks 確定結束
