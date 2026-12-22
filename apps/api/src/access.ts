import {db} from './db.js';
import {actor,type Actor} from './security.js';
import type {Request} from 'express';
export const scoped = (who:Actor) => who.role==='DEPARTMENT_OFFICER'||(who.role==='STAFF'&&!!who.department_id);
export function scopeApplications<T>(q:T,who:Actor,column='department_id'):T {
 const query=q as any;if(scoped(who)){if(who.department_id)query.where(column,who.department_id);else query.whereRaw('1 = 0');}return q;
}
export const denied=()=>Object.assign(new Error('Record not found or not available to your role.'),{status:404});
export function assertDepartment(who:Actor,department:string|null){if(scoped(who)&&(!who.department_id||department!==who.department_id))throw Object.assign(new Error('Your role is restricted to its assigned department.'),{status:403});}
export async function requireApplication(req:Request,appId:string,tx:any=db,write=false){
 const q=scopeApplications(tx('applications').where({id:appId,is_archived:false}),actor(req));
 const row=await (write?q.forUpdate():q).first();if(!row)throw denied();return row;
}
export function scopeApplicants<T>(q:T,who:Actor,column='p.id'):T{
 if(scoped(who))(q as any).whereIn(column,scopeApplications(db('applications').where({is_archived:false}).select('applicant_id'),who));return q;
}
export async function validateDepartment(tx:any,role:string,department:string|null){
 if(role==='DEPARTMENT_OFFICER'&&!department)throw Object.assign(new Error('Department officers require an assigned department.'),{status:422});
 if(department&&!await tx('lookups').where({id:department,kind:'department',is_active:true}).first())throw Object.assign(new Error('Select an active department.'),{status:422});
}
export async function validateAssignee(tx:any,id:string|null|undefined,department:string){
 if(!id)return;
 const user=await tx('users').where({id,is_active:true}).first();
 if(!user||['MINISTER','VIEWER'].includes(user.role)||scoped(user)&&user.department_id!==department)throw Object.assign(new Error('Select an active, eligible assignee in this department.'),{status:422});
}
