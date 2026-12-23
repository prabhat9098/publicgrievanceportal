import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import supertest from 'supertest';
process.env.NODE_ENV='test';
process.env.DEMO_ADMIN_ENABLED='false';
process.env.DATABASE_URL='';
process.env.DATABASE_FILE=':memory:';
process.env.RENDER='false';
process.env.COOKIE_SECURE='false';
process.env.ADMIN_MFA='false';
process.env.SMS_PROVIDER='disabled';
process.env.OTP_PEPPER='test-only-pepper';

const {db,migrate,initializeMasterData}=await import('../src/db.js');
const {migrateGuardian}=await import('../src/guardianDb.js');
const {app}=await import('../src/app.js');
const csrf={'X-Grievance-Client':'web'};
const account={name:'Test Administrator',email:'new.admin@example.test',phone:'9000000088',password:'Unique-Test-Password!123'};
before(async()=>{await migrate();await migrateGuardian();await initializeMasterData()});
after(async()=>db.destroy());
test('fresh database: direct homepage, no browser challenge, protected management endpoints',async()=>{
 const client=supertest(app);
 const h=await client.get('/api/health');assert.equal(h.status,200);assert.equal(h.headers['www-authenticate'],undefined);
 const priv=await client.get('/api/overview');assert.equal(priv.status,401);assert.equal(priv.headers['www-authenticate'],undefined);
 assert.equal(Number((await db('users').count({n:'*'}).first())?.n),0);
 assert.equal((await client.post('/api/auth/login').set(csrf).send({email:account.email,password:account.password})).status,401);
});
test('manual administrator creation still works and remote setup is removed',async()=>{
 const client=supertest(app);
 assert.equal((await client.post('/api/auth/setup-admin').set(csrf).send(account)).status,404);
 const {createInitialAdmin}=await import('../src/adminSetup.js');
 await createInitialAdmin(account);
 await assert.rejects(()=>createInitialAdmin(account),/already exists/);
 const agent=supertest.agent(app);
 assert.equal((await agent.post('/api/auth/login').set(csrf).send({email:account.email,password:'wrong-password'})).status,401);
 const login=await agent.post('/api/auth/login').set(csrf).send({email:account.email.toUpperCase(),password:account.password});assert.equal(login.status,200);
 assert.equal(login.body.user.role,'ADMIN');
 assert.equal((await agent.get('/api/auth/me')).status,200);
 assert.equal((await agent.get('/api/overview')).status,200);
});
test('mock OTP never exposed on hosted Render',async()=>{
 process.env.RENDER='true';process.env.SMS_PROVIDER='mock';
 try{
 const r=await supertest(app).post('/api/auth/otp/request').set(csrf).send({phone:'9000000088'});
 assert.equal(r.status,503);assert.equal(r.body.devOtp,undefined);
 }finally{process.env.RENDER='false';process.env.SMS_PROVIDER='disabled'}
});
