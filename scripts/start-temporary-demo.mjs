import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomBytes} from 'node:crypto';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const entry=path.join(root,'apps/api/dist/index.js');
if(!fs.existsSync(entry)||!fs.existsSync(path.join(root,'apps/web/dist/index.html'))){
 console.error('First run npm ci and npm run build.');process.exit(1);
}
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'grievance-demo-'));
const pass=randomBytes(24).toString('hex');
const child=spawn(process.execPath,[entry],{cwd:root,stdio:'inherit',env:{...process.env,NODE_ENV:'development',PORT:'4000',DATABASE_URL:'',DATABASE_FILE:path.join(dir,'demo.sqlite'),UPLOAD_DIR:path.join(dir,'uploads'),TEMPORARY_DEMO:'true',DEMO_ACCESS_PASSWORD:pass,STORAGE_DRIVER:'local',SEED_DEMO:'true',SEED_ADMIN_EMAIL:'demo.admin@grievance.test',SEED_ADMIN_PASSWORD:'Demo@2026!',SMS_PROVIDER:'mock',SMS_NOTIFICATIONS_ENABLED:'false',OTP_PEPPER:randomBytes(32).toString('hex'),COOKIE_SECURE:'true',ADMIN_MFA:'false',CLAMAV_HOST:'',RESEND_API_KEY:'',EMAIL_FROM:''}});
console.log('\nTEMPORARY DEMO - fictional data only.\nURL: http://127.0.0.1:4000\nAccess username: demo\nAccess password: '+pass+'\nAdmin: demo.admin@grievance.test / Demo@2026!\nKeep the access password private. Stop with Ctrl+C.\nTemporary data is separate from your local project.\n');
let stopped=false;
function cleanup(){if(stopped)return;stopped=true;try{fs.rmSync(dir,{recursive:true,force:true,maxRetries:5,retryDelay:200});}catch{console.error('Remove temporary directory manually:',dir);}}
child.on('error',err=>{console.error(err);cleanup();process.exitCode=1;});
child.on('exit',code=>{cleanup();process.exitCode=code||0;});
for(const sig of ['SIGINT','SIGTERM'])process.on(sig,()=>{child.kill(sig);});
