import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { db, now, uid } from './db.js';
import { parse } from './validation.js';

const schema = z.object({
  name: z.string().trim().min(2).max(160),
  email: z.email().max(250).transform(s => s.toLowerCase()),
  phone: z.string().regex(/^\d{10}$/),
  password: z.string().min(14).refine(p => Buffer.byteLength(p, 'utf8') <= 72, 'Password exceeds 72 UTF-8 bytes'),
}).strict();

export async function createInitialAdmin(input: unknown) {
  const data = parse(schema, input);
  const password_hash = await bcrypt.hash(data.password, 12);
  return db.transaction(async tx => {
    // The existing application counter acts as a transaction lock across setup requests.
    const lock = await tx('counters').where({key:'application'}).forUpdate().first();
    if (!lock) throw Object.assign(new Error('Database is not initialized.'), {status:503});
    if (await tx('users').where({role:'ADMIN'}).first())
      throw Object.assign(new Error('An administrator already exists. Sign in with that account.'), {status:409});
    if (await tx('users').whereRaw('lower(email) = ?', [data.email]).orWhere({phone:data.phone}).first())
      throw Object.assign(new Error('An account already uses that email or phone.'), {status:409});
    const timestamp = now(), id = uid();
    await tx('users').insert({id, name:data.name, email:data.email, phone:data.phone, password_hash, role:'ADMIN', department_id:null, is_active:true, created_at:timestamp, updated_at:timestamp});
    await tx('audit_logs').insert({id:uid(), actor_id:id, actor_name:data.name, actor_role:'ADMIN', action:'INITIAL_ADMIN_CREATED', entity_type:'user', entity_id:id, created_at:timestamp});
    return {id};
  });
}
