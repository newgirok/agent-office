import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { HOST, readPorts } from "@agent-office/shared";

const ports = readPorts(process.env);

export default defineConfig({
  plugins: [react()],
  server: { host: HOST, port: ports.web, strictPort: true },
  preview: { host: HOST, port: ports.web, strictPort: true },
  define: {
    __AGENT_OFFICE_SERVER_PORT__: JSON.stringify(ports.server),
  },
});
