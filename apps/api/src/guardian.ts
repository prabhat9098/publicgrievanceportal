import {Router,type Request} from 'express';
import {rateLimit} from 'express-rate-limit';
import multer from 'multer';
import {randomBytes} from 'node:crypto';
import {z} from 'zod';
import {db,now,uid,evaluationMode} from './db.js';
import {allocateNumber,indiaDay,indiaYear} from './guardianDb.js';
import {allowed,actor,audit,sha} from './security.js';
import {parse,id} from './validation.js';
import {queueSms,sendSms} from './sms.js';
import {discardFile,readFile,saveFile} from './storage.js';
import {excelReport} from './reportXlsx.js';

import {scopeApplications,requireApplication,assertDepartment,scoped} from './access.js';
import {requestOtp,consumeOtp} from './otp.js';
export const publicGuardian=Router();
export const protectedGuardian=Router();
const fail=(status:number,message:string)=>Object.assign(new Error(message),{status});
const text=(max:number)=>z.string().trim().max(max);
const date=z.union([z.iso.date(),z.literal('')]);
const clerk=allowed('ADMIN','OFFICER','STAFF','PA','SECTION_OFFICER','DEPARTMENT_OFFICER');
const transferRole=allowed('ADMIN','OFFICER','PA','SECTION_OFFICER','DEPARTMENT_OFFICER');
const manager=allowed('ADMIN','OFFICER','PA','SECTION_OFFICER');
const upload=multer({storage:multer.memoryStorage(),limits:{fileSize:8*1024*1024,files:1}});
const initialUpload=multer({storage:multer.memoryStorage(),limits:{fileSize:8*1024*1024,files:5,fields:1,fieldSize:160*1024,parts:6}}).array('documents',5);
const pubLimiter=rateLimit({windowMs:15*60_000,limit:24,standardHeaders:'draft-8',legacyHeaders:false,message:{message:'Too many requests. Try again later.'}});
const publicSchema=z.object({name:z.string().trim().min(2).max(160),phone:z.string().regex(/^\d{10}$/),email:z.union([z.email(),z.literal('')]).optional(),subject:z.string().trim().min(5).max(240),description:z.string().trim().min(10).max(3000),department_id:id.optional(),category_id:id.optional(),type_id:id.optional(),address:text(500).optional(),city:text(100).optional(),pincode:z.union([z.string().regex(/^\d{6}$/),z.literal('')]).optional(),language:z.enum(['en','hi','mr']).optional(),otp:z.string().regex(/^\d{6}$/),submissionToken:z.string().regex(/^[A-Za-z0-9_-]{40,100}$/).optional()}).strict();
const reftypes=['MLA','MP','EX_MLA','EX_MP','CORPORATOR','PARTY_OFFICE','DIGNITARY'] as const;
const referenceSchema=z.object({application_id:id,reference_type:z.enum(reftypes),person_name:z.string().trim().min(2).max(150),designation:text(150).optional(),reference_number:text(100).optional(),reference_date:date.optional(),remarks:text(3000).optional(),document_id:id.optional().nullable()}).strict();
const moveSchema=z.object({application_id:id,to_user_id:id,note_type:z.enum(['FOR_ACTION','FOR_APPROVAL','FOR_INFORMATION']).default('FOR_ACTION'),remarks:z.string().trim().min(3).max(2500),due_date:date.optional()}).strict();
const dispatchSchema=z.object({application_id:id,method:z.enum(['SMS','EMAIL','PRINT']),recipient:z.string().trim().min(4).max(240),subject:z.string().trim().min(3).max(240),body:z.string().trim().min(5).max(5000)}).strict();
const integer=(v:unknown,d:number,max:number)=>Number.isSafeInteger(Number(v))?Math.min(max,Math.max(1,Number(v))):d;
const pageInfo=(req:Request)=>({page:integer(req.query.page,1,500),limit:integer(req.query.limit,15,100)});
async function list(query:any,req:Request){const {page,limit}=pageInfo(req);const count=Number((await query.clone().clearSelect().clearOrder().count({n:'*'}).first())?.n||0);const data=await query.limit(limit).offset((page-1)*limit);return {data,pagination:{page,limit,total:count,pages:Math.ceil(count/limit)}};}
async function applicationExists(tx:any,appId:string){const row=await tx('applications').where({id:appId,is_archived:false}).forUpdate().first();if(!row)throw fail(404,'Application not found.');return row;}
async function lookupId(tx:any,kind:string,requested?:string){if(requested){const found=await tx('lookups').where({id:requested,kind,is_active:true}).first();if(!found)throw fail(422,`Invalid ${kind}.`);return found.id;}const first=await tx('lookups').where({kind,is_active:true}).orderBy('sort_order','asc').first();if(!first)throw fail(503,`No ${kind} configured. Contact the office.`);return first.id;}
function safePublicAudit(tx:any,req:Request,applicationId:string,action:string,payload:object){return tx('audit_logs').insert({id:uid(),actor_name:'Citizen self-service',actor_role:'PUBLIC',actor_id:null,entity_type:'application',entity_id:applicationId,action,before_json:null,after_json:JSON.stringify(payload),changes_json:JSON.stringify(Object.keys(payload)),ip:req.ip?.slice(0,120),user_agent:req.get('user-agent')?.slice(0,400),request_id:(req as any).requestId,created_at:now()});}
async function validReceipt(appId:string,token:string){if(!/^[\w-]{30,100}$/.test(token))return false;return !!await db('citizen_receipts').where({application_id:appId,token_hash:sha(token)}).first();}

// The public portal never exposes the internal applicant directory or staff audit history.
publicGuardian.get('/config',(_req,res)=>res.json({demo:process.env.NODE_ENV!=='production',evaluationMode}));
publicGuardian.get('/lookups',async(_req,res)=>res.json({data:await db('lookups').where({is_active:true}).whereIn('kind',['department','category','applicant_type']).select('id','kind','name').orderBy('sort_order')}));
publicGuardian.post('/otp/request',pubLimiter,async(req,res)=>{
 const input=parse(z.object({phone:z.string().regex(/^\d{10}$/),language:z.enum(['en','hi','mr']).optional()}),req.body);
 res.json(await requestOtp(input.phone,'citizen',null,input.language));
});
publicGuardian.post('/applications',pubLimiter,(req,res,next)=>{if(req.is('multipart/form-data'))return initialUpload(req,res,next);next();},async(req,res)=>{
 let payload=req.body;
 if(req.is('multipart/form-data')){try{payload=JSON.parse(req.body.payload);}catch{throw fail(422,'Invalid application payload.');}}
 const input=parse(publicSchema,payload),receipt=input.submissionToken||randomBytes(32).toString('base64url');
 const files=(req.files||[]) as Express.Multer.File[],stored:string[]=[];
 let saved;
 try{saved=await db.transaction(async tx=>{
  const previous=async()=>await tx('citizen_receipts as r').join('applications as a','a.id','r.application_id').join('applicants as p','p.id','a.applicant_id').where('r.token_hash',sha(receipt)).where('p.phone',input.phone).select('a.id','a.reference','a.inward_no','a.status','a.created_at').first();
  if(input.submissionToken){const record=await previous();if(record)return record;}
  if(!await consumeOtp(tx,input.phone,'citizen',input.otp)){return input.submissionToken?await previous()||null:null;}

  const category_id=await lookupId(tx,'category',input.category_id),department_id=await lookupId(tx,'department',input.department_id),type_id=await lookupId(tx,'applicant_type',input.type_id);
  let applicant=await tx('applicants').where({phone:input.phone}).first();
  if(applicant&&applicant.name.trim().toLowerCase()!==input.name.trim().toLowerCase())throw fail(409,'This mobile number already belongs to an applicant. Contact the office to register on their behalf.');
  if(!applicant){const applicantId=uid();await tx('applicants').insert({id:applicantId,name:input.name,phone:input.phone,email:input.email||null,address:input.address||null,city:input.city||null,pincode:input.pincode||null,state:'Maharashtra',created_at:now(),updated_at:now()});applicant={id:applicantId};}
  const sequence=await tx('counters').where({key:'application'}).forUpdate().first();if(!sequence)throw fail(503,'Office register unavailable.');await tx('counters').where({key:'application'}).update({value:sequence.value+1});
  const idValue=uid(),stamp=now(),reference=`EO-${indiaYear()}-${String(sequence.value+1).padStart(4,'0')}`,inward_no=await allocateNumber(tx,'inward');
  const doc={id:idValue,reference,inward_no,direction:'INWARD',source_type:'ONLINE',preferred_language:input.language||'en',applicant_id:applicant.id,subject:input.subject,description:input.description,department_id,category_id,type_id,status:'Received',priority:'Normal',created_by:'CITIZEN',created_at:stamp,updated_at:stamp,version:1,is_archived:false};
  await tx('applications').insert(doc);await tx('citizen_receipts').insert({id:uid(),application_id:idValue,token_hash:sha(receipt),created_at:stamp});
  for(const file of files){const meta=await saveFile(file.buffer);stored.push(meta.key);await tx('documents').insert({id:uid(),application_id:idValue,uploaded_by:'CITIZEN',original_name:file.originalname.replace(/[\\/\x00-\x1f]/g,'_').slice(0,220),mime:meta.mime,size:meta.size,storage_key:meta.key,sha256:meta.sha256,is_deleted:false,created_at:stamp});}
  await safePublicAudit(tx,req,idValue,'CITIZEN_SUBMITTED',{reference,inward_no,subject:input.subject});
  await queueSms(tx,doc,input.phone,'CITIZEN','submitted');return {id:idValue,reference,inward_no,status:'Received',created_at:stamp};
 });}catch(e){await Promise.allSettled(stored.map(discardFile));throw e;}
 if(!saved)throw fail(401,'Incorrect or expired verification code. Request a new code.');
 res.status(201).json({data:{...saved,trackingToken:receipt},message:'Application received. Keep the tracking token private.'});
});
publicGuardian.post('/track',pubLimiter,async(req,res)=>{
 const data=parse(z.object({application_id:id,trackingToken:z.string().min(30).max(100)}).strict(),req.body);
 if(!await validReceipt(data.application_id,data.trackingToken))throw fail(404,'Tracking information was not found.');
 const item=await db('applications').where({id:data.application_id}).first();if(!item)throw fail(404,'Application not found.');
 res.json({data:{reference:item.reference,inward_no:item.inward_no,subject:item.subject,status:item.status,created_at:item.created_at,updated_at:item.updated_at,completed_at:item.completed_at,department_name:(await db('lookups').where({id:item.department_id}).first())?.name||'',due_date:item.due_date}});
});
publicGuardian.post('/applications/:id/documents',pubLimiter,async(req,res,next)=>{
 const appId=parse(id,req.params.id);if(!await validReceipt(appId,String(req.get('x-tracking-token')||'')))throw fail(403,'Invalid tracking token.');
 if(!await db('applications').where({id:appId,is_archived:false}).whereNotIn('status',['Completed','Rejected']).first())throw fail(404,'Application unavailable for document uploads.');next();
},upload.single('file'),async(req,res)=>{
 const appId=parse(id,req.params.id),token=String(req.get('x-tracking-token')||'');if(!await validReceipt(appId,token))throw fail(403,'Invalid tracking token.');if(!req.file)throw fail(422,'Choose a document to upload.');
 const meta=await saveFile(req.file.buffer);const doc={id:uid(),application_id:appId,uploaded_by:'CITIZEN',original_name:req.file.originalname.replace(/[\\/\x00-\x1f]/g,'_').slice(0,220),mime:meta.mime,size:meta.size,storage_key:meta.key,sha256:meta.sha256,is_deleted:false,created_at:now()};
 try{await db.transaction(async tx=>{const record=await applicationExists(tx,appId);if(['Completed','Rejected'].includes(record.status))throw fail(409,'Application is closed.');const quota=await tx('documents').where({application_id:appId,is_deleted:false}).count({n:'*'}).sum({bytes:'size'}).first();if(Number(quota?.n)>=30||Number(quota?.bytes||0)+doc.size>100*1024*1024)throw fail(422,'Application attachment quota reached.');await tx('documents').insert(doc);await safePublicAudit(tx,req,appId,'CITIZEN_DOCUMENT_UPLOADED',{document_id:doc.id,filename:doc.original_name});});}catch(e){await discardFile(meta.key);throw e;}
 res.status(201).json({data:{id:doc.id,original_name:doc.original_name,size:doc.size}});
});

protectedGuardian.get('/references',async(req,res)=>{const q=scopeApplications(db('references as r').join('applications as a','a.id','r.application_id').select('r.*','a.reference as application_reference','a.subject as application_subject','a.status as application_status').orderBy('r.created_at','desc').where('a.is_archived',false),actor(req),'a.department_id');if(req.query.application_id)q.where('r.application_id',String(req.query.application_id));if(req.query.reference_type)q.where('r.reference_type',String(req.query.reference_type));if(req.query.search)q.where(b=>b.where('r.person_name','like',`%${String(req.query.search).slice(0,80)}%`).orWhere('r.reference_number','like',`%${String(req.query.search).slice(0,80)}%`));res.json(await list(q,req));});
protectedGuardian.post('/references',clerk,async(req,res)=>{
 const input=parse(referenceSchema,req.body);const record={id:uid(),...input,created_by:actor(req).id,created_at:now(),updated_at:now()};
 await db.transaction(async tx=>{await requireApplication(req,input.application_id,tx,true);if(input.document_id&&!await tx('documents').where({id:input.document_id,application_id:input.application_id,is_deleted:false}).first())throw fail(422,'The reference letter must belong to this application.');await tx('references').insert(record);await audit(tx,req,'reference',record.id,'CREATED',null,record);await audit(tx,req,'application',input.application_id,'REFERENCE_ADDED',null,{reference_id:record.id,reference_type:record.reference_type});});res.status(201).json({data:record});
});
protectedGuardian.patch('/references/:id',clerk,async(req,res)=>{
 const key=parse(id,req.params.id),patch=parse(referenceSchema.omit({application_id:true}).partial().strict(),req.body);if(!Object.keys(patch).length)throw fail(422,'Nothing to update.');
 const updated=await db.transaction(async tx=>{const before=await tx('references').where({id:key}).first();if(!before)throw fail(404,'Reference not found.');await requireApplication(req,before.application_id,tx,true);if(patch.document_id&&!await tx('documents').where({id:patch.document_id,application_id:before.application_id,is_deleted:false}).first())throw fail(422,'Invalid reference document.');await tx('references').where({id:key}).update({...patch,updated_at:now()});const after=await tx('references').where({id:key}).first();await audit(tx,req,'reference',key,'UPDATED',before,after);return after;});res.json({data:updated});
});

protectedGuardian.get('/movements',async(req,res)=>{const q=scopeApplications(db('file_movements as m').join('applications as a','a.id','m.application_id').leftJoin('users as f','f.id','m.from_user_id').leftJoin('users as u','u.id','m.to_user_id').select('m.*','a.reference as application_reference','a.subject as application_subject','f.name as from_name','u.name as to_name').orderBy('m.created_at','desc').where('a.is_archived',false),actor(req),'a.department_id');if(req.query.application_id)q.where('m.application_id',String(req.query.application_id));if(req.query.status)q.where('m.status',String(req.query.status));res.json(await list(q,req));});
protectedGuardian.post('/movements',transferRole,async(req,res)=>{
 const input=parse(moveSchema,req.body);if(actor(req).role==='DEPARTMENT_OFFICER'&&actor(req).department_id){const app=await db('applications').where({id:input.application_id}).first();if(app?.department_id!==actor(req).department_id)throw fail(403,'You may transfer only files belonging to your department.');}
 const record=await db.transaction(async tx=>{const app=await requireApplication(req,input.application_id,tx,true);const to=await tx('users').where({id:input.to_user_id,is_active:true}).first();if(!to||!['PA','SECTION_OFFICER','DEPARTMENT_OFFICER'].includes(to.role))throw fail(422,'Select an active PA, Section Officer or Department Officer.');
  if(to.id===actor(req).id)throw fail(422,'Select another officer.');if(to.role==='DEPARTMENT_OFFICER'){if(!to.department_id)throw fail(422,'Destination officer has no department.');assertDepartment(actor(req),to.department_id);}
  const department_id=to.role==='DEPARTMENT_OFFICER'?to.department_id:app.department_id;
  const previous=await tx('file_movements').where({application_id:app.id,status:'PENDING'}).first();if(previous)throw fail(409,'There is an unacknowledged file transfer. Acknowledge it before moving again.');
  const row={id:uid(),...input,from_user_id:actor(req).id,status:'PENDING',created_at:now()};await tx('file_movements').insert(row);const written=await tx('applications').where({id:app.id,version:app.version}).update({department_id,assigned_to:to.id,due_date:input.due_date||app.due_date,updated_at:now(),version:app.version+1});if(!written)throw fail(409,'Someone else updated the file. Refresh before transferring.');await audit(tx,req,'movement',row.id,'CREATED',null,row);await audit(tx,req,'application',app.id,'FILE_TRANSFERRED',app,{...app,department_id,assigned_to:to.id,due_date:input.due_date||app.due_date,version:app.version+1});return row;
 });res.status(201).json({data:record});
});
protectedGuardian.post('/movements/:id/acknowledge',transferRole,async(req,res)=>{
 const key=parse(id,req.params.id),input=parse(z.object({note:text(1000).optional()}).strict(),req.body);
 const record=await db.transaction(async tx=>{const before=await tx('file_movements').where({id:key}).first();if(!before)throw fail(404,'File movement not found.');await requireApplication(req,before.application_id,tx,true);if(before.status!=='PENDING')throw fail(409,'This transfer is already acknowledged.');if(before.to_user_id!==actor(req).id&&actor(req).role!=='ADMIN')throw fail(403,'Only the destination officer can acknowledge this file.');const changed=await tx('file_movements').where({id:key,status:'PENDING'}).update({status:'ACKNOWLEDGED',acknowledged_at:now(),acknowledged_by:actor(req).id,acknowledgement_note:input.note||null});if(!changed)throw fail(409,'Transfer already acknowledged.');const after=await tx('file_movements').where({id:key}).first();await audit(tx,req,'movement',key,'ACKNOWLEDGED',before,after);return after;});res.json({data:record});
});

protectedGuardian.get('/dispatches',async(req,res)=>{const q=scopeApplications(db('dispatches as d').join('applications as a','a.id','d.application_id').select('d.*','a.reference as application_reference').orderBy('d.created_at','desc').where('a.is_archived',false),actor(req),'a.department_id');if(req.query.application_id)q.where('d.application_id',String(req.query.application_id));const search=String(req.query.search||'').slice(0,90);if(search)q.where(b=>b.where('d.dispatch_no','like',`%${search}%`).orWhere('d.recipient','like',`%${search}%`).orWhere('d.subject','like',`%${search}%`).orWhere('a.reference','like',`%${search}%`));res.json(await list(q,req));});
protectedGuardian.post('/dispatches',clerk,async(req,res)=>{
 const input=parse(dispatchSchema,req.body);if(input.method==='EMAIL'&&!z.email().safeParse(input.recipient).success)throw fail(422,'Enter a valid email address.');if(input.method==='SMS'&&!/^\d{10}$/.test(input.recipient))throw fail(422,'Enter a 10-digit mobile number.');
 const record=await db.transaction(async tx=>{const app=await requireApplication(req,input.application_id,tx,true);const dispatch_no=await allocateNumber(tx,'dispatch');const row={id:uid(),dispatch_no,...input,status:input.method==='PRINT'?'PRINT_READY':'DRAFT',created_by:actor(req).id,created_at:now()};await tx('dispatches').insert(row);
  if(!app.outward_no){const outward_no=await allocateNumber(tx,'outward');await tx('applications').where({id:app.id}).update({outward_no,updated_at:now(),version:app.version+1});await audit(tx,req,'application',app.id,'OUTWARD_REGISTERED',app,{...app,outward_no});}
  await audit(tx,req,'dispatch',row.id,'CREATED',null,row);return row;});res.status(201).json({data:record});
});
protectedGuardian.post('/dispatches/:id/send',manager,async(req,res)=>{
 const key=parse(id,req.params.id),before=await db('dispatches').where({id:key}).first();if(!before)throw fail(404,'Dispatch not found.');await requireApplication(req,before.application_id);if(!['DRAFT','FAILED'].includes(before.status))throw fail(409,'This dispatch was already processed.');
 if(before.method==='PRINT')throw fail(422,'Use mark printed for physical dispatch.');
 const claimed=await db('dispatches').where({id:key,status:before.status}).update({status:'SENDING'});if(!claimed)throw fail(409,'Dispatch already processing.');
 let providerId='';try{
  if(before.method==='SMS'){const sent=await sendSms(before.recipient,before.body);providerId=sent.id;}
  else{const apiKey=process.env.RESEND_API_KEY,from=process.env.EMAIL_FROM;if(!apiKey||!from)throw fail(503,'Email provider not configured. Set RESEND_API_KEY and EMAIL_FROM.');const response=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:`Bearer ${apiKey}`,'Content-Type':'application/json'},body:JSON.stringify({from,to:[before.recipient],subject:before.subject,text:before.body}),signal:AbortSignal.timeout(12000)});if(!response.ok)throw fail(502,'Email service rejected the dispatch.');const result=await response.json() as {id?:string};providerId=result.id||'';}
 }catch(e){await db.transaction(async tx=>{await tx('dispatches').where({id:key}).update({status:'NEEDS_REVIEW'});await audit(tx,req,'dispatch',key,'SEND_FAILED',before,{...before,status:'NEEDS_REVIEW'});});throw e;}
 const after={...before,status:process.env.SMS_PROVIDER==='mock'&&before.method==='SMS'?'SIMULATED':'SUBMITTED',sent_at:now()};await db.transaction(async tx=>{await tx('dispatches').where({id:key}).update({status:after.status,sent_at:after.sent_at});await audit(tx,req,'dispatch',key,'SENT',before,{...after,provider_id:providerId});});res.json({data:after});
});
protectedGuardian.post('/dispatches/:id/printed',clerk,async(req,res)=>{
 const key=parse(id,req.params.id);const result=await db.transaction(async tx=>{const before=await tx('dispatches').where({id:key}).first();if(!before)throw fail(404,'Dispatch not found.');await requireApplication(req,before.application_id,tx,true);if(before.method!=='PRINT'||before.status!=='PRINT_READY')throw fail(409,'This dispatch cannot be marked printed.');const after={...before,status:'PRINTED',sent_at:now()};await tx('dispatches').where({id:key}).update({status:'PRINTED',sent_at:after.sent_at});await audit(tx,req,'dispatch',key,'PRINTED',before,after);return after;});res.json({data:result});
});

async function summary(req:Request){const from=String(req.query.from||'').slice(0,10),to=String(req.query.to||'').slice(0,10);if(from&&!z.iso.date().safeParse(from).success||to&&!z.iso.date().safeParse(to).success||from&&to&&from>to)throw fail(422,'Select a valid report date range.');let q=scopeApplications(db('applications as a').where('a.is_archived',false),actor(req),'a.department_id');if(/^\d{4}-\d{2}-\d{2}$/.test(from))q=q.where('a.created_at','>=',new Date(`${from}T00:00:00+05:30`).toISOString());if(/^\d{4}-\d{2}-\d{2}$/.test(to))q=q.where('a.created_at','<',new Date(Date.parse(`${to}T00:00:00+05:30`)+86400000).toISOString());
 const cases=await q.clone().select('a.id','a.reference','a.inward_no','a.outward_no','a.direction','a.subject','a.status','a.priority','a.department_id','a.created_at','a.due_date').orderBy('a.created_at','desc').limit(10001);if(cases.length>10000)throw fail(422,'Select a narrower date range (maximum 10,000 cases per report).');const ids=cases.map(c=>c.id);
 const refs=await db('references').whereIn('application_id',q.clone().select('a.id'));const deps=await db('lookups').where({kind:'department'}).select('id','name');const deptMap=new Map(deps.map(d=>[d.id,d.name]));
 const total=cases.length,disposed=cases.filter(c=>['Completed','Rejected'].includes(c.status)).length,urgent=cases.filter(c=>c.priority==='Urgent'&&!['Completed','Rejected'].includes(c.status)).length,overdue=cases.filter(c=>c.due_date&&c.due_date<indiaDay(now())&&!['Completed','Rejected'].includes(c.status)).length;
 const department=deps.map(d=>({name:d.name,total:cases.filter(c=>c.department_id===d.id).length,pending:cases.filter(c=>c.department_id===d.id&&!['Completed','Rejected'].includes(c.status)).length})).filter(d=>d.total).sort((a,b)=>b.pending-a.pending);
 const pendingIds=new Set(cases.filter(c=>!['Completed','Rejected'].includes(c.status)).map(c=>c.id));
 const reference=reftypes.map(type=>({type,total:refs.filter(r=>r.reference_type===type).length,pending:refs.filter(r=>r.reference_type===type&&pendingIds.has(r.application_id)).length})).filter(x=>x.total);
 const byDate=new Map<string,{date:string;inward:number;outward:number}>();
 for(const c of cases){const day=indiaDay(String(c.created_at));const bucket=byDate.get(day)||{date:day,inward:0,outward:0};bucket[c.direction==='OUTWARD'?'outward':'inward']++;byDate.set(day,bucket);}
 // A response dispatched against an inward case also enters the outward register.
 // Distinct application IDs prevent SMS + email + print from counting the same outward number repeatedly.
 const outgoing=await scopeApplications(db('dispatches as d').join('applications as a','a.id','d.application_id').select('d.application_id','d.created_at','a.direction').where('a.is_archived',false).orderBy('d.created_at','asc'),actor(req),'a.department_id');
 const counted=new Set<string>();for(const row of outgoing){if(row.direction==='OUTWARD'||counted.has(row.application_id))continue;counted.add(row.application_id);const day=indiaDay(String(row.created_at));if(from&&day<from||to&&day>to)continue;const bucket=byDate.get(day)||{date:day,inward:0,outward:0};bucket.outward++;byDate.set(day,bucket);}
 return {stats:{total,disposed,pending:total-disposed,urgent,overdue},department,reference,daily:[...byDate.values()].sort((a,b)=>b.date.localeCompare(a.date)),cases:cases.map(c=>({...c,department_name:deptMap.get(c.department_id)||''}))};
}
protectedGuardian.get('/reports/summary',async(req,res)=>res.json({data:await summary(req)}));
const reportLabels:Record<string,[string,string]>={'Reference':['संदर्भ','संदर्भ'],'Inward No':['आवक क्रमांक','आवक क्रमांक'],'Outward No':['जावक क्रमांक','जावक क्रमांक'],'Direction':['दिशा','दिशा'],'Subject':['विषय','विषय'],'Status':['स्थिति','स्थिती'],'Priority':['प्राथमिकता','प्राधान्य'],'Department':['विभाग','विभाग'],'Registered At':['पंजीकरण समय','नोंदणी वेळ'],'Due Date':['अंतिम तिथि','अंतिम तारीख'],'INWARD':['आवक','आवक'],'OUTWARD':['जावक','जावक'],'Received':['प्राप्त','प्राप्त'],'In Progress':['प्रक्रिया में','प्रक्रियेत'],'Reviewed':['समीक्षा पूर्ण','पुनरावलोकन पूर्ण'],'Completed':['पूर्ण','पूर्ण'],'Rejected':['अस्वीकृत','नाकारले'],'Normal':['सामान्य','सामान्य'],'High':['उच्च','उच्च'],'Urgent':['अत्यावश्यक','तातडीचे'],'Education':['शिक्षा','शिक्षण'],'Healthcare':['स्वास्थ्य सेवा','आरोग्यसेवा'],'Social Justice':['सामाजिक न्याय','सामाजिक न्याय'],'Public Works':['लोक निर्माण','सार्वजनिक बांधकाम'],'Revenue & Administration':['राजस्व एवं प्रशासन','महसूल व प्रशासन'],'Citizen Services':['नागरिक सेवाएँ','नागरिक सेवा']};
const reportLabel=(s:string,lang:string)=>lang==='en'?s:reportLabels[s]?.[lang==='hi'?0:1]||s;
protectedGuardian.get('/reports/export',async(req,res)=>{
 const data=await summary(req),format=String(req.query.format||'csv').toLowerCase(),language=['en','hi','mr'].includes(String(req.query.lang||''))?String(req.query.lang):'en';const locale=(english:string)=>reportLabel(english,language);const rows=[['Reference','Inward No','Outward No','Direction','Subject','Status','Priority','Department','Registered At','Due Date'].map(locale),...data.cases.map(x=>[x.reference,x.inward_no||'',x.outward_no||'',locale(x.direction),x.subject,locale(x.status),locale(x.priority),locale(x.department_name),x.created_at,x.due_date||''])];
 const stamp=indiaDay(now());if(!['csv','xlsx'].includes(format))throw fail(422,'Supported formats: CSV and XLSX.');await audit(db,req,'report',actor(req).id,'EXPORTED',null,{format,from:req.query.from||null,to:req.query.to||null,count:data.cases.length});
 if(format==='xlsx'){const xlsx=excelReport(rows,'Applications');res.set({'Content-Type':'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet','Content-Disposition':`attachment; filename="grievance-mis-${stamp}.xlsx"`,'Cache-Control':'no-store'});return res.end(xlsx);}
 if(format!=='csv')throw fail(422,'Supported formats: CSV and XLSX. Use the browser Print / Save as PDF action for localized PDF.');
 const quote=(v:unknown)=>{const raw=String(v??'');const safe=/^\s*[=+@\-]|^[\t\r\n]/.test(raw)?"'"+raw:raw;return '"'+safe.replaceAll('"','""')+'"';};const csv='\uFEFF'+rows.map(r=>r.map(quote).join(',')).join('\r\n');res.set({'Content-Type':'text/csv; charset=utf-8','Content-Disposition':`attachment; filename="grievance-mis-${stamp}.csv"`,'Cache-Control':'no-store'});res.end(csv);
});
