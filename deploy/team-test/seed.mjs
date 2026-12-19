/* global process */
import { createHash, createHmac } from 'node:crypto';
import { URL } from 'node:url';
import { join } from 'node:path';
import { UPLOADS_DIR } from '../../server/dist/uploads.js';
import { constants, copyFile, mkdir, readFile } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import { db } from '../../server/dist/db.js';

const key = process.env.TEAM_ACCOUNT_KEY;
if (!key || key.length < 32 || !/^\/takoyaki_team_test(_[a-z0-9]+)?$/.test(new URL(process.env.DATABASE_URL).pathname)) {
  throw new Error('Dedicated team database and a strong account secret are required');
}
const fixture = JSON.parse(await readFile(new URL('../../tests/fixtures/seventh-passenger.json', import.meta.url), 'utf8'));
// 另外 4 本測試劇本，編號固定；只補上缺少的，不覆蓋已經改過的內容。
const extraScripts = await Promise.all([
  ['3a6d1f52-8c07-4e1b-9b35-5f0e2c7a1d01', 'stopped-clock-inn'],
  ['3a6d1f52-8c07-4e1b-9b35-5f0e2c7a1d02', 'classroom-thirteen'],
  ['3a6d1f52-8c07-4e1b-9b35-5f0e2c7a1d03', 'snow-station'],
  ['3a6d1f52-8c07-4e1b-9b35-5f0e2c7a1d04', 'last-metro'],
].map(async ([id, name]) => ({
  id, data: JSON.parse(await readFile(new URL('../../tests/fixtures/' + name + '.json', import.meta.url), 'utf8')),
})));
// 每個測試帳號各有一份 5 本測試劇本（劇本只有擁有者看得到、能開團）。
// testgm 沿用原本的固定編號；其他帳號的編號由「劇本編號 + 帳號」算出，每次部署都一樣，只補缺少的。
const seedScripts = [{ id: '764ddbf5-068f-457e-a34d-42c7b2de9ab1', data: fixture }, ...extraScripts];
function copyId(scriptId, accountId) {
  const hex = createHash('sha256').update(scriptId + ':' + accountId).digest('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), '4' + hex.slice(13, 16), '8' + hex.slice(17, 20), hex.slice(20, 32)].join('-');
}
// Render 重建容器後只補回測試角色缺少的肖像，不改角色卡與現存檔案。
const portraits = new Map([['林晏', 'lin-yan'], ['周大川', 'zhou-dachuan'], ['許心柔', 'xu-xinrou'], ['高立群', 'gao-liqun']]);
async function restorePortraits(ownerId) {
  const cards = await db.character.findMany({
    where: { ownerId, deletedAt: null, tags: { has: fixture.title } },
    select: { name: true, portraitUrl: true },
  });
  for (const card of cards) {
    const source = portraits.get(card.name);
    const file = /^\/api\/uploads\/portraits\/([a-f0-9-]{36}\.png)$/.exec(card.portraitUrl ?? '')?.[1];
    if (!source || !file) continue;
    const dir = join(UPLOADS_DIR, 'portraits');
    await mkdir(dir, { recursive: true });
    try {
      await copyFile(new URL('../../docs/testing/test-script-seventh-passenger/pl/' + source + '.png', import.meta.url),
        join(dir, file), constants.COPYFILE_EXCL);
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
}
// 只改原帳號的 Email。保留舊識別字作為初始密碼的輸入，重啟時不重設密碼。
async function prepareAccounts() {
  const roles = ['gm', 'pl1', 'pl2', 'pl3', 'pl4'];
  const operations = [];
  for (const name of roles) {
    const original = name + '@team.example.test';
    const email = 'test' + original;
    const old = await db.user.findUnique({ where: { email: original } });
    const current = await db.user.findUnique({ where: { email } });
    if (old && current) throw new Error('Conflicting team test accounts: ' + name);
    const password = createHmac('sha256', key).update(original).digest('base64url');
    if (old) {
      if (old.deletedAt || !await bcrypt.compare(password, old.passwordHash)) {
        throw new Error('Unexpected original test account: ' + name);
      }
      operations.push(db.user.update({ where: { id: old.id, email: original }, data: { email } }));
    } else if (current) {
      if (current.deletedAt || !await bcrypt.compare(password, current.passwordHash)) {
        throw new Error('Unexpected team test account: ' + name);
      }
      operations.push(db.user.findUniqueOrThrow({ where: { id: current.id } }));
    } else {
      const passwordHash = await bcrypt.hash(password, 10);
      operations.push(db.user.create({ data: { email, displayName: name.toUpperCase(), passwordHash } }));
    }
  }
  return db.$transaction(operations);
}
try {
    for (const account of await prepareAccounts()) {
      const name = account.email.slice(4).split('@')[0];
      await restorePortraits(account.id);
      // 測試網站用 testgm 測管理後台（#256）；每次開站都確保是 admin，其他測試帳號維持一般使用者
      if (name === 'gm' && account.role !== 'admin') {
        await db.user.update({ where: { id: account.id }, data: { role: 'admin' } });
      }
      for (const { id: scriptId, data } of seedScripts) {
        const id = name === 'gm' ? scriptId : copyId(scriptId, account.id);
        await db.script.upsert({ where: { id }, update: {}, create: { ...data, id, ownerId: account.id } });
      }
    }
} finally {
  await db.$disconnect();
}
