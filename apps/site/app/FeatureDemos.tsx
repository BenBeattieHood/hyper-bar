'use client';

import type { RefObject } from 'react';

export type FeatureDemoKind = 'search' | 'spaces' | 'tidy' | 'favourites' | 'media' | 'privacy';

type FeatureDemoProps = {
    kind: FeatureDemoKind;
    frameRef: RefObject<HTMLIFrameElement | null>;
};

const previewPieces: Record<FeatureDemoKind, string[]> = {
    search: ['topbar', 'lists'],
    spaces: ['lists', 'spaces'],
    tidy: ['topbar', 'lists', 'spaces'],
    favourites: ['favourites', 'lists'],
    media: ['lists', 'spaces'],
    privacy: ['topbar', 'favourites', 'lists', 'spaces'],
};

/** Embeds Hyper's real sidebar pieces, connected to the live demo's fake-browser model. */
export default function FeatureDemo({ kind, frameRef }: FeatureDemoProps) {
    const pieces = previewPieces[kind].join(',');
    return (
        <div className="feature-demo feature-demo-hyper">
            <iframe
                ref={frameRef}
                className="feature-hyper-embed"
                src={`/help/embed?shared=1&pieces=${pieces}&featureFocus=${kind}`}
                title={`Try Hyper ${kind === 'tidy' ? 'tab organisation' : kind} controls`}
                loading="eager"
            />
        </div>
    );
}
