// Scratch shared project analyzer
// Queries Scratch's public project API to expose the creator's username, ID, and avatar.

import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const SCRATCH_HOSTS = new Set(['scratch.mit.edu', 'www.scratch.mit.edu']);

export default async function scratch(url) {
    try {
        const parsed = normalizeUrl(url, 'https://scratch.mit.edu');
        if (!parsed || !SCRATCH_HOSTS.has(parsed.hostname.toLowerCase())) {
            return { error: 'Invalid Scratch project URL' };
        }

        const match = parsed.pathname.match(/^\/projects\/(\d{1,15})(?:\/(?:editor|fullscreen|embed)?)?\/?$/i);
        if (!match) return { error: 'Only Scratch /projects/<id> share URLs are supported' };

        const projectId = match[1];
        const { error, html } = await fetchHtml(`https://api.scratch.mit.edu/projects/${encodeURIComponent(projectId)}`, {
            Accept: 'application/json',
        }, { allowedRedirectHosts: ['api.scratch.mit.edu'] });
        if (error) return { error: `Scratch API request failed: ${error}` };

        const project = JSON.parse(html);
        const author = project?.author;
        if (!author || (!author.username && !author.id)) {
            return { error: 'Scratch project does not expose author identity' };
        }

        const images = author.profile?.images || {};
        const avatar = images['90x90'] || images['60x60'] || images['55x55'] || null;

        return {
            data: compactData({
                user_id: author.id != null ? String(author.id) : null,
                username: author.username,
                profile_url: author.username ? `https://scratch.mit.edu/users/${encodeURIComponent(author.username)}/` : null,
                avatar_url: avatar,
                created_at: author.history?.joined ? String(author.history.joined).replace('T', ' ').slice(0, 19) : null,
                title: project.title,
                share_id: String(project.id || projectId),
                share_type: 'project-share',
                share_url: `https://scratch.mit.edu/projects/${projectId}/`,
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
