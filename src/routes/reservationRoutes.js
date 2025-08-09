const express = require('express');
const {
  createReservation,
  getUserReservations,
  getReservation,
  updateReservationStatus,
  cancelReservation,
  getHostReservations,
  getReservationStats
} = require('../controllers/reservationController');

const { authenticate, authorize } = require('../middleware/auth');
const { validate, validateQuery, validateObjectId, schemas } = require('../middleware/validation');
const Joi = require('joi');

const router = express.Router();

// All reservation routes require authentication
router.use(authenticate);

// Reservation statistics
router.get('/stats', getReservationStats);

// Host-specific reservations
router.get(
  '/host',
  authorize('host', 'admin'),
  validateQuery(Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(50).default(10),
    status: Joi.string().valid('pending', 'confirmed', 'cancelled', 'checked-in', 'checked-out', 'completed'),
    propertyId: Joi.string().pattern(/^[0-9a-fA-F]{24}$/)
  })),
  getHostReservations
);

// Create new reservation
router.post(
  '/',
  authorize('guest', 'admin'),
  validate(schemas.reservationCreate),
  createReservation
);

// Get user's reservations
router.get(
  '/',
  validateQuery(Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(50).default(10),
    status: Joi.string().valid('pending', 'confirmed', 'cancelled', 'checked-in', 'checked-out', 'completed')
  })),
  getUserReservations
);

// Get single reservation
router.get(
  '/:id',
  validateObjectId,
  getReservation
);

// Update reservation status
router.patch(
  '/:id/status',
  validateObjectId,
  validate(Joi.object({
    status: Joi.string().valid('confirmed', 'cancelled', 'checked-in', 'checked-out', 'completed').required()
  })),
  updateReservationStatus
);

// Cancel reservation
router.delete(
  '/:id',
  validateObjectId,
  validate(Joi.object({
    reason: Joi.string().max(500)
  })),
  cancelReservation
);

module.exports = router;
