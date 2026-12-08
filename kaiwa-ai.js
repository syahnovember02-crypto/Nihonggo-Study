(() => {
    "use strict";

    const LOCAL_AI_HOST = ["localhost", "127.0.0.1"].includes(window.location.hostname)
        && ["5500", "5501"].includes(window.location.port);
const API_BASE_URL = LOCAL_AI_HOST ? "http://localhost:3001" : window.location.origin;
const API_URL = `${API_BASE_URL}/api/live-token`;
    const MODEL_SAMPLE_RATE = 16000;
    const OUTPUT_SAMPLE_RATE = 24000;

    const levelEl = document.getElementById("ai-level");
    const topicEl = document.getElementById("ai-topic");
    const voiceEls = document.querySelectorAll('input[name="ai-voice"]');
    let voiceAvatarImage = null;
    let voiceName = null;

    function updateVoiceCharacter() {
        const selectedVoice = document.querySelector('input[name="ai-voice"]:checked')?.value || "female";
        const isRen = selectedVoice === "male";
        if (voiceAvatarImage) {
            voiceAvatarImage.src = isRen ? "./assets/kaiwa-avatars/ren.png" : "./sakura-avatar.png";
            voiceAvatarImage.alt = isRen ? "Ren" : "Sakura";
        }
        if (voiceName) voiceName.textContent = isRen ? "Ren" : "Sakura";
    }

    voiceEls.forEach((voice) => voice.addEventListener("change", updateVoiceCharacter));

    voiceEls.forEach((voice) => {
        voice.addEventListener("change", () => {
            document.querySelectorAll(".ai-voice-card").forEach((card) => {
                card.classList.toggle(
                    "selected",
                    card.querySelector('input[name="ai-voice"]')?.checked === true
                );
            });
        });
    });
    const characterPanel = document.querySelector(".ai-character-panel");
    const character = document.querySelector(".ai-character-placeholder");
    const statusEl = document.querySelector(".ai-status");
    const oldConversation = document.querySelector(".ai-conversation-panel");
    const headingEl = document.querySelector(".ai-heading");
    const settingsEl = document.querySelector(".ai-settings");
    const learningRoom = document.querySelector(".ai-learning-room");

    if (!levelEl || !topicEl || !characterPanel || !statusEl) {
        console.error("Elemen Kaiwa AI tidak ditemukan.");
        return;
    }

    // Tampilan utama berupa ruang panggilan, bukan ruang chat.
    if (oldConversation) oldConversation.hidden = true;
    if (learningRoom) learningRoom.classList.add('kaiwa-setup-hidden');

    const style = document.createElement("style");
    style.textContent = `
        .ai-learning-room { display:block !important; }
        .ai-learning-room.kaiwa-setup-hidden { display:none !important; }
        .ai-heading.kaiwa-setup-hidden,
        .ai-settings.kaiwa-setup-hidden { display:none !important; }
        .ai-setup-start {
            display:block;
            width:min(420px,100%);
            margin:12px auto 30px;
            padding:17px 24px;
            border:0;
            border-radius:18px;
            color:#fff;
            background:linear-gradient(135deg,#6746d8,#9460e8);
            font-family:inherit;
            font-size:16px;
            font-weight:800;
            cursor:pointer;
            box-shadow:0 9px 23px rgba(111,75,211,.22);
        }
        .ai-setup-start:hover { transform:translateY(-2px); }
        .ai-character-panel {
            max-width:760px;
            min-height:470px;
            margin:0 auto;
            padding:35px 24px;
        }
        .ai-character-placeholder {
            width:190px;
            height:190px;
            font-size:95px;
            transition:transform .25s, box-shadow .25s;
        }
        .ai-character-placeholder.ai-speaking {
            animation:kaiwaPulse .9s ease-in-out infinite alternate;
            box-shadow:0 0 0 12px rgba(99,102,241,.12);
        }
        .ai-character-placeholder.ai-listening {
            box-shadow:0 0 0 8px rgba(16,185,129,.15);
        }
        @keyframes kaiwaPulse {
            from { transform:scale(1); }
            to { transform:scale(1.06); }
        }
        .kaiwa-controls {
            display:flex;
            justify-content:center;
            gap:12px;
            flex-wrap:wrap;
            margin:24px 0 12px;
        }
        .kaiwa-controls button {
            border:0;
            border-radius:30px;
            padding:14px 25px;
            font-size:15px;
            font-weight:700;
            cursor:pointer;
        }
        #ai-start-call {
            background:#4f46e5;
            color:white;
        }
        #ai-end-call {
            background:#fee2e2;
            color:#991b1b;
        }
        .kaiwa-controls button:disabled {
            opacity:.45;
            cursor:not-allowed;
        }
        .kaiwa-subtitle {
            max-width:580px;
            min-height:48px;
            margin:18px auto 0;
            padding:12px 16px;
            border-radius:14px;
            background:#f1f5f9;
            color:#334155;
            font-size:14px;
            line-height:1.7;
            text-align:center;
        }
        .kaiwa-call-hint {
            color:#64748b;
            font-size:12px;
            text-align:center;
        }
        @media(max-width:480px) {
            .ai-character-panel { min-height:400px; }
            .ai-character-placeholder {
                width:155px;
                height:155px;
                font-size:75px;
            }
        }
    `;
    document.head.appendChild(style);

    const setupButton = document.createElement("button");
    setupButton.type = "button";
    setupButton.className = "ai-setup-start";
    setupButton.textContent = "Mulai Percakapan";
    setupButton.addEventListener("click", () => {
        headingEl?.classList.add("kaiwa-setup-hidden");
        settingsEl?.classList.add("kaiwa-setup-hidden");
        setupButton.remove();
        learningRoom?.classList.remove("kaiwa-setup-hidden");
    });
    if (settingsEl) settingsEl.insertAdjacentElement("afterend", setupButton);

    const controls = document.createElement("div");
    controls.className = "kaiwa-controls";

    const startButton = document.createElement("button");
    startButton.type = "button";
    startButton.id = "ai-start-call";
    startButton.textContent = "Mulai ngobrol";

    const endButton = document.createElement("button");
    endButton.type = "button";
    endButton.id = "ai-end-call";
    endButton.textContent = "Akhiri percakapan";
    endButton.disabled = true;

    controls.append(startButton, endButton);
    characterPanel.appendChild(controls);

    const subtitle = document.createElement("div");
    subtitle.className = "kaiwa-subtitle";
    subtitle.textContent = "Tekan Mulai ngobrol untuk memulai percakapan suara.";
    characterPanel.appendChild(subtitle);

    const hint = document.createElement("p");
    hint.className = "kaiwa-call-hint";
    hint.textContent = "Gunakan mikrofon dan izinkan akses suara pada browser.";
    characterPanel.appendChild(hint);

    // KAIWA_VOICE_NOTE_CHAT_V1
    const conversationPanel = document.querySelector(".ai-conversation-panel");
    if (!conversationPanel) throw new Error("Panel percakapan tidak ditemukan.");

    const voiceThread = conversationPanel.querySelector(".ai-messages") || document.createElement("div");
    voiceThread.className = "ai-messages kaiwa-voice-thread";
    voiceThread.replaceChildren();

    const voiceHeader = document.createElement("div");
    voiceHeader.className = "kaiwa-chat-header";
    const voiceAvatar = character || document.createElement("div");
    voiceAvatar.classList.add("kaiwa-chat-avatar");
    voiceAvatar.replaceChildren();
    voiceAvatarImage = document.createElement("img");
    voiceAvatarImage.src = "./sakura-avatar.png";
    voiceAvatarImage.alt = "Sakura";
    voiceAvatarImage.draggable = false;
    voiceAvatar.appendChild(voiceAvatarImage);

    const voiceIdentity = document.createElement("div");
    voiceIdentity.className = "kaiwa-chat-identity";
    voiceName = document.createElement("strong");
    voiceName.textContent = "Sakura";
    const voiceDescription = document.createElement("span");
    voiceDescription.textContent = "Kaiwa AI \u00B7 Voice chat";
    updateVoiceCharacter();
    voiceIdentity.append(voiceName, voiceDescription);
    voiceHeader.append(voiceAvatar, voiceIdentity);
    if (statusEl) {
        statusEl.classList.add("kaiwa-chat-status");
        voiceHeader.appendChild(statusEl);
    }

    const voiceDock = document.createElement("div");
    voiceDock.className = "kaiwa-voice-dock";
    startButton.innerHTML = '<span class="kaiwa-button-icon">MIC</span><span>Mulai ngobrol</span>';
    endButton.innerHTML = '<span class="kaiwa-button-icon">&times;</span><span>Akhiri</span>';

    const replayButton = document.createElement("button");
    replayButton.type = "button";
    replayButton.id = "ai-replay-last";
    replayButton.innerHTML = '<span class="kaiwa-button-icon">&#9654;</span><span>Putar ulang</span>';
    replayButton.disabled = true;
    controls.appendChild(replayButton);
    voiceDock.appendChild(controls);

    conversationPanel.replaceChildren(voiceHeader, voiceThread, voiceDock);
    conversationPanel.style.display = "flex";
    conversationPanel.style.visibility = "visible";
    if (characterPanel) characterPanel.style.display = "none";
    if (learningRoom) learningRoom.classList.add("kaiwa-voice-layout");

    const emptyVoiceState = document.createElement("div");
    emptyVoiceState.className = "kaiwa-chat-empty";
    emptyVoiceState.textContent = "\u{1F338} Tekan \u201cMulai ngobrol\u201d untuk mengirim voice note pertamamu.";
    voiceThread.appendChild(emptyVoiceState);

    let lastAssistantAudioElement = null;
    let activeVoicePlayer = null;
    const voiceObjectUrls = [];

    let socket = null;
    let audioContext = null;
    let mediaStream = null;
    let micSource = null;
    let micProcessor = null;
    let silentGain = null;

    let nextPlaybackTime = 0;
    let activeAudioNodes = new Set();

    let sessionEnding = false;
    let sessionStarting = false;
    let sessionGeneration = 0;
    let microphoneStarted = false;
    let waitingForGreeting = false;

    let aiIsSpeaking = false;
    let userVoicePreRoll = [];
    let userVoiceChunks = [];
    let userVoiceActive = false;
    let userVoiceSilenceMs = 0;
    let userVoiceSampleCount = 0;
    let assistantPcmChunks = [];
    let assistantSampleRate = OUTPUT_SAMPLE_RATE;
    let assistantTranscriptBuffer = "";
    let userTranscriptBuffer = "";

    function floatToPcmBytes(samples) {
        const pcm = new Int16Array(samples.length);
        for (let i = 0; i < samples.length; i++) {
            const value = Math.max(-1, Math.min(1, samples[i]));
            pcm[i] = value < 0 ? value * 32768 : value * 32767;
        }
        return new Uint8Array(pcm.buffer.slice(0));
    }

    function pcmChunksToWavBlob(chunks, sampleRate) {
        const dataLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
        if (!dataLength) return null;
        const buffer = new ArrayBuffer(44 + dataLength);
        const view = new DataView(buffer);
        const writeText = (offset, value) => {
            for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
        };
        writeText(0, "RIFF");
        view.setUint32(4, 36 + dataLength, true);
        writeText(8, "WAVE");
        writeText(12, "fmt ");
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, 1, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * 2, true);
        view.setUint16(32, 2, true);
        view.setUint16(34, 16, true);
        writeText(36, "data");
        view.setUint32(40, dataLength, true);
        const output = new Uint8Array(buffer);
        let offset = 44;
        for (const chunk of chunks) { output.set(chunk, offset); offset += chunk.length; }
        return new Blob([buffer], { type: "audio/wav" });
    }

    function formatVoiceDuration(seconds) {
        const total = Math.max(1, Math.round(seconds));
        return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
    }

    function renderVoiceMessage(role, blob, durationSeconds) {
        if (!blob || !blob.size) return null;

        const audioUrl = URL.createObjectURL(blob);
        voiceObjectUrls.push(audioUrl);

        const audio = new Audio(audioUrl);
        audio.preload = "metadata";

        audio.addEventListener("ended", () => {
            if (activeVoicePlayer === audio) activeVoicePlayer = null;
        });

        if (role === "assistant") {
            lastAssistantAudioElement = audio;
            replayButton.disabled = false;
        }

        return audio;
    }

    async function renderTextMessage(role, text) {
        const messageText = String(text || "").trim();
        if (!messageText) return;

        if (emptyVoiceState.isConnected) emptyVoiceState.remove();

        const row = document.createElement("div");
        row.className = `kaiwa-text-row ${role}`;

        const bubble = document.createElement("div");
        bubble.className = "kaiwa-text-bubble";

        const label = document.createElement("span");
        label.className = "kaiwa-message-label";
        label.textContent = role === "assistant" ? (document.querySelector('input[name="ai-voice"]:checked')?.value === "male" ? "Ren" : "Sakura") : "Kamu";

        const messageContent = document.createElement("div");
        messageContent.className = "kaiwa-message-content";

        bubble.append(label, messageContent);
        row.appendChild(bubble);
        voiceThread.appendChild(row);
        voiceThread.scrollTop = voiceThread.scrollHeight;

        try {
            const response = await fetch(API_URL.replace(/\/live-token\/?$/, "/furigana"), {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ text: messageText })
            });

            if (!response.ok) throw new Error("Furigana API gagal.");

            const data = await response.json();
            if (!data.furigana) throw new Error("Hasil furigana kosong.");

            const parsed = new DOMParser().parseFromString(data.furigana, "text/html");
            const allowedTags = new Set(["RUBY", "RT", "RP"]);

            function copySafeNodes(source, target) {
                for (const node of source.childNodes) {
                    if (node.nodeType === Node.TEXT_NODE) {
                        target.appendChild(document.createTextNode(node.textContent));
                    } else if (node.nodeType === Node.ELEMENT_NODE) {
                        if (allowedTags.has(node.tagName)) {
                            const safeElement = document.createElement(node.tagName.toLowerCase());
                            copySafeNodes(node, safeElement);
                            target.appendChild(safeElement);
                        } else {
                            copySafeNodes(node, target);
                        }
                    }
                }
            }

            copySafeNodes(parsed.body, messageContent);
        } catch (error) {
            console.warn("Furigana tidak tersedia, menampilkan teks biasa:", error);
            messageContent.textContent = messageText;
        }

        voiceThread.scrollTop = voiceThread.scrollHeight;
    }
    function isCorrectionTranscript(text) {
        return /(harusnya|seharusnya|yang benar|karena|gunakan|pakai bentuk|bentuk lampau|kata kerja|kata sifat|partikel|pelafalan|pengucapan|pengucapannya|bunyi|salah|keliru|kurang tepat|lebih natural|bukan begitu)/i.test(text);
    }

    function renderCorrectionCard(text) {
        if (!text) return;
        const card = document.createElement("div");
        card.className = "kaiwa-correction-card";
        const title = document.createElement("strong");
        title.textContent = "\u{1F4A1} Koreksi & Penjelasan";
        const body = document.createElement("p");
        body.textContent = text;
        card.append(title, body);
        voiceThread.appendChild(card);
        voiceThread.scrollTop = voiceThread.scrollHeight;
    }

    function resetUserVoiceBuffer() {
        userVoicePreRoll = [];
        userVoiceChunks = [];
        userVoiceActive = false;
        userVoiceSilenceMs = 0;
        userVoiceSampleCount = 0;
    }

    function finishUserVoiceNote() {
        resetUserVoiceBuffer();
    }

    function recordUserVoiceFrame(samples) {
        if (aiIsSpeaking || !samples || !samples.length) return;
        let energy = 0;
        for (let i = 0; i < samples.length; i++) energy += samples[i] * samples[i];
        const rms = Math.sqrt(energy / samples.length);
        const frameMs = samples.length / MODEL_SAMPLE_RATE * 1000;
        const bytes = floatToPcmBytes(samples);

        if (!userVoiceActive) {
            userVoicePreRoll.push(bytes);
            if (userVoicePreRoll.length > 4) userVoicePreRoll.shift();
            if (rms >= 0.008) {
                userVoiceActive = true;
                userVoiceChunks = userVoicePreRoll.slice();
                userVoiceSampleCount = userVoiceChunks.reduce((sum, chunk) => sum + chunk.length / 2, 0);
                userVoiceSilenceMs = 0;
            }
            return;
        }

        userVoiceChunks.push(bytes);
        userVoiceSampleCount += samples.length;
        userVoiceSilenceMs = rms < 0.0045 ? userVoiceSilenceMs + frameMs : 0;
        if (userVoiceSilenceMs >= 900) finishUserVoiceNote();
    }

    function finishAssistantVoiceNote() {
        const chunks = assistantPcmChunks;
        const transcript = assistantTranscriptBuffer.trim();
        const sampleRate = assistantSampleRate;

        assistantPcmChunks = [];
        assistantTranscriptBuffer = "";
        aiIsSpeaking = false;

        if (chunks.length) {
            const totalBytes = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
            const blob = pcmChunksToWavBlob(chunks, sampleRate);
            if (blob) renderVoiceMessage("assistant", blob, totalBytes / 2 / sampleRate);
        }

        if (transcript) {
            if (isCorrectionTranscript(transcript)) {
                renderCorrectionCard(transcript);
            } else {
                void renderTextMessage("assistant", transcript);
            }
        }
    }

    function setStatus(message, mode = "idle") {
        const dot = document.createElement("span");
        dot.style.background = mode === "speaking"
            ? "#6366f1"
            : mode === "listening"
                ? "#10b981"
                : "#f59e0b";

        statusEl.replaceChildren(dot, document.createTextNode(" " + message));

        if (character) {
            character.classList.toggle("ai-speaking", mode === "speaking");
            character.classList.toggle("ai-listening", mode === "listening");
        }
        if (voiceAvatar) {
            voiceAvatar.classList.toggle("ai-speaking", mode === "speaking");
            voiceAvatar.classList.toggle("ai-listening", mode === "listening");
        }
        if (startButton) {
            startButton.classList.toggle("is-live", mode === "speaking" || mode === "listening");
        }
    }

    function floatToBase64(samples) {
        const pcm = new Int16Array(samples.length);

        for (let i = 0; i < samples.length; i++) {
            const value = Math.max(-1, Math.min(1, samples[i]));
            pcm[i] = value < 0 ? value * 32768 : value * 32767;
        }

        const bytes = new Uint8Array(pcm.buffer);
        let binary = "";

        for (let i = 0; i < bytes.length; i += 8192) {
            binary += String.fromCharCode(
                ...bytes.subarray(i, Math.min(i + 8192, bytes.length))
            );
        }

        return btoa(binary);
    }

    function resampleAudio(input, fromRate, toRate) {
        if (fromRate === toRate) return input;

        const ratio = fromRate / toRate;
        const outputLength = Math.floor(input.length / ratio);
        const output = new Float32Array(outputLength);

        for (let i = 0; i < outputLength; i++) {
            const position = i * ratio;
            const left = Math.floor(position);
            const right = Math.min(left + 1, input.length - 1);
            const fraction = position - left;

            output[i] = input[left] * (1 - fraction) +
                        input[right] * fraction;
        }

        return output;
    }

    function decodeAndPlay(base64, mimeType) {
        if (!audioContext) return;

        const binary = atob(base64);
        const byteLength = binary.length - (binary.length % 2);
        const pcmBytes = new Uint8Array(byteLength);

        for (let i = 0; i < byteLength; i++) {
            pcmBytes[i] = binary.charCodeAt(i);
        }

        const view = new DataView(pcmBytes.buffer);
        const samples = new Float32Array(byteLength / 2);

        for (let i = 0; i < samples.length; i++) {
            samples[i] = view.getInt16(i * 2, true) / 32768;
        }

        const match = /rate=(\d+)/i.exec(mimeType || "");
        const sampleRate = match
            ? Number(match[1])
            : OUTPUT_SAMPLE_RATE;

        if (!aiIsSpeaking) {
            const userText = userTranscriptBuffer.trim();
            userTranscriptBuffer = "";
            if (userText) void renderTextMessage("user", userText);
            finishUserVoiceNote();
            aiIsSpeaking = true;
        }
        assistantSampleRate = sampleRate;
        assistantPcmChunks.push(pcmBytes.slice());

        const buffer = audioContext.createBuffer(
            1,
            samples.length,
            sampleRate
        );

        buffer.copyToChannel(samples, 0);

        const source = audioContext.createBufferSource();
        source.buffer = buffer;
        source.connect(audioContext.destination);

        const startAt = Math.max(
            nextPlaybackTime,
            audioContext.currentTime + 0.025
        );

        nextPlaybackTime = startAt + buffer.duration;

        activeAudioNodes.add(source);
        source.onended = () => activeAudioNodes.delete(source);
        source.start(startAt);
    }

    function stopPlayback() {
        for (const source of activeAudioNodes) {
            try { source.stop(); } catch (_) {}
        }

        activeAudioNodes.clear();

        if (audioContext) {
            nextPlaybackTime = audioContext.currentTime;
        }
    }

    function sendMessage(message) {
        if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify(message));
        }
    }

    function startMicrophone() {
        if (microphoneStarted || !mediaStream || !audioContext) return;
        resetUserVoiceBuffer();
        aiIsSpeaking = false;

        micSource = audioContext.createMediaStreamSource(mediaStream);

        // Buffer 2048 frames untuk pengiriman audio berkala.
        micProcessor = audioContext.createScriptProcessor(1024, 1, 1);

        silentGain = audioContext.createGain();
        silentGain.gain.value = 0;

        micProcessor.onaudioprocess = (event) => {
            if (!socket || socket.readyState !== WebSocket.OPEN) return;

            const input = event.inputBuffer.getChannelData(0);
            const pcm = resampleAudio(
                input,
                audioContext.sampleRate,
                MODEL_SAMPLE_RATE
            );

            recordUserVoiceFrame(pcm);

            sendMessage({
                realtimeInput: {
                    audio: {
                        data: floatToBase64(pcm),
                        mimeType: "audio/pcm;rate=16000"
                    }
                }
            });
        };

        micSource.connect(micProcessor);
        micProcessor.connect(silentGain);
        silentGain.connect(audioContext.destination);

        microphoneStarted = true;
        setStatus("Kaiwa AI mendengarkan kamu...", "listening");
        hint.textContent = "Silakan bicara dalam bahasa Jepang. AI akan merespons langsung.";
    }

    async function cleanup() {
        microphoneStarted = false;

        if (micProcessor) {
            micProcessor.disconnect();
            micProcessor.onaudioprocess = null;
            micProcessor = null;
        }

        if (micSource) {
            micSource.disconnect();
            micSource = null;
        }

        if (silentGain) {
            silentGain.disconnect();
            silentGain = null;
        }

        if (mediaStream) {
            mediaStream.getTracks().forEach(track => track.stop());
            mediaStream = null;
        }

        stopPlayback();

        if (audioContext) {
            try { await audioContext.close(); } catch (_) {}
            audioContext = null;
        }
    }

    async function stopSession() {
        if (sessionEnding && !sessionStarting && !socket && !mediaStream) return;

        sessionGeneration += 1;
        sessionStarting = false;
        sessionEnding = true;
        waitingForGreeting = false;
        finishUserVoiceNote();
        finishAssistantVoiceNote();
        if (activeVoicePlayer) {
            activeVoicePlayer.pause();
            activeVoicePlayer.currentTime = 0;
        }
        const socketToClose = socket;
        socket = null;

        await cleanup();

        if (socketToClose && socketToClose.readyState < WebSocket.CLOSING) {
            try {
                socketToClose.close(1000, "Percakapan diakhiri pengguna");
            } catch (error) {
                console.warn("Socket sudah tidak bisa ditutup:", error);
            }
        }

        startButton.disabled = false;
        endButton.disabled = true;

        setStatus("Percakapan selesai", "idle");
        subtitle.textContent = "Percakapan sudah diakhiri.";
        hint.textContent = "Tekan Mulai ngobrol jika ingin berbicara lagi.";
    }

    async function startSession() {
        if (sessionStarting || (socket && socket.readyState < WebSocket.CLOSING)) return;

        const generation = ++sessionGeneration;
        sessionStarting = true;
        sessionEnding = false;
        waitingForGreeting = false;
        startButton.disabled = true;
        endButton.disabled = false;

        setStatus("Meminta izin mikrofon...", "idle");
        subtitle.textContent = "Menyiapkan ruang percakapan...";

        try {
            if (!navigator.mediaDevices?.getUserMedia) {
                throw new Error(
                    "Mikrofon membutuhkan localhost atau koneksi HTTPS."
                );
            }

            const requestedStream = await navigator.mediaDevices.getUserMedia({
                audio: {
                    channelCount: 1,
                    echoCancellation: true,
                    noiseSuppression: true,
                    autoGainControl: true
                }
            });

            if (generation !== sessionGeneration || sessionEnding) {
                requestedStream.getTracks().forEach(track => track.stop());
                return;
            }

            mediaStream = requestedStream;

            const AudioContextClass =
                window.AudioContext || window.webkitAudioContext;

            const currentAudioContext = new AudioContextClass({
                sampleRate: MODEL_SAMPLE_RATE
            });

            audioContext = currentAudioContext;
            await currentAudioContext.resume();

            if (generation !== sessionGeneration || sessionEnding) return;

            setStatus("Menghubungkan ke Gemini Live...", "idle");

            const response = await fetch(API_URL, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    level: levelEl.value,
                    topic: topicEl.value,
                    voiceGender: document.querySelector('input[name="ai-voice"]:checked')?.value || "female"
                })
            });

            const tokenData = await response.json();

            if (generation !== sessionGeneration || sessionEnding) return;

            if (!response.ok || !tokenData.token) {
                throw new Error(tokenData.error || "Token Gemini gagal dibuat.");
            }

            const wsUrl =
                "wss://generativelanguage.googleapis.com/ws/" +
                "google.ai.generativelanguage.v1beta.GenerativeService." +
                "BidiGenerateContentConstrained?access_token=" +
                encodeURIComponent(tokenData.token);

            socket = new WebSocket(wsUrl);
            const currentSocket = socket;

            currentSocket.onopen = () => {
                if (socket !== currentSocket || generation !== sessionGeneration || sessionEnding) return;
                sessionStarting = false;
                setStatus("Mengatur percakapan...", "idle");

                sendMessage({
                    setup: {
                        model: "models/" + tokenData.model,
                        generationConfig: {
                            responseModalities: ["AUDIO"],
                            speechConfig: {
                                
                                voiceConfig: {
                                    prebuiltVoiceConfig: {
                                        voiceName: "Zubenelgenubi"
                                    }
                                }
                            }
                        },
                        inputAudioTranscription: {},
                        outputAudioTranscription: {},
                        sessionResumption: {},
                        realtimeInputConfig: {
                            automaticActivityDetection: {
                                disabled: false,
                                startOfSpeechSensitivity: "START_SENSITIVITY_LOW",
                                endOfSpeechSensitivity: "END_SENSITIVITY_LOW",
                                prefixPaddingMs: 200,
                                silenceDurationMs: 800
                            }
                        },
                    }
                });
            };

            currentSocket.onmessage = async (event) => {
                if (socket !== currentSocket || generation !== sessionGeneration || sessionEnding) return;

                try {
                    const raw = event.data instanceof Blob
                        ? await event.data.text()
                        : event.data;

                    const message = JSON.parse(raw);

                    if (message.error) {
                        throw new Error(
                            message.error.message || "Gemini mengirim error."
                        );
                    }

                    if (message.setupComplete) {
                        setStatus("AI sedang menyiapkan sapaan...", "idle");

                        waitingForGreeting = true;

                        sendMessage({
                            clientContent: {
                                turns: [{
                                    role: "user",
                                    parts: [{
                                        text: "Mulai percakapan sekarang. Ikuti instruksi mode yang dipilih. Perkenalkan dirimu sebagai Ren atau Sakura, gunakan salam sesuai waktu WIB, lalu tanyakan namaku jika belum diketahui. Gunakan gaya bahasa yang sesuai dengan mode percakapan."
                                    }]
                                }],
                                turnComplete: true
                            }
                        });

                        return;
                    }

                    const content = message.serverContent;

                    if (!content) return;

                    if (content.interrupted) {
                        finishAssistantVoiceNote();
                        stopPlayback();
                        setStatus("Kamu bisa bicara...", "listening");
                    }

                    if (content.inputTranscription?.text) {
                        userTranscriptBuffer += content.inputTranscription.text;
                        subtitle.textContent = "Ucapanmu diterima.";
                    }

                    if (content.outputTranscription?.text) {
                        if (!aiIsSpeaking) {
                            const userText = userTranscriptBuffer.trim();
                            userTranscriptBuffer = "";
                            if (userText) void renderTextMessage("user", userText);
                            finishUserVoiceNote();
                            aiIsSpeaking = true;
                        }
                        assistantTranscriptBuffer += content.outputTranscription.text;
                        subtitle.textContent = (document.querySelector('input[name="ai-voice"]:checked')?.value === "male" ? "Ren" : "Sakura") + " sedang membalas...";
                    }

                    const parts = content.modelTurn?.parts || [];

                    for (const part of parts) {
                        if (part.inlineData?.data) {
                            setStatus("Temanmu sedang berbicara...", "speaking");

                            decodeAndPlay(
                                part.inlineData.data,
                                part.inlineData.mimeType
                            );
                        }
                    }

                    if (content.turnComplete) {
                        const userText = userTranscriptBuffer.trim();
                        userTranscriptBuffer = "";
                        if (userText) void renderTextMessage("user", userText);
                        finishAssistantVoiceNote();
                        if (waitingForGreeting) {
                            waitingForGreeting = false;
                            startMicrophone();
                        } else {
                            setStatus(
                                "Kaiwa AI mendengarkan kamu...",
                                "listening"
                            );
                        }
                    }
                } catch (error) {
                    console.error("Pesan Gemini gagal diproses:", error);
                    subtitle.textContent = "Ada masalah saat memproses suara AI.";
                }
            };

            currentSocket.onerror = () => {
                if (socket !== currentSocket || generation !== sessionGeneration) return;
                setStatus("Koneksi Gemini bermasalah", "idle");
                subtitle.textContent = "Periksa koneksi server dan model Gemini.";
            };

            currentSocket.onclose = async (event) => {
                if (socket !== currentSocket || generation !== sessionGeneration) return;

                await cleanup();
                sessionStarting = false;

                if (!sessionEnding) {
                    setStatus("Koneksi terputus", "idle");
                    subtitle.textContent =
                        "Koneksi berakhir. Silakan mulai percakapan lagi.";
                }

                startButton.disabled = false;
                endButton.disabled = true;

                console.log(
                    "Gemini Live ditutup:",
                    event.code,
                    event.reason
                );

                socket = null;
            };

        } catch (error) {
            if (generation !== sessionGeneration) return;

            sessionStarting = false;
            console.error("Kaiwa AI:", error);

            await cleanup();

            if (socket && socket.readyState < WebSocket.CLOSING) {
                socket.close();
            }

            socket = null;
            startButton.disabled = false;
            endButton.disabled = true;

            setStatus("Belum berhasil terhubung", "idle");
            subtitle.textContent = error.message ||
                "Terjadi kesalahan. Silakan coba lagi.";
        }
    }

    startButton.addEventListener("click", startSession);
    endButton.addEventListener("click", stopSession);
    replayButton.addEventListener("click", async () => {
        if (!lastAssistantAudioElement) return;
        try {
            if (activeVoicePlayer && activeVoicePlayer !== lastAssistantAudioElement) {
                activeVoicePlayer.pause();
                activeVoicePlayer.currentTime = 0;
            }
            activeVoicePlayer = lastAssistantAudioElement;
            lastAssistantAudioElement.currentTime = 0;
            await lastAssistantAudioElement.play();
        } catch (error) {
            console.warn("Voice note terakhir tidak dapat diputar:", error);
        }
    });

    setStatus("Siap untuk ngobrol", "idle");

    window.addEventListener("beforeunload", () => {
        if (mediaStream) {
            mediaStream.getTracks().forEach(track => track.stop());
        }
        if (socket && socket.readyState < WebSocket.CLOSING) {
            socket.close();
        }
    });

    console.log("Nihongo Study Kaiwa AI siap.");
})();




