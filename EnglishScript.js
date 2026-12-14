const GAS_WEB_APP_URL = window.GAS_WEB_APP_URL || '';

  if (!window.google || !google.script || !google.script.run) {
    window.google = window.google || {};
    google.script = google.script || {};
    google.script.run = createGasApiRunner();
  }

  function createGasApiRunner(handlers = {}) {
    let runner;

    runner = new Proxy({}, {
      get: function(target, prop) {
        if (prop === 'then') return undefined;

        if (prop === 'withSuccessHandler') {
          return function(handler) {
            return createGasApiRunner({
              success: handler,
              failure: handlers.failure
            });
          };
        }

        if (prop === 'withFailureHandler') {
          return function(handler) {
            return createGasApiRunner({
              success: handlers.success,
              failure: handler
            });
          };
        }

        return function(...args) {
          callGasApi(String(prop), args)
            .then(function(result) {
              if (handlers.success) handlers.success(result);
            })
            .catch(function(error) {
              if (handlers.failure) {
                handlers.failure({ message: error.message });
                return;
              }

              alert(error.message);
            });

          return runner;
        };
      }
    });

    return runner;
  }

  function callGasApi(action, args) {
    if (!GAS_WEB_APP_URL) {
      return Promise.reject(
        new Error('Apps Script 웹앱 URL을 index.html의 GAS_WEB_APP_URL에 입력해주세요.')
      );
    }

    if (['getAdminMinuteRequestsSecure','adminProcessMinuteRequestEnhanced'].includes(action)) {
      return fetch(GAS_WEB_APP_URL, {
        method: 'POST',
        body: JSON.stringify({action, args})
      }).then(response => response.json()).then(data => {
        if (!data.ok) throw new Error(data.error || '관리자 요청에 실패했습니다.');
        return data.result;
      });
    }
    return new Promise(function(resolve, reject) {
      const callbackName =
        `gasCallback_${Date.now()}_${Math.random().toString(36).slice(2)}`;
      const script = document.createElement('script');
      const timeout = setTimeout(function() {
        cleanup();
        reject(new Error('Apps Script 응답 시간이 초과되었습니다.'));
      }, 30000);

      function cleanup() {
        clearTimeout(timeout);
        delete window[callbackName];

        if (script.parentNode) {
          script.parentNode.removeChild(script);
        }
      }

      window[callbackName] = function(response) {
        cleanup();

        if (!response || response.ok !== true) {
          reject(new Error(response && response.error
            ? response.error
            : 'Apps Script 요청에 실패했습니다.'
          ));
          return;
        }

        resolve(response.result);
      };

      const params = new URLSearchParams({
        action,
        payload: JSON.stringify(args),
        callback: callbackName
      });

      script.onerror = function() {
        cleanup();
        reject(new Error('Apps Script 웹앱을 불러오지 못했습니다.'));
      };
      script.src = `${GAS_WEB_APP_URL}?${params.toString()}`;
      document.body.appendChild(script);
    });
  }

  let allWords = [];
  let selectedWords = [];
  let selectedSentences = [];
  let selectedLesson = '전체';
  let userName = window.SINGLE_USER_NAME || '태태';

  let studyIndex = 0;
  let studyTimer = null;
  let isPaused = false;

  let quizList = [];
  let quizIndex = 0;
  let currentQuiz = null;

  let totalAttempts = 0;
  let correctCount = 0;
  let wrongNotes = [];
  let activePlanLessons = [];
  const isTestMode = new URLSearchParams(window.location.search).get('test') === '1';
  const initialScreen = new URLSearchParams(window.location.search).get('screen');
  const STARTUP_CACHE_KEY = 'ttwordStartupCacheV3-' + new Date().toLocaleDateString();

  const startScreen = document.getElementById('startScreen');
  const studyScreen = document.getElementById('studyScreen');
  const quizSettingScreen = document.getElementById('quizSettingScreen');
  const quizScreen = document.getElementById('quizScreen');
  const rainScreen = document.getElementById('rainScreen');
  const resultScreen = document.getElementById('resultScreen');
  const wrongNoteScreen = document.getElementById('wrongNoteScreen');
  const minuteScreen = document.getElementById('minuteScreen');
  const adminScreen = document.getElementById('adminScreen');

  const userNameInput = document.getElementById('userNameInput');
  const minuteSummary = document.getElementById('minuteSummary');
  const minuteMenuBtn = document.getElementById('minuteMenuBtn');

  const lessonSelect = document.getElementById('lessonSelect');
  const lessonRetryBtn = document.getElementById('lessonRetryBtn');
  const studyBtn = document.getElementById('studyBtn');
  const quizMenuBtn = document.getElementById('quizMenuBtn');
  const wrongNoteBtn = document.getElementById('wrongNoteBtn');

  const studyHomeBtn = document.getElementById('studyHomeBtn');
  const studyWord = document.getElementById('studyWord');
  const studyMeaning = document.getElementById('studyMeaning');
  const studyProgress = document.getElementById('studyProgress');
  const pauseBtn = document.getElementById('pauseBtn');
  const resumeBtn = document.getElementById('resumeBtn');
  const studyQuizBtn = document.getElementById('studyQuizBtn');
  const studySpeakBtn = document.getElementById('studySpeakBtn');

  const quizSettingHomeBtn = document.getElementById('quizSettingHomeBtn');
  let selectedQuizType = 'sound-to-spelling';
  const quizTypeButtons =  document.querySelectorAll('.quiz-type-btn');


  const quizHomeBtn = document.getElementById('quizHomeBtn');
  const backToQuizSettingBtn = document.getElementById('backToQuizSettingBtn');
  const quizProgress = document.getElementById('quizProgress');
  const quizType = document.getElementById('quizType');
  const quizQuestion = document.getElementById('quizQuestion');
  const replayBtn = document.getElementById('replayBtn');
  const choiceList = document.getElementById('choiceList');
  const resultBox = document.getElementById('resultBox');
  const rainHomeBtn = document.getElementById('rainHomeBtn');
  const rainScore = document.getElementById('rainScore');
  const rainLives = document.getElementById('rainLives');
  const rainDirection = document.getElementById('rainDirection');
  const rainPrompt = document.getElementById('rainPrompt');
  const rainField = document.getElementById('rainField');
  const rainMessage = document.getElementById('rainMessage');
  let rainAnimationId = 0;
  let rainItems = [];
  let rainRound = 0;
  let rainLifeCount = 3;
  let rainLastTime = 0;
  let rainRoundResolved = false;
  let rainCorrectWordIds = [];

  const finalResultText = document.getElementById('finalResultText');
  const goWrongNoteBtn = document.getElementById('goWrongNoteBtn');
  const resultQuizBtn = document.getElementById('resultQuizBtn');
  const resultHomeBtn = document.getElementById('resultHomeBtn');

  const wrongHomeBtn = document.getElementById('wrongHomeBtn');
  const wrongList = document.getElementById('wrongList');

  const minuteHomeBtn = document.getElementById('minuteHomeBtn');
  const minuteDetailText = document.getElementById('minuteDetailText');
  const useMinuteInput = document.getElementById('useMinuteInput');
  const useMinuteBtn = document.getElementById('useMinuteBtn');
  const minuteRequestList = document.getElementById('minuteRequestList');

  const adminHomeBtn = document.getElementById('adminHomeBtn');
  const adminPasswordInput = document.getElementById('adminPasswordInput');
  const adminLoginBtn = document.getElementById('adminLoginBtn');
  const adminStatusText = document.getElementById('adminStatusText');
  const adminRequestList = document.getElementById('adminRequestList');

  let didInit = false;

  function runInit() {
    if (didInit) return;
    didInit = true;
    init();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', runInit);
  } else {
    runInit();
  }

  function init() {
    userNameInput.value = userName;
    if (isTestMode) {
      document.getElementById('testModeBanner').classList.remove('hidden');
      minuteMenuBtn.disabled = true;
      minuteMenuBtn.title = '테스트 모드에서는 시간 신청을 사용할 수 없어요.';
    }
    try {
      const cached = JSON.parse(localStorage.getItem(STARTUP_CACHE_KEY) || 'null');
      if (cached) renderInitialData(cached);
      const snapshot = JSON.parse(sessionStorage.getItem('tt-dashboard') || 'null');
      if (snapshot && snapshot.day === new Date().toLocaleDateString()) renderInitialData(snapshot.data);
    } catch (error) {}
    loadInitialData();
    if (initialScreen === 'minute') {
      openMinuteScreen();
    } else if (initialScreen === 'admin') {
      adminStatusText.textContent = '관리자 비밀번호를 입력해 주세요.';
      adminRequestList.innerHTML = '';
      showScreen('admin');
    }
  }

  function loadInitialData() {
    lessonSelect.disabled = true;
    google.script.run
      .withSuccessHandler(function(data) {
        renderInitialData(data);
        localStorage.setItem(STARTUP_CACHE_KEY, JSON.stringify(data));
      })
      .withFailureHandler(function(error) {
        lessonSelect.disabled = false;
        if (lessonRetryBtn) lessonRetryBtn.classList.remove('hidden');
        showToast(error.message || '데이터를 불러오지 못했어요.');
      })
      .getInitialData(userName);
  }

  function renderInitialData(data) {
    if (data.lessons && data.lessons.length) loadLessons(data.lessons);
    if (data.summary) renderMinuteSummary(data.summary);
    activePlanLessons = data.plan && data.plan.active ? (data.plan.lessons || []) : [];
    renderPlanSummary(data.plan);
    if (data.attendance) renderAttendance(data.attendance);
    applyActivePlanSelection();
    lessonSelect.disabled = false;
    if (lessonRetryBtn) lessonRetryBtn.classList.add('hidden');
  }

  function loadActivePlan() {
    google.script.run
      .withSuccessHandler(function(data) {
        activePlanLessons = data && data.plan && data.plan.active
          ? (data.plan.lessons || []) : [];
        if (data && data.plan) renderPlanSummary(data.plan);
        if (data && data.attendance) renderAttendance(data.attendance);
        applyActivePlanSelection();
      })
      .withFailureHandler(function() {})
      .getDashboardData(userName);
  }

  function applyActivePlanSelection() {
    if (!activePlanLessons.length || !lessonSelect.options.length) return;
    const label = document.getElementById('activePlanLabel');
    if (activePlanLessons.length === 1) {
      const target = activePlanLessons[0];
      const exists = [...lessonSelect.options].some(function(option) {
        return option.value === target;
      });
      if (exists) lessonSelect.value = target;
    } else {
      let planOption = [...lessonSelect.options].find(function(option) {
        return option.value === '__PLAN__';
      });
      if (!planOption) {
        planOption = document.createElement('option');
        planOption.value = '__PLAN__';
        lessonSelect.insertBefore(planOption, lessonSelect.firstChild);
      }
      planOption.textContent = `이번 시험: ${activePlanLessons.join(', ')}`;
      lessonSelect.value = '__PLAN__';
    }
    if (label) {
      label.textContent = `시험 범위가 자동 선택됐어요: ${activePlanLessons.join(', ')}`;
      label.classList.remove('hidden');
    }
  }

  function renderPlanSummary(plan) {
    const card = document.getElementById('studyPlanCard');
    if (!card) return;
    if (!plan || !plan.active) { card.classList.add('hidden'); return; }
    card.classList.remove('hidden');
    card.classList.remove('loading-card');
    document.getElementById('planName').textContent = plan.planName || '이번 시험 준비';
    document.getElementById('planLessons').textContent = `시험 범위: ${(plan.lessons || []).join(', ')}`;
    document.getElementById('planDaysLeft').textContent = plan.daysLeft > 0 ? `D-${plan.daysLeft}` : plan.daysLeft === 0 ? '오늘 시험!' : '시험 완료';
    document.getElementById('dailyGoalText').textContent = `${plan.todayCorrect || 0} / ${plan.dailyGoalCount || 0}단어`;
    const rate = plan.dailyGoalCount ? Math.min(100, Math.round((plan.todayCorrect || 0) / plan.dailyGoalCount * 100)) : 0;
    document.getElementById('dailyGoalBar').style.width = `${rate}%`;
    document.getElementById('masteryText').textContent = `외웠어요 ${plan.masteredCount || 0} / ${plan.totalWords || 0}단어`;
  }

  function renderAttendance(attendance) {
    const list = document.getElementById('weeklyAttendance');
    if (!list || !attendance) return;
    list.innerHTML = '';
    (attendance.week || []).forEach(function(day) {
      const item = document.createElement('div');
      item.className = `attendance-day${day.done ? ' done' : ''}${day.today ? ' today' : ''}`;
      item.innerHTML = `<span>${day.label}</span><i>${day.done ? '✓' : '·'}</i>`;
      list.appendChild(item);
    });
    const streakText = document.getElementById('streakText');
    const hint = document.getElementById('attendanceHint');
    if (attendance.milestoneBonus && attendance.milestoneBonus.minute > 0) {
      streakText.textContent = `${attendance.streak}일 연속 출석! 대단해요.`;
      hint.textContent = `보상으로 +${attendance.milestoneBonus.minute}분을 받았어요! 🎁`;
    } else if (attendance.todayDone) {
      streakText.textContent = `${attendance.streak}일째 연속 출석 중!`;
      hint.textContent = `${attendance.totalAttendance}번째 출석이에요. 태태님, 오늘도 멋져요!`;
    } else if (attendance.streak > 0) {
      streakText.textContent = `${attendance.streak}일째 연속 출석 중!`;
      hint.textContent = `${attendance.totalAttendance + 1}번째 출석을 향해, 태태님 힘내세요!`;
    } else {
      streakText.textContent = '오늘부터 새로운 기록을 시작해요!';
      hint.textContent = '퀴즈 50점 이상이면 자동으로 출석해요.';
    }
  }

  function loadLessonOptions() {
    lessonSelect.innerHTML = '<option>불러오는 중...</option>';
    lessonSelect.disabled = true;
    if (lessonRetryBtn) lessonRetryBtn.classList.add('hidden');
    google.script.run
      .withSuccessHandler(function(lessons) {
        if (!lessons || lessons.length === 0) {
          lessonSelect.innerHTML = '<option>단어 없음</option>';
          return;
        }

        loadLessons(lessons);
        lessonSelect.disabled = false;
      })
      .withFailureHandler(function(error) {
        lessonSelect.innerHTML = '<option>차시를 불러오지 못했어요</option>';
        lessonSelect.disabled = true;
        if (lessonRetryBtn) lessonRetryBtn.classList.remove('hidden');
        showToast('연결을 확인하고 다시 눌러 주세요.');
      })
      .getLessons();
  }

  function requireUserName() {
    userName = window.SINGLE_USER_NAME || '태태';
    return true;
  }

  function showToast(message) {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(function() {
      toast.classList.remove('show');
    }, 2400);
  }

  function loadLessons(lessons) {
    lessonSelect.innerHTML = '';

    lessons.forEach(function(lesson) {
      const option = document.createElement('option');
      option.value = lesson;
      option.textContent = lesson;
      lessonSelect.appendChild(option);
    });
    applyActivePlanSelection();
  }

  function prepareSelectedWords() {
    if (selectedWords.length < 3) {
      alert('객관식 퀴즈를 위해 선택한 차시에 단어가 최소 3개 필요합니다.');
      return false;
    }

    return true;
  }

  function loadSelectedWords(callback) {
    selectedLesson = lessonSelect.value;

    if (!selectedLesson || selectedLesson === '불러오는 중...') {
      alert('학습 차시를 먼저 불러와주세요.');
      loadLessonOptions();
      return;
    }

    const method = selectedLesson === '__PLAN__' ? 'getWords' : 'getWordsByLesson';
    const runner = google.script.run
      .withSuccessHandler(function(data) {
        selectedWords = selectedLesson === '__PLAN__'
          ? (data || []).filter(function(word) { return activePlanLessons.includes(word.lesson); })
          : (data || []);
        shuffleArray(selectedWords);
        allWords = selectedWords;
        if (selectedLesson === '__PLAN__') selectedLesson = activePlanLessons.join(', ');

        if (!prepareSelectedWords()) return;

        callback();
      })
      .withFailureHandler(function(error) {
        alert(error.message);
      });
    if (method === 'getWords') runner.getWords();
    else runner.getWordsByLesson(selectedLesson);
  }

  function startStudy() {
    if (!requireUserName()) return;

    loadSelectedWords(function() {
      studyIndex = 0;
      isPaused = false;

      pauseBtn.classList.remove('hidden');
      resumeBtn.classList.add('hidden');

      showScreen('study');
      startAutoStudy();
      isPaused = true;
      pauseBtn.classList.add("hidden");
      resumeBtn.classList.remove("hidden");
      showStudyWord();
    });
  }

  function showStudyWord() {
  const item = selectedWords[studyIndex];

  studyWord.textContent = item.english;
  studyMeaning.textContent = item.korean;
  studyProgress.textContent =
    `${studyIndex + 1} / ${selectedWords.length}`;

  speakStudyWord(item);
}

  function startAutoStudy() {
    clearInterval(studyTimer);

    studyTimer = setInterval(function() {
      if (isPaused) return;

      studyIndex++;

      if (studyIndex >= selectedWords.length) {
        studyIndex = 0;
      }

      showStudyWord();
    }, 4000);
  }

  function pauseStudy() {
    isPaused = true;
    speechSynthesis.cancel();

    pauseBtn.classList.add('hidden');
    resumeBtn.classList.remove('hidden');
  }

  function resumeStudy() {
    isPaused = false;

    resumeBtn.classList.add('hidden');
    pauseBtn.classList.remove('hidden');

    showStudyWord();
  }

  function stopStudy() {
    clearInterval(studyTimer);
    studyTimer = null;
    speechSynthesis.cancel();
  }

  function openQuizSetting() {
    if (!requireUserName()) return;
    selectedLesson = lessonSelect.value;
    if (!selectedLesson || selectedLesson === '불러오는 중...') {
      alert('학습 차시를 먼저 불러와주세요.');
      return;
    }
    stopStudy();
    quizTypeButtons.forEach(function(btn) {
      btn.classList.remove('active');
    });
    selectedQuizType = '';
    showScreen('quizSetting');
  }




  function startQuiz() {

  quizList = [];
  quizIndex = 0;
  totalAttempts = 0;
  correctCount = 0;
  wrongNotes = [];

    const maxCount = selectedQuizType === "exam" ? selectedWords.length : Math.min(5, selectedWords.length);
    const baseWords = [...selectedWords];
    shuffleArray(baseWords);

    for (let i = 0; i < maxCount; i++) {
      const word = baseWords[i % baseWords.length];

      let type = selectedQuizType === 'exam' ? 'meaning-to-spelling' : selectedQuizType;

      if (type === 'random') {
        const types = [
          'sound-to-spelling',
          'meaning-to-spelling',
          'spelling-to-meaning',
          'missing-letter',
          'word-block'
        ];
        shuffleArray(types);
        type = types[0];
      }

      if (type === 'word-meaning-random') {
        const types = [
          'meaning-to-spelling',
          'spelling-to-meaning'
        ];
        shuffleArray(types);
        type = types[0];
      }

      quizList.push({
        type,
        word
      });
    }

    shuffleArray(quizList);

    showScreen('quiz');
    showQuiz();
  }

  function loadSelectedSentences(callback) {
    selectedLesson = lessonSelect.value;
    if (!selectedLesson || selectedLesson === '불러오는 중...') {
      alert('학습 차시를 먼저 불러와주세요.');
      return;
    }

    const planSelection = selectedLesson === '__PLAN__';
    const runner = google.script.run
      .withSuccessHandler(function(data) {
        selectedSentences = planSelection
          ? (data || []).filter(function(sentence) { return activePlanLessons.includes(sentence.lesson); })
          : (data || []);
        if (planSelection) selectedLesson = activePlanLessons.join(', ');
        if (!selectedSentences.length) {
          alert('선택한 차시에 사용할 문장이 없습니다. sentences 시트를 확인해주세요.');
          return;
        }
        callback();
      })
      .withFailureHandler(function(error) { alert(error.message); });

    if (planSelection) runner.getSentences();
    else runner.getSentencesByLesson(selectedLesson);
  }

  function startSentenceQuiz() {
    loadSelectedSentences(function() {
      quizList = [];
      quizIndex = 0;
      totalAttempts = 0;
      correctCount = 0;
      wrongNotes = [];

      const pool = selectedSentences.slice();
      shuffleArray(pool);
      pool.slice(0, 10).forEach(function(sentence) {
        quizList.push({
          type: Math.random() < 0.5 ? 'korean-to-english-sentence' : 'sound-to-korean-sentence',
          sentence
        });
      });
      showScreen('quiz');
      showQuiz();
    });
  }

  function startRainGame() {
    stopRainGame();
    quizList = [];
    quizIndex = 0;
    totalAttempts = 0;
    correctCount = 0;
    wrongNotes = [];
    rainRound = 0;
    rainLifeCount = 3;
    rainCorrectWordIds = [];
    const pool = [...selectedWords];
    shuffleArray(pool);
    for (let i = 0; i < 10; i++) {
      quizList.push({ type: 'rain-game', word: pool[i % pool.length] });
    }
    updateRainHud();
    showScreen('rain');
    startRainRound();
  }

  function startRainRound() {
    cancelAnimationFrame(rainAnimationId);
    rainItems = [];
    rainRoundResolved = false;
    rainLastTime = 0;
    [...rainField.querySelectorAll('.rain-word')].forEach(function(node) { node.remove(); });
    if (rainRound >= quizList.length || rainLifeCount <= 0) {
      finishRainGame();
      return;
    }

    const current = quizList[rainRound].word;
    const koreanToEnglish = Math.random() < 0.65;
    rainDirection.textContent = koreanToEnglish ? 'KOREAN → ENGLISH' : 'ENGLISH → KOREAN';
    rainPrompt.textContent = koreanToEnglish ? current.korean : current.english;
    rainMessage.textContent = `${rainRound + 1} / ${quizList.length} · 정답을 잡아요!`;

    const distractors = selectedWords.filter(function(word) { return Number(word.id) !== Number(current.id); });
    shuffleArray(distractors);
    const choices = [current, ...distractors.slice(0, Math.min(3, distractors.length))];
    shuffleArray(choices);
    const lanes = choices.map(function(_, index) { return index; });
    shuffleArray(lanes);

    choices.forEach(function(word, index) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'rain-word';
      button.textContent = koreanToEnglish ? word.english : word.korean;
      button.dataset.correct = String(Number(word.id) === Number(current.id));
      button.style.left = `${5 + lanes[index] * (90 / choices.length)}%`;
      button.style.transform = 'translateX(-10%)';
      rainField.appendChild(button);
      const item = {
        button,
        y: -55 - index * 70,
        speed: (48 + rainRound * 4 + index * 2) * (document.getElementById("slowRain").checked ? 0.6 : 1),
        correct: Number(word.id) === Number(current.id)
      };
      button.addEventListener('click', function() { hitRainWord(item, current); });
      rainItems.push(item);
    });

    rainAnimationId = requestAnimationFrame(animateRain);
  }

  function animateRain(time) {
    if (!rainLastTime) rainLastTime = time;
    const delta = Math.min(0.04, (time - rainLastTime) / 1000);
    rainLastTime = time;
    const bottom = rainField.clientHeight - 50;

    for (const item of rainItems) {
      item.y += item.speed * delta;
      if (!item.correct && item.y > bottom) item.y = -55 - Math.random() * 120;
      item.button.style.top = `${item.y}px`;
      if (item.correct && item.y > bottom) {
        missRainWord();
        return;
      }
    }
    rainAnimationId = requestAnimationFrame(animateRain);
  }

  function hitRainWord(item, current) {
    if (rainRoundResolved) return;
    if (item.correct) {
      rainRoundResolved = true;
      cancelAnimationFrame(rainAnimationId);
      correctCount++;
      rainCorrectWordIds.push(current.id);
      totalAttempts++;
      rainMessage.textContent = 'GOOD! +100';
      rainRound++;
      updateRainHud();
      setTimeout(startRainRound, 500);
      return;
    }

    item.button.classList.add('wrong-hit');
    item.button.disabled = true;
    rainLifeCount--;
    rainMessage.textContent = 'MISS! 다른 단어를 잡아요.';
    updateRainHud();
    if (rainLifeCount <= 0) {
      rainRoundResolved = true;
      cancelAnimationFrame(rainAnimationId);
      totalAttempts++;
      wrongNotes.push({ id: current.id });
      setTimeout(finishRainGame, 500);
    }
  }

  function missRainWord() {
    if (rainRoundResolved) return;
    rainRoundResolved = true;
    cancelAnimationFrame(rainAnimationId);
    const current = quizList[rainRound].word;
    totalAttempts++;
    wrongNotes.push({ id: current.id });
    rainLifeCount--;
    rainRound++;
    rainMessage.textContent = `놓쳤어요! 정답은 ${current.english}`;
    updateRainHud();
    setTimeout(startRainRound, 700);
  }

  function updateRainHud() {
    rainScore.textContent = `SCORE ${String(correctCount * 100).padStart(4, '0')}`;
    rainLives.textContent = `LIFE ${'♥'.repeat(Math.max(0, rainLifeCount))}${'♡'.repeat(Math.max(0, 3 - rainLifeCount))}`;
  }

  function finishRainGame() {
    stopRainGame();
    finishQuiz();
  }

  function stopRainGame() {
    cancelAnimationFrame(rainAnimationId);
    rainAnimationId = 0;
    rainRoundResolved = true;
  }

  function showQuiz() {
    currentQuiz = quizList[quizIndex];
    const item = currentQuiz.word;

    resultBox.textContent = '';
    resultBox.className = 'result';
    choiceList.innerHTML = '';

    quizProgress.textContent =
      `${quizIndex + 1} / ${quizList.length}`;

    if (currentQuiz.type === 'korean-to-english-sentence') {
      quizType.textContent = '한글 보고 영어 문장 만들기';
      quizQuestion.textContent = currentQuiz.sentence.korean;
      replayBtn.classList.add('hidden');
      makeSentenceBlockQuiz(currentQuiz.sentence.englishBlocks, currentQuiz.sentence.english);
      return;
    }

    if (currentQuiz.type === 'sound-to-korean-sentence') {
      quizType.textContent = '영어 듣고 한글 문장 만들기';
      quizQuestion.textContent = '소리를 듣고 문장을 만들어요';
      replayBtn.classList.remove('hidden');
      speakEnglish(currentQuiz.sentence.english);
      makeSentenceBlockQuiz(currentQuiz.sentence.koreanBlocks, currentQuiz.sentence.korean);
      return;
    }

    if (currentQuiz.type === 'sound-to-spelling') {
      quizType.textContent = '듣고 맞추기';
      quizQuestion.textContent = '소리를 듣고 맞추기';
      replayBtn.classList.remove('hidden');
      speakEnglish(item.english);
      makeChoices(item, 'english');
    }

    if (currentQuiz.type === 'meaning-to-spelling') {
      quizType.textContent = '뜻 보고 맞추기';
      quizQuestion.textContent = item.korean;
      replayBtn.classList.add('hidden');
      makeChoices(item, 'english');
    }

    if (currentQuiz.type === 'spelling-to-meaning') {
      quizType.textContent = '단어 보고 맞추기';
      quizQuestion.textContent = item.english;
      replayBtn.classList.add('hidden');
      makeChoices(item, 'korean');
    }

    if (currentQuiz.type === 'missing-letter') {
      const missingQuiz = makeMissingLetterQuiz(item.english);

      quizType.textContent = '빠진 철자 맞추기';
      quizQuestion.textContent =
        `${missingQuiz.question} (${item.korean})`;
      replayBtn.classList.add('hidden');
      makeLetterChoices(missingQuiz.answer);
    }

    if (currentQuiz.type === 'word-block') {
      quizType.textContent = '글자 블록 맞추기';
      quizQuestion.textContent = item.korean;
      replayBtn.classList.remove('hidden');
      makeWordBlockQuiz(item.english);
    }
  }

  function makeSentenceBlockQuiz(correctBlocks, displayAnswer) {
    const blocks = correctBlocks.map(function(text, index) {
      return { id: `sentence-${quizIndex}-${index}`, text };
    });
    shuffleArray(blocks);

    const help = document.createElement('p');
    help.className = 'sentence-help';
    help.textContent = '단어를 순서대로 눌러 문장을 완성해요. 선택한 단어를 다시 누르면 돌아가요.';
    const answerArea = document.createElement('div');
    answerArea.className = 'sentence-answer-area';
    answerArea.setAttribute('aria-label', '완성한 문장');
    const sourceArea = document.createElement('div');
    sourceArea.className = 'sentence-source-area';
    sourceArea.setAttribute('aria-label', '사용할 문장 블록');

    blocks.forEach(function(block) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sentence-block';
      button.textContent = block.text;
      button.dataset.blockId = block.id;
      button.addEventListener('click', function() {
        const movingToAnswer = button.parentNode === sourceArea;
        (movingToAnswer ? answerArea : sourceArea).appendChild(button);
        if (sourceArea.children.length === 0) {
          const selected = [...answerArea.querySelectorAll('.sentence-block')]
            .map(function(node) { return node.textContent; });
          checkSentenceAnswer(selected, correctBlocks, displayAnswer);
        }
      });
      sourceArea.appendChild(button);
    });

    choiceList.appendChild(help);
    choiceList.appendChild(answerArea);
    choiceList.appendChild(sourceArea);
  }

  function checkSentenceAnswer(selectedBlocks, correctBlocks, displayAnswer) {
    totalAttempts++;
    disableChoices();
    const isCorrect = selectedBlocks.length === correctBlocks.length &&
      selectedBlocks.every(function(block, index) {
        return normalize(block) === normalize(correctBlocks[index]);
      });
    if (isCorrect) {
      correctCount++;
      resultBox.textContent = '정답이에요! 잘했어요 🎉';
      resultBox.classList.add('correct');
    } else {
      resultBox.textContent = `아쉬워요. 정답은 ${displayAnswer}예요.`;
      resultBox.classList.add('wrong');
    }
    setTimeout(nextQuiz, 1200);
  }

  function makeWordBlockQuiz(english) {
    const answer = String(english).replace(/[^a-z]/gi, '').toLowerCase();
    const correctLetters = answer.split('').map(function(letter, index) {
      return { id: `${index}-${letter}`, letter };
    });
    const distractorPool = 'abcdefghijklmnopqrstuvwxyz'.split('')
      .filter(function(letter) { return !answer.includes(letter); });
    shuffleArray(distractorPool);
    const distractors = distractorPool.slice(0, 2).map(function(letter, index) {
      return { id: `wrong-${index}-${letter}`, letter, distractor: true };
    });
    const letters = correctLetters.concat(distractors);
    shuffleArray(letters);

    const answerArea = document.createElement('div');
    answerArea.className = 'block-answer-area';
    answerArea.setAttribute('aria-label', '완성한 단어');
    const sourceArea = document.createElement('div');
    sourceArea.className = 'block-source-area';
    sourceArea.setAttribute('aria-label', '사용할 글자');
    const help = document.createElement('p');
    help.className = 'block-help';
    help.textContent = '글자를 순서대로 눌러 단어를 완성해요.';

    letters.forEach(function(item) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'letter-block';
      button.textContent = item.letter.toUpperCase();
      button.dataset.blockId = item.id;
      button.addEventListener('click', function() {
        const movingToAnswer = button.parentNode === sourceArea;
        (movingToAnswer ? answerArea : sourceArea).appendChild(button);
        if (answerArea.children.length === answer.length) {
          const userAnswer = [...answerArea.children]
            .map(function(block) { return block.textContent; }).join('');
          checkChoice(userAnswer, answer);
        }
      });
      sourceArea.appendChild(button);
    });

    choiceList.appendChild(help);
    choiceList.appendChild(answerArea);
    choiceList.appendChild(sourceArea);
  }

  function makeMissingLetterQuiz(english) {
    const letters = String(english).split('');
    const letterIndexes = [];

    letters.forEach(function(letter, index) {
      if (/[a-z]/i.test(letter)) {
        letterIndexes.push(index);
      }
    });

    if (letterIndexes.length === 0) {
      letterIndexes.push(0);
    }

    const missingIndex = letterIndexes[
      Math.floor(Math.random() * letterIndexes.length)
    ];
    const answer = String(letters[missingIndex]).toLowerCase();

    letters[missingIndex] = '_';

    return {
      question: letters.join(''),
      answer
    };
  }

  function makeLetterChoices(correctLetter) {
    const alphabet = 'abcdefghijklmnopqrstuvwxyz'.split('');
    const choices = [correctLetter];

    shuffleArray(alphabet);

    alphabet.forEach(function(letter) {
      if (choices.length >= 4) return;
      if (letter !== correctLetter) {
        choices.push(letter);
      }
    });

    shuffleArray(choices);

    choices.forEach(function(letter) {
      const button = document.createElement('button');
      button.className = 'choice-btn';
      button.textContent = letter.toUpperCase();

      button.addEventListener('click', function() {
        checkChoice(letter, correctLetter);
      });

      choiceList.appendChild(button);
    });
  }

  function makeChoices(correctItem, answerKey) {
    let choices = [correctItem];

    const wrongChoices = selectedWords
      .filter(item => item.id !== correctItem.id);

    shuffleArray(wrongChoices);

    choices = choices.concat(wrongChoices.slice(0, 2));
    shuffleArray(choices);

    choices.forEach(function(choice) {
      const button = document.createElement('button');
      button.className = 'choice-btn';
      button.textContent = choice[answerKey];

      button.addEventListener('click', function() {
        checkChoice(choice[answerKey], correctItem[answerKey]);
      });

      choiceList.appendChild(button);
    });
  }

  function checkChoice(userAnswer, correctAnswer) {
    if (selectedQuizType === 'exam') {
      disableChoices();
      totalAttempts++;
      currentQuiz.response = userAnswer;
      if (normalize(userAnswer) === normalize(correctAnswer)) correctCount++;
      else wrongNotes.push({id: currentQuiz.word.id});
      nextQuiz();
      return;
    }
    totalAttempts++;
    disableChoices();

    if (normalize(userAnswer) === normalize(correctAnswer)) {
      correctCount++;
      resultBox.textContent = '정답이에요! 잘했어요 🎉';
      resultBox.classList.add('correct');
    } else {
      resultBox.textContent = `아쉬워요. 정답은 ${correctAnswer}예요.`;
      resultBox.classList.add('wrong');

      if (currentQuiz.word) {
        wrongNotes.push({ id: currentQuiz.word.id });
      }
    }

    setTimeout(function() {
      nextQuiz();
    }, 900);
  }

  function disableChoices() {
    const buttons = document.querySelectorAll('.choice-btn, .letter-block, .sentence-block');

    buttons.forEach(function(button) {
      button.disabled = true;
    });
  }

  function nextQuiz() {
    quizIndex++;

    if (quizIndex >= quizList.length) {
      finishQuiz();
      return;
    }

    showQuiz();
  }

  function finishQuiz() {
    const accuracy = totalAttempts === 0
      ? 0
      : Math.round((correctCount / totalAttempts) * 100);

    finalResultText.textContent = isTestMode
      ? `테스트 모드 · 정답률 ${accuracy}% · 기록하지 않아요.`
      : `정답률 ${accuracy}% · 결과 저장 중...`;
    showScreen('result');
    document.getElementById('retryMissedWords')?.remove();
    const missed = [...new Map(quizList.filter(q => q.word && wrongNotes.some(w => w.id === q.word.id)).map(q => [q.word.id,q.word])).values()];
    if (missed.length && ['exam','review','random','word-meaning-random','sound-to-spelling','missing-letter','word-block'].includes(selectedQuizType)) {
      const retry = document.createElement('button');
      retry.id = 'retryMissedWords';
      retry.textContent = '이번에 틀린 단어 다시 풀기';
      retry.onclick = function() {
        selectedQuizType = 'review';
        shuffleArray(missed);
        quizList = missed.map(word => ({word,type:'meaning-to-spelling'}));
        quizIndex = totalAttempts = correctCount = 0;
        wrongNotes = [];
        showScreen('quiz');
        showQuiz();
      };
      finalResultText.after(retry);
    }
    const oldReview = document.getElementById('englishExamReview');
    if (oldReview) oldReview.remove();
    if (selectedQuizType === 'exam') {
      const list = document.createElement('ol');
      list.id = 'englishExamReview';
      for (const question of quizList) {
        const row = document.createElement('li');
        row.textContent = question.word.korean + ' · ' + question.word.english +
          (question.response === question.word.english ? ' ✓' : ' (내 답: ' + question.response + ')');
        list.appendChild(row);
      }
      finalResultText.after(list);
    }

    if (selectedQuizType === 'review') {
      finalResultText.textContent = '오답 복습 완료 · ' + accuracy + '점';
      return;
    }

    google.script.run
      .withSuccessHandler(function(summary) {
        const bonus = summary.attendance && summary.attendance.milestoneBonus;
        finalResultText.textContent = summary.testMode
          ? `테스트 모드 · 정답률 ${accuracy}% · 기록하지 않았어요.`
          : bonus && bonus.minute > 0
          ? `${summary.attendance.streak}일 연속 출석! 대단해요. 보상으로 +${bonus.minute}분을 받았어요!`
          : `정답률 ${accuracy}% · +${summary.lastQuizMinute || 0}분`;

        renderMinuteSummary(summary);
        if (summary.attendance) renderAttendance(summary.attendance);
        if (summary.plan) renderPlanSummary(summary.plan);
      })
      .withFailureHandler(function(error) {
        finalResultText.textContent =
          `정답률 ${accuracy}% · 저장에 실패했어요. 홈에서 다시 확인해 주세요.`;
      })
      .saveQuizResultEnhanced({
        userName,
        lesson: selectedLesson,
        quizType: selectedQuizType,
        isTestMode,
        accuracy,
        wrongWords: wrongNotes,
        correctWordIds: selectedQuizType === 'sentence-building'
          ? []
          : selectedQuizType === 'rain-game'
          ? rainCorrectWordIds
          : quizList.map(function(quiz) { return quiz.word.id; })
            .filter(function(id) { return !wrongNotes.some(function(item) { return Number(item.id) === Number(id); }); })
      });
  }

  function openWrongNote() {
    if (!requireUserName()) return;

    selectedLesson = lessonSelect.value;

    google.script.run
      .withSuccessHandler(renderWrongNotes)
      .withFailureHandler(function(error) {
        alert(error.message);
      })
      .getWrongNotes(userName, selectedLesson);
  }

  function renderWrongNotes(notes) {
    wrongList.innerHTML = '';

    if (!notes || notes.length === 0) {
      wrongList.textContent = '오답노트가 없습니다.';
      showScreen('wrongNote');
      return;
    }

    notes.forEach(function(item) {
      const div = document.createElement('div');
      div.className = 'wrong-item';

      div.innerHTML = `
        <strong>${item.english}</strong> - ${item.korean}
        <button type="button">소리듣기</button>
      `;

      div.querySelector('button').addEventListener('click', function() {
        speakEnglish(item.english);
      });

      wrongList.appendChild(div);
    });

    showScreen('wrongNote');
  }

  function loadUserSummary(name) {
    google.script.run
      .withSuccessHandler(function(data) { renderMinuteSummary(data.summary || data); })
      .getDashboardData(name);
  }

  function renderMinuteSummary(summary) {
    const earnedMinute = summary.earnedMinute || 0;
    const usedMinute = summary.usedMinute || 0;
    const availableMinute = summary.availableMinute || 0;
    const todayMinute = summary.todayMinute || 0;
    const pendingMinute = summary.pendingMinute || 0;
    const spendableMinute = summary.spendableMinute !== undefined ? summary.spendableMinute : availableMinute;

    const text = `사용 가능 ${spendableMinute}분 · 오늘 적립 ${todayMinute}분 · 승인 대기 ${pendingMinute}분`;

    minuteSummary.textContent = text;
    minuteDetailText.textContent =
      `전체 잔여 ${availableMinute}분
      승인 대기 ${pendingMinute}분
      지금 신청 가능 ${spendableMinute}분`;
  }

  function openMinuteScreen() {
    if (!requireUserName()) return;

    google.script.run
      .withSuccessHandler(function(data) {
        renderMinuteScreenData(data);
        showScreen('minute');
      })
      .withFailureHandler(function(error) {
        alert(error.message);
      })
      .getEnhancedMinuteScreenData(userName);
  }

  function useMinute() {
    if (!requireUserName()) return;

    const value = Number(useMinuteInput.value);

    google.script.run
      .withSuccessHandler(function(data) {
        alert('사용 신청이 접수되었습니다. 관리자 승인 후 차감됩니다.');
        useMinuteInput.value = '';
        renderMinuteScreenData(data);
      })
      .withFailureHandler(function(error) {
        alert(error.message);
      })
      .useMinuteEnhanced({
        userName,
        useMinute: value
      });
  }

  function renderMinuteScreenData(data) {
    renderMinuteSummary(data.summary);
    renderMinuteRequests(data.requests);
  }

  function renderMinuteRequests(requests) {
    minuteRequestList.innerHTML = '';

    if (!requests || requests.length === 0) {
      minuteRequestList.textContent = '최근 3일 신청 내역이 없습니다.';
      return;
    }

    requests.forEach(function(request) {
      const row = document.createElement('div');
      row.className = 'request-row';

      const date = document.createElement('span');
      date.textContent = request.date;

      const minute = document.createElement('span');
      minute.textContent = `${request.minute}분`;

      const status = document.createElement('span');
      status.className = `request-status ${getRequestStatusClass(request.status)}`;
      status.textContent = request.status;

      row.appendChild(date);
      row.appendChild(minute);
      row.appendChild(status);
      minuteRequestList.appendChild(row);
    });
  }

  function getRequestStatusClass(status) {
    if (status === '승인') return 'approved';
    if (status === '거절') return 'rejected';
    return 'pending';
  }

  let verifiedAdminPassword = '';
  let adminAttempt = 0;
  function lockAdmin() {
    adminAttempt++;
    verifiedAdminPassword = '';
    document.getElementById('adminLoginPanel').style.display = '';
    document.getElementById('adminApprovalPanel').style.display = 'none';
    const panel = document.getElementById('adminMaterials');
    panel.hidden = true;
    panel.style.display = 'none';
    document.getElementById('materialRegister').removeAttribute('href');
    adminRequestList.replaceChildren();
    adminStatusText.textContent = '관리자 비밀번호를 입력해 주세요.';
  }
  adminPasswordInput.addEventListener('input', lockAdmin);

  function loadAdminRequests() {
    lockAdmin();
    const attempt = adminAttempt;
    const password = adminPasswordInput.value.trim();

    if (!password) {
      alert('관리자 비밀번호를 입력해주세요.');
      return;
    }

    google.script.run
      .withSuccessHandler(function(requests) {
        if (attempt !== adminAttempt || !adminScreen.classList.contains('active')) return;
        const panel = document.getElementById('adminMaterials');
        document.getElementById('materialRegister').href = GAS_WEB_APP_URL + '?page=register';
        verifiedAdminPassword = password;
        adminPasswordInput.value = '';
        document.getElementById('adminLoginPanel').style.display = 'none';
        document.getElementById('adminApprovalPanel').style.display = '';
        panel.hidden = false;
        panel.style.display = '';
        renderAdminRequests(requests);
      })
      .withFailureHandler(function(error) {
        alert(error.message);
      })
      .getAdminMinuteRequestsSecure(password);
  }

  function renderAdminRequests(requests) {
    adminRequestList.innerHTML = '';

    if (!requests || requests.length === 0) {
      adminStatusText.textContent = '대기 중인 신청이 없습니다.';
      return;
    }

    adminStatusText.textContent = `대기 중인 신청 ${requests.length}건`;

    requests.forEach(function(request) {
      const row = document.createElement('div');
      row.className = 'admin-request-row';

      const info = document.createElement('div');
      info.className = 'admin-request-info';
      info.textContent =
        `${request.date} · ${request.userName} · ${request.minute}분`;

      const actions = document.createElement('div');
      actions.className = 'admin-actions';

      const approveBtn = document.createElement('button');
      approveBtn.type = 'button';
      approveBtn.textContent = '승인';
      approveBtn.addEventListener('click', function() {
        processAdminRequest(request.id, '승인');
      });

      const rejectBtn = document.createElement('button');
      rejectBtn.type = 'button';
      rejectBtn.className = 'secondary';
      rejectBtn.textContent = '거절';
      rejectBtn.addEventListener('click', function() {
        processAdminRequest(request.id, '거절');
      });

      actions.appendChild(approveBtn);
      actions.appendChild(rejectBtn);
      row.appendChild(info);
      row.appendChild(actions);
      adminRequestList.appendChild(row);
    });
  }

  function processAdminRequest(requestId, status) {
    const password = verifiedAdminPassword;

    if (!password) {
      alert('관리자 비밀번호를 입력해주세요.');
      return;
    }

    google.script.run
      .withSuccessHandler(function(result) {
        alert('처리되었습니다.');
        renderAdminRequests(Array.isArray(result) ? result : (result.requests || []));
      })
      .withFailureHandler(function(error) {
        alert(error.message);
      })
      .adminProcessMinuteRequestEnhanced({
        password,
        requestId,
        status
      });
  }

  function replaySound() {
    if (!currentQuiz) return;
    if (currentQuiz.sentence) speakEnglish(currentQuiz.sentence.english);
    else if (currentQuiz.word) speakEnglish(currentQuiz.word.english);
  }

  let installedVoices = [];

  function refreshInstalledVoices() {
    installedVoices = speechSynthesis.getVoices() || [];
  }

  function getVoiceForLanguage(language) {
    refreshInstalledVoices();
    const target = String(language).toLowerCase().replace('_', '-');
    const languageCode = target.split('-')[0];

    return installedVoices.find(function(voice) {
      return String(voice.lang).toLowerCase().replace('_', '-') === target;
    }) || installedVoices.find(function(voice) {
      return String(voice.lang).toLowerCase().replace('_', '-').startsWith(languageCode + '-');
    }) || null;
  }

  refreshInstalledVoices();
  if ('onvoiceschanged' in speechSynthesis) {
    speechSynthesis.onvoiceschanged = refreshInstalledVoices;
  }

  function speakEnglish(text) {
    speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    const selectedEnglishVoice = getVoiceForLanguage('en-US');
    if (selectedEnglishVoice) utterance.voice = selectedEnglishVoice;
    utterance.rate = 0.85;

    speechSynthesis.speak(utterance);
  }
function speakStudyWord(item) {
  speechSynthesis.cancel();

  const englishVoice = new SpeechSynthesisUtterance(item.english);
  englishVoice.lang = 'en-US';
  const selectedEnglishVoice = getVoiceForLanguage('en-US');
  if (selectedEnglishVoice) englishVoice.voice = selectedEnglishVoice;
  englishVoice.rate = 0.85;

  const koreanVoice = new SpeechSynthesisUtterance(item.korean);
  koreanVoice.lang = 'ko-KR';
  const selectedKoreanVoice = getVoiceForLanguage('ko-KR');
  if (selectedKoreanVoice) koreanVoice.voice = selectedKoreanVoice;
  koreanVoice.rate = 0.9;

  englishVoice.onend = function() {
    speechSynthesis.speak(koreanVoice);
  };

  speechSynthesis.speak(englishVoice);
}

  function normalize(text) {
    return String(text)
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
  }

  function shuffleArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const temp = array[i];
      array[i] = array[j];
      array[j] = temp;
    }
    return array;
  }

  function showScreen(name) {
    if (name !== 'admin' && adminScreen.classList.contains('active')) {
      lockAdmin();
      adminPasswordInput.value = '';
    }
    startScreen.classList.remove('active');
    studyScreen.classList.remove('active');
    quizSettingScreen.classList.remove('active');
    quizScreen.classList.remove('active');
    rainScreen.classList.remove('active');
    resultScreen.classList.remove('active');
    wrongNoteScreen.classList.remove('active');
    minuteScreen.classList.remove('active');
    adminScreen.classList.remove('active');

    if (name === 'start') startScreen.classList.add('active');
    if (name === 'study') studyScreen.classList.add('active');
    if (name === 'quizSetting') quizSettingScreen.classList.add('active');
    if (name === 'quiz') quizScreen.classList.add('active');
    if (name === 'rain') rainScreen.classList.add('active');
    if (name === 'result') resultScreen.classList.add('active');
    if (name === 'wrongNote') wrongNoteScreen.classList.add('active');
    if (name === 'minute') minuteScreen.classList.add('active');
    if (name === 'admin') adminScreen.classList.add('active');
  }

  userNameInput.addEventListener('change', function() {
    const name = userNameInput.value.trim();

    if (name) {
      userName = name;
      localStorage.setItem('englishAppUserName', name);
      loadUserSummary(name);
    }
  });

  document.getElementById('studyNextBtn').onclick = function() {
    studyIndex = (studyIndex + 1) % selectedWords.length;
    showStudyWord();
  };
  studyBtn.addEventListener('click', startStudy);
  quizMenuBtn.addEventListener('click', openQuizSetting);
  wrongNoteBtn.addEventListener('click', openWrongNote);
  if (lessonRetryBtn) lessonRetryBtn.addEventListener('click', loadInitialData);
  minuteMenuBtn.addEventListener('click', openMinuteScreen);

  studyHomeBtn.addEventListener('click', function() {
    stopStudy();
    showScreen('start');
    if (userName) loadUserSummary(userName);
  });

  pauseBtn.addEventListener('click', pauseStudy);
  resumeBtn.addEventListener('click', resumeStudy);
  if (studySpeakBtn) {
    studySpeakBtn.addEventListener('click', function() {
      if (selectedWords[studyIndex]) speakStudyWord(selectedWords[studyIndex]);
    });
  }
  studyQuizBtn.addEventListener('click', function() {
    stopStudy();
    showScreen('quizSetting');
  });

  quizSettingHomeBtn.addEventListener('click', function() {
    showScreen('start');
  });

  quizHomeBtn.addEventListener('click', function() {
    speechSynthesis.cancel();
    showScreen('start');
    if (userName) loadUserSummary(userName);
  });

  backToQuizSettingBtn.addEventListener('click', function() {
    speechSynthesis.cancel();
    showScreen('quizSetting');
  });

  replayBtn.addEventListener('click', replaySound);
  rainHomeBtn.addEventListener('click', function() {
    stopRainGame();
    showScreen('quizSetting');
  });

  goWrongNoteBtn.addEventListener('click', openWrongNote);

  resultQuizBtn.addEventListener('click', function() {
    showScreen('quizSetting');
  });

  resultHomeBtn.addEventListener('click', function() {
    showScreen('start');
    if (userName) loadUserSummary(userName);
  });

  wrongHomeBtn.addEventListener('click', function() {
    showScreen('start');
    if (userName) loadUserSummary(userName);
  });

  minuteHomeBtn.addEventListener('click', function() {
    showScreen('start');
    if (userName) loadUserSummary(userName);
  });

  useMinuteBtn.addEventListener('click', useMinute);
  adminHomeBtn.addEventListener('click', function() {
    showScreen('start');
    if (userName) loadUserSummary(userName);
  });
  adminLoginBtn.addEventListener('click', loadAdminRequests);
  
  quizTypeButtons.forEach(function(button) {
  button.addEventListener('click', function() {
    quizTypeButtons.forEach(function(btn) {
      btn.classList.remove('active');
    });

    button.classList.add('active');
    selectedQuizType = button.dataset.type;

    if (selectedQuizType === 'exam' && !confirm('뜻을 보고 영어 단어를 골라요. 정답은 마지막에 확인해요. 시험을 시작할까요?')) return;
    if (selectedQuizType === 'sentence-building') {
      startSentenceQuiz();
      return;
    }
    loadSelectedWords(function() {
      if (selectedQuizType === 'rain-game') startRainGame();
      else startQuiz();
    });
  });
});
