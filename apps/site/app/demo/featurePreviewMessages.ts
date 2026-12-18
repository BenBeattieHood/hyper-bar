/** The homepage asks the live demo frame to open a port after a preview is ready. */
export const FEATURE_PREVIEW_ASK = 'hyper-demo-feature-preview-ask';

/** The live demo confirms its fake browser is ready to share with feature previews. */
export const FEATURE_PREVIEW_READY = 'hyper-demo-feature-preview-ready';

/** The homepage asks the live demo frame for a fresh port to its fake browser. */
export const FEATURE_PREVIEW_PORT_REQUEST = 'hyper-demo-feature-preview-port-request';

/** The live demo returns a fresh fake-browser port to the requesting homepage. */
export const FEATURE_PREVIEW_PORT = 'hyper-demo-feature-preview-port';

export interface FeaturePreviewPortRequest {
    type: typeof FEATURE_PREVIEW_PORT_REQUEST;
    requestId: string;
}

export interface FeaturePreviewPortResponse {
    type: typeof FEATURE_PREVIEW_PORT;
    requestId: string;
}