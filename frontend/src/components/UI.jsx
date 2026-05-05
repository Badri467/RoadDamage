// src/components/UI.jsx

import React from "react"

export const PageHeader = ({ icon, title, subtitle }) => (
  <div style={{ marginBottom: 20 }}>
    <h2>{icon} {title}</h2>
    <p style={{ color: "gray" }}>{subtitle}</p>
  </div>
)

export const Card = ({ children, style }) => (
  <div className="card" style={style}>
    {children}
  </div>
)

export const Btn = ({ children, onClick, loading, disabled }) => (
  <button onClick={onClick} disabled={disabled || loading}>
    {loading ? "Loading..." : children}
  </button>
)



export const Slider = ({ label, value, onChange }) => (
  <div>
    <label>{label}: {value}</label>
    <input
      type="range"
      min="0"
      max="1"
      step="0.01"
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
    />
  </div>
)

export const DetectionList = ({ detections }) => (
  <ul>
    {detections.map((d, i) => (
      <li key={i}>
        {d.label} ({(d.confidence * 100).toFixed(1)}%)
      </li>
    ))}
  </ul>
)

export const Toast = ({ message, type = "error" }) => {
  const colors = {
    success: "#22c55e",
    error: "#ef4444",
    info: "#3b82f6"
  }

  return (
    <div style={{
      padding: "10px",
      borderRadius: "8px",
      background: colors[type],
      color: "white",
      marginTop: "10px"
    }}>
      {message}
    </div>
  )
}

export const DropZone = ({ onFile }) => (
  <input type="file" onChange={(e) => onFile(e.target.files[0])} />
)