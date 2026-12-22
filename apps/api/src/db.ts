import knex, {type Knex} from 'knex';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import dotenv from 'dotenv';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';

export const ROOT=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../../..');
dotenv.config({path:path.join(ROOT,'.env')});
const databaseUrl=process.env.DATABASE_URL?.trim();
const databaseClient=databaseUrl?.startsWith('mysql://')||databaseUrl?.startsWith('mysql2://')?'mysql2':'pg';
const file=process.env.DATABASE_FILE || path.join(ROOT,'apps/api/data/eoffice.sqlite');
if(!databaseUrl && file!==':memory:')fs.mkdirSync(path.dirname(file),{recursive:true});
export const db:Knex=knex(databaseUrl ? {
  client:databaseClient,connection:databaseUrl,pool:{min:0,max:5,acquireTimeoutMillis:15000}
}: {client:'better-sqlite3',connection:{filename:file},useNullAsDefault:true,pool:{min:1,max:1}});
export const isPostgres=!!databaseUrl&&databaseClient==='pg';
export const now=()=>new Date().toISOString();
export const uid=()=>randomUUID();

export async function migrate(){
  if(!await db.schema.hasTable('users'))await db.schema.createTable('users', t=>{
    t.string('id',36).primary();t.string('name',160).notNullable();t.string('email',250).unique();t.string('phone',24).unique();t.string('password_hash',300);t.string('role',24).notNullable().defaultTo('STAFF');t.string('department_id',36);t.boolean('is_active').notNullable().defaultTo(true);t.string('created_by',36);t.string('created_at',32).notNullable();t.string('updated_at',32).notNullable();t.string('last_login_at',32);
  });
  if(!await db.schema.hasTable('lookups'))await db.schema.createTable('lookups',t=>{
    t.string('id',36).primary();t.string('kind',30).notNullable();t.string('name',120).notNullable();t.string('description',300);t.string('color',20);t.boolean('is_active').notNullable().defaultTo(true);t.integer('sort_order').defaultTo(0);t.string('created_at',32).notNullable();t.string('updated_at',32).notNullable();t.unique(['kind','name']);t.index(['kind','is_active']);
  });
  if(!await db.schema.hasTable('applicants'))await db.schema.createTable('applicants',t=>{
    t.string('id',36).primary();t.string('name',180).notNullable();t.string('email',250);t.string('phone',24).notNullable().unique();t.string('dob',16);t.text('address');t.string('state',80);t.string('city',120);t.string('pincode',12);t.string('created_at',32).notNullable();t.string('updated_at',32).notNullable();
  });
  if(!await db.schema.hasTable('counters'))await db.schema.createTable('counters',t=>{t.string('key',40).primary();t.integer('value').notNullable().defaultTo(0)});
  if(!await db.schema.hasTable('applications'))await db.schema.createTable('applications',t=>{
    t.string('id',36).primary();t.string('reference',30).notNullable().unique();t.string('direction',12).notNullable().defaultTo('INWARD');t.string('applicant_id',36).notNullable();t.string('subject',240).notNullable();t.text('description');t.string('category_id',36);t.string('department_id',36);t.string('type_id',36);t.string('status',24).notNullable().defaultTo('Received');t.string('priority',12).notNullable().defaultTo('Normal');t.string('assigned_to',36);t.string('outward_to',180);t.string('outward_reference',80);t.string('letter_date',16);t.string('due_date',16);t.string('created_by',36).notNullable();t.integer('version').notNullable().defaultTo(1);t.boolean('is_archived').notNullable().defaultTo(false);t.string('created_at',32).notNullable();t.string('updated_at',32).notNullable();t.string('completed_at',32);t.index(['status','direction']);t.index('created_at');t.index('applicant_id');
  });
  if(!await db.schema.hasTable('notes'))await db.schema.createTable('notes',t=>{
    t.string('id',36).primary();t.string('application_id',36).notNullable();t.string('author_id',36).notNullable();t.text('body').notNullable();t.boolean('is_deleted').defaultTo(false);t.string('created_at',32).notNullable();t.string('updated_at',32).notNullable();t.index('application_id');
  });
  if(!await db.schema.hasTable('documents'))await db.schema.createTable('documents',t=>{
    t.string('id',36).primary();t.string('application_id',36).notNullable();t.string('uploaded_by',36).notNullable();t.string('original_name',220).notNullable();t.string('mime',90).notNullable();t.integer('size').notNullable();t.string('storage_key',500).notNullable();t.string('sha256',64).notNullable();t.boolean('is_deleted').defaultTo(false);t.string('created_at',32).notNullable();t.index('application_id');
  });
  if(!await db.schema.hasTable('audit_logs'))await db.schema.createTable('audit_logs',t=>{
    t.string('id',36).primary();t.string('actor_id',36);t.string('actor_name',160).notNullable();t.string('actor_role',24);t.string('action',45).notNullable();t.string('entity_type',40).notNullable();t.string('entity_id',36).notNullable();t.text('before_json');t.text('after_json');t.text('changes_json');t.string('ip',120);t.text('user_agent');t.string('request_id',36);t.string('created_at',32).notNullable();t.index('created_at');t.index(['entity_type','entity_id']);
  });
  if(!await db.schema.hasTable('sessions'))await db.schema.createTable('sessions',t=>{
    t.string('id',36).primary();t.string('token_hash',64).unique().notNullable();t.string('user_id',36).notNullable();t.string('expires_at',32).notNullable();t.string('revoked_at',32);t.string('created_at',32).notNullable();t.string('ip',120);t.index('user_id');
  });
  if(!await db.schema.hasTable('otp_challenges'))await db.schema.createTable('otp_challenges',t=>{
    t.string('id',36).primary();t.string('user_id',36).notNullable();t.string('phone',24).notNullable();t.string('digest',64).notNullable();t.string('expires_at',32).notNullable();t.integer('attempts').defaultTo(0);t.string('consumed_at',32);t.string('created_at',32).notNullable();t.index('phone');
  });
  if(!await db.schema.hasTable('notification_outbox'))await db.schema.createTable('notification_outbox',t=>{
    t.string('id',36).primary();t.string('application_id',36);t.string('channel',12).notNullable().defaultTo('SMS');t.string('recipient',24).notNullable();t.string('template_key',60).notNullable();t.text('message').notNullable();t.string('status',20).notNullable().defaultTo('draft');t.string('provider_id',140);t.text('error');t.integer('attempts').notNullable().defaultTo(0);t.string('created_by',36);t.string('created_at',32).notNullable();t.string('sent_at',32);t.index('created_at');
  });
  if(!await db.schema.hasColumn('sessions','last_seen_at'))await db.schema.alterTable('sessions',t=>t.string('last_seen_at',32));
  if(!await db.schema.hasColumn('otp_challenges','purpose'))await db.schema.alterTable('otp_challenges',t=>t.string('purpose',16).notNullable().defaultTo('legacy'));
  if(!await db.schema.hasTable('otp_throttle'))await db.schema.createTable('otp_throttle',t=>{t.string('key',50).primary();t.string('last_request_at',32).notNullable();});
  if(!await db.schema.hasColumn('notification_outbox','attempted_at'))await db.schema.alterTable('notification_outbox',t=>t.string('attempted_at',32));
  if(!await db('counters').where({key:'application'}).first())await db('counters').insert({key:'application',value:0});
}

const categories=[['Grievance','#ef8a61'],['Request','#6a77f6'],['Suggestion','#23a785'],['Public Service','#a479dc'],['Welfare Scheme','#e8b34e']];
const departments=[['Social Justice','#6e72f1'],['Education','#37a5ba'],['Healthcare','#e67385'],['Public Works','#dbad5d'],['Revenue & Administration','#9079d6'],['Citizen Services','#53aa84']];
const types=[['General','#63758d'],['Priority','#ee9850'],['VIP','#9770cf'],['Senior Citizen','#40ae98'],['Special Assistance','#7586ec']];
const names=['Aarav Kulkarni','Meera Deshmukh','Rohan Patil','Sana Shaikh','Nikhil Joshi','Priya Sharma','Ishita Pawar','Aditya More','Neha Jadhav','Kabir Khan','Tanvi Naik','Omkar Bhosale','Aditi Kale','Farhan Ansari','Pooja Mehta','Ritesh Gawande','Shreya Rao','Imran Siddiqui','Vedant Chavan','Ananya Borkar','Zoya Pathan','Akash Nair','Diya Sethi','Atharva Sawant','Nisha Thakur','Rahul Pandey','Anjali Wagh','Aryan Qureshi'];
const subjects=['Request for disability assistance scheme','Scholarship application follow-up','Road repair in residential area','Public healthcare support request','Education fee assistance','Senior citizen pension inquiry','Request for administrative hearing','Public transport accessibility concern','Water supply maintenance request','Community center maintenance','School facilities improvement','Application for welfare benefit','District office service feedback','Medical reimbursement request','Certificate verification follow-up','Public grievance regarding street lighting','Request for documentation assistance','Accessibility ramp installation'];
const statuses=['Received','In Progress','Reviewed','Completed','Received','In Progress','Completed','Received','Reviewed','In Progress','Completed','Received','In Progress','Reviewed','Completed','Received','In Progress','Received','Reviewed','Completed'];

export async function seedDemo(){
  if(process.env.SEED_DEMO!=='true')return;
  if(process.env.NODE_ENV==='production')throw new Error('Demo seeding prohibited in production.');
  const email=(process.env.SEED_ADMIN_EMAIL||'demo.admin@grievance.test').trim().toLowerCase();
  const password=process.env.SEED_ADMIN_PASSWORD;
  if(!password || password.length<10)throw new Error('SEED_ADMIN_PASSWORD must be set to at least 10 characters when SEED_DEMO=true');
  if(!await db('lookups').first('id')){
    let sort=0;
    for(const [kind,values] of [['category',categories],['department',departments],['applicant_type',types]] as const){
      for(const [name,color] of values){await db('lookups').insert({id:uid(),kind,name,color,sort_order:++sort,is_active:true,created_at:now(),updated_at:now()});}
    }
  }
  let admin=await db('users').where({email}).first();
  if(!admin&&email==='demo.admin@grievance.test'){
    const legacy=await db('users').where({email:'demo.admin@eoffice.test',name:'Samir Patil (Demo)',phone:'9000000001',role:'ADMIN'}).first();
    if(legacy){await db('users').where({id:legacy.id}).update({email,updated_at:now()});admin=await db('users').where({id:legacy.id}).first();}
  }
  if(!admin){
    const id=uid(); await db('users').insert({id,name:'Samir Patil (Demo)',email,phone:'9000000001',password_hash:await bcrypt.hash(password,12),role:'ADMIN',is_active:true,created_at:now(),updated_at:now()});
    admin=await db('users').where({id}).first();
  }
  if(!await db('users').where({role:'STAFF'}).first()){
    const deps=await db('lookups').where({kind:'department'});
    await db('users').insert([
      {id:uid(),name:'Riya Deshpande',email:'riya@grievance.test',phone:'9000000002',role:'STAFF',department_id:deps[0]?.id,is_active:true,created_by:admin.id,created_at:now(),updated_at:now()},
      {id:uid(),name:'Arjun Mehta',email:'arjun@grievance.test',phone:'9000000003',role:'OFFICER',department_id:deps[2]?.id,is_active:true,created_by:admin.id,created_at:now(),updated_at:now()},
      {id:uid(),name:'Isha Rao',email:'isha@grievance.test',phone:'9000000004',role:'VIEWER',department_id:deps[1]?.id,is_active:true,created_by:admin.id,created_at:now(),updated_at:now()}
    ]);
  }
  if(await db('applications').first('id'))return;
  const cats=await db('lookups').where({kind:'category'}),deps=await db('lookups').where({kind:'department'}),typesDb=await db('lookups').where({kind:'applicant_type'});
  const staff=await db('users').whereIn('role',['STAFF','OFFICER']);
  await db('counters').where({key:'application'}).update({value:names.length});
  for(let i=0;i<names.length;i++){
    const day=new Date(Date.now()-(i*0.86+Math.floor(i/5))*86400000).toISOString();
    const person=uid(), app=uid(),year=new Date(day).getFullYear();
    await db('applicants').insert({id:person,name:names[i],email:`applicant${i+1}@example.test`,phone:`98${String(10000000+i*371).padStart(8,'0')}`,dob:`${1980+i%19}-0${i%9+1}-12`,address:`${101+i} Model Residency, Civil Lines`,state:'Maharashtra',city:i%3===0?'Satara':i%3===1?'Karad':'Wai',pincode:'415001',created_at:day,updated_at:day});
    const status=statuses[i%statuses.length];
    await db('applications').insert({id:app,reference:`EO-${year}-${String(i+1).padStart(4,'0')}`,direction:i%6===0?'OUTWARD':'INWARD',applicant_id:person,subject:subjects[i%subjects.length],description:'Citizen request registered for review and appropriate administrative action. All details in this demonstration are fictional.',category_id:cats[i%cats.length].id,department_id:deps[i%deps.length].id,type_id:typesDb[i%typesDb.length].id,status,priority:i%7===0?'Urgent':i%4===0?'High':'Normal',assigned_to:staff[i%staff.length]?.id,outward_to:i%6===0?'District Coordination Office':null,created_by:admin.id,created_at:day,updated_at:day,completed_at:status==='Completed'?day:null,version:1});
    await db('audit_logs').insert({id:uid(),actor_id:admin.id,actor_name:admin.name,actor_role:'ADMIN',action:'CREATED',entity_type:'application',entity_id:app,after_json:JSON.stringify({subject:subjects[i%subjects.length],status,reference:`EO-${year}-${String(i+1).padStart(4,'0')}`}),changes_json:JSON.stringify(['subject','status','reference']),created_at:day});
  }
}
