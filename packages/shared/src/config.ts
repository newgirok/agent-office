export const HOST = "127.0.0.1" as const;

export const DEFAULT_PORTS = {
  server: 4280,
  web: 4281,
} as const;

export interface Ports {
  server: number;
  web: number;
}

const PORT_PATTERN = /^[0-9]+$/;

function readPort(
  env: Readonly<Record<string, string | undefined>>,
  name: string,
  defaultValue: number,
): number {
  const raw = env[name];
  if (raw === undefined || raw === "") {
    return defaultValue;
  }
  if (!PORT_PATTERN.test(raw) || Number(raw) < 1 || Number(raw) > 65535) {
    throw new Error(
      `${name} must be an integer between 1 and 65535, got ${JSON.stringify(raw)}`,
    );
  }
  return Number(raw);
}

export function readPorts(
  env: Readonly<Record<string, string | undefined>>,
): Ports {
  return {
    server: readPort(env, "AGENT_OFFICE_SERVER_PORT", DEFAULT_PORTS.server),
    web: readPort(env, "AGENT_OFFICE_WEB_PORT", DEFAULT_PORTS.web),
  };
}
