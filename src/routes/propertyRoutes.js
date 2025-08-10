const express = require('express');
const {
  getProperties,
  getProperty,
  checkAvailability,
  calculatePricing,
  createProperty,
  updateProperty,
  deleteProperty,
  getPropertiesByHost,
  getPropertyCalendar,
  addToWishlist,
  removeFromWishlist,
  getSavedProperties,
  checkWishlistStatus
} = require('../controllers/propertyController');

const { authenticate, authorize } = require('../middleware/auth');
const { validate, validateQuery, validateObjectId, schemas } = require('../middleware/validation');
const Joi = require('joi');

const router = express.Router();

// Public routes
router.get(
  '/',
  validateQuery(schemas.propertySearch),
  getProperties
);

// Wishlist routes (require authentication) - must be before /:id routes
router.get(
  '/saved',
  authenticate,
  validateQuery(schemas.pagination),
  getSavedProperties
);

router.get(
  '/:id',
  validateObjectId,
  getProperty
);

router.post(
  '/:id/availability',
  validateObjectId,
  validate(schemas.availabilityCheck),
  checkAvailability
);

router.post(
  '/:id/pricing',
  validateObjectId,
  validate(schemas.priceCalculation),
  calculatePricing
);

router.get(
  '/:id/calendar',
  validateObjectId,
  validateQuery(Joi.object({
    month: Joi.number().integer().min(1).max(12),
    year: Joi.number().integer().min(new Date().getFullYear())
  })),
  getPropertyCalendar
);

router.get(
  '/host/:hostId',
  validateObjectId,
  validateQuery(schemas.pagination),
  getPropertiesByHost
);

router.get(
  '/:id/saved',
  authenticate,
  validateObjectId,
  checkWishlistStatus
);

router.post(
  '/:id/save',
  authenticate,
  validateObjectId,
  addToWishlist
);

router.delete(
  '/:id/save',
  authenticate,
  validateObjectId,
  removeFromWishlist
);

// Protected routes (Host/Admin only)
router.post(
  '/',
  authenticate,
  authorize('host', 'admin'),
  validate(schemas.propertyCreate),
  createProperty
);

router.put(
  '/:id',
  authenticate,
  authorize('host', 'admin'),
  validateObjectId,
  validate(schemas.propertyCreate),
  updateProperty
);

router.delete(
  '/:id',
  authenticate,
  authorize('host', 'admin'),
  validateObjectId,
  deleteProperty
);

module.exports = router;

