import { Router } from 'express';
import {
  getSummary,
  getAppPerformance,
  getWalletBalances,
  getCharts,
} from '../controllers/dashboardController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

router.use(protect);

router.get('/summary', getSummary);
router.get('/app-performance', getAppPerformance);
router.get('/wallet-balances', getWalletBalances);
router.get('/charts', getCharts);

export default router;
