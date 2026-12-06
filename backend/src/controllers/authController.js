import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { signToken } from '../middleware/auth.js';
import { logActivity } from '../services/activityService.js';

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
    const { name, username, email, currentPassword, newPassword } = req.body;
    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return next(new ApiError(404, 'User not found.'));
    }

    const changes = [];

    if (name !== undefined) {
      const trimmed = String(name).trim();
      if (!trimmed) return next(new ApiError(400, 'Name cannot be empty.'));
      if (trimmed !== user.name) {
        changes.push({ field: 'Display Name', from: user.name, to: trimmed });
      }
      user.name = trimmed;
    }

    if (username !== undefined) {
      const normalizedUsername = String(username).trim().toLowerCase();
      if (!/^[a-z0-9._-]{3,30}$/.test(normalizedUsername)) {
        return next(
          new ApiError(
            400,
            'Username must be 3-30 characters and contain only letters, numbers, dots, underscores, or hyphens.'
          )
        );
      }
      if (normalizedUsername !== user.username) {
        const existingUser = await User.findOne({ username: normalizedUsername, _id: { $ne: user._id } });
        if (existingUser) {
          return next(new ApiError(409, 'That username is already in use.'));
        }
        changes.push({ field: 'Username', from: user.username, to: normalizedUsername });
        user.username = normalizedUsername;
      }
    }

    if (email !== undefined) {
      const normalized = String(email).trim().toLowerCase();
      if (!/^\S+@\S+\.\S+$/.test(normalized)) {
        return next(new ApiError(400, 'Please provide a valid email address.'));
      }
      if (normalized !== user.email) {
        const existingEmail = await User.findOne({ email: normalized, _id: { $ne: user._id } });
        if (existingEmail) {
          return next(new ApiError(409, 'That email address is already in use.'));
        }
        changes.push({ field: 'Email', from: user.email, to: normalized });
        user.email = normalized;
      }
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
      changes.push({ field: 'Password', from: '••••••', to: 'Updated' });
    }

    await user.save();

    if (changes.length > 0) {
      await logActivity({
        user: req.user,
        action: 'UPDATE_ACCOUNT',
        entityType: 'Account',
        entityId: user._id,
        summary: `Updated account (${changes.map((c) => c.field).join(', ')})`,
        changes,
      });
    }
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
