// GitHub Commit share link analyzer
// Queries GitHub's public Commits API to expose commit author account, name, email, and avatar.

import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const GITHUB_HOSTS = new Set(['github.com', 'www.github.com']);

export default async function githubcommit(url) {
    try {
        const parsed = normalizeUrl(url, 'https://github.com');
        if (!parsed || !GITHUB_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid GitHub commit URL' };
        }

        const match = parsed.pathname.match(/^\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)\/(?:commit|pull\/\d+\/commits)\/([a-f0-9]{7,40})(?:\.patch|\.diff)?\/?$/i);
        if (!match) return { error: 'Only GitHub commit URLs (/<owner>/<repo>/commit/<sha> or PR commit URLs) are supported' };

        const [, owner, repo, sha] = match;
        const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(sha)}`;
        const { error, html } = await fetchHtml(apiUrl, {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'OSAINT/2.1',
        }, { allowedRedirectHosts: ['api.github.com'] });
        if (error) return { error: `GitHub Commit API request failed: ${error}` };

        const commit = JSON.parse(html);
        const ghAuthor = commit?.author || null;
        const gitAuthor = commit?.commit?.author || null;

        if (!ghAuthor?.login && !ghAuthor?.id && !gitAuthor?.name && !gitAuthor?.email) {
            return { error: 'GitHub commit response did not expose author identity metadata' };
        }

        return {
            data: compactData({
                user_id: ghAuthor?.id != null ? String(ghAuthor.id) : null,
                username: ghAuthor?.login,
                name: gitAuthor?.name,
                email: gitAuthor?.email,
                profile_url: ghAuthor?.html_url || (ghAuthor?.login ? `https://github.com/${ghAuthor.login}` : null),
                avatar_url: ghAuthor?.avatar_url,
                created_at: gitAuthor?.date ? String(gitAuthor.date).replace('T', ' ').slice(0, 19) : null,
                share_id: commit.sha ? commit.sha.slice(0, 12) : sha,
                share_type: 'commit',
                share_url: commit.html_url || parsed.toString(),
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
