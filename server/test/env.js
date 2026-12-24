// The server refuses to start without its secrets. Import this before anything from src that needs them.
process.env.JWT_ACCESS_SECRET = 'only-for-the-tests-access';
process.env.JWT_REFRESH_SECRET = 'only-for-the-tests-refresh';
