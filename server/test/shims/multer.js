function multer() {
  return { single: () => (_req, _res, next) => next() };
}
multer.memoryStorage = () => ({});
multer.MulterError = class MulterError extends Error {};
export default multer;
