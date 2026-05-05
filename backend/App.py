import os
import json
import uuid
import smtplib
import logging
from io import BytesIO
from pathlib import Path
from datetime import datetime
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.mime.image import MIMEImage

import cv2
import numpy as np
import requests
from PIL import Image
from ultralytics import YOLO

from flask import Flask, request, jsonify, Response, send_file
from flask_cors import CORS
import base64

# ----------------------------------
# CONFIG
# ----------------------------------
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

MODEL_PATH = "./models/YOLO_CBAM_Att (1).pt"
CLASSES = ["Longitudinal Crack", "Transverse Crack", "Alligator Crack", "Potholes"]
DEFAULT_RECIPIENT = "thedynamo456@gmail.com"
SENDER_EMAIL = "bhanuhuman86@gmail.com"
SENDER_PASSWORD = "ngby qakk vbti zmga"

REPORTS_DIR = Path("./reports")
IMAGES_DIR = REPORTS_DIR / "images"
REPORTS_DIR.mkdir(exist_ok=True)
IMAGES_DIR.mkdir(exist_ok=True)

TEMP_DIR = Path("./temp")
TEMP_DIR.mkdir(exist_ok=True)

# ----------------------------------
# APP
# ----------------------------------
app = Flask(__name__)
CORS(app, origins="*", supports_credentials=True)

# ----------------------------------
# MODEL - load once at import time
# ----------------------------------
model = YOLO(MODEL_PATH)
logger.info("Model loaded.")

# ----------------------------------
# REALTIME CAMERA
# Exact same pattern as your reference Flask code.
# No threads, no locks — just VideoCamera + gen() + Response.
# ----------------------------------
camera = None

class VideoCamera:
    def __init__(self, device=0, conf=0.3):
        self.video = cv2.VideoCapture(device)
        self.video.set(cv2.CAP_PROP_FRAME_WIDTH, 640)
        self.video.set(cv2.CAP_PROP_FRAME_HEIGHT, 480)
        self.conf = conf
        self.frame_count = 0
        self.last_annotated = None
        self.last_detections = []

    def __del__(self):
        if self.video.isOpened():
            self.video.release()

    def get_frame(self):
        success, frame = self.video.read()
        if not success:
            return None, []

        self.frame_count += 1

        # Run YOLO every 3 frames; reuse last annotated on skipped frames
        if self.frame_count % 3 == 0:
            results = model.predict(frame, imgsz=416, conf=self.conf, verbose=False)
            self.last_annotated = results[0].plot()
            self.last_detections = [
                {
                    "label": CLASSES[int(b.cls[0])] if int(b.cls[0]) < len(CLASSES) else str(int(b.cls[0])),
                    "confidence": round(float(b.conf[0]), 4),
                    "box": [int(x) for x in b.xyxy[0].tolist()]
                }
                for r in results for b in r.boxes
            ]

        display = self.last_annotated if self.last_annotated is not None else frame
        ret, jpeg = cv2.imencode('.jpg', display, [cv2.IMWRITE_JPEG_QUALITY, 70])
        return jpeg.tobytes(), self.last_detections


def gen(cam):
    while True:
        frame, _ = cam.get_frame()
        if frame is None:
            break
        yield (b'--frame\r\n'
               b'Content-Type: image/jpeg\r\n\r\n' + frame + b'\r\n\r\n')


# ----------------------------------
# HELPERS
# ----------------------------------
def np_to_base64(img_bgr, quality=85):
    _, buf = cv2.imencode('.jpg', img_bgr, [cv2.IMWRITE_JPEG_QUALITY, quality])
    return base64.b64encode(buf).decode('utf-8')


def get_location():
    try:
        r = requests.get("https://ipapi.co/json/", timeout=5)
        d = r.json()
        return {
            "latitude": d.get("latitude"),
            "longitude": d.get("longitude"),
            "city": d.get("city"),
            "region": d.get("region"),
            "country": d.get("country_name"),
            "address": f"{d.get('city')}, {d.get('region')}, {d.get('country_name')}"
        }
    except Exception:
        return None


def send_email_report(report_id, detections, location, user_message, pil_image, recipient_email):
    try:
        msg = MIMEMultipart()
        msg["From"] = SENDER_EMAIL
        msg["To"] = recipient_email
        msg["Subject"] = f"Road Damage Report - {report_id}"

        detection_list = "<br>".join(
            [f"• {d['label']} (Confidence: {d['confidence']:.2%})" for d in detections]
        ) or "No damages detected"

        loc_info = "Location not available"
        if location:
            loc_info = (
                f"<strong>Address:</strong> {location.get('address','N/A')}<br>"
                f"<strong>Coordinates:</strong> {location.get('latitude','N/A')}, {location.get('longitude','N/A')}<br>"
                f"<strong>City:</strong> {location.get('city','N/A')}<br>"
                f"<strong>Region:</strong> {location.get('region','N/A')}"
            )

        user_section = ""
        if user_message and user_message.strip():
            user_section = f"""
            <h3 style="color:#2c5282;">Additional Notes:</h3>
            <p style="background:#f7fafc;padding:10px;border-left:4px solid #4299e1;">{user_message}</p>
            """

        html = f"""
        <html><body style="font-family:Arial,sans-serif;line-height:1.6;color:#333;">
        <div style="max-width:600px;margin:0 auto;padding:20px;">
            <h2 style="color:#e53e3e;border-bottom:2px solid #e53e3e;padding-bottom:10px;">🚨 Road Damage Report</h2>
            <div style="background:#fff5f5;padding:15px;border-radius:5px;margin:20px 0;">
                <p><strong>Report ID:</strong> {report_id}</p>
                <p><strong>Timestamp:</strong> {datetime.now().strftime("%Y-%m-%d %H:%M:%S")}</p>
            </div>
            <h3 style="color:#2c5282;">Detected Damages:</h3>
            <div style="background:#ebf8ff;padding:15px;border-radius:5px;margin:10px 0;">{detection_list}</div>
            <h3 style="color:#2c5282;">Location Details:</h3>
            <div style="background:#f0fff4;padding:15px;border-radius:5px;margin:10px 0;">{loc_info}</div>
            {user_section}
            <p style="margin-top:30px;color:#718096;font-size:12px;">Automated report from Road Damage Detection System.</p>
        </div></body></html>
        """

        msg.attach(MIMEText(html, "html"))
        buf = BytesIO()
        pil_image.save(buf, format="PNG")
        buf.seek(0)
        msg.attach(MIMEImage(buf.read(), name=f"{report_id}.png"))

        with smtplib.SMTP("smtp.gmail.com", 587) as server:
            server.starttls()
            server.login(SENDER_EMAIL, SENDER_PASSWORD)
            server.send_message(msg)

        return True, "Email sent successfully!"
    except Exception as e:
        return False, str(e)


# ----------------------------------
# ROUTES
# ----------------------------------

@app.route('/')
def root():
    return jsonify({"status": "Road Damage Detection API running (Flask)"})


# ── Image Detection ──────────────────────────────────────────

@app.route('/detect/image', methods=['POST'])
def detect_image():
    if 'file' not in request.files:
        return jsonify({"error": "No file"}), 400

    file = request.files['file']
    conf = float(request.form.get('confidence', 0.3))

    nparr = np.frombuffer(file.read(), np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    if img is None:
        return jsonify({"error": "Invalid image"}), 400

    results = model.predict(img, conf=conf, verbose=False)
    annotated = results[0].plot()
    detections = [
        {
            "class_id": int(b.cls[0]),
            "label": CLASSES[int(b.cls[0])] if int(b.cls[0]) < len(CLASSES) else str(int(b.cls[0])),
            "confidence": round(float(b.conf[0]), 4),
            "box": [int(x) for x in b.xyxy[0].tolist()]
        }
        for r in results for b in r.boxes
    ]

    return jsonify({
        "detections": detections,
        "annotated_image": np_to_base64(annotated),
        "original_image": np_to_base64(img)
    })


# ── Realtime MJPEG — same exact pattern as your reference code ──

@app.route('/start-webcam', methods=['POST'])
def start_webcam():
    global camera
    data = request.get_json(silent=True) or {}
    conf = float(data.get('confidence', 0.3))
    device = int(data.get('device', 0))
    if camera is None:
        camera = VideoCamera(device=device, conf=conf)
    else:
        camera.conf = conf
    return jsonify({"status": "started"})


@app.route('/stop-webcam', methods=['POST'])
def stop_webcam():
    global camera
    if camera is not None:
        camera.__del__()
        camera = None
    return jsonify({"status": "stopped"})


@app.route('/video_feed')
def video_feed():
    global camera
    if camera is None:
        conf = float(request.args.get('conf', 0.3))
        device = int(request.args.get('device', 0))
        camera = VideoCamera(device=device, conf=conf)
    return Response(gen(camera), mimetype='multipart/x-mixed-replace; boundary=frame')


@app.route('/realtime/detections')
def realtime_detections():
    global camera
    if camera is None:
        return jsonify({"detections": [], "running": False})
    _, dets = camera.get_frame()
    return jsonify({"detections": dets, "running": True})


@app.route('/realtime/config', methods=['POST'])
def realtime_config():
    global camera
    data = request.get_json(silent=True) or {}
    if camera:
        camera.conf = float(data.get('confidence', 0.3))
    return jsonify({"status": "updated"})


# ── Video Detection ──────────────────────────────────────────
# Uses SSE (Server-Sent Events) so processing runs in the request
# thread with no background threads at all.

video_jobs = {}

@app.route('/detect/video/start', methods=['POST'])
def start_video_job():
    if 'file' not in request.files:
        return jsonify({"error": "No file"}), 400

    file = request.files['file']
    conf = float(request.form.get('confidence', 0.3))

    job_id = str(uuid.uuid4())
    input_path  = str(TEMP_DIR / f"{job_id}_input.mp4")
    output_path = str(TEMP_DIR / f"{job_id}_output.mp4")
    file.save(input_path)

    video_jobs[job_id] = {
        "status": "queued",
        "progress": 0,
        "total": 0,
        "latest_frame": None,
        "output_path": None,
        "conf": conf,
        "input_path": input_path,
        "output_path_pending": output_path,
    }

    return jsonify({"job_id": job_id})


@app.route('/detect/video/process/<job_id>')
def process_video_stream(job_id):
    """
    SSE endpoint — frontend subscribes once, receives progress events.
    Processing happens right here in the request, no background threads.
    """
    job = video_jobs.get(job_id)
    if not job:
        return jsonify({"error": "Job not found"}), 404

    input_path  = job["input_path"]
    output_path = job["output_path_pending"]
    conf        = job["conf"]

    def generate():
        cap = cv2.VideoCapture(input_path)
        if not cap.isOpened():
            yield f"data: {json.dumps({'status': 'error'})}\n\n"
            return

        width  = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        fps    = cap.get(cv2.CAP_PROP_FPS) or 30
        total  = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

        video_jobs[job_id]["total"]  = total
        video_jobs[job_id]["status"] = "processing"

        fourcc = cv2.VideoWriter_fourcc(*"mp4v")
        writer = cv2.VideoWriter(output_path, fourcc, fps, (width, height))

        frame_idx  = 0
        last_ann   = None
        FRAME_SKIP = 4  # run YOLO every 4 frames on CPU

        while True:
            ret, frame = cap.read()
            if not ret:
                break

            frame_idx += 1

            if frame_idx % FRAME_SKIP == 0:
                results  = model.predict(frame, imgsz=416, conf=conf, verbose=False)
                last_ann = results[0].plot()

            writer.write(last_ann if last_ann is not None else frame)

            # Send progress + preview every 10 frames
            if frame_idx % 10 == 0:
                preview_b64 = None
                if last_ann is not None:
                    _, buf = cv2.imencode('.jpg', last_ann, [cv2.IMWRITE_JPEG_QUALITY, 60])
                    preview_b64 = base64.b64encode(buf).decode('utf-8')

                video_jobs[job_id]["progress"]     = frame_idx
                video_jobs[job_id]["latest_frame"] = preview_b64

                event = json.dumps({
                    "status":       "processing",
                    "progress":     frame_idx,
                    "total":        total,
                    "latest_frame": preview_b64
                })
                yield f"data: {event}\n\n"

        cap.release()
        writer.release()

        video_jobs[job_id].update({
            "status":      "done",
            "progress":    frame_idx,
            "output_path": output_path,
        })

        yield f"data: {json.dumps({'status': 'done', 'progress': frame_idx, 'total': total})}\n\n"

    return Response(
        generate(),
        mimetype='text/event-stream',
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
    )


@app.route('/detect/video/status/<job_id>')
def video_status(job_id):
    job = video_jobs.get(job_id)
    if not job:
        return jsonify({"error": "Job not found"}), 404
    return jsonify({
        "status":       job["status"],
        "progress":     job.get("progress", 0),
        "total":        job.get("total", 0),
        "latest_frame": job.get("latest_frame"),
        "detections":   job.get("detections", []),
    })


@app.route('/detect/video/download/<job_id>')
def download_video(job_id):
    job = video_jobs.get(job_id)
    if not job or job.get("status") != "done":
        return jsonify({"error": "Not ready"}), 404
    return send_file(
        job["output_path"],
        mimetype="video/mp4",
        as_attachment=True,
        download_name="RDD_Prediction.mp4"
    )


# ── Report ───────────────────────────────────────────────────

@app.route('/report/submit', methods=['POST'])
def submit_report():
    if 'file' not in request.files:
        return jsonify({"error": "No file"}), 400

    file       = request.files['file']
    conf       = float(request.form.get('confidence', 0.3))
    recipient  = request.form.get('recipient_email', '').strip()
    user_msg   = request.form.get('user_message', '')
    save_local = request.form.get('save_local', 'false').lower() == 'true'

    nparr = np.frombuffer(file.read(), np.uint8)
    img = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    if img is None:
        return jsonify({"error": "Invalid image"}), 400

    results   = model.predict(img, conf=conf, verbose=False)
    annotated = results[0].plot()
    detections = [
        {
            "class_id": int(b.cls[0]),
            "label": CLASSES[int(b.cls[0])] if int(b.cls[0]) < len(CLASSES) else str(int(b.cls[0])),
            "confidence": round(float(b.conf[0]), 4),
            "box": [int(x) for x in b.xyxy[0].tolist()]
        }
        for r in results for b in r.boxes
    ]

    report_id = f"RDD-{datetime.now().strftime('%Y%m%d-%H%M%S')}-{str(uuid.uuid4())[:8].upper()}"
    location  = get_location()
    pil_image = Image.fromarray(cv2.cvtColor(annotated, cv2.COLOR_BGR2RGB))

    email_to = recipient or DEFAULT_RECIPIENT
    email_success, email_msg = send_email_report(
        report_id, detections, location, user_msg, pil_image, email_to
    )

    json_path = img_path = None
    if save_local:
        metadata = {
            "report_id": report_id,
            "timestamp": datetime.now().isoformat(),
            "detections": detections,
            "location": location,
            "user_message": user_msg
        }
        json_path = str(REPORTS_DIR / f"{report_id}.json")
        img_path  = str(IMAGES_DIR  / f"{report_id}.png")
        with open(json_path, "w") as f:
            json.dump(metadata, f, indent=4)
        pil_image.save(img_path)

    return jsonify({
        "report_id":       report_id,
        "detections":      detections,
        "annotated_image": np_to_base64(annotated),
        "location":        location,
        "email_sent":      email_success,
        "email_message":   email_msg,
        "saved_json":      json_path,
        "saved_image":     img_path,
    })


@app.route('/location')
def location():
    loc = get_location()
    return jsonify(loc if loc else {"error": "Could not detect location"})


# ----------------------------------
# RUN
# ----------------------------------
if __name__ == '__main__':
    app.run(debug=False, host='0.0.0.0', port=8000, threaded=True, use_reloader=False)