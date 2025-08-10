const express = require('express');
const {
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
} = require('../controllers/authController');

const { authenticate } = require('../middleware/auth');
const { validate, schemas } = require('../middleware/validation');
const Joi = require('joi');

const router = express.Router();

// Public routes
router.post('/signup', validate(schemas.userSignup), signup);
router.post('/signin', validate(schemas.userSignin), signin);

// Protected routes
router.use(authenticate);

router.get('/me', getProfile);
router.get('/stats', getUserStats);
router.post('/logout', logout);

router.put(
  '/profile',
  validate(Joi.object({
    name: Joi.string().trim().min(2).max(50),
    email: Joi.string().email().lowercase()
  })),
  updateProfile
);

router.put(
  '/password',
  validate(Joi.object({
    currentPassword: Joi.string().required(),
    newPassword: Joi.string().min(6).max(128).required()
  })),
  changePassword
);

// Phone number management routes
router.put(
  '/phone',
  validate(schemas.phoneNumberUpdate),
  updatePhoneNumber
);

router.post(
  '/phone/send-code',
  sendPhoneVerificationCode
);

router.post(
  '/phone/verify',
  validate(schemas.phoneVerification),
  verifyPhoneNumber
);

module.exports = router;

