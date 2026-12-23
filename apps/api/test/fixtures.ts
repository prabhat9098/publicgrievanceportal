import {db,now,uid} from '../src/db.js';
import {allocateNumber} from '../src/guardianDb.js';
import bcrypt from 'bcryptjs';
const categories=[['Grievance','#ef8a61'],['Request','#6a77f6'],['Suggestion','#23a785'],['Public Service','#a479dc'],['Welfare Scheme','#e8b34e']];
const departments=[['Social Justice','#6e72f1'],['Education','#37a5ba'],['Healthcare','#e67385'],['Public Works','#dbad5d'],['Revenue & Administration','#9079d6'],['Citizen Services','#53aa84']];
const types=[['General','#63758d'],['Priority','#ee9850'],['VIP','#9770cf'],['Senior Citizen','#40ae98'],['Special Assistance','#7586ec']];
const names=['Aarav Kulkarni','Meera Deshmukh','Rohan Patil','Sana Shaikh','Nikhil Joshi','Priya Sharma','Ishita Pawar','Aditya More','Neha Jadhav','Kabir Khan','Tanvi Naik','Omkar Bhosale','Aditi Kale','Farhan Ansari','Pooja Mehta','Ritesh Gawande','Shreya Rao','Imran Siddiqui','Vedant Chavan','Ananya Borkar','Zoya Pathan','Akash Nair','Diya Sethi','Atharva Sawant','Nisha Thakur','Rahul Pandey','Anjali Wagh','Aryan Qureshi'];
const subjects=['Request for disability assistance scheme','Scholarship application follow-up','Road repair in residential area','Public healthcare support request','Education fee assistance','Senior citizen pension inquiry','Request for administrative hearing','Public transport accessibility concern','Water supply maintenance request','Community center maintenance','School facilities improvement','Application for welfare benefit','District office service feedback','Medical reimbursement request','Certificate verification follow-up','Public grievance regarding street lighting','Request for documentation assistance','Accessibility ramp installation'];
const statuses=['Received','In Progress','Reviewed','Completed','Received','In Progress','Completed','Received','Reviewed','In Progress','Completed','Received','In Progress','Reviewed','Completed','Received','In Progress','Received','Reviewed','Completed'];

export async function seedDemo(){
  if(process.env.NODE_ENV!=='test'||process.env.DATABASE_FILE!==':memory:'||process.env.DATABASE_URL)throw new Error('Fixture requires a test-only in-memory database.');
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

export async function seedGuardian(){
  if(process.env.NODE_ENV!=='test'||process.env.DATABASE_FILE!==':memory:'||process.env.DATABASE_URL)throw new Error('Fixture requires a test-only in-memory database.');
  const admin=await db('users').where({role:'ADMIN'}).first();if(!admin)return;
  const officer=await db('users').where({role:'OFFICER'}).first();
  const demoRoles:[string,string,string][]=[
    ['Guardian Minister (Demo)','MINISTER','9000000011'],
    ['Private Assistant (Demo)','PA','9000000012'],
    ['Section Officer (Demo)','SECTION_OFFICER','9000000013'],
    ['Department Officer (Demo)','DEPARTMENT_OFFICER','9000000014'],
  ];
  for(const [name,role,phone] of demoRoles)if(!await db('users').where({phone}).first())await db('users').insert({id:uid(),name,email:null,phone,role,department_id:officer?.department_id||null,is_active:true,created_by:admin.id,created_at:now(),updated_at:now()});
  const records=await db('applications').select('id','direction','inward_no','outward_no').orderBy('created_at','asc');
  for(const item of records){
   const field=item.direction==='OUTWARD'?'outward_no':'inward_no';
   if(item[field])continue;
   await db.transaction(async tx=>{const number=await allocateNumber(tx,item.direction==='OUTWARD'?'outward':'inward');await tx('applications').where({id:item.id}).update({[field]:number});});
  }
  if(await db('references').first())return;
  const apps=await db('applications').orderBy('created_at','desc').limit(9);const types=['MLA','MP','EX_MLA','EX_MP','CORPORATOR','PARTY_OFFICE','DIGNITARY'];
  for(let i=0;i<apps.length;i++){
    const a=apps[i],when=now();
    await db('references').insert({id:uid(),application_id:a.id,reference_type:types[i%types.length],person_name:['Shri Sample Patil','Smt Example Deshmukh','Public Representative (Demo)'][i%3],designation:'Fictional demonstration reference',reference_number:`SAMPLE/REF/${i+1}`,reference_date:when.slice(0,10),remarks:'Demo reference record; not an actual public official.',document_id:null,created_by:admin.id,created_at:when,updated_at:when});
  }
}
