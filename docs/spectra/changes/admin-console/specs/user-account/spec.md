## MODIFIED Requirements

### Requirement: Log in

A registered user SHALL be able to log in with account name and password on the login page. On failure the page SHALL show one generic message that does not reveal whether the account name exists. The login request and the initial login status check SHALL each stop waiting after 20 seconds; when the server cannot be reached, the page SHALL show a message asking the user to check the network. A suspended account SHALL NOT be able to log in by password, Google or Discord; after the password has been checked, or after returning from Google or Discord, the page SHALL show 此帳號已被停權 and SHALL NOT create a login.

#### Scenario: Successful login

- **WHEN** the user enters a correct account name and password and clicks 立即登入
- **THEN** the user is logged in and sent to the page they originally requested, or to the home page if none

#### Scenario: Wrong credentials

- **WHEN** the user enters an unknown account name or a wrong password
- **THEN** the page shows 帳號或密碼錯誤 and the password field is cleared

#### Scenario: Server does not respond

- **WHEN** a user submits the login form and no complete response arrives within 20 seconds
- **THEN** the page shows 登入連線逾時，請稍候再試。, the form becomes usable again, and the password is not resent automatically

#### Scenario: Suspended account

- **WHEN** a suspended user enters the correct password, or finishes signing in with Google or Discord
- **THEN** the login page shows 此帳號已被停權 and the user stays logged out

### Requirement: Log out

The avatar in the top bar SHALL open a menu containing 帳號設定 and 登出; for an administrator, the menu SHALL also contain 管理後台 between them, which opens /admin. Choosing 登出 SHALL end the login on the server and send the user to the home page.

#### Scenario: Logout ends the session

- **WHEN** the user chooses 登出 and then presses the browser back button to a protected page
- **THEN** the login page is shown

#### Scenario: Administrator menu

- **WHEN** an administrator opens the avatar menu
- **THEN** the menu shows 帳號設定, 管理後台 and 登出 in that order; a normal user's menu shows only 帳號設定 and 登出
