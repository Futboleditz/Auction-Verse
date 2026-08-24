import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { installUpcomingAuctionPanel } from './lib/installUpcomingAuctionPanel';
import { initializeAnalytics } from './lib/analytics';
import { CookiePreferences } from './components/CookiePreferences';
import { NetworkStatusNotice } from './components/NetworkStatusNotice';

initializeAnalytics();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <CookiePreferences />
    <NetworkStatusNotice />
  </StrictMode>,
);

installUpcomingAuctionPanel();
