import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { parseCliArgs, resolveUpstream } from "./cli.js";
import { expandEnv, expandUpstream } from "./upstreamSchema.js";

describe("parseCliArgs", () => {
  it("parses --profile / --name / --version / --transport / --env and the `-- command args` tail", () => {
    const args = parseCliArgs([
      "--profile", "profile.yaml",
      "--name", "github",
      "--version", "0.1.0",
      "--transport", "stdio",
      "--env", "KEY=value",
      "--env", "OTHER=v=v",
      "--",
      "npx", "-y", "some-server",
    ]);
    expect(args).toMatchObject({
      profilePath: "profile.yaml",
      connectionName: "github",
      connectionVersion: "0.1.0",
      transport: "stdio",
      env: { KEY: "value", OTHER: "v=v" },
      command: "npx",
      commandArgs: ["-y", "some-server"],
    });
  });

  it("accepts --config as a back-compat alias for --profile", () => {
    expect(parseCliArgs(["--config", "cfg.yaml"])).toMatchObject({ profilePath: "cfg.yaml" });
  });

  it("parses --transport httpStream --url with --header", () => {
    const args = parseCliArgs([
      "--transport=httpStream",
      "--url=https://example.com/mcp",
      "--header", "Authorization: Bearer abc",
    ]);
    expect(args).toMatchObject({
      transport: "httpStream",
      url: "https://example.com/mcp",
      headers: { Authorization: "Bearer abc" },
    });
  });

  it("rejects unknown --transport values", () => {
    expect(() => parseCliArgs(["--transport", "magic"])).toThrow(/transport/);
  });
});

describe("resolveUpstream", () => {
  it("builds a stdio upstream from CLI args, substituting ${VAR}", async () => {
    const cli = parseCliArgs([
      "--transport", "stdio",
      "--env", "TOKEN=${MY_TOKEN}",
      "--",
      "tsx", "${SERVER_PATH}",
    ]);
    const upstream = await resolveUpstream(cli, { MY_TOKEN: "secret", SERVER_PATH: "/abs/path.ts" });
    expect(upstream).toEqual({
      type: "stdio",
      command: "tsx",
      args: ["/abs/path.ts"],
      env: { TOKEN: "secret" },
    });
  });

  it("rejects --transport stdio without a `-- <command>`", async () => {
    const cli = parseCliArgs(["--transport", "stdio"]);
    await expect(resolveUpstream(cli)).rejects.toThrow(/command/);
  });

  it("rejects --transport httpStream without --url", async () => {
    const cli = parseCliArgs(["--transport", "httpStream"]);
    await expect(resolveUpstream(cli)).rejects.toThrow(/url/);
  });

  it("loads an upstream from --upstream-json", async () => {
    const dir = await mkdtemp(join(tmpdir(), "app-cli-test-"));
    const path = join(dir, "upstream.json");
    await writeFile(
      path,
      JSON.stringify({ type: "stdio", command: "npx", args: ["-y", "thing"] }),
    );
    const cli = parseCliArgs(["--upstream-json", path]);
    const upstream = await resolveUpstream(cli);
    expect(upstream).toEqual({
      type: "stdio",
      command: "npx",
      args: ["-y", "thing"],
      env: undefined,
    });
  });

  it("returns null when neither --transport nor --upstream-json is supplied", async () => {
    const cli = parseCliArgs([]);
    expect(await resolveUpstream(cli)).toBeNull();
  });

  it("CLI flags win over --upstream-json", async () => {
    const dir = await mkdtemp(join(tmpdir(), "app-cli-test-"));
    const path = join(dir, "upstream.json");
    await writeFile(
      path,
      JSON.stringify({ type: "stdio", command: "from-file", args: [] }),
    );
    const cli = parseCliArgs([
      "--upstream-json", path,
      "--transport", "stdio",
      "--",
      "from-cli",
    ]);
    const upstream = await resolveUpstream(cli);
    expect(upstream).toMatchObject({ command: "from-cli" });
  });
});

describe("expandEnv", () => {
  it("substitutes ${VAR}", () => {
    expect(expandEnv("hi ${NAME}", { NAME: "alice" })).toBe("hi alice");
  });
  it("falls back to ${VAR:-default} when VAR is unset", () => {
    expect(expandEnv("${MISSING:-fallback}", {})).toBe("fallback");
  });
  it("returns empty string for unset ${VAR} without default", () => {
    expect(expandEnv("[${NOPE}]", {})).toBe("[]");
  });
  it("expandUpstream walks all string values", () => {
    const out = expandUpstream(
      {
        type: "stdio",
        command: "${CMD}",
        args: ["${A}", "static"],
        env: { K: "${V:-d}" },
      },
      { CMD: "node", A: "x.js" },
    );
    expect(out).toEqual({
      type: "stdio",
      command: "node",
      args: ["x.js", "static"],
      env: { K: "d" },
    });
  });
});
