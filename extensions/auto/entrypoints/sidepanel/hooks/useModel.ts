import { useEffect, useMemo, useRef, useState } from 'react';
import { browser } from 'wxt/browser';
import type { IntentKind, IntentOf, IntentResult } from '../../lib/intents';
import type { AutoProjection } from '../../lib/model';
import { ModelClient } from '../../lib/modelClient';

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
