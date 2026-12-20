Array.prototype.sample = function () {
  return this[Math.floor(Math.random() * this.length)];
};

//EVENT LISTENERS

// ELEMENTS
let sleigh;
let isFollowing = false;
let isPlayingSound = false;

const board = new DepartureBoard(
  document.getElementById("info-board"),
  document.getElementById("mobile-info-board"),
  {
    rowCount: 7,
    letterCount: 48,
  }
);

// Map Initilization
var bounds = L.latLngBounds(
  L.latLng(-89.98155760646617, -180), // Southwest
  L.latLng(89.99346179538875, 180) // Northeast
);
var map = L.map("map", {
  maxBounds: bounds,
  maxBoundsViscosity: 1.0,
  minZoom: 2,
  detectRetina: true,
}).setView([70.1170759479725, 26.30972185655632], 3);
var el = document.getElementById("infoPanel");

L.tileLayer(
  "https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png",
  {
    maxZoom: 19,
    attribution: "© OpenStreetMap contributors",
  }
).addTo(map);

// Follow Button
let zoomControls = document.getElementsByClassName("leaflet-control-zoom")[0];
let followSpan = document.createElement("span");
followSpan.textContent = "f";
let followButton = document.createElement("a");
followButton.classList.add("leaflet-control-zoom-out");
followButton.setAttribute("role", "button");
followButton.setAttribute("title", "Follow");
followButton.setAttribute("aria-label", "Follow");
followButton.setAttribute("href", "#");
followButton.appendChild(followSpan);
zoomControls.appendChild(followButton);
followButton.addEventListener("click", toggleFollow);

// Sound Button
let soundSpan = document.createElement("span");
soundSpan.textContent = "🔇";
let soundButton = document.createElement("a");
soundButton.classList.add("leaflet-control-zoom-out");
soundButton.setAttribute("role", "button");
soundButton.setAttribute("title", "Sound");
soundButton.setAttribute("aria-label", "Sound");
soundButton.setAttribute("href", "#");
soundButton.appendChild(soundSpan);
zoomControls.appendChild(soundButton);
soundButton.addEventListener("click", toggleSound);

var sleighIcon = L.icon({
  iconUrl: "../images/icons/markers/sleigh.png",
  iconSize: [32, 32],
});

function getCurrentTimeInSecs() {
  let santaLiftOff = new Date(Date.UTC(1992, 11, 24, 21, 0, 0));
  let santaNextDayBuffer = new Date(Date.UTC(1992, 11, 26, 22, 0, 1));

  // Get todays date
  let now = new Date();
  let currentYear = now.getFullYear();

  // Set santaLiftOff year
  santaLiftOff.setFullYear(currentYear);

  // Set santaNextDayBuffer year
  santaNextDayBuffer.setFullYear(currentYear);

  if (now > santaLiftOff) {
    // Santa has started his night

    if (now > santaNextDayBuffer) {
      // Santa has finished
      return -1;
    }

    // Santa is still delivering
    let dif = now.getTime() - santaLiftOff.getTime();

    // Backend only accepts whole seconds
    let seconds = Math.floor(dif / 1000);
    return Math.abs(seconds);
  }

  return -1;
}

function startup() {
  let seconds = getCurrentTimeInSecs();

  if (seconds < 0) {
    // Santa hasn't left yet: tell them when, in their own time. Lift-off is
    // 21:00 UTC on the 24th; after this year's flight, it's next year's.
    const now = new Date();
    let year = now.getUTCFullYear();
    if (now > new Date(Date.UTC(year, 11, 24, 21, 0, 0))) year += 1;
    const liftOff = new Date(Date.UTC(year, 11, 24, 21, 0, 0));
    const time = liftOff.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    const day = liftOff.getDate();
    const values = [
      "Ho Ho Ho! Santa hasn't left yet...",
      "",
      `Come back at ${time} your time on the ${day}th!`,
    ];

    board.setValue(values);
    board.setMobileValue(true, values);
  } else if (seconds >= 90000 && seconds <= 176400) {
    const values = [
      "Santa Claus has ended his yearly journey! Time for him and the",
      "elves to rest up for a couple weeks before they start working",
      "on next years order!",
      "",
      "Merry Christmas, and have a happy New Year!",
    ];

    board.setValue(values);
    board.setMobileValue(true, values);
  } else {
    // Santa is in flight
    url = `https://clovereartquakedog.pythonanywhere.com/santa/route/${seconds}`;
    $.ajax({
      headers: { Accept: "application/json" },
      type: "GET",
      url: url,
      timeout: 20000,
      success: function (data, textStatus, request) {
        sleigh = L.Marker.movingMarker(data.routes, data.durations, {
          icon: sleighIcon,
          stationInfo: data.stations,
          departureBoard: board,
        }).addTo(map);
        for (let i = 0; i < data.stations.length; i++) {
          sleigh.addStation(i + 1, data.stations[i].stationDuration);
        }

        sleigh.start();
        map.panTo(sleigh.getLatLng());
      },
      error: function (xhr, ajaxOptions, thrownError) {
        console.error(thrownError);

        const values = [
          "Ho Ho Ho! We lost Santa's signal in the clouds.",
          "",
          "Try refreshing the page in a minute!",
        ];

        board.setValue(values);
        board.setMobileValue(true, values);
      },
    });
  }
}

// --------------------------------------------------
// FUNCTIONS
// --------------------------------------------------
function toggleFollow() {
  if (isFollowing) {
    sleigh.unfollow();
    followButton.textContent = "f";
  } else {
    sleigh.follow();
    followButton.textContent = "u";
  }

  isFollowing = !isFollowing;
}

function toggleSound() {
  if (isPlayingSound) {
    sleigh.muteSound();
    soundButton.textContent = "🔇";
  } else {
    sleigh.playSound();
    soundButton.textContent = "🔈";
  }

  isPlayingSound = !isPlayingSound;
}

startup();
