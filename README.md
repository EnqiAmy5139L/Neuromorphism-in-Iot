# Neuromorphism-in-Iot

# NeuroFarm 🌱⚡

A neuromorphic smart farming prototype built for a hackathon.

The system processes farm sensor data using an event-driven neuromorphic approach. Instead of continuously running heavy computations, the system stays in a low-power monitoring state and activates deeper processing only when significant environmental changes (spikes) occur.

## Features

* Soil Moisture Monitoring
* Temperature Monitoring
* Air Quality Monitoring
* Event-Driven Irrigation System
* Motion-Based Security Monitoring
* Neuromorphic Spike Detection
* Energy Efficiency Visualization
* Real-Time Dashboard

---

# Project Structure

```text
NeuroFarm/
│
├── index.html
├── styles.css
├── app.js
├── app.py
└── README.md
```

---

# Requirements

## Python

Install Python 3.10 or later.

Download from:

https://www.python.org/downloads/

During installation on Windows, make sure:

```text
✓ Add Python to PATH
```

is checked.

---

# Install Dependencies

Open a terminal inside the project folder.

Install all required packages:

```bash
pip install flask flask-cors requests google-generativeai
```

If pip is outdated:

```bash
python -m pip install --upgrade pip
```

---

# Running the Backend

Navigate to the project folder:

```bash
cd NeuroFarm
```

Start the backend server:

```bash
python app.py
```

Expected output:

```text
Running on http://localhost:3000
```

Keep this terminal open.

---

# Running the Frontend

Open a second terminal in the project folder.

Start a local web server:

```bash
python -m http.server 5500
```

Expected output:

```text
Serving HTTP on 0.0.0.0 port 5500
```

---

# Accessing the Application

Open your browser and visit:

```text
http://localhost:5500
```

The frontend dashboard will automatically communicate with the backend.

---

# API Endpoints

## Get Sensor Data

```http
GET /sensor-data
```

Returns:

```json
{
  "moisture": 65,
  "temperature": 28,
  "air_quality": 82
}
```

---

## Get Alerts

```http
GET /alerts
```

Returns all active neuromorphic events.

---

## Simulate Drought

```http
POST /simulate/drought
```

Triggers a soil moisture spike.

---

## Simulate Motion Event

```http
POST /motion
```

Triggers a security motion event.

---

## Clear Alerts

```http
POST /clear-alerts
```

Removes all active alerts.

---

# Neuromorphic Logic

NeuroFarm uses an event-driven architecture inspired by biological neurons.

The system continuously monitors lightweight sensor signals.

When multiple sensor changes combine and exceed a threshold:

```text
Sensor Changes
      ↓
Spike Detection
      ↓
Threshold Crossed
      ↓
Wake-Up Event
      ↓
Advanced Processing
      ↓
Return To Sleep
```

Examples:

* Dry soil spike → Irrigation activated
* Motion spike → Security monitoring activated
* Temperature spike → Crop stress analysis activated

This approach reduces unnecessary processing and improves energy efficiency.

---

# Demo Instructions

### Normal Mode

Observe sensor values changing slowly.

The system remains in low-power mode.

### Irrigation Demo

Trigger:

```text
Simulate Drought
```

Expected result:

```text
Low Moisture Alert
↓
Neuromorphic Spike
↓
Irrigation Activated
```

### Security Demo

Trigger:

```text
Motion Event
```

Expected result:

```text
Motion Spike
↓
Security Camera Activated
↓
Alert Generated
```

---

# Tech Stack

Frontend

* HTML
* CSS
* JavaScript

Backend

* Python
* Flask
* Flask-CORS

Concepts

* Neuromorphic Computing
* Event-Driven Processing
* Smart Agriculture
* Edge AI

---

# Team

Developed for Hackathon Participation under the Neuromorphism in IoT Theme by NeuroNova.
