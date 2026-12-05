// Discord invite & server template link analyzer
// Supports discord.gg, discord.com/invite, discord.new, and discord.com/template links.
// Uses Discord's public invite & guild template APIs to extract inviter/creator identity.

import { compactData, fetchHtml, normalizeUrl } from './_helpers.js';

const DISCORD_INVITE_HOSTS = new Set([
    'discord.gg',
    'discord.com',
    'www.discord.com',
    'ptb.discord.com',
    'canary.discord.com',
    'discordapp.com',
    'www.discordapp.com',
]);

const DISCORD_TEMPLATE_HOSTS = new Set([
    'discord.new',
    'discord.com',
    'www.discord.com',
    'ptb.discord.com',
    'canary.discord.com',
    'discordapp.com',
    'www.discordapp.com',
]);

function snowflakeCreatedAt(id) {
    try {
        const snowflake = BigInt(id);
        const timestamp = Number((snowflake >> 22n) + 1420070400000n);
        return new Date(timestamp).toISOString().replace('T', ' ').slice(0, 19);
    } catch {
        return null;
    }
}

function buildAvatarUrl(user) {
    if (!user?.id || !user?.avatar) return null;
    const ext = user.avatar.startsWith('a_') ? 'gif' : 'png';
    return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${ext}`;
}

export default async function discord(url) {
    try {
        const parsed = normalizeUrl(url, 'https://discord.gg');
        const host = parsed?.hostname.toLowerCase();
        if (!parsed) return { error: 'Invalid Discord invite or template URL' };

        // Server Template route: discord.new/<code> or discord.com/template/<code>
        const templateMatch = DISCORD_TEMPLATE_HOSTS.has(host)
            ? parsed.pathname.match(host === 'discord.new' ? /^\/([\w-]+)\/?$/i : /^\/template\/([\w-]+)\/?$/i)
            : null;
        if (templateMatch) {
            const code = templateMatch[1];
            const { error, html } = await fetchHtml(`https://discord.com/api/v10/guilds/templates/${encodeURIComponent(code)}`, {
                Accept: 'application/json',
            });
            if (error) return { error: `Discord Template API request failed: ${error}` };

            const json = JSON.parse(html);
            const creator = json.creator;
            if (!creator?.id && !creator?.username) {
                return { error: 'Discord server template does not expose creator data' };
            }

            return {
                data: compactData({
                    user_id: creator.id,
                    username: creator.username,
                    name: creator.global_name || null,
                    avatar_url: buildAvatarUrl(creator),
                    created_at: snowflakeCreatedAt(creator.id),
                    title: json.name || null,
                    share_id: code,
                    share_type: 'server-template',
                    identity_role: 'artifact_creator',
                    share_url: `https://discord.new/${code}`,
                }),
            };
        }

        // Invite route: discord.gg/<code> or discord.com/invite/<code>
        if (!DISCORD_INVITE_HOSTS.has(host)) {
            return { error: 'Invalid Discord invite or template URL' };
        }
        const match = parsed.pathname.match(host === 'discord.gg' ? /^\/([\w-]+)\/?$/i : /^\/invite\/([\w-]+)\/?$/i);
        if (!match) return { error: 'Invalid Discord invite or template URL' };

        const code = match[1];
        const { error, html } = await fetchHtml(`https://discord.com/api/v9/invites/${encodeURIComponent(code)}`, {
            Accept: 'application/json',
        });
        if (error) return { error: `Discord API request failed: ${error}` };

        const json = JSON.parse(html);
        const inviter = json.inviter;
        if (!inviter) return { error: 'No inviter data in this invite (may be a vanity URL)' };

        return {
            data: compactData({
                user_id: inviter.id,
                username: inviter.username,
                name: inviter.global_name || null,
                avatar_url: buildAvatarUrl(inviter),
                created_at: snowflakeCreatedAt(inviter.id),
                share_id: code,
                share_type: 'server-invite',
            }),
        };
    } catch (err) {
        return { error: err.message };
    }
}
