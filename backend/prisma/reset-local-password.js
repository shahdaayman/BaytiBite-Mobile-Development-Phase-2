import 'dotenv/config';
import bcrypt from 'bcryptjs';
import readline from 'node:readline';
import { PrismaClient } from '@prisma/client';
import { validPassword } from '../src/password.js';

const email = process.argv[2]?.trim().toLowerCase();
if (!/^\S+@[^\s@]+\.[^\s@]+$/.test(email ?? ''))
  throw new Error('Usage: npm run reset-local-password -- account@example.com');
if (!process.stdin.isTTY || !process.stdout.isTTY)
  throw new Error('An interactive trusted local terminal is required.');

function maskedPrompt(label) {
  return new Promise((resolve, reject) => {
    readline.emitKeypressEvents(process.stdin);
    process.stdin.setRawMode(true);
    process.stdout.write(label);
    let value = '';
    const cleanup = () => {
      process.stdin.setRawMode(false);
      process.stdin.off('keypress', onKey);
    };
    const onKey = (character, key) => {
      if (key?.ctrl && key.name === 'c') {
        cleanup();
        process.stdout.write('\n');
        reject(new Error('Cancelled.'));
        return;
      }
      if (key?.name === 'return') {
        cleanup();
        process.stdout.write('\n');
        resolve(value);
        return;
      }
      if (key?.name === 'backspace') {
        if (value) {
          value = value.slice(0, -1);
          process.stdout.write('\b \b');
        }
        return;
      }
      if (character && !key?.ctrl && !key?.meta) {
        value += character;
        process.stdout.write('*');
      }
    };
    process.stdin.on('keypress', onKey);
  });
}

const db = new PrismaClient();
try {
  const user = await db.user.findUnique({ where: { email }, select: { id: true } });
  if (!user) throw new Error('Account not found.');
  const password = await maskedPrompt('New password: ');
  const confirmation = await maskedPrompt('Confirm password: ');
  if (password !== confirmation) throw new Error('Passwords do not match.');
  if (!validPassword(password))
    throw new Error(
      'Password must have 8+ characters, uppercase, lowercase, number and symbol, and be at most 72 UTF-8 bytes.',
    );
  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: await bcrypt.hash(password, 12), sessionVersion: { increment: 1 } },
  });
  await db.passwordResetChallenge.updateMany({
    where: { userId: user.id, consumedAt: null },
    data: { consumedAt: new Date(), resetTokenHash: null },
  });
  console.log('Password updated and existing sessions invalidated.');
} finally {
  await db.$disconnect();
}
