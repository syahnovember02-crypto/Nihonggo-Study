(function (window, document) {
    "use strict";

    const loader = window.JLPTJsonLoader;

    if (!loader) {
        console.error("JLPT JSON Loader belum tersedia.");
        return;
    }

    function cariPaket(database, nomor) {
        return database.packages.find(function (paket) {
            return String(paket.id) === String(nomor);
        });
    }

    function hitungSoal(groups) {
        return groups.reduce(function (total, group) {
            return total + (group.questions || []).length;
        }, 0);
    }

    function tampilkanPesan(teks) {
        const area = document.getElementById("materi-jlpt");
        if (!area) return;

        area.hidden = false;
        area.innerHTML = `
            <div class="kanji-card">
                <p>${teks}</p>
            </div>
        `;
    }

    window.tampilkanJLPT = async function (level) {
        const section = document.getElementById("halaman-jlpt");
        const header = section?.querySelector(".kanji-header");
        const pilihan = section?.querySelector(".level-container");
        const jendela = document.getElementById("jlpt-level-window");
        const area = document.getElementById("materi-jlpt");

        if (!area) return;

        if (header) header.hidden = true;
        if (pilihan) pilihan.hidden = true;

        if (jendela) {
            jendela.hidden = false;
            jendela.scrollTop = 0;
        }

        area.hidden = false;

        document.querySelectorAll(
            "#halaman-jlpt .level-menu button"
        ).forEach(function (button) {
            button.classList.toggle(
                "active",
                button.textContent.trim() === level
            );
        });

        area.innerHTML = `
            <div class="kanji-card">
                <p>Memuat database JLPT ${level}...</p>
            </div>
        `;

        try {
            const data = await loader.loadLevel(level);
            const packages = data.vocabulary.packages;

            if (!packages.length) {
                throw new Error("Paket soal tidak ditemukan.");
            }

            area.innerHTML = `
                <div class="jlpt-paket-container">
                    <h3>📚 Simulasi Ujian JLPT ${level}</h3>
                    <p>Pilih paket soal yang ingin dikerjakan.</p>

                    <div class="jlpt-paket-grid">
                        ${packages.map(function (paket) {
                            return `
                                <div class="kanji-card jlpt-paket-card">
                                    <h3>Paket Soal ${paket.id}</h3>
                                    <p>Database ${level}</p>
                                    <button
                                        type="button"
                                        class="jlpt-json-paket-btn"
                                        data-paket="${paket.id}">
                                        Pilih Paket →
                                    </button>
                                </div>
                            `;
                        }).join("")}
                    </div>
                </div>
            `;

            area.querySelectorAll(".jlpt-json-paket-btn")
                .forEach(function (button) {
                    button.addEventListener("click", function () {
                        window.tampilkanRingkasanPaketJLPT(
                            level,
                            button.dataset.paket
                        );
                    });
                });

        } catch (error) {
            console.error(error);
            tampilkanPesan(
                "Gagal memuat database JLPT " + level +
                ": " + error.message
            );
        }
    };

    window.kembaliKePilihanLevelJLPT = function () {
        const section = document.getElementById("halaman-jlpt");
        const header = section?.querySelector(".kanji-header");
        const pilihan = section?.querySelector(".level-container");
        const jendela = document.getElementById("jlpt-level-window");
        const area = document.getElementById("materi-jlpt");

        if (jendela) {
            jendela.hidden = true;
            jendela.scrollTop = 0;
        }

        if (area) area.hidden = true;
        if (header) header.hidden = false;
        if (pilihan) pilihan.hidden = false;

        document.querySelectorAll("#halaman-jlpt .level-menu button")
            .forEach(function (button) {
                button.classList.remove("active");
            });
    };

    window.tampilkanRingkasanPaketJLPT = async function (
        level,
        nomorPaket
    ) {
        const area = document.getElementById("materi-jlpt");
        if (!area) return;

        area.hidden = false;

        area.innerHTML = `
            <div class="kanji-card">
                <p>Memuat ringkasan Paket ${nomorPaket}...</p>
            </div>
        `;

        try {
            const data = await loader.loadLevel(level);

            const vocab = cariPaket(data.vocabulary, nomorPaket);
            const grammarDokkai = cariPaket(
                data.grammarDokkai,
                nomorPaket
            );
            const listening = cariPaket(
                data.listening,
                nomorPaket
            );

            if (!vocab || !grammarDokkai || !listening) {
                throw new Error(
                    "Data paket tidak lengkap pada salah satu database."
                );
            }

            const vocabGroups = loader.getPackageGroups(vocab);
            const gdGroups = loader.getPackageGroups(grammarDokkai);
            const listeningGroups = loader.getPackageGroups(listening);

            const kategori = [
                {
                    judul: "Kosakata",
                    groups: vocabGroups
                },
                {
                    judul: "Tata Bahasa",
                    groups: gdGroups.filter(
                        group => group.sectionId === "grammar"
                    )
                },
                {
                    judul: "Dokkai",
                    groups: gdGroups.filter(
                        group => group.sectionId === "dokkai"
                    )
                },
                {
                    judul: "Listening",
                    groups: listeningGroups
                }
            ];

            area.innerHTML = `
                <div class="jlpt-paket-container">

                    <button type="button" id="kembali-json-paket">
                        ← Kembali ke Paket Soal
                    </button>

                    <h3>JLPT ${level} — Paket ${nomorPaket}</h3>
                    <p>Ringkasan isi database JSON.</p>

                    <div class="jlpt-paket-grid">
                        ${kategori.map(function (item) {
                            const jumlah = hitungSoal(item.groups);

                            return `
                                <div class="kanji-card jlpt-paket-card">
                                    <h3>${item.judul}</h3>
                                    <p><strong>${jumlah}</strong> soal</p>
                                    <p>${item.groups.length} kelompok soal</p>
                                    <p>Data berhasil dibaca dari JSON</p>
                                </div>
                            `;
                        }).join("")}
                    </div>

                </div>
            `;

            document.getElementById(
                "kembali-json-paket"
            ).addEventListener("click", function () {
                window.tampilkanJLPT(level);
            });

        } catch (error) {
            console.error(error);
            tampilkanPesan(
                "Gagal membaca paket: " + error.message
            );
        }
    };

    console.log("JLPT JSON Integration berhasil dimuat.");

})(window, document);