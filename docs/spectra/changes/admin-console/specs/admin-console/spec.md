## Purpose

Administrators keep the site usable: they can stop an abusive user from signing in, end rooms that have been left inactive so the characters in them become usable again, and look back at every action taken. This capability covers the administrator role, the admin console page, user suspension, room hiding, and the admin log.

## ADDED Requirements

### Requirement: Administrator role

An account SHALL be either a normal user or an administrator. Every account SHALL start as a normal user; the site SHALL offer no way to apply for or grant the administrator role in the first version. All administrators SHALL have the same permissions. Administrators SHALL sign in on the same login page as everyone else and SHALL be able to use every other page like a normal user. Every admin API SHALL live under /api/v1/admin and SHALL check the role on the server for every request: a request without a login SHALL be answered with 401, and a request from a normal user SHALL be answered with 403. Changing an account's role back to normal user SHALL take effect on its next request.

#### Scenario: Normal user calls an admin API

- **WHEN** a signed-in normal user requests GET /api/v1/admin/users
- **THEN** the server answers 403 and returns no user data

#### Scenario: Role removed

- **WHEN** an administrator's role is changed back to normal user while their console is open, and they then search for a user
- **THEN** the server answers 403

### Requirement: Admin console page

The admin console SHALL be at /admin and SHALL require a signed-in administrator. A signed-in normal user who opens /admin SHALL see the site's not-found page. The page SHALL show three tabs: 使用者, 房間 and 操作紀錄. Each list SHALL show 20 rows per page with page controls. When a list cannot be loaded, it SHALL show 讀取失敗，請再試一次。. The top navigation bar SHALL show no selected item on this page.

#### Scenario: Administrator opens the console

- **WHEN** an administrator chooses 管理後台 in the avatar menu
- **THEN** /admin opens on the 使用者 tab

#### Scenario: Normal user types the address

- **WHEN** a signed-in normal user types /admin in the address bar
- **THEN** the not-found page is shown and no admin data is requested

### Requirement: Reason for every admin action

Suspending a user, lifting a suspension, and hiding a room SHALL each open a confirmation dialog with a required 原因 field and the buttons 確定 and 取消. The reason SHALL be 1 to 200 characters after trimming spaces at both ends; 確定 SHALL stay disabled until it is. If the action fails, the dialog SHALL stay open and show the error. After the action succeeds, the dialog SHALL close and the current list page SHALL reload.

#### Scenario: Empty reason

- **WHEN** the administrator opens the suspend dialog and types only spaces
- **THEN** 確定 is disabled

#### Scenario: Server refuses an empty reason

- **WHEN** a suspend request arrives with an empty reason
- **THEN** the server answers 400 with an error on the reason field and nothing is changed

### Requirement: Find users

The 使用者 tab SHALL list accounts that are not deleted, newest registration first, and SHALL offer one search box that matches part of the email or display name, ignoring case. Each row SHALL show the display name, email, registration time, last activity time, status (正常, 已停權 or 管理員), and the available action. Last activity SHALL be the latest time any of the user's logins was used; when the user has no current login, it SHALL show —.

#### Scenario: Search by part of the email

- **WHEN** the administrator searches for LING
- **THEN** the list shows accounts whose email or display name contains ling in any case

#### Scenario: User without a current login

- **WHEN** a user has logged out of every device
- **THEN** their row shows — as the last activity

### Requirement: Suspend and unsuspend users

An administrator SHALL be able to suspend a normal user who is not suspended, and to lift the suspension of a suspended user. A suspension SHALL have no end date; it SHALL last until an administrator lifts it. Suspending SHALL sign the user out of every device at once: their next page load, API request or realtime event SHALL be treated as not signed in. A suspended user SHALL NOT be able to sign in with password, Google or Discord. Lifting the suspension SHALL let the user sign in again; it SHALL NOT restore the logins ended by the suspension. An administrator SHALL NOT be able to suspend themselves or another administrator; the row of an administrator SHALL offer no suspend action, and the server SHALL answer 409.

#### Scenario: Suspended user is signed out everywhere

- **WHEN** an administrator suspends a user who is signed in on two browsers
- **THEN** the next request from either browser is treated as not signed in, and opening a protected page shows the login page

#### Scenario: Suspended user in a game room

- **WHEN** a suspended user who still has a game room open sends a chat message
- **THEN** the message is refused because the user is not signed in

#### Scenario: Lift the suspension

- **WHEN** an administrator lifts a user's suspension
- **THEN** the user can log in again with the correct password, and the row shows 正常

#### Scenario: Suspend another administrator

- **WHEN** a suspend request names an administrator's account
- **THEN** the server answers 409 and nothing is changed

### Requirement: Hide inactive rooms

The 房間 tab SHALL list rooms that are waiting or playing and not hidden, the longest inactive first. Each row SHALL show the room code, script title, GM display name, status (等待中 or 跑團中), player count as joined/max, creation time, last activity time, and a 下架 action. A room's last activity SHALL be the latest of its creation, its newest message, its newest dice roll, and its newest member joining. A checkbox 只看超過 30 天沒有活動 SHALL limit the list to rooms whose last activity is more than 30 days ago. Hiding a room SHALL end it exactly like the GM disbanding it: its status SHALL become ended, it SHALL disappear from every member's 近期開團, the characters chosen in it SHALL no longer be in use, members who have the room open SHALL be taken out of it as when the GM disbands it, and a playing room SHALL mark its script as completed unless another playing room uses the script. The hiding time and reason SHALL be saved with the room. A room that has already ended or been hidden SHALL NOT be hidden again; the server SHALL answer 409.

#### Scenario: Filter rooms inactive for more than 30 days

- **WHEN** the administrator checks 只看超過 30 天沒有活動
- **THEN** only rooms whose last activity is more than 30 days ago are listed, the oldest first

##### Example: last activity

| Room | Created | Newest message | Newest roll | Listed with the filter on 2026-12-31 |
|---|---|---|---|---|
| A | 2026-10-01 | 2026-11-20 | none | yes (last activity 2026-11-20, 41 days ago) |
| B | 2026-10-01 | 2026-12-05 | 2026-12-10 | no (last activity 2026-12-10) |
| C | 2026-11-25 | none | none | yes (last activity 2026-11-25, 36 days ago) |
| D | 2026-12-02 | none | none | no (last activity 2026-12-02, 29 days ago) |

#### Scenario: Hide a waiting room

- **WHEN** an administrator hides a waiting room with the reason 超過 30 天沒有活動
- **THEN** the room status becomes ended, it is gone from the 房間 tab and from its members' 近期開團, and each member can choose their character in another room

#### Scenario: Hide an ended room

- **WHEN** a hide request names a room that has already ended
- **THEN** the server answers 409 and nothing is changed

### Requirement: Show the hiding reason to the GM

When anyone tries to join a hidden room by room code or invite link, the join SHALL be refused. The GM of the room SHALL see 這個房間已被管理員下架：<reason>; everyone else SHALL see 這個房間已被管理員下架, without the reason. When a member opens a hidden room's lobby or game room address, the page SHALL show the same message, chosen the same way, with a 返回首頁 button instead of the room.

#### Scenario: GM enters the code of a hidden room

- **WHEN** the GM of a room hidden with the reason 超過 30 天沒有活動 enters its room code
- **THEN** the join-room page shows 這個房間已被管理員下架：超過 30 天沒有活動

#### Scenario: Player opens a hidden room's address

- **WHEN** a player of a hidden room opens its lobby address from their browser history
- **THEN** the page shows 這個房間已被管理員下架 and a 返回首頁 button, without the reason

### Requirement: Admin log

Every suspension, lifted suspension and hidden room SHALL be saved in the admin log in the same transaction as the action, with the administrator, the action, the target's email or room code at that time, the reason, and the time. If the log cannot be saved, the action SHALL NOT take effect. The 操作紀錄 tab SHALL list the log newest first, showing the time, administrator display name, action (停權, 解除停權 or 下架), target and reason. The log SHALL NOT be editable or deletable from the site.

#### Scenario: Suspension is logged

- **WHEN** an administrator suspends 123456@gmail.com with the reason 洗版
- **THEN** the 操作紀錄 tab shows a row with that administrator, 停權, 123456@gmail.com and 洗版 at the top

#### Scenario: Target later changes

- **WHEN** a user who was suspended is later deleted
- **THEN** the log row still shows the email the user had when suspended
