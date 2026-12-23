import type {Request,Response,NextFunction} from 'express';
import { randomBytes, createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { db,now,uid } from './db.js';
export type Role='ADMIN'|'OFFICER'|'STAFF'|'VIEWER'|'PA'|'SECTION_OFFICER'|'DEPARTMENT_OFFICER'|'MINISTER';
export interface Actor{ id:string;name:string;email:string|null;phone:string|null;role:Role;department_id:string|null; }
const prod=process.env.NODE_ENV==='production';
const cookieName=prod?'__Host-grievance_session':'grievance_session';
const cookieOptions={httpOnly:true,sameSite:'lax' as const,secure:prod||process.env.RENDER==='true'||process.env.COOKIE_SECURE==='true',path:'/'};
export function actor(req:Request):Actor{return (req as Request & {actor:Actor}).actor;}
export function sha(input:string){return createHash('sha256').update(input).digest('hex');}
export function otpDigest(phone:string,code:string){const pepper=process.env.OTP_PEPPER;if(!pepper)throw new Error('OTP_PEPPER is required for OTP');return createHmac('sha256',pepper).update(`${phone}:${code}`).digest('hex');}
export function safeMatch(a:string,b:string){const x=Buffer.from(a,'hex'),y=Buffer.from(b,'hex');return x.length===y.length && timingSafeEqual(x,y);}
export async function startSession(res:Response,req:Request,user:{id:string}){
 const previous=req.cookies?.[cookieName];if(previous)await db('sessions').where({token_hash:sha(previous)}).update({revoked_at:now()});
 const token=randomBytes(32).toString('base64url');const expiresAt=new Date(Date.now()+8*3600000).toISOString();
 await db('sessions').insert({id:uid(),token_hash:sha(token),user_id:user.id,expires_at:expiresAt,ip:req.ip?.slice(0,120),created_at:now(),last_seen_at:now()});
 res.cookie(cookieName,token,{...cookieOptions,maxAge:8*3600000});
}
export async function endSession(res:Response,req:Request){const token=req.cookies?.[cookieName];if(token)await db('sessions').where({token_hash:sha(token)}).update({revoked_at:now()});res.clearCookie(cookieName,cookieOptions);}
export async function authenticate(req:Request,res:Response,next:NextFunction){
 try{
  const token=req.cookies?.[cookieName];if(!token)return res.status(401).json({message:'Please sign in to continue.'});
  const session=await db('sessions').where({token_hash:sha(token)}).whereNull('revoked_at').where('expires_at','>',now()).first();
  if(!session)return res.status(401).json({message:'Session expired. Please sign in again.'});
  if(Date.parse(session.last_seen_at||session.created_at)<Date.now()-3600000){await db('sessions').where({id:session.id}).update({revoked_at:now()});return res.status(401).json({message:'Session expired due to inactivity.'});}
  const user=await db('users').where({id:session.user_id,is_active:true}).first();
  if(!user)return res.status(401).json({message:'This account is not available.'});
  (req as Request & {actor:Actor}).actor={id:user.id,name:user.name,email:user.email??null,phone:user.phone??null,role:user.role,department_id:user.department_id??null};await db('sessions').where({id:session.id}).update({last_seen_at:now()});next();
 }catch(err){next(err)}
}
export function allowed(...roles:Role[]){return (req:Request,res:Response,next:NextFunction)=>roles.includes(actor(req).role)?next():res.status(403).json({message:'You do not have permission for this action.'});}
export async function audit(trx:any,req:Request,entityType:string,entityId:string,action:string,before:any=null,after:any=null){
 const who=actor(req);const keys=new Set([...Object.keys(before??{}),...Object.keys(after??{})]);
 const changes=[...keys].filter(k=>JSON.stringify(before?.[k])!==JSON.stringify(after?.[k]));
 await trx('audit_logs').insert({id:uid(),actor_id:who.id,actor_name:who.name,actor_role:who.role,entity_type:entityType,entity_id:entityId,action,before_json:before?JSON.stringify(before):null,after_json:after?JSON.stringify(after):null,changes_json:JSON.stringify(changes),ip:req.ip?.slice(0,120),user_agent:req.get('user-agent')?.slice(0,400),request_id:(req as any).requestId,created_at:now()});
}
export function publicUser(user:any){if(!user)return null;const {id,name,email,phone,role,department_id,is_active,created_at,updated_at,last_login_at}=user;return {id,name,email,phone,role,department_id,is_active:!!is_active,created_at,updated_at,last_login_at};}
