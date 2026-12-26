import { version } from '../../package.json';

/** The release tag the image was built from; locally the package version. */
export const frontendVersion = import.meta.env.VITE_FRONTEND_VERSION || version;
