// ===== ELEMENTS =====
const audio = document.getElementById("audio");
const songList = document.getElementById("songList");
const playlistsEl = document.getElementById("playlists");

const fileInput = document.getElementById("fileInput");
const coverInput = document.getElementById("coverInput");
const songTitleInput = document.getElementById("songTitleInput");
const songArtistInput = document.getElementById("songArtistInput");

const titleEl = document.getElementById("title");
const artistEl = document.getElementById("artist");
const coverEl = document.getElementById("cover");

const playBtn = document.getElementById("play");
const prevBtn = document.getElementById("prev");
const nextBtn = document.getElementById("next");
const likeBtn = document.getElementById("like");

const playlistName = document.getElementById("playlistName");
const playlistCoverInput = document.getElementById("playlistCoverInput");

// ===== DATA (LocalStorage سبک) =====
let playlists = JSON.parse(localStorage.getItem("playlists")) || [];
let songsMeta = JSON.parse(localStorage.getItem("songsMeta")) || []; // فقط متادیتا (id, title, artist, liked)

let playQueue = [];
let queueIndex = 0;
let pendingSong = null;
let isShuffle = false;
let isRepeat = false;

// ===== INDEXED DB (برای فایل‌ها) =====
let db = null;

function openDB(){
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("MusicPlayerDB", 1);
    req.onupgradeneeded = e => {
      db = e.target.result;
      if(!db.objectStoreNames.contains("songs")){
        db.createObjectStore("songs", { keyPath: "id" }); // {id, src, cover}
      }
    };
    req.onsuccess = e => { db = e.target.result; resolve(db); };
    req.onerror = () => reject("DB error");
  });
}

function dbPut(songFile){
  return new Promise((res, rej) => {
    const tx = db.transaction("songs", "readwrite");
    tx.objectStore("songs").put(songFile);
    tx.oncomplete = () => res();
    tx.onerror = () => rej();
  });
}

function dbGet(id){
  return new Promise((res, rej) => {
    const tx = db.transaction("songs", "readonly");
    const req = tx.objectStore("songs").get(id);
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej();
  });
}

// ===== HELPERS =====
function saveMeta(){
  localStorage.setItem("songsMeta", JSON.stringify(songsMeta));
  localStorage.setItem("playlists", JSON.stringify(playlists));
}

function fileToBase64(file){
  return new Promise(res=>{
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.readAsDataURL(file);
  });
}

// ===== LOAD SONG =====
async function loadSong(i){
  const meta = playQueue[i];
  if(!meta) return;

  queueIndex = i;
  const file = await dbGet(meta.id);
  if(!file){
    alert("فایل آهنگ پیدا نشد 😅");
    return;
  }

  audio.src = file.src;
  titleEl.textContent = meta.title;
  artistEl.textContent = meta.artist;
  coverEl.src = file.cover || "default-cover.jpg";
  likeBtn.style.color = meta.liked ? "#ff0" : "#6ecbff";
  audio.play();
  playBtn.textContent = "⏸";
}

// ===== RENDER SONGS =====
function renderSongs(){
  songList.innerHTML = "";
  songsMeta.forEach((s,i)=>{
    const li = document.createElement("li");
    li.innerHTML = `
      <span>${s.title} - ${s.artist}</span>
      <div>
        <button class="add">➕</button>
        <button class="del">❌</button>
      </div>
    `;

    li.querySelector("span").onclick = ()=>{
      playQueue = songsMeta;
      loadSong(i);
    };

    li.querySelector(".del").onclick = (e)=>{
      e.stopPropagation();
      if(confirm("آیا حذف شود؟")){
        songsMeta = songsMeta.filter(x=>x.id!==s.id);
        playlists.forEach(p=>p.songs = p.songs.filter(id=>id!==s.id));
        saveMeta();
        renderSongs(); renderPlaylists();
      }
    };

    li.querySelector(".add").onclick = (e)=>{
      e.stopPropagation();
      pendingSong = s;
      openModal();
    };

    songList.appendChild(li);
  });
}

// ===== ADD SONG =====
document.getElementById("addFileSong").onclick = async ()=>{
  if(!fileInput.files.length){
    alert("لطفاً آهنگ را انتخاب کن 🎵");
    return;
  }

  const file = fileInput.files[0];
  const src = await fileToBase64(file);
  const cover = coverInput.files[0] ? await fileToBase64(coverInput.files[0]) : "default-cover.jpg";

  const id = Date.now();

  // ذخیره فایل واقعی در IndexedDB
  await dbPut({ id, src, cover });

  // ذخیره متادیتا در LocalStorage
  songsMeta.push({
    id,
    title: songTitleInput.value.trim() || file.name.replace(/\.[^/.]+$/, ""),
    artist: songArtistInput.value.trim() || "نامعلوم",
    liked: false
  });

  saveMeta();
  renderSongs();

  fileInput.value=""; coverInput.value=""; songTitleInput.value=""; songArtistInput.value="";
};

// ===== PLAYLISTS =====
function renderPlaylists(){
  playlistsEl.innerHTML = "";

  const fav = document.createElement("div");
  fav.className = "playlist";
  fav.textContent = "❤️ آهنگ‌های مورد علاقه ▶";
  fav.onclick = ()=>{
    playQueue = songsMeta.filter(s=>s.liked);
    if(playQueue.length) loadSong(0);
  };
  playlistsEl.appendChild(fav);

  playlists.forEach(pl=>{
    const div = document.createElement("div");
    div.className="playlist";
    div.innerHTML = `
      <img src="${pl.cover || "default-cover.jpg"}">
      <h4>${pl.name}
        <button class="play">▶</button>
        <button class="del">❌</button>
      </h4>
    `;

    div.querySelector(".play").onclick = e=>{
      e.stopPropagation();
      playQueue = pl.songs.map(id=>songsMeta.find(s=>s.id===id)).filter(Boolean);
      if(playQueue.length) loadSong(0);
      else alert("پلی‌لیست خالیه 😅");
    };

    div.querySelector(".del").onclick = ()=>{
      playlists = playlists.filter(x=>x.id!==pl.id);
      saveMeta(); renderPlaylists();
    };

    playlistsEl.appendChild(div);
  });
}

// ===== ADD PLAYLIST =====
document.getElementById("addPlaylist").onclick = async ()=>{
  const name = playlistName.value.trim();
  if(!name) return alert("نام پلی‌لیست وارد نشده");

  const cover = playlistCoverInput.files[0]
    ? await fileToBase64(playlistCoverInput.files[0])
    : "default-cover.jpg";

  playlists.push({ id: Date.now(), name, cover, songs: [] });
  saveMeta(); renderPlaylists();
  playlistName.value=""; playlistCoverInput.value="";
};

// ===== MODAL =====
const modal = document.createElement("div");
modal.className="modal";
modal.innerHTML = `
  <div class="modal-box glass">
    <h4>افزودن به پلی‌لیست</h4>
    <div id="playlistChoices"></div>
    <button onclick="closeModal()">بستن</button>
  </div>
`;
document.body.appendChild(modal);

function openModal(){
  modal.style.display="flex";
  const choices = modal.querySelector("#playlistChoices");
  choices.innerHTML="";
  playlists.forEach(pl=>{
    const btn=document.createElement("button");
    btn.textContent=pl.name;
    btn.onclick=()=>{
      if(!pl.songs.includes(pendingSong.id)){
        pl.songs.push(pendingSong.id);
        saveMeta();
      }
      closeModal();
    };
    choices.appendChild(btn);
  });
}
function closeModal(){ modal.style.display="none"; pendingSong=null; }

// ===== CONTROLS =====
playBtn.onclick = ()=> audio.paused ? (audio.play(), playBtn.textContent="⏸") : (audio.pause(), playBtn.textContent="▶");
nextBtn.onclick = ()=> queueIndex < playQueue.length-1 && loadSong(queueIndex+1);
prevBtn.onclick = ()=> queueIndex > 0 && loadSong(queueIndex-1);
likeBtn.onclick = ()=>{
  const s = playQueue[queueIndex];
  if(!s) return;
  s.liked = !s.liked;
  likeBtn.style.color = s.liked ? "#ff0" : "#6ecbff";
  saveMeta();
};
document.getElementById("shuffle").onclick = ()=> isShuffle=!isShuffle;
document.getElementById("repeat").onclick = ()=> isRepeat=!isRepeat;

// ===== INIT =====
openDB().then(()=>{
  renderSongs();
  renderPlaylists();
});
