import {test,before,after} from 'node:test';
import assert from 'node:assert/strict';
import supertest from 'supertest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const uploadDir=fs.mkdtempSync(path.join(os.tmpdir(),'grievance-upload-test-'));
process.env.UPLOAD_DIR=uploadDir;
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
process.env.OTP_PEPPER='guardian-tests-private-pepper';
process.env.SMS_PROVIDER='mock';
const {seedDemo,seedGuardian}=await import('./fixtures.js');
const {db,migrate}=await import('../src/db.js');
const {migrateGuardian}=await import('../src/guardianDb.js');
const {app}=await import('../src/app.js');
const csrf={'X-Grievance-Client':'web'};
let admin:ReturnType<typeof supertest.agent>;
let sampleId:string;
before(async()=>{await migrate();await migrateGuardian();await seedDemo();await seedGuardian();admin=supertest.agent(app);const login=await admin.post('/api/auth/login').set(csrf).send({email:'demo.admin@grievance.test',password:'Demo@2026!'});assert.equal(login.status,200,JSON.stringify(login.body));const first=await admin.get('/api/applications?limit=1');sampleId=first.body.data[0].id});
after(async()=>{await db.destroy();fs.rmSync(uploadDir,{recursive:true,force:true})});

test('citizen creates an inward record, receives private receipt, and can track only with token',async()=>{
 const req={name:'Demo Public Applicant',phone:'9870000199',subject:'Community water pipeline restoration request',description:'Water supply is unavailable in our fictional demonstration neighborhood.',language:'mr'};
 const otp=await supertest(app).post('/api/public/otp/request').set(csrf).send({phone:req.phone});assert.equal(otp.status,200);
 const create=await supertest(app).post('/api/public/applications').set(csrf).send({...req,otp:otp.body.devOtp});
 assert.equal(create.status,201,JSON.stringify(create.body));assert.match(create.body.data.inward_no,/^IN-SAT-\d{4}-\d{5}$/);
 assert.ok(create.body.data.trackingToken.length>30);
 const appId=create.body.data.id;
 const rejected=await supertest(app).post('/api/public/track').set(csrf).send({application_id:appId,trackingToken:'invalid-token-that-is-long-enough-to-pass-validation'});assert.equal(rejected.status,404);
 const tracked=await supertest(app).post('/api/public/track').set(csrf).send({application_id:appId,trackingToken:create.body.data.trackingToken});assert.equal(tracked.status,200);assert.equal(tracked.body.data.status,'Received');
 const privatePhone=JSON.stringify(tracked.body);assert.ok(!privatePhone.includes('9870000199'));
 const outbox=await db('notification_outbox').where({application_id:appId}).first();assert.match(outbox.message,/जन शिकायत पोर्टल/);
});

test('reference registration is audited and appears in reference list',async()=>{
 const created=await admin.post('/api/references').set(csrf).send({application_id:sampleId,reference_type:'MLA',person_name:'Fictional Representative',reference_number:'TEST/2026/77',remarks:'Test note only'});
 assert.equal(created.status,201,JSON.stringify(created.body));
 const get=await admin.get('/api/references?reference_type=MLA');assert.equal(get.status,200);assert.ok(get.body.data.some((x:any)=>x.id===created.body.data.id));
 const log=await admin.get('/api/audit?entity_type=reference');assert.ok(log.body.data.some((x:any)=>x.entity_id===created.body.data.id));
});

test('file movement requires acknowledgement and records both transactions',async()=>{
 const users=await admin.get('/api/users?limit=100');const pa=users.body.data.find((x:any)=>x.role==='PA');assert.ok(pa);
 const first=await admin.post('/api/movements').set(csrf).send({application_id:sampleId,to_user_id:pa.id,remarks:'Forward to PA for review and action',note_type:'FOR_ACTION'});
 assert.equal(first.status,201,JSON.stringify(first.body));
 const duplicate=await admin.post('/api/movements').set(csrf).send({application_id:sampleId,to_user_id:pa.id,remarks:'Forward again',note_type:'FOR_ACTION'});assert.equal(duplicate.status,409);
 const acknowledged=await admin.post('/api/movements/'+first.body.data.id+'/acknowledge').set(csrf).send({note:'Received in office'});assert.equal(acknowledged.status,200);assert.equal(acknowledged.body.data.status,'ACKNOWLEDGED');
 const history=await admin.get('/api/audit?entity_type=movement');assert.ok(history.body.data.some((x:any)=>x.action==='ACKNOWLEDGED'));
});

test('printed dispatch supports outward register and Excel export',async()=>{
 const added=await admin.post('/api/dispatches').set(csrf).send({application_id:sampleId,method:'PRINT',recipient:'Demo District Office',subject:'Request response',body:'Please review the attached fictional request.'});
 assert.equal(added.status,201,JSON.stringify(added.body));assert.match(added.body.data.dispatch_no,/^DSP-SAT-/);
 const printed=await admin.post('/api/dispatches/'+added.body.data.id+'/printed').set(csrf).send({});assert.equal(printed.status,200);assert.equal(printed.body.data.status,'PRINTED');
 const report=await admin.get('/api/reports/summary');assert.equal(report.status,200);assert.ok(report.body.data.stats.total>=28);
 const xlsx=await admin.get('/api/reports/export?format=xlsx&lang=mr').buffer(true).parse((res,cb)=>{const bytes:Buffer[]=[];res.on('data',(x:Buffer)=>bytes.push(x));res.on('end',()=>cb(null,Buffer.concat(bytes)));});assert.equal(xlsx.status,200);assert.equal((xlsx.body as Buffer).subarray(0,2).toString('ascii'),'PK');
});

test('minister account can read but all mutating APIs reject',async()=>{
 const viewer=supertest.agent(app);
 const otp=await viewer.post('/api/auth/otp/request').set(csrf).send({phone:'9000000011'});assert.equal(otp.status,200);assert.match(otp.body.devOtp,/^\d{6}$/);
 const login=await viewer.post('/api/auth/otp/verify').set(csrf).send({phone:'9000000011',code:otp.body.devOtp});assert.equal(login.status,200);assert.equal(login.body.user.role,'MINISTER');
 const read=await viewer.get('/api/reports/summary');assert.equal(read.status,200);
 const forbidden=await viewer.post('/api/references').set(csrf).send({application_id:sampleId,reference_type:'MLA',person_name:'Cannot Create'});assert.equal(forbidden.status,403);
 const mutate=await viewer.post('/api/dispatches').set(csrf).send({application_id:sampleId,method:'PRINT',recipient:'test',subject:'test',body:'test'});assert.equal(mutate.status,403);
});

test('citizen initial attachments are atomic; invalid file rolls back and retry is idempotent',async()=>{
 const phone='9870000288',input={name:'Fictional Attachment Test',phone,subject:'Document attachment test',description:'Fictional application for testing supporting documentation.',submissionToken:'a'.repeat(64)};
 const otp=await supertest(app).post('/api/public/otp/request').set(csrf).send({phone});
 assert.equal(otp.status,200);
 const payload=JSON.stringify({...input,otp:otp.body.devOtp});
 const request=()=>supertest(app).post('/api/public/applications').set(csrf).field('payload',payload);
 const bad=await request().attach('documents',Buffer.from('%PDF-1.4 test document'),'first.pdf').attach('documents',Buffer.from('invalid bytes'),'bad.pdf');
 assert.equal(bad.status,422,JSON.stringify(bad.body));
 assert.equal(await db('applicants').where({phone}).first(),undefined);
 assert.equal(fs.readdirSync(uploadDir).length,0);
 const created=await request().attach('documents',Buffer.from('%PDF-1.4 test document'),'first.pdf').attach('documents',Buffer.from('%PDF-1.4 second test document'),'second.pdf');
 assert.equal(created.status,201,JSON.stringify(created.body));const id=created.body.data.id;
 assert.equal((await db('documents').where({application_id:id})).length,2);
 const retry=await request().attach('documents',Buffer.from('%PDF-1.4 test document'),'first.pdf');
 assert.equal(retry.status,201);assert.equal(retry.body.data.id,id);assert.equal((await db('documents').where({application_id:id})).length,2);
});
