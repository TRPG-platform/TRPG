## Purpose

Scene assets are the images a room uses during play — backgrounds, character portraits, and props. This capability covers uploading and managing them, and the GM-guided view in which the GM switches the scene for all or some players and shows or hides portraits and props on their screens.

## ADDED Requirements

### Requirement: Asset library

The lobby asset manager SHALL show three categories: 背景, 立繪, 道具. The GM game room sidebar SHALL show two tabs: 背景 for backgrounds and NPC for portraits. Each tab SHALL show thumbnails of that category's assets in upload order. Assets SHALL be JPG, PNG, or WebP files of at most 5 MB, and each room SHALL hold at most 40 assets in total across the three categories. The library SHALL be reachable from the game room side panel and from 場景與素材管理 in the room lobby.

#### Scenario: Upload rules

- **WHEN** a member uploads a file
- **THEN** it is accepted or rejected as follows

##### Example: uploads

| File | Result |
|---|---|
| library.jpg, 2 MB | accepted |
| map.png, 6 MB | rejected: 圖片不能超過 5 MB |
| notes.pdf | rejected: 只接受 JPG、PNG、WebP |
| 41st asset in the room | rejected: 素材數量已達上限 40 |

### Requirement: Who can upload and delete

The GM SHALL be able to upload to any category and delete any asset. A player SHALL be able to upload only when 禁止PL上傳素材 is off, and SHALL be able to delete only assets they uploaded. Asset files SHALL be served only to members of the room.

#### Scenario: Player upload blocked

- **WHEN** 禁止PL上傳素材 is on and a player tries to upload
- **THEN** the upload button is hidden for the player and a forged upload request is rejected by the server

#### Scenario: Non-member cannot fetch an asset

- **WHEN** a logged-in user who is not a member requests an asset file address of room A7F3K9
- **THEN** the server refuses the request

### Requirement: Switch the scene

The GM SHALL set a scene by choosing an asset from 背景 and optionally editing its caption, which defaults to the file name. The 背景 tab SHALL list the room script's scenes that have an image, in script order, followed by uploaded backgrounds; investigation points SHALL NOT be listed. The scene the GM last switched to SHALL be outlined. The scene area of every player moved to the scene SHALL show the new background and the label 場景：<caption> within 2 seconds. Members who join or reconnect later SHALL see their own current scene. A player who has never been moved SHALL see the room's opening scene.

#### Scenario: Guided scene change

- **WHEN** the GM chooses the background with caption 夜晚的圖書館 and selects every player
- **THEN** every member's scene area shows that image labelled 場景：夜晚的圖書館

### Requirement: Choose who sees the scene

When the GM points at a scene thumbnail in 背景, a translucent menu SHALL open to the left of the thumbnail, listing 全選 and one checkbox per player, followed by a 切換 button. Checkboxes SHALL start unchecked. A player already in that scene SHALL be shown checked and disabled with the note 已在此. 全選 SHALL select or clear only the players not already in the scene, and SHALL show a mixed state when only some of them are selected. 切換 SHALL be disabled while no player is selected. Pressing 切換 SHALL move only the selected players; every other player SHALL stay in their current scene. Selections SHALL be cleared when the pointer leaves the thumbnail or after 切換. Every menu SHALL have the same width, and player names SHALL NOT be wrapped or truncated. On touch screens, tapping the thumbnail SHALL open the menu.

#### Scenario: Split the party

- **WHEN** all four players are in 夜晚的圖書館 and the GM selects 切裡 and 斯卓貝瑞 on 山丘上的古堡 and presses 切換
- **THEN** 切裡 and 斯卓貝瑞 see 山丘上的古堡, and 補路貝瑞 and 波太透 still see 夜晚的圖書館

#### Scenario: Players already in the scene

- **WHEN** 切裡 is in 山丘上的古堡 and the GM points at 山丘上的古堡
- **THEN** 切裡 is checked, disabled and marked 已在此, and the other players start unchecked

#### Scenario: Nobody selected

- **WHEN** the GM opens the menu and selects no player
- **THEN** 切換 cannot be pressed

### Requirement: Players see only their own scene

The server SHALL send each player only the scene they are in, including its background, caption, portraits and prop. A player SHALL NOT receive, and SHALL NOT be told about, any scene they are not in. The GM SHALL receive the scene each player is in.

#### Scenario: Hidden scene is not sent

- **WHEN** only 切裡 is in 山丘上的古堡 and 波太透 requests the scene
- **THEN** the response contains only 夜晚的圖書館, and nothing in 波太透's screen mentions another scene

#### Scenario: Reconnect after a split

- **WHEN** 斯卓貝瑞 was moved to 山丘上的古堡 and then reloads the page
- **THEN** 斯卓貝瑞 still sees 山丘上的古堡

### Requirement: GM sees where each player is

The GM's player list SHALL show, under each player's HP and SAN, a colored dot and the name of the scene that player is in. Players SHALL NOT see this line. Each scene thumbnail in 背景 SHALL show the same dot before its name. A scene's color SHALL come from the dominant hue of its image, shown at a fixed lightness and saturation so it stays readable on the dark background. When the image has almost no color, or its hue is within 40 degrees of a scene earlier in script order, the scene SHALL instead use the hue farthest from the hues already used.

#### Scenario: Scene colors

- **WHEN** a script has these scenes in order
- **THEN** their dots are colored as follows

##### Example: scene colors

| Scene | Image | Dot |
|---|---|---|
| 夜晚的圖書館 | mostly dark blue | blue, from the image |
| 山丘上的古堡 | mostly yellow-brown | orange-yellow, from the image |
| 舊書房 | mostly beige, close to 山丘上的古堡 | the hue farthest from blue and orange-yellow |
| 黑白照片 | almost no color | the hue farthest from the hues already used |

### Requirement: Show and hide portraits and props

The GM SHALL show an asset from 立繪 or 道具 on top of the scene the GM last switched to, and hide it again. Only players in that scene SHALL see it. At most 3 portraits and 1 prop SHALL be shown per scene at the same time; showing a fourth portrait SHALL replace the oldest one shown. Players SHALL NOT be able to show or hide assets.

#### Scenario: Show an NPC portrait

- **WHEN** every player is in 夜晚的圖書館 and the GM shows the portrait 圖書館員
- **THEN** every member sees it over the scene until the GM hides it

#### Scenario: Portrait stays with its scene

- **WHEN** 切裡 is in 山丘上的古堡, the other players are in 夜晚的圖書館, and the GM shows 圖書館員 while on 夜晚的圖書館
- **THEN** only the players in 夜晚的圖書館 see 圖書館員, and 切裡 does not

#### Scenario: Fourth portrait replaces the oldest

- **WHEN** portraits A, B, C are shown in that order and the GM shows D
- **THEN** B, C, D are shown


