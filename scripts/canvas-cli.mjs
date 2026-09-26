import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import path from 'node:path';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const [name='canvas_open',input='{}']=process.argv.slice(2);
const args=JSON.parse(input.startsWith('@')?fs.readFileSync(input.slice(1),'utf8'):input);
const client=new Client({name:'canvas-cli',version:'0.1.0'});
try{await client.connect(new StdioClientTransport({command:process.execPath,args:[path.join(root,'server/mcp.mjs')],cwd:root,env:process.env,stderr:'pipe'}));const result=await client.callTool({name,arguments:args});for(const part of result.content||[])if(part.type==='text')console.log(part.text);if(result.isError)process.exitCode=1;}finally{await client.close();}
