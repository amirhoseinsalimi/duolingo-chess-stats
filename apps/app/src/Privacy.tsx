import * as Dialog from '@radix-ui/react-dialog';
import { useEffect, useState } from 'react';
import { version } from '../package.json';
import { Icon } from './Art';

const questions = [
  [
    'Does anyone receive my games?',
    'The extension has no server, analytics, ads or crash reporting. It calculates stats in this Chrome profile. Profile pictures can load from Duolingo’s image hosts. Sync opens Duolingo, so Duolingo still sees normal page requests.',
  ],
  [
    'Can you see my password or cookies?',
    'Sign in on Duolingo itself. The extension never asks for your password. It does not read cookie values or authorization headers, or save sign-in tokens. It uses the results the signed-in page already loads.',
  ],
  [
    'Why does Chrome warn about access to Duolingo?',
    'Chrome grants access to www.duolingo.com so the extension can find and reuse your history tab. The two page scripts run only on the chess history path. They observe results and scroll the list. The only other requested permission is storage for sync progress.',
  ],
  [
    'What happens when I visit match history?',
    'A temporary observer starts early so it can catch the first results. It looks at matching history and profile responses. On an ordinary visit it discards the buffer and detaches. Only a sync you start can save games. Stop keeps completed batches.',
  ],
  [
    'How do I control profile pictures?',
    'Sync saves validated picture URLs locally. Pictures load from two Duolingo image hosts without a referring page. Like other image requests, they expose your IP address to the host. Turn off Show profile pictures in Sync & Backup to use initials and stop picture requests. Backups exclude picture URLs.',
  ],
  [
    'What is saved and why?',
    'Your account ID and username separate accounts. Match IDs prevent duplicates and help estimate dates. Results, colors, opponent types, names, IDs and ratings power filters and comparisons. The app also keeps rating samples, capture times, sync and backup status, and preferences. Opponent searches stay in the open dashboard.',
  ],
  [
    'Can this change my Duolingo account?',
    'Sync opens or reloads and scrolls the history page. It does not play moves, submit lessons or change account settings. Duolingo controls access and may change its site or limit requests. This independent project is not endorsed by Duolingo.',
  ],
  [
    'Who can see my local data?',
    'Anyone with access to this Chrome profile may see all saved accounts, even after you sign out of Duolingo. The extension adds no encryption. Use a separate browser profile on shared devices.',
  ],
  [
    'Are backups safe to share?',
    'JSON and CSV files are unencrypted. They can identify you and your opponents. A full backup includes all saved accounts. Keep files private, import only trusted backups and hide names and IDs in screenshots.',
  ],
  [
    'How do I delete my data?',
    'Remove Chess Stats from Chrome to clear its local storage. Disabling it or signing out keeps saved history. Delete downloaded files and their copies separately. This leaves your Duolingo history untouched.',
  ],
  [
    'How can I verify these claims?',
    'Check the installed manifest and source. In the dashboard open Chrome DevTools, select Network, then reload. Switch off profile pictures to check that dashboard assets come only from the extension. The separate Duolingo tab makes its own requests. See the project security guide for the full checklist.',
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
              Chess Stats v{version} · Your stats stay in this Chrome profile unless you export
              them.
            </Dialog.Description>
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
