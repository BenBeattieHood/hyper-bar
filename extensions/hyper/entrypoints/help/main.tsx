import { useEffect, useRef, useState } from 'react';
import { mountApp } from '../sidepanel/components/AppErrorBoundary';
import { helpDocumentTitle, parseHelpPageHash } from '../lib/helpTopics';
import { currentPlatform } from '../lib/shortcuts';
import { HelpPage } from './HelpPage';
import './help.css';

/** The topic and section the page's hash names; an unknown topic is the start page. */
function hashTarget() {
  return parseHelpPageHash(location.hash);
}

/** The extension's help page, whose embeds run the real sidebar over the user's own data. */
function HelpApp() {
  const [{ section, topic }, setTarget] = useState(hashTarget);
  const shell = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const follow = () => setTarget(hashTarget());
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  useEffect(() => {
    document.title = helpDocumentTitle(topic);
  }, [topic]);
  useEffect(() => {
    const answer = section ? document.getElementById(section) : null;
    if (answer) answer.scrollIntoView({ block: 'start' });
    else shell.current?.firstElementChild?.scrollTo({ top: 0 });
  }, [section, topic]);
  return (
    <div ref={shell} style={{ display: 'contents' }}>
      <HelpPage
        platform={currentPlatform}
        section={section}
        topic={topic}
        topicHref={(id) => `#${id}`}
        renderEmbed={(embed) => (
          <iframe
            key={topic}
            src={`helpembed.html?pieces=${embed.pieces.join(',')}`}
            title={embed.caption}
          />
        )}
      />
    </div>
  );
}

mountApp(HelpApp, 'Hyper help', { placement: 'page' });
