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

A registered user SHALL be able to log in with account name and password on the login page. On failure the page SHALL show one generic message that does not reveal whether the account name exists.

#### Scenario: Successful login

- **WHEN** the user enters a correct account name and password and clicks 立即登入
- **THEN** the user is logged in and sent to the page they originally requested, or to the home page if none

#### Scenario: Wrong credentials

- **WHEN** the user enters an unknown account name or a wrong password
- **THEN** the page shows 帳號或密碼錯誤 and the password field is cleared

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

The account settings page, opened from 帳號設定 in the avatar menu at /account, SHALL use the login page's card style and show three sections from top to bottom:

1. 個人資料: the avatar and the display name. The user SHALL be able to upload a new avatar (JPG, PNG, or WebP, at most 5 MB) and change the display name (same 1–20 character rule).
2. 帳號安全: the login email, shown read-only, and a change-password form with the current password, a new password (at least 8 characters), and its confirmation. A wrong current password SHALL be rejected with 目前密碼錯誤 without changing anything.
3. 刪除帳號: kept apart at the bottom and marked as dangerous.

The page SHALL NOT offer changing the email, linking Google or Discord, notification settings, or a donation history.

Deleting the account SHALL require typing the user's login email to confirm, and SHALL log the user out. It SHALL remove the user's characters and scripts, end rooms where the user is GM, and remove the user from the members of every other room they joined, whether waiting or playing. Chat messages and dice rolls the user sent SHALL stay, shown with the sender name 已刪除的使用者 and no avatar. Copies other users made of the user's shared scripts SHALL stay, as SHALL donation records.

#### Scenario: Rename

- **WHEN** the user changes the display name from 翎 to 玲 and saves
- **THEN** the account settings page and the user's future chat messages show 玲

#### Scenario: Change password with a wrong current password

- **WHEN** the user types a wrong current password and two matching 8-character new passwords, then saves
- **THEN** the page shows 目前密碼錯誤 and the password is not changed

#### Scenario: Delete requires confirmation

- **WHEN** the user clicks 刪除帳號 but types a different email in the confirmation box
- **THEN** the delete button stays disabled and nothing is deleted

#### Scenario: Messages after deleting the account

- **WHEN** a player who sent messages in a room deletes their account
- **THEN** the other members still see those messages, with the sender shown as 已刪除的使用者, and the player is no longer in the room's member list


