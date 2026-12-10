/* global process */
import { createHmac } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import { db } from '../../server/dist/db.js';

const key = process.env.TEAM_ACCOUNT_KEY;
if (!key || key.length < 32 || new URL(process.env.DATABASE_URL).pathname !== '/takoyaki_team_test') {
  throw new Error('Dedicated team database and a strong account secret are required');
}
const fixture = JSON.parse(await readFile(new URL('../../tests/fixtures/seventh-passenger.json', import.meta.url), 'utf8'));
try {
  await db.$transaction(async (tx) => {
    for (const name of ['gm', 'pl1', 'pl2', 'pl3', 'pl4']) {
      const email = name + '@team.example.test';
      const password = createHmac('sha256', key).update(email).digest('base64url');
      const passwordHash = await bcrypt.hash(password, 10);
      const account = await tx.user.upsert({
        where: { email }, update: { passwordHash },
        create: { email, displayName: name.toUpperCase(), passwordHash },
      });
      if (name === 'gm') {
        await tx.script.upsert({
          where: { id: '764ddbf5-068f-457e-a34d-42c7b2de9ab1' }, update: {},
          create: { ...fixture, id: '764ddbf5-068f-457e-a34d-42c7b2de9ab1', ownerId: account.id },
        });
      }
    }
  });
} finally {
  await db.$disconnect();
}
