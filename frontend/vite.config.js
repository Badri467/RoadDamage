import { defineConfig } from "vite"
import react from "@vitejs/plugin-react"

export default defineConfig({
  plugins: [react()],
  server: {
  port: 3000,
  proxy: {
    "/detect": "http://localhost:8000",
    "/report": "http://localhost:8000",
    "/location": "http://localhost:8000",
    "/ws": {
      target: "ws://localhost:8000",
      ws: true
    }
  }
}
})