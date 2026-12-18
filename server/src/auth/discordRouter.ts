// Discord 登入的兩支 API（#214），掛在 /api/v1/auth 底下：
//   ⑩ GET /discord           轉去 Discord 授權頁
//   ⑪ GET /discord/callback  Discord 授權完轉回來
// 找人／建帳號、建 session 用 router.ts 的函式（跟 Google 同一套），由 router.ts 掛上時傳進來，
// 這樣這個檔不用 import router.ts（不會互相 import）。
import { Router, type Request } from 'express';
import {
  checkDiscordState,
  discordAuthUrl,
  fetchDiscordProfile,
  readDiscordConfig,
  startDiscordState,
  type DiscordProfile,
} from './discord.js';
import { appUrl, type SocialLoginResult, type SocialProfile } from './oauth.js';
import { setSidCookie } from './rules.js';

type Deps = {
  /** 用 Discord 資料找人（router.ts 的 findOrCreateSocialUser） */
  findUser: (profile: SocialProfile) => Promise<SocialLoginResult>;
  /** 建 session，回傳要放進 cookie 的 token（router.ts 的 createSession） */
  startSession: (userId: string, req: Request) => Promise<string>;
};

export function discordRouter({ findUser, startSession }: Deps) {
  const router = Router();

  // ---- ⑩ GET /api/v1/auth/discord 轉去 Discord 授權頁 ----
  // 前端是「整頁跳轉」過來的（不是 fetch），所以成功、失敗都用轉址回前端
  router.get('/discord', (_req, res) => {
    const config = readDiscordConfig();
    if (!config) return res.redirect(`${appUrl()}/login?discord=unavailable`); // 沒填設定：登入頁顯示尚未開放
    res.redirect(discordAuthUrl(config, startDiscordState(res)));
  });

  // ---- ⑪ GET /api/v1/auth/discord/callback Discord 授權完轉回來 ----
  router.get('/discord/callback', async (req, res) => {
    // 失敗：轉回登入頁，?discord= 告訴前端顯示哪句話；成功：回首頁
    const back = (error?: 'failed' | 'cancelled' | 'deleted' | 'unverified' | 'suspended') =>
      res.redirect(error ? `${appUrl()}/login?discord=${error}` : `${appUrl()}/`);

    const config = readDiscordConfig();
    if (!config || !checkDiscordState(req, res)) return back('failed'); // state 不對：可能被偽造，不往下做
    const { code, error } = req.query;
    if (typeof code !== 'string' || code === '') {
      return back(error === 'access_denied' ? 'cancelled' : 'failed'); // 在 Discord 頁按了取消
    }

    let profile: DiscordProfile;
    try {
      profile = await fetchDiscordProfile(config, code);
    } catch {
      return back('failed'); // 原因已經印在終端機
    }

    const result = await findUser({
      providerUserId: profile.discordId,
      email: profile.email,
      emailVerified: profile.emailVerified,
      name: profile.name,
    });
    if ('error' in result) return back(result.error);

    setSidCookie(res, await startSession(result.userId, req));
    back();
  });

  return router;
}
