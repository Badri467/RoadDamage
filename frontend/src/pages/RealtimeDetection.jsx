import React, { useState, useRef, useEffect, useCallback } from 'react'
import axios from 'axios'
import { PageHeader, Card, Btn, Slider, DetectionList, Toast } from '../components/UI'

const API = 'http://localhost:8000'
const DETECTION_POLL_MS = 500

export default function RealtimeDetection() {
  const [running, setRunning]       = useState(false)
  const [confidence, setConfidence] = useState(0.30)
  const [detections, setDetections] = useState([])
  const [fps, setFps]               = useState(0)
  const [error, setError]           = useState(null)
  const [device, setDevice]         = useState(0)

  const imgRef      = useRef(null)
  const pollRef     = useRef(null)
  const fpsCountRef = useRef(0)
  const fpsTimerRef = useRef(null)

  // Update confidence live without restarting
  useEffect(() => {
    if (!running) return
    axios.post(`${API}/realtime/config`, { confidence }).catch(() => {})
  }, [confidence, running])

  const handleStart = async () => {
    setError(null)
    try {
      await axios.post(`${API}/start-webcam`, { device, confidence })
    } catch {
      setError('Could not start camera. Is the backend running on port 8000?')
      return
    }

    setRunning(true)
    fpsCountRef.current = 0

    // FPS counter via img onLoad events
    fpsTimerRef.current = setInterval(() => {
      setFps(fpsCountRef.current)
      fpsCountRef.current = 0
    }, 1000)

    // Poll detections JSON
    pollRef.current = setInterval(async () => {
      try {
        const res = await axios.get(`${API}/realtime/detections`)
        setDetections(res.data.detections || [])
      } catch {}
    }, DETECTION_POLL_MS)

    // Point img at MJPEG stream — browser handles it natively
    if (imgRef.current) {
      imgRef.current.src = `${API}/video_feed?device=${device}&conf=${confidence}&_=${Date.now()}`
    }
  }

  const handleStop = useCallback(async () => {
    clearInterval(pollRef.current)
    clearInterval(fpsTimerRef.current)
    if (imgRef.current) imgRef.current.src = ''
    setRunning(false)
    setFps(0)
    setDetections([])
    try { await axios.post(`${API}/stop-webcam`) } catch {}
  }, [])

  useEffect(() => () => { handleStop() }, [handleStop])

  return (
    <div>
      <PageHeader
        icon="📡"
        title="Real-time Detection"
        subtitle="Live MJPEG stream with YOLOv8 inference — smooth and lightweight"
      />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 24 }}>

        {/* Video */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <div style={{
            position: 'relative', background: '#000',
            borderRadius: 'var(--radius)', overflow: 'hidden',
            border: '1px solid var(--border)', minHeight: 400,
            display: 'flex', alignItems: 'center', justifyContent: 'center'
          }}>
            {/* MJPEG img — browser streams this natively, zero JS overhead */}
            <img
              ref={imgRef}
              alt="live feed"
              onLoad={() => fpsCountRef.current++}
              onError={() => running && setError('Feed interrupted. Try restarting.')}
              style={{ width: '100%', display: running ? 'block' : 'none', maxHeight: 500, objectFit: 'contain' }}
            />

            {!running && (
              <div style={{ color: 'var(--text-muted)', textAlign: 'center' }}>
                <div style={{ fontSize: 48, marginBottom: 8 }}>📷</div>
                <div style={{ fontSize: 13 }}>Press Start to open camera</div>
              </div>
            )}

            {running && (
              <>
                <div style={{ position: 'absolute', top: 12, left: 12, display: 'flex', gap: 8 }}>
                  <span className="badge badge-red" style={{ animation: 'pulse 1.5s infinite' }}>● LIVE</span>
                  <span className="badge" style={{
                    background: 'rgba(0,0,0,0.6)', color: '#fff',
                    border: '1px solid rgba(255,255,255,0.2)', fontFamily: 'var(--font-mono)'
                  }}>{fps} FPS</span>
                </div>
                <div style={{ position: 'absolute', top: 12, right: 12 }}>
                  <span className="badge badge-orange">
                    {detections.length} detection{detections.length !== 1 ? 's' : ''}
                  </span>
                </div>
              </>
            )}
          </div>

          {error && <Toast message={error} type="error" />}

          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {!running
              ? <Btn onClick={handleStart} variant="primary">▶ Start</Btn>
              : <Btn onClick={handleStop} variant="danger">⏹ Stop</Btn>
            }
            <select
              value={device}
              onChange={e => setDevice(parseInt(e.target.value))}
              disabled={running}
              style={{
                background: 'var(--surface2)', border: '1px solid var(--border)',
                color: 'var(--text)', padding: '8px 12px', borderRadius: 8, fontSize: 13
              }}
            >
              {[0, 1, 2].map(i => <option key={i} value={i}>Camera {i + 1}</option>)}
            </select>
          </div>
        </div>

        {/* Right panel */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card>
            <Slider label="Confidence Threshold" value={confidence} onChange={setConfidence} />
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>
              Updated live — no restart needed
            </p>
          </Card>

          <Card>
            <div style={{ marginBottom: 12, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14 }}>
              Live Detections
            </div>
            {running
              ? <DetectionList detections={detections} />
              : <div style={{ textAlign: 'center', padding: '20px 0', color: 'var(--text-muted)', fontSize: 13 }}>
                  <div style={{ fontSize: 28, marginBottom: 6 }}>📡</div>
                  Start to see live detections
                </div>
            }
          </Card>

          <Card>
            <div style={{ marginBottom: 12, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14 }}>Info</div>
            {[
              ['Protocol',   'MJPEG'],
              ['Actual FPS', running ? fps : '—'],
              ['Resolution', '640×480'],
              ['Infer size', '416×416'],
              ['Status',     running ? '🟢 Active' : '⚫ Idle'],
            ].map(([k, v]) => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                <span style={{ color: 'var(--text-muted)' }}>{k}</span>
                <span style={{ fontFamily: 'var(--font-mono)' }}>{v}</span>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </div>
  )
}