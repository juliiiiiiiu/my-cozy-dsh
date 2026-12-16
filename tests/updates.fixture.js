// Add only the Host boundary to the existing offline chat preview. No real
// profile, plugin changes, GitHub navigation or registry requests in this test.
import {readFileSync,writeFileSync} from 'node:fs';
const chat = readFileSync(process.argv[2],'utf8');
const marker = 'plugin.factory().apply({ effect:';
if (!chat.includes(marker)) throw Error('Expected the chat preview');
writeFileSync(process.argv[3],chat.replace(marker,()=>`
  const kind = location.search.slice(1) || 'registry';
  const calls = window.updateChecks = [];
  const nav = {
    openBundle(name) {document.body.dataset.opened=name},
    openList() {document.body.dataset.opened='plugins'}
  };
  window.fetch = async (path, options) => {
    if(path !== '/api/my-cozy-dsh/updates') throw Error('Unexpected request');
    calls.push(options.headers['x-my-cozy-dsh-action']);
    if(kind==='offline' && calls.length<3) throw TypeError('Offline');
    if(kind==='hold') return new Promise((_,reject)=>options.signal.onabort=()=>{window.cancelled=true;reject(Error('cancelled'))});
    return Response.json({source:kind==='git'?'git':kind==='manual'?'manual':'registry',latest:kind==='offline'?null:'1.1.0'});
  };
  plugin.factory().apply({ get:key=>key==='pluginNavigation' && kind!=='legacy' ? nav : undefined, effect:`));
