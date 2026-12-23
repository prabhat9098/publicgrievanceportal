import {test,after,before} from 'node:test';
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
process.env.SMS_PROVIDER='mock';
process.env.OTP_PEPPER='only-for-test-isolation';
process.env.NODE_ENV='test';
process.env.DEMO_ADMIN_ENABLED='false';
const {seedDemo,seedGuardian}=await import('./fixtures.js');
const {db,migrate}=await import('../src/db.js');
const {app}=await import('../src/app.js');
const {migrateGuardian}=await import('../src/guardianDb.js');
let agent:ReturnType<typeof supertest.agent>;
const csrf={'X-Grievance-Client':'web'};
before(async()=>{await migrate();await migrateGuardian();await seedDemo();await seedGuardian();agent=supertest.agent(app)});
after(async()=>{await db.destroy()});
test('health and user access are isolated',async()=>{
 const health=await supertest(app).get('/api/health');assert.equal(health.status,200);
 const noAuth=await supertest(app).get('/api/applications');assert.equal(noAuth.status,401);
 const badCsrf=await supertest(app).post('/api/auth/login').send({email:'demo.admin@grievance.test',password:'Demo@2026!'});assert.equal(badCsrf.status,403);
});
test('login, initial sample data, and role',async()=>{
 const login=await agent.post('/api/auth/login').set(csrf).send({email:'demo.admin@grievance.test',password:'Demo@2026!'});
 assert.equal(login.status,200);assert.equal(login.body.user.role,'ADMIN');
 const overview=await agent.get('/api/overview');assert.equal(overview.status,200);assert.equal(overview.body.stats.total,28);
 const lookups=await agent.get('/api/lookups');assert.ok(lookups.body.data.length>=10);
});
test('application creation and edit have recorded before/after',async()=>{
 const lookups=(await agent.get('/api/lookups')).body.data;
 const idFor=(kind:string)=>lookups.find((x:any)=>x.kind===kind).id;
 const create=await agent.post('/api/applications').set(csrf).send({direction:'INWARD',applicant:{name:'Test Citizen',phone:'9898989898',state:'Maharashtra',city:'Pune'},subject:'Test public service request',category_id:idFor('category'),department_id:idFor('department'),type_id:idFor('applicant_type'),priority:'High'});
 assert.equal(create.status,201,JSON.stringify(create.body));const a=create.body.data;assert.equal(a.status,'Received');
 const change=await agent.patch('/api/applications/'+a.id).set(csrf).send({version:a.version,status:'In Progress',priority:'Urgent'});
 assert.equal(change.status,200,JSON.stringify(change.body));
 const conflict=await agent.patch('/api/applications/'+a.id).set(csrf).send({version:a.version,status:'Completed'});assert.equal(conflict.status,409);
 const detail=await agent.get('/api/applications/'+a.id);assert.equal(detail.status,200);assert.ok(detail.body.data.history.some((e:any)=>e.action==='UPDATED'&&e.changes.includes('status')));
 const notes=await agent.post('/api/applications/'+a.id+'/notes').set(csrf).send({body:'The case is ready for review.'});assert.equal(notes.status,201);
 const audit=await agent.get('/api/audit?entity_type=note');assert.ok(audit.body.data.some((e:any)=>e.action==='CREATED'));
});
test('admin can create user and staff cannot edit case status',async()=>{
 const created=await agent.post('/api/users').set(csrf).send({name:'Test Desk Staff',phone:'9123456780',role:'STAFF'});assert.equal(created.status,201);
 const staff=supertest.agent(app);const otp=await staff.post('/api/auth/otp/request').set(csrf).send({phone:'9123456780'});assert.equal(otp.status,200);assert.match(otp.body.devOtp,/^\d{6}$/);
 const login=await staff.post('/api/auth/otp/verify').set(csrf).send({phone:'9123456780',code:otp.body.devOtp});assert.equal(login.status,200);assert.equal(login.body.user.role,'STAFF');
 const item=await agent.get('/api/applications?limit=1');const a=item.body.data[0];const denied=await staff.patch('/api/applications/'+a.id).set(csrf).send({version:a.version,status:'Completed'});assert.equal(denied.status,403);
 const deniedMaster=await staff.post('/api/lookups').set(csrf).send({kind:'category',name:'Not Allowed'});assert.equal(deniedMaster.status,403);
});
test('file validation blocks disallowed attachments',async()=>{
 const item=(await agent.get('/api/applications?limit=1')).body.data[0];const res=await agent.post('/api/applications/'+item.id+'/documents').set(csrf).attach('file',Buffer.from('not a pdf'),{filename:'fake.pdf',contentType:'application/pdf'});
 assert.equal(res.status,422);
});
