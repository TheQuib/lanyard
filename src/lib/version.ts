/** The running version, e.g. "1.2.0", "edge" or "0.1.0-dev", and the commit it was built from. */
export const VERSION: string = __APP_VERSION__;
export const COMMIT: string = __APP_COMMIT__;

/** "v1.2.0", or "edge · 3f2a9c1" for a build that isn't a release. */
export const VERSION_LABEL = /^\d+\.\d+\.\d+$/.test(VERSION) ? `v${VERSION}` : COMMIT ? `${VERSION} · ${COMMIT}` : VERSION;
