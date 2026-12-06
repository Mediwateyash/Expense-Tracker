import { ApiError } from '../utils/ApiError.js';
import { askGeminiWithContext } from '../services/chatService.js';

export async function chatWithAssistant(req, res, next) {
  try {
    const { message, history } = req.body || {};
    if (!message || !String(message).trim()) {
      return next(new ApiError(400, 'Please enter a question for the AI assistant.'));
    }
    if (String(message).length > 2000) {
      return next(new ApiError(400, 'Question cannot exceed 2000 characters.'));
    }

    const result = await askGeminiWithContext({
      message: String(message).trim(),
      history,
      userName: req.user?.name || 'User',
    });

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}
