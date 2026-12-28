/** Reads a local .env file if there is one. Hosted servers set real variables instead. Import this before anything that uses them. */
try {
    process.loadEnvFile();
} catch (err) {
    if (err.code !== 'ENOENT') console.warn('Could not read .env:', err.message);
}
