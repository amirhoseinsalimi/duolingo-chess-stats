import { createRoot } from 'react-dom/client';
import { ExtensionBridgeClient } from '@dcs/browser/client';
import { openRepository } from './storage/repository';
import { Dashboard } from './Dashboard';
import './style.css';

const root = createRoot(document.getElementById('root')!);
void openRepository()
  .then((db) => root.render(<Dashboard db={db} bridge={new ExtensionBridgeClient()} />))
  .catch(() =>
    root.render(
      <main role="alert">
        Can’t open your saved matches. Check browser storage and reload this page.
      </main>,
    ),
  );
