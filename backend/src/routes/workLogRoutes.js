import { Router } from 'express';
import {
  listWorkLogs,
  createWorkLog,
  updateWorkLog,
  deleteWorkLog,
} from '../controllers/workLogController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

router.use(protect);
router.route('/').get(listWorkLogs).post(createWorkLog);
router.route('/:id').put(updateWorkLog).delete(deleteWorkLog);

export default router;
