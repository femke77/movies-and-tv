export function isChunkLoadError(message: string): boolean {
  return (
    message.includes('Failed to fetch dynamically imported module') ||
    message.includes('Failed to load module script') ||
    message.includes('Importing a module script failed') ||
    message.includes('Loading chunk') ||
    message.includes('ChunkLoadError') ||
    /cross-origin script load denied by cross-origin resource sharing policy/i.test(
      message,
    ) ||
    (message.includes('MIME type') && message.includes('module scripts'))
  );
}
