import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { signToken } from '../middleware/auth.js';

function cookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    sameSite: isProd ? 'none' : 'lax',
    secure: isProd,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}

export async function login(req, res, next) {
  try {
    const rawIdentifier = req.body.identifier || req.body.email || req.body.username;
    const { password } = req.body;

    if (!rawIdentifier || !password) {
      return next(new ApiError(400, 'Username/email and password are required.'));
    }

    const identifier = String(rawIdentifier).trim().toLowerCase();
    const user = await User.findOne({
      $or: [{ email: identifier }, { username: identifier }],
    }).select('+password');

    if (!user || !(await user.comparePassword(String(password)))) {
      return next(new ApiError(401, 'Invalid credentials. Please check your username/email and password.'));
    }

    if (!user.isActive) {
      return next(new ApiError(403, 'This account has been deactivated.'));
    }

    const token = signToken(user._id);
    const safeUser = user.toJSON();

    res.cookie('token', token, cookieOptions());
    res.status(200).json({
      success: true,
      data: {
        user: safeUser,
        token,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function me(req, res) {
  res.status(200).json({
    success: true,
    data: {
      user: req.user,
    },
  });
}

export async function logout(_req, res) {
  res.clearCookie('token', {
    httpOnly: true,
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    secure: process.env.NODE_ENV === 'production',
  });
  res.status(200).json({
    success: true,
    message: 'Logged out successfully',
  });
}

export async function updateAccount(req, res, next) {
  try {
    const { name, email, currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return next(new ApiError(404, 'User not found.'));
    }

    if (name !== undefined) {
      const trimmed = String(name).trim();
      if (!trimmed) return next(new ApiError(400, 'Name cannot be empty.'));
      user.name = trimmed;
    }

    if (email !== undefined) {
      const normalized = String(email).trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(normalized)) {
        return next(new ApiError(400, 'Please provide a valid email address.'));
      }
      user.email = normalized;
    }

    if (newPassword !== undefined && newPassword !== '') {
      if (!currentPassword) {
        return next(new ApiError(400, 'Current password is required to set a new password.'));
      }
      const matches = await user.comparePassword(String(currentPassword));
      if (!matches) {
        return next(new ApiError(400, 'Current password is incorrect.'));
      }
      if (String(newPassword).length < 6) {
        return next(new ApiError(400, 'New password must be at least 6 characters.'));
      }
      user.password = String(newPassword);
    }

    await user.save();
    res.status(200).json({
      success: true,
      message: 'Account settings updated successfully',
      data: { user: user.toJSON() },
    });
  } catch (err) {
    next(err);
  }
}

export async function listUsers(_req, res, next) {
  try {
    const users = await User.find({ isActive: true })
      .select('_id name username email role')
      .sort({ name: 1 });
    res.status(200).json({
      success: true,
      data: users,
    });
  } catch (err) {
    next(err);
  }
}
