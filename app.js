// JavaScript = what the page does
const API_KEY = "PASTE_YOUR_KEY_HERE";   // <-- change only this line
const ENABLE_PHOTOS = true;              // <-- set false to skip Google Place Photos quota

let map, markers = [], cafes = [], selectedId = null, pickedId = null, showingSaved = false;
const photoCache = new Map();            // caches photo URLs per cafe ID to save API calls
const $ = (id) => document.getElementById(id);
const say = (text) => {
  $("status").textContent = text;
  $("status").classList.toggle("busy", text.endsWith("…"));
};

const BUDGET_LABEL = {
  INEXPENSIVE: "₹ Low",
  MODERATE: "₹₹ Medium",
  EXPENSIVE: "₹₹₹ High",
  VERY_EXPENSIVE: "₹₹₹₹ Premium",
};

const BUDGET_SHORT = {
  INEXPENSIVE: "₹",
  MODERATE: "₹₹",
  EXPENSIVE: "₹₹₹",
  VERY_EXPENSIVE: "₹₹₹₹",
};

// Favourites: saved by cafe ID in this browser
let favourites = [];
try { favourites = JSON.parse(localStorage.getItem("favCafes")) || []; } catch (e) {}

// Study tags: { cafeId: ["Quiet", ...] } saved in this browser
const TAGS = ["Good Wi-Fi", "Plug points", "Quiet", "Pocket friendly"];
let tags = {};
try { tags = JSON.parse(localStorage.getItem("studyTags")) || {}; } catch (e) {}

let userLocation = null;                 // set when you allow location

// Distance in metres between you and a cafe (the "haversine" formula)
function distanceTo(cafe) {
  if (!userLocation || !cafe.location) return null;
  const rad = (deg) => (deg * Math.PI) / 180;
  const lat = cafe.location.lat(), lng = cafe.location.lng();
  const a = Math.sin(rad(lat - userLocation.lat) / 2) ** 2 +
    Math.cos(rad(userLocation.lat)) * Math.cos(rad(lat)) *
    Math.sin(rad(lng - userLocation.lng) / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(a));   // 6371000 = Earth's radius in metres
}

const formatDistance = (m) => m < 1000 ? `${Math.round(m)} m away` : `${(m / 1000).toFixed(1)} km away`;

// Study score = how many study tags you gave this cafe
const studyScore = (cafe) => (tags[cafe.id] || []).length;

function updateFavCount() {
  $("favCount").textContent = favourites.length;
}

function updateFilterStyles() {
  $("minRating").classList.toggle("is-active", Number($("minRating").value) > 0);
  $("budget").classList.toggle("is-active", Boolean($("budget").value));
  $("study").classList.toggle("is-active", Boolean($("study").value));
}

function toggleTag(id, tag, button) {
  const mine = tags[id] || [];
  tags[id] = mine.includes(tag) ? mine.filter((t) => t !== tag) : [...mine, tag];
  button.classList.toggle("on");
  const label = document.querySelector(`[data-score="${id}"]`);
  if (label) label.textContent = `Study score ${tags[id].length}/4`;
  try { localStorage.setItem("studyTags", JSON.stringify(tags)); } catch (e) {}
  if (selectedId === id) {
    const current = cafes.find((c) => c.id === id);
    if (current) showPopup(current);
  }
  if ($("study").value || $("sort").value === "study") showCafes();
}

function getCafePhoto(cafe) {
  if (!ENABLE_PHOTOS || !cafe) return { url: "", credit: "" };
  if (photoCache.has(cafe.id)) return photoCache.get(cafe.id);

  let url = "";
  let credit = "";
  if (Array.isArray(cafe.photos) && cafe.photos.length > 0) {
    try {
      url = cafe.photos[0].getURI({ maxWidth: 480, maxHeight: 300 });
      const author = cafe.photos[0].authorAttributions && cafe.photos[0].authorAttributions[0];
      if (author && author.displayName) credit = author.displayName;
    } catch (e) {
      url = "";
    }
  }

  const result = { url, credit };
  if (url) photoCache.set(cafe.id, result);
  return result;
}

function createPhotoBox(cafe, className) {
  const box = document.createElement("div");
  box.className = className;
  const { url, credit } = getCafePhoto(cafe);

  const showFallback = () => {
    box.replaceChildren();
    const fb = document.createElement("div");
    fb.className = "card-photo-fallback";
    fb.innerHTML = className === "card-photo" ? "☕<span>Cafe</span>" : "☕";
    box.append(fb);
  };

  if (url) {
    const img = document.createElement("img");
    img.src = url;
    img.alt = cafe.displayName || "Cafe photo";
    img.loading = "lazy";
    img.referrerPolicy = "strict-origin-when-cross-origin";
    img.onerror = () => { console.warn("BrewFinder photo failed to load for:", cafe.displayName, url); showFallback(); };
    box.append(img);

    if (className === "card-photo" && credit) {
      const cap = document.createElement("span");
      cap.className = "photo-credit";
      cap.textContent = `Photo: ${credit}`;
      box.append(cap);
    }
  } else {
    showFallback();
  }
  return box;
}

function showPopup(cafe) {
  if (!cafe) return $("mapPopup").classList.add("hidden");
  const popupPhotoWrap = $("popupPhoto");
  const { url } = getCafePhoto(cafe);
  popupPhotoWrap.replaceChildren();
  if (url) {
    const img = document.createElement("img");
    img.src = url;
    img.alt = cafe.displayName || "Cafe";
    img.referrerPolicy = "strict-origin-when-cross-origin";
    img.onerror = () => { console.warn("BrewFinder popup photo failed to load for:", cafe.displayName, url); popupPhotoWrap.textContent = "☕"; };
    popupPhotoWrap.append(img);
  } else {
    popupPhotoWrap.textContent = "☕";
  }

  $("popupTitle").textContent = cafe.displayName || "Cafe";
  const rating = cafe.rating ? `★ ${cafe.rating} (${cafe.userRatingCount || 0})` : "No rating yet";
  const budget = BUDGET_LABEL[cafe.priceLevel] ? ` · ${BUDGET_LABEL[cafe.priceLevel]}` : "";
  const addr = cafe.formattedAddress ? ` · ${cafe.formattedAddress}` : "";
  $("popupMeta").textContent = `${rating}${budget}${addr}`;

  const tagBox = $("popupTags");
  tagBox.replaceChildren();
  for (const tag of (tags[cafe.id] || [])) {
    const chip = document.createElement("span");
    chip.className = "tag on";
    chip.textContent = tag;
    tagBox.append(chip);
  }

  const loc = cafe.location;
  const lat = typeof loc?.lat === "function" ? loc.lat() : loc?.lat;
  const lng = typeof loc?.lng === "function" ? loc.lng() : loc?.lng;
  $("popupDirections").href = Number.isFinite(lat) && Number.isFinite(lng)
    ? `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`
    : (cafe.googleMapsURI || "#");

  $("mapPopup").classList.remove("hidden");
}

function focusCafe(cafe, scrollCard = false) {
  selectedId = cafe.id;
  if (map && cafe.location) {
    map.panTo(cafe.location);
    map.setZoom(16);
  }
  document.querySelectorAll("#list li.cafe").forEach((el) => {
    el.classList.toggle("selected", el.dataset.id === cafe.id);
  });
  document.querySelectorAll(".pin").forEach((pin) => {
    pin.classList.toggle("is-selected", pin.dataset.id === cafe.id);
  });
  if (scrollCard) {
    const card = [...document.querySelectorAll("#list li.cafe")].find((el) => el.dataset.id === cafe.id);
    if (card) card.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  showPopup(cafe);
}

// Surprise me: roulette-highlight through cards, then land on a random cafe
function surprise() {
  const cards = [...$("list").querySelectorAll("li.cafe")];
  if (!cards.length) return say("Search for cafes first.");
  const winner = Math.floor(Math.random() * cards.length);
  let step = 0;
  const last = cards.length + winner;
  $("surprise").disabled = true;
  pickedId = null;

  const timer = setInterval(() => {
    cards.forEach((c) => c.classList.remove("pick"));
    const card = cards[step % cards.length];
    card.classList.add("pick");
    card.scrollIntoView({ block: "nearest" });
    if (step++ === last) {
      clearInterval(timer);
      $("surprise").disabled = false;
      pickedId = card.dataset.id;
      const cafe = cafes.find((c) => c.id === pickedId);
      if (cafe) {
        showCafes().then(() => {
          focusCafe(cafe, true);
          say("Pick: " + cafe.displayName);
        });
      }
    }
  }, 95);
}

// Google calls this after its script finishes loading
async function init() {
  const { Map } = await google.maps.importLibrary("maps");
  map = new Map($("map"), {
    center: { lat: 19.076, lng: 72.8777 },   // starting point: Mumbai
    zoom: 14,
    mapId: "DEMO_MAP_ID",                    // needed for AdvancedMarkerElement
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: false,
  });
  $("nearMe").disabled = false;
  $("thisArea").disabled = false;
  $("go").disabled = false;
  $("saved").disabled = false;
  $("surprise").disabled = false;
  findNearMe();
}

function gm_authFailure() {
  say("Google rejected the API key. Check API_KEY.");
}

function findNearMe() {
  showingSaved = false;
  $("saved").classList.remove("active");
  if (!navigator.geolocation) {
    return say("Can't access location. Drag map & search.");
  }
  say("Getting your location…");
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      userLocation = here;
      map.setCenter(here);
      searchCafes(here);
    },
    () => say("Location unavailable. Drag map & click Search this area.")
  );
}

async function searchCafes(center) {
  showingSaved = false;
  $("saved").classList.remove("active");
  pickedId = null;
  say("Searching…");
  $("list").innerHTML = '<li class="ghost"></li>'.repeat(4);
  $("mapPopup").classList.add("hidden");
  try {
    const { Place, SearchNearbyRankPreference } = await google.maps.importLibrary("places");
    const { places } = await Place.searchNearby({
      fields: ["id", ...FIELDS],
      locationRestriction: { center: center, radius: Number($("radius").value) },
      includedPrimaryTypes: ["cafe", "coffee_shop"],
      maxResultCount: 20,
      rankPreference: SearchNearbyRankPreference.POPULARITY,
    });
    cafes = places;
    if (!cafes.length) say("No cafes here. Try a bigger radius.");
    await showCafes();
  } catch (error) {
    console.error(error);
    say("Search failed: " + error.message);
    $("list").replaceChildren();
  }
}

async function showCafes() {
  updateFavCount();
  updateFilterStyles();
  const { AdvancedMarkerElement } = await google.maps.importLibrary("marker");
  markers.forEach((m) => (m.map = null));
  markers = [];
  $("list").replaceChildren();

  // Favorites first, then highest rating
  cafes.sort((a, b) =>
    favourites.includes(b.id) - favourites.includes(a.id) ||     // favorites first
    ($("sort").value === "study" ? studyScore(b) - studyScore(a) : 0) ||
    ($("sort").value === "distance" ? (distanceTo(a) ?? Infinity) - (distanceTo(b) ?? Infinity) || 0 : 0) ||
    (b.rating || 0) - (a.rating || 0));

  const shown = cafes.filter((c) =>
    (c.rating || 0) >= Number($("minRating").value) &&
    (!$("budget").value || c.priceLevel === $("budget").value) &&
    (!$("study").value || (tags[c.id] || []).includes($("study").value)));

  if (cafes.length) {
    say(showingSaved ? `${shown.length} saved favorites` : `Showing ${shown.length} of ${cafes.length} cafes`);
  }

  if (!shown.length && cafes.length) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.innerHTML = `<span class="big" aria-hidden="true">☕</span>
      <h2>No matches for those filters</h2>
      <p>Try widening your rating, budget, or study tag filter.</p>`;
    $("list").append(empty);
    return;
  }

  for (const [i, cafe] of shown.entries()) {
    const isFav = favourites.includes(cafe.id);
    const isPicked = pickedId === cafe.id;
    const isSelected = selectedId === cafe.id;

    // Sticker Map Pin
    const pin = document.createElement("button");
    pin.type = "button";
    pin.dataset.id = cafe.id;
    pin.className = "pin" + (isFav ? " is-fav" : "") + (isSelected || isPicked ? " is-selected" : "");
    pin.style.animationDelay = `${i * 55}ms`;
    pin.textContent = `${isFav ? "♥" : "☕"} ${cafe.rating ? cafe.rating : "New"}`;
    pin.addEventListener("click", (e) => {
      e.stopPropagation();
      focusCafe(cafe, true);
    });

    markers.push(new AdvancedMarkerElement({
      map,
      position: cafe.location,
      title: cafe.displayName,
      content: pin,
    }));

    // Cafe Card
    const item = document.createElement("li");
    item.dataset.id = cafe.id;
    item.className = "cafe" + (isSelected ? " selected" : "") + (isPicked ? " pick" : "");
    item.style.animationDelay = `${i * 55}ms`;

    const top = document.createElement("div");
    top.className = "card-top";

    const left = document.createElement("div");
    left.style.minWidth = "0";

    const titleRow = document.createElement("div");
    titleRow.className = "card-title-row";
    const name = document.createElement("h2");
    name.textContent = cafe.displayName;
    titleRow.append(name);

    if (isPicked) {
      const badge = document.createElement("span");
      badge.className = "pick-badge";
      badge.textContent = "Surprise Pick";
      titleRow.append(badge);
    }

    const meta = document.createElement("div");
    meta.className = "card-meta";
    const ratingSpan = document.createElement("span");
    ratingSpan.className = "rating-pill";
    ratingSpan.textContent = cafe.rating ? `★ ${cafe.rating}` : "New";
    meta.append(ratingSpan);
    if (cafe.userRatingCount) {
      const countSpan = document.createElement("span");
      countSpan.textContent = `(${cafe.userRatingCount})`;
      meta.append(countSpan);
    }
    if (BUDGET_SHORT[cafe.priceLevel]) {
      const dot = document.createElement("span");
      dot.textContent = "·";
      const bSpan = document.createElement("span");
      bSpan.className = "budget-pill";
      bSpan.textContent = BUDGET_SHORT[cafe.priceLevel];
      meta.append(dot, bSpan);
    }

    const addr = document.createElement("div");
    addr.className = "card-addr";
    addr.textContent = cafe.formattedAddress || "";

    const extra = document.createElement("div");
    extra.className = "card-meta";
    const away = distanceTo(cafe);
    const score = document.createElement("span");
    score.dataset.score = cafe.id;
    score.textContent = `Study score ${studyScore(cafe)}/4`;
    if (away !== null) extra.append(`${formatDistance(away)} · `);
    extra.append(score);

    left.append(titleRow, meta, extra, addr);

    const star = document.createElement("button");
    star.type = "button";
    star.className = "fav-btn" + (isFav ? " on" : "");
    star.textContent = isFav ? "♥" : "♡";
    star.setAttribute("aria-label", isFav ? "Remove from favorites" : "Save to favorites");
    star.onclick = (e) => {
      e.stopPropagation();
      toggleFavourite(cafe.id);
    };

    top.append(left, star);

    const tagRow = document.createElement("div");
    tagRow.className = "tag-row";
    for (const tag of TAGS) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.textContent = tag;
      chip.className = (tags[cafe.id] || []).includes(tag) ? "tag on" : "tag";
      chip.onclick = (e) => {
        e.stopPropagation();
        toggleTag(cafe.id, tag, chip);
      };
      tagRow.append(chip);
    }

    const foot = document.createElement("div");
    foot.className = "card-foot";
    const typeChip = document.createElement("span");
    typeChip.className = "status-chip";
    typeChip.textContent = isFav ? "Saved spot" : "Cafe";

    const link = document.createElement("a");
    link.className = "maps-link";
    link.textContent = "Open in Google Maps →";
    link.href = cafe.googleMapsURI || "#";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.onclick = (e) => e.stopPropagation();

    foot.append(typeChip, link);

    item.onclick = () => focusCafe(cafe, false);
    if (ENABLE_PHOTOS) {
      item.append(createPhotoBox(cafe, "card-photo"));
    }
    item.append(top, tagRow, foot);
    $("list").append(item);
  }
}

const FIELDS = [
  "displayName", "location", "formattedAddress", "rating",
  "userRatingCount", "googleMapsURI", "priceLevel",
  ...(ENABLE_PHOTOS ? ["photos"] : []),
];

async function searchText() {
  const words = $("query").value.trim();
  if (!words) return say("Type a city, area or cafe name.");
  showingSaved = false;
  $("saved").classList.remove("active");
  pickedId = null;
  say("Searching…");
  $("list").innerHTML = '<li class="ghost"></li>'.repeat(4);
  try {
    const { Place } = await google.maps.importLibrary("places");
    const { places } = await Place.searchByText({
      textQuery: `cafe ${words}`,
      fields: ["id", ...FIELDS],
      maxResultCount: 20,
    });
    cafes = places;
    if (cafes.length) map.setCenter(cafes[0].location);
    else say("No cafes found.");
    await showCafes();
  } catch (error) {
    say("Search failed: " + error.message);
    $("list").replaceChildren();
  }
}

async function showSaved() {
  if (!favourites.length) return say("No favorites yet. Tap ♡ on a cafe.");
  showingSaved = true;
  $("saved").classList.add("active");
  pickedId = null;
  say("Loading favorites…");
  $("list").innerHTML = '<li class="ghost"></li>'.repeat(Math.min(4, favourites.length));
  try {
    const { Place } = await google.maps.importLibrary("places");
    cafes = await Promise.all(favourites.map(async (id) => {
      const place = new Place({ id });
      await place.fetchFields({ fields: FIELDS });
      return place;
    }));
    $("minRating").value = "0";
    $("budget").value = "";
    $("study").value = "";
    map.setCenter(cafes[0].location);
    await showCafes();
  } catch (error) {
    say("Couldn't load favorites: " + error.message);
  }
}

function toggleFavourite(id) {
  favourites = favourites.includes(id)
    ? favourites.filter((f) => f !== id)
    : [...favourites, id];
  try { localStorage.setItem("favCafes", JSON.stringify(favourites)); } catch (e) {}
  showCafes();
}

$("go").onclick = searchText;
$("query").onkeydown = (e) => { if (e.key === "Enter" && !$("go").disabled) searchText(); };
$("saved").onclick = showSaved;
$("minRating").onchange = $("budget").onchange = $("study").onchange = $("sort").onchange = showCafes;
$("surprise").onclick = surprise;
$("radius").onchange = () => { if (map) searchCafes(map.getCenter()); };
$("nearMe").onclick = findNearMe;
$("thisArea").onclick = () => { if (map) searchCafes(map.getCenter()); };
$("popupClose").onclick = () => $("mapPopup").classList.add("hidden");

updateFavCount();
updateFilterStyles();

// Download Google Maps, then run init()
if (!API_KEY || API_KEY === "PASTE_YOUR_KEY_HERE") {
  say("Add your API_KEY in the script first.");
} else {
  const script = document.createElement("script");
  script.src = `https://maps.googleapis.com/maps/api/js?key=${API_KEY}&loading=async&callback=init`;
  script.onerror = () => say("Couldn't load Google Maps. Check internet.");
  document.head.append(script);
}
