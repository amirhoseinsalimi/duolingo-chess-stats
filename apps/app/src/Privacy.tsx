import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useState } from 'react';
import { version } from '../package.json';
import { Icon } from './Art';

export function SyncNotice() {
  return (
    <p>
      <strong>Independent and free forever.</strong> Use at your own risk. Automated sync may
      violate the site’s terms and put your account at risk.
    </p>
  );
}

const project = 'https://github.com/amirhoseinsalimi/duolingo-chess-stats';
const store = 'https://chromewebstore.google.com/detail/chess-statistics-for-duol/cbngfoijldpimjigffioadeojhiodoac';
const links = { target: '_blank', rel: 'noopener noreferrer' };
const privacy = <a href={project + '/blob/master/PRIVACY.md'} {...links}>Privacy Policy</a>;
const security = <a href={project + '/blob/master/SECURITY.md'} {...links}>Security Guide</a>;

const questions = [
  [
    'What is saved and why?',
    <>
      We save nothing on our side. Your data belongs to you. The extension sends us zero bytes.
      Your browser profile keeps your account details, games and ratings so you can see your
      stats without syncing again. It also remembers your settings, sync progress and backup
      reminders. It forgets opponent searches when you close the dashboard. Read our {privacy}.
    </>,
  ],
  [
    'Can you see my password or cookies?',
    'No. You sign in directly on Duolingo. The extension never asks for your password. It reads neither your password nor your cookies. It uses the game results Duolingo shows you after you sign in.',
  ],
  [
    'Does anything leave my browser?',
    'When you sync, your browser asks Duolingo for your match history. If pictures are on, your browser also asks Duolingo’s image providers for the pictures you see. They can see your IP address and which pictures you request. We receive none of this information. Files you export go to your downloads.',
  ],
  [
    'Has Google reviewed this extension?',
    <>
      Google approved the Chrome version for publication in the{' '}
      <a href={store} {...links}>Chrome Web Store</a>. Google’s{' '}
      <a href="https://developer.chrome.com/docs/webstore/review-process" {...links}>review process</a>{' '}
      checks for harmful software and misuse of personal data.
      You can read our {privacy} and {security}.
    </>,
  ],
  [
    'Why does my browser warn about site access?',
    'Your browser asks for access to Duolingo so the extension can find your match history tab and use it for sync. The extension reads results and scrolls only on the chess history page. It also asks your browser to remember your sync progress and speed setting.',
  ],
  [
    'What happens when I visit match history?',
    'The extension briefly holds the first results in memory while it checks whether you started a sync. If you didn’t, it discards them. If you stop a sync, games already saved stay in your browser.',
  ],
  [
    'How do I control profile pictures?',
    'Turn off Show profile pictures in Settings to see initials and stop loading pictures. Sync saves picture links in your browser. Full backups keep those links, so pictures can appear again after you restore.',
  ],
  [
    'Can this change my Duolingo account?',
    'The extension never plays moves, submits lessons or changes your settings. Sync opens or reloads your match history and scrolls through it. Duolingo may limit requests.',
  ],
  [
    'Who can see my saved games?',
    'Anyone who uses your browser profile can see the saved games for all your accounts, even after you sign out of Duolingo. On a shared computer, use a separate browser profile.',
  ],
  [
    'Can I move my games to another browser?',
    'Yes. In Chrome, Firefox or Edge, open Sync & Backup and choose Export Backup JSON. In the other browser, choose Import Backup JSON, select the file and choose Merge. This copies your saved games and ratings. Future games sync separately in each browser.',
  ],
  [
    'Are backups safe to share?',
    'No. Anyone with the file can read it. Full backups include every saved account and may contain player names, IDs and picture links. Keep backups and exported games private. Only restore files you trust.',
  ],
  [
    'How do I delete my data?',
    'Remove the extension from your browser to erase the games and settings it saved. Signing out or turning the extension off keeps them. Delete downloaded files and copies separately. Your match history on Duolingo stays the same.',
  ],
  [
    'How can I check what the extension does?',
    <>
      Our {privacy} explains what stays in your browser and when your browser contacts other sites.
      Our {security} shows how to check those connections yourself. You can also{' '}
      <a href={project} {...links}>read the code on GitHub</a>.
    </>,
  ],
] as const;

export function Privacy() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    function handleHash() {
      if (location.hash !== '#faq') return;
      setOpen(true);
      history.replaceState(history.state, '', location.pathname + location.search);
    }
    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);
  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger title="FAQ" className="faq-trigger">
        <Icon name="shield" />
        <span>FAQ</span>
      </Dialog.Trigger>
      <Dialog.Portal>
        <div className="overlay" aria-hidden="true" />
        <Dialog.Content className="modal card faq">
          <div className="row">
            <Dialog.Title>FAQ</Dialog.Title>
            <Dialog.Close className="link">Close</Dialog.Close>
          </div>
          <div className="faq-body">
            <Dialog.Description>
              Chess Statistics for Duolingo v{version} is independent and free forever.
              Duolingo does not sponsor or endorse it.{' '}
              {location.protocol === 'moz-extension:' || /Edg\//.test(navigator.userAgent) ? (
                <a href={project} {...links}>View the project on GitHub</a>
              ) : (
                <a href={store} {...links}>View in the Chrome Web Store</a>
              )}
            </Dialog.Description>
            <p>
              Use at your own risk. Automatic sync may break{' '}
              <a href="https://www.duolingo.com/terms" {...links}>Duolingo’s terms</a>{' '}
              and lead to account restrictions.
            </p>
            {questions.map(([question, answer]) => (
              <details
                key={question}
                name="privacy"
                onToggle={(e) => {
                  if (e.currentTarget.open) e.currentTarget.scrollIntoView?.({ block: 'nearest' });
                }}
              >
                <summary>{question}</summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
