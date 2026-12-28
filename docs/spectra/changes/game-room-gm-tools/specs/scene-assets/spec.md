## Purpose

Scene assets are the images a room uses during play — backgrounds, character portraits, and props. This capability covers uploading and managing them, and the GM-guided view in which the GM opens scenes to all or some players, who decide for themselves whether to go, and shows or hides portraits and props on their screens.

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

### Requirement: GM views a scene

The 背景 tab SHALL list the room script's scenes that have an image, in script order, followed by uploaded backgrounds; investigation points SHALL NOT be listed. Clicking a thumbnail SHALL switch the GM's own scene area to that scene, with the label 場景：<caption>, and SHALL outline the thumbnail. It SHALL NOT move any player. The caption defaults to the file name.

#### Scenario: GM looks at another scene

- **WHEN** every player is in 夜晚的圖書館 and the GM clicks 山丘上的古堡
- **THEN** the GM's scene area shows 山丘上的古堡, and every player still sees 夜晚的圖書館

### Requirement: GM opens a scene to players

Clicking a thumbnail SHALL also open a menu titled 誰可以去「<scene name>」？ directly to the left of that thumbnail, with 全部玩家 and one checkbox per player. A checkbox SHALL be checked when that player can go to the scene. Changing a checkbox SHALL take effect at once and SHALL NOT move the player. A player who is in that scene SHALL be shown checked and disabled with the note 在這裡. 全部玩家 SHALL apply only to the players not in the scene, and SHALL show a mixed state when only some of them can go. The menu SHALL stay fully visible on screen, and SHALL close when the GM clicks the thumbnail again, clicks elsewhere, scrolls the list, or presses Esc. Players SHALL NOT be able to open or close scenes.

#### Scenario: Open a scene to some players

- **WHEN** all four players are in 夜晚的圖書館 and the GM checks 切裡 and 斯卓貝瑞 on 山丘上的古堡
- **THEN** 山丘上的古堡 appears in the 場景地圖 of 切裡 and 斯卓貝瑞 within 2 seconds, it does not appear for 補路貝瑞 and 波太透, and all four players are still in 夜晚的圖書館

#### Scenario: Close a scene

- **WHEN** 切裡 can go to 山丘上的古堡 but is in 夜晚的圖書館, and the GM unchecks 切裡
- **THEN** 山丘上的古堡 disappears from 切裡's 場景地圖

#### Scenario: Player already in the scene

- **WHEN** 切裡 is in 山丘上的古堡 and the GM opens its menu
- **THEN** 切裡 is checked, disabled and marked 在這裡

### Requirement: Players choose where to go

The player's 場景地圖 SHALL show the scenes the GM has opened to that player, in two columns, in the order they were opened; a newly opened scene SHALL come after the earlier ones. The scene the player is in SHALL be outlined. An opened scene the player has not visited SHALL be marked 新. Clicking another scene SHALL ask 前往「<scene name>」？, and confirming SHALL move only that player. A player SHALL be able to return to a scene they left until the GM closes it. A player who has never moved SHALL be in the room's opening scene. Members who reconnect later SHALL see their own current scene.

#### Scenario: Go to an opened scene

- **WHEN** 切裡 and 斯卓貝瑞 can go to 山丘上的古堡 and 切裡 clicks it and confirms
- **THEN** 切裡 sees 場景：山丘上的古堡, and 斯卓貝瑞 stays in 夜晚的圖書館

#### Scenario: Stay

- **WHEN** 切裡 clicks 山丘上的古堡 and presses 取消
- **THEN** 切裡 stays in 夜晚的圖書館

#### Scenario: Scene that is not open

- **WHEN** 波太透 sends a forged request to go to 山丘上的古堡, which is not open to 波太透
- **THEN** the server rejects the request and 波太透 stays in 夜晚的圖書館

#### Scenario: Reconnect after moving

- **WHEN** 斯卓貝瑞 went to 山丘上的古堡 and then reloads the page
- **THEN** 斯卓貝瑞 still sees 山丘上的古堡

### Requirement: Scroll long scene lists

The GM's 背景 list SHALL show at most 6 scenes (3 rows) at once; from the 7th scene the list SHALL scroll inside its panel. The player's 場景地圖 SHALL show at most 4 scenes (2 rows) at once; from the 5th scene it SHALL scroll inside its panel. The GM's NPC tab SHALL follow the same rule for NPCs, so a script with many NPCs does not lengthen the page. When a scene is opened to a player, that player's 場景地圖 SHALL scroll to it.

#### Scenario: List length

- **WHEN** a list has the following number of scenes
- **THEN** it is shown as follows

##### Example: list length

| List | Scenes | Shown at once | Scrolls |
|---|---|---|---|
| 背景 | 1 | 1 | no |
| 背景 | 6 | 6 | no |
| 背景 | 7 | 6 | yes |
| 背景 | 50 | 6 | yes |
| 場景地圖 | 1 | 1 | no |
| 場景地圖 | 4 | 4 | no |
| 場景地圖 | 5 | 4 | yes |
| 場景地圖 | 50 | 4 | yes |

#### Scenario: Many NPCs

- **WHEN** the room's script has 40 NPCs and the GM opens the NPC tab
- **THEN** 6 NPCs (3 rows) are shown and the rest scroll inside the tab; the page does not get longer

### Requirement: NPC thumbnail position

Each NPC thumbnail in the GM's NPC tab SHALL be 16:9 and SHALL show the part of the image that the GM chose in the script editor. When the GM has not chosen one, it SHALL show the part near the top of the image (50% 10%). The original image SHALL NOT be cropped, and portraits on the scene SHALL NOT change.

#### Scenario: Position chosen in the script editor

- **WHEN** the GM moves the frame to 葉奶奶's face, saves the script, and opens the NPC tab in the game room
- **THEN** the thumbnail shows 葉奶奶's face

#### Scenario: Script saved before this feature

- **WHEN** an NPC has an image but no saved position
- **THEN** the thumbnail shows the part near the top of the image

### Requirement: Players see only scenes opened to them

The server SHALL send each player only the scene they are in, with its background, caption, portraits and prop, and the name and image of the scenes opened to them. A player SHALL NOT receive, and SHALL NOT be told about, any other scene, or which scenes other players can go to. The GM SHALL receive the scene each player is in and the scenes opened to each player.

#### Scenario: Hidden scene is not sent

- **WHEN** 山丘上的古堡 is open only to 切裡 and 波太透 requests the scene
- **THEN** the response does not mention 山丘上的古堡, and 波太透 cannot read its image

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

The GM SHALL show an asset from 立繪 or 道具 on top of the scene the GM is viewing, and hide it again. Only players in that scene SHALL see it. At most 3 portraits and 1 prop SHALL be shown per scene at the same time; showing a fourth portrait SHALL replace the oldest one shown. Players SHALL NOT be able to show or hide assets.

#### Scenario: Show an NPC portrait

- **WHEN** every player is in 夜晚的圖書館 and the GM shows the portrait 圖書館員
- **THEN** every member sees it over the scene until the GM hides it

#### Scenario: Portrait stays with its scene

- **WHEN** 切裡 is in 山丘上的古堡, the other players are in 夜晚的圖書館, and the GM shows 圖書館員 while on 夜晚的圖書館
- **THEN** only the players in 夜晚的圖書館 see 圖書館員, and 切裡 does not

#### Scenario: Fourth portrait replaces the oldest

- **WHEN** portraits A, B, C are shown in that order and the GM shows D
- **THEN** B, C, D are shown


