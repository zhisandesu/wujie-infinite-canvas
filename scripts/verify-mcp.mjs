import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const client=new Client({name:'canvas-connection-check',version:'1'});
try{await client.connect(new StdioClientTransport({command:process.execPath,args:[path.join(root,'server/mcp.mjs')],cwd:root,env:process.env,stderr:'pipe'}));const list=await client.listTools();assert.equal(list.tools.length,10);const result=await client.callTool({name:'canvas_open',arguments:{}});assert.ok(!result.isError);console.log(JSON.stringify({passed:true,tools:list.tools.map(t=>t.name),canvas:JSON.parse(result.content[0].text)}));}finally{await client.close();}
