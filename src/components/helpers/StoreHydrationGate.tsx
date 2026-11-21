import { useEffect, type ReactNode } from 'react';
import { useStore } from '../../state/store';

export default function StoreHydrationGate({
  children,
}: {
  children: ReactNode;
}) {
  const isLoaded = useStore((state) => state.isLoaded);
  const loadError = useStore((state) => state.loadError);

  useEffect(() => {
    if (!isLoaded) return;
    // WebKit can grant persistent storage to frequently used or installed apps.
    void navigator.storage?.persist?.().catch(() => undefined);
  }, [isLoaded]);

  if (loadError) {
    return (
      <main className='min-h-screen bg-black text-white flex flex-col items-center justify-center gap-4 p-6 text-center'>
        <h1 className='text-2xl'>Saved data could not be loaded</h1>
        <p>Please retry before making any changes to your saved lists.</p>
        <button
          className='rounded bg-blue-600 px-4 py-2'
          onClick={() => {
            useStore.setState({ isLoading: true, loadError: null });
            void useStore.persist.rehydrate();
          }}
        >
          Retry loading
        </button>
      </main>
    );
  }

  if (!isLoaded) {
    return (
      <main className='min-h-screen bg-black text-white flex items-center justify-center'>
        Loading saved data...
      </main>
    );
  }

  return children;
}
