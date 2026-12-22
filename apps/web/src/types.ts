export type Role='ADMIN'|'OFFICER'|'STAFF'|'VIEWER'|'PA'|'SECTION_OFFICER'|'DEPARTMENT_OFFICER'|'MINISTER';
export type Direction='INWARD'|'OUTWARD';
export type Stage='Received'|'In Progress'|'Reviewed'|'Completed'|'Rejected';
export type Priority='Normal'|'High'|'Urgent';
export interface User{id:string;name:string;email:string|null;phone:string|null;role:Role;department_id:string|null;is_active:boolean;created_at?:string;last_login_at?:string;department_name?:string;}
export interface Applicant{id:string;name:string;email?:string;phone:string;dob?:string;address?:string;state?:string;city?:string;pincode?:string;application_count?:number;applications?:Application[];created_at?:string;}
export interface Lookup{id:string;kind:'category'|'department'|'applicant_type';name:string;color?:string;description?:string;is_active:boolean;}
export interface Application{id:string;reference:string;inward_no?:string|null;outward_no?:string|null;source_type?:string;external_reference?:string|null;direction:Direction;applicant_id:string;subject:string;description:string;category_id:string;category_name:string;department_id:string;department_name:string;type_id:string;type_name:string;status:Stage;priority:Priority;assigned_to:string|null;assignee_name:string|null;outward_to:string|null;outward_reference:string|null;letter_date:string|null;due_date:string|null;applicant_name:string;applicant_phone:string;applicant_city:string;created_at:string;updated_at:string;completed_at:string|null;version:number;applicant?:Applicant;notes?:Note[];documents?:Document[];history?:Audit[];}
export interface Audit{id:string;actor_id:string;actor_name:string;actor_role:string;entity_type:string;entity_id:string;action:string;before:Record<string,unknown>|null;after:Record<string,unknown>|null;changes:string[];ip?:string;created_at:string;}
export interface Note{id:string;body:string;author_name:string;created_at:string;author_id:string;}
export interface Document{id:string;original_name:string;mime:string;size:number;created_at:string;}
export interface Paginated<T>{data:T[];pagination:{page:number;limit:number;total:number;pages:number};}
export type ApiError=Error&{details?:{field:string;message:string}[];status?:number};
