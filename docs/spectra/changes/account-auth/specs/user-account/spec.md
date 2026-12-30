## Purpose

User accounts identify who owns each script, character, and room. This capability covers registering, logging in and out, keeping the login across page reloads, and the account settings page: avatar, display name, password, and deleting the account.

## ADDED Requirements

### Requirement: Register an account

A visitor SHALL be able to register with an account name, a display name, a password, and a password confirmation. The account name SHALL be 4–20 characters of letters, digits, or underscore and SHALL be unique (case-insensitive). The password SHALL be at least 8 characters. The display name SHALL be 1–20 characters. After a successful registration the visitor SHALL be logged in and sent to the home page.

#### Scenario: Successful registration

- **WHEN** a visitor submits account name ling_01, display name 翎, and two matching 8-character passwords
- **THEN** the account is created, the visitor is logged in, and the home page shows 翎's avatar in the top bar

#### Scenario: Rejected registration input

- **WHEN** a visitor submits a registration form that breaks a rule
- **THEN** the form stays open, the password fields are cleared, and an error message appears under the offending field

##### Example: registration errors

| Input | Error shown |
|---|---|
| account name abc | 帳號需為 4–20 個英數字或底線 |
| account name LING_01 when ling_01 exists | 此帳號已被使用 |
| password 1234567 | 密碼至少 8 個字元 |
| confirmation differs from password | 兩次密碼不一致 |

### Requirement: Log in

A registered user SHALL be able to log in with account name and password on the login page. On failure the page SHALL show one generic message that does not reveal whether the account name exists. The login request and the initial login status check SHALL each stop waiting after 20 seconds; when the server cannot be reached, the page SHALL show a message asking the user to check the network.

#### Scenario: Successful login

- **WHEN** the user enters a correct account name and password and clicks 立即登入
- **THEN** the user is logged in and sent to the page they originally requested, or to the home page if none

#### Scenario: Wrong credentials

- **WHEN** the user enters an unknown account name or a wrong password
- **THEN** the page shows 帳號或密碼錯誤 and the password field is cleared

#### Scenario: Server does not respond

- **WHEN** a user submits the login form and no complete response arrives within 20 seconds
- **THEN** the page shows 登入連線逾時，請稍候再試。, the form becomes usable again, and the password is not resent automatically

### Requirement: Login persists until logout or expiry

A successful login SHALL stay valid across page reloads and browser tab closes for 7 days from the last visit. Passwords SHALL be stored only as a salted hash on the server, and the login token SHALL NOT be readable by page scripts.

#### Scenario: Reload keeps the login

- **WHEN** a logged-in user reloads the my-characters page
- **THEN** the page loads without asking the user to log in again

#### Scenario: Expired login

- **WHEN** a user returns 8 days after their last visit
- **THEN** opening a protected page redirects to the login page

### Requirement: Log out

The avatar in the top bar SHALL open a menu containing 帳號設定 and 登出. Choosing 登出 SHALL end the login on the server and send the user to the home page.

#### Scenario: Logout ends the session

- **WHEN** the user chooses 登出 and then presses the browser back button to a protected page
- **THEN** the login page is shown

### Requirement: Account settings

The account settings page, opened from 帳號設定 in the avatar menu at /account, SHALL use the login page's card style and show four sections, fitting in one screen at 1280 × 720 without scrolling:

1. 個人資料: the avatar, the display name, and the date the account was created (for example 2026-11-21 加入). The user SHALL be able to upload a new avatar (JPG, PNG, or WebP, at most 5 MB), remove it to go back to the default avatar, and change the display name (same 1–20 character rule) with a character count such as 2 / 20 beside it.
2. 帳號安全: the login email, shown read-only, a 修改密碼 button, and the number of devices logged in with a 管理 button.
3. 偏好設定: a 背景音樂 switch with a 音量 slider below it, and a 減少動畫 switch.
4. 刪除帳號: marked as dangerous, with a 刪除帳號 button.

管理 SHALL open a dialog listing every device logged in to the account, each with its browser and system (for example Safari · iPhone) and its last use time; the current device SHALL be marked 這台裝置. The user SHALL be able to log out any other device, or all other devices at once, without logging out the current one.

The 背景音樂 switch SHALL be on by default, SHALL apply to this browser only, and SHALL stay after a reload. While it is on, every page except the GM and PL game screens SHALL loop the background music Fabulous Slow Mysterious Piano (Pixabay, by Ashot_Danielyan) at the volume set by the 音量 slider. The music SHALL keep playing without restarting when the user moves between pages, SHALL fade out and pause on the game screens, which have their own music control, and SHALL resume where it stopped when the user leaves them. Because browsers block sound before the user interacts with the page, the music SHALL start on the first click or key press. While the switch is off, no page SHALL play background music. The music SHALL pause while the browser tab is in the background.

The 音量 slider SHALL set the background music volume from 0% to 100% in steps of 5%, SHALL default to 30%, SHALL apply to this browser only, and SHALL stay after a reload. It SHALL show the current percentage beside it. A change SHALL take effect at once on the music that is playing. At 0% no music SHALL play. While the 背景音樂 switch is off, the slider SHALL be disabled.

The home page SHALL show a purple speaker button at the top right of the navigation bar: to the left of the 登入 button for signed-out visitors, and to the left of the 贊助 icon for signed-in users. It SHALL control the same 背景音樂 setting as the switch on the account settings page: pressing it while the music is on SHALL turn the music off and change the icon to a muted speaker, and pressing it again SHALL turn the music back on. Its accessible name SHALL say what pressing it does (關閉背景音樂 or 開啟背景音樂).

The 減少動畫 switch SHALL apply to this browser only and SHALL stay after a reload. While it is on, pages outside the game room SHALL behave as when the user's system asks for reduced motion: page turns, coin bursts, and other animations SHALL be skipped or end at once. The switch SHALL NOT affect the game room, which has its own animation control. When the system already asks for reduced motion, the page SHALL say so beside the switch.

The page SHALL NOT offer changing the email, linking Google or Discord, notification settings, or a donation history.

修改密碼 SHALL open a dialog with the current password, a new password following the same rule as registration, and its confirmation; every password field SHALL have a show/hide button. A wrong current password SHALL be rejected with 目前密碼錯誤 without changing anything, and the dialog SHALL stay open with the error. After a successful change the dialog SHALL close, the page SHALL show 密碼已更新, and the server SHALL end the user's logins on every other device while keeping this one.

刪除帳號 SHALL open a dialog that lists what will happen, naming each room that will be affected: rooms where the user is GM, which will end, and other waiting or playing rooms the user joined, which they will leave. The dialog's delete button SHALL stay disabled until the user types their login email, and the focus SHALL start on 取消.

Deleting the account SHALL log the user out and return them to the home page. It SHALL remove the user's characters and scripts, end rooms where the user is GM, and remove the user from the members of every other room they joined, whether waiting or playing. Chat messages and dice rolls the user sent SHALL stay, shown with the sender name 已刪除的使用者 and no avatar. Copies other users made of the user's shared scripts SHALL stay, as SHALL donation records.

#### Scenario: Rename

- **WHEN** the user changes the display name from 翎 to 玲 and saves
- **THEN** the account settings page and the user's future chat messages show 玲

#### Scenario: Change password with a wrong current password

- **WHEN** the user clicks 修改密碼, types a wrong current password and two matching valid new passwords, then saves
- **THEN** the dialog stays open showing 目前密碼錯誤 and the password is not changed

#### Scenario: Other devices are logged out after a password change

- **WHEN** the user is logged in on a laptop and a phone and changes the password on the laptop
- **THEN** the laptop stays logged in and the phone's next request is sent to the login page

#### Scenario: Delete dialog names the affected rooms

- **WHEN** the user is GM of 夜行的圖書館 and a player in 雪夜列車, and clicks 刪除帳號
- **THEN** the dialog says 夜行的圖書館 will end and the user will leave 雪夜列車

#### Scenario: Delete requires confirmation

- **WHEN** the user opens the delete dialog but types a different email in the confirmation box
- **THEN** the delete button stays disabled and nothing is deleted

#### Scenario: Log out another device

- **WHEN** the user opens 管理, sees Safari · iPhone in the list, and clicks its 登出
- **THEN** the iPhone disappears from the list, its next request is sent to the login page, and the current device stays logged in

#### Scenario: Turn off background music

- **WHEN** the user turns off 背景音樂 and reloads the page
- **THEN** the switch is still off, and pages outside the game room play no background music

#### Scenario: Change background music volume

- **WHEN** the user drags 音量 to 60% while the music is playing and reloads the page
- **THEN** the music gets louder at once, and after the reload the slider still shows 60%

#### Scenario: Mute background music from the home page

- **WHEN** a signed-out visitor presses the speaker button beside 登入 on the home page
- **THEN** the music stops, the button shows a muted speaker, and after a reload the button is still muted and the 背景音樂 setting is off

#### Scenario: Mute background music from the signed-in home page

- **WHEN** a signed-in user presses the speaker button beside the 贊助 icon on the home page
- **THEN** the music stops, the button shows a muted speaker, and the 背景音樂 switch on the account settings page is off

#### Scenario: Background music stops on the game screen

- **WHEN** the background music is playing on the room lobby and the game starts
- **THEN** the music fades out on the game screen and resumes from the same point after the user returns to a page outside the game

#### Scenario: Reduce motion on this browser

- **WHEN** the user turns on 減少動畫 and then switches tabs in the my-characters notebook
- **THEN** the tab changes at once without a page turn, and the switch is still on after a reload

#### Scenario: Reduce motion does not affect the game room

- **WHEN** the user turns on 減少動畫 and then enters a playing room
- **THEN** the game room's animations follow the game room's own control, not this switch

#### Scenario: Remove the avatar

- **WHEN** the user who uploaded an avatar clicks 移除頭像
- **THEN** the page and the top bar show the default avatar

#### Scenario: Messages after deleting the account

- **WHEN** a player who sent messages in a room deletes their account
- **THEN** the other members still see those messages, with the sender shown as 已刪除的使用者, and the player is no longer in the room's member list


