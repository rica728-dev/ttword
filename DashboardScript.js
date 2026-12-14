(function(){const API=window.GAS_WEB_APP_URL;function call(action,args){return new Promise((resolve,reject)=>{const callback='dashboardCallback_'+Date.now()+'_'+Math.random().toString(36).slice(2);const script=document.createElement('script');const timer=setTimeout(()=>finish(new Error('학습 현황을 불러오지 못했어요.')),30000);function cleanup(){clearTimeout(timer);delete window[callback];script.remove()}function finish(error,value){cleanup();error?reject(error):resolve(value)}window[callback]=r=>r&&r.ok?finish(null,r.result):finish(new Error(r&&r.error||'요청에 실패했습니다.'));script.onerror=()=>finish(new Error('서버에 연결하지 못했어요.'));script.src=API+'?'+new URLSearchParams({action,payload:JSON.stringify(args),callback});document.body.appendChild(script)})}function renderExamPlans(data) {
  const detail = document.getElementById('examDetail');
  detail.textContent = '';
  const plans = [['영어', data.plan], ['한글', data.koreanPlan]].filter(([, plan]) => plan);
  document.getElementById('examStatus').textContent = '시험 준비: ' + plans.length + '개';
  for (const [subject] of plans) {
    const start = document.createElement('a');
    start.href = (subject === '영어' ? 'english.html' : 'korean.html') + '?start=plan';
    start.textContent = subject;
    detail.appendChild(start);
  }
  if (data.koreanPlanUnavailable) detail.append('한글 일정을 불러오지 못했어요.');
}
const el = id => document.getElementById(id);
let remaining = 0, selected = 0, pending = 0, busy = false, version = 0, reading = false;
function choices() {
  const options = el('playOptions');
  options.replaceChildren();
  for (const amount of [...new Set([5,10,remaining])]) {
    if (amount <= 0 || amount > remaining) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = amount === remaining ? '모두 쓰기 · ' + amount + '분' : amount + '분';
    button.disabled = busy;
    button.setAttribute('aria-pressed',String(selected === amount));
    button.onclick = () => { selected = amount; choices(); };
    options.append(button);
  }
  el('sendPlay').disabled = busy || !selected;
  el('sendPlay').textContent = busy ? '보내는 중…' : selected ? '부모님께 ' + selected + '분 신청하기' : remaining ? '시간을 골라 주세요' : '공부하고 시간을 모아 봐요';
}
function updatePlay(data) {
  remaining = Number(data.summary.spendableMinute) || 0;
  pending = Number(data.summary.pendingMinute) || 0;
  if (selected > remaining) selected = 0;
  el('playtimeStatus').textContent = remaining + '분';
  const latest = (data.requests || [])[0];
  const lines = [];
  if (pending) lines.push(pending + '분 신청했어요. 부모님 대답을 기다려요.');
  if (latest && latest.status !== '대기') lines.push(latest.date + ' 신청 · ' + latest.minute +
    (latest.status === '승인' ? '분 승인됐어요!' : '분은 이번에 승인되지 않았어요.'));
  el('playAnswer').textContent = lines.join('\n');
  choices();
}
async function refreshPlay() {
  if (busy || reading || document.hidden) return;
  const token = version;
  reading = true;
  try {
    const data = await call('getEnhancedMinuteScreenData',['태태']);
    if (token === version) updatePlay(data);
  } catch {
    if (token === version) el('playAnswer').textContent = '신청 상태를 확인하지 못했어요. 잠시 후 다시 확인해 주세요.';
  } finally { reading = false; }
}
el('openPlay').onclick = () => {
  el('playForm').hidden = !el('playForm').hidden;
  el('openPlay').setAttribute('aria-expanded',String(!el('playForm').hidden));
  if (!el('playForm').hidden) refreshPlay();
};
if (location.hash === '#playForm') {
  el('playForm').hidden = false;
  el('openPlay').setAttribute('aria-expanded','true');
}
el('sendPlay').onclick = async () => {
  if (busy || !selected || selected > remaining) return;
  busy = true; version++; choices();
  try {
    const data = await call('useMinuteEnhanced',[{userName:'태태',useMinute:selected}]);
    selected = 0;
    updatePlay(data);
    if(data.mailSent === false) el('playAnswer').textContent += ' 알림 메일은 보내지지 않았어요.';
    el('playForm').hidden = true;
    el('openPlay').setAttribute('aria-expanded','false');
  } catch (error) {
    selected = 0;
    el('playAnswer').textContent = error.message + ' 다시 신청하기 전에 최근 상태를 확인해 주세요.';
    el('playForm').hidden = true;
    el('openPlay').setAttribute('aria-expanded','false');
  } finally { busy = false; choices(); }
};
document.addEventListener('visibilitychange',refreshPlay);
setInterval(() => { if (pending) refreshPlay(); },10000);
function render(data){const a=data.attendance||{},s=data.summary||{};renderExamPlans(data);document.getElementById('attendanceStatus').textContent=`${a.streak||0}일`;document.getElementById('attendanceDetail').textContent=a.todayDone?'오늘 출석 완료!':`${(a.totalAttendance||0)+1}번째 출석 도전`;}call('getDashboardData',['태태']).then(data=>{
  render(data);
  if (Array.isArray(data.requests)) updatePlay(data);
  else refreshPlay();
  try { sessionStorage.setItem('tt-dashboard', JSON.stringify({day:new Date().toLocaleDateString(),data})); } catch {}
}).catch(e=>{document.getElementById('dashboardError').textContent=e.message;refreshPlay()})})();
