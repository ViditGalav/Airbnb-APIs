const express = require('express');
const {
  getProperties,
  getProperty,
  checkAvailability,
  calculatePricing,
  createProperty,
  updateProperty,
  deleteProperty,
  getPropertiesByHost
} = require('../controllers/propertyController');

const { authenticate, authorize } = require('../middleware/auth');
const { validate, validateQuery, validateObjectId, schemas } = require('../middleware/validation');

const router = express.Router();

// Public routes
router.get(
  '/',
  validateQuery(schemas.propertySearch),
  getProperties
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
  '/host/:hostId',
  validateObjectId,
  validateQuery(schemas.pagination),
  getPropertiesByHost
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

