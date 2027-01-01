const USERNAME_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;

export function isValidGitHubUsername(value) {
  return typeof value === "string" && USERNAME_PATTERN.test(value);
}

export function summarizeRepositories(repositories) {
  if (!Array.isArray(repositories)) {
    throw new TypeError("Repositories must be an array.");
  }

  return repositories.reduce((totals, repository) => {
    const stars = Number(repository?.stargazers_count);
    const forks = Number(repository?.forks_count);

    totals.stars += Number.isFinite(stars) && stars > 0 ? stars : 0;
    totals.forks += Number.isFinite(forks) && forks > 0 ? forks : 0;
    totals.count += 1;

    return totals;
  }, { stars: 0, forks: 0, count: 0 });
}
