import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();const filename=path.join(root,'.env');
if(fs.existsSync(filename)){console.log('.env already exists: keeping your settings.');process.exit(0)}
fs.copyFileSync(path.join(root,'.env.example'),filename);console.log('Created .env with local-only demo settings. DO NOT commit .env.');
