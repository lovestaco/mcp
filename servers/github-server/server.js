const express = require("express");
const dotenv = require("dotenv");
const { TOOL_NAMES } = require("../../shared/mcp-schema");

dotenv.config();

const app = express();
const PORT = 4001;
const GITHUB_API_BASE = "https://api.github.com";
const DEFAULT_OWNER = "lovestaco";
const DEFAULT_REPO = "ragfolio";

app.use(express.json());

function createError(message, details = null) {
  return { message, details };
}

async function githubRequest(pathname) {
  const token = process.env.GITHUB_TOKEN;
  const headers = {
    Accept: "application/vnd.github+json",
    "User-Agent": "mcp-gateway-demo"
  };

  if (token && token !== "REPLACE_ME") {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${GITHUB_API_BASE}${pathname}`, { headers });
  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    throw createError("GitHub API request failed", {
      status: response.status,
      payload
    });
  }

  return payload;
}

function parseRepoUrl(repoUrl) {
  if (typeof repoUrl !== "string" || !repoUrl.trim()) return null;

  const cleaned = repoUrl.trim().replace(/\.git$/, "");
  const match = cleaned.match(/github\.com\/([^/]+)\/([^/]+)/i);
  if (!match) return null;

  return {
    owner: match[1],
    repo: match[2]
  };
}

function resolveRepoTarget(input = {}) {
  if (input.owner && input.repo) {
    return { owner: input.owner, repo: input.repo };
  }

  const fromUrl = parseRepoUrl(input.repoUrl);
  if (fromUrl) return fromUrl;

  return { owner: DEFAULT_OWNER, repo: DEFAULT_REPO };
}

async function handleTool(tool, input = {}) {
  const { owner, repo } = resolveRepoTarget(input);

  if (tool === "get_readme" || tool === TOOL_NAMES.GITHUB_GET_README) {
    const payload = await githubRequest(`/repos/${owner}/${repo}/readme`);
    const decoded = Buffer.from(payload.content || "", "base64").toString("utf8");
    return { content: decoded, path: payload.path, owner, repo };
  }

  if (tool === "get_latest_commit" || tool === TOOL_NAMES.GITHUB_GET_LATEST_COMMIT) {
    const commits = await githubRequest(`/repos/${owner}/${repo}/commits?per_page=1`);
    const latest = commits[0];
    return {
      owner,
      repo,
      sha: latest?.sha,
      message: latest?.commit?.message,
      author: latest?.commit?.author?.name,
      date: latest?.commit?.author?.date
    };
  }

  if (tool === "get_repo_files" || tool === TOOL_NAMES.GITHUB_GET_REPO_FILES) {
    const path = input.path || "";
    const encodedPath = path ? `/${encodeURIComponent(path)}` : "";
    const listing = await githubRequest(`/repos/${owner}/${repo}/contents${encodedPath}`);
    const files = Array.isArray(listing) ? listing : [listing];
    return {
      owner,
      repo,
      path,
      files: files.map((item) => ({
        name: item.name,
        type: item.type,
        size: item.size,
        path: item.path
      }))
    };
  }

  throw createError(`Unknown GitHub tool: ${tool}`);
}

app.post("/tool", async (req, res) => {
  const { tool, input } = req.body || {};

  if (!tool) {
    return res.json({ output: null, error: createError("Missing tool in request body") });
  }

  try {
    const output = await handleTool(tool, input || {});
    return res.json({ output, error: null });
  } catch (error) {
    return res.json({
      output: null,
      error: createError(error.message || "GitHub server error", error.details || null)
    });
  }
});

app.listen(PORT, () => {
  console.log(`[github-server] listening on port ${PORT}`);
});
