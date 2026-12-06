process.env.NODE_ENV = 'test';
process.env.MONGODB_URI ??= 'mongodb://placeholder/test';
process.env.JWT_SECRET ??= 'x'.repeat(40);
process.env.JWT_REFRESH_SECRET ??= 'y'.repeat(40);
process.env.FILE_STORAGE_CONFIG ??= JSON.stringify({ dir: require('os').tmpdir() + '/spinora-test-storage' });
process.env.FRONTEND_URL ??= 'http://localhost:5173';
