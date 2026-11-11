import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { HOST, readPorts } from "@dumb-dumb-agent-office/shared";

const port = readPorts(process.env).web;

export default defineConfig({
  plugins: [react()],
  server: { host: HOST, port, strictPort: true },
  preview: { host: HOST, port, strictPort: true },
});
