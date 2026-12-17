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

const questions = [
  [
    'Does anyone receive my games?',
    'The extension has no server, analytics, ads or crash reporting. It calculates stats in this Chrome profile. Profile pictures can load from external image hosts. The chess site receives page requests during sync.',
  ],
  [
    'Can you see my password or cookies?',
    'Sign in on the chess site. The extension never asks for your password. It does not read cookie values or authorization headers, or save sign-in tokens. It uses the results the signed-in page already loads.',
  ],
  [
    'Why does Chrome warn about site access?',
    'Chrome grants access to the chess site so the extension can find and reuse your history tab. The two page scripts run only on the chess history path. They observe results and scroll the list. The only other requested permission is storage for sync progress and your sync speed preference.',
  ],
  [
    'What happens when I visit match history?',
    'A temporary observer starts early so it can catch the first results. It looks at matching history and profile responses. On an ordinary visit it discards the buffer and detaches. Only a sync you start can save games. Stop keeps completed batches.',
  ],
  [
    'How do I control profile pictures?',
    'Sync saves validated picture URLs locally. Pictures load from two external image hosts for human opponents without a referring page. Like other image requests, they expose your IP address to the host. Turn off Show profile pictures in Settings to use initials and stop picture requests. Backups exclude picture URLs.',
  ],
  [
    'What is saved and why?',
    'Your account ID and username separate accounts. Match IDs prevent duplicates and help estimate dates. Results, colors, opponent types, names, IDs and ratings power filters and comparisons. The app also keeps rating samples, capture times, sync and backup status, and preferences. Opponent searches stay in the open dashboard.',
  ],
  [
    'Can this change my account?',
    'Sync opens or reloads and scrolls the history page. It does not play moves, submit lessons or change account settings. The site may limit requests or restrict your account. Review its terms before syncing.',
  ],
  [
    'Who can see my local data?',
    'Anyone with access to this Chrome profile may see all saved accounts, even after you sign out of the site. The extension adds no encryption. Use a separate browser profile on shared devices.',
  ],
  [
    'Are backups safe to share?',
    'JSON and CSV files are unencrypted. They can identify you and your opponents. A full backup includes all saved accounts. Keep files private, import only trusted backups and hide names and IDs in screenshots.',
  ],
  [
    'How do I delete my data?',
    'Remove Chess Statistics from Chrome to clear its local storage. Disabling it or signing out keeps saved history. Delete downloaded files and their copies separately. This leaves your online match history untouched.',
  ],
  [
    'How can I verify these claims?',
    'Check the installed manifest and source. In the dashboard open Chrome DevTools, select Network, then reload. Switch off profile pictures to check that dashboard assets come only from the extension. The separate history tab makes its own requests. See the project security guide for the full checklist.',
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
              Chess Statistics v{version} is independent and free forever. It has no affiliation
              with the chess site or endorsement from it. Chess Statistics uses its own name and rook
              icon. Third-party trademarks belong to their respective owners.
            </Dialog.Description>
            <p>
              Use at your own risk. Automated sync may violate the site’s terms and lead to
              account restrictions.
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
