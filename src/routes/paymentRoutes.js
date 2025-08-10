const express = require('express');
const {
  createPaymentIntent,
  confirmPayment,
  getPaymentStatus,
  handlePaymentWebhook
} = require('../controllers/paymentController');

const { authenticate, authorize } = require('../middleware/auth');
const { validate, validateObjectId, schemas } = require('../middleware/validation');
const Joi = require('joi');

const router = express.Router();

// Payment validation schemas
const paymentSchemas = {
  createIntent: Joi.object({
    reservationId: Joi.string().pattern(/^[0-9a-fA-F]{24}$/).required()
  }),

  confirmPayment: Joi.object({
    paymentIntentId: Joi.string().required(),
    paymentMethodId: Joi.string().optional()
  }),

  webhook: Joi.object({
    type: Joi.string().required(),
    data: Joi.object({
      object: Joi.object().required()
    }).required()
  })
};

// Public webhook endpoint (no authentication required)
router.post(
  '/webhook',
  validate(paymentSchemas.webhook),
  handlePaymentWebhook
);

// Protected payment routes
router.use(authenticate);

// Create payment intent
router.post(
  '/create-intent',
  validate(paymentSchemas.createIntent),
  createPaymentIntent
);

// Confirm payment
router.post(
  '/confirm',
  validate(paymentSchemas.confirmPayment),
  confirmPayment
);

// Get payment status
router.get(
  '/status/:reservationId',
  validateObjectId,
  getPaymentStatus
);

module.exports = router;
