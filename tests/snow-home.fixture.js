// Offline J-stack entry: reuse the layout suite's host and run the full shipped plugin.
// node tests/snow-home.fixture.js /path/to/test.html
import {readFileSync, writeFileSync} from 'node:fs';
import {shellHtml} from './dsh-shell.js';
const client = readFileSync(new URL('../client.js', import.meta.url),'utf8');
const setup = `<style>
  * {box-sizing:border-box} body,button,textarea{font:1rem/1.4 system-ui}
  [data-content-phase=hero] [data-conversation-scroll]{justify-content:safe center;align-items:center;gap:14px}
  [data-content-phase=hero] [data-composer-seat]{width:min(748px,100%);padding:0 14px}
  [data-content-phase=hero] [data-composer-card]{flex-direction:column;align-items:stretch;height:auto;padding:12px;gap:10px}
  #draft{background:transparent;border:0;resize:none;min-width:0;color:inherit}
  #actions{display:flex;align-items:center;justify-content:space-between}
  #workspace{margin-bottom:10px} #workspace button{font-size:.875rem}
  @media(max-width:740px){._sidebarCol_app{display:none}._centerCol_app{grid-column:2}}
</style><script>
  document.documentElement.lang='zh-CN';
  const tracks = () => __setTracks(innerWidth > 740 ? 240 : 0, 0);
  addEventListener('resize',tracks);tracks();
  function home() {
    __show('hero');
    const card = document.querySelector('[data-composer-card]');
    card.insertAdjacentHTML('beforebegin','<div id="workspace"><button>项目</button> <button>标准模式</button></div>');
    card.innerHTML = '<textarea id="draft" aria-label="输入消息" rows="2"></textarea><div id="actions"><button>附件</button><button id="send">发送</button></div>';
    document.querySelector('#send').onclick=()=>__show('chat');
  }
  home();
  document.querySelector('[data-nav="hero"]').addEventListener('click',home);
  window.__ModuleLoader__ = {load(def){def.factory().apply({effect(fn){window.unmount=fn()}})}};
</script>`;
const html=shellHtml();
writeFileSync(process.argv[2],html.replace('</body>',()=>setup+'<script>'+client.replace(/<\/script/gi,'<\\/script')+'</script></body>'));
