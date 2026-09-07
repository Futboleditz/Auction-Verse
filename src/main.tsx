import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import './index.css';
import { installUpcomingAuctionPanel } from './lib/installUpcomingAuctionPanel';
import { initializeAnalytics } from './lib/analytics';
import { initializeServerClock } from './lib/serverClock';
import { CookiePreferences } from './components/CookiePreferences';
import { NetworkStatusNotice } from './components/NetworkStatusNotice';
import { AuthLifecycleController } from './components/AuthLifecycleController';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { PublicRoot } from './components/PublicRoot';

initializeAnalytics();
initializeServerClock();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <PublicRoot />
    </AppErrorBoundary>
    <CookiePreferences />
    <NetworkStatusNotice />
    <AuthLifecycleController />
  </StrictMode>,
);

installUpcomingAuctionPanel();
