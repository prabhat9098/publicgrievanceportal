import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import supertest from 'supertest';
process.env.DATABASE_FILE=':memory:';
process.env.DATABASE_URL='';
process.env.RENDER='false';
process.env.COOKIE_SECURE='false';
process.env.ADMIN_MFA='false';
process.env.SEED_DEMO='true';
process.env.SEED_ADMIN_EMAIL='demo.admin@grievance.test';
process.env.SEED_ADMIN_PASSWORD='Demo@2026!';
process.env.NODE_ENV='test';
process.env.DEMO_ADMIN_ENABLED='false';
process.env.OTP_PEPPER='security-regression-test-only';
process.env.SMS_PROVIDER='mock';
const {seedDemo,seedGuardian}=await import('./fixtures.js');
const {db,migrate,uid,now}=await import('../src/db.js');
const {migrateGuardian}=await import('../src/guardianDb.js');
const {app}=await import('../src/app.js');
const {dispatchSms}=await import('../src/sms.js');
const csrf={'X-Grievance-Client':'web'};
const admin=supertest.agent(app),dept=supertest.agent(app);
let own:any, other:any, officer:any, docId:string;
before(async()=>{
 await migrate();await migrateGuardian();await migrate();await migrateGuardian();await seedDemo();await seedGuardian();
 assert.equal((await admin.post('/api/auth/login').set(csrf).send({email:'demo.admin@grievance.test',password:'Demo@2026!'})).status,200);
 officer=await db('users').where({role:'DEPARTMENT_OFFICER'}).first();
 own=await db('applications').where({department_id:officer.department_id}).first();
 other=await db('applications').whereNot({department_id:officer.department_id}).first();
 docId=uid();await db('documents').insert({id:docId,application_id:other.id,uploaded_by:officer.id,original_name:'synthetic.pdf',mime:'application/pdf',size:5,storage_key:'eoffice/nonexistent.pdf',sha256:'fake',created_at:now()});
 const otp=await dept.post('/api/auth/otp/request').set(csrf).send({phone:officer.phone});
 assert.equal(otp.status,200);assert.equal((await dept.post('/api/auth/otp/verify').set(csrf).send({phone:officer.phone,code:otp.body.devOtp})).status,200);
});
after(async()=>db.destroy());
test('record scope covers listing, detail, applicant, mutation, notes, attachments and reports',async()=>{
 const list=await dept.get('/api/applications?limit=100');assert.equal(list.status,200);assert.ok(list.body.data.length);assert.ok(list.body.data.every((r:any)=>r.department_id===officer.department_id));
 assert.equal((await dept.get('/api/applications/'+own.id)).status,200);
 assert.equal((await dept.get('/api/applications/'+other.id)).status,404);
 assert.equal((await dept.get('/api/applicants/'+other.applicant_id)).status,404);
 assert.equal((await dept.patch('/api/applications/'+other.id).set(csrf).send({version:other.version,status:'Completed'})).status,404);
 assert.equal((await dept.post('/api/applications/'+other.id+'/notes').set(csrf).send({body:'Unauthorized change'})).status,404);
 assert.equal((await dept.post('/api/applications/'+other.id+'/documents').set(csrf).attach('file',Buffer.from('%PDF-fake'),{filename:'test.pdf'})).status,404);
 assert.equal((await dept.get('/api/documents/'+docId+'/download')).status,404);
 const report=await dept.get('/api/reports/summary');assert.equal(report.status,200);assert.ok(report.body.data.cases.every((r:any)=>r.department_id===officer.department_id));
 const csv=await dept.get('/api/reports/export?format=csv');assert.equal(csv.status,200);assert.ok(!csv.text.includes(other.reference));
 const ov=await dept.get('/api/overview');assert.equal(ov.status,200);assert.ok(ov.body.latest.every((r:any)=>r.department_id===officer.department_id));assert.ok(ov.body.activity.every((a:any)=>!('before' in a)&&!('after' in a)&&!('before_json' in a)));
 const people=await dept.get('/api/users');assert.equal(people.status,200);assert.ok(people.body.data.every((u:any)=>!('email' in u)&&!('phone' in u)));
});
test('cross department related register writes denied',async()=>{
 assert.equal((await dept.post('/api/references').set(csrf).send({application_id:other.id,reference_type:'MLA',person_name:'Synthetic test'})).status,404);
 assert.equal((await dept.post('/api/dispatches').set(csrf).send({application_id:other.id,method:'PRINT',recipient:'Fake Office',subject:'Synthetic test',body:'Not authorized'})).status,404);
 assert.equal((await dept.post('/api/movements').set(csrf).send({application_id:other.id,to_user_id:officer.id,remarks:'Synthetic transfer'})).status,403);
 const r=await dept.get('/api/references');assert.equal(r.status,200);assert.ok(r.body.data.every((x:any)=>x.application_id!==other.id));
});
test('department officer requires a real department; invalid staff registration rejected',async()=>{
 assert.equal((await admin.post('/api/users').set(csrf).send({name:'Synthetic agent',phone:'9870010001',role:'DEPARTMENT_OFFICER',department_id:uid()})).status,422);
 assert.equal((await admin.post('/api/users').set(csrf).send({name:'Synthetic agent',phone:'9870010002',role:'DEPARTMENT_OFFICER'})).status,422);
 assert.equal((await admin.post('/api/users').set(csrf).send({name:'Synthetic agent',phone:'9870010003',role:'DEPARTMENT_OFFICER',department_id:officer.department_id})).status,201);
});
test('resend throttling and one-use OTP; admin cannot use staff OTP',async()=>{
 const r=await supertest(app).post('/api/auth/otp/request').set(csrf).send({phone:'9870010003'});assert.equal(r.status,200);
 const rate=await supertest(app).post('/api/auth/otp/request').set(csrf).send({phone:'9870010003'});assert.equal(rate.status,429);
 const a=await Promise.all([1,2].map(()=>supertest(app).post('/api/auth/otp/verify').set(csrf).send({phone:'9870010003',code:r.body.devOtp})));assert.deepEqual(a.map(x=>x.status).sort(),[200,401]);
 const adminOtp=await supertest(app).post('/api/auth/otp/request').set(csrf).send({phone:'9000000001'});assert.equal(adminOtp.status,200);assert.ok(!adminOtp.body.devOtp);
});
test('citizen cannot submit without purpose-bound OTP; invalid code cannot be replayed',async()=>{
 const phone='9870010111',payload={name:'Synthetic citizen',phone,subject:'Synthetic service request',description:'This is a synthetic service request used for tests.'};
 const noOtp=await supertest(app).post('/api/public/applications').set(csrf).send(payload);assert.equal(noOtp.status,422);
 const r=await supertest(app).post('/api/public/otp/request').set(csrf).send({phone});assert.equal(r.status,200);
 const wrong=r.body.devOtp==='111111'?'222222':'111111';
 assert.equal((await supertest(app).post('/api/public/applications').set(csrf).send({...payload,otp:wrong})).status,401);
 assert.equal((await supertest(app).post('/api/public/applications').set(csrf).send({...payload,otp:r.body.devOtp})).status,201);
 assert.equal((await supertest(app).post('/api/public/applications').set(csrf).send({...payload,otp:r.body.devOtp})).status,401);
});
test('idle session expires; outbox claims prevent duplicate SMS attempts',async()=>{
 const login=await db('sessions').where({user_id:officer.id}).first();await db('sessions').where({id:login.id}).update({last_seen_at:new Date(Date.now()-7200000).toISOString()});
 assert.equal((await dept.get('/api/overview')).status,401);
 const item=await db('notification_outbox').first();assert.ok(item);
 const result=await Promise.allSettled([dispatchSms(item.id),dispatchSms(item.id)]);
 assert.equal(result.filter(x=>x.status==='fulfilled').length,1);const sent=await db('notification_outbox').where({id:item.id}).first();assert.equal(sent.status,'simulated');assert.equal(sent.attempts,1);
});
test('optional local admin MFA requires a successful second step',async()=>{
 process.env.ADMIN_MFA='true';
 const client=supertest.agent(app),credentials={email:'demo.admin@grievance.test',password:'Demo@2026!'};
 const step=await client.post('/api/auth/login').set(csrf).send(credentials);assert.equal(step.status,200);assert.equal(step.body.mfaRequired,true);assert.equal((await client.get('/api/auth/me')).status,401);
 const complete=await client.post('/api/auth/login').set(csrf).send({...credentials,code:step.body.devOtp});assert.equal(complete.status,200);assert.equal((await client.get('/api/auth/me')).status,200);
 process.env.ADMIN_MFA='false';
});
