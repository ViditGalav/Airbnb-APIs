const User = require('../models/User');
const { generateToken } = require('../middleware/auth');
const { asyncHandler } = require('../middleware/errorHandler');

// @desc    Register new user
// @route   POST /api/auth/signup
// @access  Public
const signup = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  // Check if user already exists
  const existingUser = await User.findOne({ email });
  if (existingUser) {
    return res.status(400).json({
      success: false,
      message: 'User already exists with this email'
    });
  }

  // Create user
  const user = await User.create({
    name,
    email,
    password
  });

  // Generate token
  const token = generateToken(user._id);

  // Update last login
  await user.updateLastLogin();

  res.status(201).json({
    success: true,
    message: 'User registered successfully',
    data: {
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        createdAt: user.createdAt
      },
      token
    }
  });
});

// @desc    Login user
// @route   POST /api/auth/signin
// @access  Public
const signin = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  // Find user and include password for comparison
  const user = await User.findOne({ email }).select('+password');

  if (!user) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password'
    });
  }

  // Check if account is active
  if (!user.isActive) {
    return res.status(401).json({
      success: false,
      message: 'Account is deactivated. Please contact support.'
    });
  }

  // Verify password
  const isPasswordValid = await user.comparePassword(password);

  if (!isPasswordValid) {
    return res.status(401).json({
      success: false,
      message: 'Invalid email or password'
    });
  }

  // Generate token
  const token = generateToken(user._id);

  // Update last login
  await user.updateLastLogin();

  res.status(200).json({
    success: true,
    message: 'Logged in successfully',
    data: {
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        lastLogin: user.lastLogin
      },
      token
    }
  });
});

// @desc    Get current user profile
// @route   GET /api/auth/me
// @access  Private
const getProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id);

  res.status(200).json({
    success: true,
    data: {
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        isActive: user.isActive,
        lastLogin: user.lastLogin,
        createdAt: user.createdAt,
        phoneNumber: user.phoneNumber ? {
          countryCode: user.phoneNumber.countryCode,
          number: user.phoneNumber.number,
          isVerified: user.phoneNumber.isVerified
        } : null
      }
    }
  });
});

// @desc    Update user profile
// @route   PUT /api/auth/profile
// @access  Private
const updateProfile = asyncHandler(async (req, res) => {
  const { name, email } = req.body;

  // Check if email is already taken by another user
  if (email && email !== req.user.email) {
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({
        success: false,
        message: 'Email is already taken'
      });
    }
  }

  const updatedUser = await User.findByIdAndUpdate(
    req.user._id,
    {
      ...(name && { name }),
      ...(email && { email })
    },
    {
      new: true,
      runValidators: true
    }
  );

  res.status(200).json({
    success: true,
    message: 'Profile updated successfully',
    data: {
      user: {
        id: updatedUser._id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
        lastLogin: updatedUser.lastLogin,
        createdAt: updatedUser.createdAt
      }
    }
  });
});

// @desc    Change password
// @route   PUT /api/auth/password
// @access  Private
const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  // Get user with password
  const user = await User.findById(req.user._id).select('+password');

  // Verify current password
  const isCurrentPasswordValid = await user.comparePassword(currentPassword);

  if (!isCurrentPasswordValid) {
    return res.status(400).json({
      success: false,
      message: 'Current password is incorrect'
    });
  }

  // Update password
  user.password = newPassword;
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Password changed successfully'
  });
});

// @desc    Logout user (client-side token removal)
// @route   POST /api/auth/logout
// @access  Private
const logout = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    message: 'Logged out successfully. Please remove the token from client storage.'
  });
});

// @desc    Get user statistics
// @route   GET /api/auth/stats
// @access  Private
const getUserStats = asyncHandler(async (req, res) => {
  const userId = req.user._id;
  const userRole = req.user.role;

  let stats = {
    user: {
      id: userId,
      name: req.user.name,
      email: req.user.email,
      role: userRole,
      memberSince: req.user.createdAt
    }
  };

  if (userRole === 'guest' || userRole === 'admin') {
    // Get guest reservation stats
    const Reservation = require('../models/Reservation');
    const guestStats = await Reservation.aggregate([
      { $match: { guest: userId } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalSpent: { $sum: '$pricing.total' }
        }
      }
    ]);

    const totalTrips = await Reservation.countDocuments({ guest: userId });
    const upcomingTrips = await Reservation.countDocuments({
      guest: userId,
      status: 'confirmed',
      checkIn: { $gte: new Date() }
    });

    stats.guestStats = {
      totalTrips,
      upcomingTrips,
      byStatus: guestStats
    };
  }

  if (userRole === 'host' || userRole === 'admin') {
    // Get host property and reservation stats
    const Property = require('../models/Property');
    const Reservation = require('../models/Reservation');

    const totalProperties = await Property.countDocuments({ host: userId, status: 'active' });
    
    const hostProperties = await Property.find({ host: userId }).select('_id');
    const propertyIds = hostProperties.map(p => p._id);

    const hostReservationStats = await Reservation.aggregate([
      { $match: { property: { $in: propertyIds } } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          totalRevenue: { $sum: '$pricing.total' }
        }
      }
    ]);

    const totalBookings = await Reservation.countDocuments({ property: { $in: propertyIds } });
    const upcomingCheckIns = await Reservation.countDocuments({
      property: { $in: propertyIds },
      status: 'confirmed',
      checkIn: { $gte: new Date() }
    });

    stats.hostStats = {
      totalProperties,
      totalBookings,
      upcomingCheckIns,
      byStatus: hostReservationStats
    };
  }

  res.status(200).json({
    success: true,
    data: stats
  });
});

// @desc    Update phone number
// @route   PUT /api/auth/phone
// @access  Private
const updatePhoneNumber = asyncHandler(async (req, res) => {
  const { countryCode, number } = req.body;
  
  // Check if phone number already exists for another user
  const existingUser = await User.findOne({
    'phoneNumber.number': number,
    'phoneNumber.countryCode': countryCode,
    _id: { $ne: req.user._id }
  });

  if (existingUser) {
    return res.status(400).json({
      success: false,
      message: 'Phone number is already registered with another account'
    });
  }

  // Update phone number and reset verification
  req.user.phoneNumber = {
    countryCode,
    number,
    isVerified: false,
    verificationCode: undefined,
    verificationExpires: undefined
  };

  await req.user.save();

  res.status(200).json({
    success: true,
    message: 'Phone number updated successfully. Please verify your number.',
    data: {
      phoneNumber: {
        countryCode: req.user.phoneNumber.countryCode,
        number: req.user.phoneNumber.number,
        isVerified: req.user.phoneNumber.isVerified
      }
    }
  });
});

// @desc    Send phone verification code
// @route   POST /api/auth/phone/send-code
// @access  Private
const sendPhoneVerificationCode = asyncHandler(async (req, res) => {
  if (!req.user.phoneNumber || !req.user.phoneNumber.number) {
    return res.status(400).json({
      success: false,
      message: 'Phone number not found. Please add a phone number first.'
    });
  }

  if (req.user.phoneNumber.isVerified) {
    return res.status(400).json({
      success: false,
      message: 'Phone number is already verified'
    });
  }

  // Generate 6-digit verification code
  const verificationCode = Math.floor(100000 + Math.random() * 900000).toString();
  const verificationExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

  // Update user with verification code
  req.user.phoneNumber.verificationCode = verificationCode;
  req.user.phoneNumber.verificationExpires = verificationExpires;
  await req.user.save();

  // TODO: Integrate with SMS service (Twilio, AWS SNS, etc.)
  // For now, we'll just return the code in development
  const isDevelopment = process.env.NODE_ENV === 'development';
  
  res.status(200).json({
    success: true,
    message: 'Verification code sent successfully',
    data: {
      phoneNumber: req.user.phoneNumber.number,
      expiresIn: '10 minutes',
      ...(isDevelopment && { verificationCode }) // Only show in development
    }
  });
});

// @desc    Verify phone number
// @route   POST /api/auth/phone/verify
// @access  Private
const verifyPhoneNumber = asyncHandler(async (req, res) => {
  const { code } = req.body;

  if (!req.user.phoneNumber || !req.user.phoneNumber.number) {
    return res.status(400).json({
      success: false,
      message: 'Phone number not found'
    });
  }

  if (req.user.phoneNumber.isVerified) {
    return res.status(400).json({
      success: false,
      message: 'Phone number is already verified'
    });
  }

  // Fetch user with verification code explicitly selected
  const user = await User.findById(req.user._id).select('+phoneNumber.verificationCode +phoneNumber.verificationExpires');

  if (!user.phoneNumber.verificationCode) {
    return res.status(400).json({
      success: false,
      message: 'No verification code found. Please request a new code.'
    });
  }

  if (user.phoneNumber.verificationExpires < new Date()) {
    return res.status(400).json({
      success: false,
      message: 'Verification code has expired. Please request a new code.'
    });
  }

  if (user.phoneNumber.verificationCode !== code) {
    return res.status(400).json({
      success: false,
      message: 'Invalid verification code'
    });
  }

  // Mark phone number as verified
  user.phoneNumber.isVerified = true;
  user.phoneNumber.verificationCode = undefined;
  user.phoneNumber.verificationExpires = undefined;
  await user.save();

  res.status(200).json({
    success: true,
    message: 'Phone number verified successfully',
    data: {
      phoneNumber: {
        countryCode: user.phoneNumber.countryCode,
        number: user.phoneNumber.number,
        isVerified: user.phoneNumber.isVerified
      }
    }
  });
});

module.exports = {
  signup,
  signin,
  getProfile,
  updateProfile,
  changePassword,
  logout,
  getUserStats,
  updatePhoneNumber,
  sendPhoneVerificationCode,
  verifyPhoneNumber
};

