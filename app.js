
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.7.0/firebase-app.js";

import {
    getDatabase,
    ref,
    onValue,
    set
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-database.js";

import {
    getAuth,
    signInAnonymously
} from "https://www.gstatic.com/firebasejs/12.7.0/firebase-auth.js";


// ============================================================
// FIREBASE CONFIGURATION
// Ilagay dito ang parehong values mula sa dati mong app.js.
// Huwag maglagay ng Firebase email/password dito.
// ============================================================

const firebaseConfig = {
  apiKey: "AIzaSyBNI3pcIJ-KY76QxgVEs-WRBn6yXtMZ3-4",
  authDomain: "paulene-15bb9.firebaseapp.com",
  databaseURL: "https://paulene-15bb9-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "paulene-15bb9",
  storageBucket: "paulene-15bb9.firebasestorage.app",
  messagingSenderId: "505026159895",
  appId: "1:505026159895:web:24d2b27d11416b4587c352",
  measurementId: "G-H4Q8E1KNTR"
};


// ============================================================
// INITIALIZE FIREBASE
// ============================================================

const app = initializeApp(firebaseConfig);
const database = getDatabase(app);
const auth = getAuth(app);


// ============================================================
// FIREBASE REFERENCES
// ============================================================

const sensorReference = ref(database, "ESP32_Data");

const connectionReference = ref(database, ".info/connected");

const relay1ControlReference = ref(database, "Relay_Control/relay1");
const relay2ControlReference = ref(database, "Relay_Control/relay2");

const relay1StatusReference = ref(database, "Relay_Status/relay1");
const relay2StatusReference = ref(database, "Relay_Status/relay2");


// ============================================================
// HTML ELEMENTS
// ============================================================

const temperatureValue = document.getElementById("temperatureValue");
const humidityValue = document.getElementById("humidityValue");
const totalRecords = document.getElementById("totalRecords");

const graphDate = document.getElementById("graphDate");
const historyDate = document.getElementById("historyDate");

const historyTable = document.getElementById("historyTable");
const historyContent = document.getElementById("historyContent");
const toggleHistory = document.getElementById("toggleHistory");

const connectionDot = document.getElementById("connectionDot");
const connectionText = document.getElementById("connectionText");
const currentDateTime = document.getElementById("currentDateTime");

const relay1Status = document.getElementById("relay1Status");
const relay2Status = document.getElementById("relay2Status");

const relay1Button = document.getElementById("relay1Button");
const relay2Button = document.getElementById("relay2Button");

const relayMessage = document.getElementById("relayMessage");


// ============================================================
// VARIABLES
// ============================================================

let allRecords = [];
let sensorChart = null;

let historyVisible = true;

let relay1CurrentState = false;
let relay2CurrentState = false;

let relay1Ready = false;
let relay2Ready = false;

let hasInitializedDate = false;


// ============================================================
// INITIAL BUTTON STATE
// ============================================================

if (relay1Button) relay1Button.disabled = true;
if (relay2Button) relay2Button.disabled = true;


// ============================================================
// PHILIPPINE DATE AND TIME
// ============================================================

function getManilaDate() {
    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(new Date());

    const year = parts.find(p => p.type === "year").value;
    const month = parts.find(p => p.type === "month").value;
    const day = parts.find(p => p.type === "day").value;

    return `${year}-${month}-${day}`;
}


function updateClock() {
    if (!currentDateTime) return;

    currentDateTime.textContent = new Intl.DateTimeFormat("en-PH", {
        timeZone: "Asia/Manila",
        year: "numeric",
        month: "long",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true
    }).format(new Date());
}

setInterval(updateClock, 1000);
updateClock();


// ============================================================
// SET DEFAULT DATE
// ============================================================

const today = getManilaDate();

if (graphDate) graphDate.value = today;
if (historyDate) historyDate.value = today;


// ============================================================
// FIREBASE ANONYMOUS LOGIN
// ============================================================

async function loginToFirebase() {
    try {
        console.log("[FIREBASE AUTH] Signing in anonymously...");

        await signInAnonymously(auth);

        console.log("[FIREBASE AUTH] Login successful.");

        listenForFirebaseConnection();
        listenForFirebaseData();

        listenForRelayStatus();

    } catch (error) {
        console.error("[FIREBASE AUTH ERROR]", error);

        if (connectionText) {
            connectionText.textContent = "Authentication Failed";
        }

        if (relayMessage) {
            relayMessage.textContent = "Firebase login failed.";
        }
    }
}


// ============================================================
// FIREBASE CONNECTION STATUS
// ============================================================

function listenForFirebaseConnection() {
    onValue(connectionReference, snapshot => {
        const connected = snapshot.val() === true;

        console.log("[FIREBASE CONNECTION]", connected);

        if (connectionText) {
            connectionText.textContent = connected
                ? "Connected to Firebase"
                : "Disconnected";
        }

        if (connectionDot) {
            connectionDot.style.backgroundColor = connected
                ? "#22c55e"
                : "#ef4444";
        }
    }, error => {
        console.error("[CONNECTION ERROR]", error);
    });
}


// ============================================================
// LISTEN TO SENSOR DATA
//
// Expected Firebase structure:
//
// ESP32_Data
//   └── 2026-12-04
//       └── 10:30:00
//           ├── temperature: 28.5
//           └── humidity: 75
// ============================================================

function listenForFirebaseData() {
    console.log("[FIREBASE] Listening for sensor data...");

    onValue(sensorReference, snapshot => {
        const data = snapshot.val();

        allRecords = [];

        if (!data || typeof data !== "object") {
            console.warn("[SENSOR DATA] No records found.");
            updateDashboard();
            return;
        }

        Object.entries(data).forEach(([date, timeRecords]) => {
            if (!timeRecords || typeof timeRecords !== "object") {
                return;
            }

            Object.entries(timeRecords).forEach(([time, record]) => {
                if (!record || typeof record !== "object") {
                    return;
                }

                const temperature = Number(record.temperature);
                const humidity = Number(record.humidity);

                if (
                    Number.isFinite(temperature) &&
                    Number.isFinite(humidity)
                ) {
                    allRecords.push({
                        date,
                        time,
                        temperature,
                        humidity
                    });
                }
            });
        });

        allRecords.sort((a, b) => {
            return `${a.date} ${a.time}`.localeCompare(
                `${b.date} ${b.time}`
            );
        });

        console.log("[SENSOR DATA] Total records:", allRecords.length);

        console.log("[SENSOR DATA] Latest record:",
            allRecords.length ? allRecords[allRecords.length - 1] : null
        );

        updateDashboard();

    }, error => {
        console.error("[SENSOR DATA ERROR]", error);
    });
}


// ============================================================
// UPDATE DASHBOARD
// ============================================================

function updateDashboard() {

    if (totalRecords) {
        totalRecords.textContent = allRecords.length;
    }

    if (allRecords.length > 0) {

        const latest = allRecords[allRecords.length - 1];

        if (temperatureValue) {
            temperatureValue.textContent =
                latest.temperature.toFixed(1) + " °C";
        }

        if (humidityValue) {
            humidityValue.textContent =
                latest.humidity.toFixed(1) + " %";
        }

        // IMPORTANT:
        // Sa unang pag-load, piliin ang pinakabagong petsang
        // may sensor records sa Firebase.

        if (!hasInitializedDate) {
            if (graphDate) graphDate.value = latest.date;
            if (historyDate) historyDate.value = latest.date;

            hasInitializedDate = true;

            console.log("[GRAPH] Automatically selected date:", latest.date);
        }

    } else {
        if (temperatureValue) temperatureValue.textContent = "-- °C";
        if (humidityValue) humidityValue.textContent = "-- %";
    }

    updateGraph();
    updateHistory();
}


// ============================================================
// GET RECORDS BY SELECTED DATE
// ============================================================

function getSelectedRecords(date) {
    return allRecords.filter(record => record.date === date);
}


// ============================================================
// UPDATE GRAPH
// ============================================================

function updateGraph() {

    const selectedDate = graphDate ? graphDate.value : "";

    const records = getSelectedRecords(selectedDate);

    console.log("[GRAPH] Selected date:", selectedDate);
    console.log("[GRAPH] Records found:", records.length);

    const chartCanvas = document.getElementById("sensorChart");

    if (!chartCanvas) {
        console.error("[GRAPH ERROR] Canvas sensorChart not found.");
        return;
    }

    if (typeof Chart === "undefined") {
        console.error("[GRAPH ERROR] Chart.js is not loaded.");
        return;
    }

    const labels = records.map(record => record.time);

    const temperatures = records.map(record => record.temperature);

    const humidities = records.map(record => record.humidity);

    if (sensorChart) {
        sensorChart.destroy();
        sensorChart = null;
    }

    const context = chartCanvas.getContext("2d");

    sensorChart = new Chart(context, {
        type: "line",

        data: {
            labels: labels,

            datasets: [
                {
                    label: "Temperature (°C)",
                    data: temperatures,

                    borderColor: "#ef4444",
                    backgroundColor: "rgba(239, 68, 68, 0.12)",

                    borderWidth: 2,
                    tension: 0.35,

                    fill: false,

                    pointRadius: 3,
                    pointHoverRadius: 6,

                    yAxisID: "temperatureAxis"
                },

                {
                    label: "Humidity (%)",
                    data: humidities,

                    borderColor: "#3b82f6",
                    backgroundColor: "rgba(59, 130, 246, 0.12)",

                    borderWidth: 2,
                    tension: 0.35,

                    fill: false,

                    pointRadius: 3,
                    pointHoverRadius: 6,

                    yAxisID: "humidityAxis"
                }
            ]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            interaction: {
                mode: "index",
                intersect: false
            },

            plugins: {
                legend: {
                    display: true,
                    position: "top"
                },

                tooltip: {
                    enabled: true
                },

                title: {
                    display: true,
                    text: records.length > 0
                        ? `Sensor Readings - ${selectedDate}`
                        : `No Sensor Records - ${selectedDate}`
                }
            },

            scales: {
                x: {
                    title: {
                        display: true,
                        text: "Time"
                    }
                },

                temperatureAxis: {
                    type: "linear",
                    position: "left",

                    title: {
                        display: true,
                        text: "Temperature (°C)"
                    },

                    ticks: {
                        color: "#ef4444"
                    }
                },

                humidityAxis: {
                    type: "linear",
                    position: "right",

                    min: 0,
                    max: 100,

                    title: {
                        display: true,
                        text: "Humidity (%)"
                    },

                    grid: {
                        drawOnChartArea: false
                    },

                    ticks: {
                        color: "#3b82f6"
                    }
                }
            }
        }
    });
}


// ============================================================
// UPDATE HISTORY TABLE
// ============================================================

function updateHistory() {

    if (!historyTable) {
        console.warn("[HISTORY] historyTable element not found.");
        return;
    }

    const selectedDate = historyDate ? historyDate.value : "";

    const records = getSelectedRecords(selectedDate);

    const tableBody = historyTable.tagName === "TABLE"
        ? (historyTable.querySelector("tbody") || historyTable)
        : historyTable;

    if (records.length === 0) {
        tableBody.innerHTML = `
            <tr>
                <td colspan="4" style="text-align:center;">
                    No sensor records found for this date.
                </td>
            </tr>
        `;
        return;
    }

    const newestFirst = [...records].reverse();

    tableBody.innerHTML = newestFirst.map(record => `
        <tr>
            <td>${record.date}</td>
            <td>${record.time}</td>
            <td>${record.temperature.toFixed(1)} °C</td>
            <td>${record.humidity.toFixed(1)} %</td>
        </tr>
    `).join("");
}


// ============================================================
// GRAPH DATE SELECTOR
// ============================================================

if (graphDate) {
    graphDate.addEventListener("change", () => {
        console.log("[GRAPH] Date changed:", graphDate.value);

        if (historyDate) {
            historyDate.value = graphDate.value;
        }

        updateGraph();
        updateHistory();
    });
}


// ============================================================
// HISTORY DATE SELECTOR
// ============================================================

if (historyDate) {
    historyDate.addEventListener("change", () => {
        console.log("[HISTORY] Date changed:", historyDate.value);

        if (graphDate) {
            graphDate.value = historyDate.value;
        }

        updateGraph();
        updateHistory();
    });
}


// ============================================================
// SHOW / HIDE HISTORY
// ============================================================

if (toggleHistory) {
    toggleHistory.addEventListener("click", () => {

        historyVisible = !historyVisible;

        if (historyContent) {
            historyContent.style.display = historyVisible
                ? "block"
                : "none";
        }

        toggleHistory.textContent = historyVisible
            ? "Hide History"
            : "Show History";
    });
}


// ============================================================
// RELAY STATUS LISTENERS
// ============================================================

function listenForRelayStatus() {

    // RELAY 1

    onValue(relay1StatusReference, snapshot => {

        const value = snapshot.val();

        console.log("[RELAY 1 STATUS]", value);

        if (typeof value === "boolean") {
            relay1CurrentState = value;
            relay1Ready = true;

            updateRelayDisplay(1, value);
        }

        if (relay1Button) {
            relay1Button.disabled = false;
        }

    }, error => {
        console.error("[RELAY 1 STATUS ERROR]", error);
    });


    // RELAY 2

    onValue(relay2StatusReference, snapshot => {

        const value = snapshot.val();

        console.log("[RELAY 2 STATUS]", value);

        if (typeof value === "boolean") {
            relay2CurrentState = value;
            relay2Ready = true;

            updateRelayDisplay(2, value);
        }

        if (relay2Button) {
            relay2Button.disabled = false;
        }

    }, error => {
        console.error("[RELAY 2 STATUS ERROR]", error);
    });
}


// ============================================================
// UPDATE RELAY DISPLAY
// ============================================================

function updateRelayDisplay(relayNumber, state) {

    const statusElement = relayNumber === 1
        ? relay1Status
        : relay2Status;

    const buttonElement = relayNumber === 1
        ? relay1Button
        : relay2Button;

    if (statusElement) {
        statusElement.textContent = state ? "ON" : "OFF";

        statusElement.style.color = state
            ? "#22c55e"
            : "#ef4444";
    }

    if (buttonElement) {
        buttonElement.textContent = state
            ? "TURN OFF"
            : "TURN ON";
    }
}


// ============================================================
// CONTROL RELAY
// ============================================================

async function controlRelay(relayNumber) {

    try {

        let currentState;
        let targetReference;

        if (relayNumber === 1) {
            currentState = relay1CurrentState;
            targetReference = relay1ControlReference;
        } else if (relayNumber === 2) {
            currentState = relay2CurrentState;
            targetReference = relay2ControlReference;
        } else {
            console.error("[RELAY] Invalid relay number.");
            return;
        }

        const newState = !currentState;

        console.log(
            `[RELAY ${relayNumber}] Sending command:`,
            newState
        );

        if (relayMessage) {
            relayMessage.textContent =
                `Sending Relay ${relayNumber} command...`;
        }

        await set(targetReference, newState);

        console.log(
            `[RELAY ${relayNumber}] Command successfully sent.`
        );

        if (relayMessage) {
            relayMessage.textContent =
                `Relay ${relayNumber} command sent. Waiting for ESP32 confirmation...`;
        }

    } catch (error) {

        console.error(`[RELAY ${relayNumber} ERROR]`, error);

        if (relayMessage) {
            relayMessage.textContent =
                `Relay ${relayNumber} command failed: ${error.message}`;
        }
    }
}


// ============================================================
// RELAY BUTTON EVENTS
// ============================================================

if (relay1Button) {
    relay1Button.addEventListener("click", () => {
        controlRelay(1);
    });
}

if (relay2Button) {
    relay2Button.addEventListener("click", () => {
        controlRelay(2);
    });
}


// ============================================================
// OPTIONAL GLOBAL FUNCTIONS
// Supports HTML onclick="toggleRelay(1)" if used.
// ============================================================

window.toggleRelay = function(relayNumber) {
    controlRelay(relayNumber);
};


// ============================================================
// START FIREBASE
// ============================================================

loginToFirebase();

console.log("[PAULENE] Firebase dashboard loaded.");
