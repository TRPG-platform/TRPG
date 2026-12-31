## Purpose

Room chat is the text channel where a game is played: the GM narrates, players speak and act, and members whisper privately. Messages are delivered live to the right members, can be edited or deleted, and are stored so the history survives reloads.

## ADDED Requirements

In the local game room, the GM may speak as a room NPC in 主要. Choosing a portrait opens 主要 and focuses the composer. Selecting GM or another NPC changes future messages only. 線索 is a separate room feed: the GM publishes as GM and players can read it.

### Requirement: Chat tabs

The game room chat area SHALL have three tabs: 主要頻道, Dice, and GM公告. 主要頻道 SHALL show public messages and whispers the viewer may see, oldest at the top. Dice SHALL show only dice result messages. GM公告 SHALL show the room's GM announcement. A tab that receives a new item while not selected SHALL show an unread dot until selected.

#### Scenario: Unread dot

- **WHEN** a dice result arrives while the viewer is on 主要頻道
- **THEN** the Dice tab shows an unread dot that disappears when the viewer opens Dice

### Requirement: Send public messages

A member SHALL send a message by typing in the 輸入訊息… box and pressing Enter or the send button; Shift+Enter SHALL insert a line break. Messages SHALL be 1–1000 characters after trimming spaces, SHALL be shown as plain text (no HTML is rendered), and SHALL appear for every member through room-realtime. Each message SHALL show the sender's avatar, GM or PL badge, display name, and text. A message spoken as an NPC SHALL show the NPC's image as the avatar, or the blank avatar when the NPC has no image. The avatar SHALL show the part of the image that the GM chose for that NPC in the script editor, or the default part near the top when the GM has not chosen one.

#### Scenario: NPC avatar in the message list

- **WHEN** the GM speaks as 圖書館員, who has an image
- **THEN** every member sees 圖書館員's image as the avatar of that message

#### Scenario: Chosen part of the NPC image

- **WHEN** the GM has moved the frame to 圖書館員's face in the script editor, saved the script, and speaks as 圖書館員
- **THEN** the avatar shows that part of the image for the GM and the players

#### Scenario: Message reaches everyone

- **WHEN** the GM sends 你們推開了厚重的木門
- **THEN** every member's 主要頻道 shows it with the GM badge within 2 seconds

#### Scenario: Rejected input

- **WHEN** a member sends text that breaks a rule
- **THEN** the message is not sent and the input keeps the text

##### Example: message input

| Input | Result |
|---|---|
| three spaces | send button disabled |
| 1001 characters | 訊息不能超過 1000 字 |
| `<b>hi</b>` | sent and shown literally as `<b>hi</b>` |

### Requirement: Whisper messages

A recipient selector next to the input SHALL default to 所有人 and list the other members. Sending to a member SHALL create a whisper visible only to the sender, the chosen recipient, and the GM. Whispers SHALL be shown with a 密語 label and the recipient's name. The server SHALL allow: player to GM always; GM to player only when 開放密語頻道（GM→指定玩家） is on; player to player only when 開放密語頻道（玩家→玩家） is on. Members not allowed to see a whisper SHALL NOT receive it from the server at all.

#### Scenario: Whisper visibility

- **WHEN** player 波太透 whispers to player 補路貝瑞 with player-to-player whispers on
- **THEN** 波太透, 補路貝瑞, and the GM see the message, and player 斯卓貝瑞's browser receives no data about it

#### Scenario: Whisper not allowed

- **WHEN** 開放密語頻道（玩家→玩家） is off
- **THEN** other players are not listed in a player's recipient selector and a forged request is rejected by the server

### Requirement: Unread chat tabs

In the game room, for the GM and players alike, every chat tab (主要, 場外, 線索 and each member's whisper tab) that receives a message while it is not open SHALL show it as unread: only the tab's border SHALL pulse softly between its normal color and gold, and its text, background, and size SHALL NOT change. Opening the tab SHALL stop the pulse. Messages the viewer sent and messages arriving in the open tab SHALL NOT count as unread. While the GM is on 劇本, no chat tab is open. When the device asks for reduced motion, the border SHALL stay gold without pulsing. Unread state SHALL last only until the page is reloaded.

#### Scenario: Whisper arrives while another tab is open

- **WHEN** 阿玲 whispers to the GM while the GM is on 主要 or 劇本
- **THEN** the border of 阿玲's tab pulses until the GM opens that tab

#### Scenario: Clue arrives while the player is on another tab

- **WHEN** the GM publishes a clue while a player is on 主要
- **THEN** the border of the player's 線索 tab pulses until the player opens it, and the GM's own 線索 tab does not pulse

#### Scenario: Public message arrives while the GM reads the script

- **WHEN** a player sends a message in 主要 while the GM is on 劇本
- **THEN** the border of the GM's 主要 tab pulses until the GM opens it

#### Scenario: Whisper arrives in the open tab

- **WHEN** 阿玲 whispers to 小鈺 while 小鈺 has 阿玲's tab open
- **THEN** the message appears and the tab does not pulse

#### Scenario: Closed tab comes back

- **WHEN** 小鈺 closes 阿玲's tab and 阿玲 whispers again
- **THEN** 阿玲's tab reappears and its border pulses

#### Scenario: Unread whisper deleted

- **WHEN** 阿玲 deletes the only whisper the viewer has not read
- **THEN** 阿玲's tab stops pulsing

### Requirement: Edit and delete messages

A member SHALL edit or delete their own public or whisper messages from the message's menu. An edited message SHALL show （已編輯）. A deleted message SHALL be replaced by 此訊息已刪除 for everyone who could see it. The GM SHALL be able to delete any message in the room. Dice result messages SHALL NOT be editable by anyone.

#### Scenario: Edit own message

- **WHEN** 補路貝瑞 edits their message to 我檢查書架
- **THEN** every viewer sees 我檢查書架 （已編輯）

#### Scenario: GM deletes a player message

- **WHEN** the GM deletes a player's message
- **THEN** every viewer sees 此訊息已刪除 in its place

#### Scenario: Dice results are locked

- **WHEN** a member opens the menu of a dice result message
- **THEN** no edit option is shown and a forged edit request is rejected

### Requirement: Message history

Messages SHALL be stored on the server. Entering or reloading the game room SHALL show the latest 50 messages the viewer may see, and scrolling to the top SHALL load the previous 50 until none remain.

#### Scenario: Reload keeps history

- **WHEN** a member reloads the game room after 120 messages were sent
- **THEN** the latest 50 are shown, and scrolling up twice shows all 120

### Requirement: GM announcement tab

The GM公告 tab SHALL show the announcement maintained by room-lobby with the GM's name and last edit time. The GM SHALL be able to edit it from this tab during play, and every member SHALL see the update and the unread dot.

#### Scenario: Update during play

- **WHEN** the GM updates the announcement during play
- **THEN** every member's GM公告 tab shows the new text and an unread dot if not selected

### Requirement: Image messages

The ＋ button at the left of the chat input SHALL let a member attach one image (JPG, PNG, WebP, or GIF, at most 5 MB) to a message, public or whisper. The image SHALL be shown in the message as a thumbnail at most 6rem tall that enlarges in a pop-up viewer when clicked, and SHALL be visible only to the members who can see that message. Image files SHALL be stored the same way as scene assets and served only to room members.

#### Scenario: Send an image

- **WHEN** a player attaches map.png (1 MB) and sends it to 所有人
- **THEN** every member sees the thumbnail in 主要頻道 and can click it to enlarge

#### Scenario: Rejected image

- **WHEN** a member attaches a 6 MB image or a PDF file
- **THEN** the message is not sent and the input shows 只接受 JPG、PNG、WebP、GIF，且不能超過 5 MB

### Requirement: Speaker portraits on the scene

When a member speaks in 主要頻道, the speaker's half-body portrait SHALL appear at the bottom of the scene image, only after the message is sent. A player's portrait SHALL be on the right and an NPC's on the left. NPCs and players SHALL be counted separately: only the last NPC and the last two different players SHALL be shown, so at most three portraits. A new NPC SHALL replace the NPC shown, a third player SHALL replace the older player, and neither kind SHALL replace the other. A speaker who speaks again SHALL be counted once. Two players SHALL stand side by side on the right. Portraits SHALL stay until replaced, or until that player goes to another scene. When a player goes to another scene, the members who stay SHALL no longer see that player's portrait, and SHALL see it again only after the player returns and speaks. They SHALL be told only that the player is not in their scene, not where the player is. An NPC's portrait SHALL stay when the GM views another scene. The server SHALL keep the last speakers of each scene separately. When the viewer moves to another scene, the portraits SHALL be replaced by the last speakers of that scene, or by none when nobody has spoken there. A member who enters or reloads the game room, or whose connection is restored, SHALL see the last speakers of the scene they are in, and SHALL NOT be told who spoke in other scenes. Each portrait SHALL be 45% of the scene height, bottom-aligned and not cropped. Every portrait SHALL show the speaker's name at its bottom: the NPC's name, or the player's character name. A speaker without a portrait SHALL be shown as a silhouette with their name. Messages in other channels, and messages the GM sends as GM, SHALL NOT change the portraits.

#### Scenario: Third player

- **WHEN** 切裡, then the NPC 圖書館員, then 斯卓貝瑞, then 波太透 speak in the same scene
- **THEN** 圖書館員 is shown on the left, 斯卓貝瑞 and 波太透 on the right, and 切裡 is no longer shown

#### Scenario: GM changes NPC

- **WHEN** 切裡 and 斯卓貝瑞 have spoken, and the GM speaks as 圖書館員 and then as 老人 in the same scene
- **THEN** only 老人 is shown on the left, and 切裡 and 斯卓貝瑞 stay on the right

#### Scenario: Speaker's own view

- **WHEN** 切裡 sends a message in 主要頻道
- **THEN** 切裡 also sees their own portrait on the right, and it stays there

#### Scenario: Names under portraits

- **WHEN** the GM speaks as 圖書館員, who has an image, and 切裡, who has no portrait, speaks in the same scene
- **THEN** 圖書館員's image on the left shows 圖書館員 at its bottom, and the silhouette on the right shows 切裡

#### Scenario: Entering late

- **WHEN** 切裡 speaks in 夜晚的圖書館 and 斯卓貝瑞, also in 夜晚的圖書館, enters the game room one minute later
- **THEN** 斯卓貝瑞 sees 切裡's portrait on the right without waiting for a new message

#### Scenario: Moving between scenes

- **WHEN** the GM speaks as 管家 in 山丘上的古堡, views 夜晚的圖書館 and speaks as 圖書館員, then views 山丘上的古堡 again
- **THEN** the GM sees 管家 again and not 圖書館員, without waiting for a new message

#### Scenario: Player leaves the scene

- **WHEN** 切裡 and 斯卓貝瑞 have spoken in 山丘上的古堡, and 切裡 goes to 夜晚的圖書館
- **THEN** 斯卓貝瑞 no longer sees 切裡's portrait, without reloading the page, and receives nothing that names 夜晚的圖書館

#### Scenario: Player comes back

- **WHEN** 切裡 returns to 山丘上的古堡
- **THEN** 斯卓貝瑞 sees 切裡's portrait only after 切裡 speaks again

#### Scenario: Reconnecting

- **WHEN** 斯卓貝瑞 loses the connection, 切裡 speaks in the same scene, and the connection of 斯卓貝瑞 is restored
- **THEN** 斯卓貝瑞 sees 切裡's portrait without reloading the page, and portraits that were already shown keep their positions

### Requirement: Portraits only in the same scene

Only members in the same scene as the speaker when the message is sent SHALL see the portrait. An NPC SHALL be in the scene the GM is viewing. The server SHALL tell each member only whether they share the speaker's scene, and SHALL NOT tell which scene the speaker is in. The message text SHALL still reach every member. When the server cannot read the scenes, the message SHALL still be delivered without a portrait.

#### Scenario: Players in different scenes

- **WHEN** 切裡 is in 山丘上的古堡, 斯卓貝瑞 is in 夜晚的圖書館, and 切裡 speaks in 主要頻道
- **THEN** 斯卓貝瑞 reads the message but does not see the portrait, and receives nothing that names 山丘上的古堡

#### Scenario: NPC follows the GM's view

- **WHEN** the GM views 山丘上的古堡 and speaks as 圖書館員
- **THEN** 切裡 in 山丘上的古堡 sees 圖書館員, and 斯卓貝瑞 in 夜晚的圖書館 does not

### Requirement: NPC portrait access

A member SHALL be able to read an NPC's image only through a message that NPC has spoken and that the member may see. Other requests SHALL get the same answer as a missing image.

The game room SHALL download the image of an NPC once and use it for both the chat avatar and the portrait on the scene. When the image cannot be read because of the connection or the server, the game room SHALL try again by itself, at most three times.

#### Scenario: Two NPCs take turns

- **WHEN** the GM speaks as 圖書館員, 老人, and 圖書館員 again
- **THEN** a player downloads each NPC's image once

#### Scenario: Connection drops while reading

- **WHEN** the first request for the image of 圖書館員 fails and the connection comes back
- **THEN** the avatar and the portrait appear without reloading the page

#### Scenario: NPC who has not spoken

- **WHEN** the script has the NPC 第七位乘客, who has not spoken in the room
- **THEN** a player has no address that returns the image of 第七位乘客
