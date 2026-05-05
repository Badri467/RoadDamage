import React, { useState } from "react"
import ImageDetection from "./pages/ImageDetection"
import VideoDetection from "./pages/VideoDetection"
import RealtimeDetection from "./pages/RealtimeDetection"
import ReportDamage from "./pages/ReportDamage"

export default function App() {
  const [page, setPage] = useState("image")

  return (
    <div style={{ padding: 20 }}>
      <h1>🚧 Road Damage Detection</h1>

      <div style={{ marginBottom: 20 }}>
        <button onClick={() => setPage("image")}>Image</button>
        <button onClick={() => setPage("video")}>Video</button>
        <button onClick={() => setPage("realtime")}>Realtime</button>
        <button onClick={() => setPage("report")}>Report</button>
      </div>

      {page === "image" && <ImageDetection />}
      {page === "video" && <VideoDetection />}
      {page === "realtime" && <RealtimeDetection />}
      {page === "report" && <ReportDamage />}
    </div>
  )
}