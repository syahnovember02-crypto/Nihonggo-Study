(function (window, document) {
    "use strict";

    const EXAM_TIMES = {
        N5: { vocabulary: 20, grammarReading: 40, listening: 30, total: 90 },
        N4: { vocabulary: 25, grammarReading: 55, listening: 35, total: 115 },
        N3: { vocabulary: 30, grammarReading: 70, listening: 40, total: 140 }
    };

    const loader = window.JLPTJsonLoader;
    const originalSummary = window.tampilkanRingkasanPaketJLPT;

    if (!loader || typeof originalSummary !== "function") {
        console.error("Loader atau fungsi ringkasan JLPT tidak ditemukan.");
        return;
    }

    const state = {
        level: null,
        paket: null,
        nama: "",
        sessions: [],
        sessionIndex: 0,
        answers: {},
        timer: null,
        remaining: 0,
        result: null
    };

    function esc(value) {
        return String(value ?? "").replace(/[&<>"']/g, function (char) {
            return ({
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;",
                "'": "&#39;"
            })[char];
        });
    }

    function countQuestions(groups) {
        return groups.reduce(function (sum, group) {
            return sum + (group.questions || []).length;
        }, 0);
    }

    function mediaInfo(value) {
        if (!value) return null;

        if (typeof value === "string") {
            return { path: value, alt: "" };
        }

        if (typeof value === "object") {
            const path =
                value.imagePath ||
                value.src ||
                value.path ||
                value.file ||
                value.url;

            if (path) {
                return {
                    path: path,
                    alt: value.alt || ""
                };
            }
        }

        return null;
    }

    function imageHTML(value, alt = "Gambar soal") {
        const info = mediaInfo(value);
        if (!info) return "";

        const src = loader.resolveAssetPath(info.path);

        return `
            <div style="text-align:center;margin:14px 0;">
                <img
                    src="${esc(src)}"
                    alt="${esc(info.alt || alt)}"
                    loading="lazy"
                    style="
                        max-width:100%;
                        height:auto;
                        border-radius:12px;
                    "
                >
            </div>
        `;
    }

    function choiceEntries(question) {
        const choices =
            question.choices ??
            question.options ??
            question.pilihan;

        if (Array.isArray(choices)) {
            return choices.map(function (value, index) {
                return [String(index + 1), value];
            });
        }

        if (choices && typeof choices === "object") {
            return Object.entries(choices).sort(function (a, b) {
                const na = Number(a[0]);
                const nb = Number(b[0]);

                if (Number.isFinite(na) && Number.isFinite(nb)) {
                    return na - nb;
                }

                return a[0].localeCompare(b[0]);
            });
        }

        return [];
    }

    function choiceHTML(value) {
        if (typeof value === "string") {
            const text = value.trim();

            const isImagePath =
                /^(?:\.\/)?(?:mock-test\/)?assets\/images\//i.test(text) ||
                /\.(?:png|jpe?g|gif|webp|svg)(?:[?#].*)?$/i.test(text);

            if (isImagePath) {
                return imageHTML(text, "Pilihan gambar");
            }

            return esc(value);
        }

        const info = mediaInfo(value);

        if (info) {
            return imageHTML(value, "Pilihan gambar");
        }

        if (value && typeof value === "object") {
            return esc(
                value.text ??
                value.label ??
                value.value ??
                ""
            );
        }

        return esc(value);
    }
    function makeQuestionKey(sessionId, group, question, index) {
        const groupId = group.id || group.name || "group";
        const number = question.number ?? question.id ?? (index + 1);

        return `${sessionId}-${groupId}-${number}`;
    }

    function passageHTML(group) {
        let output = "";

        if (group.intro) {
            output += `
                <div class="kanji-card">
                    <p>${esc(group.intro)}</p>
                </div>
            `;
        }

        const texts =
            group.readingTexts ||
            group.passages ||
            [];

        const list = Array.isArray(texts)
            ? texts
            : Object.values(texts || {});

        list.forEach(function (item) {
            const text = typeof item === "string"
                ? item
                : item.text ?? item.content ?? "";

            const label = typeof item === "object"
                ? item.label ?? ""
                : "";

            output += `
                <div class="kanji-card">
                    ${label ? `<h4>${esc(label)}</h4>` : ""}
                    <div
                        lang="ja"
                        style="white-space:normal; letter-spacing:normal; word-spacing:normal;line-height:1.7;">
                        ${esc(text)}
                    </div>
                </div>
            `;
        });

        return output;
    }

    function renderGroup(group, sessionId, groupIndex) {
        const questions = group.questions || [];

        let output = `
            <div class="kanji-card">
                <h3>${esc(group.name || group.id || "Kelompok Soal")}</h3>

                ${group.instruction
                    ? `<p>${esc(group.instruction)}</p>`
                    : ""}
        `;

        if (group.visual) {
            output += imageHTML(group.visual);
        }

        output += passageHTML(group);

        output += "</div>";

        questions.forEach(function (question, index) {
            const key = makeQuestionKey(
                sessionId,
                group,
                question,
                index
            );

            const number = question.number ?? question.id ?? index + 1;

            const prompt =
                question.prompt ??
                question.question ??
                question.pertanyaan ??
                "";

            const entries = choiceEntries(question);
            const selected = state.answers[key];

            output += `
                <div class="kanji-card jlpt-soal">
                    <h3>Soal ${esc(number)}</h3>

                    <p
                        lang="ja"
                        style="
                            font-size:19px;
                            line-height:1.7;
                            white-space:normal; letter-spacing:normal; word-spacing:normal;
                        ">
                        ${esc(prompt)}
                    </p>
            `;

            if (!group.visual) {
                output += imageHTML(
                    question.visualAsset || question.image
                );
            }

            if (question.target) {
                output += `
                    <p><strong>${esc(question.target)}</strong></p>
                `;
            }

            if (entries.length) {
                output += `<div class="jlpt-pilihan">`;

                entries.forEach(function ([choiceKey, value]) {
                    output += `
                        <label style="
                            display:block;
                            padding:12px;
                            margin:9px 0;
                            border:1px solid #d8eaff;
                            border-radius:10px;
                            cursor:pointer;
                            line-height:1.8;
                        ">
                            <input
                                type="radio"
                                name="jawaban-${esc(key)}"
                                data-question-key="${esc(key)}"
                                value="${esc(choiceKey)}"
                                ${String(selected) === String(choiceKey)
                                    ? "checked"
                                    : ""}
                            >
                            <strong>${esc(choiceKey)}.</strong>
                            ${choiceHTML(value)}
                        </label>
                    `;
                });

                output += `</div>`;
            } else {
                output += `
                    <p>Format pilihan jawaban belum tersedia.</p>
                `;
            }

            output += `</div>`;
        });

        return output;
    }

    function getAudioInfo(packageData) {
        const audio = packageData.audio;

        const file = typeof audio === "string"
            ? audio
            : audio?.file;

        const note = typeof audio === "object"
            ? audio.note || ""
            : "";

        const timestamp = typeof audio === "object"
            ? audio.timestampStatus
            : null;

        if (!file) return null;

        return {
            file: loader.resolveAssetPath(file),
            note: note,
            timestamp: timestamp
        };
    }

    function stopTimer() {
        if (state.timer) {
            clearInterval(state.timer);
            state.timer = null;
        }
    }

    function formatTime(seconds) {
        const minutes = Math.floor(seconds / 60);
        const remaining = seconds % 60;

        return (
            String(minutes).padStart(2, "0") +
            ":" +
            String(remaining).padStart(2, "0")
        );
    }

    function startTimer(duration) {
        stopTimer();

        state.remaining = duration * 60;

        const display = document.getElementById("jlpt-json-timer");
        const status = document.getElementById("jlpt-json-status");

        function update() {
            if (display) {
                display.textContent = formatTime(state.remaining);
            }

            if (state.remaining <= 0) {
                stopTimer();

                if (status) {
                    status.textContent =
                        "Waktu sesi habis. Lanjutkan ke sesi berikutnya.";
                }

                document.querySelectorAll(
                    "#jlpt-json-exam input"
                ).forEach(function (input) {
                    input.disabled = true;
                });

                return;
            }

            state.remaining--;
        }

        update();

        state.timer = setInterval(update, 1000);
    }

    function renderSession() {
        stopTimer();

        const session = state.sessions[state.sessionIndex];
        const area = document.getElementById("materi-jlpt");

        if (!session || !area) return;

        area.hidden = false;

        let audioHTML = "";

        if (session.audio) {
            audioHTML = `
                <div class="kanji-card">
                    <h3>🎧 Audio Listening</h3>

                    <audio
                        id="jlpt-json-audio"
                        controls
                        preload="metadata"
                        style="width:100%;"
                        src="${esc(session.audio.file)}">
                        Browser tidak mendukung pemutaran audio.
                    </audio>

                    ${session.audio.note
                        ? `<p>${esc(session.audio.note)}</p>`
                        : ""}

                    ${session.audio.timestamp === "not_available" ||
                      session.audio.timestamp === "not_segmented"
                        ? `<p>
                            Rekaman diputar sebagai satu track.
                            Timestamp setiap soal belum tersedia.
                          </p>`
                        : ""}
                </div>
            `;
        }

        const questionCount = countQuestions(session.groups);

        area.innerHTML = `
            <div id="jlpt-json-exam">

                <div class="kanji-header">
                    <p class="kanji-subtitle">🌸 NIHONGO STUDY</p>

                    <h2>SIMULASI JLPT ${esc(state.level)}</h2>

                    <h3>Paket ${esc(state.paket)}</h3>

                    <p>${esc(state.nama)}</p>
                </div>

                <div class="kanji-card">
                    <h3>${esc(session.title)}</h3>

                    <p>${esc(session.description)}</p>

                    <p>${questionCount} soal</p>

                    <p>Waktu tersisa</p>

                    <h2
                        id="jlpt-json-timer"
                        style="text-align:center;font-size:32px;">
                    </h2>
                </div>

                ${audioHTML}

                ${session.groups.map(function (group, index) {
                    return renderGroup(group, session.id, index);
                }).join("")}

                <p id="jlpt-json-status"
                    style="text-align:center;color:#b45309;">
                </p>

                <button
                    type="button"
                    id="jlpt-json-next"
                    style="width:100%;padding:15px;margin-top:15px;">
                    ${state.sessionIndex === 2
                        ? "Kumpulkan Ujian →"
                        : "Lanjut ke Sesi Berikutnya →"}
                </button>

            </div>
        `;

        area.querySelectorAll("[data-question-key]")
            .forEach(function (input) {
                input.addEventListener("change", function () {
                    state.answers[input.dataset.questionKey] =
                        input.value;
                });
            });

        const nextButton = document.getElementById("jlpt-json-next");

        nextButton.addEventListener("click", function () {
            if (state.sessionIndex < 2) {
                stopTimer();
                state.sessionIndex++;
                renderSession();
            } else {
                renderResults();
            }
        });

        const audioElement = document.getElementById("jlpt-json-audio");

        if (audioElement) {
            audioElement.addEventListener("error", function () {
                const status = document.getElementById("jlpt-json-status");

                if (status) {
                    status.textContent =
                        "Browser gagal memuat audio. Periksa file dan format rekaman.";
                }
            });
        }

        startTimer(session.duration);
    }

    function evaluateSession(session) {
        let correct = 0;
        let wrong = 0;
        let unanswered = 0;
        let ungraded = 0;

        session.groups.forEach(function (group, groupIndex) {
            (group.questions || []).forEach(function (question, index) {
                const key = makeQuestionKey(
                    session.id,
                    group,
                    question,
                    index
                );

                const selected = state.answers[key];

                const answer =
                    question.correctAnswer ??
                    question.jawaban;

                if (selected === undefined) {
                    unanswered++;
                } else if (answer === null || answer === undefined) {
                    ungraded++;
                } else if (String(selected) === String(answer)) {
                    correct++;
                } else {
                    wrong++;
                }
            });
        });

        return {
            correct,
            wrong,
            unanswered,
            ungraded,
            total: correct + wrong + unanswered + ungraded
        };
    }

    function hasUnverifiedKey(packageData) {
        if (packageData.answerKeyVerified === false) {
            return true;
        }

        const status = String(
            packageData.answerKeyStatus || ""
        ).toLowerCase();

        return (
            status.includes("inferred") ||
            status.includes("unverified") ||
            status.includes("pending")
        );
    }

    function renderAnswerReview() {
        const sections = [];

        state.sessions.forEach(function (session) {
            const items = [];

            session.groups.forEach(function (group, groupIndex) {
                (group.questions || []).forEach(function (question, index) {
                    const key = makeQuestionKey(
                        session.id,
                        group,
                        question,
                        index
                    );

                    const selected = state.answers[key];
                    const correct = question.correctAnswer ?? question.jawaban;
                    const hasKey = correct !== null && correct !== undefined;

                    const entries = choiceEntries(question);

                    const selectedChoice = selected == null
                        ? null
                        : entries.find(([k]) => String(k) === String(selected));

                    const correctChoice = !hasKey
                        ? null
                        : entries.find(([k]) => String(k) === String(correct));

                    const status = !hasKey
                        ? "Kunci tidak tersedia"
                        : selected == null
                            ? "Belum dijawab"
                            : String(selected) === String(correct)
                                ? "Benar"
                                : "Salah";

                    const prompt =
                        question.prompt ??
                        question.question ??
                        question.pertanyaan ??
                        "";

                    items.push(`
                        <div class="kanji-card" style="margin:12px 0;">
                            <h4>Soal ${esc(question.number ?? question.id ?? index + 1)}</h4>
                            <p lang="ja">${esc(prompt)}</p>
                            <p><strong>Status:</strong> ${status}</p>

                            <p><strong>Jawaban kamu:</strong></p>
                            <div>${selectedChoice
                                ? choiceHTML(selectedChoice[1])
                                : "Belum dijawab"}</div>

                            <p><strong>Kunci jawaban:</strong></p>
                            <div>${correctChoice
                                ? choiceHTML(correctChoice[1])
                                : hasKey
                                    ? esc(correct)
                                    : "Belum tersedia"}</div>
                        </div>
                    `);
                });
            });

            sections.push(`
                <details style="margin:12px 0;">
                    <summary style="cursor:pointer;font-weight:700;padding:12px;">
                        ${esc(session.title)} — ${items.length} soal
                    </summary>
                    ${items.join("")}
                </details>
            `);
        });

        return `
            <div class="kanji-card">
                <h3>📋 Review Jawaban</h3>
                <p>Buka setiap sesi untuk melihat jawaban dan kunci soal.</p>
                ${sections.join("")}
            </div>
        `;
    }
    function renderResults() {
        const area = document.getElementById("materi-jlpt");
        if (!area) return;

        const answeredCount = Object.keys(state.answers).length;

        const totalQuestions = state.sessions.reduce(function (total, session) {
            return total + countQuestions(session.groups);
        }, 0);

        const unansweredCount = Math.max(
            0,
            totalQuestions - answeredCount
        );

        if (answeredCount === 0) {
            const status = document.getElementById("jlpt-json-status");

            if (status) {
                status.textContent =
                    "Belum ada jawaban. Pilih minimal satu jawaban sebelum mengumpulkan ujian.";
            }

            return;
        }

        if (unansweredCount > 0) {
            const lanjut = window.confirm(
                `Masih ada ${unansweredCount} soal belum dijawab. Tetap kumpulkan ujian?`
            );

            if (!lanjut) return;
        }

        stopTimer();

        const results = state.sessions.map(function (session) {
            return {
                title: session.title,
                ...evaluateSession(session)
            };
        });

        const totals = results.reduce(function (acc, result) {
            acc.correct += result.correct;
            acc.wrong += result.wrong;
            acc.unanswered += result.unanswered;
            acc.ungraded += result.ungraded;
            acc.total += result.total;

            return acc;
        }, {
            correct: 0,
            wrong: 0,
            unanswered: 0,
            ungraded: 0,
            total: 0
        });

        const possible = totals.total - totals.ungraded;

        const percentage = possible
            ? Math.round(totals.correct / possible * 100)
            : 0;
        if (typeof window.nsCatatProgresBelajar === "function") {
            window.nsCatatProgresBelajar("jlpt", state.level + "-" + state.paket);
        }

        const unverified = [
            state.packages.vocabulary,
            state.packages.grammarDokkai,
            state.packages.listening
        ].some(hasUnverifiedKey);

        area.innerHTML = `
            <div class="jlpt-ujian">

                <div class="kanji-header">
                    <h2>Hasil Simulasi JLPT ${esc(state.level)}</h2>
                    <p>Paket ${esc(state.paket)}</p>
                    <p>${esc(state.nama)}</p>
                </div>

                <div class="kanji-card">
                    <h2 style="text-align:center;">
                        ${percentage}%
                    </h2>

                    <h3 style="text-align:center;">
                        ${totals.correct} benar dari ${possible} soal dinilai
                    </h3>

                    <p>Jawaban salah: ${totals.wrong}</p>
                    <p>Belum dijawab: ${totals.unanswered}</p>
                    <p>Tidak memiliki kunci: ${totals.ungraded}</p>
                </div>

                <div class="kanji-card">
                    <h3>Hasil Setiap Sesi</h3>

                    ${results.map(function (result) {
                        return `
                            <div style="padding:10px 0;border-bottom:1px solid #ddd;">
                                <strong>${esc(result.title)}</strong>
                                <p>
                                    ${result.correct} benar,
                                    ${result.wrong} salah,
                                    ${result.unanswered} kosong
                                </p>
                            </div>
                        `;
                    }).join("")}
                </div>

                ${renderAnswerReview()}
                ${unverified
                    ? `<div class="kanji-card">
                        <p>
                            Catatan: ada metadata kunci jawaban
                            yang belum terverifikasi.
                            Nilai dihitung dari properti correctAnswer
                            dalam JSON dan perlu ditinjau untuk paket terkait.
                        </p>
                    </div>`
                    : ""}

                <button
                    type="button"
                    id="jlpt-json-back"
                    style="width:100%;padding:15px;">
                    ← Kembali ke Ringkasan Paket
                </button>

            </div>
        `;

        document.getElementById("jlpt-json-back")
            .addEventListener("click", function () {
                window.tampilkanRingkasanPaketJLPT(
                    state.level,
                    state.paket
                );
            });
    }

    async function startExam(level, packageNumber, name) {
        const area = document.getElementById("materi-jlpt");

        state.level = level;
        state.paket = packageNumber;
        state.nama = name;
        state.answers = {};
        state.sessionIndex = 0;

        if (area) {
            area.innerHTML = `
                <div class="kanji-card">
                    <p>Menyiapkan ujian ${esc(level)}...</p>
                </div>
            `;
        }

        try {
            const data = await loader.loadLevel(level);

            const vocabulary = data.vocabulary.packages.find(
                p => String(p.id) === String(packageNumber)
            );

            const grammarDokkai = data.grammarDokkai.packages.find(
                p => String(p.id) === String(packageNumber)
            );

            const listening = data.listening.packages.find(
                p => String(p.id) === String(packageNumber)
            );

            if (!vocabulary || !grammarDokkai || !listening) {
                throw new Error("Data paket tidak lengkap.");
            }

            const vocabGroups = loader.getPackageGroups(vocabulary);

            const gdGroups = loader.getPackageGroups(grammarDokkai);

            const listeningGroups =
                loader.getPackageGroups(listening);

            const grammarGroups = gdGroups.filter(
                group => group.sectionId === "grammar"
            );

            const dokkaiGroups = gdGroups.filter(
                group => group.sectionId === "dokkai"
            );

            const sessions = [
                {
                    id: 1,
                    title: "言語知識（文字・語彙）",
                    description: "Kosakata",
                    groups: vocabGroups,
                    duration: EXAM_TIMES[level].vocabulary
                },
                {
                    id: 2,
                    title: "言語知識（文法）・読解",
                    description: "Tata Bahasa dan Dokkai",
                    groups: grammarGroups.concat(dokkaiGroups),
                    duration: EXAM_TIMES[level].grammarReading
                },
                {
                    id: 3,
                    title: "聴解",
                    description: "Listening",
                    groups: listeningGroups,
                    duration: EXAM_TIMES[level].listening,
                    audio: getAudioInfo(listening)
                }
            ];

            if (sessions.some(
                session => countQuestions(session.groups) === 0
            )) {
                throw new Error(
                    "Ada sesi yang tidak memiliki soal."
                );
            }

            state.packages = {
                vocabulary,
                grammarDokkai,
                listening
            };

            state.sessions = sessions;

            renderSession();

        } catch (error) {
            console.error(error);

            if (area) {
                area.innerHTML = `
                    <div class="kanji-card">
                        <h3>Gagal Menyiapkan Ujian</h3>
                        <p>${esc(error.message)}</p>
                    </div>
                `;
            }
        }
    }

    const nameForm = window.tampilkanRingkasanPaketJLPT;

    window.tampilkanRingkasanPaketJLPT = async function (
        level,
        packageNumber
    ) {
        const area = document.getElementById("materi-jlpt");
        if (!area) return;

        area.hidden = false;
        area.innerHTML = "";

        try {
            const data = await loader.loadLevel(level);
            const timing = EXAM_TIMES[level];

            if (!timing) {
                throw new Error("Konfigurasi waktu level tidak tersedia.");
            }

            const findPackage = function (database) {
                return database.packages.find(function (item) {
                    return String(item.id) === String(packageNumber);
                });
            };

            const vocabulary = findPackage(data.vocabulary);
            const grammarDokkai = findPackage(data.grammarDokkai);
            const listening = findPackage(data.listening);

            if (!vocabulary || !grammarDokkai || !listening) {
                throw new Error("Data paket tidak lengkap.");
            }

            const vocabularyGroups =
                loader.getPackageGroups(vocabulary);

            const grammarDokkaiGroups =
                loader.getPackageGroups(grammarDokkai);

            const listeningGroups =
                loader.getPackageGroups(listening);

            const grammarGroups = grammarDokkaiGroups.filter(
                group => group.sectionId === "grammar"
            );

            const dokkaiGroups = grammarDokkaiGroups.filter(
                group => group.sectionId === "dokkai"
            );

            const vocabularyCount = countQuestions(vocabularyGroups);
            const grammarCount = countQuestions(grammarGroups);
            const dokkaiCount = countQuestions(dokkaiGroups);
            const listeningCount = countQuestions(listeningGroups);

            const combinedCount =
                grammarCount + dokkaiCount;

            const totalCount =
                vocabularyCount +
                combinedCount +
                listeningCount;

            const guide = document.createElement("div");
            guide.className = "kanji-card jlpt-exam-guide";

            guide.innerHTML = `
                <h3>📋 Petunjuk dan Tata Tertib Ujian</h3>

                <p>
                    Simulasi ini menggunakan pembagian sesi dan durasi
                    yang mengacu pada format resmi JLPT untuk level
                    N3, N4, dan N5.
                </p>

                <h4>Informasi Paket ${esc(packageNumber)}</h4>

                <div style="overflow-x:auto;">
                    <table style="
                        width:100%;
                        border-collapse:collapse;
                        text-align:left;
                    ">
                        <thead>
                            <tr>
                                <th style="padding:9px;border-bottom:1px solid #ccc;">Sesi</th>
                                <th style="padding:9px;border-bottom:1px solid #ccc;">Bagian</th>
                                <th style="padding:9px;border-bottom:1px solid #ccc;">Jumlah soal</th>
                                <th style="padding:9px;border-bottom:1px solid #ccc;">Waktu</th>
                            </tr>
                        </thead>

                        <tbody>
                            <tr>
                                <td style="padding:9px;">1</td>
                                <td style="padding:9px;">Kosakata</td>
                                <td style="padding:9px;">${vocabularyCount}</td>
                                <td style="padding:9px;">${timing.vocabulary} menit</td>
                            </tr>

                            <tr>
                                <td style="padding:9px;">2</td>
                                <td style="padding:9px;">
                                    Tata Bahasa + Dokkai
                                    <br>
                                    <small>
                                        ${grammarCount} Grammar +
                                        ${dokkaiCount} Dokkai
                                    </small>
                                </td>
                                <td style="padding:9px;">${combinedCount}</td>
                                <td style="padding:9px;">${timing.grammarReading} menit</td>
                            </tr>

                            <tr>
                                <td style="padding:9px;">3</td>
                                <td style="padding:9px;">Listening</td>
                                <td style="padding:9px;">${listeningCount}</td>
                                <td style="padding:9px;">${timing.listening} menit</td>
                            </tr>

                            <tr>
                                <th colspan="2" style="padding:9px;border-top:2px solid #ccc;">
                                    TOTAL
                                </th>
                                <th style="padding:9px;border-top:2px solid #ccc;">
                                    ${totalCount} soal
                                </th>
                                <th style="padding:9px;border-top:2px solid #ccc;">
                                    ${timing.total} menit
                                </th>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <p style="margin-top:12px;">
                    <strong>Catatan:</strong>
                    Jumlah soal mengikuti database paket yang dipilih.
                    Angka ini bukan jumlah soal tetap untuk semua ujian JLPT resmi.
                </p>

                <hr>

                <h4>📖 Peraturan Pengerjaan</h4>

                <ol style="line-height:1.8;padding-left:22px;">
                    <li>Ujian terdiri dari tiga sesi dan dikerjakan secara berurutan.</li>
                    <li>Setiap sesi memiliki batas waktu tersendiri.</li>
                    <li>Pilih satu jawaban paling tepat untuk setiap soal.</li>
                    <li>Jawaban dapat diubah selama sesi masih berlangsung.</li>
                    <li>Setelah berpindah ke sesi berikutnya, peserta tidak dapat kembali ke sesi sebelumnya.</li>
                    <li>Ketika waktu habis, jawaban pada sesi tersebut akan dikunci.</li>
                    <li>Jawaban kosong tidak mendapatkan nilai.</li>
                    <li>Setelah mengumpulkan ujian, jawaban tidak dapat diubah.</li>
                    <li>Jangan menggunakan kamus, penerjemah, catatan, atau bantuan orang lain selama simulasi.</li>
                </ol>

                <h4>🎧 Ketentuan Listening</h4>

                <p>
                    Audio dapat berupa satu rekaman utuh. Penanda waktu
                    untuk setiap nomor belum tersedia pada sebagian paket.
                    Untuk latihan yang menyerupai ujian, hindari menjeda
                    atau mengulang rekaman.
                </p>

                <hr>

                <h4>📊 Ketentuan Penilaian</h4>

                <p>
                    Hasil simulasi dihitung berdasarkan persentase
                    jawaban benar dari jumlah soal yang dapat dinilai.
                    Nilai ini merupakan nilai latihan, bukan skor resmi,
                    sertifikat, atau keputusan kelulusan JLPT.
                </p>

                <p style="
                    padding:12px;
                    border-radius:10px;
                    background:#fff4dc;
                    color:#805b18;
                ">
                    <strong>Periksa kembali nama peserta sebelum menekan
                    Mulai Ujian.</strong>
                </p>
            `;

            area.appendChild(guide);

        } catch (error) {
            console.error(error);

            const errorBox = document.createElement("div");
            errorBox.className = "kanji-card";
            errorBox.textContent =
                "Gagal menyiapkan petunjuk ujian: " + error.message;

            area.appendChild(errorBox);
            return;
        }

        const form = document.createElement("div");
        form.className = "kanji-card";

        form.innerHTML = `
            <h3>Nama Peserta</h3>

            <input
                type="text"
                id="nama-peserta-json"
                maxlength="60"
                autocomplete="name"
                placeholder="Tuliskan nama lengkap..."
                style="width:100%;padding:12px;margin-bottom:15px;"
            >

            <button
                type="button"
                id="mulai-json-ujian"
                disabled
                style="width:100%;padding:15px;">
                Mulai Ujian →
            </button>
        `;

        area.appendChild(form);

        const input = document.getElementById("nama-peserta-json");
        const button = document.getElementById("mulai-json-ujian");

        input.addEventListener("input", function () {
            button.disabled = !input.value.trim();
        });

        button.addEventListener("click", function () {
            const name = input.value.trim();
            if (!name) return;

            startExam(level, packageNumber, name);
        });
    };
    window.JLPTJsonExam = {
        getState: function () {
            return {
                level: state.level,
                paket: state.paket,
                sessionIndex: state.sessionIndex,
                answered: Object.keys(state.answers).length
            };
        }
    };

    console.log("JLPT JSON Exam Engine berhasil dimuat.");

})(window, document);