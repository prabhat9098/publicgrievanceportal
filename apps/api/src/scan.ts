import {createConnection} from 'node:net';
// ClamAV clamd INSTREAM protocol; private trusted scanner only.
export async function scanUpload(bytes:Buffer){
 const host=process.env.CLAMAV_HOST;
 if(!host){if(process.env.NODE_ENV==='production')throw Object.assign(new Error('The attachment scanner is unavailable.'),{status:503});return;}
 await new Promise<void>((resolve,reject)=>{
  const socket=createConnection({host,port:Number(process.env.CLAMAV_PORT||3310)});
  let reply='',done=false;
  const finish=(err?:Error)=>{if(done)return;done=true;socket.destroy();err?reject(err):resolve();};
  const unavailable=()=>Object.assign(new Error('Attachment scanning unavailable. Try again later.'),{status:503});
  socket.setTimeout(15000,()=>finish(unavailable()));socket.on('error',()=>finish(unavailable()));
  socket.on('connect',()=>{socket.write('zINSTREAM\0');for(let i=0;i<bytes.length;i+=65536){const chunk=bytes.subarray(i,i+65536),header=Buffer.alloc(4);header.writeUInt32BE(chunk.length);socket.write(header);socket.write(chunk);}socket.write(Buffer.alloc(4));});
  socket.on('data',chunk=>{reply+=chunk.toString();if(reply.length>2048)return finish(unavailable());if(reply.includes('\0')||reply.includes('\n')){
   if(/: OK[\0\n]/.test(reply))finish();else if(/ FOUND[\0\n]/.test(reply))finish(Object.assign(new Error('Attachment was rejected by the security scanner.'),{status:422}));else finish(unavailable());
  }});
  socket.on('end',()=>finish(unavailable()));
 });
}
