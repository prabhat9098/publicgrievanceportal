// Run explicitly, against the configured database only. Never seeds fictional records.
import {db,migrate,now,uid} from './db.js';
import {migrateGuardian} from './guardianDb.js';
import bcrypt from 'bcryptjs';
import {createUserSchema,parse} from './validation.js';
async function main(){
 if(process.env.SEED_DEMO==='true')throw new Error('Set SEED_DEMO=false before bootstrapping a real administrator.');
 if(process.env.NODE_ENV==='production'&&! /^(postgres(?:ql)?|mysql2?):\/\//.test(process.env.DATABASE_URL||''))throw new Error('Production bootstrap requires a persistent SQL connection URL.');
 const data=parse(createUserSchema,{name:process.env.BOOTSTRAP_ADMIN_NAME,email:process.env.BOOTSTRAP_ADMIN_EMAIL,phone:process.env.BOOTSTRAP_ADMIN_PHONE,password:process.env.BOOTSTRAP_ADMIN_PASSWORD,role:'ADMIN'});
 if(!data.email||!data.password||data.password.length<14)throw new Error('Provide administrator email and a strong password of at least 14 characters.');
 const email=data.email.toLowerCase(),password=data.password;
 await migrate();await migrateGuardian();
 await db.transaction(async tx=>{
  const counter=await tx('counters').where({key:'application'}).forUpdate().first();
  if(!counter)throw new Error('Counter unavailable.');
  if(await tx('users').where({role:'ADMIN'}).first())throw new Error('Administrator already exists. Use the existing admin account.');
  const timestamp=now();await tx('users').insert({id:uid(),name:data.name,email,phone:data.phone,password_hash:await bcrypt.hash(password,12),role:'ADMIN',is_active:true,created_at:timestamp,updated_at:timestamp});
 });
 console.log('Initial administrator created. Remove all BOOTSTRAP_ADMIN_* secrets from environment.');
}
main().catch(e=>{console.error('Bootstrap failed:',e.message);process.exitCode=1;}).finally(()=>db.destroy());
