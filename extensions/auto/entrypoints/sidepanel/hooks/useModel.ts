import { useEffect, useMemo, useRef, useState } from 'react';
import { browser, type Browser } from 'wxt/browser';
import type { IntentKind, IntentOf, IntentResult } from '../../lib/intents';
import type { AutoProjection } from '../../lib/model';
import { ModelClient } from '../../lib/modelClient';
import { RECORDER_PORT_NAME } from '../../lib/protocol';

export interface ModelApi {
  clientId?: string;
  projection?: AutoProjection;
  windowId?: number;
  submit<Kind extends IntentKind>(intent: IntentOf<Kind>): Promise<IntentResult<Kind>>;
}

/** Subscribes the view to the background model and gives it the one way to change it. */
export function useModel(): ModelApi {
  const [windowId, setWindowId] = useState<number>();
  const [projection, setProjection] = useState<AutoProjection>();
  const clientRef = useRef<ModelClient | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    void browser.windows.getCurrent().then((window) => {
      if (!cancelled && window.id !== undefined) setWindowId(window.id);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (windowId === undefined) return;
    const client = new ModelClient(windowId, (next) => {
      setProjection((current) => (current && current.revision > next.revision && current !== next ? current : next));
    });
    clientRef.current = client;
    client.connect();
    return () => {
      client.close();
      if (clientRef.current === client) clientRef.current = undefined;
    };
  }, [windowId]);

  useRecorderPort(projection, windowId);

  return useMemo(() => ({
    clientId: clientRef.current?.clientId,
    projection,
    windowId,
    submit<Kind extends IntentKind>(intent: IntentOf<Kind>) {
      const client = clientRef.current;
      if (!client) return Promise.reject(new Error('Auto is still connecting.'));
      return client.submit(intent);
    },
  }), [projection, windowId]);
}

/**
 * Playwright's recorder talks to a window over a port. Each time it asks for
 * one, by bumping the connect token, the sidebar of the draft's window opens a
 * fresh port and holds it while recording; the background reads it.
 */
function useRecorderPort(projection: AutoProjection | undefined, windowId: number | undefined) {
  const status = projection?.recorder.status;
  const token = projection?.recorder.connectToken;
  const active = projection?.draft !== undefined &&
    projection.draft.windowId === windowId &&
    (status === 'starting' || status === 'recording');
  const portRef = useRef<Browser.runtime.Port | undefined>(undefined);
  const seenTokenRef = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (token === undefined) return;
    const previous = seenTokenRef.current;
    seenTokenRef.current = token;
    // Only a bump is a request; the recorder claims the first port that connects after it.
    if (previous === undefined || previous === token || !active || status !== 'starting') return;
    portRef.current?.disconnect();
    portRef.current = browser.runtime.connect({ name: RECORDER_PORT_NAME });
  }, [token, active, status]);

  useEffect(() => {
    if (active) return;
    portRef.current?.disconnect();
    portRef.current = undefined;
  }, [active]);

  useEffect(() => () => portRef.current?.disconnect(), []);
}
