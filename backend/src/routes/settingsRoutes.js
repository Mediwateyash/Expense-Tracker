import { Router } from 'express';
import { getSettings, updateSettings, getActivity } from '../controllers/settingsController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

router.use(protect);

router.route('/').get(getSettings).put(updateSettings);
router.get('/activity', getActivity);

export default router;
