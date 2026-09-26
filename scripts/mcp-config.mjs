import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const config={mcpServers:{'infinite-canvas':{command:process.execPath,args:[path.join(root,'server','mcp.mjs')]}}};
fs.mkdirSync(path.join(root,'.local'),{recursive:true});
fs.writeFileSync(path.join(root,'.local','codex-mcp.json'),JSON.stringify(config,null,2)+'\n');
console.log(JSON.stringify(config,null,2));
