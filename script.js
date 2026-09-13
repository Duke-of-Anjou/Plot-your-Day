/* =========================================================
   Clock
========================================================= */
let time = document.getElementById("time");
let alarmTime = document.getElementById("alarmTime");
let alarmSound = document.getElementById("alarmSound");
let snoozeLabel = document.getElementById("snoozeLabel");

let alarmFiredForMinute = null;

function updateTime() {
    const now = new Date();
    const hours = now.getHours();
    let minutes = now.getMinutes();
    let seconds = now.getSeconds();

    minutes = formatTime(minutes);
    seconds = formatTime(seconds);

    time.innerHTML = hours + ":" + minutes + ":" + seconds;

    checkAlarm(now);

    setTimeout(updateTime, 1000);
}

function formatTime(i) {
  if (i < 10) {i = "0" + i};
  return i;
}

function checkAlarm(now) {
    if (!alarmTime.value) return;

    const currentHours = now.getHours();
    const currentMinutes = now.getMinutes();
    const stamp = now.toDateString() + " " + currentHours + ":" + currentMinutes;

    const [alarmHours, alarmMinutes] = alarmTime.value.split(":").map(Number);

    if (currentHours === alarmHours && currentMinutes === alarmMinutes) {
        if (alarmFiredForMinute !== stamp) {
            alarmFiredForMinute = stamp;
            alarmSound.play();
        }
    }
}

function stopAlarm() {
    alarmSound.pause();
    alarmSound.currentTime = 0;
}

snoozeLabel.addEventListener("click", stopAlarm);


/* =========================================================
   Weather
========================================================= */
const DEFAULT_LOCATION = { lat: 23.0258, lon: 72.5873, label: "Ahmedabad" };
const STORAGE_KEY = "weatherClockLocation";

const WEATHER_PARAMS =
    "daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min," +
    "uv_index_clear_sky_max,uv_index_max,sunset,sunrise,daylight_duration,sunshine_duration,precipitation_sum," +
    "precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max" +
    "&hourly=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation_probability,precipitation," +
    "weather_code,pressure_msl,cloud_cover,wind_speed_10m,wind_gusts_10m" +
    "&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code," +
    "wind_speed_10m,wind_direction_10m" +
    "&timezone=auto";

const WMO = {
    0: ["Clear sky", "☀️"], 1: ["Mainly clear", "🌤️"], 2: ["Partly cloudy", "⛅"], 3: ["Overcast", "☁️"],
    45: ["Fog", "🌫️"], 48: ["Fog", "🌫️"],
    51: ["Light drizzle", "🌦️"], 53: ["Drizzle", "🌦️"], 55: ["Dense drizzle", "🌦️"],
    56: ["Freezing drizzle", "🌧️"], 57: ["Freezing drizzle", "🌧️"],
    61: ["Slight rain", "🌧️"], 63: ["Rain", "🌧️"], 65: ["Heavy rain", "🌧️"],
    66: ["Freezing rain", "🌧️"], 67: ["Freezing rain", "🌧️"],
    71: ["Slight snow", "🌨️"], 73: ["Snow", "🌨️"], 75: ["Heavy snow", "🌨️"], 77: ["Snow grains", "🌨️"],
    80: ["Rain showers", "🌦️"], 81: ["Rain showers", "🌦️"], 82: ["Violent showers", "🌦️"],
    85: ["Snow showers", "🌨️"], 86: ["Snow showers", "🌨️"],
    95: ["Thunderstorm", "⛈️"], 96: ["Thunderstorm + hail", "⛈️"], 99: ["Thunderstorm + hail", "⛈️"]
};

function describeWeather(code) {
    return WMO[code] || ["Unknown", "❔"];
}

function fmtClockTime(iso) {
    const d = new Date(iso);
    let h = d.getHours();
    const m = formatTime(d.getMinutes());
    return formatTime(h) + ":" + m;
}

function fmtHourLabel(iso) {
    const d = new Date(iso);
    return formatTime(d.getHours()) + ":00";
}

function fmtDayLabel(iso) {
    const d = new Date(iso + "T00:00:00");
    return d.toLocaleDateString(undefined, { weekday: "short" });
}

const locationLabel = document.getElementById("locationLabel");
const citySearch = document.getElementById("citySearch");
const searchResults = document.getElementById("searchResults");
const useLocationBtn = document.getElementById("useLocationBtn");

function saveLocation(loc) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(loc)); } catch (e) {}
}

function loadSavedLocation() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
}

function setLocation(loc, { persist = true } = {}) {
    locationLabel.textContent = "Loading " + loc.label + "…";
    fetchWeather(loc.lat, loc.lon)
        .then(data => {
            locationLabel.textContent = loc.label + " — updated " + fmtClockTime(new Date().toISOString());
            if (persist) saveLocation(loc);
            renderCurrentConditions(data);
            buildChartPages(data);
        })
        .catch(() => {
            locationLabel.textContent = "Couldn't load weather for " + loc.label;
        });
}

async function fetchWeather(lat, lon) {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&${WEATHER_PARAMS}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error("weather fetch failed");
    return res.json();
}

/* ---- geolocation / search wiring ---- */

useLocationBtn.addEventListener("click", () => {
    if (!navigator.geolocation) {
        locationLabel.textContent = "Geolocation not supported — using " + DEFAULT_LOCATION.label;
        setLocation(DEFAULT_LOCATION, { persist: false });
        return;
    }
    locationLabel.textContent = "Requesting location…";
    navigator.geolocation.getCurrentPosition(
        pos => {
            const loc = {
                lat: +pos.coords.latitude.toFixed(4),
                lon: +pos.coords.longitude.toFixed(4),
                label: "Your location"
            };
            setLocation(loc);
        },
        () => {
            locationLabel.textContent = "Location denied — using " + DEFAULT_LOCATION.label;
            setLocation(DEFAULT_LOCATION, { persist: false });
        }
    );
});

let searchDebounce = null;
citySearch.addEventListener("input", () => {
    const q = citySearch.value.trim();
    clearTimeout(searchDebounce);
    if (q.length < 2) {
        searchResults.hidden = true;
        searchResults.innerHTML = "";
        return;
    }
    searchDebounce = setTimeout(() => runCitySearch(q), 300);
});

document.addEventListener("click", (e) => {
    if (!searchResults.contains(e.target) && e.target !== citySearch) {
        searchResults.hidden = true;
    }
});

async function runCitySearch(query) {
    try {
        const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=5&language=en&format=json`;
        const res = await fetch(url);
        const data = await res.json();
        renderSearchResults(data.results || []);
    } catch (e) {
        searchResults.hidden = true;
    }
}

function renderSearchResults(results) {
    if (!results.length) {
        searchResults.hidden = true;
        searchResults.innerHTML = "";
        return;
    }
    searchResults.innerHTML = "";
    results.forEach(r => {
        const li = document.createElement("li");
        const region = [r.admin1, r.country].filter(Boolean).join(", ");
        li.textContent = region ? `${r.name} — ${region}` : r.name;
        li.addEventListener("click", () => {
            const loc = { lat: r.latitude, lon: r.longitude, label: r.name };
            citySearch.value = "";
            searchResults.hidden = true;
            setLocation(loc);
        });
        searchResults.appendChild(li);
    });
    searchResults.hidden = false;
}

/* ---- current conditions chips ---- */

function renderCurrentConditions(data) {
    const c = data.current;
    const d = data.daily;
    const [desc] = describeWeather(c.weather_code);

    document.getElementById("chipNow").textContent = Math.round(c.temperature_2m) + "°C " + describeWeather(c.weather_code)[1];
    document.getElementById("chipFeels").textContent = Math.round(c.apparent_temperature) + "°C";
    document.getElementById("chipHumidity").textContent = Math.round(c.relative_humidity_2m) + "%";
    document.getElementById("chipWind").textContent = Math.round(c.wind_speed_10m) + " km/h";
    document.getElementById("chipUv").textContent = d.uv_index_max ? d.uv_index_max[0].toFixed(1) : "–";
    document.getElementById("chipSunrise").textContent = fmtClockTime(d.sunrise[0]);
    document.getElementById("chipSunset").textContent = fmtClockTime(d.sunset[0]);
    document.getElementById("chipRain").textContent = (d.precipitation_probability_max ? d.precipitation_probability_max[0] : 0) + "%";
}

/* ---- chart pages ---- */

Chart.defaults.font.family = "'Share Tech Mono', monospace";
Chart.defaults.color = "#c3ccbb";

let chart = null;
let chartPages = [];
let currentPage = 0;

function nextHourIndex(hourlyTimes) {
    const now = new Date();
    const idx = hourlyTimes.findIndex(t => new Date(t) >= now);
    return idx === -1 ? 0 : idx;
}

function baseGrid() {
    return { color: "rgba(195, 204, 187, 0.08)" };
}

function buildChartPages(data) {
    const h = data.hourly;
    const d = data.daily;
    const startIdx = nextHourIndex(h.time);
    const hrLabels = h.time.slice(startIdx, startIdx + 24).map(fmtHourLabel);
    const dayLabels = d.time.map(fmtDayLabel);

    const slice = (arr) => arr.slice(startIdx, startIdx + 24);

    chartPages = [
        {
            title: "Hourly Temperature",
            config: {
                type: "line",
                data: {
                    labels: hrLabels,
                    datasets: [
                        {
                            label: "Temp °C",
                            data: slice(h.temperature_2m),
                            borderColor: getVar("--trace-temp"),
                            backgroundColor: "transparent",
                            tension: 0.35,
                            pointRadius: 0,
                            borderWidth: 2
                        },
                        {
                            label: "Feels like °C",
                            data: slice(h.apparent_temperature),
                            borderColor: getVar("--trace-feels"),
                            backgroundColor: "transparent",
                            borderDash: [4, 3],
                            tension: 0.35,
                            pointRadius: 0,
                            borderWidth: 1.5
                        }
                    ]
                },
                options: baseLineOptions()
            }
        },
        {
            title: "Rain Chance & Humidity",
            config: {
                type: "bar",
                data: {
                    labels: hrLabels,
                    datasets: [
                        {
                            type: "bar",
                            label: "Rain chance %",
                            data: slice(h.precipitation_probability),
                            backgroundColor: "rgba(125, 155, 176, 0.55)",
                            borderRadius: 3,
                            barThickness: 6
                        },
                        {
                            type: "line",
                            label: "Humidity %",
                            data: slice(h.relative_humidity_2m),
                            borderColor: getVar("--trace-rain"),
                            backgroundColor: "transparent",
                            tension: 0.35,
                            pointRadius: 0,
                            borderWidth: 2
                        }
                    ]
                },
                options: baseLineOptions({ suggestedMax: 100 })
            }
        },
        {
            title: "Wind Speed & Gusts",
            config: {
                type: "line",
                data: {
                    labels: hrLabels,
                    datasets: [
                        {
                            label: "Wind km/h",
                            data: slice(h.wind_speed_10m),
                            borderColor: getVar("--trace-wind"),
                            backgroundColor: "transparent",
                            tension: 0.35,
                            pointRadius: 0,
                            borderWidth: 2
                        },
                        {
                            label: "Gusts km/h",
                            data: slice(h.wind_gusts_10m),
                            borderColor: getVar("--trace-alt"),
                            backgroundColor: "transparent",
                            borderDash: [4, 3],
                            tension: 0.35,
                            pointRadius: 0,
                            borderWidth: 1.5
                        }
                    ]
                },
                options: baseLineOptions()
            }
        },
        {
            title: "7-Day Temperature & UV",
            config: {
                type: "bar",
                data: {
                    labels: dayLabels,
                    datasets: [
                        {
                            type: "bar",
                            label: "Range °C",
                            data: d.temperature_2m_min.map((min, i) => [min, d.temperature_2m_max[i]]),
                            backgroundColor: "rgba(215, 162, 106, 0.55)",
                            borderRadius: 4,
                            barThickness: 18
                        },
                        {
                            type: "line",
                            label: "UV max",
                            data: d.uv_index_max,
                            yAxisID: "y1",
                            borderColor: getVar("--trace-rain"),
                            backgroundColor: "transparent",
                            tension: 0.3,
                            pointRadius: 2,
                            borderWidth: 2
                        }
                    ]
                },
                options: baseLineOptions({ dualAxis: true })
            }
        },
        {
            title: "7-Day Precipitation",
            config: {
                type: "bar",
                data: {
                    labels: dayLabels,
                    datasets: [
                        {
                            type: "bar",
                            label: "Precip mm",
                            data: d.precipitation_sum,
                            backgroundColor: "rgba(125, 155, 176, 0.55)",
                            borderRadius: 4,
                            barThickness: 18
                        },
                        {
                            type: "line",
                            label: "Chance %",
                            data: d.precipitation_probability_max,
                            yAxisID: "y1",
                            borderColor: getVar("--trace-feels"),
                            backgroundColor: "transparent",
                            tension: 0.3,
                            pointRadius: 2,
                            borderWidth: 2
                        }
                    ]
                },
                options: baseLineOptions({ dualAxis: true, suggestedMax1: 100 })
            }
        }
    ];

    currentPage = 0;
    renderDots();
    renderPage(0);
}

function getVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

function baseLineOptions({ suggestedMax, dualAxis, suggestedMax1 } = {}) {
    const opts = {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 300 },
        interaction: { mode: "index", intersect: false },
        plugins: {
            legend: {
                labels: { boxWidth: 10, boxHeight: 10, font: { size: 11 }, color: "#c3ccbb" }
            },
            tooltip: {
                backgroundColor: "#1b1b1c",
                titleColor: "#c3ccbb",
                bodyColor: "#c3ccbb",
                borderColor: "#97a190",
                borderWidth: 1
            }
        },
        scales: {
            x: {
                grid: baseGrid(),
                ticks: { color: "#8b9284", maxRotation: 0, autoSkip: true, font: { size: 10 } }
            },
            y: {
                grid: baseGrid(),
                ticks: { color: "#8b9284", font: { size: 10 } },
                suggestedMax
            }
        }
    };

    if (dualAxis) {
        opts.scales.y1 = {
            position: "right",
            grid: { display: false },
            ticks: { color: "#8b9284", font: { size: 10 } },
            suggestedMax: suggestedMax1
        };
    }

    return opts;
}

function renderPage(i) {
    currentPage = (i + chartPages.length) % chartPages.length;
    const page = chartPages[currentPage];

    document.getElementById("chartTitle").textContent = page.title;
    document.getElementById("chartPage").textContent = (currentPage + 1) + " / " + chartPages.length;

    if (chart) chart.destroy();
    const ctx = document.getElementById("weatherChart").getContext("2d");
    chart = new Chart(ctx, page.config);

    updateDots();
}

function renderDots() {
    const wrap = document.getElementById("chartDots");
    wrap.innerHTML = "";
    chartPages.forEach((_, i) => {
        const dot = document.createElement("span");
        dot.className = "dot";
        dot.addEventListener("click", () => renderPage(i));
        wrap.appendChild(dot);
    });
    updateDots();
}

function updateDots() {
    document.querySelectorAll("#chartDots .dot").forEach((dot, i) => {
        dot.classList.toggle("active", i === currentPage);
    });
}

document.getElementById("chartPrev").addEventListener("click", () => renderPage(currentPage - 1));
document.getElementById("chartNext").addEventListener("click", () => renderPage(currentPage + 1));

let wheelLock = false;
document.getElementById("chartPanel").addEventListener("wheel", (e) => {
    e.preventDefault();
    if (wheelLock || !chartPages.length) return;
    wheelLock = true;
    if (e.deltaY > 0) renderPage(currentPage + 1);
    else if (e.deltaY < 0) renderPage(currentPage - 1);
    setTimeout(() => { wheelLock = false; }, 400);
}, { passive: false });

document.getElementById("chartPanel").addEventListener("keydown", (e) => {
    if (e.key === "ArrowLeft") renderPage(currentPage - 1);
    if (e.key === "ArrowRight") renderPage(currentPage + 1);
});

/* ---- boot ---- */

(function initWeather() {
    const saved = loadSavedLocation();
    if (saved) {
        setLocation(saved, { persist: false });
        return;
    }
    if (navigator.geolocation) {
        locationLabel.textContent = "Requesting location…";
        navigator.geolocation.getCurrentPosition(
            pos => {
                const loc = {
                    lat: +pos.coords.latitude.toFixed(4),
                    lon: +pos.coords.longitude.toFixed(4),
                    label: "Your location"
                };
                setLocation(loc);
            },
            () => {
                locationLabel.textContent = "Location denied — using " + DEFAULT_LOCATION.label;
                setLocation(DEFAULT_LOCATION, { persist: false });
            }
        );
    } else {
        setLocation(DEFAULT_LOCATION, { persist: false });
    }
})();
