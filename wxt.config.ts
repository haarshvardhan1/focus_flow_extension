import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  modules: ['@wxt-dev/module-react', '@wxt-dev/auto-icons'],
  autoIcons: { baseIconPath: 'assets/icon.svg' },
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: 'FocusFlow',
    description: 'Study Mode: allowlist-only browsing and a distraction-free YouTube.',
    permissions: ['declarativeNetRequest', 'storage', 'alarms', 'tabs', 'notifications'],
    host_permissions: ['<all_urls>'],
    web_accessible_resources: [{ resources: ['block.html'], matches: ['<all_urls>'] }],
    commands: {
      'toggle-study-mode': {
        suggested_key: { default: 'Alt+Shift+S' },
        description: 'Toggle Study Mode',
      },
    },
  },
});
