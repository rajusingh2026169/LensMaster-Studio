import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import PublicInquiryPage from './components/PublicInquiryPage.tsx';
import { ToastProvider } from './components/Toast.tsx';
import { parsePublicInquiryRoute } from './utils/inquiryUtils.ts';
import './index.css';

const publicInquiryRoute =
  typeof window !== 'undefined'
    ? parsePublicInquiryRoute(window.location.search, window.location.pathname, window.location.hash)
    : null;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ToastProvider>
      {publicInquiryRoute ? (
        <PublicInquiryPage studioId={publicInquiryRoute.studioId} source={publicInquiryRoute.source} />
      ) : (
        <App />
      )}
    </ToastProvider>
  </StrictMode>,
);

