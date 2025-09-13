// Simple client-side logic for search, playback, settings, and library

const qs = (sel, ctx = document) => ctx.querySelector(sel)
const qsa = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel))

const state = {
  current: null, // { videoId, title, channelTitle, thumbnail }
  playlist: [],
  index: -1,
}

function toast(msg) {
  console.log("[toast]", msg)
}

async function fetchJSON(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok || data.ok === false) {
    const err = (data && data.error) || res.statusText || "Request failed"
    throw new Error(err)
  }
  return data
}

// Settings
function initSettings() {
  const openBtn = qs("#open-settings-btn")
  const closeBtn = qs("#close-settings-btn")
  const modal = qs("#settings-modal")
  const form = qs("#settings-form")
  const keyInput = qs("#youtube-api-key")
  const status = qs("#api-key-status")

  openBtn?.addEventListener("click", async () => {
    try {
      const data = await fetchJSON("/api/settings")
      status.textContent = data.has_key ? `API key saved: ${data.youtube_api_key_masked}` : "No API key saved yet."
    } catch (e) {
      status.textContent = "Unable to load settings."
    }
    modal?.showModal()
  })

  closeBtn?.addEventListener("click", () => modal?.close())

  form?.addEventListener("submit", async (e) => {
    e.preventDefault()
    const key = keyInput.value.trim()
    if (!key) {
      status.textContent = "Please paste your API key."
      return
    }
    try {
      await fetchJSON("/api/settings", {
        method: "POST",
        body: JSON.stringify({ youtube_api_key: key }),
      })
      status.textContent = "API key saved."
      keyInput.value = ""
      toast("Settings saved.")
      setTimeout(() => modal?.close(), 500)
    } catch (err) {
      status.textContent = `Error: ${err.message}`
    }
  })
}

// Player
function initPlayer() {
  const audio = qs("#audio")
  const playBtn = qs("#play-btn")
  const vol = qs("#volume")
  const saveBtn = qs("#save-btn")
  const nextBtn = qs("#next-btn")
  const prevBtn = qs("#prev-btn")

  const seek = qs("#seek")
  const curTime = qs("#current-time")
  const durTime = qs("#duration")

  if (!audio) return

  if (vol) vol.value = audio.volume

  audio.addEventListener("loadedmetadata", () => {
    if (seek) {
      seek.max = isFinite(audio.duration) ? String(audio.duration) : "0"
    }
    if (durTime) durTime.textContent = formatTime(audio.duration)
  })

  audio.addEventListener("timeupdate", () => {
    if (seek && isFinite(audio.currentTime)) {
      seek.value = String(audio.currentTime)
    }
    if (curTime) curTime.textContent = formatTime(audio.currentTime)
  })

  seek?.addEventListener("input", () => {
    const v = Number.parseFloat(seek.value)
    if (isFinite(v)) {
      audio.currentTime = v
    }
  })

  playBtn?.addEventListener("click", () => {
    if (audio.paused) {
      audio.play().catch(() => toast("Unable to play. Try again."))
      if (playBtn) playBtn.textContent = "Pause"
    } else {
      audio.pause()
      if (playBtn) playBtn.textContent = "Play"
    }
  })

  vol?.addEventListener("input", () => {
    audio.volume = Number.parseFloat(vol.value)
  })

  audio.addEventListener("play", () => playBtn && (playBtn.textContent = "Pause"))
  audio.addEventListener("pause", () => playBtn && (playBtn.textContent = "Play"))

  nextBtn?.addEventListener("click", () => {
    if (!state.playlist.length) return
    const nextIndex = state.index + 1
    if (nextIndex < state.playlist.length) {
      playAt(nextIndex)
    }
  })

  prevBtn?.addEventListener("click", () => {
    if (!state.playlist.length) return
    const prevIndex = state.index - 1
    if (prevIndex >= 0) {
      playAt(prevIndex)
    }
  })

  audio.addEventListener("ended", () => {
    if (!state.playlist.length) return
    const nextIndex = state.index + 1
    if (nextIndex < state.playlist.length) {
      playAt(nextIndex)
    }
  })

  saveBtn?.addEventListener("click", async () => {
    if (!state.current) return
    try {
      await fetchJSON("/api/library", {
        method: "POST",
        body: JSON.stringify(state.current),
      })
      toast("Saved to library.")
    } catch {
      toast("Failed to save.")
    }
  })
}

// Search page
function initSearchPage() {
  const form = qs("#search-form")
  const input = qs("#search-input")
  const grid = qs("#search-results")

  if (!form || !grid) return

  form.addEventListener("submit", async (e) => {
    e.preventDefault()
    const q = input.value.trim()
    if (!q) return

    grid.innerHTML = `<div class="muted">Searching...</div>`
    try {
      const data = await fetchJSON(`/api/search?q=${encodeURIComponent(q)}`)
      const items = data.results || []
      if (!items.length) {
        grid.innerHTML = `<div class="muted">No results found.</div>`
        return
      }
      renderCards(grid, items, { showSave: true })
    } catch (err) {
      grid.innerHTML = `<div class="muted">Error: ${err.message}</div>`
    }
  })
}

// Library page
function initLibraryPage() {
  const container = qs("#library-list")
  if (!container) return

  async function loadLibrary() {
    container.innerHTML = `<div class="muted">Loading...</div>`
    try {
      const data = await fetchJSON("/api/library")
      const items = data.items || []
      if (!items.length) {
        container.innerHTML = `<div class="muted">Your library is empty.</div>`
        return
      }
      renderCards(container, items, { showRemove: true })
    } catch {
      container.innerHTML = `<div class="muted">Failed to load library.</div>`
    }
  }

  loadLibrary()
}

// Card renderer (used by search and library)
function renderCards(container, items, opts = {}) {
  const { showSave = false, showRemove = false } = opts
  container.innerHTML = ""

  items.forEach((it, idx) => {
    const card = document.createElement("div")
    card.className = "card"

    const cover = document.createElement("div")
    cover.className = "cover"
    cover.style.backgroundImage = it.thumbnail ? `url('${it.thumbnail}')` : "none"

    const body = document.createElement("div")
    body.className = "body"

    const title = document.createElement("div")
    title.className = "title"
    title.textContent = it.title || "Unknown"

    const subtitle = document.createElement("div")
    subtitle.className = "subtitle"
    subtitle.textContent = it.channelTitle || ""

    const actions = document.createElement("div")
    actions.className = "actions"

    const play = document.createElement("button")
    play.className = "btn"
    play.textContent = "Play"
    play.addEventListener("click", () => window.playFromList(items, idx))
    actions.appendChild(play)

    if (showSave) {
      const save = document.createElement("button")
      save.className = "btn-outline"
      save.textContent = "Save"
      save.addEventListener("click", async () => {
        try {
          await fetchJSON("/api/library", {
            method: "POST",
            body: JSON.stringify(it),
          })
          toast("Saved to library.")
        } catch {
          toast("Failed to save.")
        }
      })
      actions.appendChild(save)
    }

    if (showRemove) {
      const remove = document.createElement("button")
      remove.className = "btn-outline"
      remove.textContent = "Remove"
      remove.addEventListener("click", async () => {
        try {
          await fetchJSON(`/api/library/${encodeURIComponent(it.videoId)}`, {
            method: "DELETE",
          })
          card.remove()
          toast("Removed from library.")
        } catch {
          toast("Failed to remove.")
        }
      })
      actions.appendChild(remove)
    }

    body.appendChild(title)
    body.appendChild(subtitle)
    body.appendChild(actions)

    card.appendChild(cover)
    card.appendChild(body)
    container.appendChild(card)
  })
}

function formatTime(totalSeconds) {
  const s = Math.max(0, Math.floor(Number(totalSeconds || 0)))
  const m = Math.floor(s / 60)
  const r = (s % 60).toString().padStart(2, "0")
  return `${m}:${r}`
}

async function playAt(index) {
  const audio = qs("#audio")
  const seek = qs("#seek")
  const curTime = qs("#current-time")
  const durTime = qs("#duration")
  if (!audio) return
  if (!state.playlist.length) return
  if (index < 0 || index >= state.playlist.length) return
  state.index = index
  const item = state.playlist[state.index]
  setNowPlaying(item)

  // reset UI before loading
  if (seek) {
    seek.value = "0"
    seek.max = "0"
  }
  if (curTime) curTime.textContent = "0:00"
  if (durTime) durTime.textContent = "0:00"

  const src = `/play?video_id=${encodeURIComponent(item.videoId)}`
  audio.src = src
  try {
    await audio.play()
  } catch {
    toast("Failed to play audio.")
  }
}

function setPlaylist(items, startIndex = 0) {
  state.playlist = Array.isArray(items) ? items.slice() : []
  if (!state.playlist.length) {
    state.index = -1
    return
  }
  playAt(startIndex)
}

window.playFromList = function playFromList(items, index) {
  setPlaylist(items, index)
}

window.playSong = function playSong(item) {
  setPlaylist([item], 0)
}

function setNowPlaying(item) {
  const nowTitle = qs("#now-title")
  const nowChannel = qs("#now-channel")
  const nowThumb = qs("#now-thumb")
  state.current = item
  if (nowTitle) nowTitle.textContent = item?.title || "Unknown"
  if (nowChannel) nowChannel.textContent = item?.channelTitle || ""
  if (nowThumb) nowThumb.style.backgroundImage = item?.thumbnail ? `url('${item.thumbnail}')` : "none"
}

document.addEventListener("DOMContentLoaded", () => {
  initSettings()
  initPlayer()
  const page = document.body.dataset.page
  if (page === "home") initSearchPage()
  if (page === "library") initLibraryPage()
})
