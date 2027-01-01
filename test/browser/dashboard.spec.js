import { test, expect } from "@playwright/test";

const profile = {
  login: "Vanterion",
  name: "Vanterion",
  bio: "Public profile for testing",
  avatar_url: "https://avatars.githubusercontent.com/u/216883680?v=4",
  html_url: "https://github.com/Vanterion",
  public_repos: 2,
  followers: 7
};

const repositories = [
  {
    name: "insights",
    html_url: "https://github.com/Vanterion/vanteriongithubinsights",
    description: "Dashboard repository",
    language: "JavaScript",
    stargazers_count: 12,
    forks_count: 3,
    updated_at: "2027-01-01T10:00:00Z"
  },
  {
    name: "website",
    html_url: "https://github.com/Vanterion/portfolio-",
    description: null,
    language: null,
    stargazers_count: 4,
    forks_count: 1,
    updated_at: "2026-12-30T10:00:00Z"
  }
];

async function mockGitHub(page, options = {}) {
  await page.route("https://api.github.com/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith("/users/") && url.pathname.endsWith("/repos")) {
      await route.fulfill({ status: options.repoStatus || 200, json: options.repositories ?? repositories });
      return;
    }
    if (url.pathname === "/search/issues") {
      await route.fulfill({
        status: 200,
        json: {
          items: options.pullRequests || [{
            number: 8,
            title: "Improve dashboard tests",
            html_url: "https://github.com/Vanterion/vanteriongithubinsights/pull/8",
            repository_url: "https://api.github.com/repos/Vanterion/vanteriongithubinsights",
            updated_at: "2027-01-01T10:00:00Z",
            state: "open",
            pull_request: { merged_at: null }
          }]
        }
      });
      return;
    }
    const login = url.pathname.split("/").pop();
    await route.fulfill({
      status: options.profileStatus || 200,
      json: login === "Vanterion" ? profile : { ...profile, login, name: login }
    });
  });
}

test("loads profile, repository metrics and pull request activity", async ({ page }) => {
  await mockGitHub(page);
  await page.goto("/");
  await expect(page.locator("#status-text")).toHaveText("Profile data loaded successfully.");
  await expect(page.locator("#profile")).toContainText("@Vanterion");
  await expect(page.locator("#metrics")).toContainText("16");
  await expect(page.locator("#metrics")).toContainText("4");
  await expect(page.locator("#repositories")).toContainText("insights");
  await expect(page.locator("#repositories")).toContainText("12");
  await expect(page.locator("#pull-requests")).toContainText("Improve dashboard tests");
});

test("searches another valid username", async ({ page }) => {
  await mockGitHub(page);
  await page.goto("/");
  await expect(page.locator("#status-text")).toHaveText("Profile data loaded successfully.");
  await page.locator("#username").fill("octocat");
  await page.getByRole("button", { name: /analyze/i }).click();
  await expect(page.locator("#profile")).toContainText("@octocat");
});

test("rejects invalid usernames without starting a GitHub request", async ({ page }) => {
  let apiRequests = 0;
  await mockGitHub(page);
  page.on("request", request => {
    if (request.url().startsWith("https://api.github.com/")) apiRequests += 1;
  });
  await page.goto("/");
  await expect(page.locator("#status-text")).toHaveText("Profile data loaded successfully.");
  const initialCount = apiRequests;
  await page.locator("#username").fill("-invalid");
  await page.getByRole("button", { name: /analyze/i }).click();
  await expect(page.locator("#status-text")).toHaveText("Enter a valid GitHub username.");
  expect(apiRequests).toBe(initialCount);
  await expect(page.getByRole("button", { name: /analyze/i })).toBeEnabled();
});

test("renders API errors as text and keeps the form usable", async ({ page }) => {
  await mockGitHub(page, { profileStatus: 404 });
  await page.goto("/");
  await expect(page.locator("#status-text")).toHaveText("GitHub user or resource was not found.");
  await expect(page.getByRole("button", { name: /analyze/i })).toBeEnabled();
});

test("rejects malformed repository records without crashing the page", async ({ page }) => {
  await mockGitHub(page, { repositories: [null] });
  await page.goto("/");
  await expect(page.locator("#status-text")).toHaveText(
    "GitHub returned data in an unexpected format. Please retry."
  );
  await expect(page.getByRole("button", { name: /analyze/i })).toBeEnabled();
});

test("rejects malformed pull request records without crashing the page", async ({ page }) => {
  await mockGitHub(page, { pullRequests: [null] });
  await page.goto("/");
  await expect(page.locator("#status-text")).toHaveText(
    "GitHub returned data in an unexpected format. Please retry."
  );
  await expect(page.getByRole("button", { name: /analyze/i })).toBeEnabled();
});

test("does not overflow a narrow mobile viewport", async ({ page }) => {
  await mockGitHub(page);
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/");
  await expect(page.locator("#status-text")).toHaveText("Profile data loaded successfully.");
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport);
});

test("renders untrusted profile text without interpreting it as markup", async ({ page }) => {
  await page.route("https://api.github.com/**", async route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith("/repos")) {
      await route.fulfill({ status: 200, json: [{
        ...repositories[0],
        description: "<img src=x onerror=alert(1)>"
      }] });
    } else if (url.pathname === "/search/issues") {
      await route.fulfill({ status: 200, json: { items: [] } });
    } else {
      await route.fulfill({
        status: 200,
        json: { ...profile, name: "<script>alert(1)</script>", bio: "<b>not markup</b>" }
      });
    }
  });
  await page.goto("/");
  await expect(page.locator("#profile")).toContainText("<script>alert(1)</script>");
  await expect(page.locator("#repositories")).toContainText("<img src=x onerror=alert(1)>");
  await expect(page.locator("#profile script")).toHaveCount(0);
  await expect(page.locator("#repositories img")).toHaveCount(0);
});
