import { useEffect, useState } from 'react';
import { useRouteError } from 'react-router';
import ErrorPage from '../../pages/ErrorPage';
import { reportClientError } from '../../utils/clientErrorLogger';

const ChunkErrorHandler = () => {
  const error = useRouteError() as Error;
  const [countdown, setCountdown] = useState(5);

  const errorMessage = error?.message || String(error);

  // Check specifically for chunk loading errors
  const isChunkError =
    errorMessage.includes('Failed to fetch dynamically imported module') ||
    errorMessage.includes('Failed to load module script') ||
    errorMessage.includes('Importing a module script failed') ||
    errorMessage.includes('Loading chunk') ||
    errorMessage.includes('ChunkLoadError') ||
    (errorMessage.includes('MIME type') &&
      errorMessage.includes('module scripts'));
  const reloadKey = `chunk-reload:${errorMessage}`;

  useEffect(() => {
    reportClientError('route', error);
  }, [error]);

  useEffect(() => {
    if (!isChunkError) return;

    // A stale tab can request a lazy route from the previous deployment.
    // Reload once; another failure needs a visible error instead of a loop.
    if (sessionStorage.getItem(reloadKey)) return;

    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          sessionStorage.setItem(reloadKey, '1');
          window.location.reload();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isChunkError, reloadKey]);

  const handleManualRefresh = () => {
    window.location.reload();
  };

  if (isChunkError) {
    return (
      <div className='flex flex-col items-center justify-center p-8 text-center min-h-screen'>
        <h2 className='text-xl font-bold mb-4 text-white'>
          Page file could not be loaded
        </h2>
        <p className='mb-4 text-white'>
          A page file could not be loaded.{' '}
          {sessionStorage.getItem(reloadKey)
            ? 'Please refresh the page.'
            : `Reloading in ${countdown} seconds...`}
        </p>
        {sessionStorage.getItem(reloadKey) && (
          <pre className='mb-4 max-w-full whitespace-pre-wrap break-words text-sm text-white/70'>
            {errorMessage}
          </pre>
        )}
        <button
          onClick={handleManualRefresh}
          className='px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors'
        >
          Refresh Now
        </button>
      </div>
    );
  }

  return <ErrorPage error={error} />;
};

export default ChunkErrorHandler;
