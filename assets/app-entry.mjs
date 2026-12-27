// Public navigation only. Never read, copy or store a member session here.
const MAIN = 'https://workspace.braintime.science';
const HOSTS = Object.freeze({"workspace":"workspace","boards":"labbook","mouse-data":"mouse","reagents":"reagents","primers":"primers","calculator":"calculator"});
const DEPLOYMENT = '61af3893-f1cb-417c-8c7c-2b7cfb0a89fd';
const FORMAT = 'braintime-public-service-status-v2';
const MAX_AGE = 60_000;
const LIMIT = 8192;
const PATHS = Object.freeze({workspace:'/workspace/',boards:'/', 'mouse-data':'/mouse-data/',reagents:'/reagents/',primers:'/primers/',calculator:'/calculator/'});
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const date = value => typeof value === 'string' && value.length <= 40 ? Date.parse(value) : NaN;

function commonReady(status, now) {
  const timestamp = date(status?.observedAt);
  return status?.format === FORMAT && status.deploymentId === DEPLOYMENT &&
    status.authReady === true && status.dataReady === true &&
    Number.isFinite(timestamp) && Math.abs(timestamp - now) <= MAX_AGE &&
    typeof status.generation === 'string' && status.generation.length > 7 && status.generation.length <= 128 &&
    digest(status.captureSha256) && ['identity','projection','service'].every(key => digest(status.acceptances?.[key]));
}

export function mainReady(status, now = Date.now()) {
  return commonReady(status, now) && status.cloudId === 'cloud1' && status.mode === 'primary' &&
    status.service === 'ready' && status.writable === true;
}

// The moment (epoch ms) a status that passes mainReady now stops passing it under the clock rule above.
export function mainValidUntil(status) {
  return date(status?.observedAt) + MAX_AGE;
}

function appHash(value = '') {
  // Preserve ordinary menu links, never OAuth tokens, setup codes or arbitrary URLs.
  return /^#[a-z][a-z0-9/_-]{0,127}$/i.test(value) && !/token|password|code|setup|recovery/i.test(value) ? value : '';
}

export function destinations(app, hash = '') {
  const path = Object.hasOwn(PATHS, app) ? PATHS[app] : PATHS.workspace;
  const host = Object.hasOwn(HOSTS, app) ? HOSTS[app] : 'workspace';
  return {main:'https://'+host+'.braintime.science'+path+appHash(hash)};
}

async function readBoundedJson(response) {
  if (!response.ok || response.redirected || !response.headers.get('content-type')?.toLowerCase().startsWith('application/json') ||
      Number(response.headers.get('content-length') || 0) > LIMIT || !response.body) return null;
  const reader = response.body.getReader(), decoder = new TextDecoder('utf-8',{fatal:true});
  let length = 0, value = '';
  try {
    for (;;) {
      const {done,value:chunk} = await reader.read();
      if (done) break;
      length += chunk.byteLength;
      if (length > LIMIT) return null;
      value += decoder.decode(chunk,{stream:true});
    }
    return JSON.parse(value + decoder.decode());
  } finally { await reader.cancel().catch(()=>{}); reader.releaseLock(); }
}

async function probe(origin, {fetchImpl,timeout,signal,now,validate}) {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.addEventListener('abort',abort,{once:true});
  let timer;
  try {
    return await Promise.race([
      (async()=>{
        const response = await fetchImpl(origin+'/workspace/status',{
          credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal,
        });
        const status = await readBoundedJson(response);
        return validate(status,now()) ? status : null;
      })(),
      new Promise(resolve=>{timer=setTimeout(()=>{controller.abort();resolve(null);},timeout);}),
      new Promise(resolve=>signal.addEventListener('abort',()=>resolve(null),{once:true})),
    ]);
  } catch { return null; }
  finally { clearTimeout(timer); controller.abort(); signal.removeEventListener('abort',abort); }
}

// The one Main check, shared with public links (assets/entry-links.mjs): the verified status, or null.
export function probeMain({fetchImpl,timeout=4000,signal=new AbortController().signal,now=Date.now}) {
  return probe(MAIN,{fetchImpl,timeout,signal,now,validate:mainReady});
}

// Only Workspace receives a UI preference. App deep links retain their own routes.
const workspaceMessages={
 'zh-TW':['工作區','開啟工作區','正在開啟工作區…','無法連線至工作區。請檢查網路連線或稍後再試。','再試一次'],
 ja:['ワークスペース','ワークスペースを開く','ワークスペースを開いています…','ワークスペースに接続できません。接続を確認するか、しばらくしてからもう一度お試しください。','再試行'],
 ko:['워크스페이스','워크스페이스 열기','워크스페이스를 여는 중…','워크스페이스에 연결할 수 없습니다. 인터넷 연결을 확인하거나 잠시 후 다시 시도하세요.','다시 시도'],
 vi:['Không gian làm việc','Mở không gian làm việc','Đang mở không gian làm việc…','Không thể kết nối. Hãy kiểm tra kết nối mạng hoặc thử lại sau.','Thử lại'],
 id:['Ruang kerja','Buka ruang kerja','Membuka ruang kerja…','Tidak dapat terhubung. Periksa koneksi internet atau coba lagi nanti.','Coba lagi'],
 ta:['பணியிடம்','பணியிடத்தைத் திற','பணியிடம் திறக்கப்படுகிறது…','இணைக்க முடியவில்லை. இணைய இணைப்பைச் சரிபார்க்கவும் அல்லது சிறிது நேரம் கழித்து மீண்டும் முயலவும்.','மீண்டும் முயலவும்']
};

export async function openApp({doc,location,fetchImpl,timeout=4000,now=Date.now}) {
  const link=doc.querySelector('[data-main-entry]'), status=doc.getElementById('workspace-entry-status');
  if (!link || !status) return;
  const app=Object.hasOwn(PATHS,doc.body?.dataset.appEntry) ? doc.body.dataset.appEntry : 'workspace';
  const {main}=destinations(app,location.hash);
  link.href=main;
  const code=app==='workspace' && /^#lang\/([^/]+)$/.exec(location.hash)?.[1];
  const messages=Object.hasOwn(workspaceMessages,code)?workspaceMessages[code]:null;
  if(messages){
    doc.documentElement.lang=code;
    const heading=doc.querySelector('main h1'),brand=doc.querySelector('main a.brand');
    if(heading)heading.textContent=doc.title='Braintime '+messages[0];
    if(brand)brand.href='/'+code.toLowerCase()+'/';
    link.textContent=messages[1];
  }
  // Older chooser bookmarks still allow manual navigation to the requested app.
  const params=new URLSearchParams(location.search);
  if (params.has('choose')) return;
  if (params.get('server')==='main') {location.replace(main);return;}

  const controller=new AbortController();
  const manual=()=>{controller.abort();status.textContent='';};
  link.addEventListener('click',manual,{once:true}); link.addEventListener('focusin',manual,{once:true});
  status.textContent=messages?.[2]||'Connecting…';
  try {
    const primary=await probeMain({fetchImpl,timeout,signal:controller.signal,now});
    if(controller.signal.aborted)return;
    if(primary){location.replace(main);return;}
    // A failed probe is local to this browser. Keep the app link usable even
    // when the status endpoint is unavailable or the device clock is wrong.
    status.textContent=messages?.[3]||'Couldn’t connect. Check your connection or try again in a moment.';
    link.textContent=messages?.[4]||'Try again';
    if(doc.createElement){
      const note=doc.createElement('p'),check=doc.createElement('a');
      const labels={'zh-TW':'檢查工作區狀態',ja:'接続状況を確認',ko:'연결 상태 확인',vi:'Kiểm tra kết nối',hi:'कनेक्शन जाँचें',id:'Periksa koneksi',ta:'இணைப்பைச் சரிபார்க்கவும்'};
      check.textContent=Object.hasOwn(labels,code)?labels[code]:'Check Workspace status';
      check.href='/status/';
      note.append(check);status.after(note);
    }
  } finally {
    controller.abort();link.removeEventListener('click',manual);link.removeEventListener('focusin',manual);
  }
}

// Compatibility for bookmarks to the earlier /internal/ launcher.
export const openMain = openApp;
// Only entry pages route; public pages import this module for its checks alone.
if(typeof document!=='undefined'&&document.body?.dataset.appEntry)void openApp({doc:document,location:window.location,fetchImpl:window.fetch.bind(window)});
