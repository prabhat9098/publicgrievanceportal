import 'dotenv/config';
import bcrypt from 'bcryptjs';

import {
  db,
  migrate,
  initializeMasterData,
  now,
  uid,
} from './db.js';

async function createAdmin() {
  const name = process.env.ADMIN_NAME?.trim();

  const email = process.env.ADMIN_EMAIL
    ?.trim()
    .toLowerCase();

  const phone = process.env.ADMIN_PHONE?.trim();

  const password = process.env.ADMIN_PASSWORD;

  if (!name || !email || !phone || !password) {
    throw new Error(
      'Administrator name, email, phone and password are required.'
    );
  }

  if (name.length > 160 || email.length > 250) {
    throw new Error('Name or email exceeds the allowed length.');
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Invalid email address.');
  }

  if (!/^\d{10}$/.test(phone)) {
    throw new Error('Invalid mobile number.');
  }

  if (
    password.length < 14 ||
    Buffer.byteLength(password, 'utf8') > 72
  ) {
    throw new Error(
      'Password must contain at least 14 characters and at most 72 bytes.'
    );
  }

  await migrate();

  await initializeMasterData();

  const existing = await db('users')
    .where({ email })
    .orWhere({ phone })
    .first();

  if (existing) {
    throw new Error(
      'An account with this email or phone already exists.'
    );
  }

  const passwordHash = await bcrypt.hash(password, 12);

  await db('users').insert({
    id: uid(),
    name,
    email,
    phone,
    password_hash: passwordHash,
    role: 'ADMIN',
    department_id: null,
    is_active: true,
    created_at: now(),
    updated_at: now(),
  });

  console.log('Administrator created successfully.');
}

createAdmin()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.destroy();
  });