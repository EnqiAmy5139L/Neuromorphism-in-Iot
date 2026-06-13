# ═══════════════════════════════════════════════════════════
# NeuroGrow AI — Backend Server
# Flask App with Gemini API Neuromorphic LIF Core Integration
# ═══════════════════════════════════════════════════════════

import os
import sys
import time
import random
import json
import signal
import threading
import requests
from flask import Flask, jsonify, request
from flask_cors import CORS
import google.generativeai as genai

# ─── GEMINI API KEY CONFIGURATION ───
# Paste your Gemini API Key directly below, or set the GEMINI_API_KEY environment variable.
GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "YOUR_GEMINI_API_KEY_HERE")

# Configure Google Generative AI SDK
if GEMINI_API_KEY and GEMINI_API_KEY != "YOUR_GEMINI_API_KEY_HERE":
    genai.configure(api_key=GEMINI_API_KEY)
    print("[SUCCESS] Gemini API configured with provided key.")
else:
    print("[WARNING] GEMINI_API_KEY is not set. Backend will run in LOCAL FALLBACK mode.")

app = Flask(__name__)
# Enable CORS for all routes (allows localhost frontend polling)
CORS(app)

# ─── STATE MANAGEMENT ───
state_lock = threading.Lock()
current_data = {
    "temperature": 24,
    "moisture": 50,
    "camera_motion": False,
    "neuron_potential": 15,
    "system_state": "sleep",
    "pump_active": False,
    "camera_active": False
}

simulation_ticks = 0
env_anomaly_ticks_left = 0
pir_anomaly_ticks_left = 0

# Graceful shutdown event
shutdown_event = threading.Event()

# Persistent actuator states (ticks)
pump_active_ticks = 0
camera_active_ticks = 0
system_spike_ticks = 0

# Initial delays
ticks_until_next_env_anomaly = 4 # ~20 seconds
ticks_until_next_pir_anomaly = 12 # exactly 1 minute (12 ticks * 5s)

# ─── AI SENSOR DATA GENERATOR (GEMINI / LOCAL FALLBACK) ───
def generate_sensors_with_ai(tick_count, scenario):
    """
    Uses Gemini API to act as an environmental weather/breach simulator
    and generate data streams. Falls back to deterministic model if key is missing.
    """
    prompt = f"""
    You are an AI Environmental Simulator for a smart farm edge node.
    Your task is to generate realistic farm sensor readings matching a specific scenario.

    --- CONTROLS ---
    - Temperature range: 20 to 45°C
    - Soil Moisture range: 10% to 80% VWC
    - Camera Motion: True (intruder detected) or False (normal)
    
    --- SCENARIO ---
    Current Scenario: {scenario} (Time step tick: {tick_count})

    Return a valid JSON object matching this schema:
    {{
      "temperature": int,
      "moisture": int,
      "camera_motion": boolean
    }}
    """
    
    if GEMINI_API_KEY and GEMINI_API_KEY != "YOUR_GEMINI_API_KEY_HERE":
        try:
            model = genai.GenerativeModel('gemini-1.5-flash')
            response = model.generate_content(
                prompt,
                generation_config={"response_mime_type": "application/json"}
            )
            result = json.loads(response.text.strip())
            return int(result["temperature"]), int(result["moisture"]), bool(result["camera_motion"])
        except Exception as e:
            print(f"[AI GENERATOR FALLBACK] {e}")
            
    return generate_sensors_local_sim(tick_count, scenario)

def generate_sensors_local_sim(tick_count, scenario):
    if "drought" in scenario:
        return 42, 18, False 
    elif "breach" in scenario:
        return 26, 45, True  
    else:
        temp = 22 + (tick_count % 5) * 0.8
        moisture = 55 - (tick_count % 7) * 2
        return int(temp), int(moisture), False

# ─── NEUROMORPHIC EVALUATION ENGINE (GEMINI / LOCAL FALLBACK) ───
def evaluate_sensors_with_gemini(moisture, temp, motion, prev_potential):
    prompt = f"""
    You are a Neuromorphic Processor executing a Leaky Integrate-and-Fire (LIF) model for an edge agricultural device.
    Your task is to integrate environmental sensor data and compute the membrane potential.

    --- CONTROLS ---
    - Rest Potential: 15mV
    - Threshold: 80mV
    - Inputs Integration rules:
        - If moisture is critically dry (<30%), add +35mV.
        - If temperature is overheat (>35°C), add +25mV.
        - If camera_motion is True, add +50mV.
        - If no sensors are critical, leak (decay) the membrane potential by 15mV towards rest.
    - Firing Rules:
        - If membrane potential meets or exceeds the 80mV threshold, fire an action potential.
        - Set system_state to 'spike' when firing. Reset potential back to 15mV after spike (refractory).
        - Otherwise, system_state is 'sleep'.

    --- CURRENT STATE ---
    - Previous Potential: {prev_potential}mV
    - New Sensor Readings:
        - Soil Moisture: {moisture}%
        - Temperature: {temp}°C
        - Camera Motion: {motion}

    Analyze the readings and calculate the new membrane potential (0 to 100).
    Return a valid JSON object matching this schema:
    {{
      "neuron_potential": int,
      "system_state": "sleep" | "spike"
    }}
    """
    
    # Bypassing slow LLM network request for instant spike detection
    # if GEMINI_API_KEY and GEMINI_API_KEY != "YOUR_GEMINI_API_KEY_HERE":
    #     try:
    #         model = genai.GenerativeModel('gemini-1.5-flash')
    #         response = model.generate_content(
    #             prompt,
    #             generation_config={"response_mime_type": "application/json"}
    #         )
    #         result = json.loads(response.text.strip())
    #         return int(result["neuron_potential"]), str(result["system_state"]).lower()
    #     except Exception as e:
    #         print(f"[AI DECISION FALLBACK] {e}")
            
    return evaluate_sensors_local(moisture, temp, motion, prev_potential)

def evaluate_sensors_local(moisture, temp, motion, prev_potential):
    potential = prev_potential
    integrated = False
    
    if moisture < 30:
        potential += 35
        integrated = True
    if temp > 35:
        potential += 25
        integrated = True
    if motion:
        potential += 50
        integrated = True
        
    if not integrated:
        potential = max(15, potential - 15)
        
    if potential >= 80:
        system_state = "spike"
        potential = 15
    else:
        system_state = "sleep"
        potential = min(potential, 99)
        
    return potential, system_state

# ─── BACKGROUND SIMULATION LOOP ───
def sensor_simulation_loop():
    global simulation_ticks, env_anomaly_ticks_left, pir_anomaly_ticks_left
    global ticks_until_next_env_anomaly, ticks_until_next_pir_anomaly
    print("[SYSTEM] AI Sensor Generator loop started.")
    shutdown_event.wait(2.0)
    
    while not shutdown_event.is_set():
        try:
            simulation_ticks += 1
            
            # Environmental Anomaly Logic (Drought)
            if env_anomaly_ticks_left > 0:
                env_anomaly_ticks_left -= 1
                env_scenario = "sudden hot drought spell"
            else:
                env_scenario = "normal crop growth drift"
                if ticks_until_next_env_anomaly > 0:
                    ticks_until_next_env_anomaly -= 1
                else:
                    env_anomaly_ticks_left = 3
                    ticks_until_next_env_anomaly = random.randint(15, 20)
            
            # PIR Motion Anomaly Logic (Breach - Every minute independently)
            if pir_anomaly_ticks_left > 0:
                pir_anomaly_ticks_left -= 1
                pir_active = True
            else:
                pir_active = False
                if ticks_until_next_pir_anomaly > 0:
                    ticks_until_next_pir_anomaly -= 1
                else:
                    pir_anomaly_ticks_left = 3
                    ticks_until_next_pir_anomaly = 12 # 60 seconds (12 * 5s)

            temp, moisture, _ = generate_sensors_with_ai(simulation_ticks, env_scenario)
            motion = pir_active
            
            payload = {
                "temperature": temp,
                "moisture": moisture,
                "camera_motion": motion
            }
            
            requests.post("http://127.0.0.1:3000/api/ingest", json=payload, timeout=4)
            
        except Exception as e:
            print(f"[SIMULATION THREAD ERROR] Could not post to /api/ingest: {e}")
            
        shutdown_event.wait(5.0)

# ─── API ENDPOINTS ───
@app.route('/api/ingest', methods=['POST'])
def ingest_data():
    global current_data, pump_active_ticks, camera_active_ticks, system_spike_ticks
    try:
        payload = request.get_json()
        temp = int(payload["temperature"])
        moisture = int(payload["moisture"])
        motion = bool(payload["camera_motion"])
    except Exception as e:
        return jsonify({"status": "error", "message": "Invalid format or missing fields"}), 400
        
    with state_lock:
        # Decrement persistent states
        if pump_active_ticks > 0: pump_active_ticks -= 1
        if camera_active_ticks > 0: camera_active_ticks -= 1
        if system_spike_ticks > 0: system_spike_ticks -= 1

        prev_potential = current_data["neuron_potential"]
        is_spiking = system_spike_ticks > 0
        
    # Only integrate if we are not in a prolonged refractory/spike state
    if not is_spiking:
        new_potential, system_state = evaluate_sensors_with_gemini(moisture, temp, motion, prev_potential)
        new_potential = max(0, min(100, new_potential))
    else:
        # Maintain refractory/active spike state
        new_potential = 15
        system_state = "spike"

    with state_lock:
        if system_state == "spike" and not is_spiking:
            # Persist the spike event for 3 ticks (15 seconds)
            system_spike_ticks = 3
            if moisture < 30 or temp > 35:
                pump_active_ticks = 3
                print("  [ACTION] [PUMP] Spike detected on Agriculture Core: Triggering water pumps...")
            if motion:
                camera_active_ticks = 3
                print("  [ACTION] [SECURITY] Spike detected on Security Core: Activating heavy CNN security models...")

        # Output states to frontend
        current_data = {
            "temperature": temp,
            "moisture": moisture,
            "camera_motion": motion,
            "neuron_potential": new_potential,
            "system_state": "spike" if system_spike_ticks > 0 else "sleep",
            "pump_active": pump_active_ticks > 0,
            "camera_active": camera_active_ticks > 0
        }
        
        print(f"\n[AI DATA INGEST] Temp: {temp}C | Moist: {moisture}% | Motion: {motion} | Potential: {new_potential}mV | State: {current_data['system_state'].upper()}")
                
    return jsonify({"status": "success", "data": current_data})

@app.route('/api/status', methods=['GET'])
def get_status():
    with state_lock:
        return jsonify(current_data)

# ─── MAIN EXECUTION ───
if __name__ == '__main__':
    def signal_handler(sig, frame):
        print("\n[SYSTEM] Shutting down gracefully...")
        shutdown_event.set()
        sys.exit(0)

    signal.signal(signal.SIGINT, signal_handler)
    signal.signal(signal.SIGTERM, signal_handler)

    sim_thread = threading.Thread(target=sensor_simulation_loop)
    sim_thread.daemon = True
    sim_thread.start()
    
    print("[SYSTEM] Starting Flask server on port 3000...")
    print("[SYSTEM] Press Ctrl+C to stop.")
    app.run(host='127.0.0.1', port=3000, debug=False)
