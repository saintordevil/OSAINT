// One route definition shared by detection and Spotify's payload parser.
export const SPOTIFY_HOSTS = ['spotify.com', 'www.spotify.com', 'open.spotify.com', 'play.spotify.com'];
export const SPOTIFY_SHORT_HOSTS = ['spotify.link', 'spoti.fi', 'spotify.app.link'];
export const SPOTIFY_ALL_HOSTS = [...SPOTIFY_HOSTS, ...SPOTIFY_SHORT_HOSTS];

export function spotifyShareRoute(parsed) {
    if (parsed?.protocol !== 'https:' || parsed.username || parsed.password || parsed.port) return null;
    const host = parsed.hostname.toLowerCase();

    if (SPOTIFY_SHORT_HOSTS.includes(host)) {
        const shortMatch = parsed.pathname.match(/^\/([a-z0-9_-]{4,64})\/?$/i);
        return shortMatch ? { shareId: shortMatch[1], route: 'short-link' } : null;
    }

    if (!SPOTIFY_HOSTS.includes(host)) return null;

    const wrappedMatch = parsed.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(wrapped-share|wrapped\/share)\/([a-z0-9_-]+)\/?$/i);
    if (wrappedMatch) {
        return {
            shareId: wrappedMatch[2],
            route: wrappedMatch[1].toLowerCase() === 'wrapped-share' ? 'wrapped-share' : 'legacy-wrapped-share',
        };
    }

    const playlistMatch = parsed.pathname.match(/^\/(?:intl-[a-z-]+\/)?playlist\/([a-z0-9]{22})\/?$/i);
    if (playlistMatch) {
        return { shareId: playlistMatch[1], route: 'playlist' };
    }

    const userMatch = parsed.pathname.match(/^\/(?:intl-[a-z-]+\/)?user\/([a-z0-9._-]+)\/?$/i);
    if (userMatch) {
        return { shareId: userMatch[1], route: 'user' };
    }

    const legacyPlaylistMatch = parsed.pathname.match(/^\/(?:intl-[a-z-]+\/)?user\/([a-z0-9._-]+)\/playlist\/([a-z0-9]{22})\/?$/i);
    if (legacyPlaylistMatch) {
        return { shareId: legacyPlaylistMatch[2], userId: legacyPlaylistMatch[1], route: 'playlist' };
    }

    return null;
}

export function spotifyUnsupportedReason(parsed) {
    if (!SPOTIFY_HOSTS.includes(parsed?.hostname?.toLowerCase())) return null;
    const genre = /^\/(?:intl-[a-z-]+\/)?genre\//i.test(parsed.pathname);
    return `Spotify URL recognized${genre ? ' as a genre/browse page' : ''}, but this link type has no supported public sharer lookup in OSAINT. `
        + 'The si/dlsi parameters are not public account IDs and cannot be converted by OSAINT into a Wrapped share card. '
        + 'Use a Spotify Wrapped share card, playlist share link, user link, play.spotify.com legacy playlist, or spotify.link/spotify.app.link URL pointing to one.';
}
