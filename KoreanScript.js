(function(){
  const API=window.GAS_WEB_APP_URL||'';
  const USER=window.SINGLE_USER_NAME||'태태';
  const screens=['homeScreen','wrongListScreen','quizMenuScreen','readingScreen','examStartScreen','practiceScreen','examReviewScreen','completeScreen'].map(id=>document.getElementById(id));
  const lessonSelect=document.getElementById('lessonSelect');
  let allSentences=[],selectedSentences=[],koreanVoice=null,readingIndex=0,practiceIndex=0,practiceMode='choice',selectedChoice='',practiceResults=[],answerLocked=false,examGrades=new Map();
  let todayReadIds=new Set(),wrongIds=new Set();
  const MODES={blocks:{title:'블록 맞추기',icon:'🔠'},choice:{title:'맞춤법 고르기',icon:'⭕'},fix:{title:'소리 듣고 빈칸 맞추기',icon:'🧩'},exam:{title:'실전 시험',icon:'🏁'},wrong:{title:'틀린 문장 다시 풀기',icon:'🔁'}};

  function api(action,args){return new Promise((resolve,reject)=>{const callback='koreanCallback_'+Date.now()+'_'+Math.random().toString(36).slice(2);const script=document.createElement('script');const timer=setTimeout(()=>finish(new Error('서버 응답이 늦어지고 있어요.')),30000);function cleanup(){clearTimeout(timer);delete window[callback];script.remove()}function finish(error,value){cleanup();error?reject(error):resolve(value)}window[callback]=response=>response&&response.ok?finish(null,response.result):finish(new Error(response&&response.error||'요청에 실패했습니다.'));script.onerror=()=>finish(new Error('한글 학습 서버를 불러오지 못했습니다.'));script.src=API+'?'+new URLSearchParams({action,payload:JSON.stringify(args||[]),callback});document.body.appendChild(script)})}
  function showScreen(target){screens.forEach(screen=>screen.classList.toggle('active',screen===target));window.scrollTo(0,0)}
  function loadVoices(){const voices=speechSynthesis.getVoices()||[];koreanVoice=voices.find(voice=>String(voice.lang).replace('_','-').toLowerCase()==='ko-kr')||voices.find(voice=>String(voice.lang).toLowerCase().startsWith('ko'))||null}
  loadVoices();if('onvoiceschanged' in speechSynthesis)speechSynthesis.onvoiceschanged=loadVoices;
  function speak(text,onEnd){speechSynthesis.cancel();loadVoices();const utterance=new SpeechSynthesisUtterance(text);utterance.lang='ko-KR';if(koreanVoice)utterance.voice=koreanVoice;utterance.rate=.82;utterance.pitch=1;utterance.onend=()=>onEnd&&onEnd();utterance.onerror=()=>onEnd&&onEnd();speechSynthesis.speak(utterance)}
  function speakReading(){const item=selectedSentences[readingIndex];if(!item)return;const guide=document.getElementById('readingGuide'),done=document.getElementById('readDoneBtn');guide.textContent='문장을 잘 들어 보세요. 👂';done.disabled=true;speak(item.sentence,()=>{guide.textContent='이제 태태가 천천히 소리 내어 읽어 보세요! 🗣️';done.disabled=false})}
  function normalize(value){return String(value||'').replace(/[\s.,!?~·…'\"“”‘’]/g,'').toLowerCase()}
  function shuffle(items){const result=items.slice();for(let i=result.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[result[i],result[j]]=[result[j],result[i]]}return result}
  function makeWrongWord(word){const swaps=[['됐','됬'],['돼','되'],['되','돼'],['않','안'],['안','않'],['었','엇'],['맑','말'],['같','갇'],['낳','낫'],['웬','왠'],['며칠','몇일'],['습니다','읍니다'],['이에요','이예요'],['예요','에요']];for(const pair of swaps)if(word.includes(pair[0]))return word.replace(pair[0],pair[1]);if(word.length>1)return word.slice(0,-1)+(word.endsWith('요')?'여':'요');return word+'?'}
  function focusOf(item){return item.focus&&item.sentence.includes(item.focus)?item.focus:item.sentence.split(/\s+/).filter(Boolean).sort((a,b)=>b.length-a.length)[0]||item.sentence}
  function wrongSentenceOf(item){if(item.wrongSentence)return item.wrongSentence;const focus=focusOf(item);return item.sentence.replace(focus,makeWrongWord(focus))}
  function choicesOf(item){const correct=focusOf(item),supplied=(item.choices||[]).filter(Boolean),pool=[correct].concat(supplied,[makeWrongWord(correct),correct.replace(/요$/,'여'),correct.replace(/습니다$/,'읍니다')]);return shuffle([...new Set(pool.filter(value=>value&&value!==correct).slice(0,3)),correct])}
  function blankQuestionOf(item){const correct=focusOf(item),variants=choicesOf(item),correctChars=Array.from(correct);let blankIndex=correctChars.findIndex((char,index)=>/[가-힣]/.test(char)&&variants.some(value=>{const chars=Array.from(value);return chars[index]&&chars[index]!==char}));if(blankIndex<0)blankIndex=correctChars.findIndex(char=>/[가-힣]/.test(char));if(blankIndex<0)blankIndex=0;const answer=correctChars[blankIndex],fallback=['위','윗','이','안','않','에','예','되','돼','어','었','아'];const options=[...new Set(variants.map(value=>Array.from(value)[blankIndex]).filter(value=>value&&/[가-힣]/.test(value)).concat(answer))];for(const value of fallback){if(options.length>=3)break;if(!options.includes(value))options.push(value)}correctChars[blankIndex]='＿';return{prompt:correctChars.join(''),answer,options:shuffle([answer,...options.filter(value=>value!==answer).slice(0,2)])}}
  let blankAnswer, questionMode;
  function blocksOf(item) {
    const text = item.sentence.trim();
    const words = text.split(/\s+/);
    if (words.length > 1) return words;
    return /^[가-힣]{3,}$/.test(text) ? Array.from(text) : [];
  }
  function renderBlocks(item, area, submit) {
    const parts = blocksOf(item);
    const order = shuffle(parts);
    if (order.every((v,i) => v === parts[i])) {
      const other = order.findIndex(v => v !== order[0]);
      if (other >= 0) [order[0],order[other]] = [order[other],order[0]];
    }
    const tray = document.createElement('div'), bank = document.createElement('div');
    tray.className = bank.className = 'block-row';
    area.append(tray,bank);
    submit.disabled = true;
    order.forEach(value => {
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.textContent = value;
      tile.onclick = () => {
        if (answerLocked) return;
        (tile.parentNode === bank ? tray : bank).append(tile);
        selectedChoice = [...tray.children].map(el => el.textContent).join(/\s/.test(item.sentence.trim()) ? ' ' : '');
        submit.disabled = tray.children.length !== parts.length;
      };
      bank.append(tile);
    });
  }
  function practiceAudioText(item){return questionMode==='fix'?focusOf(item):item.sentence}

  function renderPlan(plan){if(!plan){document.getElementById('planDays').textContent='자유 연습';document.getElementById('planName').textContent='한글 문장 익히기';document.getElementById('planRange').textContent='연습할 차시를 골라 주세요.';return}document.getElementById('planDays').textContent=plan.daysLeft===null?'':plan.daysLeft>0?`D-${plan.daysLeft}`:plan.daysLeft===0?'오늘 시험!':'시험 완료';document.getElementById('planName').textContent=plan.planName;document.getElementById('planRange').textContent=plan.lessons.length?`시험 범위: ${plan.lessons.join(', ')}`:'연습할 차시를 골라 주세요.'}
  function renderHomeProgress(){const items=allSentences.filter(item=>item.lesson===lessonSelect.value),count=items.filter(item=>todayReadIds.has(item.id)).length;document.getElementById('todayProgress').textContent=`${count} / ${items.length}문장`;document.getElementById('progressBar').style.width=items.length?`${Math.round(count/items.length*100)}%`:'0%';document.getElementById('wrongCount').textContent=reviewItems().length}
  function updateProgress(mode, current, total) {
    const meter = document.getElementById(mode + 'Meter');
    meter.max = total;
    meter.value = current;
    document.getElementById(mode + 'Progress').textContent = current + ' / ' + total;
  }
  function renderReading(){const item=selectedSentences[readingIndex];if(!item){finishReading();return}updateProgress('reading', readingIndex + 1, selectedSentences.length);const target=document.getElementById('sentenceText');target.textContent='';const focus=focusOf(item);if(focus&&item.sentence.includes(focus)){const parts=item.sentence.split(focus);parts.forEach((part,index)=>{target.append(document.createTextNode(part));if(index<parts.length-1){const mark=document.createElement('mark');mark.textContent=focus;target.append(mark)}})}else target.textContent=item.sentence;document.getElementById('focusText').textContent=focus||'문장을 천천히 읽어 보세요';document.getElementById('explanationText').textContent=item.explanation||item.hint||'';document.getElementById('focusCard').style.display=(focus||item.explanation||item.hint)?'block':'none';document.getElementById('readingGuide').textContent='먼저 문장을 들어 보세요.';document.getElementById('readDoneBtn').disabled=true;setTimeout(speakReading,250)}
  async function markRead(){const item=selectedSentences[readingIndex],button=document.getElementById('readDoneBtn');button.disabled=true;button.textContent='기록하는 중...';try{await api('saveKoreanReadingProgress',[{userName:USER,lesson:item.lesson,sentenceId:item.id}]);todayReadIds.add(item.id);readingIndex++;button.textContent='읽었어요';renderReading()}catch(error){button.textContent='읽었어요';button.disabled=false;showToast(error.message)}}
  function startReading(){selectedSentences=allSentences.filter(item=>item.lesson===lessonSelect.value);if(!selectedSentences.length)return showToast('이 차시에 등록된 문장이 없어요.');readingIndex=0;showScreen(document.getElementById('readingScreen'));renderReading()}
  function finishReading(){speechSynthesis.cancel();document.getElementById('completeIcon').textContent='🎉';document.getElementById('completeTitle').textContent='문장 익히기 완료!';document.getElementById('completeText').textContent=`${selectedSentences.length}문장을 모두 소리 내어 읽었어요.\n읽기 연습은 놀이 시간 적립에는 포함되지 않아요.`;document.getElementById('completeWrongBtn').hidden=true;showScreen(document.getElementById('completeScreen'))}

  function reviewItems() {
    return allSentences.filter(item => wrongIds.has(item.id));
  }
  function openReview() {
    const items = reviewItems();
    const list = document.getElementById('wrongItems');
    list.replaceChildren();
    for (const item of items) {
      const row = document.createElement('li');
      const text = document.createElement('strong');
      text.textContent = item.sentence;
      const listen = document.createElement('button');
      listen.type = 'button';
      listen.textContent = '🔊 듣기';
      listen.onclick = () => speak(item.sentence);
      row.append(text, listen);
      list.append(row);
    }
    document.getElementById('wrongListStatus').textContent = items.length
      ? '퀴즈와 시험에서 틀린 말을 다시 들어 봐요.'
      : '지금은 다시 볼 말이 없어요.';
    document.getElementById('wrongPractice').hidden = !items.length;
    document.getElementById('wrongExam').hidden = !items.length;
    showScreen(document.getElementById('wrongListScreen'));
  }
  document.getElementById('wrongListHome').onclick = returnHome;
  document.getElementById('wrongPractice').onclick = () => startPractice('reviewFix');
  document.getElementById('wrongExam').onclick = () => startPractice('wrong');

  function startPractice(mode){if(mode==='review'){openReview();return}if(mode==='quiz'){showScreen(document.getElementById('quizMenuScreen'));return}practiceMode=mode;selectedSentences=['wrong','reviewFix'].includes(mode)?reviewItems():allSentences.filter(item=>item.lesson===lessonSelect.value);if(mode==='blocks'){
    selectedSentences=selectedSentences.filter(item=>new Set(blocksOf(item)).size>1);
    if(!selectedSentences.length)return showToast('이 차시에는 블록으로 나눌 말이 없어요. 다른 퀴즈를 골라 주세요.');
  }if(!selectedSentences.length)return showToast(mode==='wrong'?'현재 다시 풀 틀린 문장이 없어요.':'이 차시에 등록된 문장이 없어요.');selectedSentences=shuffle(selectedSentences);if(mode==='mixed')selectedSentences=selectedSentences.slice(0,5);practiceIndex=0;practiceResults=[];examGrades=new Map();if(mode==='exam'||mode==='wrong'){practiceMode='exam';document.getElementById('examQuestionCount').textContent=`총 ${selectedSentences.length}문제를 풀어요.`;showScreen(document.getElementById('examStartScreen'));return}showScreen(document.getElementById('practiceScreen'));renderPractice()}
  function beginExam(){practiceIndex=0;showScreen(document.getElementById('practiceScreen'));renderPractice()}
  function renderPractice(){
    const item=selectedSentences[practiceIndex];if(!item){practiceMode==='exam'?showExamReview():finishPractice();return}let displayMode=practiceMode==='reviewFix'?'fix':practiceMode;
    if(practiceMode==='mixed'){
      displayMode=['choice','fix','blocks'][practiceIndex%3];
      if(displayMode==='blocks' && new Set(blocksOf(item)).size<2)displayMode='choice';
    }
    questionMode=displayMode;
    const meta=MODES[displayMode];selectedChoice='';answerLocked=false;
    document.getElementById('practiceModeIcon').textContent=meta.icon;document.getElementById('practiceModeTitle').textContent=meta.title;updateProgress('practice', practiceIndex + 1, selectedSentences.length);
    const prompt=document.getElementById('questionPrompt'),choices=document.getElementById('choiceArea'),label=document.getElementById('answerLabel'),input=document.getElementById('answerInput'),listen=document.getElementById('practiceListenBtn'),submit=document.getElementById('submitAnswerBtn');choices.textContent='';input.value='';document.getElementById('answerFeedback').textContent='';document.getElementById('answerFeedback').className='answer-feedback';document.getElementById('nextQuestionBtn').hidden=true;submit.hidden=displayMode==='choice'||displayMode==='fix';submit.disabled=false;submit.textContent=displayMode==='exam'?'다 썼어요':'정답 확인';listen.hidden=false;listen.textContent=displayMode==='choice'||displayMode==='fix'?'🔊 다시 듣기':'🔊 문장 듣기';label.hidden=displayMode==='choice'||displayMode==='fix'||displayMode==='exam';
    if(displayMode==='blocks'){
      label.hidden=true;
      prompt.textContent='듣고 순서대로 눌러요. 고른 블록을 다시 누르면 돌아가요.';
      renderBlocks(item,choices,submit);
      speak(item.sentence);
    }
    else if(displayMode==='choice'){prompt.textContent='잘 듣고 알맞게 쓴 말을 골라요.';choicesOf(item).forEach(value=>{const button=document.createElement('button');button.type='button';button.className='choice-btn';button.textContent=value;button.addEventListener('click',()=>{if(answerLocked)return;selectedChoice=value;choices.querySelectorAll('button').forEach(node=>node.classList.toggle('selected',node===button));submitAnswer()});choices.appendChild(button)});setTimeout(()=>speak(item.sentence),180)}
    else if(displayMode==='fix'){const question=blankQuestionOf(item);blankAnswer=question.answer;prompt.textContent=question.prompt;question.options.forEach(value=>{const button=document.createElement('button');button.type='button';button.className='choice-btn';button.textContent=value;button.addEventListener('click',()=>{if(answerLocked)return;selectedChoice=value;choices.querySelectorAll('button').forEach(node=>node.classList.toggle('selected',node===button));submitAnswer()});choices.appendChild(button)});setTimeout(()=>speak(focusOf(item)),180)}
    else if(displayMode==='exam'){prompt.textContent='문장을 듣고 공책에 써요.\n다 쓰면 아래 버튼을 눌러 주세요.';setTimeout(()=>speak(item.sentence),180)}
  }
  function isCorrect(item,answer){
    const expected=questionMode==='fix'?blankAnswer:questionMode==='choice'?focusOf(item):item.sentence;
    return normalize(answer)===normalize(expected);
  }
  async function submitAnswer(){
    if(answerLocked)return;if(practiceMode==='exam'){practiceIndex++;renderPractice();return}const item=selectedSentences[practiceIndex],answer=selectedChoice;if(!answer)return showToast('정답을 먼저 골라 주세요.');answerLocked=true;const correct=isCorrect(item,answer);practiceResults.push({item,correct,answer});const button=document.getElementById('submitAnswerBtn');button.disabled=true;button.textContent='기록하는 중...';
    const feedbackNode = document.getElementById('answerFeedback');
    feedbackNode.textContent = correct ? '정답이에요! 🎉' : '정답은 ' + focusOf(item) + '예요.';
    feedbackNode.classList.add(correct ? 'good' : 'bad');
    const saveResult = () => api('saveKoreanPracticeResult',[{userName:USER,lesson:item.lesson,sentenceId:item.id,mode:questionMode,correct,answer}]);
    try {
      let saved;
      try { saved = await saveResult(); }
      catch (error) {
        if (!confirm('학습 기록을 저장하지 못했어요. 다시 저장할까요?')) throw error;
        saved = await saveResult();
      }
      wrongIds = new Set(saved.wrongSentenceIds || []);
    } catch (error) { showToast('이번 답은 저장되지 않았어요.'); }
    button.textContent='정답 확인';
    const isBlankMode=questionMode==='fix';const feedback=document.getElementById('answerFeedback');feedback.classList.add(correct?'good':'bad');feedback.textContent=correct?'정답이에요! 정말 잘했어요. 🎉':`한 번 더 기억해요.\n정답: ${questionMode==='choice'||isBlankMode?focusOf(item):item.sentence}`;if(questionMode==='choice'||isBlankMode){const expected=isBlankMode?blankAnswer:focusOf(item);document.querySelectorAll('.choice-btn').forEach(node=>{if(normalize(node.textContent)===normalize(expected))node.classList.add('correct');else if(node.classList.contains('selected'))node.classList.add('wrong-answer')})}document.getElementById('submitAnswerBtn').hidden=true;document.getElementById('nextQuestionBtn').hidden=false;
  }
  function nextQuestion(){practiceIndex++;renderPractice()}
  function showExamReview(){speechSynthesis.cancel();renderExamReview();showScreen(document.getElementById('examReviewScreen'))}
  function renderExamReview(){const list=document.getElementById('examAnswerList');list.textContent='';selectedSentences.forEach((item,index)=>{const card=document.createElement('article');card.className='exam-answer-card';const answer=document.createElement('div');answer.innerHTML=`<span>${index+1}번 정답</span><strong></strong>`;answer.querySelector('strong').textContent=item.sentence;const actions=document.createElement('div');actions.className='grade-actions';[['맞았어요',true],['틀렸어요',false]].forEach(([label,value])=>{const button=document.createElement('button');button.type='button';button.textContent=label;button.classList.toggle(value?'right':'wrong',examGrades.get(item.id)===value);button.addEventListener('click',()=>{examGrades.set(item.id,value);renderExamReview()});actions.appendChild(button)});card.append(answer,actions);list.appendChild(card)});document.getElementById('reviewProgress').textContent=`${examGrades.size} / ${selectedSentences.length}`;document.getElementById('saveExamGradeBtn').disabled=examGrades.size!==selectedSentences.length}
  async function saveExamGrades(){if(examGrades.size!==selectedSentences.length)return showToast('모든 문장을 채점해 주세요.');const button=document.getElementById('saveExamGradeBtn');button.disabled=true;button.textContent='점수를 저장하는 중...';const results=selectedSentences.map(item=>({lesson:item.lesson,sentenceId:item.id,correct:examGrades.get(item.id)}));try{const saved=await api('saveKoreanExamResults',[{userName:USER,results}]);wrongIds=new Set(saved.wrongSentenceIds||[]);practiceResults=selectedSentences.map(item=>({item,correct:examGrades.get(item.id),answer:'종이시험 자기채점'}));finishPractice()}catch(error){button.disabled=false;button.textContent='채점 완료';showToast(error.message)}}
  function finishPractice(){speechSynthesis.cancel();const correct=practiceResults.filter(result=>result.correct).length,total=practiceResults.length,percent=total?Math.round(correct/total*100):0;document.getElementById('completeIcon').textContent=percent===100?'🏆':'🎉';document.getElementById('completeTitle').textContent=practiceMode==='exam'?'실전 시험 결과':'연습 완료!';document.getElementById('completeText').textContent=`${total}문제 중 ${correct}문제를 맞혔어요. (${percent}점)${practiceMode==='exam'&&correct<total?'\n틀린 문장은 복습 목록에 저장했어요.':''}`;document.getElementById('completeWrongBtn').hidden=!wrongIds.size;renderHomeProgress();showScreen(document.getElementById('completeScreen'))}
  function returnHome(){speechSynthesis.cancel();showScreen(document.getElementById('homeScreen'));renderHomeProgress()}
  function showToast(message){const toast=document.getElementById('toast');toast.textContent=message;toast.classList.add('show');clearTimeout(showToast.timer);showToast.timer=setTimeout(()=>toast.classList.remove('show'),2300)}
  function initialize(data){allSentences=data.sentences||[];todayReadIds=new Set(allSentences.filter(item=>item.readToday).map(item=>item.id));wrongIds=new Set(data.wrongSentenceIds||[]);lessonSelect.innerHTML='';(data.lessons||[]).forEach(lesson=>{const option=document.createElement('option');option.value=lesson;option.textContent=lesson;lessonSelect.appendChild(option)});const planned=data.plan&&data.plan.lessons&&data.plan.lessons.find(lesson=>(data.lessons||[]).includes(lesson));if(planned)lessonSelect.value=planned;lessonSelect.disabled=false;document.querySelectorAll('[data-mode]').forEach(button=>button.disabled=!allSentences.length);renderPlan(data.plan);renderHomeProgress();document.getElementById('homeStatus').textContent=allSentences.length?'':'등록된 문장이 없어요.';if(planned && new URLSearchParams(location.search).get('start')==='plan')startReading()}
  document.getElementById('quizMenuBack').onclick=returnHome;
  lessonSelect.addEventListener('change',renderHomeProgress);document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>button.dataset.mode==='reading'?startReading():startPractice(button.dataset.mode)));document.getElementById('listenBtn').addEventListener('click',speakReading);document.getElementById('listenAgainBtn').addEventListener('click',speakReading);document.getElementById('readDoneBtn').addEventListener('click',markRead);document.getElementById('readingHomeBtn').addEventListener('click',returnHome);document.getElementById('examStartHomeBtn').addEventListener('click',returnHome);document.getElementById('beginExamBtn').addEventListener('click',beginExam);document.getElementById('practiceHomeBtn').addEventListener('click',returnHome);document.getElementById('reviewHomeBtn').addEventListener('click',returnHome);document.getElementById('practiceListenBtn').addEventListener('click',()=>{const item=selectedSentences[practiceIndex];if(item)speak(practiceAudioText(item))});document.getElementById('submitAnswerBtn').addEventListener('click',submitAnswer);document.getElementById('nextQuestionBtn').addEventListener('click',nextQuestion);document.getElementById('saveExamGradeBtn').addEventListener('click',saveExamGrades);document.getElementById('answerInput').addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();document.getElementById('nextQuestionBtn').hidden?submitAnswer():nextQuestion()}});document.getElementById('completeWrongBtn').addEventListener('click',openReview);document.getElementById('completeHomeBtn').addEventListener('click',returnHome);
  api('getKoreanInitialData',[USER]).then(initialize).catch(error=>{document.getElementById('homeStatus').textContent=error.message;document.getElementById('planName').textContent='한글 학습을 준비해 주세요';document.getElementById('planRange').textContent='한글 시트 연결이 필요합니다.'});
})();
