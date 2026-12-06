import { Router } from 'express';
import { chatWithAssistant } from '../controllers/chatController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

router.use(protect);
router.post('/', chatWithAssistant);

export default router;
