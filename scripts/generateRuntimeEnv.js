const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

const projectRoot = path.resolve(__dirname, "..");
const envFiles = [
  ".env.local",
  ".env.development",
  ".env"
];

function readEnvValue(key) {
  if (process.env[key]) {
    return process.env[key];
  }
  for (const fileName of envFiles) {
    const filePath = path.join(projectRoot, fileName);
    if (!fs.existsSync(filePath)) {
      continue;
    }
    const result = dotenv.config({ path: filePath, override: false });
    if (!result.error && result.parsed && result.parsed[key]) {
      return result.parsed[key];
    }
  }
  return "";
}

function ensureConfigDir() {
  const configDir = path.join(projectRoot, "webapp", "config");
  fs.mkdirSync(configDir, { recursive: true });
  return configDir;
}

function writeRuntimeEnv(birthday) {
  const configDir = ensureConfigDir();
  const targetPath = path.join(configDir, "runtime-env.js");
  const sanitized = birthday ? String(birthday).trim() : "";
  const contentLines = [
    "window.__env = window.__env || {};",
    sanitized
      ? `window.__env.VITE_GLOBAL_BIRTHDAY = "${sanitized}";`
      : "window.__env.VITE_GLOBAL_BIRTHDAY = window.__env.VITE_GLOBAL_BIRTHDAY || \"\";"
  ];
  fs.writeFileSync(targetPath, contentLines.join("\n") + "\n", "utf8");
  return sanitized;
}

try {
  const birthday = readEnvValue("VITE_GLOBAL_BIRTHDAY");
  const valueWritten = writeRuntimeEnv(birthday);
  const logValue = valueWritten || "(empty)";
  console.log(`Generated runtime env: VITE_GLOBAL_BIRTHDAY=${logValue}`);
} catch (error) {
  console.warn("Failed to generate runtime env file:", error);
}
