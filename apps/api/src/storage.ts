import {S3Client,PutObjectCommand,GetObjectCommand,DeleteObjectCommand} from '@aws-sdk/client-s3';
import {randomUUID,createHash} from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {scanUpload} from './scan.js';
import {ROOT} from './db.js';
const dir=process.env.UPLOAD_DIR||path.join(ROOT,'apps/api/data/uploads');
const s3=()=>new S3Client({region:process.env.S3_REGION||'auto',endpoint:process.env.S3_ENDPOINT||undefined,credentials:{accessKeyId:process.env.S3_ACCESS_KEY_ID||'',secretAccessKey:process.env.S3_SECRET_ACCESS_KEY||''},forcePathStyle:!!process.env.S3_ENDPOINT});
export function inspectFile(buf:Buffer){
 if(buf.subarray(0,5).toString()==='%PDF-')return {ext:'pdf',mime:'application/pdf'};
 if(buf.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))return {ext:'png',mime:'image/png'};
 if(buf.subarray(0,3).equals(Buffer.from('ffd8ff','hex')))return {ext:'jpg',mime:'image/jpeg'};
 if(buf.subarray(0,4).toString()==='RIFF' && buf.subarray(8,12).toString()==='WEBP')return {ext:'webp',mime:'image/webp'};
 throw Object.assign(new Error('Only genuine PDF, PNG, JPEG and WebP files are allowed.'),{status:422});
}
export async function saveFile(bytes:Buffer){
 const type=inspectFile(bytes);await scanUpload(bytes);const key=`grievance/${randomUUID()}.${type.ext}`;
 if(process.env.STORAGE_DRIVER==='s3'){
  if(!process.env.S3_BUCKET)throw Object.assign(new Error('S3_BUCKET not configured.'),{status:503});
  await s3().send(new PutObjectCommand({Bucket:process.env.S3_BUCKET,Key:key,Body:bytes,ContentType:type.mime}));
 }else{await fs.mkdir(dir,{recursive:true});await fs.writeFile(path.join(dir,path.basename(key)),bytes,{flag:'wx'});}
 return {key,mime:type.mime,size:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
}
export async function readFile(key:string){
 if(process.env.STORAGE_DRIVER==='s3'){
  const item=await s3().send(new GetObjectCommand({Bucket:process.env.S3_BUCKET,Key:key}));
  if(!item.Body)throw new Error('File not found');return Buffer.from(await item.Body.transformToByteArray());
 }
 return await fs.readFile(path.join(dir,path.basename(key)));
}
export async function discardFile(key:string){
 if(process.env.STORAGE_DRIVER==='s3'){await s3().send(new DeleteObjectCommand({Bucket:process.env.S3_BUCKET,Key:key}));return;}
 await fs.unlink(path.join(dir,path.basename(key))).catch(()=>{});
}
