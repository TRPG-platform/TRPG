/* global process */
import { createHmac } from 'node:crypto';
import { URL } from 'node:url';
import { join } from 'node:path';
import { UPLOADS_DIR } from '../../server/dist/uploads.js';
import { constants, copyFile, mkdir, readFile } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import { db } from '../../server/dist/db.js';

const key = process.env.TEAM_ACCOUNT_KEY;
if (!key || key.length < 32 || new URL(process.env.DATABASE_URL).pathname !== '/takoyaki_team_test') {
  throw new Error('Dedicated team database and a strong account secret are required');
}
const fixture = JSON.parse(await readFile(new URL('../../tests/fixtures/seventh-passenger.json', import.meta.url), 'utf8'));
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
try {
    for (const name of ['gm', 'pl1', 'pl2', 'pl3', 'pl4']) {
      const email = name + '@team.example.test';
      const password = createHmac('sha256', key).update(email).digest('base64url');
      const passwordHash = await bcrypt.hash(password, 10);
      const account = await db.user.upsert({
        where: { email }, update: { passwordHash },
        create: { email, displayName: name.toUpperCase(), passwordHash },
      });
      await restorePortraits(account.id);
      if (name === 'gm') {
        await db.script.upsert({
          where: { id: '764ddbf5-068f-457e-a34d-42c7b2de9ab1' }, update: {},
          create: { ...fixture, id: '764ddbf5-068f-457e-a34d-42c7b2de9ab1', ownerId: account.id },
        });
      }
    }
} finally {
  await db.$disconnect();
}
