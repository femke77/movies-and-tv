import { Link } from 'react-router-dom';
import SavedErrorReports from '../components/helpers/SavedErrorReports';

const ErrorPage = ({ error }: { error?: unknown }) => {
  const detail =
    error instanceof Error ? error.message : String(error ?? 'Unknown error');
  return (
    <section className='text-white/70 flex flex-col items-center justify-center min-h-screen p-6 text-center space-y-6'>
      <h1 className='text-3xl'>An application error occurred</h1>
      <p>
        Try refreshing this page. If it happens again, please share the details
        below.
      </p>
      <pre className='max-w-full whitespace-pre-wrap break-words rounded bg-white/10 p-4 text-left text-sm'>
        {window.location.pathname}: {detail}
      </pre>
      <button
        onClick={() => window.location.reload()}
        className='text-blue-500 underline'
      >
        Refresh page
      </button>
      <Link to='/' className='text-blue-500 underline'>
        Go home
      </Link>
      <SavedErrorReports />
    </section>
  );
};

export default ErrorPage;
