#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..");

function toEnvSegment(name) {
  return name
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .toUpperCase();
}

function parseBoolean(raw, fallback) {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const normalized = String(raw).trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(normalized)) return true;
  if (["0", "false", "no", "off"].includes(normalized)) return false;
  throw new Error(`Invalid boolean value "${raw}" (expected true/false/1/0)`);
}

function parseDotEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const result = {};
  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

function loadMergedEnv() {
  return {
    ...parseDotEnvFile(path.join(REPO_ROOT, ".env")),
    ...parseDotEnvFile(path.join(REPO_ROOT, ".env.local")),
    ...process.env,
  };
}

function resolveState(overrides = {}) {
  const manifestPath = path.join(REPO_ROOT, "features.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Missing manifest: ${manifestPath}`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const env = loadMergedEnv();

  const upstreamRepo = overrides.repo || env.T3CODE_REPO || manifest.upstream?.repo;
  const upstreamVersion = overrides.version || env.T3CODE_VERSION || manifest.upstream?.version;

  if (!upstreamRepo || !upstreamVersion) {
    throw new Error("Both upstream.repo and upstream.version must be configured in features.json.");
  }

  const features = [];
  for (const [id, entry] of Object.entries(manifest.features ?? {})) {
    const featureDir = path.join(REPO_ROOT, "features", id);
    const metaPath = path.join(featureDir, "feature.json");
    if (!fs.existsSync(metaPath)) {
      throw new Error(`Feature "${id}" declared in features.json is missing ${metaPath}`);
    }
    const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
    const featureEnvKey = `T3CF_FEATURE_${toEnvSegment(id)}`;
    const enabled = parseBoolean(env[featureEnvKey], Boolean(entry.enabled));

    const mergedOptions = {
      ...(meta.defaultOptions ?? {}),
      ...(entry.options ?? {}),
    };
    const resolvedOptions = {};
    for (const [optKey, optDefault] of Object.entries(mergedOptions)) {
      const optEnvKey = `T3CF_OPT_${toEnvSegment(id)}_${toEnvSegment(optKey)}`;
      if (typeof optDefault === "boolean") {
        resolvedOptions[optKey] = parseBoolean(env[optEnvKey], optDefault);
      } else {
        resolvedOptions[optKey] = env[optEnvKey] ?? optDefault;
      }
    }

    features.push({
      id,
      featureDir,
      meta,
      enabled,
      featureEnvKey,
      options: resolvedOptions,
    });
  }

  return {
    upstream: {
      repo: upstreamRepo,
      version: upstreamVersion,
    },
    features,
  };
}

function runGit(targetDir, args, { allowFailure = false } = {}) {
  const res = spawnSync("git", args, {
    cwd: targetDir,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (res.status !== 0 && !allowFailure) {
    const detail = (res.stderr || res.stdout || "").trim();
    throw new Error(`git ${args.join(" ")} failed in ${targetDir}:\n${detail}`);
  }
  return res;
}

function copyDirRecursive(srcDir, destDir) {
  if (!fs.existsSync(srcDir)) return 0;
  let copied = 0;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      fs.mkdirSync(destPath, { recursive: true });
      copied += copyDirRecursive(srcPath, destPath);
    } else {
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      fs.copyFileSync(srcPath, destPath);
      copied += 1;
    }
  }
  return copied;
}

function writeFeatureConfig(targetDir, feature) {
  const cfg = feature.meta.configTarget;
  if (!cfg?.file || !cfg?.exportName || !cfg?.typeName) return;

  const outPath = path.join(targetDir, cfg.file);
  const typeFields = Object.entries(feature.options)
    .map(([key, value]) => `  readonly ${key}: ${typeof value};`)
    .join("\n");
  const valueFields = Object.entries(feature.options)
    .map(([key, value]) => `  ${key}: ${JSON.stringify(value)},`)
    .join("\n");

  const content = [
    "// Auto-generated by t3code-frontend/scripts/lib/apply-features.mjs",
    `// Source: features.json + .env overrides for "${feature.id}"`,
    `export interface ${cfg.typeName} {`,
    typeFields,
    "}",
    "",
    `export const ${cfg.exportName}: ${cfg.typeName} = {`,
    valueFields,
    "};",
    "",
  ].join("\n");

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, content, "utf8");
}

function resetTargetRepo(targetDir) {
  runGit(targetDir, ["reset", "--hard", "HEAD"]);
  runGit(targetDir, ["clean", "-fd", "-e", "node_modules", "-e", "apps/*/node_modules", "-e", "packages/*/node_modules"]);
}

function parseArgs(argv) {
  const [command = "status", ...rest] = argv;
  const flags = {};
  for (let i = 0; i < rest.length; i += 1) {
    const token = rest[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = rest[i + 1];
      if (!next || next.startsWith("--")) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i += 1;
      }
    }
  }
  return { command, flags };
}

function printStatus(state) {
  console.log(`Upstream: ${state.upstream.repo} @ ${state.upstream.version}`);
  if (state.features.length === 0) {
    console.log("Features: (none configured)");
    return;
  }
  console.log("Features:");
  for (const feature of state.features) {
    const marker = feature.enabled ? "ON " : "OFF";
    console.log(`  [${marker}] ${feature.id} (${feature.meta.name})`);
    if (feature.enabled && Object.keys(feature.options).length > 0) {
      const opts = Object.entries(feature.options)
        .map(([k, v]) => `${k}=${v}`)
        .join(", ");
      console.log(`        options: ${opts}`);
    }
  }
}

function applyFeatures(state, targetDir, { skipReset = false } = {}) {
  if (!fs.existsSync(path.join(targetDir, ".git"))) {
    throw new Error(`Target directory is not a git repository: ${targetDir}`);
  }
  if (!skipReset) {
    resetTargetRepo(targetDir);
  }

  const appliedTests = [];
  for (const feature of state.features) {
    if (!feature.enabled) {
      console.log(`[skip]  ${feature.id} (disabled)`);
      continue;
    }

    const filesDir = path.join(feature.featureDir, feature.meta.filesDir ?? "files");
    const copiedCount = copyDirRecursive(filesDir, targetDir);
    writeFeatureConfig(targetDir, feature);

    for (const relPatch of feature.meta.patches ?? []) {
      const patchPath = path.join(feature.featureDir, relPatch);
      if (!fs.existsSync(patchPath)) {
        throw new Error(`Patch not found for "${feature.id}": ${patchPath}`);
      }
      const check = runGit(targetDir, ["apply", "--check", patchPath], { allowFailure: true });
      if (check.status !== 0) {
        throw new Error(
          `Patch "${relPatch}" for feature "${feature.id}" does not apply cleanly to ${targetDir}:\n${check.stderr || check.stdout}`,
        );
      }
      runGit(targetDir, ["apply", patchPath]);
    }

    for (const testFile of feature.meta.tests ?? []) {
      appliedTests.push(testFile);
    }

    const opts = Object.entries(feature.options)
      .map(([k, v]) => `${k}=${v}`)
      .join(", ");
    console.log(
      `[apply] ${feature.id}: ${copiedCount} file(s), ${(feature.meta.patches ?? []).length} patch(es)${opts ? ` (${opts})` : ""}`,
    );
  }

  return appliedTests;
}

function checkFeatures(state, targetDir) {
  if (!fs.existsSync(path.join(targetDir, ".git"))) {
    throw new Error(`Target directory is not a git repository: ${targetDir}`);
  }

  let hasFailure = false;
  for (const feature of state.features) {
    if (!feature.enabled) {
      console.log(`[SKIP] ${feature.id} (disabled)`);
      continue;
    }

    let ok = true;
    const errors = [];
    for (const relPatch of feature.meta.patches ?? []) {
      const patchPath = path.join(feature.featureDir, relPatch);
      const check = runGit(targetDir, ["apply", "--check", patchPath], { allowFailure: true });
      if (check.status !== 0) {
        ok = false;
        errors.push(`  ${relPatch}:\n${(check.stderr || check.stdout).trim()}`);
      }
    }

    if (ok) {
      console.log(`[PASS] ${feature.id}`);
    } else {
      hasFailure = true;
      console.log(`[FAIL] ${feature.id}`);
      for (const err of errors) console.log(err);
    }
  }

  if (hasFailure) {
    process.exitCode = 1;
  }
}

function main() {
  const { command, flags } = parseArgs(process.argv.slice(2));
  const state = resolveState({ version: flags.version, repo: flags.repo });

  if (command === "config") {
    const activeTests = state.features
      .filter((feature) => feature.enabled)
      .flatMap((feature) => feature.meta.tests ?? []);
    console.log(
      JSON.stringify({
        upstream: state.upstream,
        enabledFeatures: state.features.filter((f) => f.enabled).map((f) => f.id),
        tests: activeTests,
      }),
    );
    return;
  }

  if (command === "status") {
    printStatus(state);
    return;
  }

  if (command === "apply") {
    if (!flags.target) throw new Error("--target <dir> is required for apply");
    applyFeatures(state, path.resolve(flags.target), { skipReset: Boolean(flags["no-reset"]) });
    return;
  }

  if (command === "check") {
    if (!flags.target) throw new Error("--target <dir> is required for check");
    checkFeatures(state, path.resolve(flags.target));
    return;
  }

  throw new Error(`Unknown command "${command}". Expected: status | config | apply | check`);
}

try {
  main();
} catch (error) {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}
