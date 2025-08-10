const Joi = require('joi');

// Custom validation middleware
const validate = (schema, source = 'body') => {
  return (req, res, next) => {
    const dataToValidate = req[source];
    const { error } = schema.validate(dataToValidate, {
      abortEarly: false,
      stripUnknown: true
    });

    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message
      }));

      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors
      });
    }

    next();
  };
};

// Validation schemas
const schemas = {
  // User validation schemas
  userSignup: Joi.object({
    name: Joi.string().trim().min(2).max(50).required(),
    email: Joi.string().email().lowercase().required(),
    password: Joi.string().min(6).max(128).required()
  }),

  userSignin: Joi.object({
    email: Joi.string().email().lowercase().required(),
    password: Joi.string().required()
  }),

  // Phone number validation schemas
  phoneNumberUpdate: Joi.object({
    countryCode: Joi.string().pattern(/^\+[1-9]\d{0,4}$/).required(),
    number: Joi.string().pattern(/^[\d\s\-\(\)]{7,15}$/).required()
  }),

  phoneVerification: Joi.object({
    code: Joi.string().length(6).pattern(/^\d{6}$/).required()
  }),

  // Property validation schemas
  propertySearch: Joi.object({
    location: Joi.string().trim().allow(''),
    checkIn: Joi.date().iso().min('now'),
    checkOut: Joi.date().iso().greater(Joi.ref('checkIn')),
    guests: Joi.number().integer().min(1).max(20).default(1),
    minPrice: Joi.number().min(0),
    maxPrice: Joi.number().min(0),
    propertyType: Joi.string().valid('apartment', 'house', 'villa', 'cabin', 'farm-stay', 'townhouse', 'loft', 'other'),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(50).default(20),
    sortBy: Joi.string().valid('price', 'rating', 'created', 'distance').default('created'),
    sortOrder: Joi.string().valid('asc', 'desc').default('desc')
  }),

  propertyCreate: Joi.object({
    title: Joi.string().trim().min(5).max(100).required(),
    description: Joi.string().trim().min(20).max(2000).required(),
    type: Joi.string().valid('apartment', 'house', 'villa', 'cabin', 'farm-stay', 'townhouse', 'loft', 'other').required(),
    location: Joi.object({
      address: Joi.string().trim().required(),
      city: Joi.string().trim().required(),
      state: Joi.string().trim().required(),
      country: Joi.string().trim().required(),
      coordinates: Joi.object({
        latitude: Joi.number().min(-90).max(90),
        longitude: Joi.number().min(-180).max(180)
      })
    }).required(),
    capacity: Joi.object({
      guests: Joi.number().integer().min(1).max(20).required(),
      bedrooms: Joi.number().integer().min(0).required(),
      beds: Joi.number().integer().min(1).required(),
      bathrooms: Joi.number().min(0.5).required()
    }).required(),
    pricing: Joi.object({
      basePrice: Joi.number().min(1).required(),
      currency: Joi.string().valid('USD', 'EUR', 'GBP', 'JPY', 'CAD', 'AUD').default('USD'),
      cleaningFee: Joi.number().min(0).default(0),
      serviceFee: Joi.number().min(0).default(0)
    }).required(),
    images: Joi.array().items(
      Joi.object({
        url: Joi.string().uri().required(),
        caption: Joi.string().trim(),
        isPrimary: Joi.boolean().default(false)
      })
    ).min(1).required(),
    amenities: Joi.array().items(
      Joi.object({
        name: Joi.string().trim().required(),
        category: Joi.string().valid('basic', 'features', 'location', 'safety')
      })
    ),
    rules: Joi.object({
      checkIn: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).default('15:00'),
      checkOut: Joi.string().pattern(/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/).default('11:00'),
      minStay: Joi.number().integer().min(1).default(1),
      maxStay: Joi.number().integer().min(1).default(365),
      instantBook: Joi.boolean().default(false)
    })
  }),

  // Reservation validation schemas
  reservationCreate: Joi.object({
    property: Joi.string().pattern(/^[0-9a-fA-F]{24}$/).required(),
    checkIn: Joi.date().iso().min('now').required(),
    checkOut: Joi.date().iso().greater(Joi.ref('checkIn')).required(),
    guests: Joi.object({
      adults: Joi.number().integer().min(1).max(20).required(),
      children: Joi.number().integer().min(0).max(10).default(0),
      infants: Joi.number().integer().min(0).max(5).default(0)
    }).required(),
    specialRequests: Joi.string().max(500).allow(''),
    communicationPreferences: Joi.object({
      email: Joi.boolean().default(true),
      sms: Joi.boolean().default(false)
    })
  }),

  // Availability check schema
  availabilityCheck: Joi.object({
    checkIn: Joi.date().iso().min('now').required(),
    checkOut: Joi.date().iso().greater(Joi.ref('checkIn')).required(),
    guests: Joi.number().integer().min(1).max(20).default(1)
  }),

  // Price calculation schema
  priceCalculation: Joi.object({
    checkIn: Joi.date().iso().min('now').required(),
    checkOut: Joi.date().iso().greater(Joi.ref('checkIn')).required(),
    guests: Joi.number().integer().min(1).max(20).default(1)
  }),

  // Pagination schema
  pagination: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20)
  }),

  // MongoDB ObjectId validation
  objectId: Joi.string().pattern(/^[0-9a-fA-F]{24}$/).required()
};

// Validate MongoDB ObjectId
const validateObjectId = (req, res, next) => {
  // Check for common ID parameter names
  const idParam = req.params.id || req.params.reservationId || req.params.propertyId || req.params.hostId;
  
  if (!idParam) {
    return res.status(400).json({
      success: false,
      message: 'ID parameter not found'
    });
  }

  const { error } = schemas.objectId.validate(idParam);

  if (error) {
    return res.status(400).json({
      success: false,
      message: 'Invalid ID format'
    });
  }

  next();
};

// Query parameter validation
const validateQuery = (schema) => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req.query, {
      stripUnknown: true,
      convert: true
    });

    if (error) {
      const errors = error.details.map(detail => ({
        field: detail.path.join('.'),
        message: detail.message
      }));

      return res.status(400).json({
        success: false,
        message: 'Query validation failed',
        errors
      });
    }

    req.query = value;
    next();
  };
};

module.exports = {
  validate,
  validateQuery,
  validateObjectId,
  schemas
};

