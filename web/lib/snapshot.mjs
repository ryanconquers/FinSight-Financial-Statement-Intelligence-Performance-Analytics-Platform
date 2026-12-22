// The saved copy of the API answers. scripts/build_snapshot.py makes the file.
// The website shows it when the live API is asleep or has no companies.

let saved;

/**
 * Behaves like fetch, but answers from the saved file. This way the answers go through
 * the same checks as answers from the live API.
 * @param {string} basePath
 * @param {typeof fetch} [fetchImpl]
 * @returns {typeof fetch}
 */
export function snapshotFetch(basePath, fetchImpl = globalThis.fetch) {
  return async (url) => {
    saved ??= fetchImpl(`${basePath}/snapshot.json`).then((response) => {
      if (!response.ok) throw new Error("The saved data file is missing.");
      return response.json();
    }).catch((error) => { saved = undefined; throw error; });
    const answers = await saved;
    const path = new URL(String(url)).pathname;
    return Object.hasOwn(answers, path)
      ? Response.json({ data: answers[path] })
      : Response.json({ error: { message: "This is not in the saved data." } }, { status: 404 });
  };
}
