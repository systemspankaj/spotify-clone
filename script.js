const DEFAULT_FOLDER = "songs/p";
const LIKED_FOLDER = "liked";
const FALLBACK_ALBUM_FOLDERS = ["p", "ncs", "cs"];
const LIKED_EMPTY = "No liked songs yet. Tap a heart to add one.";

const HEART_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"></path></svg>`;
const PLAY_SVG = `<svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" aria-hidden="true"><path d="M0 127V1l128 63z"></path></svg>`;

const currentSong = new Audio();
let likedCardDescEl = null;

const state = {
    albums: [],
    playingPlaylist: "",
    songs: [],
    currentFolder: "",
    activeTrack: "",
    openedPlaylist: "",
    favorites: new Set(JSON.parse(localStorage.getItem("favoriteSongs") || "[]")),
    lastVolume: 0.5
};

// Left column shows the opened folder, right column shows the playing playlist.
const dom = {
    playingHeading: document.querySelector(".albumheadingview"),
    openedHeading: document.querySelector(".albumheading"),
    cardContainer: document.querySelector(".cardContainer"),
    playingSongList: document.querySelector(".songListonly ul"),
    openedSongList: document.querySelector(".songList ul"),
    searchInput: document.getElementById("searchInput"),
    homeButton: document.getElementById("homeButton"),
    loginButton: document.getElementById("loginButton"),
    signupButton: document.getElementById("signupButton"),
    playPause: document.getElementById("playpause"),
    previous: document.getElementById("previous"),
    next: document.getElementById("next"),
    seekbar: document.querySelector(".seekbar"),
    circle: document.querySelector(".circle"),
    progress: document.querySelector(".progress"),
    songInfo: document.querySelector(".songinfo"),
    currentTime: document.getElementById("currentTime"),
    durationTime: document.getElementById("durationTime"),
    nowCover: document.getElementById("nowCover"),
    volumeIcon: document.querySelector(".volume>img"),
    volumeInput: document.querySelector(".range input"),
    toast: document.querySelector(".toast"),
    leftColumn: document.getElementById("leftColumn"),
    centerColumn: document.getElementById("centerColumn"),
    rightColumn: document.getElementById("rightColumn"),
    resizerLeft: document.getElementById("resizerLeft"),
    resizerRight: document.getElementById("resizerRight")
};

function secondsToMinutesSeconds(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) {
        return "00:00";
    }

    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = Math.floor(seconds % 60);
    return `${String(minutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}`;
}

function formatClock(mmss) {
    return String(mmss).replace(/^0(\d:)/, "$1");
}

function decodeFilename(filename) {
    try {
        return decodeURIComponent(filename);
    } catch {
        return filename;
    }
}

function displaySongName(filename) {
    return decodeFilename(filename)
        .replace(/\.mp3$/i, "")
        .replace(/[_-]+/g, " ")
        .trim();
}

function buildTrackUrl(folder, track) {
    return `/${folder}/${encodeURIComponent(decodeFilename(track))}`;
}

async function fetchJson(url, fallback = null, options = {}) {
    try {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`Failed to fetch ${url}`);
        }
        return await response.json();
    } catch (error) {
        if (!options.silent) {
            console.warn(error.message);
        }
        return fallback;
    }
}

async function fetchDirectoryLinks(url) {
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Unable to read directory ${url}`);
    }

    const html = await response.text();
    const container = document.createElement("div");
    container.innerHTML = html;
    return Array.from(container.querySelectorAll("a"));
}

async function loadAlbumFolders() {
    const manifest = await fetchJson("/songs/library.json");
    if (Array.isArray(manifest?.albums)) {
        return manifest.albums;
    }
    if (Array.isArray(manifest)) {
        return manifest;
    }

    try {
        const links = await fetchDirectoryLinks("/songs/");
        const folders = links
            .map(link => link.href.split("/").filter(Boolean).pop())
            .filter(folder => folder && !folder.includes("."))
            .filter((folder, index, all) => all.indexOf(folder) === index);

        return folders.length ? folders : FALLBACK_ALBUM_FOLDERS;
    } catch (error) {
        console.warn(error.message);
        return FALLBACK_ALBUM_FOLDERS;
    }
}

async function loadSongs(folder) {
    const manifest = await fetchJson(`/${folder}/songs.json`, null, { silent: true });
    if (Array.isArray(manifest?.songs)) {
        return manifest.songs;
    }
    if (Array.isArray(manifest)) {
        return manifest;
    }

    try {
        const links = await fetchDirectoryLinks(`/${folder}/`);
        return links
            .map(link => link.href.split(`/${folder}/`)[1])
            .filter(Boolean)
            .filter(song => song.toLowerCase().endsWith(".mp3"))
            .map(song => song.split("?")[0])
            .filter((song, index, all) => all.indexOf(song) === index);
    } catch (error) {
        console.warn(error.message);
        showToast("Could not load songs for this playlist.");
        return [];
    }
}

function saveFavorites() {
    localStorage.setItem("favoriteSongs", JSON.stringify(Array.from(state.favorites)));
}

function favoriteKey(folder, track) {
    return `${folder}/${track}`;
}

function getLikedEntries() {
    return Array.from(state.favorites).map(key => {
        const splitIndex = key.lastIndexOf("/");
        return { folder: key.slice(0, splitIndex), track: key.slice(splitIndex + 1) };
    });
}

async function getPlaylistEntries(playlistId) {
    if (playlistId === LIKED_FOLDER) {
        return { entries: getLikedEntries(), title: "Liked Songs" };
    }

    const songs = await loadSongs(playlistId);
    const album = state.albums.find(item => item.folder === playlistId);
    return {
        entries: songs.map(track => ({ folder: playlistId, track })),
        title: album ? album.title : playlistId
    };
}

function showToast(message) {
    if (!dom.toast) {
        alert(message);
        return;
    }

    dom.toast.textContent = message;
    dom.toast.classList.add("show");
    window.clearTimeout(showToast.timeoutId);
    showToast.timeoutId = window.setTimeout(() => dom.toast.classList.remove("show"), 2500);
}

function renderSongList(listElement, entries, playlistId, title, emptyMessage) {
    listElement.innerHTML = "";

    if (!entries.length) {
        const emptyItem = document.createElement("li");
        emptyItem.className = "empty-state";
        emptyItem.textContent = emptyMessage;
        listElement.appendChild(emptyItem);
        return;
    }

    const fragment = document.createDocumentFragment();

    entries.forEach(entry => {
        const label = displaySongName(entry.track);
        const item = document.createElement("li");
        item.dataset.track = entry.track;
        item.dataset.folder = entry.folder;
        item.dataset.label = label.toLowerCase();

        const playNow = document.createElement("button");
        playNow.className = "playnow";
        playNow.type = "button";
        playNow.setAttribute("aria-label", `Play ${label}`);

        const playIcon = document.createElement("img");
        playIcon.src = "img/list_play.svg";
        playIcon.alt = "";
        playNow.appendChild(playIcon);

        const info = document.createElement("div");
        info.className = "info";
        const songTitle = document.createElement("div");
        songTitle.textContent = label;
        info.appendChild(songTitle);

        const heart = document.createElement("button");
        heart.className = "heart";
        heart.type = "button";
        heart.innerHTML = HEART_SVG;
        heart.setAttribute("aria-label", `Like ${label}`);
        if (state.favorites.has(favoriteKey(entry.folder, entry.track))) {
            heart.classList.add("is-favorite");
        }

        playNow.addEventListener("click", event => {
            event.stopPropagation();
            activateSong(entry, entries, playlistId, title);
        });

        item.addEventListener("click", () => activateSong(entry, entries, playlistId, title));

        heart.addEventListener("click", event => {
            event.stopPropagation();
            toggleFavorite(entry);
        });

        item.append(playNow, info, heart);
        fragment.appendChild(item);
    });

    listElement.appendChild(fragment);
    updateActiveSongStyles();
    applySearchFilter();
}

function activateSong(entry, entries, playlistId, title) {
    if (state.playingPlaylist !== playlistId) {
        state.playingPlaylist = playlistId;
        state.songs = entries;
        dom.playingHeading.textContent = `${title} || Playing Now`;
        renderSongList(dom.playingSongList, entries, playlistId, title, "This playlist has no songs.");
    }

    playMusic(entry.track, false, entry.folder);
}

function updateActiveSongStyles() {
    document.querySelectorAll(".songList li, .songListonly li").forEach(item => {
        const isActive = item.dataset.track === state.activeTrack && item.dataset.folder === state.currentFolder;
        item.classList.toggle("active-song", isActive);
    });
}

function toggleFavorite(entry) {
    const key = favoriteKey(entry.folder, entry.track);
    if (state.favorites.has(key)) {
        state.favorites.delete(key);
    } else {
        state.favorites.add(key);
    }

    saveFavorites();
    updateHeartButtons();
    updateLikedCard();

    if (state.openedPlaylist === LIKED_FOLDER) {
        openPlaylist(LIKED_FOLDER);
    }

    if (state.playingPlaylist === LIKED_FOLDER) {
        const entries = getLikedEntries();
        state.songs = entries;
        renderSongList(dom.playingSongList, entries, LIKED_FOLDER, "Liked Songs", LIKED_EMPTY);
    }
}

function updateHeartButtons() {
    document.querySelectorAll("li[data-track]").forEach(item => {
        const heart = item.querySelector(".heart");
        if (!heart) {
            return;
        }
        heart.classList.toggle("is-favorite", state.favorites.has(favoriteKey(item.dataset.folder, item.dataset.track)));
    });
}

function playMusic(track, pause = false, folder = state.currentFolder) {
    if (!track) {
        showToast("No song is available to play.");
        return;
    }

    state.currentFolder = folder;
    state.activeTrack = track;
    currentSong.src = buildTrackUrl(folder, track);
    dom.songInfo.textContent = displaySongName(track);
    if (dom.nowCover) {
        if (folder && folder.startsWith("songs/")) {
            dom.nowCover.src = `/${folder}/cover.jpeg`;
            dom.nowCover.onerror = () => {
                dom.nowCover.src = "img/music.svg";
            };
        } else {
            dom.nowCover.src = "img/music.svg";
        }
    }
    updateActiveSongStyles();

    if (pause) {
        dom.playPause.src = "img/play.svg";
        return;
    }

    currentSong.play()
        .then(() => {
            dom.playPause.src = "img/pause.svg";
        })
        .catch(() => {
            dom.playPause.src = "img/play.svg";
            showToast("Playback needs a click before the browser will start audio.");
        });
}

async function openPlaylist(playlistId) {
    const { entries, title } = await getPlaylistEntries(playlistId);
    state.openedPlaylist = playlistId;
    dom.openedHeading.textContent = title;
    const emptyMessage = playlistId === LIKED_FOLDER ? LIKED_EMPTY : "No songs found in this playlist.";
    renderSongList(dom.openedSongList, entries, playlistId, title, emptyMessage);
}

async function playPlaylist(playlistId, { autoplay = true, alsoOpen = false } = {}) {
    const { entries, title } = await getPlaylistEntries(playlistId);
    const emptyMessage = playlistId === LIKED_FOLDER ? LIKED_EMPTY : "This playlist has no songs.";

    state.playingPlaylist = playlistId;
    state.songs = entries;
    dom.playingHeading.textContent = `${title} || Playing Now`;
    renderSongList(dom.playingSongList, entries, playlistId, title, emptyMessage);

    if (alsoOpen) {
        state.openedPlaylist = playlistId;
        dom.openedHeading.textContent = title;
        renderSongList(dom.openedSongList, entries, playlistId, title, emptyMessage);
    }

    if (entries.length) {
        playMusic(entries[0].track, !autoplay, entries[0].folder);
    }
}

function createAlbumCard(album) {
    const card = document.createElement("div");
    card.className = "card";
    card.dataset.folder = album.folder;
    card.dataset.label = `${album.title} ${album.description}`.toLowerCase();

    const play = document.createElement("button");
    play.className = "play";
    play.type = "button";
    play.setAttribute("aria-label", `Play ${album.title}`);
    play.innerHTML = PLAY_SVG;

    const image = document.createElement("img");
    image.className = "cardimg";
    image.src = `/${album.folder}/cover.jpeg`;
    image.alt = `${album.title} cover`;

    const title = document.createElement("h2");
    title.textContent = album.title;

    const description = document.createElement("p");
    description.textContent = album.description;

    card.append(play, image, title, description);

    card.addEventListener("click", () => openPlaylist(album.folder));
    play.addEventListener("click", event => {
        event.stopPropagation();
        playPlaylist(album.folder, { autoplay: true, alsoOpen: true });
    });

    return card;
}

function updateLikedCard() {
    if (!likedCardDescEl) {
        return;
    }
    const count = state.favorites.size;
    likedCardDescEl.textContent = count === 1 ? "1 liked song" : `${count} liked songs`;
}

function createLikedCard() {
    const card = document.createElement("div");
    card.className = "card card--liked";
    card.dataset.folder = LIKED_FOLDER;
    card.dataset.label = "liked songs favorites";

    const play = document.createElement("button");
    play.className = "play";
    play.type = "button";
    play.setAttribute("aria-label", "Play liked songs");
    play.innerHTML = PLAY_SVG;

    const cover = document.createElement("div");
    cover.className = "liked-cover";
    cover.innerHTML = HEART_SVG;

    const title = document.createElement("h2");
    title.textContent = "Liked Songs";

    const description = document.createElement("p");
    likedCardDescEl = description;
    updateLikedCard();

    card.append(play, cover, title, description);

    card.addEventListener("click", () => openPlaylist(LIKED_FOLDER));
    play.addEventListener("click", event => {
        event.stopPropagation();
        playPlaylist(LIKED_FOLDER, { autoplay: true, alsoOpen: true });
    });

    return card;
}

async function displayAlbums() {
    const folders = await loadAlbumFolders();
    dom.cardContainer.innerHTML = "";

    const albumRequests = folders.map(async folderName => {
        const folder = `songs/${folderName}`;
        const info = await fetchJson(`/${folder}/info.json`, {
            title: folderName,
            description: "Local playlist"
        });

        return {
            folder,
            title: info.title || folderName,
            description: info.description || "Local playlist"
        };
    });

    state.albums = await Promise.all(albumRequests);

    const fragment = document.createDocumentFragment();
    fragment.appendChild(createLikedCard());
    state.albums.forEach(album => fragment.appendChild(createAlbumCard(album)));
    dom.cardContainer.appendChild(fragment);
    applySearchFilter();
}

function updateSeek(percent) {
    if (!Number.isFinite(currentSong.duration)) {
        return;
    }

    const clampedPercent = Math.max(0, Math.min(100, percent));
    dom.circle.style.left = `${clampedPercent}%`;
    dom.progress.style.width = `${clampedPercent}%`;
    currentSong.currentTime = (clampedPercent / 100) * currentSong.duration;
}

function findActiveIndex() {
    return state.songs.findIndex(entry => entry.folder === state.currentFolder && entry.track === state.activeTrack);
}

function playNextSong() {
    if (!state.songs.length) {
        return;
    }

    const index = findActiveIndex();
    const nextEntry = index >= 0 && index + 1 < state.songs.length ? state.songs[index + 1] : state.songs[0];
    playMusic(nextEntry.track, false, nextEntry.folder);
}

function playPreviousSong() {
    if (!state.songs.length) {
        return;
    }

    const index = findActiveIndex();
    if (index > 0) {
        const previousEntry = state.songs[index - 1];
        playMusic(previousEntry.track, false, previousEntry.folder);
    }
}

function applySearchFilter() {
    const query = dom.searchInput?.value.trim().toLowerCase() || "";

    document.querySelectorAll(".card, .songList li, .songListonly li").forEach(item => {
        if (item.classList.contains("empty-state")) {
            return;
        }

        const label = item.dataset.label || "";
        item.classList.toggle("hidden", query.length > 0 && !label.includes(query));
    });
}

function setupColumnResizers() {
    const body = document.querySelector(".app-body");
    if (!body || !dom.resizerLeft || !dom.resizerRight) {
        return;
    }

    const desktopQuery = window.matchMedia("(min-width: 1101px)");
    const minLeft = 180;
    const minCenter = 280;
    const minRight = 180;

    function clearColumnSizes() {
        [dom.leftColumn, dom.centerColumn, dom.rightColumn].forEach(column => {
            if (column) {
                column.style.flex = "";
            }
        });
    }

    function startResize(side, event) {
        if (!desktopQuery.matches) {
            return;
        }

        event.preventDefault();
        const startX = event.clientX;
        const startLeft = dom.leftColumn.getBoundingClientRect().width;
        const startCenter = dom.centerColumn.getBoundingClientRect().width;
        const startRight = dom.rightColumn.getBoundingClientRect().width;
        const total = startLeft + startCenter + startRight;

        document.body.classList.add("is-resizing");

        function onMove(moveEvent) {
            const delta = moveEvent.clientX - startX;

            if (side === "left") {
                let nextLeft = Math.max(minLeft, Math.min(startLeft + delta, total - minCenter - minRight));
                let nextCenter = total - nextLeft - startRight;
                if (nextCenter < minCenter) {
                    nextCenter = minCenter;
                    nextLeft = total - nextCenter - startRight;
                }
                dom.leftColumn.style.flex = `0 0 ${nextLeft}px`;
                dom.centerColumn.style.flex = `1 1 ${nextCenter}px`;
                dom.rightColumn.style.flex = `0 0 ${startRight}px`;
            } else {
                let nextRight = Math.max(minRight, Math.min(startRight - delta, total - minCenter - minLeft));
                let nextCenter = total - startLeft - nextRight;
                if (nextCenter < minCenter) {
                    nextCenter = minCenter;
                    nextRight = total - startLeft - nextCenter;
                }
                dom.leftColumn.style.flex = `0 0 ${startLeft}px`;
                dom.centerColumn.style.flex = `1 1 ${nextCenter}px`;
                dom.rightColumn.style.flex = `0 0 ${nextRight}px`;
            }
        }

        function onUp() {
            document.body.classList.remove("is-resizing");
            document.removeEventListener("mousemove", onMove);
            document.removeEventListener("mouseup", onUp);
        }

        document.addEventListener("mousemove", onMove);
        document.addEventListener("mouseup", onUp);
    }

    function handleBreakpointChange(event) {
        if (!event.matches) {
            clearColumnSizes();
            document.body.classList.remove("is-resizing");
        }
    }

    dom.resizerLeft.addEventListener("mousedown", event => startResize("left", event));
    dom.resizerRight.addEventListener("mousedown", event => startResize("right", event));
    desktopQuery.addEventListener("change", handleBreakpointChange);
    if (!desktopQuery.matches) {
        clearColumnSizes();
    }
}

function setupControls() {
    dom.playPause.addEventListener("click", () => {
        if (!currentSong.src) {
            if (state.songs.length) {
                playMusic(state.songs[0].track, false, state.songs[0].folder);
            }
            return;
        }

        if (currentSong.paused) {
            currentSong.play()
                .then(() => {
                    dom.playPause.src = "img/pause.svg";
                })
                .catch(() => showToast("Playback needs a click before the browser will start audio."));
        } else {
            currentSong.pause();
            dom.playPause.src = "img/play.svg";
        }
    });

    dom.previous.addEventListener("click", playPreviousSong);
    dom.next.addEventListener("click", playNextSong);
    currentSong.addEventListener("ended", playNextSong);

    currentSong.addEventListener("timeupdate", () => {
        const current = secondsToMinutesSeconds(currentSong.currentTime);
        const duration = secondsToMinutesSeconds(currentSong.duration);
        if (dom.currentTime) {
            dom.currentTime.textContent = formatClock(current);
        }
        if (dom.durationTime) {
            dom.durationTime.textContent = formatClock(duration);
        }
        const progressPercent = Number.isFinite(currentSong.duration) ? (currentSong.currentTime / currentSong.duration) * 100 : 0;
        dom.progress.style.width = `${progressPercent}%`;
        dom.circle.style.left = `${progressPercent}%`;
    });

    dom.seekbar.addEventListener("click", event => {
        const percent = (event.offsetX / dom.seekbar.clientWidth) * 100;
        updateSeek(percent);
    });

    let isDragging = false;
    dom.circle.addEventListener("mousedown", () => {
        isDragging = true;
    });

    document.addEventListener("mousemove", event => {
        if (!isDragging) {
            return;
        }

        const rect = dom.seekbar.getBoundingClientRect();
        const offsetX = Math.max(0, Math.min(event.clientX - rect.left, rect.width));
        updateSeek((offsetX / rect.width) * 100);
    });

    document.addEventListener("mouseup", () => {
        isDragging = false;
    });

    dom.volumeInput.addEventListener("input", event => {
        const volume = Number(event.target.value) / 100;
        currentSong.volume = volume;
        if (volume > 0) {
            state.lastVolume = volume;
        }
        dom.volumeIcon.src = volume === 0 ? "img/mute.svg" : "img/volume.svg";
    });

    dom.volumeIcon.addEventListener("click", () => {
        if (currentSong.volume > 0) {
            state.lastVolume = currentSong.volume;
            currentSong.volume = 0;
            dom.volumeInput.value = 0;
            dom.volumeIcon.src = "img/mute.svg";
        } else {
            currentSong.volume = state.lastVolume || 0.5;
            dom.volumeInput.value = Math.round(currentSong.volume * 100);
            dom.volumeIcon.src = "img/volume.svg";
        }
    });

    dom.searchInput.addEventListener("input", applySearchFilter);
    dom.homeButton.addEventListener("click", () => {
        dom.searchInput.value = "";
        applySearchFilter();
        openPlaylist(DEFAULT_FOLDER);
    });

    dom.loginButton.addEventListener("click", () => showToast("Login is a demo action in this clone."));
    dom.signupButton.addEventListener("click", () => showToast("Signup is a demo action in this clone."));
}

async function main() {
    currentSong.volume = state.lastVolume;
    dom.volumeInput.value = state.lastVolume * 100;

    setupControls();
    setupColumnResizers();
    await displayAlbums();
    await playPlaylist(DEFAULT_FOLDER, { autoplay: false, alsoOpen: true });
}

main();
