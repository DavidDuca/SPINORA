import multer from 'multer';
export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;
export const imageUpload = (field: string) =>
  multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD_BYTES, files: 1, fields: 20 } }).single(field);
