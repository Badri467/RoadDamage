import React, { useState } from 'react'
import axios from 'axios'
import { PageHeader, Card, Btn, Slider, DropZone, DetectionList, Toast } from '../components/UI'

export default function ImageDetection() {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [confidence, setConfidence] = useState(0.30)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)

  const handleFile = (f) => {
    setFile(f)
    setPreview(URL.createObjectURL(f))
    setResult(null)
    setError(null)
  }

  const handleDetect = async () => {
    if (!file) return
    setLoading(true); setError(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('confidence', confidence)
      const res = await axios.post('/detect/image', fd)
      setResult(res.data)
    } catch (e) {
      setError(e.response?.data?.detail || 'Detection failed. Is the backend running?')
    } finally {
      setLoading(false)
    }
  }

  const handleDownload = () => {
    const link = document.createElement('a')
    link.href = `data:image/jpeg;base64,${result.annotated_image}`
    link.download = 'RDD_Prediction.jpg'
    link.click()
  }

  return (
    <div>
      <PageHeader icon="📷" title="Image Detection"
        subtitle="Upload a road image to detect damage using YOLOv8 + CBAM" />

      <div style={{ display:'grid', gridTemplateColumns:'1fr 340px', gap:24 }}>
        {/* Left col */}
        <div style={{ display:'flex', flexDirection:'column', gap:20 }}>

          {!preview ? (
            <DropZone
              onFile={handleFile}
              accept="image/png,image/jpeg"
              label="Drop a road image here"
              icon="🛣️"
            />
          ) : (
            <Card style={{ padding:0, overflow:'hidden' }}>
              <div style={{ display:'grid', gridTemplateColumns: result ? '1fr 1fr' : '1fr' }}>
                <div>
                  <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--border)', fontSize:12, color:'var(--text-muted)', fontFamily:'var(--font-mono)' }}>
                    ORIGINAL
                  </div>
                  <img src={preview} alt="original"
                    style={{ width:'100%', display:'block', maxHeight:400, objectFit:'contain', background:'#000' }} />
                </div>
                {result && (
                  <div style={{ borderLeft:'1px solid var(--border)' }}>
                    <div style={{ padding:'12px 16px', borderBottom:'1px solid var(--border)', fontSize:12, color:'var(--accent)', fontFamily:'var(--font-mono)' }}>
                      PREDICTIONS
                    </div>
                    <img
                      src={`data:image/jpeg;base64,${result.annotated_image}`}
                      alt="predictions"
                      style={{ width:'100%', display:'block', maxHeight:400, objectFit:'contain', background:'#000' }}
                    />
                  </div>
                )}
              </div>
            </Card>
          )}

          {error && <Toast message={error} type="error" />}

          <div style={{ display:'flex', gap:10 }}>
            <Btn onClick={handleDetect} loading={loading} disabled={!file}>
              {loading ? 'Detecting...' : '🔍 Run Detection'}
            </Btn>
            {result && (
              <Btn onClick={handleDownload} variant="ghost">
                ⬇️ Download
              </Btn>
            )}
            {preview && (
              <Btn onClick={() => { setFile(null); setPreview(null); setResult(null) }} variant="ghost">
                🗑️ Clear
              </Btn>
            )}
          </div>
        </div>

        {/* Right col */}
        <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
          <Card>
            <div style={{ marginBottom:20 }}>
              <Slider label="Confidence Threshold" value={confidence} onChange={setConfidence} />
              <p style={{ fontSize:12, color:'var(--text-muted)', marginTop:8 }}>
                Lower = more detections · Higher = fewer false positives
              </p>
            </div>
          </Card>

          {result && (
            <Card>
              <div style={{ marginBottom:14, display:'flex', alignItems:'center', justifyContent:'space-between' }}>
                <span style={{ fontFamily:'var(--font-display)', fontWeight:700, fontSize:15 }}>Detections</span>
                <span className="badge badge-orange">{result.detections.length} found</span>
              </div>
              <DetectionList detections={result.detections} />
            </Card>
          )}

          {!result && (
            <Card style={{ background:'var(--surface2)', border:'1px dashed var(--border)' }}>
              <div style={{ textAlign:'center', padding:'20px 0', color:'var(--text-muted)', fontSize:13 }}>
                <div style={{ fontSize:32, marginBottom:8 }}>🔍</div>
                Detection results will appear here
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
