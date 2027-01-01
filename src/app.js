import { isValidGitHubUsername, summarizeRepositories } from "./metrics.js";

const API = "https://api.github.com";
const CACHE_TTL = 120_000;
const MAX_CACHE_ENTRIES = 50;
const cache = new Map();
let activeController = null;
let requestSequence = 0;

const form = document.querySelector("#lookup-form");
const usernameInput = document.querySelector("#username");
const statusText = document.querySelector("#status-text");
const statusNode = document.querySelector("#status");
const updatedAt = document.querySelector("#updated-at");
const profileNode = document.querySelector("#profile");
const metricsNode = document.querySelector("#metrics");
const repositoriesNode = document.querySelector("#repositories");
const pullRequestsNode = document.querySelector("#pull-requests");
const repoCountNode = document.querySelector("#repo-count");
const submitButton = form.querySelector('button[type="submit"]');

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasValidUserShape(user) {
  return isRecord(user)
    && typeof user.login === "string"
    && typeof user.html_url === "string"
    && Number.isInteger(user.public_repos)
    && user.public_repos >= 0
    && Number.isInteger(user.followers)
    && user.followers >= 0;
}

function hasValidRepositoryShape(repository) {
  return isRecord(repository)
    && typeof repository.name === "string"
    && typeof repository.html_url === "string";
}

function hasValidPullRequestShape(item) {
  return isRecord(item)
    && typeof item.title === "string"
    && typeof item.html_url === "string"
    && Number.isInteger(item.number)
    && typeof item.state === "string";
}

function setStatus(message, state = "ready") {
  statusText.textContent = message;
  statusNode.dataset.state = state;
}

function formatNumber(value) {
  return new Intl.NumberFormat("en").format(value ?? 0);
}

function relativeDate(value) {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
  if (days <= 0) return "Updated today";
  if (days === 1) return "Updated yesterday";
  if (days < 30) return `Updated ${days} days ago`;
  if (days < 365) return `Updated ${Math.floor(days / 30)} months ago`;
  return `Updated ${Math.floor(days / 365)} years ago`;
}

function safeExternalLink(url, label, className = "") {
  const link = document.createElement("a");
  let parsedUrl;

  try {
    parsedUrl = new URL(url);
  } catch {
    const fallback = document.createElement("span");
    fallback.textContent = label;
    fallback.className = className;
    return fallback;
  }

  if (parsedUrl.protocol !== "https:" || parsedUrl.hostname !== "github.com") {
    const fallback = document.createElement("span");
    fallback.textContent = label;
    fallback.className = className;
    return fallback;
  }

  link.href = parsedUrl.href;
  link.textContent = label;
  link.className = className;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

async function request(path, signal) {
  const cached = cache.get(path);
  if (cached && Date.now() - cached.time < CACHE_TTL) {
    cache.delete(path);
    cache.set(path, cached);
    return cached.value;
  }
  if (cached) cache.delete(path);

  const response = await fetch(`${API}${path}`, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    },
    signal
  });

  if (!response.ok) {
    let detail = "";
    try {
      const body = await response.json();
      detail = typeof body.message === "string" ? body.message : "";
    } catch {
      detail = "";
    }
    if (response.status === 404) throw new Error("GitHub user or resource was not found.");
    if (response.status === 403 && response.headers.get("x-ratelimit-remaining") === "0") {
      const reset = Number(response.headers.get("x-ratelimit-reset"));
      const wait = reset ? ` Try again after ${new Date(reset * 1000).toLocaleTimeString()}.` : "";
      throw new Error(`GitHub API rate limit reached.${wait}`);
    }
    if (response.status === 403) throw new Error("GitHub declined this request. The public API limit may have been reached.");
    throw new Error(detail || `GitHub API returned HTTP ${response.status}.`);
  }

  let value;
  try {
    value = await response.json();
  } catch {
    throw new Error("GitHub returned an unreadable response. Please retry.");
  }

  cache.set(path, { time: Date.now(), value });
  if (cache.size > MAX_CACHE_ENTRIES) {
    cache.delete(cache.keys().next().value);
  }
  return value;
}

function renderProfile(user) {
  const wrapper = document.createElement("div");
  wrapper.className = "profile-card";

  const avatar = document.createElement("img");
  avatar.className = "avatar";
  try {
    const avatarUrl = new URL(user.avatar_url);
    if (avatarUrl.protocol === "https:" && avatarUrl.hostname === "avatars.githubusercontent.com") {
      avatar.src = avatarUrl.href;
    }
  } catch {
    // Leave the avatar empty when GitHub does not provide a valid image URL.
  }
  avatar.alt = `${user.login} profile avatar`;
  avatar.width = 76;
  avatar.height = 76;
  avatar.loading = "lazy";

  const details = document.createElement("div");
  details.className = "profile-details";
  const name = document.createElement("h2");
  name.textContent = user.name || user.login;
  const login = document.createElement("p");
  login.className = "profile-login";
  login.textContent = `@${user.login}`;
  details.append(name, login);

  if (user.bio) {
    const bio = document.createElement("p");
    bio.className = "profile-bio";
    bio.textContent = user.bio;
    details.append(bio);
  }

  const link = safeExternalLink(user.html_url, "VIEW PROFILE ↗", "profile-link");
  wrapper.append(avatar, details, link);
  profileNode.replaceChildren(wrapper);
}

function renderMetrics(user, repos) {
  const totals = summarizeRepositories(repos);
  const metrics = [
    ["PUBLIC REPOSITORIES", formatNumber(user.public_repos), "Total reported by GitHub"],
    ["STARS (FETCHED)", formatNumber(totals.stars), `Across ${formatNumber(totals.count)} fetched repositories`],
    ["FORKS (FETCHED)", formatNumber(totals.forks), `Across ${formatNumber(totals.count)} fetched repositories`],
    ["FOLLOWERS", formatNumber(user.followers), "Public profile followers"]
  ];

  metricsNode.replaceChildren(...metrics.map(([label, value, foot]) => {
    const article = document.createElement("article");
    article.className = "metric";
    const title = document.createElement("span");
    title.className = "metric-label";
    title.textContent = label;
    const number = document.createElement("strong");
    number.textContent = value;
    const note = document.createElement("span");
    note.className = "metric-foot";
    note.textContent = foot;
    article.append(title, number, note);
    return article;
  }));
}

function renderRepositories(repos) {
  const sorted = [...repos]
    .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
    .slice(0, 8);
  repoCountNode.textContent = `${formatNumber(repos.length)} FETCHED`;

  if (!sorted.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No public repositories were found.";
    repositoriesNode.replaceChildren(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const repo of sorted) {
    const article = document.createElement("article");
    article.className = "repository-item";
    const main = document.createElement("div");
    main.className = "repository-main";
    const name = safeExternalLink(repo.html_url, repo.name, "repository-name");
    const description = document.createElement("p");
    description.className = "repository-description";
    description.textContent = repo.description || "No description provided.";
    main.append(name, description);

    const meta = document.createElement("div");
    meta.className = "repository-meta";
    const language = document.createElement("span");
    language.textContent = repo.language || "Other";
    const stars = document.createElement("span");
    stars.textContent = `★ ${formatNumber(repo.stargazers_count)}`;
    const forks = document.createElement("span");
    forks.textContent = `⑂ ${formatNumber(repo.forks_count)}`;
    const updated = document.createElement("span");
    updated.textContent = relativeDate(repo.updated_at);
    meta.append(language, stars, forks, updated);
    article.append(main, meta);
    fragment.append(article);
  }
  repositoriesNode.replaceChildren(fragment);
}

function renderPullRequests(items) {
  if (!items.length) {
    const empty = document.createElement("p");
    empty.className = "empty-state";
    empty.textContent = "No public pull requests found for this account.";
    pullRequestsNode.replaceChildren(empty);
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const item of items.slice(0, 8)) {
    const article = document.createElement("article");
    article.className = "activity-item";
    const title = safeExternalLink(item.html_url, item.title, "activity-title");
    const meta = document.createElement("p");
    meta.className = "activity-meta";
    const repoName = typeof item.repository_url === "string"
      ? item.repository_url.split("/").slice(-2).join("/") || "Repository unavailable"
      : "Repository unavailable";
    meta.textContent = `#${item.number} · ${repoName} · ${relativeDate(item.updated_at)}`;
    const state = document.createElement("span");
    state.className = "activity-state";
    state.textContent = item.pull_request?.merged_at ? "MERGED" : String(item.state || "unknown").toUpperCase();
    article.append(title, meta, state);
    fragment.append(article);
  }
  pullRequestsNode.replaceChildren(fragment);
}

function renderError(error) {
  const message = error instanceof Error ? error.message : "An unexpected error occurred.";
  setStatus(message, "error");
  const errorNode = document.createElement("p");
  errorNode.className = "error-state";
  errorNode.textContent = "No current profile data is available. Check the username or try again later.";
  profileNode.replaceChildren(errorNode);
  metricsNode.replaceChildren();
  repositoriesNode.replaceChildren();
  pullRequestsNode.replaceChildren();
  repoCountNode.textContent = "0 FETCHED";
}

async function analyze(username) {
  activeController?.abort();
  const controller = new AbortController();
  activeController = controller;
  const sequence = ++requestSequence;
  const timeout = window.setTimeout(() => controller.abort(), 12_000);

  setStatus(`Fetching public data for @${username}…`, "loading");
  updatedAt.textContent = "";
  submitButton.disabled = true;

  try {
    const encoded = encodeURIComponent(username);
    const [user, repos, pullRequests] = await Promise.all([
      request(`/users/${encoded}`, controller.signal),
      request(`/users/${encoded}/repos?type=owner&sort=updated&per_page=100&page=1`, controller.signal),
      request(`/search/issues?q=author:${encoded}+type:pr&sort=updated&order=desc&per_page=8`, controller.signal)
    ]);

    if (sequence !== requestSequence) return;
    if (!hasValidUserShape(user)
      || user.login.toLowerCase() !== username.toLowerCase()
      || !Array.isArray(repos)
      || !repos.every(hasValidRepositoryShape)
      || !Array.isArray(pullRequests.items)
      || !pullRequests.items.every(hasValidPullRequestShape)) {
      throw new Error("GitHub returned data in an unexpected format. Please retry.");
    }

    renderProfile(user);
    renderMetrics(user, repos);
    renderRepositories(repos);
    renderPullRequests(pullRequests.items);
    setStatus("Profile data loaded successfully.", "success");
    updatedAt.textContent = `UPDATED ${new Date().toLocaleTimeString()}`;
  } catch (error) {
    if (sequence !== requestSequence) return;
    controller.abort();
    if (error.name === "AbortError") {
      renderError(new Error("The request timed out. Check your connection and retry."));
    } else {
      renderError(error);
    }
  } finally {
    window.clearTimeout(timeout);
    if (sequence === requestSequence) {
      submitButton.disabled = false;
      activeController = null;
    }
  }
}

form.addEventListener("submit", event => {
  event.preventDefault();
  const username = usernameInput.value.trim();
  if (!isValidGitHubUsername(username)) {
    requestSequence += 1;
    activeController?.abort();
    activeController = null;
    submitButton.disabled = false;
    updatedAt.textContent = "";
    renderError(new Error("Enter a valid GitHub username."));
    return;
  }
  analyze(username);
});

analyze(usernameInput.value);
