import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import App from './App.tsx';
import './index.css';
import './styles/neomorphism.css';
import './styles/neomorphism-workspace.css';
import './styles/neomorphism-controls.css';
import './styles/neomorphism-shell-pos.css';
import './styles/neomorphism-dashboard-shell.css';
import './styles/neomorphism-billing-bulk.css';
import './styles/neomorphism-caisse.css';
import './styles/neomorphism-accounting-reports.css';
import './styles/neomorphism-mobile-actions.css';
import './styles/neomorphism-mobile-management.css';
import './styles/neomorphism-mobile-cash.css';
import './styles/neomorphism-cash-history-vault.css';
import './styles/responsive-management.css';
import './styles/desktop-search.css';
import './styles/desktop-management-toolbars.css';
import i18n from './i18n';
import { LocaleProvider } from './context/LocaleContext';
import { ThemeProvider } from './context/ThemeContext';
import { AppZoomProvider } from './components/AppZoom';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <I18nextProvider i18n={i18n}>
        <LocaleProvider>
          <AppZoomProvider><App /></AppZoomProvider>
        </LocaleProvider>
      </I18nextProvider>
    </ThemeProvider>
  </StrictMode>
);
