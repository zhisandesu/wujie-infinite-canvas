import fs from 'node:fs';
import fsp from 'node:fs/promises';
import crypto from 'node:crypto';
import path from 'node:path';
async function hash(file){const h=crypto.createHash('sha256');for await(const chunk of fs.createReadStream(file))h.update(chunk);return h.digest('hex');}
// A browser omits native source paths. Link only a unique, byte-identical
// source found in the explicitly connected library; otherwise keep the copy.
export async function resolveDroppedFile(upload,metadata,knownAssets,connector){
 const local=knownAssets.filter(a=>path.basename(a.path).toLowerCase()===metadata.name.toLowerCase()).map(a=>a.path);
 const indexed=await connector.candidates(metadata.name),candidates=[...new Set([...local,...indexed])];
 const matches=[];
 for(const candidate of candidates){try{const stat=await fsp.stat(candidate);if(stat.isFile()&&stat.size===upload.size&&(!metadata.lastModified||Math.abs(stat.mtimeMs-metadata.lastModified)<2100))matches.push(candidate);}catch{}}
 if(!matches.length)return null;
 const digest=await hash(upload.path),identical=[];
 for(const candidate of matches)if(await hash(candidate)===digest)identical.push(candidate);
 return identical.length===1?identical[0]:null;
}
