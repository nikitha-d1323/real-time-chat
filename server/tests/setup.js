// Runs before every test file: use a throwaway in-memory database
process.env.DATABASE_FILE = ':memory:';
process.env.JWT_SECRET = 'test-secret';
