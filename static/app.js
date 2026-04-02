/* ============================================================
   Hokuto-sensei English Conversation PWA - App Logic
   ============================================================ */

(function () {
    'use strict';

    // ─── State ───
    let state = {
        level: 1,
        xp: 0,
        xpToNext: 50,
        history: [],         // {role, content} for Claude API
        isRecording: false,
        isProcessing: false,
        currentEmotion: 'neutral'
    };

    // ─── DOM Elements ───
    const avatarImg = document.getElementById('avatar-img');
    const avatarContainer = document.getElementById('avatar-container');
    const chatMessages = document.getElementById('chat-messages');
    const micBtn = document.getElementById('mic-btn');
    const statusText = document.getElementById('status-text');
    const levelNum = document.getElementById('level-num');
    const xpBarFill = document.getElementById('xp-bar-fill');
    const xpText = document.getElementById('xp-text');
    const correctionCard = document.getElementById('correction-card');
    const correctionText = document.getElementById('correction-text');
    const resetBtn = document.getElementById('reset-btn');
    const levelupOverlay = document.getElementById('levelup-overlay');
    const levelupLevel = document.getElementById('levelup-level');
    const levelupClose = document.getElementById('levelup-close');

    // ─── Speech Recognition Setup ───
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    let recognition = null;

    if (SpeechRecognition) {
        recognition = new SpeechRecognition();
        recognition.lang = 'en-US';
        recognition.interimResults = true;
        recognition.maxAlternatives = 3;
        recognition.continuous = true;

        let finalTranscript = '';
        let silenceTimer = null;

        recognition.onresult = function (event) {
            let interim = '';
            finalTranscript = '';
            for (let i = 0; i < event.results.length; i++) {
                if (event.results[i].isFinal) {
                    finalTranscript += event.results[i][0].transcript;
                } else {
                    interim += event.results[i][0].transcript;
                }
            }
            // リアルタイムで表示
            if (interim) {
                setStatus('Hearing: ' + interim);
            }
            if (finalTranscript) {
                setStatus('Got: ' + finalTranscript);
            }
            // 発話が止まったら2秒後に送信
            clearTimeout(silenceTimer);
            silenceTimer = setTimeout(function () {
                if (finalTranscript.trim()) {
                    stopRecording();
                    handleUserMessage(finalTranscript.trim());
                    finalTranscript = '';
                }
            }, 2000);
        };

        recognition.onerror = function (event) {
            console.log('Speech error:', event.error);
            if (event.error === 'no-speech') {
                setStatus('No speech detected. Try again!');
                // 自動リスタート
                if (state.isRecording) {
                    try { recognition.start(); } catch(e) {}
                    return;
                }
            } else if (event.error === 'not-allowed') {
                setStatus('Microphone access denied. Please allow it in browser settings.');
            } else {
                setStatus('Could not hear you. Try again!');
            }
            stopRecording();
        };

        recognition.onend = function () {
            // continuous=trueでも終了する場合がある→自動リスタート
            if (state.isRecording) {
                try { recognition.start(); } catch(e) {}
            }
        };
    }

    // ─── Speech Synthesis Setup ───
    let preferredVoice = null;

    function loadVoices() {
        const voices = speechSynthesis.getVoices();
        // Prefer natural-sounding English voices
        const preferred = ['Samantha', 'Daniel', 'Karen', 'Moira', 'Alex',
                           'Google UK English Male', 'Google US English'];
        for (const name of preferred) {
            const found = voices.find(v => v.name.includes(name) && v.lang.startsWith('en'));
            if (found) { preferredVoice = found; return; }
        }
        // Fallback: any English voice
        preferredVoice = voices.find(v => v.lang.startsWith('en')) || null;
    }

    speechSynthesis.onvoiceschanged = loadVoices;
    loadVoices();

    // ─── Initialize ───
    loadState();
    updateUI();

    // 初回の挨拶（ユーザーが画面タップしたら音声再生 — iOS制約対応）
    const greeting = "Hi! I'm Hokuto-sensei. Let's practice English together! Tap the mic and say something.";
    addKaiMessage(greeting, 'neutral');

    // iOS Safari ではユーザージェスチャなしにTTS再生不可。初回タップで挨拶を再生
    let greeted = false;
    document.addEventListener('click', function onFirstClick() {
        if (!greeted) {
            greeted = true;
            speak(greeting);
        }
    }, { once: false });

    // ─── DOM Elements (text input) ───
    const textInput = document.getElementById('text-input');
    const sendBtn = document.getElementById('send-btn');

    // ─── Event Listeners ───
    micBtn.addEventListener('click', toggleRecording);

    sendBtn.addEventListener('click', function () {
        const text = textInput.value.trim();
        if (text && !state.isProcessing) {
            textInput.value = '';
            handleUserMessage(text);
        }
    });

    textInput.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !state.isProcessing) {
            const text = textInput.value.trim();
            if (text) {
                textInput.value = '';
                handleUserMessage(text);
            }
        }
    });

    resetBtn.addEventListener('click', function () {
        if (confirm('Reset your progress? Level and XP will go back to 1.')) {
            state = { level: 1, xp: 0, xpToNext: 50, history: [], isRecording: false, isProcessing: false, currentEmotion: 'neutral' };
            saveState();
            updateUI();
            chatMessages.innerHTML = '';
            correctionCard.classList.add('hidden');
            setAvatar('neutral');
            addKaiMessage("Fresh start! Let's go! What's your name?", 'happy');
        }
    });

    levelupClose.addEventListener('click', function () {
        levelupOverlay.classList.add('hidden');
    });

    // ─── Recording Control ───
    function toggleRecording() {
        if (state.isProcessing) return;
        if (state.isRecording) {
            stopRecording();
        } else {
            startRecording();
        }
    }

    function startRecording() {
        if (!recognition) {
            setStatus('Speech recognition not supported in this browser.');
            return;
        }
        state.isRecording = true;
        micBtn.classList.add('recording');
        statusText.classList.add('recording');
        setStatus('Listening... speak in English!');
        setAvatar('listening');

        try {
            recognition.start();
        } catch (e) {
            // Already started
            console.log('Recognition already running');
        }
    }

    function stopRecording() {
        state.isRecording = false;
        micBtn.classList.remove('recording');
        statusText.classList.remove('recording');
        try { recognition.stop(); } catch (e) {}
    }

    // ─── Message Handling ───
    async function handleUserMessage(text) {
        if (!text.trim()) return;

        state.isProcessing = true;
        micBtn.classList.add('disabled');
        correctionCard.classList.add('hidden');

        // Show user bubble
        addChatBubble(text, 'user');

        // Add to history
        state.history.push({ role: 'user', content: text });

        // Show thinking
        setAvatar('thinking');
        setStatus('Hokuto is thinking...');

        try {
            const response = await fetch('/api/v1/chat', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    message: text,
                    level: state.level,
                    history: state.history
                })
            });

            const data = await response.json();

            // Add assistant reply to history
            state.history.push({ role: 'assistant', content: data.reply });

            // Keep history manageable
            if (state.history.length > 20) {
                state.history = state.history.slice(-20);
            }

            // Show response
            setAvatar(data.emotion || 'neutral');
            addChatBubble(data.reply, 'kai');

            // Speak it
            speak(data.reply);

            // Show correction
            if (data.correction) {
                correctionText.textContent = data.correction;
                correctionCard.classList.remove('hidden');
            }

            // Award XP
            if (data.xp > 0) {
                addXP(data.xp);
            }

            setStatus('Tap the mic to continue!');
        } catch (err) {
            console.error('Chat error:', err);
            setAvatar('encouraging');
            addChatBubble("Oops, something went wrong. Let's try again!", 'kai');
            setStatus('Tap the mic to try again.');
        }

        state.isProcessing = false;
        micBtn.classList.remove('disabled');
        saveState();
    }

    // ─── Avatar Control ───
    function setAvatar(emotion) {
        if (emotion === state.currentEmotion) return;
        state.currentEmotion = emotion;

        // Crossfade
        avatarContainer.classList.add('avatar-fade');
        avatarContainer.classList.remove('avatar-idle', 'avatar-talking', 'avatar-listening');

        setTimeout(() => {
            avatarImg.src = '/static/avatars/' + emotion + '.svg';
            avatarContainer.classList.remove('avatar-fade');

            if (emotion === 'listening') {
                avatarContainer.classList.add('avatar-listening');
            } else {
                avatarContainer.classList.add('avatar-idle');
            }
        }, 150);
    }

    // ─── TTS ───
    function speak(text) {
        speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'en-US';
        utter.rate = 0.9;
        utter.pitch = 1.0;
        if (preferredVoice) utter.voice = preferredVoice;

        utter.onstart = function () {
            avatarContainer.classList.remove('avatar-idle', 'avatar-listening');
            avatarContainer.classList.add('avatar-talking');
        };

        utter.onend = function () {
            avatarContainer.classList.remove('avatar-talking');
            avatarContainer.classList.add('avatar-idle');
        };

        utter.onerror = function () {
            avatarContainer.classList.remove('avatar-talking');
            avatarContainer.classList.add('avatar-idle');
        };

        speechSynthesis.speak(utter);
    }

    // ─── Chat Bubbles ───
    function addChatBubble(text, sender) {
        const bubble = document.createElement('div');
        bubble.className = 'chat-bubble ' + sender;
        bubble.textContent = text;
        chatMessages.appendChild(bubble);

        // Keep only last 10 messages in DOM
        while (chatMessages.children.length > 10) {
            chatMessages.removeChild(chatMessages.firstChild);
        }

        // Scroll to bottom
        chatMessages.scrollTop = chatMessages.scrollHeight;
    }

    function addKaiMessage(text, emotion) {
        setAvatar(emotion || 'neutral');
        addChatBubble(text, 'kai');
    }

    // ─── XP & Level ───
    function addXP(amount) {
        state.xp += amount;
        while (state.xp >= state.xpToNext) {
            state.xp -= state.xpToNext;
            state.level++;
            state.xpToNext = Math.floor(50 * Math.pow(1.3, state.level - 1));
            showLevelUp();
        }
        updateUI();
        saveState();
    }

    function showLevelUp() {
        levelupLevel.textContent = 'Level ' + state.level;
        levelupOverlay.classList.remove('hidden');
        setAvatar('celebrating');
        speak('Amazing! You reached level ' + state.level + '!');
    }

    function updateUI() {
        levelNum.textContent = state.level;
        const pct = Math.min(100, (state.xp / state.xpToNext) * 100);
        xpBarFill.style.width = pct + '%';
        xpText.textContent = state.xp + ' / ' + state.xpToNext + ' XP';
    }

    // ─── Status ───
    function setStatus(text) {
        statusText.textContent = text;
    }

    // ─── Persistence ───
    function saveState() {
        try {
            localStorage.setItem('kai_level', state.level);
            localStorage.setItem('kai_xp', state.xp);
            localStorage.setItem('kai_xpToNext', state.xpToNext);
            localStorage.setItem('kai_history', JSON.stringify(state.history.slice(-20)));
        } catch (e) {}
    }

    function loadState() {
        try {
            const level = localStorage.getItem('kai_level');
            if (level) {
                state.level = parseInt(level) || 1;
                state.xp = parseInt(localStorage.getItem('kai_xp')) || 0;
                state.xpToNext = parseInt(localStorage.getItem('kai_xpToNext')) || 50;
                const hist = localStorage.getItem('kai_history');
                if (hist) state.history = JSON.parse(hist) || [];
            }
        } catch (e) {}
    }

    // ─── Service Worker ───
    if ('serviceWorker' in navigator) {
        navigator.serviceWorker.register('/static/sw.js')
            .then(function () { console.log('SW registered'); })
            .catch(function (e) { console.log('SW failed:', e); });
    }

})();
