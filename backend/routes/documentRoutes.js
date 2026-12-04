const express = require('express');
const multer = require('multer');
const {
  listDocuments,
  uploadDocument,
  deleteDocument,
} = require('../controllers/documentController');
const { requireAuth } = require('../middleware/auth');

const ALLOWED_EXTENSIONS = ['.pdf', '.txt', '.md'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const lower = (file.originalname || '').toLowerCase();
    const allowed = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
    if (!allowed) {
      const err = new Error('Only .pdf, .txt, and .md files are supported.');
      err.statusCode = 400;
      return cb(err);
    }
    return cb(null, true);
  },
});

const router = express.Router();

router.use(requireAuth);

router.get('/', listDocuments);
router.post('/', upload.single('file'), uploadDocument);
router.delete('/:documentId', deleteDocument);

module.exports = router;
