import { Router } from 'express';
import { login, me, logout, updateAccount, listUsers } from '../controllers/authController.js';
import { protect } from '../middleware/auth.js';

const router = Router();

router.post('/login', login);
router.post('/logout', logout);
router.get('/me', protect, me);
router.put('/account', protect, updateAccount);
router.get('/users', protect, listUsers);

export default router;
