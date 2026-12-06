import { Router } from 'express';
import {
  getSummary,
  getAppPerformance,
  getWalletBalances,
  getCharts,
  getDayAnalytics,
} from '../controllers/dashboardController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

router.use(protect);

router.get('/summary', getSummary);
router.get('/app-performance', getAppPerformance);
router.get('/wallet-balances', getWalletBalances);
router.get('/charts', getCharts);
router.get('/day-analytics', getDayAnalytics);

export default router;
