// One route definition shared by detection and Spotify's payload parser.
export const SPOTIFY_HOSTS = ['spotify.com', 'www.spotify.com', 'open.spotify.com'];

export function spotifyShareRoute(parsed) {
    if (parsed?.protocol !== 'https:' || parsed.username || parsed.password || parsed.port
        || !SPOTIFY_HOSTS.includes(parsed.hostname.toLowerCase())) return null;
    const match = parsed.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(wrapped-share|wrapped\/share)\/([a-z0-9_-]+)\/?$/i);
    return match ? { shareId: match[2], route: match[1].toLowerCase() === 'wrapped-share'
        ? 'wrapped-share' : 'legacy-wrapped-share' } : null;
}

export function spotifyUnsupportedReason(parsed) {
    if (!SPOTIFY_HOSTS.includes(parsed.hostname.toLowerCase())) return null;
    const genre = /^\/(?:intl-[a-z-]+\/)?genre\//i.test(parsed.pathname);
    return `Spotify URL recognized${genre ? ' as a genre/browse page' : ''}, but this link type has no supported public sharer lookup in OSAINT. `
        + 'The si/dlsi parameters are not public account IDs and cannot be converted by OSAINT into a Wrapped share card. '
        + 'Use an original Spotify Wrapped share-card URL for its published sender data.';
}
