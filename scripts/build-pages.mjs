import { spawn } from "node:child_process";
import { access, cp, mkdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const root = process.cwd();
const apiDir = path.join(root, "src/app/api");
const stash = path.join(root, ".api-stash");
const basePath = process.env.PAGES_BASE_PATH || "/rig-or-die";

async function exists(target) {
  try {
    await access(target);
    return true;
  } catch {
    return false;
  }
}

async function restoreApi() {
  if ((await exists(stash)) && !(await exists(apiDir))) {
    await rename(stash, apiDir);
  }
}

function run(command, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: "inherit",
      env: { ...process.env, ...env },
    });
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`${command} exited ${code}`))));
  });
}

await restoreApi();
await rename(apiDir, stash);
try {
  await run("npx", ["next", "build"], {
    PAGES_EXPORT: "1",
    NEXT_PUBLIC_BASE_PATH: basePath,
    NEXT_PUBLIC_STATIC: "1",
  });
  const outDir = path.join(root, "out");
  const dist = path.join(root, "dist-pages");
  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });
  await cp(outDir, dist, { recursive: true });
  await writeFile(path.join(dist, ".nojekyll"), "");
  console.log(`pages: wrote ${dist} with base path ${basePath}`);
} finally {
  await restoreApi();
}
