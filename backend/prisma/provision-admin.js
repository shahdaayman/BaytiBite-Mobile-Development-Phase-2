import 'dotenv/config';
import bcrypt from 'bcryptjs';
import readline from 'node:readline';
import { PrismaClient } from '@prisma/client';
import { validPassword } from '../src/password.js';
import { provisioningDecision } from '../src/security.js';
const [rawEmail, name = 'BaytiBite Administrator', phone = '+20000000000'] = process.argv.slice(2),
  email = rawEmail?.trim().toLowerCase();
if (!/^\S+@[^\s@]+\.[^\s@]+$/.test(email ?? '') || !name.trim() || !/^\+?[\d\s-]{8,18}$/.test(phone))
  throw new Error('Usage: npm run provision-admin -- admin@example.com [name] [phone]');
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
  const existing = await db.user.findUnique({ where: { email }, select: { id: true, role: true } });
  if (provisioningDecision(existing) === 'reject-existing')
    throw new Error('An account with this email already exists. Provisioning will not promote or modify it.');
  const password = await maskedPrompt('Administrator password: '),
    confirmation = await maskedPrompt('Confirm password: ');
  if (password !== confirmation) throw new Error('Passwords do not match.');
  if (!validPassword(password))
    throw new Error(
      'Password must have 8+ characters, uppercase, lowercase, number and symbol, and be at most 72 UTF-8 bytes.',
    );
  const user = await db.user.create({
    data: {
      email,
      passwordHash: await bcrypt.hash(password, 12),
      name: name.trim(),
      phone: phone.trim(),
      emailVerified: true,
      role: 'ADMIN',
    },
  });
  console.log(
    JSON.stringify({
      event: 'administrator_provisioned',
      userId: user.id,
      createdAt: new Date().toISOString(),
    }),
  );
} finally {
  await db.$disconnect();
}
