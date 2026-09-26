import {parentPort} from 'node:worker_threads';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
let db,active;
function open(){
 const file=process.env.SERPENT_RECENT_FILE||path.join(process.env.APPDATA||'','Serpent','recent-library.json');
 const recent=JSON.parse(fs.readFileSync(file,'utf8')),root=recent.activePath;
 if(!root)throw new Error('请先在 Serpent 中打开资源库');
 if(root!==active){db?.close();db=new DatabaseSync(path.join(root,'.serpent','library.db'),{readOnly:true});db.exec('PRAGMA query_only=ON; PRAGMA busy_timeout=800;');active=root;}
 return root;
}
parentPort.on('message',({id,method,args})=>{try{
 const root=open();let result;
 if(method==='roots'){
  const library=db.prepare('SELECT library_id,display_name FROM library LIMIT 1').get();
  const linked=db.prepare('SELECT folder_id,display_name,absolute_root_path,status FROM linked_folders ORDER BY display_name LIMIT 5000').all();
  const managed=db.prepare('SELECT folder_id,name,relative_path FROM managed_folders ORDER BY relative_path LIMIT 5000').all();
  result={library:{id:library.library_id,name:library.display_name},roots:[...linked.map(f=>({id:'serpent-'+f.folder_id,name:f.display_name,path:f.absolute_root_path,status:f.status,source:'serpent'})),...managed.map(f=>({id:'serpent-'+f.folder_id,name:f.name,path:path.join(root,'Assets',f.relative_path),source:'serpent'}))]};
 }else if(method==='findFile'){
  const rows=db.prepare('SELECT a.relative_file_path,a.location_kind,f.absolute_root_path FROM asset_search_index s JOIN assets a ON a.asset_id=s.asset_id LEFT JOIN linked_folders f ON f.folder_id=a.linked_folder_id WHERE s.filename=? AND a.deleted_at IS NULL LIMIT 25').all(args.name);
  result=rows.map(r=>path.resolve(r.location_kind==='linked'?r.absolute_root_path:path.join(root,'Assets'),r.relative_file_path));
 }else throw new Error('未知资源连接操作');
 parentPort.postMessage({id,result});
 }catch(e){parentPort.postMessage({id,error:e.message});}});
