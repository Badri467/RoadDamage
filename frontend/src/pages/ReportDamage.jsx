import React, { useState, useEffect } from 'react'
import axios from 'axios'
import { PageHeader, Card, Btn, Slider, DropZone, DetectionList, Toast } from '../components/UI'

export default function ReportDamage() {
  const [file, setFile] = useState(null)
  const [preview, setPreview] = useState(null)
  const [confidence, setConfidence] = useState(0.30)
  const [recipientEmail, setRecipientEmail] = useState('')
  const [userMessage, setUserMessage] = useState('')
  const [saveLocal, setSaveLocal] = useState(false)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState(null)
  const [error, setError] = useState(null)
  const [location, setLocation] = useState(null)

  // Fetch location on mount
  useEffect(() => {
    axios.get('/location').then(r => setLocation(r.data)).catch(() => {})
  }, [])

  const handleFile = (f) => {
    setFile(f)
    setPreview(URL.createObjectURL(f))
    setResult(null)
    setError(null)
  }

  const handleSubmit = async () => {
    if (!file) return
    setLoading(true); setError(null)
    try {
      const fd = new FormData()
      fd.append('file', file)
      fd.append('confidence', confidence)
      fd.append('recipient_email', recipientEmail)
      fd.append('user_message', userMessage)
      fd.append('save_local', saveLocal)
      const res = await axios.post('/report/submit', fd)
      setResult(res.data)
    } catch (e) {
      setError(e.response?.data?.detail || 'Submission failed.')
    } finally {
      setLoading(false)
    }
  }

  const handleDownloadImage = () => {
    const link = document.createElement('a')
    link.href = `data:image/jpeg;base64,${result.annotated_image}`
    link.download = `${result.report_id}.jpg`
    link.click()
  }

  const handleDownloadJSON = () => {
    const meta = {
      report_id: result.report_id,
      detections: result.detections,
      location: result.location,
      user_message: userMessage
    }
    const blob = new Blob([JSON.stringify(meta, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url; link.download = `${result.report_id}.json`; link.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <PageHeader icon="📋" title="Report Damage"
        subtitle="Detect road damage, generate a report, and send it via email" />

      <div style={{ display:'grid', gridTemplateColumns:'1fr 340px', gap:24 }}>
        {/* Left */}
        <div style={{ display:'flex', flexDirection:'column', gap:20 }}>
          {!preview ? (
            <DropZone onFile={handleFile} accept="image/png,image/jpeg" label="Upload road image to report" icon="🛣️" />
          ) : (
            <Card style={{ padding:0, overflow:'hidden' }}>
              <div style={{ display:'grid', gridTemplateColumns: result ? '1fr 1fr' : '1fr' }}>
                <div>
                  <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border)', fontSize:12, color:'var(--text-muted)', fontFamily:'var(--font-mono)' }}>
                    ORIGINAL
                  </div>
                  <img src={preview} alt="original" style={{ width:'100%', display:'block', maxHeight:360, objectFit:'contain', background:'#000' }} />
                </div>
                {result && (
                  <div style={{ borderLeft:'1px solid var(--border)' }}>
                    <div style={{ padding:'10px 16px', borderBottom:'1px solid var(--border)', fontSize:12, color:'var(--accent)', fontFamily:'var(--font-mono)' }}>
                      DETECTED
                    </div>
                    <img src={`data:image/jpeg;base64,${result.annotated_image}`} alt="detected"
                      style={{ width:'100%', display:'block', maxHeight:360, objectFit:'contain', background:'#000' }} />
                  </div>
                )}
              </div>
            </Card>
          )}

          {error && <Toast message={error} type="error" />}

          {result && (
            <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
              {result.email_sent
                ? <Toast message={`Email sent to ${recipientEmail || 'default recipient'}`} type="success" />
                : <Toast message={`Email failed: ${result.email_message}`} type="error" />
              }
              {result.saved_json && <Toast message={`Saved locally: ${result.saved_json}`} type="info" />}

              <div style={{ display:'flex', gap:10 }}>
                <Btn onClick={handleDownloadImage} variant="ghost">⬇️ Download Image</Btn>
                <Btn onClick={handleDownloadJSON} variant="ghost">⬇️ Download JSON</Btn>
                <Btn onClick={() => { setFile(null); setPreview(null); setResult(null) }} variant="ghost">🔄 New Report</Btn>
              </div>
            </div>
          )}
        </div>

        {/* Right */}
        <div style={{ display:'flex', flexDirection:'column', gap:16 }}>

          {/* Location */}
          {location && !location.error && (
            <Card style={{ background:'var(--green-dim)', border:'1px solid rgba(34,197,94,0.25)' }}>
              <div style={{ display:'flex', gap:8, alignItems:'flex-start' }}>
                <span>📍</span>
                <div>
                  <div style={{ fontWeight:600, fontSize:13, color:'var(--green)', marginBottom:2 }}>
                    Location Detected
                  </div>
                  <div style={{ fontSize:12, color:'var(--text-dim)' }}>{location.address}</div>
                  <div style={{ fontSize:11, color:'var(--text-muted)', fontFamily:'var(--font-mono)', marginTop:2 }}>
                    {location.latitude?.toFixed(4)}, {location.longitude?.toFixed(4)}
                  </div>
                </div>
              </div>
            </Card>
          )}

          <Card>
            <div style={{ display:'flex', flexDirection:'column', gap:16 }}>
              <Slider label="Confidence Threshold" value={confidence} onChange={setConfidence} />

              <div>
                <label style={{ fontSize:13, color:'var(--text-muted)', display:'block', marginBottom:6 }}>
                  📧 Recipient Email
                </label>
                <input
                  value={recipientEmail}
                  onChange={e => setRecipientEmail(e.target.value)}
                  placeholder="Leave blank for default"
                />
              </div>

              <div>
                <label style={{ fontSize:13, color:'var(--text-muted)', display:'block', marginBottom:6 }}>
                  📝 Additional Notes
                </label>
                <textarea
                  value={userMessage}
                  onChange={e => setUserMessage(e.target.value)}
                  placeholder="Severity, location details, other observations..."
                  style={{ height:80, resize:'vertical' }}
                />
              </div>

              <label style={{ display:'flex', gap:10, alignItems:'center', cursor:'pointer', fontSize:13, color:'var(--text-dim)' }}>
                <input
                  type="checkbox"
                  checked={saveLocal}
                  onChange={e => setSaveLocal(e.target.checked)}
                  style={{ width:16, height:16, accentColor:'var(--accent)' }}
                />
                Save report locally on server
              </label>
            </div>
          </Card>

          <Btn
            onClick={handleSubmit}
            disabled={!file}
            loading={loading}
            style={{ width:'100%', justifyContent:'center', padding:'12px' }}
          >
            {loading ? 'Submitting...' : '📤 Detect & Send Report'}
          </Btn>

          {result && (
            <Card>
              <div style={{ marginBottom:12, fontFamily:'var(--font-display)', fontWeight:700, fontSize:14 }}>
                Detection Results
              </div>
              <DetectionList detections={result.detections} />
              <div style={{ marginTop:12, paddingTop:12, borderTop:'1px solid var(--border)' }}>
                <div style={{ fontSize:11, color:'var(--text-muted)', fontFamily:'var(--font-mono)' }}>
                  REPORT ID
                </div>
                <div style={{ fontSize:12, color:'var(--text-dim)', fontFamily:'var(--font-mono)', marginTop:2 }}>
                  {result.report_id}
                </div>
              </div>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
