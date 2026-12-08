
const SERVER_URL = ["localhost", "127.0.0.1"].includes(window.location.hostname)
    ? "http://localhost:3001"
    : window.location.origin;

let socket = null;
let localStream = null;
let currentRoomCode = null;
let currentCallMode = "audio";
let isCameraOn = true;
let localName = "";
let isMuted = false;
let peers = new Map();
let participants = [];
let socketEventsReady = false;

function showStatus(id, message) {
    const element = document.getElementById(id);
    if (!element) return;
    element.style.display = "block";
    element.textContent = message;
}

function loadSocketIO() {
    return new Promise((resolve, reject) => {
        if (window.io) return resolve();

        const script = document.createElement("script");
        script.src = SERVER_URL + "/socket.io/socket.io.js";
        script.onload = resolve;
        script.onerror = () => reject(
            new Error("Tidak dapat memuat koneksi server.")
        );
        document.head.appendChild(script);
    });
}

async function prepareConnection(mode = "audio") {
    if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Mikrofon dan kamera membutuhkan localhost atau HTTPS.");
    }

    currentCallMode = mode === "video" ? "video" : "audio";
    isCameraOn = true;

    if (!localStream) {
        localStream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: currentCallMode === "video"
                ? {
                    width: { ideal: 1280 },
                    height: { ideal: 720 },
                    facingMode: "user"
                }
                : false
        });
    } else if (
        currentCallMode === "video" &&
        localStream.getVideoTracks().length === 0
    ) {
        const cameraStream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                facingMode: "user"
            }
        });

        cameraStream.getVideoTracks().forEach(track => {
            localStream.addTrack(track);
        });
    }

    await loadSocketIO();

    if (!socket) {
        socket = window.io(SERVER_URL);
        registerSocketEvents();
    }

    if (!socket.connected) {
        await new Promise((resolve, reject) => {
            const timeout = setTimeout(
                () => reject(new Error("Server tidak merespons.")),
                12000
            );

            socket.once("connect", () => {
                clearTimeout(timeout);
                resolve();
            });

            socket.once("connect_error", error => {
                clearTimeout(timeout);
                reject(error);
            });
        });
    }
}
function registerSocketEvents() {
    socket.on("room:participants", data => {
        if (data.roomCode !== currentRoomCode) return;

        participants = data.participants || [];
        renderParticipants();

        participants.forEach(participant => {
            if (participant.id === socket.id) return;
            connectToParticipant(
                participant.id,
                socket.id < participant.id
            );
        });
    });

    socket.on("random:matched", data => {
        currentRoomCode = data.roomCode;
        currentCallMode = data.mode || currentCallMode;
        participants = data.participants || [];
        updateCallStatus("Teman ditemukan! Menghubungkan panggilan...");
        renderCallUI();

        participants.forEach(participant => {
            if (participant.id === socket.id) return;
            connectToParticipant(
                participant.id,
                socket.id < participant.id
            );
        });
    });
    socket.on("call:signal", async data => {
        try {
            await handleCallSignal(data);
        } catch (error) {
            console.error("Kesalahan suara:", error);
        }
    });

    socket.on("participant:left", data => {
        removePeer(data.participantId);
    });

    socket.on("room:closed", data => {
        alert(data.message || "Ruang telah ditutup.");
        endCall(false);
    });

    socket.on("disconnect", () => {
        if (currentRoomCode) {
            updateCallStatus("Koneksi terputus.");
        }
    });
}

function sendSignal(targetId, type, payload) {
    if (!socket || !currentRoomCode) return;

    socket.emit("call:signal", {
        roomCode: currentRoomCode,
        targetId,
        type,
        payload
    });
}

async function connectToParticipant(peerId, shouldOffer) {
    let peer = peers.get(peerId);

    if (!peer) {
        const pc = new RTCPeerConnection({
            iceServers: [
                { urls: "stun:stun.l.google.com:19302" }
            ]
        });

        peer = { pc, offerStarted: false };
        peers.set(peerId, peer);

        localStream.getTracks().forEach(track => {
            pc.addTrack(track, localStream);
        });

        pc.onicecandidate = event => {
            if (event.candidate) {
                sendSignal(peerId, "ice-candidate", event.candidate);
            }
        };

        pc.ontrack = event => {
            const stream = event.streams[0];
            if (!stream) return;

            if (
                currentCallMode === "video" &&
                stream.getVideoTracks().length > 0
            ) {
                let grid = document.getElementById("videoGrid");

                if (!grid) {
                    const content = document.querySelector(
                        "#inviteModal .modal-content"
                    );

                    if (content) {
                        grid = document.createElement("div");
                        grid.id = "videoGrid";
                        grid.style.cssText =
                            "display:grid;grid-template-columns:repeat(2,minmax(0,1fr));" +
                            "gap:10px;margin:18px 0";

                        const participantList =
                            document.getElementById("participantList");

                        content.insertBefore(
                            grid,
                            participantList || content.firstChild
                        );
                    }
                }

                let video = document.getElementById("video-" + peerId);

                if (!video && grid) {
                    video = document.createElement("video");
                    video.id = "video-" + peerId;
                    video.autoplay = true;
                    video.playsInline = true;
                    video.style.cssText =
                        "width:100%;background:#111;border-radius:14px;" +
                        "aspect-ratio:16/9;object-fit:cover";

                    grid.appendChild(video);
                }

                if (video) {
                    video.srcObject = stream;
                    video.play().catch(() => {
                        updateCallStatus("Klik halaman jika video belum tampil.");
                    });
                }
            } else if (currentCallMode === "audio") {
                let audio = document.getElementById("audio-" + peerId);

                if (!audio) {
                    audio = document.createElement("audio");
                    audio.id = "audio-" + peerId;
                    audio.autoplay = true;
                    document.body.appendChild(audio);
                }

                audio.srcObject = stream;
                audio.play().catch(() => {
                    updateCallStatus("Klik halaman jika suara belum terdengar.");
                });
            }
        };

        pc.onconnectionstatechange = () => {
            if (pc.connectionState === "failed") {
                updateCallStatus("Koneksi peserta gagal. Periksa jaringan.");
            }
        };
    }

    if (shouldOffer && !peer.offerStarted) {
        peer.offerStarted = true;
        const offer = await peer.pc.createOffer();
        await peer.pc.setLocalDescription(offer);

        sendSignal(peerId, "offer", peer.pc.localDescription);
    }
}
async function handleCallSignal(data) {
    const peerId = data.senderId;
    if (!peerId || !data.type) return;

    if (data.type === "offer") {
        await connectToParticipant(peerId, false);
        const peer = peers.get(peerId);

        await peer.pc.setRemoteDescription(
            new RTCSessionDescription(data.payload)
        );

        const answer = await peer.pc.createAnswer();
        await peer.pc.setLocalDescription(answer);

        sendSignal(peerId, "answer", peer.pc.localDescription);
    }

    if (data.type === "answer") {
        const peer = peers.get(peerId);
        if (!peer) return;

        if (peer.pc.signalingState === "have-local-offer") {
            await peer.pc.setRemoteDescription(
                new RTCSessionDescription(data.payload)
            );
        }
    }

    if (data.type === "ice-candidate") {
        const peer = peers.get(peerId);
        if (!peer) return;

        try {
            await peer.pc.addIceCandidate(
                new RTCIceCandidate(data.payload)
            );
        } catch (error) {
            console.warn("ICE candidate belum siap:", error);
        }
    }
}

function renderCallUI() {
    const modal = document.getElementById("inviteModal");
    const content = modal.querySelector(".modal-content");

    const videoSection = currentCallMode === "video"
        ? `
            <div id="videoGrid"
                 style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));
                 gap:10px;margin:18px 0">
                <div style="position:relative">
                    <video id="localVideo" autoplay muted playsinline
                           style="width:100%;aspect-ratio:16/9;object-fit:cover;
                           background:#111;border-radius:14px"></video>
                    <span style="position:absolute;bottom:8px;left:8px;
                                 color:white;background:#0009;padding:4px 8px;
                                 border-radius:6px;font-size:12px">Kamu</span>
                </div>
            </div>
        `
        : "";

    const cameraButton = currentCallMode === "video"
        ? `
            <button class="action" id="cameraButton"
                    style="margin:0;background:#42536b"
                    onclick="toggleCamera()">Matikan Kamera</button>
        `
        : "";

    content.innerHTML = `
        <button class="close" onclick="endCall()">X</button>

        <div style="text-align:center">
            <h2>Ruang Kaiwa ${currentCallMode === "video" ? "Video" : "Suara"}</h2>
            <p>Bagikan kode ini kepada temanmu</p>

            <div id="activeRoomCode"
                 style="background:#edf3fc;padding:17px;border-radius:13px;
                 font-size:27px;font-weight:800;letter-spacing:5px"></div>

            <button class="action" onclick="copyInvite()">
                Salin Link Undangan
            </button>
        </div>

        ${videoSection}

        <hr style="border:0;border-top:1px solid #e8edf3;margin:22px 0">

        <h3>Peserta Ruang</h3>
        <div id="participantList" style="display:grid;gap:10px"></div>

        <div id="callStatus" class="status" style="display:block">
            Menunggu peserta terhubung...
        </div>

        <div style="display:flex;flex-wrap:wrap;gap:10px;margin-top:20px">
            <button class="action green" style="margin:0"
                    id="muteButton" onclick="toggleMute()">
                Matikan Mikrofon
            </button>

            ${cameraButton}

            <button class="action" style="margin:0;background:#d94350"
                    onclick="endCall()">Akhiri Panggilan</button>
        </div>
    `;

    document.getElementById("activeRoomCode").textContent =
        currentRoomCode;

    if (currentCallMode === "video") {
        const localVideo = document.getElementById("localVideo");

        if (localVideo && localStream) {
            localVideo.srcObject = localStream;
            localVideo.play().catch(() => {});
        }
    }

    renderParticipants();
}
function renderParticipants() {
    const list = document.getElementById("participantList");
    if (!list) return;

    list.innerHTML = "";

    participants.forEach(participant => {
        const item = document.createElement("div");
        item.style.cssText =
            "display:flex;justify-content:space-between;" +
            "background:#f2f5fa;border-radius:12px;padding:13px";

        const name = document.createElement("strong");
        name.textContent = participant.name +
            (participant.id === socket.id ? " (Kamu)" : "");

        const mic = document.createElement("span");
        mic.textContent = participant.muted ? "Mikrofon mati" : "Mikrofon aktif";

        item.append(name, mic);
        list.appendChild(item);
    });
}

function updateCallStatus(message) {
    const status = document.getElementById("callStatus");
    if (status) status.textContent = message;
}

async function createRoom(mode = "audio") {
    localName = document.getElementById("inviteName").value.trim();

    if (!localName) {
        showStatus("inviteStatus", "Masukkan nama kamu terlebih dahulu.");
        return;
    }

    currentCallMode = mode === "video" ? "video" : "audio";

    const permissionText = currentCallMode === "video"
        ? "kamera dan mikrofon"
        : "mikrofon";

    showStatus("inviteStatus", "Meminta izin " + permissionText + " dan membuat ruang...");

    try {
        await prepareConnection(currentCallMode);

        socket.emit("room:create", {
            name: localName,
            mode: currentCallMode
        }, result => {
            if (!result?.success) {
                showStatus("inviteStatus", result?.message || "Gagal membuat ruang.");
                return;
            }

            currentRoomCode = result.roomCode;
            currentCallMode = result.mode || currentCallMode;
            participants = result.participants || [];
            renderCallUI();
        });
    } catch (error) {
        console.error(error);
        showStatus("inviteStatus", error.message || "Tidak dapat membuat ruang.");
    }
}
async function joinRoom(mode = "audio") {
    localName = document.getElementById("inviteName").value.trim();
    const code = document.getElementById("roomCode").value.trim().toUpperCase();

    if (!localName) {
        showStatus("inviteStatus", "Masukkan nama kamu terlebih dahulu.");
        return;
    }

    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
        showStatus("inviteStatus", "Kode harus terdiri dari 6 karakter.");
        return;
    }

    currentCallMode = mode === "video" ? "video" : "audio";

    showStatus(
        "inviteStatus",
        currentCallMode === "video"
            ? "Meminta izin kamera dan mikrofon..."
            : "Meminta izin mikrofon..."
    );

    try {
        await prepareConnection(currentCallMode);

        socket.emit("room:join", {
            name: localName,
            roomCode: code,
            mode: currentCallMode
        }, result => {
            if (!result?.success) {
                showStatus("inviteStatus", result?.message || "Tidak dapat bergabung.");
                return;
            }

            currentRoomCode = result.roomCode;
            currentCallMode = result.mode || currentCallMode;
            participants = result.participants || [];
            renderCallUI();
        });
    } catch (error) {
        console.error(error);
        showStatus("inviteStatus", error.message || "Tidak dapat bergabung.");
    }
}
async function startRandomSearch(mode = "audio") {
    const name = document.getElementById("randomName").value.trim();

    if (!name) {
        showStatus("randomStatus", "Masukkan nama kamu terlebih dahulu.");
        return;
    }

    localName = name;
    currentCallMode = mode === "video" ? "video" : "audio";

    showStatus(
        "randomStatus",
        currentCallMode === "video"
            ? "Meminta izin kamera dan mikrofon..."
            : "Meminta izin mikrofon dan mencari teman..."
    );

    try {
        await prepareConnection(currentCallMode);

        socket.emit("random:search", {
            name: localName,
            mode: currentCallMode
        }, result => {
            if (!result?.success) {
                showStatus("randomStatus", result?.message || "Gagal mencari teman.");
                return;
            }

            showStatus("randomStatus", "Sedang mencari teman. Mohon tunggu...");
        });
    } catch (error) {
        console.error("Pencarian random gagal:", error);
        showStatus("randomStatus", error.message || "Tidak dapat memulai pencarian.");
    }
}
function toggleMute() {
    if (!localStream) return;

    isMuted = !isMuted;

    localStream.getAudioTracks().forEach(track => {
        track.enabled = !isMuted;
    });

    socket.emit("participant:mute", {
        roomCode: currentRoomCode,
        muted: isMuted
    });

    const button = document.getElementById("muteButton");

    if (button) {
        button.textContent = isMuted ? "Nyalakan Mikrofon" : "Matikan Mikrofon";
    }
}

function toggleCamera() {
    if (!localStream || currentCallMode !== "video") return;

    const videoTracks = localStream.getVideoTracks();
    if (videoTracks.length === 0) return;

    isCameraOn = !isCameraOn;

    videoTracks.forEach(track => {
        track.enabled = isCameraOn;
    });

    const button = document.getElementById("cameraButton");

    if (button) {
        button.textContent = isCameraOn
            ? "Matikan Kamera"
            : "Nyalakan Kamera";
    }

    updateCallStatus(
        isCameraOn ? "Kamera aktif." : "Kamera dimatikan."
    );
}
async function copyInvite() {
    const link = new URL(window.location.href);
    link.searchParams.set("room", currentRoomCode);

    try {
        await navigator.clipboard.writeText(link.href);
        updateCallStatus("Link undangan berhasil disalin!");
    } catch (error) {
        updateCallStatus("Kode undangan: " + currentRoomCode);
    }
}

function removePeer(peerId) {
    const peer = peers.get(peerId);

    if (peer) {
        peer.pc.close();
        peers.delete(peerId);
    }

    document.getElementById("audio-" + peerId)?.remove();
    document.getElementById("video-" + peerId)?.remove();
}

function endCall(notifyServer = true) {
    if (notifyServer && socket && currentRoomCode) {
        socket.emit("room:leave", { roomCode: currentRoomCode });
    }

    peers.forEach(peer => peer.pc.close());
    peers.clear();

    document.querySelectorAll(
        'audio[id^="audio-"], video[id^="video-"]'
    ).forEach(element => element.remove());

    document.getElementById("videoGrid")?.remove();

    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
    }

    if (socket) {
        socket.disconnect();
        socket = null;
    }

    currentRoomCode = null;
    currentCallMode = "audio";
    isCameraOn = true;
    participants = [];
    isMuted = false;
    socketEventsReady = false;

    window.location.href = window.location.pathname;
}

document.addEventListener("DOMContentLoaded", () => {
    const code = new URLSearchParams(window.location.search).get("room");

    if (code) {
        const input = document.getElementById("roomCode");

        if (input) {
            input.value = code.toUpperCase();
            openModal("inviteModal");
        }
    }
});






