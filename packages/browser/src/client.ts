/// <reference types="chrome" />
import { statusSchema, type Command, type DuolingoBridgePort, type Status } from '@dcs/shared';

export class ExtensionBridgeClient implements DuolingoBridgePort {
  async command(action: Command) {
    return statusSchema.parse(await chrome.runtime.sendMessage({ channel: 'ui', action }));
  }
  subscribe(listener: (status: Status) => void) {
    const receive = (message: unknown, sender: chrome.runtime.MessageSender) => {
      if (
        sender.id !== chrome.runtime.id ||
        sender.tab ||
        !message ||
        typeof message !== 'object' ||
        !('channel' in message) ||
        message.channel !== 'progress' ||
        !('status' in message)
      )
        return;
      const parsed = statusSchema.safeParse(message.status);
      if (parsed.success) listener(parsed.data);
    };
    chrome.runtime.onMessage.addListener(receive);
    return () => chrome.runtime.onMessage.removeListener(receive);
  }
}
