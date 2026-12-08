(function (global) {
    "use strict";

    const LEVELS = ["N5", "N4", "N3"];

    const FILES = {
        vocabulary: "vocabulary.json",
        grammarDokkai: "grammar-dokkai.json",
        listening: "listening.json"
    };

    const cache = new Map();
    const pendingLoads = new Map();

    function normalizeLevel(level) {
        const value = String(level || "").toUpperCase();

        if (!LEVELS.includes(value)) {
            throw new Error("Level JLPT tidak valid: " + value);
        }

        return value;
    }

    async function fetchJson(url) {
        const response = await fetch(url, {
            cache: "no-store"
        });

        if (!response.ok) {
            throw new Error(
                "Gagal membaca " + url +
                ". HTTP " + response.status
            );
        }

        try {
            return await response.json();
        } catch (error) {
            throw new Error(
                "Format JSON tidak valid: " + url
            );
        }
    }

    async function loadLevel(level, options = {}) {
        const selectedLevel = normalizeLevel(level);
        const force = options.force === true;

        if (!force && cache.has(selectedLevel)) {
            return cache.get(selectedLevel);
        }

        if (!force && pendingLoads.has(selectedLevel)) {
            return pendingLoads.get(selectedLevel);
        }

        const task = (async function () {
            const entries = await Promise.all(
                Object.entries(FILES).map(async function (
                    [type, filename]
                ) {
                    const url =
                        "mock-test/data/" +
                        selectedLevel + "/" +
                        filename;

                    const data = await fetchJson(url);

                    if (!data || !Array.isArray(data.packages)) {
                        throw new Error(
                            "Struktur database tidak valid: " + url
                        );
                    }

                    return [type, data];
                })
            );

            const result = Object.fromEntries(entries);

            cache.set(selectedLevel, result);

            return result;
        })();

        pendingLoads.set(selectedLevel, task);

        try {
            return await task;
        } finally {
            pendingLoads.delete(selectedLevel);
        }
    }

    async function getPackage(level, dataType, packageId) {
        const databases = await loadLevel(level);
        const database = databases[dataType];

        if (!database) {
            throw new Error(
                "Jenis database tidak ditemukan: " + dataType
            );
        }

        return database.packages.find(function (item) {
            return String(item.id) === String(packageId);
        }) || null;
    }

    function getPackageGroups(packageData) {
        if (!packageData) return [];

        const groups = [];

        if (Array.isArray(packageData.questions)) {
            groups.push({
                id: "direct-questions",
                sectionId: null,
                sectionTitle: null,
                questions: packageData.questions,
                source: packageData
            });
        }

        if (Array.isArray(packageData.questionGroups)) {
            packageData.questionGroups.forEach(function (group) {
                groups.push({
                    ...group,
                    sectionId: null,
                    sectionTitle: null
                });
            });
        }

        if (Array.isArray(packageData.sections)) {
            packageData.sections.forEach(function (section) {
                if (!Array.isArray(section.questionGroups)) {
                    return;
                }

                section.questionGroups.forEach(function (group) {
                    groups.push({
                        ...group,
                        sectionId: section.id || null,
                        sectionTitle: section.title || null,
                        sectionSource: section
                    });
                });
            });
        }

        return groups;
    }

    function getQuestionData(question) {
        if (!question) return null;

        return {
            id: question.id ?? question.number ?? null,

            number: question.number ?? question.id ?? null,

            prompt:
                question.prompt ??
                question.question ??
                question.pertanyaan ??
                "",

            choices:
                question.choices ??
                question.options ??
                question.pilihan ??
                null,

            correctAnswer:
                question.correctAnswer ??
                question.jawaban ??
                null,

            type:
                question.type ??
                question.category ??
                null,

            readingTextId: question.readingTextId ?? null,

            passageId: question.passageId ?? null,

            visualAsset:
                question.visualAsset ??
                null,

            original: question
        };
    }

    function resolveAssetPath(path) {
        if (!path) return null;

        const cleanPath = String(path)
            .replace(/\\/g, "/")
            .replace(/^\/+/, "");

        if (cleanPath.startsWith("mock-test/")) {
            return cleanPath;
        }

        return "mock-test/" + cleanPath;
    }

    function clearCache(level) {
        if (level) {
            cache.delete(normalizeLevel(level));
            return;
        }

        cache.clear();
    }

    global.JLPTJsonLoader = {
        levels: LEVELS,
        files: FILES,
        loadLevel: loadLevel,
        getPackage: getPackage,
        getPackageGroups: getPackageGroups,
        getQuestionData: getQuestionData,
        resolveAssetPath: resolveAssetPath,
        clearCache: clearCache
    };

})(window);
