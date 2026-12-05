import { Router } from 'express';
import multer from 'multer';
import { previewImport, importExcel, exportExcel } from '../controllers/excelController.js';
import { protect } from '../middleware/auth.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (
      file.originalname.toLowerCase().endsWith('.xlsx') ||
      file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    ) {
      cb(null, true);
    } else {
      cb(new Error('Only .xlsx files are supported.'));
    }
  },
});

const router = Router();

router.use(protect);

router.post('/preview', upload.single('file'), previewImport);
router.post('/import', upload.single('file'), importExcel);
router.get('/export', exportExcel);

export default router;
