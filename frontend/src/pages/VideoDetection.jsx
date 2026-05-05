import React, { useState, useRef, useEffect } from 'react'
import axios from 'axios'
import { PageHeader, Card, Btn, Slider, DropZone, DetectionList, Toast } from '../components/UI'

const API = 'http://localhost:8000'

export default function VideoDetection() {
  const [file, setFile]             = useState(null)
  const [confidence, setConfidence] = useState(0.30)
  const [jobId, setJobId]           = useState(null)
  const [status, setStatus]         = useState(null)
  const [progress, setProgress]     = useState(0)
  const [total, setTotal]           = useState(0)
  const [latestFrame, setLatestFrame] = useState(null)
  const [error, setError]           = useState(null)

  const sseRef = useRef(null)

  const clearJob = () => {
    if (sseRef.current) { sseRef.current.close(); sseRef.current = null }
    setJobId(null); setStatus(null); setProgress(0); setTotal(0)
    setLatestFrame(null); setError(null)
  }

  const handleProcess = async () => {
    if (!file) return
    clearJob()
    setError(null)
    setStatus('uploading')

    // 1. Upload file, get job_id
    let id
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('confidence', confidence)
      const res = await axios.post(`${API}/detect/video/start`, fd)
      id = res.data.job_id
      setJobId(id)
      setStatus('queued')
    } catch (e) {
      setError(e.response?.data?.detail || 'Failed to upload video.')
      setStatus(null)
      return
    }

    // 2. Subscribe to SSE stream — backend processes & pushes progress events
    const sse = new EventSource(`${API}/detect/video/process/${id}`)
    sseRef.current = sse

    sse.onmessage = (e) => {
      const data = JSON.parse(e.data)
      setStatus(data.status)
      setProgress(data.progress || 0)
      setTotal(data.total || 0)
      if (data.latest_frame) setLatestFrame(data.latest_frame)
      if (data.status === 'done' || data.status === 'error') {
        sse.close()
        sseRef.current = null
      }
    }

    sse.onerror = () => {
      setError('Lost connection to backend.')
      sse.close()
      sseRef.current = null
    }
  }

  const handleDownload = () => window.open(`${API}/detect/video/download/${jobId}`, '_blank')

  useEffect(() => () => { if (sseRef.current) sseRef.current.close() }, [])

  const pct = total > 0 ? Math.round((progress / total) * 100) : 0
  const busy = status === 'uploading' || status === 'queued' || status === 'processing'

  return (
    <div>
      <PageHeader icon="🎬" title="Video Detection"
        subtitle="Process a video file to detect road damage frame by frame" />

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 24 }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>

          {!file ? (
            <DropZone onFile={setFile} accept="video/mp4" label="Drop an MP4 video here" icon="🎥" />
          ) : (
            <Card style={{ padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                  {file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB
                </span>
                {status === 'done' && <span className="badge badge-green">✓ Done</span>}
                {busy && <span className="badge badge-orange">Processing</span>}
              </div>

              <div style={{ background: '#000', minHeight: 300, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
                {latestFrame ? (
                  <img
                    src={`data:image/jpeg;base64,${latestFrame}`}
                    alt="preview"
                    style={{ width: '100%', display: 'block', maxHeight: 420, objectFit: 'contain' }}
                  />
                ) : (
                  <div style={{ color: 'var(--text-muted)', textAlign: 'center' }}>
                    <div style={{ fontSize: 36, marginBottom: 8 }}>🎬</div>
                    <div style={{ fontSize: 13 }}>
                      {status === 'uploading' ? 'Uploading...' :
                       status === 'queued'    ? 'Starting...' :
                       'Preview will appear during processing'}
                    </div>
                  </div>
                )}
                {busy && (
                  <div style={{ position: 'absolute', top: 12, right: 12 }}>
                    <span className="badge badge-orange" style={{ animation: 'pulse 2s infinite' }}>● PROCESSING</span>
                  </div>
                )}
              </div>

              {busy && (
                <div style={{ padding: '16px 20px', borderTop: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                    <span style={{ fontSize: 12, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                      {status === 'uploading' ? 'Uploading...' : `Frame ${progress} / ${total}`}
                    </span>
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, color: 'var(--accent)' }}>{pct}%</span>
                  </div>
                  <div style={{ background: 'var(--surface3)', borderRadius: 99, height: 6, overflow: 'hidden' }}>
                    <div style={{
                      height: '100%', borderRadius: 99, transition: 'width 0.4s ease',
                      background: 'linear-gradient(90deg,var(--accent),#fbbf24)',
                      width: `${pct}%`
                    }} />
                  </div>
                </div>
              )}
            </Card>
          )}

          {error && <Toast message={error} type="error" />}
          {status === 'done' && <Toast message="Video processed successfully!" type="success" />}

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <Btn onClick={handleProcess} disabled={!file || busy} loading={busy}>
              {status === 'uploading' ? 'Uploading...' :
               busy ? 'Processing...' : '▶ Process Video'}
            </Btn>
            {status === 'done' && (
              <Btn onClick={handleDownload} variant="green">⬇️ Download Result</Btn>
            )}
            {file && (
              <Btn onClick={() => { setFile(null); clearJob() }} variant="ghost">🗑️ Clear</Btn>
            )}
          </div>
        </div>

        {/* Right panel */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <Card>
            <Slider label="Confidence Threshold" value={confidence} onChange={setConfidence} />
            <p style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 8 }}>
              Applied to every processed frame
            </p>
          </Card>

          <Card>
            <div style={{ marginBottom: 16, fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: 14 }}>Stats</div>
            {[
              ['Total Frames', total > 0 ? total : '—'],
              ['Processed',    progress > 0 ? progress : '—'],
              ['Progress',     total > 0 ? `${pct}%` : '—'],
              ['Status',       status || 'idle'],
            ].map(([k, v]) => (
              <div key={k} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, marginBottom: 6 }}>
                <span style={{ color: 'var(--text-muted)' }}>{k}</span>
                <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text)' }}>{v}</span>
              </div>
            ))}
          </Card>
        </div>
      </div>
    </div>
  )
}