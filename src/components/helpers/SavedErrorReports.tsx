import { useState } from 'react';

const SavedErrorReports = () => {
  const [reportText, setReportText] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  const showReports = () => {
    setStatus('');
    try {
      const reports: unknown = JSON.parse(
        localStorage.getItem('bingebox-error-reports') ?? '[]',
      );
      setReportText(
        Array.isArray(reports) && reports.length > 0
          ? JSON.stringify(reports, null, 2)
          : '',
      );
    } catch {
      setReportText(null);
      setStatus('Saved error reports could not be read in this browser.');
    }
  };

  const copyReports = async () => {
    try {
      await navigator.clipboard.writeText(reportText ?? '');
      setStatus('Copied. You can paste the reports into your support chat.');
    } catch {
      setStatus(
        'Touch and hold the report text, choose Select All, then Copy.',
      );
    }
  };

  return (
    <section className='mt-6 w-full max-w-3xl rounded bg-gray-800 p-4 text-left text-white'>
      <button
        type='button'
        onClick={showReports}
        className='min-h-11 rounded bg-blue-600 px-4 py-2 text-white'
      >
        View saved error reports
      </button>
      {reportText !== null && (
        <div className='mt-4 space-y-3'>
          <p className='text-sm'>
            Reports saved in this browser can help us investigate an app error.
            Review the details before sharing them.
          </p>
          {reportText ? (
            <>
              <label className='block text-sm' htmlFor='saved-error-reports'>
                Saved error reports
              </label>
              <textarea
                id='saved-error-reports'
                readOnly
                value={reportText}
                rows={12}
                className='w-full rounded bg-gray-950 p-3 font-mono text-base text-white'
              />
              <button
                type='button'
                onClick={() => void copyReports()}
                className='min-h-11 rounded bg-blue-600 px-4 py-2 text-white'
              >
                Copy reports
              </button>
            </>
          ) : (
            <p>No error reports are saved in this browser.</p>
          )}
        </div>
      )}
      <p role='status' className='mt-2 text-sm'>
        {status}
      </p>
    </section>
  );
};

export default SavedErrorReports;
