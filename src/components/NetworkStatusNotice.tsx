import React, { useEffect, useRef, useState } from 'react';

export const NetworkStatusNotice: React.FC = () => {
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' ? true : navigator.onLine);
  const [showRestored, setShowRestored] = useState(false);
  const wasOffline = useRef(!online);

  useEffect(() => {
    const handleOffline = () => {
      wasOffline.current = true;
      setShowRestored(false);
      setOnline(false);
    };
    const handleOnline = () => {
      setOnline(true);
      if (wasOffline.current) {
        setShowRestored(true);
        wasOffline.current = false;
        window.setTimeout(() => setShowRestored(false), 3500);
      }
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  if (!online) {
    return <div className="fixed inset-x-0 top-0 z-[100] bg-red-950 px-3 py-2 text-center text-xs font-bold text-red-100" role="status">You are offline. Live auction, draft and sync actions may not update until your connection returns.</div>;
  }

  if (showRestored) {
    return <div className="fixed inset-x-0 top-0 z-[100] bg-emerald-950 px-3 py-2 text-center text-xs font-bold text-emerald-100" role="status">Connection restored.</div>;
  }

  return null;
};
